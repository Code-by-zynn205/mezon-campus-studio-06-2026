// src/repository/user.repository.js
import prisma from "../lib/prisma.js";

async function registerBuyer({ where, userData, buyerData }) {
  return await prisma.$transaction([
    prisma.user.update({
      where,
      data: userData,
    }),
    prisma.buyerApplication.upsert({
      where: { user_id: buyerData.user_id },
      update: {
        company_name: buyerData.company_name,
        tax_code: buyerData.tax_code,
        business_license_no: buyerData.business_license_no,
        legal_representative: buyerData.legal_representative,
        headquarters_address: buyerData.headquarters_address,
        warehouse_address: buyerData.warehouse_address,
        monthly_volume_tons: buyerData.monthly_volume_tons,
        bank_name: buyerData.bank_name,
        bank_account_no: buyerData.bank_account_no,
        phone: buyerData.phone,
        email: buyerData.email,
        status: "PENDING",
        rejection_reason: null,
        submitted_at: new Date(),
      },
      create: buyerData,
    }),
  ]);
}

async function registerFarmer({ where, userData, farmerData }) {
  return await prisma.$transaction([
    prisma.user.update({
      where,
      data: userData,
    }),
    prisma.farmerApplication.upsert({
      where: { user_id: farmerData.user_id },
      update: {
        email: farmerData.email,
        phone: farmerData.phone,
        farm_name: farmerData.farm_name,
        farm_address: farmerData.farm_address,
        farm_description: farmerData.farm_description,
        tax_code: farmerData.tax_code,
        business_license_no: farmerData.business_license_no,
        pond_code: farmerData.pond_code,
        farming_area_ha: farmerData.farming_area_ha,
        vietgap_cert_no: farmerData.vietgap_cert_no,
        annual_capacity_tons: farmerData.annual_capacity_tons,
        status: "PENDING",
        rejection_reason: null,
        submitted_at: new Date(),
      },
      create: farmerData,
    }),
  ]);
}

async function findUserByWalletAddress(walletAddress) {
  return await prisma.user.findUnique({
    where: {
      wallet_address: walletAddress.trim().toLowerCase(),
    },
    include: {
      farmer_application: true,
      buyer_application: true,
    },
  });
}

async function findUserById(id) {
  return await prisma.user.findUnique({
    where: { id: Number(id) },
    include: { farmer_application: true, buyer_application: true },
  });
}

async function updateProfile(userId, { userFields, farmFields }) {
  const uid = Number(userId);
  const FARM_SPECIFIC_KEYS = [
    "farm_name",
    "farm_address",
    "farm_description",
    "pond_code",
    "farming_area_ha",
    "vietgap_cert_no",
    "annual_capacity_tons",
  ];

  return await prisma.$transaction(async (tx) => {
    const currentUser = await tx.user.findUnique({
      where: { id: uid },
      select: { role: true },
    });

    if (Object.keys(userFields).length > 0) {
      await tx.user.update({
        where: { id: uid },
        data: userFields,
      });
    }

    if (Object.keys(farmFields).length > 0) {
      const existingApp = await tx.farmerApplication.findUnique({
        where: { user_id: uid },
      });
      if (existingApp) {
        await tx.farmerApplication.update({
          where: { user_id: uid },
          data: {
            ...farmFields,
            ...(userFields.email !== undefined ? { email: userFields.email } : {}),
            ...(userFields.phone !== undefined ? { phone: userFields.phone } : {}),
          },
        });
      } else {
        const hasFarmSpecificValues = FARM_SPECIFIC_KEYS.some(
          (k) => farmFields[k] !== undefined && farmFields[k] !== null,
        );
        if (currentUser?.role === "FARMER" && hasFarmSpecificValues) {
          await tx.farmerApplication.create({
            data: {
              user_id: uid,
              status: "APPROVED",
              ...farmFields,
              ...(userFields.email !== undefined ? { email: userFields.email } : {}),
              ...(userFields.phone !== undefined ? { phone: userFields.phone } : {}),
            },
          });
        }
      }
    }

    return await tx.user.findUnique({
      where: { id: uid },
      include: { farmer_application: true, buyer_application: true },
    });
  });
}

export default {
  registerBuyer,
  registerFarmer,
  findUserByWalletAddress,
  findUserById,
  updateProfile,
};
