"""Text-line analysis on a copy of a mask. No segmentation edits.

Local density peaks seed lines even when ascenders/diacritics touch vertically.
Thin/elongated components have limited seed influence, but their pixels are
retained in the input and assigned to a candidate or marked uncertain.
Long vertical traces are flagged for review, never classified as confirmed FP.
"""
import cv2
import numpy as np

VERSION = 'local-density/5.1.2'


def smooth(a, sigma):
    return cv2.GaussianBlur(np.asarray(a,np.float32).reshape(-1,1),(1,0),max(.5,sigma)).ravel()


def runs(a):
    d=np.diff(np.r_[0,np.asarray(a,dtype=np.int16),0])
    return list(zip(np.flatnonzero(d==1),np.flatnonzero(d==-1)))


def peaks(a, distance, prominence):
    candidates=np.flatnonzero((a>=np.r_[a[0],a[:-1]]) & (a>np.r_[a[1:],a[-1]]))
    radius=max(2,round(distance*1.3));selected=[]
    for y in sorted(candidates,key=lambda y:-a[y]):
        left=a[max(0,y-radius):y+1].min();right=a[y:min(len(a),y+radius+1)].min()
        if a[y]-max(left,right)<prominence:continue
        if all(abs(y-q)>=distance for q in selected):selected.append(int(y))
    return sorted(selected)


def scale_of(binary):
    _,_,stats,_=cv2.connectedComponentsWithStats(binary,8)
    s=stats[1:];h,w=binary.shape
    s=s[(s[:,4]>=5)&(s[:,3]>=3)&(s[:,3]<h*.15)&(s[:,2]>=2)&(s[:,2]<w*.8)]
    if not len(s):return 8.
    heights=s[:,3];weights=np.sqrt(s[:,4]).clip(1,40);order=np.argsort(heights)
    return float(np.clip(heights[order][np.searchsorted(np.cumsum(weights[order]),weights.sum()*.55)],4,100))


def density(binary,scale):
    h,w=binary.shape
    # In severely contaminated predictions, columns covered almost everywhere
    # can flatten the real text peaks. Limit their seed votes without deleting
    # pixels from the raw/analysis masks or inventing missing handwriting.
    weighted=binary
    if float(np.mean(binary))>.22:
        column_support=np.mean(binary,axis=0)
        weighted=binary.astype(np.float32)*(1-column_support[None,:])**4
    # A vertical strip contributes an almost constant term, not a row peak.
    windows=[]
    for left in range(0,w,max(16,w//8)):
        p=np.sum(weighted[:,left:min(w,left+max(16,w//8))],axis=1).astype(np.float32)
        if p.max()<max(3,scale*.3):continue
        p=smooth(p,scale*.12)
        p=np.maximum(0,p-np.percentile(p,10))
        normal=max(1,float(np.percentile(p[p>0],90))) if np.any(p>0) else 1
        windows.append(np.minimum(p/normal,1.5))
    if not windows:return np.zeros(h,np.float32)
    return np.mean(windows,axis=0)


def vertical_ruling_suspicions(binary, scale):
    """Locate long, possibly broken vertical traces; do NOT remove their pixels.

    A mask alone cannot prove that a trace is paper rather than pen. This is a
    conservative review signal, not a paper-line segmentation head or a cleaned
    handwriting mask. Ordinary ascenders are too short to satisfy the span gate.
    Work before text deskew: paper and handwriting can have different angles.
    """
    h,w=binary.shape;factor=min(1.,1600/max(h,w))
    source=cv2.resize(binary,(max(1,round(w*factor)),max(1,round(h*factor))),
                      interpolation=cv2.INTER_NEAREST) if factor<1 else binary
    sh,sw=source.shape;local_scale=scale*factor
    fragments=cv2.morphologyEx(source,cv2.MORPH_OPEN,
        np.ones((max(4,round(local_scale*.45)),1),np.uint8))
    minimum_span=max(70,round(sh*.25),round(local_scale*6))
    segments=cv2.HoughLinesP(fragments,1,np.pi/720,threshold=max(15,round(sh*.06)),
        minLineLength=minimum_span,maxLineGap=max(4,round(local_scale*1.5)))
    found=[]
    if segments is not None:
        for x1,y1,x2,y2 in sorted(segments.reshape(-1,4),key=lambda p:-abs(int(p[3])-int(p[1]))):
            x1,y1,x2,y2=map(int,(x1,y1,x2,y2))
            if y2<y1:x1,x2,y1,y2=x2,x1,y2,y1
            span=y2-y1
            if span<minimum_span or abs(x2-x1)>span*.15:continue
            center=(x1+x2)/2
            if any(abs(center-r['_center'])<max(4,local_scale*.4) for r in found):continue
            yy=np.arange(y1,y2+1);xx=np.rint(x1+(x2-x1)*(yy-y1)/span).astype(int)
            support=np.max(np.stack([fragments[yy,np.clip(xx+dx,0,sw-1)] for dx in (-1,0,1)]),axis=0)
            coverage=float(support.mean())
            occupied_bins=sum(float(part.mean())>=.25 for part in np.array_split(support,8))
            if coverage<.5 or occupied_bins<7:continue
            pad=max(2.,local_scale*.12)
            box=[max(0.,min(x1,x2)-pad)/factor,max(0.,y1-pad)/factor,
                 min(float(sw),max(x1,x2)+pad+1)/factor,min(float(sh),y2+pad+1)/factor]
            found.append(dict(_center=center,bbox=[round(min(limit,v),3) for v,limit in zip(box,(w,h,w,h))],
                polyline=[[round(x1/factor,3),round(y1/factor,3)],[round(x2/factor,3),round(y2/factor,3)]],
                span_px=round(span/factor,3),fragment_support_fraction=round(coverage,4),
                occupied_span_bins=int(occupied_bins)))
    regions=[]
    for r in sorted(found,key=lambda r:r['_center']):
        r.pop('_center');regions.append(dict(id=f'VR{len(regions)+1:03d}',
            kind='suspected_vertical_ruling',reason='Long vertical trace in handwriting prediction; inspect paper/pen origin',**r))
    return dict(status='needs_review' if regions else 'no_long_vertical_trace_found',
        source='predicted_handwriting_mask_only',confirmed_false_positive=False,
        raw_mask_modified=False,count=len(regions),regions=regions,
        limitation='May include pen strokes, borders or page edges; absence is not proof of a correct segmentation.')


def detect_lines(mask, angle_deg=None, gap_ratio=.3):
    """Return JSON measurements plus temporary analysis rasters, never mutate mask."""
    binary=(np.asarray(mask)>0).astype(np.uint8);h,w=binary.shape
    original_pixels=int(binary.sum());scale=scale_of(binary)
    if original_pixels<max(18,scale*2):
        return dict(version=VERSION,lines=[],status='empty',confidence=1.,angle_deg=0.,
                    character_height_px=scale,pitch_px=None,reasons=[],uncertain_regions=[],
                    vertical_ruling_diagnostic=vertical_ruling_suspicions(binary,scale),
                    analysis_mask=np.asarray(mask).copy(),assignment=np.zeros_like(binary,np.int32))
    ruling=vertical_ruling_suspicions(binary,scale)
    # Angle is inferred from ink density; no annotation or paper geometry input.
    small=cv2.resize(binary,(max(1,round(w*min(1,900/w))),max(1,round(h*min(1,900/w)))) ,interpolation=cv2.INTER_NEAREST)
    factor=small.shape[1]/w
    def rotated(angle,small_only=False):
        source=small if small_only else binary;hh,ww=source.shape
        matrix=cv2.getRotationMatrix2D((ww/2,hh/2),float(angle),1.)
        return cv2.warpAffine(source,matrix,(ww,hh),flags=cv2.INTER_NEAREST),matrix
    if angle_deg is None:
        scores=[]
        for angle in np.arange(-6,6.01,.5):
            b,_=rotated(angle,True);p=density(b,scale*factor)
            scores.append((float(np.mean(np.diff(p)**2)),float(angle)))
        angle_deg=max(scores)[1]
    desk,matrix=rotated(angle_deg);inverse=cv2.invertAffineTransform(matrix)
    profile=density(desk,scale)
    centers=peaks(profile,max(4,scale*.85),max(.025,float(profile.max())*.14))
    # Reject a few specks and line-shaped seed evidence; retain all raw pixels.
    valid=[]
    for c in centers:
        y0,y1=max(0,round(c-scale*.55)),min(h,round(c+scale*.55)+1)
        patch=desk[y0:y1];_,_,stats,_=cv2.connectedComponentsWithStats(patch,8)
        components=stats[1:]
        plausible=components[(components[:,4]>=max(4,scale*.2)) &
            (components[:,3]>=max(2,scale*.22)) & (components[:,2]>=2)]
        body_rows=int(np.count_nonzero(np.sum(patch,axis=1)>=max(4,scale)))
        if len(plausible) and plausible[:,4].sum()>=max(12,scale*1.5) and body_rows>=max(3,scale*.4):valid.append(c)
    centers=valid
    if not centers:
        return dict(version=VERSION,lines=[],status='needs_review',confidence=0.,angle_deg=float(angle_deg),
            character_height_px=scale,pitch_px=None,reasons=['No supported text-line seed'],
            uncertain_regions=[dict(bbox=[0,0,w,h],reason='Unsupported ink'),*ruling['regions']],
            vertical_ruling_diagnostic=ruling,analysis_mask=np.asarray(mask).copy(),
            assignment=np.zeros_like(binary,np.int32))
    pitch=float(np.median(np.diff(centers))) if len(centers)>1 else None
    labels=np.zeros((h,w),np.int32);ys,xs=np.nonzero(desk)
    # Nearest text-body ridge. Marks/components cannot glue all ridges together.
    boundaries=(np.array(centers[:-1])+np.array(centers[1:]))/2
    membership=np.searchsorted(boundaries,ys)
    distance=np.abs(ys-np.array(centers)[membership])
    supported=distance<=max(scale*.95,(pitch or scale*1.8)*.57)
    labels[ys[supported],xs[supported]]=membership[supported]+1
    # Detached marks vote for nearby text bodies at the same x, not just the
    # closest page-wide y band. Components spanning bodies remain pixel-split.
    cc_count,cc_map,cc_stats,cc_centers=cv2.connectedComponentsWithStats(desk,8)
    mark_count=0
    for index in range(1,cc_count):
        x,y,cw,ch,area=map(int,cc_stats[index]);cx,cy=cc_centers[index]
        if not (2<=area<=scale*scale*.4 and ch<=scale*.65 and cw<=scale):continue
        options=[]
        for li,c in enumerate(centers):
            if abs(c-cy)>scale*1.65:continue
            body=desk[max(0,round(c-scale*.3)):min(h,round(c+scale*.4)+1),max(0,round(x-scale*.2)):min(w,round(x+cw+scale*.2)+1)]
            evidence=int(body.sum())
            if evidence>=max(3,area):
                score=abs(c-cy)/scale-min(1,evidence/max(1,scale*cw))*.45
                options.append((score,li))
        if options:
            li=min(options)[1];cut=labels[y:y+ch,x:x+cw];cut[cc_map[y:y+ch,x:x+cw]==index]=li+1;mark_count+=1
    lines=[];weak=[]
    def points(p):
        out=cv2.transform(np.asarray([p],np.float32),inverse)[0]
        out[:,0]=np.clip(out[:,0],0,w);out[:,1]=np.clip(out[:,1],0,h)
        return out.round(3).tolist()
    for k,c in enumerate(centers,1):
        yy,xx=np.nonzero(labels==k)
        if not len(xx):continue
        top,bottom=int(yy.min()),int(yy.max())+1
        local=(labels[top:bottom]==k).astype(np.uint8)
        count,cc,stats,_=cv2.connectedComponentsWithStats(local,8)
        # Envelope/group votes use supported body components. Marks and long
        # bridges are NOT erased from labels or raw mask. They can remain
        # outside the text envelope and are disclosed via diagnostics.
        eligible=np.zeros(count,bool)
        s=stats[1:]
        eligible[1:]=(s[:,4]>=max(3,scale*.25)) & ((s[:,3]<=scale*1.9)|(s[:,2]>=scale*.8))
        anchor=eligible[cc]
        ax=np.flatnonzero(np.any(anchor,axis=0))
        left,right=(int(ax.min()),int(ax.max())+1) if len(ax) else (int(xx.min()),int(xx.max())+1)
        height=bottom-top
        occupied=np.any(anchor[:,left:right],axis=0) if len(ax) else np.any(local[:,left:right],axis=0)
        pieces=runs(occupied);gaps=[b[0]-a[1] for a,b in zip(pieces,pieces[1:])]
        # Gap depends on character scale/local gaps, never page-band height.
        small_gaps=[g for g in gaps if g<scale*.8]
        threshold=max(2,scale*gap_ratio)
        if small_gaps:threshold=max(threshold,min(scale*.45,np.median(small_gaps)*1.6))
        groups=[]
        for a,b in pieces:
            if groups and a-groups[-1][1]<threshold:groups[-1][1]=int(b)
            else:groups.append([int(a),int(b)])
        baseline=[]
        for bx in np.linspace(left,right,min(12,max(2,round((right-left)/max(24,scale*4))))):
            x0,x1=max(left,round(bx-scale)),min(right,round(bx+scale)+1)
            y0,y1=max(0,round(c-scale*.5)),min(h,round(c+scale*.5)+1)
            local_y,local_x=np.nonzero(desk[y0:y1,x0:x1])
            center=float(np.median(local_y)+y0) if len(local_y)>=3 else c
            baseline.append([float(bx),center+scale*.28])
        line=dict(id=f'L{len(lines)+1:03d}',polygon=points([[left,top],[right,top],[right,bottom],[left,bottom]]),
            baseline=points(baseline),
            body_center=points([[left,c],[right,c]]),deskewed_bbox=[left,top,right,bottom],
            center_y=float(c),height_px=int(height),left_px=left,right_px=right,ink_pixels=int(len(xx)),
            word_like_groups=[dict(id=f'L{len(lines)+1:03d}G{i+1:03d}',polygon=points([[left+a,top],[left+b,top],[left+b,bottom],[left+a,bottom]])) for i,(a,b) in enumerate(groups)],
            estimated_word_gap_px=[float(b[0]-a[1]) for a,b in zip(groups,groups[1:])],
            confidence=1.,status='candidate')
        lines.append(line)
    row_fraction=float(np.mean(np.sum(desk,axis=1)>=max(3,w*.0015)))
    # Dense background false positives and single-page-sized bands are not reliable.
    reasons=[]
    if ruling['count']:reasons.append('Long vertical traces in handwriting mask; possible paper/grid false positives')
    if original_pixels/(h*w)>.22:reasons.append('High foreground occupancy; possible background false positives')
    if row_fraction>.93:reasons.append('Ink bridges most rows; segmentation/page selection needs review')
    if len(lines)==1 and lines[0]['height_px']>scale*3:reasons.append('Possible merged lines')
    if pitch and pitch<scale:reasons.append('Close/overlapping lines; check marks and insertions')
    confidence=max(.1,1-.24*len(reasons));status='needs_review' if reasons else 'estimated'
    for l in lines:l['confidence']=confidence;l['status']=status
    if reasons:weak=[dict(polygon=l['polygon'],reason='; '.join(reasons)) for l in lines]
    weak.extend(ruling['regions'])
    assignment=cv2.warpAffine(labels,inverse,(w,h),flags=cv2.INTER_NEAREST)
    return dict(version=VERSION,lines=lines,status=status,confidence=confidence,angle_deg=float(angle_deg),
        character_height_px=scale,pitch_px=pitch,reasons=reasons,uncertain_regions=weak,
        vertical_ruling_diagnostic=ruling,
        deskew_matrix=matrix.tolist(),inverse_deskew_matrix=inverse.tolist(),
        analysis_mask=np.asarray(mask).copy(),assignment=assignment,
        detached_components_attached=mark_count,
        unassigned_ink_pixels=int(np.count_nonzero(binary & (assignment==0))))
