// src/api/upload.api.js
// TODO: Upload file lên IPFS qua Backend
// uploadFile(file) → POST /api/upload (multipart/form-data)
// Lưu ý: phải set Content-Type: multipart/form-data qua FormData
import api from './axiosInstance';

export const uploadFile = (file, onUploadProgress) => {
  const formData = new FormData();
  formData.append('file', file);
  return api.post('/api/upload', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress,
  });
};
