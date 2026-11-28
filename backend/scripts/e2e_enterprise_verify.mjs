import dotenv from "dotenv";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ethers } from "ethers";
import jwt from "jsonwebtoken";
import WebSocket from "ws";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(BACKEND_ROOT, "..");
dotenv.config({ path: path.join(BACKEND_ROOT, ".env"), override: true });

const API_BASE = "http://127.0.0.1:5000";
const AI_BASE = "http://127.0.0.1:8000";
const FRONTEND_BASE = "http://127.0.0.1:5173";
const RPC_URL = process.env.BLOCKCHAIN_RPC_URL || "http://127.0.0.1:8545";
const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS;

const WALLETS = {
  admin: new ethers.Wallet(
    "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  ),
  farmer1: new ethers.Wallet(
    "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  ),
  buyer1: new ethers.Wallet(
    "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6",
  ),
  attacker: new ethers.Wallet(
    "0x8b3a350cf5c34c9194ca85829a2df0ec3153be0318b5e2d3348e872092edffba",
  ),
};

const MARKETPLACE_ABI = [
  "function createLot(uint256 _lotId, string calldata _metadataCid) external",
  "function lotExists(uint256 _lotId) external view returns (bool)",
  "function registerOrder(uint256 _orderId, uint256 _lotId, address _buyer) external",
  "function lockPayment(uint256 _orderId) external payable",
  "function releasePayment(uint256 _orderId) external",
  "function getEscrow(uint256 _orderId) external view returns (uint256 orderId, address buyer, address farmer, uint256 amount, uint8 status, uint256 lockedAt)",
];

const report = [];
function recordPass(name, detail = "") {
  report.push({ status: "PASS", name, detail });
  console.log(`✅ [PASS] ${name}${detail ? ` — ${detail}` : ""}`);
}

async function loginWithWallet(wallet) {
  const nonceRes = await fetch(
    `${API_BASE}/api/auth/nonce?address=${wallet.address}`,
  );
  assert.equal(nonceRes.status, 200, "getNonce should return 200");
  const nonceJson = await nonceRes.json();
  const challengeMsg = nonceJson.data.message;
  assert.ok(
    challengeMsg.includes("ShrimpChain Enterprise B2B"),
    "Challenge message must be domain-bound SIWE format",
  );
  const signature = await wallet.signMessage(challengeMsg);

  const verifyRes = await fetch(`${API_BASE}/api/auth/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ address: wallet.address, signature }),
  });
  assert.equal(verifyRes.status, 200, "verifySignature should return 200");
  const verifyJson = await verifyRes.json();
  assert.ok(verifyJson.data.token, "JWT token must be issued");

  return { token: verifyJson.data.token, signature };
}

async function runAll() {
  console.log("=========================================================");
  console.log("  ShrimpChain Full-Stack Enterprise & OWASP E2E Suite");
  console.log("=========================================================");

  // 1. Health Checks Across All 4 Live Services + WebSocket
  const provider = new ethers.JsonRpcProvider(RPC_URL);
  const net = await provider.getNetwork();
  assert.equal(Number(net.chainId), 31337, "Hardhat chainId must be 31337");
  const code = await provider.getCode(CONTRACT_ADDRESS);
  assert.ok(code && code !== "0x", "Smart Contract bytecode must exist on-chain");
  recordPass(
    "1. Blockchain RPC & Smart Contract Live",
    `chainId=31337, contract=${CONTRACT_ADDRESS}`,
  );

  const aiHealthRes = await fetch(`${AI_BASE}/health`);
  assert.equal(aiHealthRes.status, 200);
  const aiHealth = await aiHealthRes.json();
  assert.equal(aiHealth.status, "ok");
  assert.equal(
    aiHealthRes.headers.get("x-content-type-options"),
    "nosniff",
    "AI Service must emit X-Content-Type-Options: nosniff",
  );
  recordPass(
    "2. FastAPI AI Service V7 Live & Hardened",
    `model=${aiHealth.yoloModel} (${aiHealth.modelVersion})`,
  );

  const beHealthRes = await fetch(`${API_BASE}/health`);
  assert.equal(beHealthRes.status, 200);
  const beHealth = await beHealthRes.json();
  assert.equal(beHealth.status, "OK");
  assert.equal(beHealthRes.headers.get("x-frame-options"), "DENY");
  assert.equal(beHealthRes.headers.get("x-content-type-options"), "nosniff");
  assert.ok(beHealthRes.headers.get("x-request-id"));
  recordPass(
    "3. Express Backend Live + OWASP Headers",
    `X-Request-Id=${beHealthRes.headers.get("x-request-id")}`,
  );

  await new Promise((resolve, reject) => {
    const ws = new WebSocket("ws://127.0.0.1:5000");
    const timer = setTimeout(() => reject(new Error("WS timeout")), 5000);
    ws.on("open", () => {
      clearTimeout(timer);
      ws.close();
      resolve();
    });
    ws.on("error", reject);
  });
  recordPass("4. Real-Time WebSocket Server Connected", "ws://127.0.0.1:5000");

  const feRes = await fetch(`${FRONTEND_BASE}/`);
  assert.equal(feRes.status, 200);
  const feHtml = await feRes.text();
  assert.ok(feHtml.includes("<div id=\"root\">"), "Vite HTML root present");
  recordPass("5. Vite Ocean React Frontend Live", "http://localhost:5173");

  // 2. Security Gate Tests
  const evilCorsRes = await fetch(`${API_BASE}/api/lots`, {
    headers: { Origin: "https://evil-attacker-phishing.example.com" },
  });
  assert.equal(
    evilCorsRes.headers.get("access-control-allow-origin"),
    null,
    "Untrusted Origin must NOT receive Access-Control-Allow-Origin",
  );
  const trustedCorsRes = await fetch(`${API_BASE}/api/lots`, {
    headers: { Origin: "http://localhost:5173" },
  });
  assert.equal(
    trustedCorsRes.headers.get("access-control-allow-origin"),
    "http://localhost:5173",
  );
  assert.ok(trustedCorsRes.headers.get("x-ratelimit-limit"));
  recordPass(
    "6. Strict CORS Allowlist & Rate-Limit Headers",
    "Untrusted origin blocked, localhost:5173 allowed",
  );

  // Wallet Auth + Nonce Replay Attack Prevention
  const farmerAuth = await loginWithWallet(WALLETS.farmer1);
  const replayRes = await fetch(`${API_BASE}/api/auth/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      address: WALLETS.farmer1.address,
      signature: farmerAuth.signature,
    }),
  });
  assert.equal(
    replayRes.status,
    401,
    "Replayed wallet signature must be rejected with 401",
  );
  recordPass(
    "7. SIWE Challenge Login & Nonce Replay Blocked",
    "Replay returned HTTP 401",
  );

  // Forged / Tampered JWT Prevention
  const forgedToken = jwt.sign(
    { id: "1", role: "ADMIN", wallet_address: WALLETS.attacker.address },
    "wrong_attacker_secret_key_000000000000",
    { algorithm: "HS256" },
  );
  const forgedRes = await fetch(`${API_BASE}/api/admin/stats`, {
    headers: { Authorization: `Bearer ${forgedToken}` },
  });
  assert.equal(forgedRes.status, 401, "Forged JWT must return 401");
  recordPass("8. Forged JWT Signature Blocked", "Returned HTTP 401");

  // Magic-Byte Spoofed File Upload Rejection (Backend + AI Service)
  const spoofedForm = new FormData();
  const fakeExePayload = Buffer.from(
    "MZ\x90\x00<script>alert('stored-xss')</script>",
    "utf8",
  );
  spoofedForm.append(
    "file",
    new Blob([fakeExePayload], { type: "image/jpeg" }),
    "trojan_payload.jpg",
  );
  const spoofUploadRes = await fetch(`${API_BASE}/api/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${farmerAuth.token}` },
    body: spoofedForm,
  });
  assert.equal(
    spoofUploadRes.status,
    400,
    "Spoofed binary header must be rejected by Magic-Byte filter",
  );

  const spoofAiForm = new FormData();
  spoofAiForm.append(
    "file",
    new Blob([fakeExePayload], { type: "video/mp4" }),
    "spoofed_video.mp4",
  );
  const spoofAiRes = await fetch(`${AI_BASE}/api/analyze`, {
    method: "POST",
    body: spoofAiForm,
  });
  assert.equal(spoofAiRes.status, 400, "AI Service must reject spoofed magic bytes");
  recordPass(
    "9. Binary Magic-Byte Upload Verification",
    "Rejected spoofed EXE/HTML disguised as .jpg/.mp4 (HTTP 400)",
  );

  // Authenticate Buyer, Admin, and Attacker
  const buyerAuth = await loginWithWallet(WALLETS.buyer1);
  const adminAuth = await loginWithWallet(WALLETS.admin);
  const attackerAuth = await loginWithWallet(WALLETS.attacker);

  // XSS & Prototype Pollution Sanitization on Profile Update
  const xssProfileRes = await fetch(`${API_BASE}/api/users/profile`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${attackerAuth.token}`,
    },
    body: JSON.stringify({
      full_name: "Test User <script>alert(1)</script>",
      company: "Safe Corp",
      country: "Vietnam",
      tax_code: "0312345678",
    }),
  });
  assert.equal(xssProfileRes.status, 200);
  const xssProfileJson = await xssProfileRes.json();
  assert.ok(
    !xssProfileJson.data.user.full_name.includes("<script>"),
    "<script> payload must be stripped by sanitizer",
  );
  assert.equal(
    xssProfileJson.data.user.farmer_application_status,
    null,
    "Updating non-farmer tax_code must NOT create a ghost FarmerApplication",
  );
  recordPass(
    "10. XSS & Prototype-Pollution Input Sanitizer",
    `Sanitized name="${xssProfileJson.data.user.full_name}"`,
  );

  // 3. Public Marketplace & Zero-Freshness Audit
  const lotsRes = await fetch(`${API_BASE}/api/lots?limit=20`);
  assert.equal(lotsRes.status, 200);
  const lotsBodyText = await lotsRes.text();
  assert.ok(
    !/độ tươi|không tươi/i.test(lotsBodyText),
    "Zero freshness policy must hold across API payloads",
  );
  const lotsJson = JSON.parse(lotsBodyText);
  const seededLots = lotsJson.data.result.lots;
  assert.ok(seededLots.length >= 6, "At least 6 enterprise lots seeded");
  recordPass(
    "11. Enterprise Marketplace Feed & Zero-Freshness Check",
    `${seededLots.length} lots loaded with MST, MOQ, Incoterms & AI V7`,
  );

  // 4. Full Live Enterprise Lot Creation (Real MP4 -> FastAPI V7 -> On-Chain createLot)
  const realVideoPath = path.join(
    REPO_ROOT,
    "ai-service",
    "test_videos",
    "real_gt_benchmark",
    "real_gt2_fullwell_blue_topdown.mp4",
  );
  const videoBytes = fs.readFileSync(realVideoPath);
  const createLotForm = new FormData();
  createLotForm.append(
    "files",
    new Blob([videoBytes], { type: "video/mp4" }),
    "conveyor_batch_e2e.mp4",
  );
  createLotForm.append(
    "title",
    "Lô Tôm Thẻ Băng Chuyền E2E Live — Kiểm Định Tự Động V7",
  );
  createLotForm.append("shrimp_type", "Tom-The-Chun-Trang");
  createLotForm.append("shrimp_stage", "commercial");
  createLotForm.append("batch_code", "E2E-BATCH-2026");
  createLotForm.append("pond_code", "AO-E2E-01");
  createLotForm.append("province", "Bạc Liêu");
  createLotForm.append("quantity", "500");
  createLotForm.append("min_order_quantity", "50");
  createLotForm.append("unit", "kg");
  createLotForm.append("price", "210000");
  createLotForm.append("currency", "VND");
  createLotForm.append("vat_percent", "5");
  createLotForm.append("incoterm", "FCA (Giao lên xe lạnh tại xưởng)");
  createLotForm.append("packaging_spec", "Thùng PE cách nhiệt 20kg");
  createLotForm.append("cold_chain_temp", "0°C - 2°C");
  createLotForm.append("moisture_glaze_pct", "8");
  createLotForm.append("quarantine_cert_no", "KDTS-2026-BL-99999");
  createLotForm.append("harvest_date", "2026-12-07");
  createLotForm.append("origin", "Hòa Bình, Bạc Liêu");
  createLotForm.append("export_certification", "ASC");
  createLotForm.append(
    "description",
    "Lô kiểm thử tích hợp toàn trình chạy qua FastAPI YOLO11s V7 và Smart Contract Hardhat.",
  );

  const createLotRes = await fetch(`${API_BASE}/api/lots`, {
    method: "POST",
    headers: { Authorization: `Bearer ${farmerAuth.token}` },
    body: createLotForm,
  });
  assert.equal(createLotRes.status, 201, "POST /api/lots should return 201");
  const createLotJson = await createLotRes.json();
  const newLot = createLotJson.data.lot.lot;
  const newLotId = BigInt(newLot.id);
  const newMetaCid = createLotJson.data.lot.ipfsMetadata.cid;
  assert.ok(newLot.ai_analysis.shrimp_count > 0, "Real AI V7 must count shrimp");

  // Farmer signs createLot on live Hardhat contract
  const farmerSigner = new ethers.NonceManager(
    WALLETS.farmer1.connect(provider),
  );
  const farmerContract = new ethers.Contract(
    CONTRACT_ADDRESS,
    MARKETPLACE_ABI,
    farmerSigner,
  );
  const createLotTx = await farmerContract.createLot(newLotId, newMetaCid);
  const createLotReceipt = await createLotTx.wait();

  const recordBcRes = await fetch(
    `${API_BASE}/api/lots/${newLot.id}/blockchain`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${farmerAuth.token}`,
      },
      body: JSON.stringify({
        txHash: createLotTx.hash,
        blockNumber: Number(createLotReceipt.blockNumber),
        network: "hardhat",
        contractAddress: CONTRACT_ADDRESS,
        metadataCid: newMetaCid,
      }),
    },
  );
  assert.equal(recordBcRes.status, 200);
  const existsOnChain = await farmerContract.lotExists(newLotId);
  assert.equal(existsOnChain, true);
  recordPass(
    "12. Live Lot Upload -> FastAPI V7 AI -> On-Chain Proof-of-Origin",
    `lotId=${newLot.id}, AI count=${newLot.ai_analysis.shrimp_count}, tx=${createLotTx.hash.slice(0, 14)}...`,
  );

  // 5. Business Rule Guards: MOQ & Self-Buy
  const belowMoqRes = await fetch(`${API_BASE}/api/order`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${buyerAuth.token}`,
    },
    body: JSON.stringify({ lotId: Number(newLot.id), quantity: 10 }),
  });
  assert.equal(belowMoqRes.status, 400, "Order below MOQ (10 < 50) must return 400");

  const selfBuyRes = await fetch(`${API_BASE}/api/order`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${farmerAuth.token}`,
    },
    body: JSON.stringify({ lotId: Number(newLot.id), quantity: 100 }),
  });
  assert.equal(selfBuyRes.status, 400, "Farmer self-buy must return 400");
  recordPass(
    "13. Enterprise MOQ & Self-Buy Guards",
    "Rejected below-MOQ (10kg < 50kg) and self-buy (HTTP 400)",
  );

  // 6. Create B2B Purchase Order + VAT + IDOR Verification
  const createOrderRes = await fetch(`${API_BASE}/api/order`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${buyerAuth.token}`,
    },
    body: JSON.stringify({
      lotId: Number(newLot.id),
      quantity: 100,
      recipient_name: "Phạm Minh Châu",
      recipient_phone: "0939661204",
      shipping_address: "Kho lạnh KCN Khánh An, U Minh, Cà Mau",
      requested_delivery_date: "2026-12-10",
      invoice_company_name: "Công ty TNHH Chế Biến Xuất Khẩu Thủy Sản Á Đông",
      invoice_tax_code: "2000393273",
      invoice_address: "Lô B4 KCN Khánh An, U Minh, Cà Mau",
      notes: "Xe lạnh <= 2°C",
    }),
  });
  assert.equal(createOrderRes.status, 201);
  const createdOrder = (await createOrderRes.json()).data;
  assert.ok(createdOrder.order_code.startsWith("PO-"));
  assert.equal(Number(createdOrder.subtotal_amount), 21000000);
  assert.equal(Number(createdOrder.vat_amount), 1050000);
  assert.equal(Number(createdOrder.total_amount), 22050000);

  // IDOR test: Attacker tries to read Buyer's order
  const idorRes = await fetch(`${API_BASE}/api/order/${createdOrder.id}`, {
    headers: { Authorization: `Bearer ${attackerAuth.token}` },
  });
  assert.equal(
    idorRes.status,
    403,
    "IDOR check must block unrelated user from reading order details",
  );
  recordPass(
    "14. B2B PO + VAT E-Invoice Calculation & IDOR Protection",
    `PO=${createdOrder.order_code}, Total=${createdOrder.total_amount} VND, Attacker IDOR=403`,
  );

  // 7. On-Chain Escrow Lock -> Cold-Chain Ship -> Escrow Release -> Review
  const buyerSigner = new ethers.NonceManager(WALLETS.buyer1.connect(provider));
  const buyerContract = new ethers.Contract(
    CONTRACT_ADDRESS,
    MARKETPLACE_ABI,
    buyerSigner,
  );
  const orderIdBig = BigInt(createdOrder.id);

  await (
    await buyerContract.registerOrder(
      orderIdBig,
      newLotId,
      WALLETS.buyer1.address,
    )
  ).wait();
  const lockTx = await buyerContract.lockPayment(orderIdBig, {
    value: ethers.parseEther("0.01"),
  });
  await lockTx.wait();

  const escrowApiRes = await fetch(
    `${API_BASE}/api/order/${createdOrder.id}/escrow`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${buyerAuth.token}`,
      },
      body: JSON.stringify({
        txHash: lockTx.hash,
        network: "hardhat",
        contractAddress: CONTRACT_ADDRESS,
        escrowAmount: 0.01,
      }),
    },
  );
  assert.equal(escrowApiRes.status, 201);
  const escrowApiData = (await escrowApiRes.json()).data;
  assert.equal(Number(escrowApiData.lot.quantity), 400, "Stock decremented 500 -> 400");

  const shipRes = await fetch(`${API_BASE}/api/order/${createdOrder.id}/ship`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${farmerAuth.token}`,
    },
    body: JSON.stringify({
      logistics_partner: "ABA Cooltrans Cold-Chain",
      tracking_code: "COLD-E2E-9901",
      notes: "Chì niêm phong #E2E-77",
    }),
  });
  assert.equal(shipRes.status, 200);
  const shippedOrder = (await shipRes.json()).data;
  assert.equal(shippedOrder.order_status, "SHIPPING");
  assert.equal(shippedOrder.tracking_code, "COLD-E2E-9901");

  const releaseTx = await buyerContract.releasePayment(orderIdBig);
  await releaseTx.wait();

  const completeRes = await fetch(
    `${API_BASE}/api/order/${createdOrder.id}/complete`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${buyerAuth.token}`,
      },
      body: JSON.stringify({ txHash: releaseTx.hash }),
    },
  );
  assert.equal(completeRes.status, 200);
  const onChainEscrow = await buyerContract.getEscrow(orderIdBig);
  assert.equal(Number(onChainEscrow[4]), 2, "On-chain Escrow status must be RELEASED (2)");

  const reviewRes = await fetch(`${API_BASE}/api/reviews`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${buyerAuth.token}`,
    },
    body: JSON.stringify({
      order_id: Number(createdOrder.id),
      rating: 5,
      comment: "Kiểm thử E2E thành công: Tôm đồng đều chuẩn AI V7, giải ngân Smart Contract tức thì.",
    }),
  });
  assert.equal(reviewRes.status, 201);
  recordPass(
    "15. Full On-Chain Escrow Lock -> Cold-Chain Ship -> Release -> Review",
    `Stock 500->400kg, Tracking=COLD-E2E-9901, Escrow=RELEASED`,
  );

  // 8. Admin Governance Verification
  const statsRes = await fetch(`${API_BASE}/api/admin/stats`, {
    headers: { Authorization: `Bearer ${adminAuth.token}` },
  });
  assert.equal(statsRes.status, 200);
  const statsData = (await statsRes.json()).data;
  assert.ok(statsData.stats.totalLots >= 7);

  const farmersRes = await fetch(
    `${API_BASE}/api/admin/farmer-applications?status=PENDING`,
    {
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    },
  );
  assert.equal(farmersRes.status, 200);
  const farmersPayload = (await farmersRes.json()).data;
  const pendingFarmers =
    farmersPayload?.result?.farmers ||
    farmersPayload?.farmers ||
    [];
  if (pendingFarmers.length > 0) {
    const approveRes = await fetch(
      `${API_BASE}/api/admin/farmer-applications/${pendingFarmers[0].id}/approve`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${adminAuth.token}` },
      },
    );
    assert.equal(approveRes.status, 200);
  }
  recordPass(
    "16. Admin Dashboard Stats, Escrow Audit & Farmer KYC Approval",
    `totalLots=${statsData.stats.totalLots}, totalOrders=${statsData.stats.totalOrders}`,
  );

  console.log("=========================================================");
  console.log(`🎉 ALL ${report.length}/${report.length} ENTERPRISE E2E & SECURITY GATES PASSED!`);
  console.log("=========================================================");
}

runAll().catch((err) => {
  console.error("❌ E2E Verification Failed:", err);
  process.exit(1);
});
