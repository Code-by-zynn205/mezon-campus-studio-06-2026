import prisma from "../lib/prisma.js";
import crypto from "crypto";
import { ethers } from "ethers";
import { signToken } from "../utils/jwt.js";
import ApiError from "../utils/ApiError.js";

const NONCE_TTL_MS = 5 * 60 * 1000; // 5 minutes

export function buildWalletAuthMessage(address, nonce) {
  return [
    "ShrimpChain Enterprise B2B Supply-Chain Authentication",
    `Domain: ${process.env.CLIENT_URL || "http://localhost:5173"}`,
    `Wallet: ${address.toLowerCase()}`,
    `Nonce: ${nonce}`,
    "Purpose: Xác thực quyền sở hữu ví Web3 để truy cập sàn giao dịch B2B.",
  ].join("\n");
}

async function getNonce(address) {
  const normalizedAddress = address.trim().toLowerCase();
  const nonce = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + NONCE_TTL_MS);

  const user = await prisma.user.findUnique({
    where: { wallet_address: normalizedAddress },
  });

  if (user) {
    if (user.is_locked) {
      throw new ApiError(403, "Tài khoản của bạn đã bị khóa bởi Quản trị viên");
    }
    await prisma.user.update({
      where: { wallet_address: normalizedAddress },
      data: {
        nonce,
        nonce_expires_at: expiresAt,
      },
    });
  } else {
    const adminAddresses = process.env.ADMIN_ADDRESSES || "";
    const admins = adminAddresses
      .split(",")
      .map((a) => a.trim().toLowerCase())
      .filter(Boolean);
    const isAdmin = admins.includes(normalizedAddress);
    const role = isAdmin ? "ADMIN" : "USER";

    await prisma.user.create({
      data: {
        wallet_address: normalizedAddress,
        role,
        nonce,
        nonce_expires_at: expiresAt,
      },
    });
  }

  return {
    nonce,
    message: buildWalletAuthMessage(normalizedAddress, nonce),
    expiresAt: expiresAt.toISOString(),
  };
}

async function verifySignature(address, signature) {
  const normalizedAddress = address.trim().toLowerCase();
  const user = await prisma.user.findUnique({
    where: { wallet_address: normalizedAddress },
  });

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  if (user.is_locked) {
    throw new ApiError(403, "Tài khoản của bạn đã bị khóa bởi Quản trị viên");
  }

  const nonce = user.nonce;
  if (!nonce) {
    throw new ApiError(401, "Phiên thách thức chữ ký không tồn tại hoặc đã được sử dụng");
  }

  if (user.nonce_expires_at && Date.now() > new Date(user.nonce_expires_at).getTime()) {
    await prisma.user.update({
      where: { wallet_address: normalizedAddress },
      data: { nonce: null, nonce_expires_at: null },
    });
    throw new ApiError(401, "Mã thách thức chữ ký đã hết hạn (5 phút). Vui lòng ký lại.");
  }

  const structuredMessage = buildWalletAuthMessage(normalizedAddress, nonce);
  let verified = false;

  for (const candidateMessage of [structuredMessage, nonce]) {
    try {
      const recovered = ethers.verifyMessage(candidateMessage, signature);
      if (recovered && recovered.toLowerCase() === normalizedAddress) {
        verified = true;
        break;
      }
    } catch {
      // Try fallback format
    }
  }

  if (!verified) {
    throw new ApiError(401, "Chữ ký ví Web3 không hợp lệ");
  }

  // Immediately invalidate the consumed nonce to prevent replay attacks
  await prisma.user.update({
    where: { wallet_address: normalizedAddress },
    data: {
      nonce: null,
      nonce_expires_at: null,
    },
  });

  const payload = {
    id: user.id.toString(),
    wallet_address: user.wallet_address,
    role: user.role,
  };

  return signToken(payload);
}

export default { getNonce, verifySignature, buildWalletAuthMessage };
