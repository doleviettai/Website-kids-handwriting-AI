"""Manual page membership and writing-area geometry, independent of inference."""
import cv2
import numpy as np


def polygon(value,width,height):
    if value is None:return None
    a=np.asarray(value,dtype=np.float64)
    if a.ndim!=2 or a.shape[1]!=2 or not 3<=len(a)<=64 or not np.isfinite(a).all():
        raise ValueError('Polygon cần 3–64 đỉnh hữu hạn [x,y].')
    if (a[:,0]<0).any() or (a[:,0]>width).any() or (a[:,1]<0).any() or (a[:,1]>height).any():
        raise ValueError('Đỉnh polygon phải nằm trong ảnh làm việc.')
    if len(np.unique(a,axis=0))!=len(a):raise ValueError('Polygon có đỉnh trùng.')
    def cross(u,v):return float(u[0]*v[1]-u[1]*v[0])
    def intersect(p,q,r,s):
        u,v=q-p,s-r;d=cross(u,v)
        if abs(d)<1e-9:
            return abs(cross(r-p,u))<1e-9 and np.all(np.maximum(np.minimum(p,q),np.minimum(r,s))<=np.minimum(np.maximum(p,q),np.maximum(r,s))+1e-9)
        t,z=cross(r-p,v)/d,cross(r-p,u)/d
        return -1e-9<=t<=1+1e-9 and -1e-9<=z<=1+1e-9
    for i in range(len(a)):
        for j in range(i+1,len(a)):
            if j==i+1 or (i==0 and j==len(a)-1):continue
            if intersect(a[i],a[(i+1)%len(a)],a[j],a[(j+1)%len(a)]):
                raise ValueError('Polygon tự cắt; hãy chọn các đỉnh theo thứ tự quanh trang.')
    if abs(cv2.contourArea(a.astype(np.float32)))<4:raise ValueError('Polygon quá nhỏ hoặc thẳng hàng.')
    return a.tolist()


def polygon_mask(value,shape):
    h,w=shape;result=np.ones((h,w),np.uint8)*255 if value is None else np.zeros((h,w),np.uint8)
    if value is not None:cv2.fillPoly(result,[np.rint(polygon(value,w,h)).astype(np.int32)],255)
    return result


def partition(mask,page_polygon=None,writing_roi=None):
    """No destructive crop. All returned images are new arrays in input coordinates."""
    h,w=mask.shape;page=polygon(page_polygon,w,h)
    if writing_roi is not None and np.asarray(writing_roi).shape==(4,):
        x1,y1,x2,y2=writing_roi
        if x2<=x1 or y2<=y1:raise ValueError('Writing ROI cần x1<x2, y1<y2.')
        writing_roi=[[x1,y1],[x2,y1],[x2,y2],[x1,y2]]
    roi=polygon(writing_roi,w,h)
    page_mask=polygon_mask(page,(h,w))>0;writing=polygon_mask(roi,(h,w))>0
    ink=mask>0
    main=ink&page_mask;outside=main&~writing if roi is not None else np.zeros_like(ink)
    other=ink&~page_mask
    return dict(page_polygon=page,writing_roi=roi,main_page_mask=main.astype(np.uint8)*255,
        outside_writing_roi_mask=outside.astype(np.uint8)*255,other_page_mask=other.astype(np.uint8)*255,
        counts=dict(main_page_handwriting_pixels=int(main.sum()),
                    outside_writing_roi_handwriting_pixels=int(outside.sum()) if roi is not None else None,
                    outside_selected_page_handwriting_pixels=int(other.sum())),
        page_selection_status='manual_confirmed' if page is not None else 'not_selected_full_image',
        outside_page_interpretation='Predicted ink outside selected page; may include adjacent-page ink or segmentation false positives')


def transform_points(points,matrix):
    matrix=np.asarray(matrix,np.float64)
    if matrix.shape==(2,3):matrix=np.vstack([matrix,[0,0,1]])
    if matrix.shape!=(3,3) or not np.isfinite(matrix).all() or abs(np.linalg.det(matrix))<1e-12:
        raise ValueError('Ma trận biến đổi không khả nghịch.')
    a=np.asarray(points,np.float64).reshape(1,-1,2)
    mapped=cv2.perspectiveTransform(a,matrix)[0]
    return mapped.tolist()
