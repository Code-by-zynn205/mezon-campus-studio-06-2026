import prisma from "../lib/prisma.js";

async function findFarmerById(id) {
  return await prisma.farmerApplication.findUnique({
    where: { id: Number(id) },
    include: {
      user: {
        select: {
          id: true,
          full_name: true,
          wallet_address: true,
          role: true,
          email: true,
          phone: true,
          company: true,
          country: true,
        },
      },
    },
  });
}

async function approveFarmer({ farmerApplicationId, userId, adminId }) {
  return await prisma.$transaction([
    prisma.user.update({
      where: { id: Number(userId) },
      data: { role: "FARMER" },
    }),
    prisma.farmerApplication.update({
      where: { id: Number(farmerApplicationId) },
      data: {
        status: "APPROVED",
        reviewed_at: new Date(),
        ...(adminId ? { reviewed_by: Number(adminId) } : {}),
      },
    }),
  ]);
}

async function rejectFarmer({ id, rejection_reason, adminId }) {
  return await prisma.farmerApplication.update({
    where: { id: Number(id) },
    data: {
      status: "REJECTED",
      reviewed_at: new Date(),
      rejection_reason,
      ...(adminId ? { reviewed_by: Number(adminId) } : {}),
    },
  });
}

async function count(where) {
  return await prisma.farmerApplication.count({ where });
}

async function getFarmerApplications({ where, take, skip }) {
  return await prisma.farmerApplication.findMany({
    where,
    take,
    skip,
    include: {
      user: {
        select: {
          id: true,
          full_name: true,
          wallet_address: true,
          role: true,
          company: true,
          country: true,
          tax_code: true,
          business_license_no: true,
          legal_representative: true,
        },
      },
    },
    orderBy: { submitted_at: "desc" },
  });
}

async function getStats() {
  const [
    totalUsers,
    usersByRoleRaw,
    lockedUsersCount,
    totalLots,
    lotsByStatusRaw,
    totalOrders,
    ordersByStatusRaw,
    volumeByCurrencyRaw,
    escrowByStatusRaw,
    pendingApplications,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.groupBy({
      by: ["role"],
      _count: { _all: true },
    }),
    prisma.user.count({ where: { is_locked: true } }),
    prisma.shrimpLot.count(),
    prisma.shrimpLot.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.order.count(),
    prisma.order.groupBy({
      by: ["order_status"],
      _count: { _all: true },
    }),
    prisma.order.groupBy({
      by: ["currency"],
      where: {
        order_status: { in: ["ESCROW", "SHIPPING", "COMPLETED"] },
      },
      _sum: { total_amount: true },
      _count: { _all: true },
    }),
    prisma.escrow_transactions.groupBy({
      by: ["status"],
      _count: { _all: true },
      _sum: { escrow_amount: true },
    }),
    prisma.farmerApplication.count({ where: { status: "PENDING" } }),
  ]);

  const usersByRole = { ADMIN: 0, FARMER: 0, BUYER: 0, USER: 0 };
  for (const row of usersByRoleRaw) {
    usersByRole[row.role] = row._count._all;
  }

  const lotsByStatus = {
    DRAFT: 0,
    AI_ANALYZED: 0,
    LISTED: 0,
    LOCKED: 0,
    SOLD: 0,
    COMPLETED: 0,
    HIDDEN: 0,
  };
  for (const row of lotsByStatusRaw) {
    lotsByStatus[row.status] = row._count._all;
  }

  const ordersByStatus = {
    PENDING: 0,
    ESCROW: 0,
    SHIPPING: 0,
    COMPLETED: 0,
    CANCELLED: 0,
    SOLD_OUT: 0,
  };
  for (const row of ordersByStatusRaw) {
    ordersByStatus[row.order_status] = row._count._all;
  }

  const volumeByCurrency = {};
  let totalTransactionVolume = 0;
  for (const row of volumeByCurrencyRaw) {
    const sum = Number(row._sum.total_amount || 0);
    volumeByCurrency[row.currency] = {
      amount: sum,
      orders: row._count._all,
    };
    totalTransactionVolume += sum;
  }

  const escrowByStatus = { LOCKED: 0, RELEASED: 0, REFUNDED: 0 };
  for (const row of escrowByStatusRaw) {
    escrowByStatus[row.status] = row._count._all;
  }

  return {
    totalUsers,
    lockedUsersCount,
    usersByRole,
    totalLots,
    lotsByStatus,
    totalOrders,
    ordersByStatus,
    totalEscrowAmount: totalTransactionVolume,
    totalTransactionVolume,
    volumeByCurrency,
    escrowByStatus,
    pendingApplications,
  };
}

async function getAllUsers({ take, skip, role, search }) {
  const where = {};
  if (role && role !== "ALL") {
    where.role = role;
  }
  if (search && search.trim() !== "") {
    const q = search.trim();
    where.OR = [
      { full_name: { contains: q, mode: "insensitive" } },
      { email: { contains: q, mode: "insensitive" } },
      { wallet_address: { contains: q, mode: "insensitive" } },
      { company: { contains: q, mode: "insensitive" } },
    ];
  }

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      take,
      skip,
      select: {
        id: true,
        full_name: true,
        email: true,
        role: true,
        wallet_address: true,
        phone: true,
        company: true,
        country: true,
        tax_code: true,
        business_license_no: true,
        legal_representative: true,
        is_locked: true,
        created_at: true,
      },
      orderBy: { created_at: "desc" },
    }),
    prisma.user.count({ where }),
  ]);

  return { users, total };
}

async function findUserById(id) {
  return await prisma.user.findUnique({
    where: { id: Number(id) },
  });
}

async function updateUserLockStatus(id, isLocked) {
  return await prisma.user.update({
    where: { id: Number(id) },
    data: { is_locked: Boolean(isLocked) },
    select: {
      id: true,
      full_name: true,
      email: true,
      role: true,
      wallet_address: true,
      phone: true,
      company: true,
      country: true,
      is_locked: true,
      created_at: true,
    },
  });
}

async function getAdminLots({ take, skip, status, search, shrimp_type }) {
  const where = {};
  if (status && status.toUpperCase() !== "ALL") {
    where.status = status.toUpperCase();
  }
  if (shrimp_type && shrimp_type.toUpperCase() !== "ALL") {
    where.shrimp_type = shrimp_type;
  }
  if (search && search.trim() !== "") {
    const q = search.trim();
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { lote_code: { contains: q, mode: "insensitive" } },
      { origin: { contains: q, mode: "insensitive" } },
      { export_certification: { contains: q, mode: "insensitive" } },
    ];
  }

  const [lots, total] = await Promise.all([
    prisma.shrimpLot.findMany({
      where,
      take,
      skip,
      include: {
        user: {
          select: {
            id: true,
            full_name: true,
            wallet_address: true,
            company: true,
          },
        },
        lot_media: {
          orderBy: { media_type: "asc" },
        },
        ai_analysis: true,
        ipfs_metadata: true,
        blockchain_records: true,
      },
      orderBy: { created_at: "desc" },
    }),
    prisma.shrimpLot.count({ where }),
  ]);

  return { lots, total };
}

async function getAdminEscrows({ take, skip, status, order_status }) {
  const where = {};

  if (order_status && order_status.toUpperCase() !== "ALL") {
    where.order_status = order_status.toUpperCase();
  } else {
    where.OR = [
      { order_status: { in: ["ESCROW", "SHIPPING", "COMPLETED", "CANCELLED"] } },
      { escrow_transactions: { isNot: null } },
    ];
  }

  if (status && status.toUpperCase() !== "ALL") {
    where.escrow_transactions = {
      status: status.toUpperCase(),
    };
  }

  const [orders, total] = await Promise.all([
    prisma.order.findMany({
      where,
      take,
      skip,
      include: {
        ShrimpLot: {
          include: {
            user: {
              select: {
                id: true,
                full_name: true,
                wallet_address: true,
                company: true,
              },
            },
            lot_media: {
              orderBy: { media_type: "asc" },
              take: 1,
            },
          },
        },
        user: {
          select: {
            id: true,
            full_name: true,
            wallet_address: true,
            company: true,
          },
        },
        escrow_transactions: true,
      },
      orderBy: { created_at: "desc" },
    }),
    prisma.order.count({ where }),
  ]);

  return { orders, total };
}

export default {
  getFarmerApplications,
  count,
  approveFarmer,
  rejectFarmer,
  findFarmerById,
  getStats,
  getAllUsers,
  findUserById,
  updateUserLockStatus,
  getAdminLots,
  getAdminEscrows,
};
