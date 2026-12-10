from ultralytics import YOLO
import onnxruntime as ort
import numpy as np
import cv2

# ==== 1. Load 2 model ====
yolo_model = YOLO("weights/best_yolo.pt")
quality_session = ort.InferenceSession("weights/efficientnet_b0_shrimp.onnx", providers=["CPUExecutionProvider"])

# Thứ tự nhãn - CHƯA CHẮC ĐÚNG, cần đối chiếu với output bên dưới để xác nhận
# (thường ImageFolder của PyTorch sort tên thư mục theo alphabet lúc train)
QUALITY_LABELS = ["không tươi", "tươi"]  # index 0, 1 - kiểm tra lại theo kết quả in ra

# ==== 2. Đọc ảnh test ====
IMAGE_PATH = "img.png"
frame = cv2.imread(IMAGE_PATH)
if frame is None:
    raise SystemExit(f"Không đọc được ảnh: {IMAGE_PATH}")

# ==== 3. Chạy YOLO để lấy các box ====
results = yolo_model.predict(source=frame, conf=0.25, iou=0.4, imgsz=960, save=False)
boxes = results[0].boxes
print(f"🦐 Phát hiện {len(boxes)} con tôm, đang chấm chất lượng từng con...\n")

# ==== 4. Hàm tiền xử lý ảnh crop cho model chất lượng ====
MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

def preprocess(crop_bgr):
    img = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2RGB)
    img = cv2.resize(img, (224, 224))
    img = img.astype(np.float32) / 255.0
    img = (img - MEAN) / STD
    img = img.transpose(2, 0, 1)
    img = np.expand_dims(img, axis=0).astype(np.float32)
    return img

def softmax(x):
    e = np.exp(x - np.max(x))
    return e / e.sum()

input_name = quality_session.get_inputs()[0].name

# ==== 5. Crop từng box + chấm chất lượng, chỉ in 5 con đầu cho gọn ====
for i, box in enumerate(boxes[:5]):
    x1, y1, x2, y2 = [int(v) for v in box.xyxy[0].tolist()]
    crop = frame[y1:y2, x1:x2]
    if crop.size == 0:
        continue

    input_tensor = preprocess(crop)
    outputs = quality_session.run(None, {input_name: input_tensor})
    probs = softmax(outputs[0][0])

    idx = int(np.argmax(probs))
    label = QUALITY_LABELS[idx] if idx < len(QUALITY_LABELS) else f"class_{idx}"

    print(f"Con #{i+1}: bbox=[{x1},{y1},{x2},{y2}]")
    print(f"  Xác suất từng lớp: {[round(float(p), 3) for p in probs]}  (index 0 = '{QUALITY_LABELS[0]}', index 1 = '{QUALITY_LABELS[1]}')")
    print(f"  => Dự đoán: {label}  (confidence={round(float(probs[idx]), 3)})\n")