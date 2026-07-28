// src/utils/jwt.js
import jwt from "jsonwebtoken";

const JWT_ISSUER = "shrimpchain-enterprise";
const JWT_AUDIENCE = "shrimpchain-b2b-client";

function getJwtSecret() {
  const secret = (process.env.JWT_SECRET || "").trim();
  if (!secret) {
    throw new Error("CRITICAL: JWT_SECRET environment variable is missing");
  }
  if (process.env.NODE_ENV === "production" && secret.length < 32) {
    throw new Error(
      "CRITICAL: JWT_SECRET must be at least 32 characters in production",
    );
  }
  return secret;
}

export function signToken(payload) {
  return jwt.sign(payload, getJwtSecret(), {
    algorithm: "HS256",
    expiresIn: process.env.JWT_EXPIRES_IN || "24h",
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
}

export function verifyToken(token) {
  return jwt.verify(token, getJwtSecret(), {
    algorithms: ["HS256"],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
}
