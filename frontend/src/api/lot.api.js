// src/api/lot.api.js
import api from "./axiosInstance";

export const getLots = (params) => api.get("/api/lots", { params });
export const getLotById = (id) => api.get(`/api/lots/${id}`);

/**
 * createLot - Đăng lô hàng mới với media files & chứng nhận PDF (multipart/form-data)
 * @param {FormData} formData
 */
export const createLot = (formData) =>
  api.post("/api/lots", formData, {
    headers: { "Content-Type": "multipart/form-data" },
  });

/**
 * updateLot - Farmer chỉnh sửa thông tin lô hàng
 * PUT /api/lots/:id
 */
export const updateLot = (id, data) => api.put(`/api/lots/${id}`, data);

/**
 * recordLotBlockchain - Ghi nhận / xác minh TxHash on-chain của lô hàng
 * POST /api/lots/:id/blockchain
 * Body: { txHash, blockNumber, network, contractAddress, metadataCid }
 */
export const recordLotBlockchain = (id, data) =>
  api.post(`/api/lots/${id}/blockchain`, data);
