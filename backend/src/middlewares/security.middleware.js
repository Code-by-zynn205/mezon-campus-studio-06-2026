import crypto from "crypto";

const DANGEROUS_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function sanitizeString(val) {
  if (typeof val !== "string") return val;
  return val
    .replace(/\0/g, "")
    .replace(/<\s*script\b[^>]*>([\s\S]*?)<\s*\/\s*script\s*>/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/on(error|load|click|mouseover|focus)\s*=/gi, "");
}

function sanitizeValue(input, depth = 0) {
  if (depth > 8 || input === null || input === undefined) {
    return input;
  }
  if (typeof input === "string") {
    return sanitizeString(input);
  }
  if (Array.isArray(input)) {
    return input.map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof input === "object" && !(input instanceof Date) && !Buffer.isBuffer(input)) {
    const cleaned = {};
    for (const [key, value] of Object.entries(input)) {
      if (DANGEROUS_KEYS.has(key)) {
        continue;
      }
      cleaned[key] = sanitizeValue(value, depth + 1);
    }
    return cleaned;
  }
  return input;
}

export function securityHeaders(req, res, next) {
  const reqId =
    (typeof req.headers["x-request-id"] === "string" &&
      req.headers["x-request-id"].slice(0, 64)) ||
    crypto.randomUUID();

  req.requestId = reqId;
  res.setHeader("X-Request-Id", reqId);
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=(), payment=()",
  );
  res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data: https: http:; media-src 'self' https: http:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
  );
  next();
}

export function sanitizeInput(req, _res, next) {
  if (req.body && typeof req.body === "object") {
    req.body = sanitizeValue(req.body);
  }
  if (req.params && typeof req.params === "object") {
    for (const key of Object.keys(req.params)) {
      if (DANGEROUS_KEYS.has(key)) {
        delete req.params[key];
      } else if (typeof req.params[key] === "string") {
        req.params[key] = sanitizeString(req.params[key]);
      }
    }
  }
  if (req.query && typeof req.query === "object") {
    for (const key of Object.keys(req.query)) {
      if (DANGEROUS_KEYS.has(key)) {
        delete req.query[key];
      } else if (typeof req.query[key] === "string") {
        req.query[key] = sanitizeString(req.query[key]);
      }
    }
  }
  next();
}

export function createRateLimiter({
  windowMs = 60_000,
  maxRequests = 120,
  keyPrefix = "global",
} = {}) {
  const buckets = new Map();

  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [k, entry] of buckets.entries()) {
      if (now >= entry.resetAt) {
        buckets.delete(k);
      }
    }
  }, Math.max(windowMs, 30_000));

  if (typeof cleanupTimer.unref === "function") {
    cleanupTimer.unref();
  }

  return (req, res, next) => {
    const clientIp =
      req.ip || req.socket?.remoteAddress || "127.0.0.1";
    const key = `${keyPrefix}:${clientIp}`;
    const now = Date.now();

    let entry = buckets.get(key);
    if (!entry || now >= entry.resetAt) {
      entry = { count: 0, resetAt: now + windowMs };
      buckets.set(key, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, maxRequests - entry.count);
    const resetSec = Math.ceil((entry.resetAt - now) / 1000);

    res.setHeader("X-RateLimit-Limit", String(maxRequests));
    res.setHeader("X-RateLimit-Remaining", String(remaining));
    res.setHeader("X-RateLimit-Reset", String(Math.ceil(entry.resetAt / 1000)));

    if (entry.count > maxRequests) {
      res.setHeader("Retry-After", String(resetSec));
      return res.status(429).json({
        success: false,
        message: `Quá nhiều yêu cầu từ địa chỉ IP này. Vui lòng thử lại sau ${resetSec} giây.`,
      });
    }

    next();
  };
}

export const apiRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 300,
  keyPrefix: "api",
});

export const authRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 45,
  keyPrefix: "auth",
});

export const aiRateLimiter = createRateLimiter({
  windowMs: 60_000,
  maxRequests: 30,
  keyPrefix: "ai",
});

export function buildStrictCorsOptions() {
  const configuredOrigins = new Set(
    [process.env.CLIENT_URL, ...(process.env.CORS_ALLOWED_ORIGINS || "").split(",")]
      .map((item) => (item || "").trim().replace(/\/$/, ""))
      .filter(Boolean),
  );
  const isProd = process.env.NODE_ENV === "production";

  return {
    origin: (origin, callback) => {
      if (!origin) {
        return callback(null, true);
      }
      const normalized = origin.trim().replace(/\/$/, "");
      if (configuredOrigins.has(normalized)) {
        return callback(null, true);
      }
      if (
        !isProd &&
        /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(normalized)
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Request-Id",
      "Accept",
    ],
    exposedHeaders: [
      "X-Request-Id",
      "X-RateLimit-Limit",
      "X-RateLimit-Remaining",
      "X-RateLimit-Reset",
    ],
  };
}

