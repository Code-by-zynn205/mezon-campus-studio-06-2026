// src/validators/auth.validator.js
// TODO: Joi schema để validate input:
// verifySchema: { address: Joi.string().required(), signature: Joi.string().required() }
// nonceSchema:  { address: Joi.string().required() }
// Gợi ý: tạo middleware wrapper: validate(schema) → (req, res, next)

import Joi from "joi";
const nonceSchema = Joi.object({
  address: Joi.string().required(),
});

const verifySchema = Joi.object({
  address: Joi.string().required(),
  signature: Joi.string().required(),
});

export { nonceSchema, verifySchema };
