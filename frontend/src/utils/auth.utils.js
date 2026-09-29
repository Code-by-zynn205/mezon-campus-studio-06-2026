// src/utils/auth.utils.js

import { jwtDecode } from "jwt-decode";

// decodeToken
export function decodeToken(token) {
  try {
    return jwtDecode(token);
  } catch {
    return null;
  }
}

// check thử token có còn hiệu lực
export function isTokenExpired(token) {
  const payload = decodeToken(token);

  if (!payload?.exp) {
    return true;
  }
  return payload.exp * 1000 < Date.now();
}
