"""Measurements from predicted ink only. These are diagnostic proxies, never scores."""
import cv2
import numpy as np

from .geometry import horizontal_ink_bands


def _find_vertical_margin_hint(bgr_image):
    """Lightweight vertical margin detector on grid paper (replaces removed legacy evaluator_v2)."""
    h, w = bgr_image.shape[:2]
    b, g, r = cv2.split(bgr_image.astype(np.float32))
    # Red or blue colored vertical margin rule in the left 6%..28% band
    x0, x1 = max(4, int(w * 0.06)), min(w - 4, int(w * 0.28))
    if x1 <= x0 + 4:
        return None
    redness = np.maximum(0.0, r[:, x0:x1] - 0.5 * (g[:, x0:x1] + b[:, x0:x1]))
    col_score = redness.mean(axis=0)
    best_i = int(np.argmax(col_score))
    strength = float(col_score[best_i])
    if strength < 4.5:
        return None
    return dict(x=float(x0 + best_i), strength=round(strength, 3), source="red_margin_column_mean")


def rect(value, width, height):
    if value is None: return None
    if len(value) != 4 or not np.isfinite(value).all(): raise ValueError('Vùng chọn cần 4 tọa độ hữu hạn.')
    x1, y1, x2, y2 = [int(round(v)) for v in value]
    if not 0 <= x1 < x2 <= width or not 0 <= y1 < y2 <= height:
        raise ValueError('Vùng chọn phải nằm trong ảnh, x1 < x2 và y1 < y2.')
    return [x1, y1, x2, y2]


def polygon_box(box, inverse, width, height):
    x1, y1, x2, y2 = box
    points = cv2.transform(np.array([[[x1,y1], [x2,y1], [x2,y2], [x1,y2]]], np.float32), inverse)[0]
    points[:, 0] = np.clip(points[:, 0], 0, width); points[:, 1] = np.clip(points[:, 1], 0, height)
    return points.round(2).tolist()


def spans(active):
    changes = np.diff(np.r_[0, np.asarray(active, np.uint8).astype(np.int16), 0])
    return list(zip(np.flatnonzero(changes == 1), np.flatnonzero(changes == -1)))


def summary(values):
    if not len(values): return None
    a = np.asarray(values, float)
    return dict(median=round(float(np.median(a)), 3), mean=round(float(a.mean()), 3),
                std=round(float(a.std()), 3), count=len(values))


def connected_regions(mask, probabilities=None, minimum_pixels=8):
    count, labels, stats, _ = cv2.connectedComponentsWithStats((mask > 0).astype(np.uint8), connectivity=8)
    regions = []
    for index in range(1, count):
        x, y, w, h, area = map(int, stats[index])
        if area < minimum_pixels: continue
        item = dict(bbox=[x, y, x+w, y+h], pixels=area)
        if probabilities is not None:
            selected = labels[y:y+h, x:x+w] == index
            item['mean_probability'] = round(float(probabilities[y:y+h, x:x+w][selected].mean()), 4)
        regions.append(item)
    return sorted(regions, key=lambda r: (r['bbox'][1], r['bbox'][0]))


def _measure_v4(masks, probabilities=None, roi=None, angle_deg=0., gap_ratio=.3, paragraph_starts=(), margin_hint_image=None):
    ink = masks['handwriting']; h, w = ink.shape
    roi = rect(roi, w, h)
    if not -15 <= angle_deg <= 15 or not .1 <= gap_ratio <= 1.5:
        raise ValueError('Tham số nhóm dòng/từ ngoài phạm vi hỗ trợ.')
    analysis_ink = ink.copy()
    outside = None
    if roi:
        x1,y1,x2,y2 = roi
        analysis_ink[:] = 0; analysis_ink[y1:y2,x1:x2] = ink[y1:y2,x1:x2]
        outside = int(np.count_nonzero(ink)-np.count_nonzero(analysis_ink))
    bands = horizontal_ink_bands(analysis_ink, angle_deg, minimum_width_ratio=.04, minimum_density_ratio=.0015)
    lines = []; gaps = []
    rotated = None
    if bands:
        matrix = bands[0]['deskew_matrix']; inverse = cv2.invertAffineTransform(matrix)
        rotated = cv2.warpAffine(analysis_ink, matrix, (w, h), flags=cv2.INTER_NEAREST)
        for index, band in enumerate(bands, 1):
            left,right,top,bottom = band['left'],band['right'],band['top'],band['bottom']
            rows = rotated[top:bottom,left:right]
            occupied = np.any(rows > 0, axis=0)
            chars = spans(occupied); groups = []
            threshold = max(2., (bottom-top)*gap_ratio)
            for a,b in chars:
                if groups and a-groups[-1][1] < threshold:
                    groups[-1][1] = int(b)
                else: groups.append([int(a),int(b)])
            word_gaps = [float(b[0]-a[1]) for a,b in zip(groups,groups[1:])]
            gaps.extend(word_gaps)
            polygons = [polygon_box([left+a,top,left+b,bottom], inverse,w,h) for a,b in groups]
            lines.append(dict(id=f'L{index:03d}', polygon=polygon_box([left,top,right,bottom], inverse,w,h),
                              deskewed_bbox=[left,top,right,bottom], center_y=band['center_y'],
                              ink_pixels=band['ink_pixels'], height_px=bottom-top, left_px=left, right_px=right,
                              word_like_groups=[dict(polygon=p) for p in polygons], estimated_word_gap_px=word_gaps))
    heights = [ln['height_px'] for ln in lines]
    line_height = float(np.median(heights)) if heights else None
    pitch = [b['center_y']-a['center_y'] for a,b in zip(lines,lines[1:])]
    reference_left = float(np.percentile([ln['left_px'] for ln in lines], 25)) if lines else None
    manual = set(paragraph_starts)
    unknown = manual-{ln['id'] for ln in lines}
    if unknown: raise ValueError('Dòng đầu đoạn không còn tồn tại: '+', '.join(sorted(unknown)))
    for i, line in enumerate(lines):
        shift = line['left_px']-reference_left
        line['offset_from_content_left_px'] = round(shift, 3)
        line['offset_in_line_heights'] = round(shift/max(1, line_height), 3)
        line['paragraph_start'] = line['id'] in manual
        line['paragraph_candidate'] = bool(shift > .6*max(1,line_height) or (i and pitch and pitch[i-1] > 1.5*np.median(pitch)))
        line['paragraph_role_source'] = 'manual' if manual else 'unconfirmed_geometric_candidate'
    regions = {}
    from colab.pilot_segmentation import CHANNELS
    for name in ('correction','whiteout','correction_pen','writer_dirt'):
        p = None if probabilities is None else probabilities[CHANNELS.index(name)]
        regions[name] = connected_regions(masks[name], p)
    margin_hint = None
    if margin_hint_image is not None:
        scale = min(1.,1600/max(h,w)); size = (max(1,round(w*scale)),max(1,round(h*scale)))
        sample = cv2.resize(margin_hint_image, size) if scale < 1 else margin_hint_image
        hint = _find_vertical_margin_hint(cv2.cvtColor(sample, cv2.COLOR_RGB2BGR))
        if hint:
            margin_hint = dict(x=round(hint['x']/scale,2), strength=hint['strength'],
                               source=hint['source'], status='image_heuristic_unconfirmed_not_segmentation')
    return dict(schema='pilot-real-features/1', coordinate_space='working_image_pixels_xy_top_left',
                source='uploaded_image_and_predicted_masks_only', score=None,
                scoring_status='measurements_only_no_teacher_calibrated_segmentation_rubric',
                writing_roi=roi, roi_source='manual' if roi else 'not_provided',
                paragraph_start_ids=sorted(manual), line_count=len(lines), word_like_group_count=sum(len(l['word_like_groups']) for l in lines),
                line_height_px=summary(heights), line_pitch_px=summary(pitch), estimated_word_gap_px=summary(gaps),
                content_left_reference_px=reference_left,
                continuation_left_offset_px=summary([ln['offset_from_content_left_px'] for ln in lines if not ln['paragraph_start']]),
                manual_paragraph_indent_px=summary([ln['offset_from_content_left_px'] for ln in lines if ln['paragraph_start']]),
                overflow_handwriting_pixels=outside,
                overflow_handwriting_fraction=None if outside is None else round(outside/max(1,np.count_nonzero(ink)),6),
                class_pixel_counts={name:int(np.count_nonzero(mask)) for name,mask in masks.items()},
                class_image_area_fraction={name:round(float(np.count_nonzero(mask))/ink.size,6) for name,mask in masks.items()},
                regions=regions, lines=lines, vertical_margin_hint=margin_hint,
                settings=dict(angle_deg=angle_deg, word_gap_ratio=gap_ratio),
                limitations=['Line/word grouping uses mask projections, without OCR; crossed/touching lines and perspective can merge groups.',
                             'A word-like group is not a linguistic Vietnamese word. Distances are pixel diagnostics, not scores.',
                             'Paper margins/overflow require a manually confirmed writing ROI. Content alignment alone cannot establish paper boundaries.',
                             'Paragraph starts require manual confirmation; geometry candidates are not paragraph ground truth.',
                             'Printed text or ruling predicted as handwriting can bias these measurements.'])


def measure(masks, probabilities=None, roi=None, angle_deg=0., gap_ratio=.3, paragraph_starts=(),
            margin_hint_image=None, *, algorithm='v4', page_polygon=None, automatic_angle=True):
    """V4 remains the API default for reproducible baseline/legacy callers.

    V5 groups the whole selected page, retaining overflow. Its reliability gate
    suppresses downstream distance/alignment summaries, not raw candidate lines.
    """
    from time import perf_counter
    from .pilot_page import partition,polygon_mask
    from .pilot_lines_v5 import detect_lines
    started=perf_counter()
    if algorithm not in ('v4','v5'):raise ValueError('Thuật toán phải là v4 hoặc v5.')
    if not -15<=angle_deg<=15 or not .1<=gap_ratio<=1.5:raise ValueError('Tham số nhóm dòng/từ ngoài phạm vi hỗ trợ.')
    parts=partition(masks['handwriting'],page_polygon,roi)
    scoped={n:np.where(polygon_mask(page_polygon,m.shape)>0,m,0).astype(np.uint8) for n,m in masks.items()}
    if algorithm=='v4':
        result=_measure_v4(scoped,probabilities,roi,angle_deg,gap_ratio,paragraph_starts,margin_hint_image)
        result['algorithm']='v4';result['reliability']={'status':'legacy_unvalidated','confidence':None,'reasons':['V4 projection baseline; no reliability model']}
    else:
        detection=detect_lines(parts['main_page_mask'],None if automatic_angle else angle_deg,gap_ratio)
        lines=detection['lines'];reliable=detection['status'] in ('estimated','empty')
        heights=[l['height_px'] for l in lines];pitch=[b['center_y']-a['center_y'] for a,b in zip(lines,lines[1:])]
        reference=float(np.percentile([l['left_px'] for l in lines],25)) if lines else None
        manual=set(paragraph_starts)
        if manual-{l['id'] for l in lines}:raise ValueError('Dòng đầu đoạn không còn tồn tại.')
        for i,l in enumerate(lines):
            shift=l['left_px']-reference
            l.update(offset_from_content_left_px=round(shift,3) if reliable else None,
                offset_in_line_heights=round(shift/max(1,detection['character_height_px']),3) if reliable else None,
                paragraph_start=l['id'] in manual,paragraph_candidate=bool(reliable and shift>detection['character_height_px']*.6),
                paragraph_role_source='manual' if manual else 'unconfirmed_geometric_candidate')
            if not reliable:l['estimated_word_gap_px']=None
        regions={n:connected_regions(scoped[n]) for n in ('correction','whiteout','correction_pen','writer_dirt') if n in scoped}
        result=dict(schema='pilot-real-features/2',algorithm='v5',algorithm_version=detection['version'],
            coordinate_space='working_image_pixels_xy_top_left',source='uploaded_image_and_predicted_masks_only',
            score=None,scoring_status='measurements_only_no_teacher_calibrated_segmentation_rubric',
            line_count=len(lines),word_like_group_count=sum(len(l['word_like_groups']) for l in lines),lines=lines,
            candidate_line_count=len(lines),accepted_line_count=len(lines) if reliable else None,
            accepted_word_like_group_count=sum(len(l['word_like_groups']) for l in lines) if reliable else None,
            geometry_usable=reliable,
            paragraph_start_ids=sorted(manual),line_height_px=summary(heights) if reliable else None,
            line_pitch_px=summary(pitch) if reliable else None,
            estimated_word_gap_px=summary([g for l in lines for g in l['estimated_word_gap_px']]) if reliable else None,
            content_left_reference_px=reference if reliable else None,
            continuation_left_offset_px=summary([l['offset_from_content_left_px'] for l in lines if not l['paragraph_start']]) if reliable else None,
            manual_paragraph_indent_px=summary([l['offset_from_content_left_px'] for l in lines if l['paragraph_start']]) if reliable else None,
            class_pixel_counts={n:int(np.count_nonzero(m)) for n,m in scoped.items()},
            class_image_area_fraction={n:round(float(np.count_nonzero(m))/m.size,6) for n,m in scoped.items()},
            regions=regions,vertical_margin_hint=None,
            reliability=dict(status=detection['status'],confidence=detection['confidence'],reasons=detection['reasons'],
                             kind='heuristic_not_calibrated_accuracy'),
            uncertain_regions=detection['uncertain_regions'],
            vertical_ruling_diagnostic=detection['vertical_ruling_diagnostic'],
            analysis_transform=dict(working_to_deskewed=detection.get('deskew_matrix',[[1.,0.,0.],[0.,1.,0.]]),
                                    deskewed_to_working=detection.get('inverse_deskew_matrix',[[1.,0.,0.],[0.,1.,0.]]),
                                    output_polygons_space='working_image_pixels_xy_top_left'),
            detached_components_attached=detection.get('detached_components_attached',0),
            settings=dict(angle_deg=detection['angle_deg'],automatic_angle=automatic_angle,word_gap_ratio=gap_ratio,
                          character_height_px=detection['character_height_px'],estimated_pitch_px=detection['pitch_px']),
            unassigned_ink_pixels=detection.get('unassigned_ink_pixels',0),
            limitations=['Estimated line/group geometry, not OCR or a teacher score.',
                         'Printed ink and missing handwriting remain segmentation errors.',
                         'Candidate baselines are text-body estimates, not traced pen baselines.',
                         'Needs-review results suppress spacing/alignment summaries.'])
    count=parts['counts'];outside=count['outside_writing_roi_handwriting_pixels']
    result.update(page_polygon=parts['page_polygon'],writing_roi=roi,roi_source='manual' if roi is not None else 'not_provided',
        page_selection_status=parts['page_selection_status'],page_membership=count,
        outside_page_interpretation=parts['outside_page_interpretation'],
        overflow_handwriting_pixels=outside,
        overflow_handwriting_fraction=None if outside is None else round(outside/max(1,count['main_page_handwriting_pixels']),6),
        processing_seconds=round(perf_counter()-started,6))
    return result
