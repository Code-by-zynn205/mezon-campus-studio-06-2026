from ultralytics import YOLO
import cv2

# ==== 1. Load model YOLO đã train (best.pt) ====
model = YOLO("weights/best_yolo.pt")

# ==== 2. Đọc video test ====
# Đổi tên file này thành đúng tên video bạn để trong thư mục ai-service
VIDEO_PATH = "img.png"

cap = cv2.VideoCapture(VIDEO_PATH)
if not cap.isOpened():
    raise SystemExit(f"Không mở được video: {VIDEO_PATH}")

# Lấy 1 frame bất kỳ để test (frame đầu tiên đọc được)
ret, frame = cap.read()
cap.release()

if not ret:
    raise SystemExit("Không đọc được frame nào từ video.")

# ==== 3. Chạy YOLO trên frame đó ====
results = model.predict(
    source=frame,
    conf=0.25,   # ngưỡng tin cậy, giống conf bạn dùng lúc train/test trên Colab
    iou=0.4,
    imgsz=960,
    save=True    # sẽ lưu ảnh có vẽ box vào thư mục runs/detect/predict
)

so_luong = len(results[0].boxes)
print(f"🦐 Số lượng tôm phát hiện được: {so_luong}")

# In chi tiết từng box: tọa độ + độ tin cậy
for box in results[0].boxes:
    xyxy = box.xyxy[0].tolist()
    conf = float(box.conf[0].item())
    print(f"  bbox={[round(v, 1) for v in xyxy]}  confidence={round(conf, 3)}")

print("\nẢnh có vẽ box đã lưu trong thư mục: runs/detect/predict/")