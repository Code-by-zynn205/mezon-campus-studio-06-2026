import argparse
import os
import tempfile

import cv2

import conveyor_app

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DEFAULT_VIDEO = os.path.join(BASE_DIR, "test_videos", "case1_sample_200g_9shrimps.mp4")


def rotate_video_90_cw(src_path: str, dst_path: str) -> None:
    cap = cv2.VideoCapture(src_path)
    if not cap.isOpened():
        raise RuntimeError(f"Không mở được video nguồn: {src_path}")
    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    writer = cv2.VideoWriter(dst_path, cv2.VideoWriter_fourcc(*"mp4v"), fps, (h, w))
    while True:
        ret, frame = cap.read()
        if not ret:
            break
        writer.write(cv2.rotate(frame, cv2.ROTATE_90_CLOCKWISE))
    cap.release()
    writer.release()


def main():
    parser = argparse.ArgumentParser(description="Kiểm thử Auto-Axis CrossY (gốc) vs CrossX (xoay 90 độ).")
    parser.add_argument("--video", default=DEFAULT_VIDEO)
    parser.add_argument("--weight", type=float, default=0.2)
    parser.add_argument("--imgsz", type=int, default=640)
    parser.add_argument("--save-hud", action="store_true", help="Xuất video HUD kiểm tra vào test_videos/")
    args = parser.parse_args()

    out_dir = os.path.join(BASE_DIR, "test_videos")
    hud_orig = os.path.join(out_dir, "output_auto_axis_orig_y.mp4") if args.save_hud else None
    hud_rot = os.path.join(out_dir, "output_auto_axis_rot90_x.mp4") if args.save_hud else None

    with tempfile.TemporaryDirectory() as tmpdir:
        rotated_path = os.path.join(tmpdir, "rotated_90_cw.mp4")
        rotate_video_90_cw(args.video, rotated_path)

        res_orig = conveyor_app.analyze_video_file(
            video_path=args.video,
            weight_kg=args.weight,
            imgsz=args.imgsz,
            axis="auto",
            output_video_path=hud_orig,
        )
        res_rot = conveyor_app.analyze_video_file(
            video_path=rotated_path,
            weight_kg=args.weight,
            imgsz=args.imgsz,
            axis="auto",
            output_video_path=hud_rot,
        )

    print("=== AUTO-AXIS VERIFICATION REPORT ===")
    print(f"Original (vertical) : axis={res_orig['inference_config']['axis_label']} | lock_frame={res_orig['inference_config']['locked_at_frame']} | count={res_orig['total_count']} | unif={res_orig['uniformity_percent']}%")
    print(f"Rotated 90 (horiz)  : axis={res_rot['inference_config']['axis_label']} | lock_frame={res_rot['inference_config']['locked_at_frame']} | count={res_rot['total_count']} | unif={res_rot['uniformity_percent']}%")

    assert res_orig["inference_config"]["axis_label"] == "CrossY", f"Expected CrossY, got {res_orig['inference_config']}"
    assert res_rot["inference_config"]["axis_label"] == "CrossX", f"Expected CrossX, got {res_rot['inference_config']}"
    assert res_orig["total_count"] == res_rot["total_count"], (
        f"Count mismatch: orig={res_orig['total_count']} vs rot90={res_rot['total_count']}"
    )
    print("PASS: Both vertical (CrossY) and 90-deg rotated horizontal (CrossX) locked the exact right axis with matching count!")


if __name__ == "__main__":
    main()
