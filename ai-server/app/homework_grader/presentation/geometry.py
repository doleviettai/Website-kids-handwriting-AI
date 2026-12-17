"""Hình học OBB dùng chung cho suy luận, chấm điểm và đối chiếu nhãn tay."""

import cv2
import numpy as np


def polygon(points):
    pts = np.asarray(points, dtype=np.float32)
    if pts.shape != (4, 2) or not np.isfinite(pts).all():
        raise ValueError("OBB phải có bốn đỉnh hữu hạn.")
    hull = cv2.convexHull(pts).reshape(-1, 2)
    if len(hull) != 4 or cv2.contourArea(hull) < 1.0:
        raise ValueError("OBB suy biến hoặc không có diện tích.")
    return hull


def box_geometry(points):
    pts = polygon(points)
    edges = np.roll(pts, -1, axis=0) - pts
    lengths = np.linalg.norm(edges, axis=1)
    longest = edges[int(np.argmax(lengths))].copy()
    if longest[0] < 0:
        longest *= -1
    angle = float(np.degrees(np.arctan2(longest[1], longest[0])))
    order = np.argsort(lengths)
    center = pts.mean(axis=0)
    return {
        "pts": pts, "cx": float(center[0]), "cy": float(center[1]),
        "width": float(lengths[order[2:]].mean()),
        "height": float(lengths[order[:2]].mean()),
        "x_left": float(pts[np.argsort(pts[:, 0])[:2], 0].mean()),
        "angle_deg": angle, "area": float(cv2.contourArea(pts)),
    }


def overlap(first, second):
    a, b = polygon(first), polygon(second)
    intersection = max(0.0, float(cv2.intersectConvexConvex(a, b)[0]))
    area_a, area_b = float(cv2.contourArea(a)), float(cv2.contourArea(b))
    intersection = min(intersection, area_a, area_b)
    return (intersection / max(area_a + area_b - intersection, 1e-6),
            intersection / max(min(area_a, area_b), 1e-6))


def angle_distance(first, second):
    return abs((first - second + 90) % 180 - 90)


def project(points, angle):
    radians = np.radians(angle)
    axes = np.array([[np.cos(radians), -np.sin(radians)],
                     [np.sin(radians), np.cos(radians)]])
    return np.asarray(points, dtype=float) @ axes


def union_area(boxes, image_shape=None):
    """Diện tích hợp trên lưới pixel; tránh cộng lặp phần vết xóa chồng nhau."""
    if not boxes:
        return 0.0
    pts = [polygon(box) for box in boxes]
    if image_shape is not None:
        height, width = image_shape[:2]
        origin = np.zeros(2)
    else:
        combined = np.concatenate(pts)
        origin = np.floor(combined.min(axis=0))
        width, height = np.ceil(combined.max(axis=0) - origin + 1).astype(int)
    if height <= 0 or width <= 0 or height * width > 32_000_000:
        raise ValueError("Vùng OBB quá lớn để tính diện tích hợp.")
    mask = np.zeros((height, width), np.uint8)
    for box in pts:
        cv2.fillConvexPoly(mask, np.rint(box - origin).astype(np.int32), 1)
    return float(np.count_nonzero(mask))


def match_boxes(predictions, references, iou_threshold=0.5):
    """Ghép một-một tối đa số cặp, cùng lớp, tại ngưỡng rotated IoU.

    Trả về (prediction_index, reference_index, iou); không ưu tiên nhóm nặng
    khi ghép nên một hộp lớn không được tính đúng cho nhiều vết tham chiếu.
    """
    edges = {}
    for pi, pred in enumerate(predictions):
        candidates = []
        for ri, ref in enumerate(references):
            if pred["class_id"] == ref["class_id"]:
                iou, _ = overlap(pred["obb"], ref["obb"])
                if iou >= iou_threshold:
                    candidates.append((ri, iou))
        edges[pi] = sorted(candidates, key=lambda pair: (-pair[1], pair[0]))
    assigned = {}

    def augment(pi, visited):
        for ri, iou in edges[pi]:
            if ri in visited:
                continue
            visited.add(ri)
            if ri not in assigned or augment(assigned[ri][0], visited):
                assigned[ri] = (pi, iou)
                return True
        return False

    order = sorted(edges, key=lambda i: (-predictions[i].get("confidence", 0), i))
    for pi in order:
        augment(pi, set())
    return sorted((pi, ri, iou) for ri, (pi, iou) in assigned.items())


def ink_segmentation_mask(paper):
    """Return a binary BGR-paper ink mask, suppressing pale printed rules."""
    image = np.asarray(paper)
    if image.ndim != 3 or image.shape[2] != 3 or image.dtype != np.uint8:
        raise ValueError("Paper must be a uint8 BGR image.")
    height, width = image.shape[:2]
    if min(height, width) < 3:
        return np.zeros((height, width), np.uint8)

    gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
    lab = cv2.cvtColor(image, cv2.COLOR_BGR2LAB)
    hsv = cv2.cvtColor(image, cv2.COLOR_BGR2HSV)
    block = min(51, min(height, width) if min(height, width) % 2 else min(height, width) - 1)
    block = max(3, block if block % 2 else block - 1)
    adaptive = cv2.adaptiveThreshold(gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
                                     cv2.THRESH_BINARY_INV, block, 18)
    lightness = lab[:, :, 0]
    local_background = cv2.GaussianBlur(lightness, (0, 0), max(2.0, min(height, width) / 100))
    local_contrast = cv2.subtract(local_background, lightness)
    hue, saturation, value = cv2.split(hsv)
    blue_purple = ((hue >= 82) & (hue <= 169) & (saturation >= 55)
                   & (value <= 210) & (local_contrast >= 9))
    high_contrast = (local_contrast >= 18) | (gray < 155)
    dark_ink = cv2.bitwise_and(adaptive, high_contrast.astype(np.uint8) * 255)
    ink = cv2.bitwise_or(dark_ink, blue_purple.astype(np.uint8) * 255)

    # Notebook rules are long, thin, and nearly page-spanning; remove those traces
    # while retaining short handwriting strokes and local letter components.
    horizontal_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (max(32, width // 4), 1))
    vertical_kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (1, max(32, height // 4)))
    horizontal = cv2.morphologyEx(ink, cv2.MORPH_OPEN, horizontal_kernel)
    vertical = cv2.morphologyEx(ink, cv2.MORPH_OPEN, vertical_kernel)
    rules = cv2.bitwise_or(horizontal, vertical)
    return cv2.bitwise_and(ink, cv2.bitwise_not(rules))


def horizontal_ink_bands(mask, angle_deg=0.0, *, minimum_width_ratio=0.15,
                         minimum_density_ratio=0.08):
    """Project ink perpendicular to page slant and return supported row bands."""
    binary = (np.asarray(mask) > 0).astype(np.uint8) * 255
    if binary.ndim != 2:
        raise ValueError("Ink mask must be a single-channel image.")
    height, width = binary.shape
    if not height or not width:
        return []
    center = (width / 2.0, height / 2.0)
    rotation = cv2.getRotationMatrix2D(center, float(angle_deg), 1.0)
    deskewed = cv2.warpAffine(binary, rotation, (width, height), flags=cv2.INTER_NEAREST,
                              borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    counts = np.count_nonzero(deskewed, axis=1)
    active = (counts >= max(3, int(width * minimum_density_ratio))).astype(np.uint8)
    active = cv2.morphologyEx(active[:, None], cv2.MORPH_CLOSE,
                              np.ones((3, 1), np.uint8))[:, 0]
    transitions = np.diff(np.r_[0, active.astype(np.int16), 0])
    starts, ends = np.flatnonzero(transitions == 1), np.flatnonzero(transitions == -1)
    bands = []
    for top, bottom in zip(starts, ends):
        region = deskewed[top:bottom]
        xs = np.flatnonzero(np.any(region > 0, axis=0))
        if len(xs) < width * minimum_width_ratio:
            continue
        bands.append({"top": int(top), "bottom": int(bottom),
                      "center_y": float((top + bottom) / 2),
                      "left": int(xs[0]), "right": int(xs[-1] + 1),
                      "ink_pixels": int(np.count_nonzero(region)),
                      "deskew_matrix": rotation})
    return bands
