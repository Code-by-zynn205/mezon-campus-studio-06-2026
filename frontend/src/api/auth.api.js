// src/api/auth.api.js
import api from "./axiosInstance";

export const getNonce = async (address) => {
  const response = await api.get("/api/auth/nonce", {
    params: { address },
  });
  const data = response.data?.data || {};
  return data.message || data.nonce;
};

export const verifySignature = async (address, signature) => {
  const response = await api.post("/api/auth/verify", { address, signature });
  return response.data?.data?.token;
};
