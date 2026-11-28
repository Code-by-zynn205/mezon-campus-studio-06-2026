// src/doc/swagger.js
import swaggerJsdoc from "swagger-jsdoc";

const options = {
  definition: {
    openapi: "3.0.0",
    info: {
      title: "ShrimpChain B2B Marketplace API",
      version: "2.0.0",
      description:
        "REST & WebSocket API for ShrimpChain (Web3 MetaMask Auth, Multi-scale YOLO11s AI Grading for Commercial & Seed Shrimp, Pinata IPFS Proof-of-Origin, Smart Contract Escrow, and Admin Governance).",
    },
    servers: [
      {
        url: "http://localhost:5000",
        description: "Local Development (HTTP + WebSocket ws://localhost:5000)",
      },
    ],
    tags: [
      { name: "Auth", description: "Web3 MetaMask Nonce & Signature Auth" },
      { name: "Users", description: "User & Farmer Profile Management" },
      { name: "Upload", description: "IPFS / Pinata Media & PDF Certificate Upload" },
      { name: "AI", description: "Multi-scale YOLO11s Counting & Size/Uniformity Grading" },
      { name: "Lots", description: "Shrimp Lot Lifecycle, Filtering & Blockchain Proof" },
      { name: "Orders", description: "B2B Orders, Escrow Lock/Release/Refund & Timelock" },
      { name: "Reviews", description: "Verified Post-Completion Buyer Reviews" },
      { name: "Admin", description: "Admin Analytics, User Moderation, Lot Visibility & Escrows" },
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: "http",
          scheme: "bearer",
          bearerFormat: "JWT",
        },
      },
      schemas: {},
    },
  },
  apis: ["./src/doc/*.js", "./src/routes/*.js"],
};

const swaggerSpec = swaggerJsdoc(options);

export default swaggerSpec;
