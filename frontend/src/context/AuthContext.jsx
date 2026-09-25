// src/context/AuthContext.jsx
/* eslint-disable react-refresh/only-export-components */
import { createContext, useState, useEffect } from "react";
import { BrowserProvider, Wallet } from "ethers";
import { getNonce, verifySignature } from "../api/auth.api";
import {
  getProfile,
  registerBuyer as apiRegisterBuyer,
  registerFarmer as apiRegisterFarmer,
} from "../api/user.api";
import {
  BUILTIN_WALLET_STORAGE_KEY,
  HARDHAT_ROLE_WALLETS,
} from "../constants/hardhatRoleWallets";
import { decodeToken, isTokenExpired } from "../utils/auth.utils";

export const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(() => {
    const savedToken = localStorage.getItem("token");
    if (!savedToken || isTokenExpired(savedToken)) {
      return null;
    }
    return decodeToken(savedToken);
  });

  const [token, setToken] = useState(() => {
    const savedToken = localStorage.getItem("token");
    if (!savedToken) {
      return null;
    }
    if (isTokenExpired(savedToken)) {
      localStorage.removeItem("token");
      localStorage.removeItem(BUILTIN_WALLET_STORAGE_KEY);
      return null;
    }
    return savedToken;
  });

  const [isAuthenticated, setIsAuthenticated] = useState(() => {
    const savedToken = localStorage.getItem("token");
    if (!savedToken) {
      return false;
    }
    return !isTokenExpired(savedToken);
  });

  const [isLoading, setIsLoading] = useState(false);
  const [isWalletModalOpen, setIsWalletModalOpen] = useState(false);

  const openWalletModal = () => setIsWalletModalOpen(true);
  const closeWalletModal = () => setIsWalletModalOpen(false);

  const refreshProfile = async () => {
    try {
      const res = await getProfile();
      const profileData = res.data?.user || res.data;
      if (profileData) {
        setUser((prev) => ({ ...prev, ...profileData }));
      }
      return profileData;
    } catch (error) {
      console.error("Failed to refresh profile", error);
      throw error;
    }
  };

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      await Promise.resolve();
      if (isAuthenticated && !ignore) {
        refreshProfile().catch(() => {});
      }
    };
    load();
    return () => {
      ignore = true;
    };
  }, [isAuthenticated, token]);

  const becomeBuyer = async (formData) => {
    setIsLoading(true);
    try {
      const response = await apiRegisterBuyer(formData);
      await refreshProfile();
      return response.data;
    } finally {
      setIsLoading(false);
    }
  };

  const applyFarmer = async (formData) => {
    setIsLoading(true);
    try {
      const response = await apiRegisterFarmer(formData);
      await refreshProfile();
      return response.data;
    } finally {
      setIsLoading(false);
    }
  };

  const disconnectWallet = () => {
    localStorage.removeItem("token");
    localStorage.removeItem(BUILTIN_WALLET_STORAGE_KEY);
    setToken(null);
    setUser(null);
    setIsAuthenticated(false);
    setIsLoading(false);
  };

  /**
   * Đăng nhập trực tiếp 1-click bằng ví Hardhat theo Role (Admin / Farmer / Buyer / Applicant)
   * Ký chữ ký mật mã EIP-191 thật 100% với Backend (/api/auth/nonce -> /api/auth/verify), không cần cài extension.
   */
  const connectRoleWallet = async (roleKey) => {
    const preset = HARDHAT_ROLE_WALLETS.find((w) => w.key === roleKey);
    if (!preset) {
      throw new Error("Không tìm thấy cấu hình ví cho Role này.");
    }

    try {
      setIsLoading(true);
      const signerWallet = new Wallet(preset.privateKey);
      const walletAddress = signerWallet.address.toLowerCase();

      const nonce = await getNonce(walletAddress);
      const signature = await signerWallet.signMessage(nonce);
      const jwtToken = await verifySignature(walletAddress, signature);

      const userData = decodeToken(jwtToken);
      if (!userData) {
        throw new Error("Invalid Token");
      }

      localStorage.setItem("token", jwtToken);
      localStorage.setItem(BUILTIN_WALLET_STORAGE_KEY, preset.key);

      setToken(jwtToken);
      setUser(userData);
      setIsAuthenticated(true);
      setIsWalletModalOpen(false);
      return { user: userData, preset };
    } catch (error) {
      console.error("Role wallet login failed:", error);
      alert(
        "Lỗi đăng nhập ví Role: " +
          (error.response?.data?.message || error.message || "Không xác định"),
      );
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Kết nối qua tiện ích MetaMask (nếu trình duyệt đã cài).
   */
  const connectMetaMaskExtension = async () => {
    try {
      setIsLoading(true);
      let ethereum = window.ethereum;
      if (ethereum?.providers?.length) {
        ethereum = ethereum.providers.find((p) => p.isMetaMask) || ethereum;
      }

      if (!ethereum) {
        setIsWalletModalOpen(true);
        return null;
      }

      const accounts = await ethereum.request({
        method: "eth_requestAccounts",
      });
      if (!accounts || accounts.length === 0) {
        throw new Error("No wallet account found");
      }

      const walletAddress = accounts[0];
      const nonce = await getNonce(walletAddress);
      const provider = new BrowserProvider(ethereum);
      const signer = await provider.getSigner();
      const signature = await signer.signMessage(nonce);
      const jwtToken = await verifySignature(walletAddress, signature);

      const userData = decodeToken(jwtToken);
      if (!userData) {
        throw new Error("Invalid Token");
      }

      localStorage.removeItem(BUILTIN_WALLET_STORAGE_KEY);
      localStorage.setItem("token", jwtToken);

      setToken(jwtToken);
      setUser(userData);
      setIsAuthenticated(true);
      setIsWalletModalOpen(false);
      return userData;
    } catch (error) {
      console.error(error);
      localStorage.removeItem("token");
      setToken(null);
      setUser(null);
      setIsAuthenticated(false);

      if (
        error.code === 4001 ||
        error.message?.includes("rejected") ||
        error.message?.includes("user rejected")
      ) {
        alert("Bạn đã hủy hoặc từ chối ký chữ ký trên MetaMask.");
      } else if (
        error.message?.includes("Network Error") ||
        error.code === "ERR_NETWORK"
      ) {
        alert(
          "Không thể kết nối đến máy chủ Backend (http://localhost:5000). Vui lòng kiểm tra lại backend.",
        );
      } else {
        alert(
          "Lỗi kết nối MetaMask: " +
            (error.response?.data?.message || error.message || "Không xác định"),
        );
      }
      throw error;
    } finally {
      setIsLoading(false);
    }
  };

  /**
   * Mặc định mọi nút "Kết nối ví" trên toàn trang sẽ mở hộp chọn nhanh Ví theo Role (kèm tùy chọn MetaMask).
   */
  const connectWallet = async () => {
    setIsWalletModalOpen(true);
  };

  const value = {
    user,
    token,
    isAuthenticated,
    isLoading,
    isWalletModalOpen,
    openWalletModal,
    closeWalletModal,
    disconnectWallet,
    connectWallet,
    connectRoleWallet,
    connectMetaMaskExtension,
    refreshProfile,
    becomeBuyer,
    applyFarmer,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
