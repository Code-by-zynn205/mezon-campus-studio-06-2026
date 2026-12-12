// src/api/admin.api.js
import api from "./axiosInstance";

/**
 * Thống kê tổng quan hệ thống
 * GET /api/admin/stats
 */
export const getAdminStats = () => api.get("/api/admin/stats");

/**
 * Danh sách người dùng trên toàn hệ thống
 * GET /api/admin/users
 */
export const getAdminUsers = (params = {}) =>
  api.get("/api/admin/users", { params });

/**
 * Khóa / Mở khóa tài khoản người dùng
 * PATCH /api/admin/users/:id/status
 * Body: { is_locked: boolean }
 */
export const toggleUserLockStatus = (id, is_locked) =>
  api.patch(`/api/admin/users/${id}/status`, { is_locked });

/**
 * Danh sách tất cả lô hàng (kể cả DRAFT, HIDDEN, LOCKED)
 * GET /api/admin/lots
 */
export const getAdminLots = (params = {}) =>
  api.get("/api/admin/lots", { params });

/**
 * Ẩn / Hiện lô hàng khỏi Marketplace công khai
 * PUT /api/admin/lots/:id/hide
 * Body: { hidden?: boolean }
 */
export const toggleHideLot = (id, data = {}) =>
  api.put(`/api/admin/lots/${id}/hide`, data);

/**
 * Danh sách đơn hàng & giao dịch ký quỹ Escrow
 * GET /api/admin/escrows
 */
export const getAdminEscrows = (params = {}) =>
  api.get("/api/admin/escrows", { params });

/**
 * Hồ sơ đăng ký Farmer
 */
export const getFarmerApplications = (params = {}) =>
  api.get("/api/admin/farmer-applications", { params });

export const getFarmerApplicationById = (id) =>
  api.get(`/api/admin/farmer-applications/${id}`);

export const approveFarmerApplication = (id) =>
  api.post(`/api/admin/farmer-applications/${id}/approve`);

export const rejectFarmerApplication = (id, rejection_reason) =>
  api.post(`/api/admin/farmer-applications/${id}/reject`, { rejection_reason });

/**
 * Hồ sơ đăng ký Khách hàng Doanh nghiệp (BUYER KYB)
 */
export const getBuyerApplications = (params = {}) =>
  api.get("/api/admin/buyer-applications", { params });

export const approveBuyerApplication = (id) =>
  api.post(`/api/admin/buyer-applications/${id}/approve`);

export const rejectBuyerApplication = (id, rejection_reason) =>
  api.post(`/api/admin/buyer-applications/${id}/reject`, { rejection_reason });

/**
 * Kho Bằng Chứng AI Cào Giá Thị Trường 05:00 Sáng (SHA-256 Audit Proof)
 */
export const getAdminMarketEvidence = (limit = 15) =>
  api.get("/api/admin/market-evidence", { params: { limit } });

export const triggerAdminMarketScrape = () =>
  api.post("/api/admin/market-scrape");
