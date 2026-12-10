import prisma from "../lib/prisma.js";
import { verifyToken } from "../utils/jwt.js";

async function hydrateVerifiedUser(decoded) {
  if (decoded?.id === undefined || decoded?.id === null) {
    return null;
  }
  const dbUser = await prisma.user.findUnique({
    where: { id: Number(decoded.id) },
    select: {
      id: true,
      role: true,
      wallet_address: true,
      is_locked: true,
    },
  });
  return dbUser;
}

async function authenticate(req, res, next) {
  const authorization = req.headers.authorization;

  if (!authorization) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized - Vui lòng đăng nhập",
    });
  }

  const parts = authorization.split(" ");
  if (parts.length !== 2 || parts[0] !== "Bearer" || !parts[1]) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized - Định dạng token không hợp lệ",
    });
  }

  let decoded;
  try {
    decoded = verifyToken(parts[1]);
  } catch {
    return res.status(401).json({
      success: false,
      message: "Unauthorized - Token không hợp lệ hoặc đã hết hạn",
    });
  }

  try {
    const dbUser = await hydrateVerifiedUser(decoded);

    if (!dbUser) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized - Tài khoản không tồn tại",
      });
    }

    if (dbUser.is_locked) {
      return res.status(403).json({
        success: false,
        message: "Forbidden - Tài khoản của bạn đã bị khóa",
      });
    }

    req.user = {
      ...decoded,
      id: dbUser.id.toString(),
      role: dbUser.role,
      wallet_address: dbUser.wallet_address,
      is_locked: dbUser.is_locked,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

async function optionalAuthenticate(req, _res, next) {
  const authorization = req.headers.authorization;
  if (!authorization) {
    return next();
  }
  const parts = authorization.split(" ");
  if (parts.length !== 2 || parts[0] !== "Bearer" || !parts[1]) {
    return next();
  }
  try {
    const decoded = verifyToken(parts[1]);
    const dbUser = await hydrateVerifiedUser(decoded);
    if (dbUser && !dbUser.is_locked) {
      req.user = {
        ...decoded,
        id: dbUser.id.toString(),
        role: dbUser.role,
        wallet_address: dbUser.wallet_address,
        is_locked: dbUser.is_locked,
      };
    }
  } catch {
    // Ignore invalid optional token on public routes
  }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: "Unauthorized - Bạn chưa đăng nhập",
      });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: "Forbidden - Bạn không có quyền thực hiện thao tác này",
      });
    }
    next();
  };
}

export { authenticate, optionalAuthenticate, requireRole };
