import adminRepository from "../repository/admin.repository.js";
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

export default {
  getFarmerApplications,
  approveFarmer,
  rejectFarmer,
  findFarmerById,
  getStats,
  getAllUsers,
  toggleUserStatus,
  getAdminLots,
  toggleHideLot,
  getAdminEscrows,
};
