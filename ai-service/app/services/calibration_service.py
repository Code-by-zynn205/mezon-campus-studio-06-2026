"""
Auto Scale Calibration bằng ArUco Fiducial Marker (5 cm x 5 cm) — Chống gian lận Zoom gần/xa & Lệch góc quay.

Nguyên lý:
- Farmer in thẻ chuẩn ArUco DICT_4X4_50 (ID=0, kích thước thật đúng 5.0 cm x 5.0 cm) dán lên thành khay trắng
  hoặc mép băng chuyền.
- Khi quay/chụp, dù người dùng zoom gần hay đặt camera cao/thấp, ô ArUco cũng phóng to/thu nhỏ đúng bằng tỷ lệ
  con tôm trong cùng mặt phẳng -> AI tự động tính:
      cm_per_px = 5.0 / side_px
      mm_per_px = 50.0 / side_px
- Đồng thời tính tỷ lệ méo phối cảnh (tilt_ratio = max_side / min_side): nếu góc quay bị nghiêng quá 18%
  sẽ trả về cảnh báo tiltWarning = True yêu cầu đặt camera vuông góc 90 độ.
"""

from typing import Any, Dict, Optional
import math
import cv2
import numpy as np

from app.config import PIXEL_TO_CM_RATIO, SEED_PIXEL_TO_MM_RATIO

DEFAULT_MARKER_SIZE_CM = 5.0


def _get_aruco_detector():
    aruco_dict = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
    params = cv2.aruco.DetectorParameters()
    return cv2.aruco.ArucoDetector(aruco_dict, params)


def detect_aruco_scale(
    frame_bgr: np.ndarray,
    marker_size_cm: float = DEFAULT_MARKER_SIZE_CM,
) -> Dict[str, Any]:
    """Phát hiện mã ArUco 5x5cm trong khung hình để tự động hiệu chỉnh tỷ lệ cm/px & mm/px."""
    fallback = {
        "calibrated": False,
        "mode": "fixed_default",
        "markerId": None,
        "markerSizeCm": float(marker_size_cm),
        "sidePx": None,
        "cmPerPx": float(PIXEL_TO_CM_RATIO),
        "mmPerPx": float(SEED_PIXEL_TO_MM_RATIO),
        "tiltRatio": 1.0,
        "tiltWarning": False,
        "message": "Chưa phát hiện thẻ chuẩn ArUco 5x5cm — đang dùng hệ số hiệu chỉnh chuẩn cố định.",
        "corners": None,
    }

    if frame_bgr is None or frame_bgr.size == 0 or not hasattr(cv2, "aruco"):
        return fallback

    try:
        gray = cv2.cvtColor(frame_bgr, cv2.COLOR_BGR2GRAY) if frame_bgr.ndim == 3 else frame_bgr
        detector = _get_aruco_detector()
        corners, ids, _ = detector.detectMarkers(gray)
        if ids is None or len(ids) == 0 or not corners:
            return fallback

        # Chọn marker lớn nhất/rõ nhất trong khung hình
        best_idx = 0
        best_area = -1.0
        for idx, c in enumerate(corners):
            pts = c.reshape(4, 2)
            area = float(cv2.contourArea(pts.astype(np.float32)))
            if area > best_area:
                best_area = area
                best_idx = idx

        pts = corners[best_idx].reshape(4, 2)
        sides = [
            math.hypot(pts[(i + 1) % 4][0] - pts[i][0], pts[(i + 1) % 4][1] - pts[i][1])
            for i in range(4)
        ]
        min_side = max(1e-3, min(sides))
        max_side = max(sides)
        avg_side = sum(sides) / 4.0

        if avg_side < 12.0:
            return fallback

        cm_per_px = float(marker_size_cm) / avg_side
        mm_per_px = (float(marker_size_cm) * 10.0) / avg_side
        tilt_ratio = max_side / min_side
        tilt_warning = tilt_ratio > 1.18
        marker_id = int(np.asarray(ids).flatten()[best_idx])

        msg = (
            f"Đã khóa tỷ lệ chuẩn bằng ArUco #{marker_id} ({marker_size_cm:.0f}x{marker_size_cm:.0f}cm): "
            f"{mm_per_px:.3f} mm/px (Chống sai số Zoom)."
        )
        if tilt_warning:
            msg += f" Cảnh báo góc quay nghiêng ({(tilt_ratio - 1.0) * 100:.0f}%), nên đặt camera vuông góc 90 độ."

        return {
            "calibrated": True,
            "mode": "aruco_auto_scale",
            "markerId": marker_id,
            "markerSizeCm": float(marker_size_cm),
            "sidePx": round(avg_side, 2),
            "cmPerPx": round(cm_per_px, 6),
            "mmPerPx": round(mm_per_px, 5),
            "tiltRatio": round(tilt_ratio, 3),
            "tiltWarning": bool(tilt_warning),
            "message": msg,
            "corners": [[round(float(x), 1), round(float(y), 1)] for x, y in pts],
        }
    except Exception:
        return fallback


def draw_aruco_overlay(frame_bgr: np.ndarray, calib: Optional[Dict[str, Any]]) -> np.ndarray:
    """Vẽ khung xác nhận hiệu chỉnh ArUco 5x5cm lên ảnh kiểm định đầu ra."""
    if frame_bgr is None or not calib or not calib.get("calibrated") or not calib.get("corners"):
        return frame_bgr
    pts = np.array(calib["corners"], dtype=np.int32).reshape((-1, 1, 2))
    color = (0, 140, 255) if calib.get("tiltWarning") else (0, 220, 100)
    cv2.polylines(frame_bgr, [pts], True, color, 3)
    x0, y0 = int(pts[0][0][0]), max(22, int(pts[0][0][1]) - 10)
    label = f"ArUco 5cm ({calib['mmPerPx']:.2f} mm/px)"
    cv2.putText(frame_bgr, label, (x0, y0), cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2, cv2.LINE_AA)
    return frame_bgr


def generate_printable_aruco_png(out_path: str, marker_id: int = 0, marker_size_cm: float = 5.0) -> str:
    """Xuất ảnh thẻ chuẩn ArUco 5x5cm độ phân giải 300 DPI sẵn sàng in dán lên khay/băng chuyền."""
    aruco_dict = cv2.aruco.getPredefinedDictionary(cv2.aruco.DICT_4X4_50)
    # 5 cm ở 300 DPI = 591 px
    marker_px = 591
    marker_img = cv2.aruco.generateImageMarker(aruco_dict, marker_id, marker_px)

    pad = 90
    footer = 110
    canvas = np.full((marker_px + pad * 2 + footer, marker_px + pad * 2, 3), 255, dtype=np.uint8)
    marker_bgr = cv2.cvtColor(marker_img, cv2.COLOR_GRAY2BGR)
    canvas[pad : pad + marker_px, pad : pad + marker_px] = marker_bgr

    # Vẽ viền cắt chuẩn
    cv2.rectangle(canvas, (16, 16), (canvas.shape[1] - 16, canvas.shape[0] - 16), (40, 40, 40), 2)
    cv2.putText(
        canvas,
        f"SHRIMPCHAIN ARUCO CALIBRATION CARD (ID #{marker_id})",
        (46, marker_px + pad + 48),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.68,
        (15, 23, 42),
        2,
        cv2.LINE_AA,
    )
    cv2.putText(
        canvas,
        f"In ty le 100% (300 DPI) - O den dung {marker_size_cm:.0f}cm x {marker_size_cm:.0f}cm (Chong Zoom)",
        (46, marker_px + pad + 84),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.56,
        (2, 132, 199),
        2,
        cv2.LINE_AA,
    )
    cv2.imwrite(out_path, canvas)
    return out_path
