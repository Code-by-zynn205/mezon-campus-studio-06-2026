// src/services/user.service.js
import userRepository from "../repository/user.repository.js";
import ApiError from "../utils/ApiError.js";

function toOptionalDecimal(val) {
  if (val === undefined) return undefined;
  if (val === "" || val === null) return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function formatProfileResponse(user) {
  const id = user.id.toString();
  return {
    id,
    role: user.role,
    wallet_address: user.wallet_address,
    full_name: user.full_name || null,
    email: user.email || null,
    phone: user.phone || null,
    company: user.company || null,
    country: user.country || null,
    tax_code: user.tax_code || user.farmer_application?.tax_code || null,
    business_license_no:
      user.business_license_no ||
      user.farmer_application?.business_license_no ||
      null,
    legal_representative: user.legal_representative || null,
    headquarters_address: user.headquarters_address || null,
    bank_name: user.bank_name || null,
    bank_account_no: user.bank_account_no || null,
    is_locked: Boolean(user.is_locked),
    created_at: user.created_at,
    farm_name: user.farmer_application?.farm_name || null,
    farm_address: user.farmer_application?.farm_address || null,
    farm_description: user.farmer_application?.farm_description || null,
    pond_code: user.farmer_application?.pond_code || null,
    farming_area_ha:
      user.farmer_application?.farming_area_ha !== null &&
      user.farmer_application?.farming_area_ha !== undefined
        ? Number(user.farmer_application.farming_area_ha)
        : null,
    vietgap_cert_no: user.farmer_application?.vietgap_cert_no || null,
    annual_capacity_tons:
      user.farmer_application?.annual_capacity_tons !== null &&
      user.farmer_application?.annual_capacity_tons !== undefined
        ? Number(user.farmer_application.annual_capacity_tons)
        : null,
    farmer_application_status: user.farmer_application?.status || null,
    rejection_reason: user.farmer_application?.rejection_reason || null,
    buyer_application_status: user.buyer_application?.status || null,
    buyer_rejection_reason: user.buyer_application?.rejection_reason || null,
    warehouse_address: user.buyer_application?.warehouse_address || null,
    monthly_volume_tons:
      user.buyer_application?.monthly_volume_tons !== null &&
      user.buyer_application?.monthly_volume_tons !== undefined
        ? Number(user.buyer_application.monthly_volume_tons)
        : null,
  };
}

async function registerBuyer(id, data) {
  if (!id) {
    throw new ApiError(401, "User not Authenticated");
  }

  const existing = await userRepository.findUserById(id);
  if (existing?.role === "BUYER") {
    throw new ApiError(400, "Tài khoản của bạn đã được xác minh Doanh nghiệp (BUYER)");
  }
  if (existing?.role === "FARMER" || existing?.role === "ADMIN") {
    throw new ApiError(400, "Tài khoản hiện tại không cần nộp đơn nâng cấp Buyer");
  }

  const where = { id: Number(id) };
  const userData = {
    full_name: data.full_name,
    email: data.email,
    phone: data.phone,
    company: data.company,
    country: data.country,
    tax_code: data.tax_code,
    business_license_no: data.business_license_no,
    legal_representative: data.legal_representative,
    headquarters_address: data.headquarters_address,
    bank_name: data.bank_name || null,
    bank_account_no: data.bank_account_no || null,
  };
  const buyerData = {
    user_id: Number(id),
    company_name: data.company,
    tax_code: data.tax_code,
    business_license_no: data.business_license_no,
    legal_representative: data.legal_representative,
    headquarters_address: data.headquarters_address,
    warehouse_address: data.warehouse_address || null,
    monthly_volume_tons: toOptionalDecimal(data.monthly_volume_tons) ?? null,
    bank_name: data.bank_name || null,
    bank_account_no: data.bank_account_no || null,
    phone: data.phone,
    email: data.email,
    status: "PENDING",
  };
  await userRepository.registerBuyer({ where, userData, buyerData });
  const full = await userRepository.findUserById(Number(id));
  return formatProfileResponse(full);
}

async function registerFarmer(id, data) {
  if (!id) {
    throw new ApiError(401, "User not Authenticated");
  }

  const where = { id: Number(id) };
  const userData = {
    full_name: data.full_name,
    email: data.email,
    phone: data.phone,
    company: data.company,
    country: data.country,
    tax_code: data.tax_code || null,
    business_license_no: data.business_license_no || null,
    legal_representative: data.legal_representative || null,
    headquarters_address: data.headquarters_address || null,
    bank_name: data.bank_name || null,
    bank_account_no: data.bank_account_no || null,
  };
  const farmerData = {
    user_id: Number(id),
    email: data.email,
    phone: data.phone,
    farm_name: data.farm_name,
    farm_address: data.farm_address,
    farm_description: data.farm_description,
    tax_code: data.tax_code || null,
    business_license_no: data.business_license_no || null,
    pond_code: data.pond_code || null,
    farming_area_ha: toOptionalDecimal(data.farming_area_ha) ?? null,
    vietgap_cert_no: data.vietgap_cert_no || null,
    annual_capacity_tons: toOptionalDecimal(data.annual_capacity_tons) ?? null,
    status: "PENDING",
  };

  await userRepository.registerFarmer({
    where,
    userData,
    farmerData,
  });

  const full = await userRepository.findUserById(id);
  return formatProfileResponse(full);
}

async function getProfile(userWalletAddress) {
  const user = await userRepository.findUserByWalletAddress(userWalletAddress);
  if (!user) {
    throw new ApiError(404, "User not Found");
  }
  return formatProfileResponse(user);
}

async function updateProfile(userId, data) {
  if (!userId) {
    throw new ApiError(401, "User not Authenticated");
  }

  const userFields = {};
  for (const key of [
    "full_name",
    "email",
    "phone",
    "company",
    "country",
    "tax_code",
    "business_license_no",
    "legal_representative",
    "headquarters_address",
    "bank_name",
    "bank_account_no",
  ]) {
    if (data[key] !== undefined) {
      userFields[key] = data[key] === "" ? null : data[key];
    }
  }

  const farmFields = {};
  for (const key of [
    "farm_name",
    "farm_address",
    "farm_description",
    "tax_code",
    "business_license_no",
    "pond_code",
    "vietgap_cert_no",
  ]) {
    if (data[key] !== undefined) {
      farmFields[key] = data[key] === "" ? null : data[key];
    }
  }
  for (const numKey of ["farming_area_ha", "annual_capacity_tons"]) {
    if (data[numKey] !== undefined) {
      farmFields[numKey] = toOptionalDecimal(data[numKey]);
    }
  }

  const updated = await userRepository.updateProfile(userId, {
    userFields,
    farmFields,
  });
  return formatProfileResponse(updated);
}

export default {
  registerBuyer,
  registerFarmer,
  getProfile,
  updateProfile,
};
