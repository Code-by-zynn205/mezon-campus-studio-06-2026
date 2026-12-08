import "./lib/prisma.js";
import http from "http";
import express from "express";
import cors from "cors";
import swaggerUi from "swagger-ui-express";

import uploadRoutes from "./routes/upload.routes.js";
import aiRoutes from "./routes/ai.routes.js";
import authRoutes from "./routes/auth.routes.js";
import lotRoutes from "./routes/lot.routes.js";
import userRoutes from "./routes/user.routes.js";
import adminRoutes from "./routes/admin.routes.js";
import orderRouter from "./routes/order.routes.js";
import reviewRoutes from "./routes/review.routes.js";
import marketRoutes from "./routes/market.routes.js";
import { startDaily5AmMarketScheduler } from "./services/marketPrice.service.js";
import errorMiddleware from "./middlewares/error.middleware.js";
import {
  aiRateLimiter,
  apiRateLimiter,
  authRateLimiter,
  buildStrictCorsOptions,
  sanitizeInput,
  securityHeaders,
} from "./middlewares/security.middleware.js";
import swaggerSpec from "./doc/swagger.js";
import { jsonReplacer } from "./utils/response.js";
import { attachWebSocketServer } from "./websocket/websocket.server.js";
import blockchainService from "./modules/blockchain/blockchain.service.js";

const app = express();
const PORT = Number(process.env.PORT) || 5000;

app.disable("x-powered-by");
app.set("json replacer", jsonReplacer);

// Security Headers & Strict CORS
app.use(securityHeaders);
app.use(cors(buildStrictCorsOptions()));

// Body Parsers & Input Sanitization
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true, limit: "2mb" }));
app.use(sanitizeInput);

// Health Check
app.get("/health", (req, res) => {
  res.json({
    status: "OK",
    service: "shrimpchain-backend",
    security: "owasp-hardened",
    websocketUrl: `ws://localhost:${PORT}`,
    timestamp: new Date().toISOString(),
  });
});

// Hardened Static Uploads Folder (prevents stored HTML/SVG script execution)
app.use(
  "/uploads",
  express.static("uploads", {
    dotfiles: "deny",
    index: false,
    setHeaders: (res) => {
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Cross-Origin-Resource-Policy", "cross-origin");
      res.setHeader(
        "Content-Security-Policy",
        "default-src 'none'; img-src 'self'; media-src 'self'; style-src 'none'; script-src 'none'; sandbox",
      );
    },
  }),
);

// API Documentation
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get("/api-docs.json", (req, res) => {
  res.json(swaggerSpec);
});

// Multi-tier Rate Limiting + API Routes
app.use("/api", apiRateLimiter);
app.use("/api/auth", authRateLimiter, authRoutes);
app.use("/api/upload", aiRateLimiter, uploadRoutes);
app.use("/api/lots", lotRoutes);
app.use("/api/users", userRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/ai", aiRateLimiter, aiRoutes);
app.use("/api/order", orderRouter);
app.use("/api/reviews", reviewRoutes);
app.use("/api/market-prices", marketRoutes);

// 404
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

// Global Error Middleware
app.use(errorMiddleware);

const server = http.createServer(app);
attachWebSocketServer(server);
blockchainService.startBlockchainEventListener();

process.on("unhandledRejection", (reason) => {
  const msg = reason?.message || String(reason);
  if (/filter not found|eth_getFilterChanges/i.test(msg)) {
    return;
  }
  console.warn("[Process] Unhandled rejection:", msg);
});

process.on("uncaughtException", (err) => {
  const msg = err?.message || String(err);
  if (/filter not found|eth_getFilterChanges/i.test(msg)) {
    return;
  }
  console.error("[Process] Uncaught exception:", err);
});

server.listen(PORT, () => {
  console.log(`🚀 Server & WebSocket running on http://localhost:${PORT}`);
  startDaily5AmMarketScheduler();
});

export { app, server };
