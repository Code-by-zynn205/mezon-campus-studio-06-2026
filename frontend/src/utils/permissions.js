// src/constants/permissions.js

import { ROLES } from "../constants/roles.js";

export const isAdmin = (role) => {
  return role === ROLES.ADMIN;
};

export const isFarmer = (role) => {
  return role === ROLES.FARMER;
};

export const isBuyer = (role) => {
  return role === ROLES.BUYER;
};

export const isUser = (role) => {
  return role === ROLES.USER;
};

// =========================
// BUY / SELL
// =========================

export const canSell = (role) => {
  return role === ROLES.FARMER;
};

export const canBuy = (role) => {
  return role === ROLES.BUYER;
};

// Buyer, Farmer và User đều được xem trang Quản lý đơn hàng (Buyer/User xem đơn mua, Farmer xem đơn bán)
export const canAccessOrders = (role) => {
  return role === ROLES.BUYER || role === ROLES.FARMER || role === ROLES.USER;
};

// Ai cũng được xem Marketplace
export const canBrowseMarketplace = () => {
  return true;
};
