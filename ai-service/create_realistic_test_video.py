import argparse
import glob
import json
import math
import os
import subprocess
from dataclasses import dataclass
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import cv2
import numpy as np

try:
    import imageio_ffmpeg
except ImportError:
    imageio_ffmpeg = None

try:
    from ultralytics import YOLO
except ImportError:
    YOLO = None


@dataclass
class ShrimpSprite:
    rgba: np.ndarray          # Ảnh BGRA đã cắt sát viền
    mask: np.ndarray          # Mask nhị phân thân tôm (0 hoặc 255)
    body_length_px: float     # Chiều dài thân thực tế (px)
    weight_g: float           # Trọng lượng thực tế gán cho cá thể (gram)


@dataclass
class ShrimpInstance:
    instance_id: int
    sprite: ShrimpSprite
    x: float                  # Tâm X trên băng chuyền (px)
    y: float                  # Tọa độ Y dọc theo chiều dài băng chuyền ảo (px)
    angle_deg: float          # Góc xoay tự do 0 - 360 độ
    scale: float              # Hệ số co giãn kích thước


class ConveyorBeltRenderer:
    """Tạo bề mặt băng chuyền nhựa PU xanh dương với vân nhám, độ ẩm và ánh sáng xưởng."""

    def __init__(self, width: int = 1280, height: int = 720, seed: int = 42):
        self.width = width
        self.height = height
        self.rng = np.random.default_rng(seed)

        # Thành inox hai bên băng chuyền (trái/phải)
        self.margin_px = 70
        self.belt_left = self.margin_px
        self.belt_right = width - self.margin_px

        # Texture nền băng chuyền lặp tuần hoàn theo chiều dọc (height * 2)
        self.tile_h = height * 2
        self.base_tile = self._build_belt_texture()
        self.lighting_mask = self._build_industrial_lighting()
        self.rail_overlay = self._build_side_rails()

    def _build_belt_texture(self) -> np.ndarray:
        # Màu xanh dương PU thực phẩm chuẩn (BGR: ~148, 84, 24)
        base = np.zeros((self.tile_h, self.width, 3), dtype=np.float32)
        base[:, :] = (148.0, 84.0, 24.0)

        # Vân nhám vi mô (micro-grain) của nhựa PU
        fine_noise = self.rng.normal(0, 3.2, (self.tile_h, self.width, 1))
        base += fine_noise

        # Vệt xước dọc nhẹ do thanh gạt / ma sát sản xuất
        for _ in range(90):
            x = int(self.rng.integers(self.belt_left, self.belt_right))
            alpha = float(self.rng.uniform(-4.5, 4.5))
            thickness = int(self.rng.integers(1, 3))
            cv2.line(base, (x, 0), (x, self.tile_h), (148 + alpha, 84 + alpha, 24 + alpha), thickness)

        # Mối nối hàn nhiệt băng chuyền mờ
        seam_y = self.tile_h // 2
        cv2.line(base, (self.belt_left, seam_y), (self.belt_right, seam_y), (132, 72, 18), 2)
        cv2.line(base, (self.belt_left, seam_y + 2), (self.belt_right, seam_y + 2), (162, 96, 34), 1)

        # Các vùng ẩm ướt loang nhẹ & hạt nước nhỏ phản chiếu ánh sáng
        wet_layer = np.zeros((self.tile_h, self.width), dtype=np.float32)
        for _ in range(35):
            cx = int(self.rng.integers(self.belt_left + 20, self.belt_right - 20))
            cy = int(self.rng.integers(0, self.tile_h))
            rx = int(self.rng.integers(35, 110))
            ry = int(self.rng.integers(25, 85))
            angle = float(self.rng.uniform(0, 180))
            cv2.ellipse(wet_layer, (cx, cy), (rx, ry), angle, 0, 360, 1.0, -1)

        wet_layer = cv2.GaussianBlur(wet_layer, (51, 51), 0)
        base -= wet_layer[:, :, None] * 8.0

        # Giọt nước li ti (droplets) phản chiếu đèn trần
        for _ in range(260):
            dx = int(self.rng.integers(self.belt_left + 10, self.belt_right - 10))
            dy = int(self.rng.integers(0, self.tile_h))
            r = int(self.rng.integers(1, 4))
            cv2.circle(base, (dx, dy), r, (130, 70, 16), -1)
            cv2.circle(base, (max(0, dx - 1), max(0, dy - 1)), max(1, r - 1), (195, 145, 95), -1)

        return np.clip(base, 0, 255).astype(np.uint8)

    def _build_industrial_lighting(self) -> np.ndarray:
        """Tạo dải ánh sáng đèn LED nhà xưởng (sáng nhẹ ở vùng trung tâm băng chuyền)."""
        y_grid, x_grid = np.mgrid[0:self.height, 0:self.width].astype(np.float32)
        center_x = self.width / 2.0
        center_y = self.height / 2.0

        norm_x = (x_grid - center_x) / (self.width * 0.55)
        norm_y = (y_grid - center_y) / (self.height * 0.65)
        vignette = 1.0 - 0.14 * (norm_x ** 2 + 0.6 * norm_y ** 2)

        led_band = np.exp(-((x_grid - (center_x - 40)) / 180.0) ** 2) * 0.06
        lighting = np.clip(vignette + led_band, 0.80, 1.10)
        return lighting[:, :, None].astype(np.float32)

    def _build_side_rails(self) -> np.ndarray:
        """Tạo thành inox hai bên băng chuyền giữ góc nhìn top-down chân thực."""
        rails = np.zeros((self.height, self.width, 4), dtype=np.uint8)
        for x0, x1 in [(0, self.belt_left), (self.belt_right, self.width)]:
            rails[:, x0:x1, :3] = (165, 168, 172)
            rails[:, x0:x1, 3] = 255

        for i in range(12):
            alpha = int(110 * (1.0 - i / 12.0))
            rails[:, self.belt_left + i, :3] = (20, 15, 10)
            rails[:, self.belt_left + i, 3] = alpha
            rails[:, self.belt_right - 1 - i, :3] = (20, 15, 10)
            rails[:, self.belt_right - 1 - i, 3] = alpha

        cv2.line(rails, (self.belt_left - 2, 0), (self.belt_left - 2, self.height), (225, 228, 232, 255), 2)
        cv2.line(rails, (self.belt_right + 1, 0), (self.belt_right + 1, self.height), (225, 228, 232, 255), 2)
        return rails

    def render_frame(self, scroll_offset_px: float, frame_idx: int) -> np.ndarray:
        offset = int(round(scroll_offset_px)) % self.tile_h
        if offset + self.height <= self.tile_h:
            view = self.base_tile[offset:offset + self.height].copy()
        else:
            part1 = self.base_tile[offset:]
            part2 = self.base_tile[:self.height - len(part1)]
            view = np.vstack([part1, part2])

        # Áp dụng ánh sáng xưởng + dao động flicker nhẹ 50Hz/60Hz
        flicker = 1.0 + 0.008 * math.sin(frame_idx * 0.7)
        lit = np.clip(view.astype(np.float32) * self.lighting_mask * flicker, 0, 255).astype(np.uint8)

        alpha = self.rail_overlay[:, :, 3:4].astype(np.float32) / 255.0
        lit = (lit.astype(np.float32) * (1.0 - alpha) + self.rail_overlay[:, :, :3].astype(np.float32) * alpha).astype(np.uint8)
        return lit


class ShrimpAssetManager:
    """Nạp ảnh tôm thật (BGRA) từ thư mục hoặc tự động tổng hợp mẫu tôm thẻ chân trắng đa hình thái."""

    def __init__(self, assets_dir: str, seed: int = 42):
        self.assets_dir = Path(assets_dir)
        self.rng = np.random.default_rng(seed)
        self.raw_sprites: List[np.ndarray] = self._load_or_generate_sprites()

    def _load_or_generate_sprites(self) -> List[np.ndarray]:
        sprites: List[np.ndarray] = []
        if self.assets_dir.exists():
            files = []
            for p in ("*.png", "*.webp", "*.jpg", "*.jpeg"):
                files.extend(glob.glob(str(self.assets_dir / p)))

            for f in sorted(files):
                img = cv2.imread(f, cv2.IMREAD_UNCHANGED)
                if img is None:
                    continue
                if img.ndim == 3 and img.shape[2] == 3:
                    img = self._auto_extract_alpha(img)
                if img.ndim == 3 and img.shape[2] == 4:
                    cropped = self._tight_crop(img)
                    if cropped is not None:
                        sprites.append(cropped)

        if sprites:
            print(f"[INFO] Đã nạp {len(sprites)} mẫu ảnh tôm thật từ '{self.assets_dir}'.")
        else:
            print(
                f"[INFO] Chưa có ảnh tôm tách nền trong '{self.assets_dir}'. "
                f"Đang khởi tạo bộ 6 mẫu tôm nguyên liệu đa độ cong (thẳng & cong thân)..."
            )
            for curvature in [0.05, 0.18, 0.35, 0.52, -0.25, -0.45]:
                sprites.append(self._synthesize_realistic_shrimp(curvature))

        return sprites

    def _auto_extract_alpha(self, bgr: np.ndarray) -> np.ndarray:
        """Tự động tách nền xanh dương hoặc nền trắng sáng cho ảnh tôm chụp thực tế."""
        hsv = cv2.cvtColor(bgr, cv2.COLOR_BGR2HSV)
        blue_bg = (hsv[:, :, 0] >= 90) & (hsv[:, :, 0] <= 135) & (hsv[:, :, 1] > 45)
        white_bg = (hsv[:, :, 1] < 30) & (hsv[:, :, 2] > 215)
        fg_mask = (~(blue_bg | white_bg)).astype(np.uint8) * 255
        kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3))
        fg_mask = cv2.morphologyEx(fg_mask, cv2.MORPH_OPEN, kernel)
        fg_mask = cv2.GaussianBlur(fg_mask, (3, 3), 0)
        bgra = cv2.cvtColor(bgr, cv2.COLOR_BGR2BGRA)
        bgra[:, :, 3] = fg_mask
        return bgra

    def _tight_crop(self, bgra: np.ndarray) -> Optional[np.ndarray]:
        ys, xs = np.where(bgra[:, :, 3] > 20)
        if len(xs) < 40 or len(ys) < 40:
            return None
        pad = 6
        x0 = max(0, int(xs.min()) - pad)
        y0 = max(0, int(ys.min()) - pad)
        x1 = min(bgra.shape[1], int(xs.max()) + pad + 1)
        y1 = min(bgra.shape[0], int(ys.max()) + pad + 1)
        return bgra[y0:y1, x0:x1].copy()

    def _synthesize_realistic_shrimp(self, curvature: float) -> np.ndarray:
        """Tạo sprite tôm thẻ chân trắng nguyên liệu (vỏ trong mờ, đốt vỏ, mắt đen, râu & quạt đuôi)."""
        canvas_size = 260
        img = np.zeros((canvas_size, canvas_size, 4), dtype=np.uint8)
        cx, cy = 70, canvas_size // 2

        num_pts = 80
        ts = np.linspace(0, 1, num_pts)
        spine = []
        length = 155.0
        for t in ts:
            x = cx + t * length
            y = cy + curvature * length * (t ** 1.85)
            spine.append((x, y))

        # Râu tôm mảnh cong tự nhiên
        head_x, head_y = spine[2]
        for dir_sign in [-1, 1]:
            ant_pts = []
            for k in range(18):
                u = k / 17.0
                ax = head_x - u * 52.0
                ay = head_y + dir_sign * (4.0 + 26.0 * (u ** 1.4)) + curvature * 15.0 * u
                ant_pts.append([int(round(ax)), int(round(ay))])
            cv2.polylines(img, [np.array(ant_pts, dtype=np.int32)], False, (135, 142, 165, 185), 1, cv2.LINE_AA)

        # Chân bơi dưới bụng
        for idx in range(18, 56, 6):
            px, py = spine[idx]
            nx, ny = spine[idx + 1]
            ang = math.atan2(ny - py, nx - px) + math.pi / 2.0
            ex = int(round(px + math.cos(ang) * 11.0))
            ey = int(round(py + math.sin(ang) * 11.0))
            cv2.line(img, (int(px), int(py)), (ex, ey), (155, 160, 178, 175), 1, cv2.LINE_AA)

        # Quạt đuôi
        tail_x, tail_y = spine[-1]
        prev_x, prev_y = spine[-4]
        tail_ang = math.atan2(tail_y - prev_y, tail_x - prev_x)
        for fan_offset in [-0.38, -0.13, 0.13, 0.38]:
            ang = tail_ang + fan_offset
            fx = int(round(tail_x + math.cos(ang) * 18.0))
            fy = int(round(tail_y + math.sin(ang) * 18.0))
            cv2.line(img, (int(tail_x), int(tail_y)), (fx, fy), (145, 148, 175, 225), 3, cv2.LINE_AA)

        # Thân tôm theo từng đốt
        for i in range(num_pts - 1):
            t = ts[i]
            if t < 0.32:
                radius = 4.0 + 13.5 * math.sin((t / 0.32) * (math.pi * 0.65))
            else:
                u = (t - 0.32) / 0.68
                radius = 12.2 * (1.0 - 0.76 * (u ** 1.15))

            r_int = max(2, int(round(radius)))
            p1 = (int(round(spine[i][0])), int(round(spine[i][1])))
            p2 = (int(round(spine[i + 1][0])), int(round(spine[i + 1][1])))

            segment_shade = 1.0 - 0.08 * math.sin(t * math.pi * 7.0)
            b = int(np.clip(178 * segment_shade, 0, 255))
            g = int(np.clip(182 * segment_shade, 0, 255))
            r = int(np.clip(198 * segment_shade, 0, 255))
            cv2.line(img, p1, p2, (b, g, r, 245), r_int * 2, cv2.LINE_AA)

            if 0.25 < t < 0.92:
                cv2.line(img, p1, p2, (112, 114, 128, 210), max(1, r_int // 3), cv2.LINE_AA)

        # Mắt đen đặc trưng
        eye_base_x, eye_base_y = spine[6]
        for side in [-1, 1]:
            ex = int(round(eye_base_x - 2))
            ey = int(round(eye_base_y + side * 7))
            cv2.circle(img, (ex, ey), 3, (18, 18, 22, 255), -1, cv2.LINE_AA)
            cv2.circle(img, (ex - 1, ey - 1), 1, (220, 220, 230, 255), -1, cv2.LINE_AA)

        alpha_mask = img[:, :, 3] > 0
        noise = self.rng.normal(0, 5.0, (canvas_size, canvas_size, 3))
        bgr = img[:, :, :3].astype(np.float32) + noise
        img[:, :, :3] = np.clip(bgr, 0, 255).astype(np.uint8)
        img[~alpha_mask, 3] = 0

        return self._tight_crop(img)

    def sample_sprite(self, target_length_px: float, avg_weight_g: float) -> ShrimpSprite:
        raw = self.raw_sprites[int(self.rng.integers(0, len(self.raw_sprites)))]
        h, w = raw.shape[:2]
        orig_major = float(max(h, w))
        scale = target_length_px / orig_major
        new_w = max(12, int(round(w * scale)))
        new_h = max(12, int(round(h * scale)))

        resized = cv2.resize(raw, (new_w, new_h), interpolation=cv2.INTER_AREA)

        tint = float(self.rng.uniform(0.92, 1.08))
        resized[:, :, :3] = np.clip(resized[:, :, :3].astype(np.float32) * tint, 0, 255).astype(np.uint8)

        solid_mask = (resized[:, :, 3] > 180).astype(np.uint8) * 255
        ys, xs = np.where(solid_mask > 0)
        if len(xs) > 10:
            pts = np.column_stack([xs, ys]).astype(np.float32)
            rect = cv2.minAreaRect(pts)
            body_len = float(max(rect[1]))
        else:
            body_len = target_length_px

        return ShrimpSprite(
            rgba=resized,
            mask=solid_mask,
            body_length_px=body_len,
            weight_g=avg_weight_g,
        )


def rotate_bgra(image: np.ndarray, angle_deg: float) -> np.ndarray:
    """Xoay ảnh BGRA quanh tâm 0-360 độ mà không bị cắt râu hay đuôi."""
    h, w = image.shape[:2]
    cx, cy = w / 2.0, h / 2.0
    mat = cv2.getRotationMatrix2D((cx, cy), angle_deg, 1.0)
    cos_a = abs(mat[0, 0])
    sin_a = abs(mat[0, 1])
    new_w = int(math.ceil(h * sin_a + w * cos_a))
    new_h = int(math.ceil(h * cos_a + w * sin_a))
    mat[0, 2] += (new_w / 2.0) - cx
    mat[1, 2] += (new_h / 2.0) - cy
    return cv2.warpAffine(
        image,
        mat,
        (new_w, new_h),
        flags=cv2.INTER_LINEAR,
        borderMode=cv2.BORDER_CONSTANT,
        borderValue=(0, 0, 0, 0),
    )


def blend_shrimp_onto_frame(frame: np.ndarray, sprite_bgra: np.ndarray, cx: float, cy: float) -> None:
    """Dán ảnh tôm lên băng chuyền kèm bóng đổ tiếp xúc tự nhiên."""
    sh, sw = sprite_bgra.shape[:2]
    x0 = int(round(cx - sw / 2.0))
    y0 = int(round(cy - sh / 2.0))
    x1 = x0 + sw
    y1 = y0 + sh

    fh, fw = frame.shape[:2]
    if x1 <= 0 or y1 <= 0 or x0 >= fw or y0 >= fh:
        return

    fx0 = max(0, x0)
    fy0 = max(0, y0)
    fx1 = min(fw, x1)
    fy1 = min(fh, y1)

    sx0 = fx0 - x0
    sy0 = fy0 - y0
    sx1 = sx0 + (fx1 - fx0)
    sy1 = sy0 + (fy1 - fy0)

    patch = sprite_bgra[sy0:sy1, sx0:sx1]
    alpha = patch[:, :, 3:4].astype(np.float32) / 255.0

    # Bóng đổ tiếp xúc lệch nhẹ xuống mặt băng chuyền ướt
    shadow_dx, shadow_dy = 3, 4
    sh_fx0 = max(0, x0 + shadow_dx)
    sh_fy0 = max(0, y0 + shadow_dy)
    sh_fx1 = min(fw, x1 + shadow_dx)
    sh_fy1 = min(fh, y1 + shadow_dy)
    if sh_fx1 > sh_fx0 and sh_fy1 > sh_fy0:
        sh_sx0 = sh_fx0 - (x0 + shadow_dx)
        sh_sy0 = sh_fy0 - (y0 + shadow_dy)
        sh_sx1 = sh_sx0 + (sh_fx1 - sh_fx0)
        sh_sy1 = sh_sy0 + (sh_fy1 - sh_fy0)
        shadow_alpha = (sprite_bgra[sh_sy0:sh_sy1, sh_sx0:sh_sx1, 3:4].astype(np.float32) / 255.0) * 0.28
        roi_shadow = frame[sh_fy0:sh_fy1, sh_fx0:sh_fx1].astype(np.float32)
        frame[sh_fy0:sh_fy1, sh_fx0:sh_fx1] = np.clip(roi_shadow * (1.0 - shadow_alpha), 0, 255).astype(np.uint8)

    roi = frame[fy0:fy1, fx0:fx1].astype(np.float32)
    fg = patch[:, :, :3].astype(np.float32)
    blended = roi * (1.0 - alpha) + fg * alpha
    frame[fy0:fy1, fx0:fx1] = np.clip(blended, 0, 255).astype(np.uint8)


def generate_shrimp_layout(
    total_count: int,
    total_weight_kg: float,
    belt_left: int,
    belt_right: int,
    belt_speed_px_per_sec: float,
    overlap_density: float,
    asset_mgr: ShrimpAssetManager,
    seed: int = 42,
) -> Tuple[List[ShrimpInstance], float]:
    """
    Rải tọa độ (x, y) ngẫu nhiên tự do (KHÔNG chia lưới hàng/cột),
    tạo các cụm 2-3 con xen kẽ vùng thưa và kiểm soát mức chồng lấn vừa phải.
    """
    rng = np.random.default_rng(seed)
    avg_weight_g = (total_weight_kg * 1000.0) / max(1, total_count)

    base_spacing_y = np.interp(overlap_density, [0.0, 1.0], [95.0, 28.0])
    start_buffer_y = 820.0
    virtual_length_y = max(900.0, total_count * base_spacing_y)

    instances: List[ShrimpInstance] = []
    safe_left = belt_left + 55
    safe_right = belt_right - 55
    cluster_prob = np.clip(0.25 + 0.45 * overlap_density, 0.15, 0.75)

    i = 0
    while i < total_count:
        cluster_size = 1
        if i + 2 < total_count and rng.random() < cluster_prob:
            cluster_size = int(rng.choice([2, 3], p=[0.65, 0.35]))

        anchor_x = float(rng.uniform(safe_left + 30, safe_right - 30))
        anchor_y = float(start_buffer_y + rng.uniform(0, virtual_length_y))

        for c_idx in range(cluster_size):
            if i >= total_count:
                break

            # Kích thước đa dạng từ 80 - 130 px
            size_factor = float(np.clip(rng.normal(1.0, 0.11), 0.78, 1.25))
            target_len_px = float(np.clip(104.0 * size_factor, 80.0, 130.0))
            indiv_weight_g = avg_weight_g * (size_factor ** 2.6)

            sprite = asset_mgr.sample_sprite(target_len_px, indiv_weight_g)
            angle_deg = float(rng.uniform(0.0, 360.0))

            if c_idx == 0:
                px, py = anchor_x, anchor_y
            else:
                spread = np.interp(overlap_density, [0.0, 1.0], [75.0, 36.0])
                theta = float(rng.uniform(0, 2 * math.pi))
                dist = float(rng.uniform(spread * 0.75, spread * 1.35))
                px = float(np.clip(anchor_x + math.cos(theta) * dist, safe_left, safe_right))
                py = anchor_y + math.sin(theta) * dist

            min_center_dist = np.interp(overlap_density, [0.0, 1.0], [68.0, 34.0])
            for _ in range(12):
                too_close = any(math.hypot(px - inst.x, py - inst.y) < min_center_dist for inst in instances[-25:])
                if not too_close:
                    break
                px = float(rng.uniform(safe_left, safe_right))
                py += float(rng.uniform(25.0, 55.0))

            instances.append(
                ShrimpInstance(
                    instance_id=i + 1,
                    sprite=sprite,
                    x=px,
                    y=py,
                    angle_deg=angle_deg,
                    scale=size_factor,
                )
            )
            i += 1

    rng.shuffle(instances)

    max_y = max(inst.y for inst in instances)
    total_travel_px = max_y + 220.0
    total_duration_sec = total_travel_px / max(30.0, belt_speed_px_per_sec)
    return instances, total_duration_sec


def write_h264_video(frames_generator, output_path: str, width: int, height: int, fps: int) -> None:
    """Xuất video chuẩn MP4 H.264 (yuv420p) qua FFmpeg."""
    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    ffmpeg_bin = imageio_ffmpeg.get_ffmpeg_exe() if imageio_ffmpeg else "ffmpeg"

    cmd = [
        ffmpeg_bin,
        "-y",
        "-f", "rawvideo",
        "-vcodec", "rawvideo",
        "-pix_fmt", "bgr24",
        "-s", f"{width}x{height}",
        "-r", str(fps),
        "-i", "-",
        "-an",
        "-vcodec", "libx264",
        "-pix_fmt", "yuv420p",
        "-preset", "medium",
        "-crf", "19",
        "-movflags", "+faststart",
        output_path,
    ]

    try:
        proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=subprocess.PIPE)
        for frame in frames_generator:
            proc.stdin.write(frame.tobytes())
        proc.stdin.close()
        stderr = proc.stderr.read().decode("utf-8", errors="ignore")
        proc.wait()
        if proc.returncode != 0:
            raise RuntimeError(f"FFmpeg trả về mã lỗi {proc.returncode}: {stderr}")
    except Exception as exc:
        print(f"[WARN] Không thể ghi bằng FFmpeg H.264 ({exc}), chuyển sang OpenCV mp4v...")
        fourcc = cv2.VideoWriter_fourcc(*"mp4v")
        writer = cv2.VideoWriter(output_path, fourcc, fps, (width, height))
        for frame in frames_generator:
            writer.write(frame)
        writer.release()


def classify_shrimp_grade(pieces_per_kg: float) -> str:
    """Phân loại hạng thương phẩm chuẩn nhà máy chế biến tôm."""
    if pieces_per_kg <= 0:
        return "Không xác định"
    if pieces_per_kg <= 30:
        return "Size Đại (20-30 con/kg)"
    elif pieces_per_kg <= 50:
        return "Size Lớn (31-50 con/kg)"
    elif pieces_per_kg <= 70:
        return "Size Trung (51-70 con/kg)"
    elif pieces_per_kg <= 100:
        return "Size Nhỏ (71-100 con/kg)"
    return "Size Bi (>100 con/kg)"


def generate_synthetic_conveyor_video(
    output_video_path: str,
    instances: List[ShrimpInstance],
    duration_sec: float,
    belt_speed_px_per_sec: float,
    direction: str = "up",
    width: int = 1280,
    height: int = 720,
    fps: int = 30,
    seed: int = 42,
) -> None:
    """Render toàn bộ chuỗi khung hình 1280x720 30FPS H.264."""
    renderer = ConveyorBeltRenderer(width=width, height=height, seed=seed)
    total_frames = int(math.ceil(duration_sec * fps))

    # Xoay sẵn sprite cho từng cá thể để tối ưu tốc độ render
    rotated_sprites: Dict[int, np.ndarray] = {
        inst.instance_id: rotate_bgra(inst.sprite.rgba, inst.angle_deg)
        for inst in instances
    }

    max_y = max(inst.y for inst in instances)

    def frame_stream():
        for frame_idx in range(total_frames):
            t_sec = frame_idx / float(fps)
            travelled = t_sec * belt_speed_px_per_sec

            # Băng chuyền chạy từ dưới lên trên ('up') hoặc trên xuống dưới ('down')
            scroll_offset = travelled if direction == "up" else -travelled
            frame = renderer.render_frame(scroll_offset, frame_idx)

            for inst in instances:
                if direction == "up":
                    curr_y = inst.y - travelled
                else:
                    curr_y = (max_y - inst.y) - 180.0 + travelled

                if -160.0 <= curr_y <= height + 160.0:
                    blend_shrimp_onto_frame(frame, rotated_sprites[inst.instance_id], inst.x, curr_y)

            yield frame

    print(f"[INFO] Đang xuất video đầu vào ({width}x{height}, {fps} FPS, {total_frames} frames) -> {output_video_path}")
    write_h264_video(frame_stream(), output_video_path, width, height, fps)


def run_yolo_bytetrack_evaluation(
    input_video_path: str,
    output_video_path: str,
    model_path: str,
    tracker_cfg: str,
    line_y_ratio: float,
    total_weight_kg: float,
    ground_truth_count: int,
    px_to_mm_ratio: float = 0.85,
) -> Dict:
    """Chạy suy luận YOLOv8 + ByteTrack qua vạch đếm ngang, vẽ overlay và xuất báo cáo thống kê."""
    if YOLO is None:
        raise ImportError("Thư viện 'ultralytics' chưa được cài đặt. Chạy: pip install ultralytics")

    if not os.path.exists(model_path):
        raise FileNotFoundError(f"Không tìm thấy file trọng số model tại: {model_path}")

    model = YOLO(model_path)
    cap = cv2.VideoCapture(input_video_path)
    width = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    height = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = int(round(cap.get(cv2.CAP_PROP_FPS))) or 30
    line_y = int(round(height * line_y_ratio))

    track_history: Dict[int, List[float]] = {}
    counted_ids = set()
    measured_lengths_px: Dict[int, float] = {}

    def annotated_frames():
        while True:
            ret, frame = cap.read()
            if not ret:
                break

            results = model.track(
                frame,
                persist=True,
                tracker=tracker_cfg,
                conf=0.35,
                iou=0.50,
                verbose=False,
            )

            vis = frame.copy()

            # Vẽ vạch đếm ngang (Counting Line)
            cv2.line(vis, (70, line_y), (width - 70, line_y), (0, 230, 255), 3)
            cv2.putText(
                vis,
                "COUNTING LINE",
                (82, line_y - 10),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.65,
                (0, 230, 255),
                2,
                cv2.LINE_AA,
            )

            res = results[0]
            if res.boxes is not None and res.boxes.id is not None:
                boxes_xyxy = res.boxes.xyxy.cpu().numpy()
                track_ids = res.boxes.id.int().cpu().tolist()
                confs = res.boxes.conf.cpu().numpy()

                obb_lengths = None
                if hasattr(res, "obb") and res.obb is not None:
                    wh = res.obb.xywhr[:, 2:4].cpu().numpy()
                    obb_lengths = np.maximum(wh[:, 0], wh[:, 1])

                for idx, (box, tid, conf) in enumerate(zip(boxes_xyxy, track_ids, confs)):
                    x1, y1, x2, y2 = map(int, box)
                    cx = (x1 + x2) // 2
                    cy = (y1 + y2) // 2

                    if obb_lengths is not None and idx < len(obb_lengths):
                        est_len_px = float(obb_lengths[idx])
                    else:
                        bw, bh = (x2 - x1), (y2 - y1)
                        est_len_px = float(math.hypot(bw, bh) * 0.86)

                    # Đo kích thước ở vùng giữa khung hình để tránh cắt mép
                    if abs(cy - line_y) < 120:
                        prev_len = measured_lengths_px.get(tid, 0.0)
                        measured_lengths_px[tid] = max(prev_len, est_len_px) if prev_len > 0 else est_len_px

                    hist = track_history.setdefault(tid, [])
                    hist.append(float(cy))

                    if len(hist) >= 2 and tid not in counted_ids:
                        prev_y, curr_y = hist[-2], hist[-1]
                        crossed_up = prev_y >= line_y and curr_y < line_y
                        crossed_down = prev_y <= line_y and curr_y > line_y
                        if crossed_up or crossed_down:
                            counted_ids.add(tid)

                    is_counted = tid in counted_ids
                    color = (50, 220, 90) if is_counted else (255, 190, 40)

                    cv2.rectangle(vis, (x1, y1), (x2, y2), color, 2)
                    cv2.circle(vis, (cx, cy), 4, color, -1)
                    cv2.putText(
                        vis,
                        f"ID:{tid} ({conf:.2f})",
                        (x1, max(18, y1 - 6)),
                        cv2.FONT_HERSHEY_SIMPLEX,
                        0.52,
                        color,
                        2,
                        cv2.LINE_AA,
                    )

            # HUD thông số thời gian thực
            cv2.rectangle(vis, (16, 16), (450, 130), (18, 22, 28), -1)
            cv2.rectangle(vis, (16, 16), (450, 130), (90, 140, 190), 1)
            cv2.putText(
                vis,
                f"Detected Count: {len(counted_ids)} / GT: {ground_truth_count}",
                (28, 48),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.70,
                (255, 255, 255),
                2,
                cv2.LINE_AA,
            )
            live_pcs_per_kg = (len(counted_ids) / total_weight_kg) if total_weight_kg > 0 else 0.0
            cv2.putText(
                vis,
                f"Est. Size: {live_pcs_per_kg:.1f} con/kg ({total_weight_kg:.2f} kg)",
                (28, 80),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.58,
                (120, 235, 170),
                2,
                cv2.LINE_AA,
            )
            cv2.putText(
                vis,
                f"Grade: {classify_shrimp_grade(live_pcs_per_kg)}",
                (28, 110),
                cv2.FONT_HERSHEY_SIMPLEX,
                0.55,
                (0, 220, 255),
                1,
                cv2.LINE_AA,
            )

            yield vis

        cap.release()

    print(f"[INFO] Đang chạy suy luận YOLO + ByteTrack -> {output_video_path}")
    write_h264_video(annotated_frames(), output_video_path, width, height, fps)

    detected_count = len(counted_ids)
    pcs_per_kg = (detected_count / total_weight_kg) if total_weight_kg > 0 else 0.0
    lengths_mm = [
        measured_lengths_px[tid] * px_to_mm_ratio
        for tid in counted_ids
        if tid in measured_lengths_px and measured_lengths_px[tid] > 0
    ]

    if lengths_mm:
        mean_len = float(np.mean(lengths_mm))
        std_len = float(np.std(lengths_mm))
        cv_percent = (std_len / mean_len) * 100.0 if mean_len > 0 else 0.0
        uniformity_score = max(0.0, 100.0 - cv_percent)
    else:
        mean_len, std_len, cv_percent, uniformity_score = 0.0, 0.0, 0.0, 0.0

    accuracy_pct = max(
        0.0, 100.0 - (abs(detected_count - ground_truth_count) / max(1, ground_truth_count)) * 100.0
    )

    return {
        "ground_truth_count": ground_truth_count,
        "detected_count": detected_count,
        "count_accuracy_pct": round(accuracy_pct, 2),
        "total_weight_kg": round(total_weight_kg, 3),
        "ground_truth_size_pcs_per_kg": round(ground_truth_count / max(0.001, total_weight_kg), 2),
        "detected_size_pcs_per_kg": round(pcs_per_kg, 2),
        "grade": classify_shrimp_grade(pcs_per_kg),
        "mean_length_mm": round(mean_len, 2),
        "std_length_mm": round(std_len, 2),
        "cv_percent": round(cv_percent, 2),
        "uniformity_pct": round(uniformity_score, 2),
    }


def parse_args():
    parser = argparse.ArgumentParser(
        description="Tạo video kiểm thử thực tế băng chuyền tôm (1280x720, 30FPS, H.264) và chạy đánh giá YOLO/ByteTrack."
    )
    parser.add_argument("--count", type=int, default=65, help="Tổng số lượng tôm thực tế (Ground Truth).")
    parser.add_argument("--weight", type=float, default=1.25, help="Tổng trọng lượng mẻ tôm (kg).")
    parser.add_argument("--speed", type=float, default=220.0, help="Tốc độ băng chuyền (pixel/giây).")
    parser.add_argument(
        "--overlap",
        type=float,
        default=0.45,
        help="Mật độ cụm & chồng lấn (0.0 = rất thưa, 0.45 = thực tế vừa phải, 1.0 = dày đặc).",
    )
    parser.add_argument(
        "--direction",
        type=str,
        choices=["up", "down"],
        default="up",
        help="Hướng chạy băng chuyền: 'up' (dưới lên trên) hoặc 'down' (trên xuống dưới).",
    )
    parser.add_argument("--assets-dir", type=str, default="assets/shrimp_sprites", help="Thư mục chứa ảnh tôm thật (PNG/JPG).")
    parser.add_argument("--input-out", type=str, default="test_videos/realistic_test.mp4", help="Đường dẫn xuất video đầu vào.")
    parser.add_argument("--eval-out", type=str, default="output_realistic_test.mp4", help="Đường dẫn xuất video kết quả tracking.")
    parser.add_argument("--model", type=str, default="best_conveyor.pt", help="Đường dẫn file model YOLO.")
    parser.add_argument("--tracker", type=str, default="bytetrack.yaml", help="File cấu hình tracker (bytetrack.yaml).")
    parser.add_argument("--line-y", type=float, default=0.5, help="Vị trí vạch đếm ngang theo tỷ lệ chiều cao (0.0 - 1.0).")
    parser.add_argument("--px-to-mm", type=float, default=0.85, help="Hệ số quy đổi kích thước thực tế (mm/pixel).")
    parser.add_argument("--skip-inference", action="store_true", help="Chỉ tạo video đầu vào, bỏ qua bước chạy model.")
    parser.add_argument("--seed", type=int, default=42, help="Seed ngẫu nhiên để tái lập kết quả kiểm thử.")
    return parser.parse_args()


def main():
    args = parse_args()
    width, height, fps = 1280, 720, 30

    asset_mgr = ShrimpAssetManager(assets_dir=args.assets_dir, seed=args.seed)
    instances, duration_sec = generate_shrimp_layout(
        total_count=args.count,
        total_weight_kg=args.weight,
        belt_left=70,
        belt_right=width - 70,
        belt_speed_px_per_sec=args.speed,
        overlap_density=float(np.clip(args.overlap, 0.0, 1.0)),
        asset_mgr=asset_mgr,
        seed=args.seed,
    )

    generate_synthetic_conveyor_video(
        output_video_path=args.input_out,
        instances=instances,
        duration_sec=duration_sec,
        belt_speed_px_per_sec=args.speed,
        direction=args.direction,
        width=width,
        height=height,
        fps=fps,
        seed=args.seed,
    )

    gt_lengths_px = [inst.sprite.body_length_px for inst in instances]
    print("\n================ THÔNG SỐ ĐẦU VÀO (GROUND TRUTH) ================")
    print(f"- Video đầu vào     : {args.input_out} ({width}x{height}, {fps} FPS, H.264, {duration_sec:.1f}s)")
    print(f"- Số lượng tôm      : {args.count} con")
    print(f"- Tổng trọng lượng  : {args.weight:.2f} kg")
    print(f"- Size thực tế      : {args.count / max(0.001, args.weight):.2f} con/kg ({classify_shrimp_grade(args.count / max(0.001, args.weight))})")
    print(f"- Chiều dài thân    : {np.min(gt_lengths_px):.1f} - {np.max(gt_lengths_px):.1f} px (TB: {np.mean(gt_lengths_px):.1f} px)")

    if args.skip_inference:
        return

    if not os.path.exists(args.model):
        print(f"\n[WARN] Không tìm thấy '{args.model}'. Bỏ qua bước suy luận (bạn có thể truyền --model <đường_dẫn>).")
        return

    metrics = run_yolo_bytetrack_evaluation(
        input_video_path=args.input_out,
        output_video_path=args.eval_out,
        model_path=args.model,
        tracker_cfg=args.tracker,
        line_y_ratio=args.line_y,
        total_weight_kg=args.weight,
        ground_truth_count=args.count,
        px_to_mm_ratio=args.px_to_mm,
    )

    print("\n================ KẾT QUẢ KIỂM THỬ (YOLO + BYTETRACK) ================")
    print(json.dumps(metrics, indent=2, ensure_ascii=False))
    print(f"- Video đối chiếu   : {args.eval_out}")


if __name__ == "__main__":
    main()
