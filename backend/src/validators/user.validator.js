// src/validators/user.validator.js
import Joi from "joi";

const taxCodePattern = /^[0-9]{10}(-[0-9]{3})?$/;

const enterpriseLegalFields = {
  tax_code: Joi.string()
    .trim()
    .allow("", null)
    .max(20)
    .pattern(taxCodePattern)
    .messages({
      "string.pattern.base":
        "Mã số thuế doanh nghiệp phải gồm 10 chữ số (hoặc 10 số - 3 số chi nhánh, VD: 2001284910)",
    })
    .optional(),
  business_license_no: Joi.string().trim().allow("", null).max(60).optional(),
  legal_representative: Joi.string().trim().allow("", null).max(120).optional(),
  headquarters_address: Joi.string().trim().allow("", null).max(300).optional(),
  bank_name: Joi.string().trim().allow("", null).max(120).optional(),
  bank_account_no: Joi.string().trim().allow("", null).max(50).optional(),
};

const registerBuyerSchema = Joi.object({
  full_name: Joi.string().trim().min(2).max(100).required(),
  email: Joi.string().email().required(),
  phone: Joi.string().trim().min(8).max(20).required(),
  company: Joi.string().trim().min(2).max(200).required(),
  country: Joi.string().trim().min(2).max(150).required(),
  tax_code: Joi.string()
    .trim()
    .max(20)
    .pattern(taxCodePattern)
    .required()
    .messages({
      "any.required": "Mã số thuế doanh nghiệp là bắt buộc khi đăng ký Buyer B2B",
      "string.pattern.base":
        "Mã số thuế doanh nghiệp phải gồm 10 chữ số (hoặc 10 số - 3 số chi nhánh, VD: 2001284910)",
    }),
  business_license_no: Joi.string().trim().min(3).max(60).required().messages({
    "any.required": "Số Giấy phép kinh doanh / ĐKKD là bắt buộc",
  }),
  legal_representative: Joi.string().trim().min(2).max(120).required().messages({
    "any.required": "Tên người đại diện pháp luật là bắt buộc",
  }),
  headquarters_address: Joi.string().trim().min(5).max(300).required().messages({
    "any.required": "Địa chỉ trụ sở doanh nghiệp là bắt buộc",
  }),
  warehouse_address: Joi.string().trim().allow("", null).max(300).optional(),
  monthly_volume_tons: Joi.alternatives()
    .try(Joi.number().min(0).max(1000000), Joi.string().valid(""))
    .allow(null)
    .optional(),
  bank_name: Joi.string().trim().allow("", null).max(120).optional(),
  bank_account_no: Joi.string().trim().allow("", null).max(50).optional(),
});

const registerFarmerSchema = Joi.object({
  full_name: Joi.string().trim().min(2).max(100).required(),
  email: Joi.string().email().required(),
  phone: Joi.string().trim().max(20).required(),
  company: Joi.string().trim().max(200).required(),
  country: Joi.string().trim().max(150).required(),
  farm_name: Joi.string().trim().min(2).max(200).required(),
  farm_address: Joi.string().trim().min(3).max(300).required(),
  farm_description: Joi.string().trim().min(5).max(1500).required(),
  ...enterpriseLegalFields,
  pond_code: Joi.string().trim().allow("", null).max(80).optional(),
  farming_area_ha: Joi.alternatives()
    .try(Joi.number().min(0).max(100000), Joi.string().valid(""))
    .allow(null)
    .optional(),
  vietgap_cert_no: Joi.string().trim().allow("", null).max(100).optional(),
  annual_capacity_tons: Joi.alternatives()
    .try(Joi.number().min(0).max(1000000), Joi.string().valid(""))
    .allow(null)
    .optional(),
});

const updateProfileSchema = Joi.object({
  full_name: Joi.string().trim().min(1).max(100).optional(),
  email: Joi.string().email().allow("", null).optional(),
  phone: Joi.string().trim().allow("", null).max(20).optional(),
  company: Joi.string().trim().allow("", null).max(200).optional(),
  country: Joi.string().trim().allow("", null).max(150).optional(),
  farm_name: Joi.string().trim().allow("", null).max(200).optional(),
  farm_address: Joi.string().trim().allow("", null).max(300).optional(),
  farm_description: Joi.string().trim().allow("", null).max(1500).optional(),
  ...enterpriseLegalFields,
  pond_code: Joi.string().trim().allow("", null).max(80).optional(),
  farming_area_ha: Joi.alternatives()
    .try(Joi.number().min(0).max(100000), Joi.string().valid(""))
    .allow(null)
    .optional(),
  vietgap_cert_no: Joi.string().trim().allow("", null).max(100).optional(),
  annual_capacity_tons: Joi.alternatives()
    .try(Joi.number().min(0).max(1000000), Joi.string().valid(""))
    .allow(null)
    .optional(),
}).min(1);

export default {
  registerBuyerSchema,
  registerFarmerSchema,
  updateProfileSchema,
};
