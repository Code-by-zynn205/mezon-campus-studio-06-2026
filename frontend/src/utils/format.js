// src/utils/format.js
import { formatEther } from "ethers";

const DEFAULT_IPFS_GATEWAY =
  import.meta.env.VITE_IPFS_GATEWAY || "https://gateway.pinata.cloud/ipfs/";
const DEFAULT_API_URL =
  import.meta.env.VITE_API_URL || "http://localhost:5000";

export function formatAddress(address) {
  if (!address || typeof address !== "string") {
    return "";
  }
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}

export function formatTxHash(txHash) {
  if (!txHash || typeof txHash !== "string") {
    return "";
  }
  if (txHash.length <= 16) return txHash;
  return `${txHash.slice(0, 10)}...${txHash.slice(-6)}`;
}

export function isValidHexTxHash(txHash) {
  return typeof txHash === "string" && /^0x[0-9a-fA-F]{64}$/.test(txHash);
}

export function getEtherscanTxUrl(txHash, chainId) {
  if (!isValidHexTxHash(txHash)) return null;
  const numericChain = Number(
    chainId || import.meta.env.VITE_CHAIN_ID || 11155111,
  );
  if (numericChain === 11155111) {
    return `https://sepolia.etherscan.io/tx/${txHash}`;
  }
  if (numericChain === 1) {
    return `https://etherscan.io/tx/${txHash}`;
  }
  return null;
}

export function getEtherscanAddressUrl(address, chainId) {
  if (!address || !/^0x[0-9a-fA-F]{40}$/.test(address)) return null;
  const numericChain = Number(
    chainId || import.meta.env.VITE_CHAIN_ID || 11155111,
  );
  if (numericChain === 11155111) {
    return `https://sepolia.etherscan.io/address/${address}`;
  }
  if (numericChain === 1) {
    return `https://etherscan.io/address/${address}`;
  }
  return null;
}

export function getIpfsGatewayUrl(cidOrUrl) {
  if (!cidOrUrl || typeof cidOrUrl !== "string") return "";
  const trimmed = cidOrUrl.trim();
  if (!trimmed) return "";

  if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
    return trimmed;
  }
  if (trimmed.startsWith("/uploads/")) {
    return `${DEFAULT_API_URL.replace(/\/$/, "")}${trimmed}`;
  }
  if (trimmed.startsWith("ipfs://")) {
    const cid = trimmed.slice("ipfs://".length).replace(/^ipfs\//, "");
    if (cid.startsWith("local-")) return "";
    return `${DEFAULT_IPFS_GATEWAY.replace(/\/?$/, "/")}${cid}`;
  }
  if (trimmed.startsWith("local-")) {
    return "";
  }
  return `${DEFAULT_IPFS_GATEWAY.replace(/\/?$/, "/")}${trimmed}`;
}

const NON_IMAGE_EXT_RE = /\.(mp4|mov|avi|mkv|webm|pdf)(\?.*)?$/i;

export function getLotImageUrl(lot, fallbackUrl = "") {
  const mediaList = Array.isArray(lot?.lot_media) ? lot.lot_media : [];
  const imageItem = mediaList.find(
    (m) =>
      m?.media_type === "IMAGE" ||
      (m?.file_url &&
        !NON_IMAGE_EXT_RE.test(m.file_url) &&
        m.media_type !== "VIDEO" &&
        m.media_type !== "DOCUMENT"),
  );
  if (imageItem?.file_url) {
    return getIpfsGatewayUrl(imageItem.file_url) || fallbackUrl;
  }
  const thumbItem = mediaList.find(
    (m) => m?.thumbail_url && !NON_IMAGE_EXT_RE.test(m.thumbail_url),
  );
  if (thumbItem?.thumbail_url) {
    return getIpfsGatewayUrl(thumbItem.thumbail_url) || fallbackUrl;
  }
  return fallbackUrl;
}

/**
 * Chuẩn hóa độ tin cậy AI về thang 0..100 (số thực)
 * - Nếu value nằm trong (0, 1] (ví dụ 0.93, 0.912, 1.0) -> nhân 100 (93.0, 91.2, 100.0)
 * - Nếu value nằm trong (1, 100] (ví dụ 93, 96.5) -> giữ nguyên (93.0, 96.5)
 * Không bao giờ hiển thị nhầm 0.93 thành 0.93%!
 */
export function normalizeConfidencePctNum(value) {
  if (value === null || value === undefined || value === "") return 0;
  const cleaned =
    typeof value === "string" ? value.replace("%", "").trim() : value;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const pct = num <= 1 ? num * 100 : num;
  return Math.min(Math.max(pct, 0), 100);
}

export function formatConfidencePct(value, fractionDigits = 1) {
  const pct = normalizeConfidencePctNum(value);
  return `${pct.toFixed(fractionDigits)}%`;
}

export function formatEth(wei) {
  if (!wei) {
    return "0 ETH";
  }
  return `${formatEther(wei)} ETH`;
}

export function formatDate(dateStr) {
  if (!dateStr) {
    return "";
  }
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("vi-VN");
}

export function formatPrice(price, currency = "VNĐ") {
  if (price === null || price === undefined) {
    return `0 ${currency}`;
  }
  return `${Number(price).toLocaleString("vi-VN")} ${currency}`;
}
