// src/utils/response.js

export function jsonReplacer(key, value) {
  const raw = this ? this[key] : value;

  if (typeof raw === "bigint") {
    return raw.toString();
  }

  if (typeof value === "bigint") {
    return value.toString();
  }

  // Prisma Decimal instances expose .toNumber()
  if (
    raw &&
    typeof raw === "object" &&
    (raw.constructor?.name === "Decimal" || typeof raw.toNumber === "function")
  ) {
    const num = Number(raw.toString());
    return Number.isFinite(num) ? num : raw.toString();
  }

  return value;
}

export function serializeBigInt(data) {
  if (data === undefined || data === null) {
    return data;
  }
  return JSON.parse(JSON.stringify(data, jsonReplacer));
}

export function success(
  res,
  statusCode = 200,
  data = null,
  message = "Success",
) {
  return res.status(statusCode).json({
    success: true,
    message,
    data: serializeBigInt(data),
  });
}

export function error(res, message = "Error", statusCode = 500) {
  return res.status(statusCode).json({
    success: false,
    message,
  });
}
