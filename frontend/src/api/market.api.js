// src/api/market.api.js
import api from "./axiosInstance";

/**
 * Bảng giá tôm thị trường Việt Nam mới nhất (tự động cập nhật 05:00 sáng GMT+7)
 * GET /api/market-prices
 */
export const getLatestMarketPrices = () => api.get("/api/market-prices");

/**
 * Chạy Chuỗi 3 AI xem trước trên ảnh/video tải lên:
 * Bước 1: Phân loại 8 loài tôm Việt Nam (YOLO11-cls)
 * Bước 2: Đếm số lượng & Đo kích cỡ (YOLO11s-V7 + ByteTrack)
 * Bước 3: Gán giá động theo bảng giá thị trường 05:00 sáng hôm nay
 * POST /api/ai/analyze
 */
export const previewClassifyCountAndPrice = (formData) =>
  api.post("/api/ai/analyze", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });

