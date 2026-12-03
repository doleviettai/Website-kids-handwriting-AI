import time
import cv2
import numpy as np


def check_image_sharpness(image_bgr, min_variance=75.0):
    """Kiểm tra độ nét khung hình bằng phương sai toán tử Laplacian."""
    gray = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2GRAY)
    variance = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    return variance >= min_variance, round(variance, 1)


def order_corner_points(pts):
    """Sắp xếp 4 điểm góc theo thứ tự chuẩn: [Trên-Trái, Trên-Phải, Dưới-Phải, Dưới-Trái]."""
    rect = np.zeros((4, 2), dtype="float32")
    s = pts.sum(axis=1)
    rect[0] = pts[np.argmin(s)]      # Top-Left
    rect[2] = pts[np.argmax(s)]      # Bottom-Right

    diff = np.diff(pts, axis=1)
    rect[1] = pts[np.argmin(diff)]   # Top-Right
    rect[3] = pts[np.argmax(diff)]   # Bottom-Left
    return rect


def detect_paper_corners(image_bgr, min_area_ratio=0.18):
    """
    Tự động nhận diện 4 góc tờ giấy trên mặt bàn.
    Sử dụng phép đóng hình thái học (Morphological Close) để xóa tạm nét chữ bên trong,
    giúp Canny chỉ bắt đúng đường bao ngoài cùng của tờ giấy.
    """
    orig_h, orig_w = image_bgr.shape[:2]
    target_h = 640.0
    scale = orig_h / target_h
    small = cv2.resize(image_bgr, (int(orig_w / scale), int(target_h)))

    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (9, 9))
    cleaned = cv2.morphologyEx(small, cv2.MORPH_CLOSE, kernel, iterations=3)

    gray = cv2.cvtColor(cleaned, cv2.COLOR_BGR2GRAY)
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    edged = cv2.Canny(blurred, 45, 140)
    edged = cv2.dilate(edged, np.ones((3, 3), np.uint8), iterations=1)

    contours, _ = cv2.findContours(edged, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    contours = sorted(contours, key=cv2.contourArea, reverse=True)[:5]

    min_area = (small.shape[0] * small.shape[1]) * min_area_ratio
    for cnt in contours:
        if cv2.contourArea(cnt) < min_area:
            continue
        peri = cv2.arcLength(cnt, True)
        approx = cv2.approxPolyDP(cnt, 0.02 * peri, True)
        if len(approx) == 4:
            corners = approx.reshape(4, 2).astype("float32") * scale
            return order_corner_points(corners), True

    return None, False


def dewarp_and_enhance_paper(image_bgr, corners, normalized_width=900):
    """Kéo phẳng tờ giấy về góc nhìn thẳng đứng và khử bóng đổ bằng CLAHE."""
    (tl, tr, br, bl) = corners
    raw_w = max(int(np.linalg.norm(br - bl)), int(np.linalg.norm(tr - tl)))
    raw_h = max(int(np.linalg.norm(tr - br)), int(np.linalg.norm(tl - bl)))

    aspect_ratio = raw_h / max(raw_w, 1)
    dst_w = normalized_width
    dst_h = int(normalized_width * aspect_ratio)

    dst_pts = np.array(
        [[0, 0], [dst_w - 1, 0], [dst_w - 1, dst_h - 1], [0, dst_h - 1]],
        dtype="float32",
    )

    M = cv2.getPerspectiveTransform(corners, dst_pts)
    warped = cv2.warpPerspective(image_bgr, M, (dst_w, dst_h))

    lab = cv2.cvtColor(warped, cv2.COLOR_BGR2LAB)
    l_ch, a_ch, b_ch = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=1.8, tileGridSize=(8, 8))
    enhanced = cv2.cvtColor(cv2.merge((clahe.apply(l_ch), a_ch, b_ch)), cv2.COLOR_LAB2BGR)
    return enhanced


def extract_yolo_obb_detections(yolo_result):
    """Chuẩn hóa đầu ra của Ultralytics YOLOv8-OBB sang danh sách dict."""
    detections = []
    if yolo_result.obb is not None:
        boxes_pts = yolo_result.obb.xyxyxyxy.cpu().numpy()
        class_ids = yolo_result.obb.cls.cpu().numpy().astype(int)
        for box, cls_id in zip(boxes_pts, class_ids):
            detections.append({
                "class_id": int(cls_id),
                "obb": box.tolist(),
            })
    return detections


class PaperStabilityTracker:
    """Theo dõi 4 góc tờ giấy đứng yên liên tục trong `hold_seconds` giây để kích hoạt chụp."""

    def __init__(self, hold_seconds=1.0, max_corner_drift_px=22.0):
        self.hold_seconds = hold_seconds
        self.max_drift = max_corner_drift_px
        self.anchor_corners = None
        self.smoothed_corners = None
        self.stable_start_time = None

    def reset(self):
        self.anchor_corners = None
        self.smoothed_corners = None
        self.stable_start_time = None

    def update(self, corners, is_sharp):
        if corners is None:
            self.reset()
            return 0.0, False, "Đưa toàn bộ tờ giấy vào khung hình...", None

        if self.smoothed_corners is None:
            self.smoothed_corners = corners.copy()
        else:
            self.smoothed_corners = 0.65 * self.smoothed_corners + 0.35 * corners

        if not is_sharp:
            self.stable_start_time = None
            self.anchor_corners = corners.copy()
            return 0.0, False, "Ảnh đang mờ, giữ yên để camera lấy nét...", self.smoothed_corners

        now = time.time()
        if self.anchor_corners is None:
            self.anchor_corners = corners.copy()
            self.stable_start_time = now
            return 0.0, False, "Đã nhận diện tờ giấy, giữ chắc tay...", self.smoothed_corners

        max_shift = float(np.max(np.linalg.norm(corners - self.anchor_corners, axis=1)))
        if max_shift <= self.max_drift:
            if self.stable_start_time is None:
                self.stable_start_time = now
            elapsed = now - self.stable_start_time
            progress = min(elapsed / self.hold_seconds, 1.0)
            if progress >= 1.0:
                return 1.0, True, "Đang chụp và phân tích...", self.smoothed_corners
            return progress, False, f"Giữ yên... ({elapsed:.1f}s / {self.hold_seconds:.1f}s)", self.smoothed_corners

        self.anchor_corners = corners.copy()
        self.stable_start_time = now
        return 0.0, False, "Tay đang rung, giữ cố định khung hình...", self.smoothed_corners

