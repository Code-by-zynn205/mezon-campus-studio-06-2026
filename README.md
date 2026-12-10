# 🦐 ShrimpChain — Sàn Giao Dịch Thủy Sản B2B Minh Bạch (Web3 × Chuỗi 3 AI)

Nền tảng sàn giao dịch thủy sản B2B kết nối trực tiếp **Trang trại nuôi trồng / Trại giống SPF** với **Nhà máy chế biến & Thương lái thu mua**, tích hợp **Chuỗi 3 Mô hình AI chuyên biệt cho 8 loài tôm Việt Nam**, **Lưu trữ nguồn gốc phi tập trung IPFS (Pinata)** và **Hợp đồng thông minh ký quỹ Smart Escrow (Ethereum / Hardhat)**.

---

## 🏗️ Kiến trúc 4 Tầng Hệ thống

```text
mezon-campus-studio-06-2026/
├── ai-service/     # FastAPI + Chuỗi 3 AI (YOLO11-cls 8 loài tôm VN + YOLO11s-V7 ByteTrack + 1280px Tiling)
├── backend/        # Express 5 (ESM) + Prisma ORM (Neon Cloud PostgreSQL) + WebSocket + Cron Giá 05:00 sáng
├── blockchain/     # Hardhat 3 + Solidity 0.8.28 (ShrimpMarketplace Proof-of-Origin & Time-locked Smart Escrow)
└── frontend/       # React 19 + Vite + Tailwind CSS v4 (Giao diện Ocean Editorial + Ký ví Hardhat 5 Role trực tiếp)
```

---

## ✨ Tính năng Cốt lõi

### 1. Chuỗi 3 AI Tuần tự (`Phân loại loài` → `Đếm & Đo cỡ` → `Gán giá động`)
- **AI #1 — Phân loại 8 loài tôm Việt Nam (`YOLO11-cls`):**
  - Nhận diện độc lập đủ 8 nhóm tôm thương mại & giống phổ biến tại Việt Nam: **Tôm Thẻ Chân Trắng** (*Litopenaeus vannamei*), **Tôm Sú** (*Penaeus monodon*), **Tôm Càng Xanh** (*Macrobrachium rosenbergii*), **Tôm Hùm Bông / Xanh** (*Panulirus*), **Tôm He / Tôm Bạc Biển** (*Penaeus merguiensis*), **Tôm Đất / Tôm Rảo** (*Metapenaeus ensis*), **Tôm Tít / Bề Bề** (*Harpiosquilla*), và **Tôm Giống Post-Larvae (`PL8–PL16`)**.
  - Đi kèm Notebook huấn luyện GPU T4 trên Google Colab tại `ai-service/ShrimpChain_Vietnam_Species_Classifier_Colab.ipynb` (hỗ trợ hot-swap trọng số `best_species_yolo11s_cls.pt` vào `ai-service/weights/`).
- **AI #2 — Đếm số lượng & Đo kích cỡ đa tỉ lệ (`YOLO11s-V7 + ByteTrack`):**
  - Tự động nhận diện trục băng chuyền (`Auto-Axis CrossX / CrossY`), đếm cá thể, tính biểu cỡ `con/kg` cho tôm thương phẩm hoặc tách lưới quang học `4×4` (`1280px`) đo từng `mm` cho tôm giống Post-Larvae; cảnh báo tức thì lô **Tôm Xô / Lẫn Cỡ** (`độ đồng đều < 80%`).
- **AI #3 — Tự động Cào Giá Thị Trường 05:00 Sáng & Niêm phong Bằng chứng `SHA-256`:**
  - Bộ lập lịch tự động chạy lúc **05:00 sáng (`Asia/Ho_Chi_Minh`)** thu thập tin giá tôm nguyên liệu từ *Tạp chí Thủy sản Việt Nam*, *VASEP* và *Google News Thủy sản*, chuẩn hóa qua Gemini / NLP, cộng hệ số chứng chỉ xuất khẩu (`ASC`, `BAP`, `GlobalG.A.P`, `HACCP`, `VietGAP`) + độ đồng đều AI + biên lợi nhuận thương mại của chủ trại/thương lái.
  - Lưu trữ toàn bộ bằng chứng kiểm toán bất biến (`SHA-256 evidence_hash`, link báo gốc, văn bản chụp tại thời điểm cào `raw_excerpt` và nhật ký `Giá cũ → Giá mới`) tại phân hệ **Bằng chứng Giá 5h Sáng** trong trang Quản trị (`/admin`). Các đơn hàng đã đặt được khóa cứng `unit_price`.

### 2. Blockchain Smart Escrow & Truy xuất IPFS
- **Proof-of-Origin:** Video thu hoạch, ảnh kiểm định AI và chứng chỉ xuất khẩu PDF được ghim lên mạng **IPFS** và ghi nhận mã `CID` lên hợp đồng `ShrimpMarketplace.sol`.
- **Smart Escrow:** Tiền thanh toán của Buyer được khóa an toàn trên Smart Contract (`lockPayment`), giải ngân tự động về ví Farmer khi nghiệm thu (`releasePayment`) hoặc hoàn tiền/xử lý tranh chấp minh bạch (`refundPayment`).
- **Tích hợp Bộ chọn & ký ví Hardhat 5 Role trực tiếp trên trình duyệt:** Cho phép chuyển đổi 1-click giữa `ADMIN`, `FARMER (Thương phẩm)`, `FARMER (Tôm giống)`, `BUYER`, `USER (Chờ duyệt)` bằng chữ ký mật mã `EIP-191` thật mà không bắt buộc cài tiện ích trình duyệt, đồng thời tương thích đầy đủ với ví **MetaMask**.

---

## 🚀 Hướng dẫn Khởi chạy Nhanh trên Local

### Yêu cầu môi trường
- **Node.js** `>= 20.x`
- **Python** `>= 3.11` (kèm `fastapi`, `uvicorn`, `ultralytics`, `opencv-python`, `onnxruntime`)
- **PostgreSQL** (Neon Cloud PostgreSQL hoặc PostgreSQL Local)

### 1. Khởi chạy mạng Blockchain Hardhat (`:8545`)
```bash
cd blockchain
npm install
npx hardhat node --hostname 127.0.0.1 --port 8545

# Mở terminal mới để deploy Smart Contract:
npm run deploy:local
```

### 2. Khởi chạy AI Service (`:8000`)
```bash
cd ai-service
pip install -r requirements.txt
python -m uvicorn main:app --host 127.0.0.1 --port 8000
```
- Kiểm tra trạng thái nạp 2 mô hình AI tại: `http://127.0.0.1:8000/health`

### 3. Khởi chạy Backend (`:5000`)
```bash
cd backend
npm install
cp .env.example .env
# Điền DATABASE_URL / DIRECT_URL (PostgreSQL) và tùy chọn GEMINI_API_KEY, PINATA_JWT vào .env
npx prisma db push
npm run seed
npm start
```
- API Health: `http://localhost:5000/health`
- Bảng giá thị trường 05:00 sáng: `http://localhost:5000/api/market-prices`
- Tài liệu OpenAPI Swagger: `http://localhost:5000/api-docs`

### 4. Khởi chạy Frontend (`:5173`)
```bash
cd frontend
npm install
npm run dev -- --host --port 5173
```
- Truy cập giao diện sàn tại: **http://localhost:5173**

---

## 🧪 Kiểm thử Tự động
- **Smart Contract Mocha/Chai Tests:** `cd blockchain && npm test`
- **16-Gate Enterprise E2E & OWASP Verification:** `cd backend && npm test`
- **Frontend Lint & Build:** `cd frontend && npm run lint && npm run build`
