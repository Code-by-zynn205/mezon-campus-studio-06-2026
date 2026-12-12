import adminRepository from "../repository/admin.repository.js";
import prisma from "../lib/prisma.js";
import lotService from "./lot.service.js";
import ApiError from "../utils/ApiError.js";

async function approveFarmer(id, adminId) {
  const farmer = await adminRepository.findFarmerById(id);
  if (!farmer) {
    throw new ApiError(404, "Farmer application not found");
  }

  if (farmer.status !== "PENDING") {
    throw new ApiError(400, "Farmer application has already been processed");
  }

  return await adminRepository.approveFarmer({
    farmerApplicationId: farmer.id,
    userId: farmer.user_id,
    adminId,
  });
}

async function rejectFarmer(id, rejection_reason, adminId) {
  const farmer = await adminRepository.findFarmerById(id);
  if (!farmer) {
    throw new ApiError(404, "Farmer application not found");
  }

  return await adminRepository.rejectFarmer({
    id: farmer.id,
    rejection_reason,
    adminId,
  });
}

async function findFarmerById(id) {
  const farmer = await adminRepository.findFarmerById(id);
  if (!farmer) {
    throw new ApiError(404, "Farmer application not found");
  }
  return farmer;
}

async function getFarmerApplications({ page = 1, limit = 10, status }) {
  const skip = (page - 1) * limit;
  const where = {};

  if (status && status !== "ALL") {
    where.status = status;
  }

  const [farmers, total] = await Promise.all([
    adminRepository.getFarmerApplications({ where, take: limit, skip }),
    adminRepository.count(where),
  ]);

  return {
    farmers,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

async function getStats() {
  return await adminRepository.getStats();
}

async function getAllUsers({ page = 1, limit = 20, role, search } = {}) {
  const skip = (page - 1) * limit;
  const { users, total } = await adminRepository.getAllUsers({
    take: limit,
    skip,
    role,
    search,
  });
  return {
    users,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

async function toggleUserStatus(targetUserId, body = {}, currentAdminId) {
  if (String(targetUserId) === String(currentAdminId)) {
    throw new ApiError(400, "Admin không thể tự khóa tài khoản của chính mình");
  }

  const user = await adminRepository.findUserById(targetUserId);
  if (!user) {
    throw new ApiError(404, "User not found");
  }

  if (user.role === "ADMIN") {
    throw new ApiError(403, "Không thể khóa tài khoản Quản trị viên");
  }

  const explicitFlag =
    body.is_locked !== undefined
      ? body.is_locked
      : body.isLocked !== undefined
        ? body.isLocked
        : !user.is_locked;

  const updated = await adminRepository.updateUserLockStatus(
    targetUserId,
    explicitFlag,
  );
  return { user: updated };
}

async function getAdminLots({
  page = 1,
  limit = 20,
  status,
  search,
  shrimp_type,
} = {}) {
  const skip = (page - 1) * limit;
  const { lots, total } = await adminRepository.getAdminLots({
    take: limit,
    skip,
    status,
    search,
    shrimp_type,
  });

  return {
    lots,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

async function toggleHideLot(lotId, body = {}) {
  const hideOverride =
    body.hidden !== undefined
      ? body.hidden
      : body.is_hidden !== undefined
        ? body.is_hidden
        : undefined;
  return await lotService.toggleHideLot(lotId, hideOverride);
}

async function getAdminEscrows({
  page = 1,
  limit = 20,
  status,
  order_status,
} = {}) {
  const skip = (page - 1) * limit;
  const { orders, total } = await adminRepository.getAdminEscrows({
    take: limit,
    skip,
    status,
    order_status,
  });

  return {
    escrows: orders,
    orders,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
}

async function getBuyerApplications({ page = 1, limit = 15, status } = {}) {
  const p = Math.max(1, Number(page) || 1);
  const l = Math.min(50, Math.max(1, Number(limit) || 15));
  const skip = (p - 1) * l;
  const where = {};
  if (status && status !== "ALL") {
    where.status = status;
  }
  const [buyers, total] = await Promise.all([
    prisma.buyerApplication.findMany({
      where,
      take: l,
      skip,
      orderBy: { submitted_at: "desc" },
      include: {
        user: {
          select: {
            id: true,
            wallet_address: true,
            full_name: true,
            email: true,
            phone: true,
            role: true,
          },
        },
      },
    }),
    prisma.buyerApplication.count({ where }),
  ]);
  return {
    buyers,
    pagination: { page: p, limit: l, total, totalPages: Math.ceil(total / l) },
  };
}

async function approveBuyer(id, adminId) {
  const app = await prisma.buyerApplication.findUnique({ where: { id: Number(id) } });
  if (!app) {
    throw new ApiError(404, "Không tìm thấy hồ sơ đăng ký Buyer doanh nghiệp");
  }
  if (app.status !== "PENDING") {
    throw new ApiError(400, "Hồ sơ Buyer này đã được xử lý trước đó");
  }
  return await prisma.$transaction([
    prisma.buyerApplication.update({
      where: { id: app.id },
      data: {
        status: "APPROVED",
        reviewed_at: new Date(),
        reviewed_by: Number(adminId),
        rejection_reason: null,
      },
    }),
    prisma.user.update({
      where: { id: app.user_id },
      data: {
        role: "BUYER",
        company: app.company_name,
        tax_code: app.tax_code,
        business_license_no: app.business_license_no,
        legal_representative: app.legal_representative,
        headquarters_address: app.headquarters_address,
        bank_name: app.bank_name,
        bank_account_no: app.bank_account_no,
      },
    }),
  ]);
}

async function rejectBuyer(id, rejection_reason, adminId) {
  const app = await prisma.buyerApplication.findUnique({ where: { id: Number(id) } });
  if (!app) {
    throw new ApiError(404, "Không tìm thấy hồ sơ đăng ký Buyer doanh nghiệp");
  }
  return await prisma.buyerApplication.update({
    where: { id: app.id },
    data: {
      status: "REJECTED",
      rejection_reason: rejection_reason || "Hồ sơ pháp lý doanh nghiệp chưa đạt yêu cầu",
      reviewed_at: new Date(),
      reviewed_by: Number(adminId),
    },
  });
}

export default {
  getFarmerApplications,
  approveFarmer,
  rejectFarmer,
  findFarmerById,
  getBuyerApplications,
  approveBuyer,
  rejectBuyer,
  getStats,
  getAllUsers,
  toggleUserStatus,
  getAdminLots,
  toggleHideLot,
  getAdminEscrows,
};
