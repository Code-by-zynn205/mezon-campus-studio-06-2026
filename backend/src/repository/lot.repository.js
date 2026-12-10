// src/repository/lot.repository.js
import prisma from "../lib/prisma.js";

const FARMER_PUBLIC_SELECT = {
  id: true,
  full_name: true,
  wallet_address: true,
  company: true,
  country: true,
  tax_code: true,
  business_license_no: true,
  legal_representative: true,
  headquarters_address: true,
  farmer_application: {
    select: {
      farm_name: true,
      farm_address: true,
      pond_code: true,
      farming_area_ha: true,
      vietgap_cert_no: true,
      annual_capacity_tons: true,
      status: true,
    },
  },
};

async function create(data) {
  return await prisma.shrimpLot.create({
    data,
  });
}

async function findMany({ where, skip, take, orderBy }) {
  return await prisma.shrimpLot.findMany({
    where,
    skip,
    take,
    orderBy,
    include: {
      user: {
        select: FARMER_PUBLIC_SELECT,
      },
      lot_media: {
        orderBy: { media_type: "asc" },
      },
      ai_analysis: true,
      ipfs_metadata: true,
      blockchain_records: true,
    },
  });
}

async function findById(id) {
  return await prisma.shrimpLot.findUnique({
    where: {
      id: Number(id),
    },
    include: {
      user: {
        select: {
          ...FARMER_PUBLIC_SELECT,
          phone: true,
          email: true,
        },
      },
      lot_media: {
        orderBy: { media_type: "asc" },
      },
      ai_analysis: true,
      ipfs_metadata: true,
      blockchain_records: true,
    },
  });
}

async function count(where) {
  return await prisma.shrimpLot.count({
    where,
  });
}

async function update(id, data) {
  return await prisma.shrimpLot.update({
    where: { id: Number(id) },
    data,
    include: {
      user: {
        select: FARMER_PUBLIC_SELECT,
      },
      lot_media: {
        orderBy: { media_type: "asc" },
      },
      ai_analysis: true,
      ipfs_metadata: true,
      blockchain_records: true,
    },
  });
}

export default { create, findMany, count, findById, update };
