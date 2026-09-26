// src/hooks/useAuth.js
// TODO: Custom hook để consume AuthContext
// const { user, connectWallet, disconnectWallet, isAuthenticated } = useAuth();
// Throw error nếu dùng ngoài AuthProvider
import { useContext } from "react";
import { AuthContext } from "../context/AuthContext";

export function useAuth() {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }

  return context;
}
