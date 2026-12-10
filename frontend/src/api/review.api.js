// src/api/review.api.js
import api from "./axiosInstance";

/**
 * Tạo đánh giá mới cho đơn hàng đã hoàn tất (COMPLETED)
 * POST /api/reviews
 * Body: { order_id: number | string, rating: number, comment: string }
 */
export const createReview = (data) => api.post("/api/reviews", data);

/**
 * Lấy danh sách đánh giá theo lô hàng
 * GET /api/reviews/lot/:lotId
 */
export const getReviewsByLotId = (lotId) =>
  api.get(`/api/reviews/lot/${lotId}`);
