// src/api/order.api.js
import api from "./axiosInstance";

/**
 * Tạo đơn hàng mới
 * POST /api/order
 * Body: { lotId: number, quantity: number }
 */
export const createOrder = (data) => api.post("/api/order", data);

/**
 * Lấy danh sách đơn hàng của user đang đăng nhập (xác định qua JWT)
 * GET /api/order
 * Query: { role?, status?, page?, limit? }
 */
export const getMyOrders = (params = {}) => {
  const cleanParams = {};
  if (params && typeof params === "object") {
    if (params.role) cleanParams.role = params.role;
    if (params.status && params.status !== "ALL") cleanParams.status = params.status;
    if (params.page) cleanParams.page = params.page;
    if (params.limit) cleanParams.limit = params.limit;
  }
  return api.get("/api/order", { params: cleanParams });
};

/**
 * Lấy chi tiết đơn hàng theo ID
 * GET /api/order/:id
 */
export const getOrderById = (id) => api.get(`/api/order/${id}`);

/**
 * Buyer khóa cọc Escrow → chuyển order sang ESCROW
 * POST /api/order/:id/escrow
 * Body: { txHash?, network?, contractAddress? }
 */
export const confirmEscrow = (id, data = {}) =>
  api.post(`/api/order/${id}/escrow`, data);

/**
 * Farmer xác nhận giao hàng → chuyển order sang SHIPPING
 * POST /api/order/:id/ship
 */
export const shipOrder = (id, data = {}) =>
  api.post(`/api/order/${id}/ship`, data);

/**
 * Buyer xác nhận đã nhận hàng (hoặc Farmer rút tiền sau Time-lock) → COMPLETED
 * POST /api/order/:id/complete
 * Body: { txHash?, claimAfterTimelock? }
 */
export const completeOrder = (id, data = {}) =>
  api.post(`/api/order/${id}/complete`, data);

/**
 * Farmer hoặc Admin hoàn tiền ký quỹ Escrow → CANCELLED / REFUNDED
 * POST /api/order/:id/refund
 * Body: { txHash?, reason? }
 */
export const refundOrder = (id, data = {}) =>
  api.post(`/api/order/${id}/refund`, data);

/**
 * Cập nhật đơn hàng (khi đang PENDING)
 * PUT /api/order/:id
 */
export const updateOrder = (id, data) => api.put(`/api/order/${id}`, data);
