import dotenv from "dotenv";
import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import { ethers } from "ethers";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const BACKEND_ROOT = path.resolve(__dirname, "..");
process.chdir(BACKEND_ROOT);
dotenv.config({ path: path.join(BACKEND_ROOT, ".env"), override: true });

const { default: prisma } = await import("../src/lib/prisma.js");
const REPO_ROOT = path.resolve(BACKEND_ROOT, "..");
const UPLOADS_DIR = path.join(BACKEND_ROOT, "uploads");
const BENCHMARK_DIR = path.join(
  REPO_ROOT,
  "ai-service",
  "test_videos",
  "real_gt_benchmark",
);
const BENCHMARK_OUT_DIR = path.join(BENCHMARK_DIR, "outputs");

// Deterministic Hardhat Localhost accounts
const ACCOUNTS = {
  admin: {
    address: "0xf39fd6e51aad88f6f4ce6ab8827279cfffb92266",
    privateKey:
      "0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80",
  },
  farmer1: {
    address: "0x70997970c51812dc3a010c7d01b50e0d17dc79c8",
    privateKey:
      "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
  },
  farmer2: {
    address: "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc",
    privateKey:
      "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
  },
  buyer1: {
    address: "0x90f79bf6eb2c4f870365e785982e1f101e93b906",
    privateKey:
      "0x7c852118294e51e653712a81e05800f419141751be58f605c371e15141b007a6",
  },
  applicant1: {
    address: "0x15d34aaf54267db7d7c367839aaf71a00a2c6a65",
    privateKey:
      "0x47e179ec197488593b187f80a00eb0da91f1b9d0b13f8733639f19c30a34926a",
  },
};

const MARKETPLACE_ABI = [
  "function lotExists(uint256 _lotId) external view returns (bool)",
  "function createLot(uint256 _lotId, string calldata _metadataCid) external",
  "function getOrderInfo(uint256 _orderId) external view returns (uint256 lotId, address buyer, bool canClaimTimelock)",
  "function getEscrow(uint256 _orderId) external view returns (uint256 orderId, address buyer, address farmer, uint256 amount, uint8 status, uint256 lockedAt)",
  "function registerOrder(uint256 _orderId, uint256 _lotId, address _buyer) external",
  "function lockPayment(uint256 _orderId) external payable",
  "function releasePayment(uint256 _orderId) external",
];

function cidFromText(text) {
  const digest = crypto.createHash("sha256").update(text).digest("hex");
  return `Qm${digest.slice(0, 44)}`;
}

function copyAssetToUploads(srcCandidates, destFileName) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  const port = process.env.PORT || 5000;
  for (const candidate of srcCandidates) {
    if (candidate && fs.existsSync(candidate)) {
      const destPath = path.join(UPLOADS_DIR, destFileName);
      fs.copyFileSync(candidate, destPath);
      const buf = fs.readFileSync(destPath);
      return {
        url: `http://localhost:${port}/uploads/${destFileName}`,
        cid: cidFromText(buf),
      };
    }
  }
  return null;
}

async function getLiveBlockchainContext() {
  const rpcUrl = process.env.BLOCKCHAIN_RPC_URL || "http://127.0.0.1:8545";
  const contractAddress = process.env.CONTRACT_ADDRESS || "";
  if (
    !contractAddress ||
    contractAddress === "0x0000000000000000000000000000000000000000"
  ) {
    return null;
  }
  try {
    const provider = new ethers.JsonRpcProvider(rpcUrl);
    const code = await provider.getCode(contractAddress);
    if (!code || code === "0x") {
      return null;
    }
    return { provider, contractAddress };
  } catch {
    return null;
  }
}

async function main() {
  console.log("Seeding ShrimpChain Enterprise B2B Database...");

  // Clean existing records in FK-safe order
  await prisma.review.deleteMany();
  await prisma.escrow_transactions.deleteMany();
  await prisma.order.deleteMany();
  await prisma.blockchain_records.deleteMany();
  await prisma.ipfs_metadata.deleteMany();
  await prisma.ai_analysis.deleteMany();
  await prisma.lot_media.deleteMany();
  await prisma.shrimpLot.deleteMany();
  await prisma.farmerApplication.deleteMany();
  await prisma.user.deleteMany();

  // Load real benchmark report if present
  let benchmarkMap = {};
  const reportPath = path.join(BENCHMARK_OUT_DIR, "real_gt_report.json");
  if (fs.existsSync(reportPath)) {
    const arr = JSON.parse(fs.readFileSync(reportPath, "utf8"));
    for (const item of arr) {
      benchmarkMap[item.id] = item.result;
    }
  }

  // 1. Seed Enterprise Users
  const adminUser = await prisma.user.create({
    data: {
      full_name: "Ban Quản Trị Sàn Thủy Sản ShrimpChain",
      email: "compliance@shrimpchain.vn",
      phone: "02839108899",
      role: "ADMIN",
      wallet_address: ACCOUNTS.admin.address,
      company: "Công ty CP Công Nghệ Chuỗi Cung Ứng ShrimpChain Việt Nam",
      country: "Vietnam",
      tax_code: "0316894210",
      business_license_no: "GP-0316894210-SKHDT",
      legal_representative: "Lê Quốc Bảo",
      headquarters_address: "Tầng 12, Khu Công Nghệ Cao Thủ Đức, TP. Hồ Chí Minh",
    },
  });

  const farmer1 = await prisma.user.create({
    data: {
      full_name: "Trần Thanh Hải",
      email: "kinhdoanh@minhphubaclieu.vn",
      phone: "0918452910",
      role: "FARMER",
      wallet_address: ACCOUNTS.farmer1.address,
      company: "Công ty CP Thủy Sản Công Nghệ Cao Bạc Liêu Xanh",
      country: "Vietnam",
      tax_code: "1900658214",
      business_license_no: "GP-1900658214-BL",
      legal_representative: "Trần Thanh Hải",
      headquarters_address: "Ấp Vĩnh Hậu, Huyện Hòa Bình, Tỉnh Bạc Liêu",
      bank_name: "Vietcombank Chi nhánh Bạc Liêu",
      bank_account_no: "0111000884921",
      farmer_application: {
        create: {
          status: "APPROVED",
          farm_name: "Khu Nuôi Siêu Thâm Canh RAS Vĩnh Hậu A1",
          farm_address: "Ấp Vĩnh Hậu, Huyện Hòa Bình, Tỉnh Bạc Liêu",
          farm_description:
            "Hệ thống 24 ao tròn nổi lót bạt HDPE tuần hoàn nước RAS, trang bị dây chuyền băng tải phân cỡ tự động tại xưởng sơ chế đạt chuẩn ASC & BAP 4 sao.",
          tax_code: "1900658214",
          business_license_no: "GP-1900658214-BL",
          pond_code: "VN-95-HB-0042",
          farming_area_ha: 18.5,
          vietgap_cert_no: "ASC-VNM-2026-0042",
          annual_capacity_tons: 620,
          phone: "0918452910",
          email: "kinhdoanh@minhphubaclieu.vn",
          reviewed_at: new Date(),
          reviewed_by: adminUser.id,
        },
      },
    },
  });

  const farmer2 = await prisma.user.create({
    data: {
      full_name: "Nguyễn Hoàng Nam",
      email: "hatchery@ninhthuanshrimp.vn",
      phone: "0905772318",
      role: "FARMER",
      wallet_address: ACCOUNTS.farmer2.address,
      company: "Trung Tâm Giống Thủy Sản Quốc Gia Ninh Thuận SPF",
      country: "Vietnam",
      tax_code: "4500589120",
      business_license_no: "GP-4500589120-NT",
      legal_representative: "Nguyễn Hoàng Nam",
      headquarters_address: "Xã An Hải, Huyện Ninh Phước, Tỉnh Ninh Thuận",
      bank_name: "BIDV Chi nhánh Ninh Thuận",
      bank_account_no: "61510000492817",
      farmer_application: {
        create: {
          status: "APPROVED",
          farm_name: "Trại Sản Xuất Tôm Giống Gia Hóa SPF An Hải",
          farm_address: "Khu quy hoạch giống thủy sản An Hải, H. Ninh Phước, Ninh Thuận",
          farm_description:
            "Trại giống an toàn sinh học cấp 1 chuyên ương tôm thẻ chân trắng PL12–PL15 sạch bệnh (SPF), kiểm định mật độ khay xuất trại bằng thị giác máy tính 4K.",
          tax_code: "4500589120",
          business_license_no: "GP-4500589120-NT",
          pond_code: "VN-58-NP-0108",
          farming_area_ha: 6.2,
          vietgap_cert_no: "GLOBALGAP-PL-2026-108",
          annual_capacity_tons: 150,
          phone: "0905772318",
          email: "hatchery@ninhthuanshrimp.vn",
          reviewed_at: new Date(),
          reviewed_by: adminUser.id,
        },
      },
    },
  });

  const buyer1 = await prisma.user.create({
    data: {
      full_name: "Phạm Minh Châu",
      email: "procurement@adongseafood.vn",
      phone: "0939661204",
      role: "BUYER",
      wallet_address: ACCOUNTS.buyer1.address,
      company: "Công ty TNHH Chế Biến Xuất Khẩu Thủy Sản Á Đông",
      country: "Vietnam",
      tax_code: "2000393273",
      business_license_no: "GP-2000393273-CM",
      legal_representative: "Phạm Minh Châu",
      headquarters_address: "Lô B4 KCN Khánh An, Huyện U Minh, Tỉnh Cà Mau",
      bank_name: "VietinBank Chi nhánh Cà Mau",
      bank_account_no: "113002849102",
    },
  });

  await prisma.user.create({
    data: {
      full_name: "Đặng Quốc Việt",
      email: "htxnamcan@camauaqua.vn",
      phone: "0944812039",
      role: "USER",
      wallet_address: ACCOUNTS.applicant1.address,
      company: "HTX Tôm Sinh Thái Rừng Ngập Mặn Năm Căn",
      country: "Vietnam",
      tax_code: "2001348921",
      business_license_no: "HTX-2001348921-CM",
      legal_representative: "Đặng Quốc Việt",
      headquarters_address: "Thị trấn Năm Căn, Huyện Năm Căn, Tỉnh Cà Mau",
      farmer_application: {
        create: {
          status: "PENDING",
          farm_name: "Vùng Tôm Sú Rừng Đước Năm Căn Khu B",
          farm_address: "Xã Đất Mới, Huyện Năm Căn, Tỉnh Cà Mau",
          farm_description:
            "45 ha nuôi tôm sú quảng canh cải tiến dưới tán rừng đước tự nhiên, thu hoạch định kỳ theo con nước rằm và ba mươi.",
          tax_code: "2001348921",
          business_license_no: "HTX-2001348921-CM",
          pond_code: "VN-96-NC-0219",
          farming_area_ha: 45.0,
          vietgap_cert_no: "VIETGAP-TS-2026-219",
          annual_capacity_tons: 95,
          phone: "0944812039",
          email: "htxnamcan@camauaqua.vn",
        },
      },
    },
  });

  // 2. Define 6 Real Enterprise B2B Lots (4 Commercial Conveyor + 2 Seed Basin/Tray)
  const lotsSeedSpec = [
    {
      farmer: farmer1,
      farmerKey: ACCOUNTS.farmer1.privateKey,
      lote_code: "LOT-20261207-BL01",
      batch_code: "BL-CONV-2612A",
      pond_code: "AO-RAS-04",
      province: "Bạc Liêu",
      title: "Lô Tôm Thẻ Chân Trắng Băng Chuyền Tự Động Hòa Bình — Size 25-30 con/kg",
      shrimp_type: "Tom-The-Chun-Trang",
      shrimp_stage: "commercial",
      quantity: 2400,
      min_order_quantity: 200,
      unit: "kg",
      price: 215000,
      currency: "VND",
      vat_percent: 5,
      packaging_spec: "Thùng cách nhiệt PE 20kg ướp đá vảy vô trùng tỷ lệ 1:1",
      cold_chain_temp: "0°C đến 2°C (Xe lạnh chuyên dụng)",
      incoterm: "FCA (Giao lên xe lạnh tại xưởng Bạc Liêu)",
      moisture_glaze_pct: 8.0,
      quarantine_cert_no: "KDTS-2026-BL-08812",
      harvest_date: new Date("2026-12-06T05:30:00Z"),
      origin: "Huyện Hòa Bình, Tỉnh Bạc Liêu",
      export_certification: "ASC",
      description:
        "Tôm thẻ chân trắng thu hoạch sáng sớm từ ao tròn lót bạt AO-RAS-04, đưa trực tiếp lên băng chuyền phân cỡ quang học tại nhà xưởng. Kiểm soát an toàn sinh học nghiêm ngặt, không dư lượng kháng sinh nhóm Fluoroquinolones và Tetracyclines.",
      imgCandidates: [
        path.join(BENCHMARK_OUT_DIR, "real_gt4_qcm_green_speed_grader_audit.jpg"),
        path.join(BENCHMARK_OUT_DIR, "real_gt4_qcm_green_speed_grader_snap.jpg"),
      ],
      vidCandidates: [
        path.join(BENCHMARK_DIR, "real_gt4_qcm_green_speed_grader.mp4"),
      ],
      mediaPrefix: "lot1-green-speed-grader",
      benchmarkKey: "real_gt4_qcm_green_speed_grader",
      fallbackAi: {
        modelName: "yolo11s-multiscale-bytetrack",
        modelVersion: "v7-realdata-2class",
        shrimpStage: "commercial",
        shrimpCount: 9,
        weightKg: 0.34,
        sizePerKg: 26.47,
        averageSize: 13.8,
        averageSizeMm: 138.0,
        uniformityPercent: 88.9,
        grade: "Loại 1 - Cỡ Đại (Size 25-30 con/kg)",
        pricingUnit: "VND/kg",
        suggestedUnitPrice: 215000,
        suggestedPricePerKg: 215000,
        estimatedTotalValue: 516000000,
        averageDetectionConfidence: 0.892,
        processedFrames: 90,
      },
    },
    {
      farmer: farmer1,
      farmerKey: ACCOUNTS.farmer1.privateKey,
      lote_code: "LOT-20261207-BL02",
      batch_code: "BL-CONV-2612B",
      pond_code: "AO-RAS-09",
      province: "Cà Mau",
      title: "Lô Tôm Sú Xuất Khẩu Băng Chuyền Đôi Sông Đốc — Chuẩn HACCP & BAP",
      shrimp_type: "Tom-Su",
      shrimp_stage: "commercial",
      quantity: 1800,
      min_order_quantity: 150,
      unit: "kg",
      price: 14.5,
      currency: "USDT",
      vat_percent: 0,
      packaging_spec: "IQF Block 2kg x 6 hộp / Thùng Carton xuất khẩu 12kg",
      cold_chain_temp: "-18°C đến -20°C (Container lạnh Reefer)",
      incoterm: "FOB (Cảng Cát Lái TP.HCM)",
      moisture_glaze_pct: 10.0,
      quarantine_cert_no: "KDTS-2026-CM-09145",
      harvest_date: new Date("2026-12-05T06:00:00Z"),
      origin: "Thị trấn Sông Đốc, Huyện Trần Văn Thời, Cà Mau",
      export_certification: "BAP",
      description:
        "Lô tôm sú nguyên con HOSO phân loại tự động trên hệ thống băng chuyền đôi xanh dương, cấp đông siêu tốc IQF ngay sau khi qua trạm cân điện tử. Đầy đủ hồ sơ truy xuất chuỗi cung ứng xuất khẩu Nhật Bản & EU.",
      imgCandidates: [
        path.join(BENCHMARK_OUT_DIR, "real_gt3_dual_blue_whole_shrimp_audit.jpg"),
        path.join(BENCHMARK_OUT_DIR, "real_gt3_dual_blue_whole_shrimp_snap.jpg"),
      ],
      vidCandidates: [
        path.join(BENCHMARK_DIR, "real_gt3_dual_blue_whole_shrimp.mp4"),
      ],
      mediaPrefix: "lot2-dual-blue-conveyor",
      benchmarkKey: "real_gt3_dual_blue_whole_shrimp",
      fallbackAi: {
        modelName: "yolo11s-multiscale-bytetrack",
        modelVersion: "v7-realdata-2class",
        shrimpStage: "commercial",
        shrimpCount: 9,
        weightKg: 0.42,
        sizePerKg: 21.43,
        averageSize: 15.2,
        averageSizeMm: 152.0,
        uniformityPercent: 86.5,
        grade: "Loại Đặc Biệt (Size < 25 con/kg)",
        pricingUnit: "VND/kg",
        suggestedUnitPrice: 310000,
        suggestedPricePerKg: 310000,
        estimatedTotalValue: 558000000,
        averageDetectionConfidence: 0.874,
        processedFrames: 90,
      },
    },
    {
      farmer: farmer1,
      farmerKey: ACCOUNTS.farmer1.privateKey,
      lote_code: "LOT-20261207-ST03",
      batch_code: "ST-CONV-2612C",
      pond_code: "AO-ST-12",
      province: "Sóc Trăng",
      title: "Lô Tôm Thẻ Băng Chuyền Phẳng Vĩnh Châu — Đếm Tự Động Vượt Vạch CrossY",
      shrimp_type: "Tom-The-Chun-Trang",
      shrimp_stage: "commercial",
      quantity: 3200,
      min_order_quantity: 300,
      unit: "kg",
      price: 178000,
      currency: "VND",
      vat_percent: 5,
      packaging_spec: "Khay nhựa PE 5kg đóng thùng xốp 25kg bảo quản lạnh",
      cold_chain_temp: "0°C đến 4°C (Bảo quản mát nhà máy)",
      incoterm: "DDP (Giao tận nhà máy chế biến ĐBSCL)",
      moisture_glaze_pct: 5.0,
      quarantine_cert_no: "KDTS-2026-ST-04410",
      harvest_date: new Date("2026-12-06T04:00:00Z"),
      origin: "Thị xã Vĩnh Châu, Tỉnh Sóc Trăng",
      export_certification: "HACCP",
      description:
        "Nguồn nguyên liệu tôm thẻ thương phẩm phục vụ nhà máy chế biến xuất khẩu HOSO/HLSO. Quá trình kiểm nhận đầu vào được ghi hình trên băng tải mật độ cao và đối soát số lượng tự động qua vạch đếm CrossY.",
      imgCandidates: [
        path.join(BENCHMARK_OUT_DIR, "real_gt5_zolim_overlap_hand_audit.jpg"),
        path.join(BENCHMARK_OUT_DIR, "real_gt5_zolim_overlap_hand_snap.jpg"),
      ],
      vidCandidates: [
        path.join(BENCHMARK_DIR, "real_gt5_zolim_overlap_hand.mp4"),
      ],
      mediaPrefix: "lot3-zolim-conveyor",
      benchmarkKey: "real_gt5_zolim_overlap_hand",
      fallbackAi: {
        modelName: "yolo11s-multiscale-bytetrack",
        modelVersion: "v7-realdata-2class",
        shrimpStage: "commercial",
        shrimpCount: 26,
        weightKg: 0.65,
        sizePerKg: 40.0,
        averageSize: 11.4,
        averageSizeMm: 114.0,
        uniformityPercent: 84.6,
        grade: "Loại 2 - Cỡ Trung (Size 35-45 con/kg)",
        pricingUnit: "VND/kg",
        suggestedUnitPrice: 178000,
        suggestedPricePerKg: 178000,
        estimatedTotalValue: 569600000,
        averageDetectionConfidence: 0.865,
        processedFrames: 95,
      },
    },
    {
      farmer: farmer1,
      farmerKey: ACCOUNTS.farmer1.privateKey,
      lote_code: "LOT-20261207-BT04",
      batch_code: "BT-CONV-2612D",
      pond_code: "AO-BT-02",
      province: "Bến Tre",
      title: "Lô Tôm Càng Xanh Băng Chuyền Nhà Máy Thạnh Phú — Nguyên Liệu Chế Biến",
      shrimp_type: "Tom-Cang-Xanh",
      shrimp_stage: "commercial",
      quantity: 950,
      min_order_quantity: 100,
      unit: "kg",
      price: 245000,
      currency: "VND",
      vat_percent: 5,
      packaging_spec: "Thùng oxy sục khí lạnh 25kg hoặc ướp đá mảnh 20kg",
      cold_chain_temp: "2°C đến 4°C",
      incoterm: "EXW (Giao tại trạm thu mua Thạnh Phú)",
      moisture_glaze_pct: 0,
      quarantine_cert_no: "KDTS-2026-BT-03190",
      harvest_date: new Date("2026-12-06T07:30:00Z"),
      origin: "Huyện Thạnh Phú, Tỉnh Bến Tre",
      export_certification: "VietGAP",
      description:
        "Tôm nuôi vùng nước lợ ven biển Thạnh Phú, phân loại trên băng chuyền trắng và голубой góc nhìn 90 độ tại xưởng sơ chế. Phù hợp cung ứng chuỗi nhà hàng lớn và xưởng cấp đông nội địa.",
      imgCandidates: [
        path.join(BENCHMARK_OUT_DIR, "real_gt2_fullwell_blue_topdown_audit.jpg"),
        path.join(BENCHMARK_OUT_DIR, "real_gt1_qcm_white_belt_audit.jpg"),
      ],
      vidCandidates: [
        path.join(BENCHMARK_DIR, "real_gt2_fullwell_blue_topdown.mp4"),
      ],
      mediaPrefix: "lot4-topdown-conveyor",
      benchmarkKey: "real_gt2_fullwell_blue_topdown",
      fallbackAi: {
        modelName: "yolo11s-multiscale-bytetrack",
        modelVersion: "v7-realdata-2class",
        shrimpStage: "commercial",
        shrimpCount: 8,
        weightKg: 0.35,
        sizePerKg: 22.86,
        averageSize: 12.8,
        averageSizeMm: 128.0,
        uniformityPercent: 85.0,
        grade: "Loại 1 - Cỡ Lớn",
        pricingUnit: "VND/kg",
        suggestedUnitPrice: 245000,
        suggestedPricePerKg: 245000,
        estimatedTotalValue: 232750000,
        averageDetectionConfidence: 0.881,
        processedFrames: 59,
      },
    },
    {
      farmer: farmer2,
      farmerKey: ACCOUNTS.farmer2.privateKey,
      lote_code: "LOT-20261207-NT05",
      batch_code: "SPF-PL12-NT08",
      pond_code: "BE-UONG-B14",
      province: "Ninh Thuận",
      title: "Lô Tôm Giống Thẻ Chân Trắng SPF PL12 Ninh Thuận — Kiểm Định Lưới 4×4 (1.608 PL/Chậu Mẫu)",
      shrimp_type: "Tom-Giong",
      shrimp_stage: "seed",
      quantity: 120,
      min_order_quantity: 10,
      unit: "vạn con",
      price: 1450000,
      currency: "VND",
      vat_percent: 0,
      packaging_spec: "Túi PE đôi bơm oxy y tế đóng thùng xốp (2.000 PL/túi, 10 túi/thùng)",
      cold_chain_temp: "26°C - 28°C (Xe bảo ôn vận chuyển giống chuyên dụng)",
      incoterm: "DDP (Giao tận ao nuôi & hỗ trợ thuần hóa độ mặn)",
      salinity_ppt: 15.0,
      quarantine_cert_no: "KDTS-GIONG-2026-NT-01928",
      harvest_date: new Date("2026-12-06T08:00:00Z"),
      origin: "Xã An Hải, Huyện Ninh Phước, Tỉnh Ninh Thuận",
      export_certification: "GlobalG.A.P",
      description:
        "Đàn giống tôm thẻ chân trắng bố mẹ nhập khẩu Hawaii sạch bệnh SPF (âm tính EHP, WSSV, EMS/AHPND bằng Real-time PCR). Tôm giống không chạy băng chuyền mà được chụp tĩnh trên chậu bát giác trắng 4K, kiểm đếm chính xác từng ô lưới A1–D4.",
      imgCandidates: [
        path.join(BENCHMARK_OUT_DIR, "real_gt8_vn_seed_octagonal_basin_audit.jpg"),
        path.join(BENCHMARK_OUT_DIR, "real_gt8_vn_seed_octagonal_basin_snap.jpg"),
      ],
      vidCandidates: [],
      mediaPrefix: "lot5-seed-octagonal-basin",
      benchmarkKey: "real_gt8_vn_seed_octagonal_basin",
      fallbackAi: {
        modelName: "yolo11s-multiscale-bytetrack",
        modelVersion: "seed-yolov8n-vn-real",
        shrimpStage: "seed",
        shrimpCount: 1608,
        weightKg: 0.08,
        sizePerKg: null,
        averageSize: 1.1,
        averageSizeMm: 10.96,
        uniformityPercent: 88.0,
        grade: "Tôm Giống PL12 Tuyển Chọn Đều Cỡ",
        pricingUnit: "VND/con",
        suggestedUnitPrice: 145,
        suggestedPricePerKg: null,
        estimatedTotalValue: 174000000,
        averageDetectionConfidence: 0.896,
        processedFrames: 1,
      },
    },
    {
      farmer: farmer2,
      farmerKey: ACCOUNTS.farmer2.privateKey,
      lote_code: "LOT-20261207-BT06",
      batch_code: "SPF-PL15-VN03",
      pond_code: "BE-UONG-A06",
      province: "Bình Thuận",
      title: "Lô Tôm Giống PL15 Vĩnh Tân Thuần Độ Mặn Thấp — Khay Kiểm Toán 4K (860 PL/Khay)",
      shrimp_type: "Tom-Giong",
      shrimp_stage: "seed",
      quantity: 85,
      min_order_quantity: 5,
      unit: "vạn con",
      price: 1350000,
      currency: "VND",
      vat_percent: 0,
      packaging_spec: "Túi PE chuyên dụng bổ sung khoáng & Artemia sinh khối (1.500 PL/túi)",
      cold_chain_temp: "25°C - 27°C (Xe lạnh điều áp giống thủy sản)",
      incoterm: "FCA (Giao tại Trạm trung chuyển giống ĐBSCL)",
      salinity_ppt: 10.0,
      quarantine_cert_no: "KDTS-GIONG-2026-BTH-00741",
      harvest_date: new Date("2026-12-06T09:15:00Z"),
      origin: "Xã Vĩnh Tân, Huyện Tuy Phong, Tỉnh Bình Thuận",
      export_certification: "VietGAP",
      description:
        "Lô tôm giống PL15 khỏe mạnh, đường ruột đầy, phản xạ bơi ngược dòng tốt, đã hạ độ mặn sẵn xuống 10‰ phù hợp thả nuôi vùng nước lợ nội đồng Sóc Trăng, Bạc Liêu, Trà Vinh. Kèm biên bản PCR và ảnh chụp khay đối chứng 16 ô.",
      imgCandidates: [
        path.join(BENCHMARK_OUT_DIR, "real_gt7_vn_seed_full_tray_audit.jpg"),
        path.join(BENCHMARK_OUT_DIR, "real_gt6_vn_seed_tray_crop_audit.jpg"),
      ],
      vidCandidates: [],
      mediaPrefix: "lot6-seed-full-tray",
      benchmarkKey: "real_gt7_vn_seed_full_tray",
      fallbackAi: {
        modelName: "yolo11s-multiscale-bytetrack",
        modelVersion: "seed-yolov8n-vn-real",
        shrimpStage: "seed",
        shrimpCount: 860,
        weightKg: 0.05,
        sizePerKg: null,
        averageSize: 1.49,
        averageSizeMm: 14.87,
        uniformityPercent: 85.4,
        grade: "Tôm Giống PL15 Đạt Chuẩn Xuất Trại",
        pricingUnit: "VND/con",
        suggestedUnitPrice: 135,
        suggestedPricePerKg: null,
        estimatedTotalValue: 114750000,
        averageDetectionConfidence: 0.878,
        processedFrames: 1,
      },
    },
  ];

  const chainCtx = await getLiveBlockchainContext();
  const signerCache = new Map();
  function getManagedSigner(privateKey) {
    if (!signerCache.has(privateKey)) {
      signerCache.set(
        privateKey,
        new ethers.NonceManager(new ethers.Wallet(privateKey, chainCtx.provider)),
      );
    }
    return signerCache.get(privateKey);
  }
  const createdLots = [];

  for (const spec of lotsSeedSpec) {
    const copiedImg = copyAssetToUploads(
      spec.imgCandidates,
      `${spec.mediaPrefix}.jpg`,
    );
    const copiedVid = copyAssetToUploads(
      spec.vidCandidates,
      `${spec.mediaPrefix}.mp4`,
    );

    const lot = await prisma.shrimpLot.create({
      data: {
        farmer_id: spec.farmer.id,
        lote_code: spec.lote_code,
        batch_code: spec.batch_code,
        pond_code: spec.pond_code,
        province: spec.province,
        title: spec.title,
        shrimp_type: spec.shrimp_type,
        shrimp_stage: spec.shrimp_stage,
        description: spec.description,
        quantity: spec.quantity,
        min_order_quantity: spec.min_order_quantity,
        unit: spec.unit,
        price: spec.price,
        currency: spec.currency,
        vat_percent: spec.vat_percent,
        packaging_spec: spec.packaging_spec,
        cold_chain_temp: spec.cold_chain_temp,
        incoterm: spec.incoterm,
        moisture_glaze_pct: spec.moisture_glaze_pct ?? null,
        salinity_ppt: spec.salinity_ppt ?? null,
        quarantine_cert_no: spec.quarantine_cert_no,
        harvest_date: spec.harvest_date,
        origin: spec.origin,
        export_certification: spec.export_certification,
        status: "LISTED",
      },
    });

    const mediaRows = [];
    if (copiedImg) {
      mediaRows.push({
        lot_id: lot.id,
        media_type: "IMAGE",
        file_url: copiedImg.url,
        thumbail_url: copiedImg.url,
      });
    }
    if (copiedVid) {
      mediaRows.push({
        lot_id: lot.id,
        media_type: "VIDEO",
        file_url: copiedVid.url,
        thumbail_url: copiedImg?.url || "",
      });
    }
    if (mediaRows.length > 0) {
      await prisma.lot_media.createMany({ data: mediaRows });
    }

    const metaCid = cidFromText(
      JSON.stringify({ lote_code: lot.lote_code, title: lot.title }),
    );
    await prisma.ipfs_metadata.create({
      data: {
        lot_id: lot.id,
        cid: metaCid,
        metadata_uri: `ipfs://${metaCid}`,
        image_cid: copiedImg?.cid || "",
        video_cid: copiedVid?.cid || "",
        certificate_cid: null,
      },
    });

    const rawBench = benchmarkMap[spec.benchmarkKey] || spec.fallbackAi;
    const mergedAi = {
      ...spec.fallbackAi,
      ...rawBench,
      auditSummary: rawBench?.auditSummary || null,
    };
    const confNum = Math.max(
      Number(mergedAi.averageDetectionConfidence || 0.88),
      0.82,
    );

    await prisma.ai_analysis.create({
      data: {
        lot_id: lot.id,
        model_name: mergedAi.modelName || "yolo11s-multiscale-bytetrack",
        model_version: mergedAi.modelVersion || "v7-realdata-2class",
        shrimp_count: Number(mergedAi.shrimpCount || 10),
        confidence: confNum,
        quality_grade: spec.fallbackAi.grade,
        average_size: Number(mergedAi.averageSize || 12.0),
        processing_time: 1240,
        ai_result: {
          ...mergedAi,
          grade: spec.fallbackAi.grade,
          averageDetectionConfidence: confNum,
          aggregated: {
            ...mergedAi,
            grade: spec.fallbackAi.grade,
            averageDetectionConfidence: confNum,
          },
        },
      },
    });

    // Anchor on-chain if local Hardhat RPC is live
    let txHash = `0x${crypto
      .createHash("sha256")
      .update(`tx-lot-${lot.id}`)
      .digest("hex")}`;
    let blockNumber = 1;
    let contractAddr =
      process.env.CONTRACT_ADDRESS ||
      "0x5FbDB2315678afecb367f032d93F642f64180aa3";

    if (chainCtx) {
      const signer = getManagedSigner(spec.farmerKey);
      const contract = new ethers.Contract(
        chainCtx.contractAddress,
        MARKETPLACE_ABI,
        signer,
      );
      const alreadyExists = await contract.lotExists(lot.id);
      if (!alreadyExists) {
        const tx = await contract.createLot(lot.id, metaCid);
        const receipt = await tx.wait();
        txHash = tx.hash;
        blockNumber = Number(receipt.blockNumber || 1);
      }
      contractAddr = chainCtx.contractAddress;
    }

    await prisma.blockchain_records.create({
      data: {
        lot_id: lot.id,
        network: process.env.BLOCKCHAIN_NETWORK || "hardhat",
        smart_contract: contractAddr,
        tx_hash: txHash,
        block_number: blockNumber,
        metadate_hash: metaCid,
        status: "CONFIRMED",
      },
    });

    createdLots.push(lot);
  }

  // 3. Create 2 Sample B2B Orders (1 COMPLETED + Review, 1 ESCROW ready to ship)
  const firstLot = createdLots[0];
  const fifthLot = createdLots[4];

  const order1Subtotal = 300 * Number(firstLot.price);
  const order1Vat = Math.round(order1Subtotal * 0.05);
  const order1Total = order1Subtotal + order1Vat;

  const order1 = await prisma.order.create({
    data: {
      order_code: "PO-20261206-AD8801",
      lot_id: firstLot.id,
      buyer_id: buyer1.id,
      quantity: 300,
      unit_price: firstLot.price,
      subtotal_amount: order1Subtotal,
      vat_amount: order1Vat,
      total_amount: order1Total,
      currency: firstLot.currency,
      shipping_address: "Kho lạnh Lô B4, KCN Khánh An, Huyện U Minh, Tỉnh Cà Mau",
      recipient_name: "Phạm Minh Châu",
      recipient_phone: "0939661204",
      requested_delivery_date: new Date("2026-12-07T08:00:00Z"),
      invoice_company_name: "Công ty TNHH Chế Biến Xuất Khẩu Thủy Sản Á Đông",
      invoice_tax_code: "2000393273",
      invoice_address: "Lô B4 KCN Khánh An, Huyện U Minh, Tỉnh Cà Mau",
      logistics_partner: "ABA Cooltrans Cold-Chain",
      tracking_code: "COLD-261206-94C88210",
      notes: "Giao ca sáng 6h30 tại cửa nhập nguyên liệu số 2, kiểm nhiệt tâm sản phẩm <= 2°C",
      order_status: "COMPLETED",
    },
  });

  let lockTx1 = `0x${crypto.createHash("sha256").update("lock-1").digest("hex")}`;
  let relTx1 = `0x${crypto.createHash("sha256").update("release-1").digest("hex")}`;

  if (chainCtx) {
    const buyerSigner = getManagedSigner(ACCOUNTS.buyer1.privateKey);
    const contract = new ethers.Contract(
      chainCtx.contractAddress,
      MARKETPLACE_ABI,
      buyerSigner,
    );
    const esc1 = await contract.getEscrow(order1.id);
    if (Number(esc1[4]) === 0) {
      try {
        await (
          await contract.registerOrder(
            order1.id,
            firstLot.id,
            buyer1.wallet_address,
          )
        ).wait();
      } catch {
        // Already registered
      }
      const lTx = await contract.lockPayment(order1.id, {
        value: ethers.parseEther("0.02"),
      });
      await lTx.wait();
      lockTx1 = lTx.hash;

      const rTx = await contract.releasePayment(order1.id);
      await rTx.wait();
      relTx1 = rTx.hash;
    }
  }

  await prisma.escrow_transactions.create({
    data: {
      order_id: order1.id,
      contract_address:
        chainCtx?.contractAddress ||
        process.env.CONTRACT_ADDRESS ||
        "0x5FbDB2315678afecb367f032d93F642f64180aa3",
      tx_lock: lockTx1,
      tx_release: relTx1,
      escrow_amount: 0.02,
      network: process.env.BLOCKCHAIN_NETWORK || "hardhat",
      status: "RELEASED",
      released_at: new Date(),
    },
  });

  await prisma.review.create({
    data: {
      order_id: order1.id,
      buyer_id: buyer1.id,
      rating: 5,
      comment:
        "Lô tôm thẻ size 26 con/kg rất đồng đều đúng như nhật ký đếm băng chuyền AI, xe lạnh ABA Cooltrans giao đúng giờ, hồ sơ kiểm dịch và hóa đơn VAT đầy đủ.",
    },
  });

  // Order 2: Seed Shrimp B2B Order in ESCROW
  const order2Total = 20 * Number(fifthLot.price);
  const order2 = await prisma.order.create({
    data: {
      order_code: "PO-20261207-AD8802",
      lot_id: fifthLot.id,
      buyer_id: buyer1.id,
      quantity: 20,
      unit_price: fifthLot.price,
      subtotal_amount: order2Total,
      vat_amount: 0,
      total_amount: order2Total,
      currency: fifthLot.currency,
      shipping_address: "Khu nuôi liên kết Á Đông, Xã Tân Duyệt, H. Đầm Dơi, Cà Mau",
      recipient_name: "Kỹ sư Lê Văn Khoa",
      recipient_phone: "0919334821",
      requested_delivery_date: new Date("2026-12-09T06:00:00Z"),
      invoice_company_name: "Công ty TNHH Chế Biến Xuất Khẩu Thủy Sản Á Đông",
      invoice_tax_code: "2000393273",
      invoice_address: "Lô B4 KCN Khánh An, Huyện U Minh, Tỉnh Cà Mau",
      notes: "Thuần sẵn độ mặn 15‰ trước khi đóng túi oxy xuất trại",
      order_status: "ESCROW",
    },
  });

  let lockTx2 = `0x${crypto.createHash("sha256").update("lock-2").digest("hex")}`;
  if (chainCtx) {
    const buyerSigner = getManagedSigner(ACCOUNTS.buyer1.privateKey);
    const contract = new ethers.Contract(
      chainCtx.contractAddress,
      MARKETPLACE_ABI,
      buyerSigner,
    );
    const esc2 = await contract.getEscrow(order2.id);
    if (Number(esc2[4]) === 0) {
      try {
        await (
          await contract.registerOrder(
            order2.id,
            fifthLot.id,
            buyer1.wallet_address,
          )
        ).wait();
      } catch {
        // Already registered
      }
      const lTx2 = await contract.lockPayment(order2.id, {
        value: ethers.parseEther("0.015"),
      });
      await lTx2.wait();
      lockTx2 = lTx2.hash;
    }
  }

  await prisma.escrow_transactions.create({
    data: {
      order_id: order2.id,
      contract_address:
        chainCtx?.contractAddress ||
        process.env.CONTRACT_ADDRESS ||
        "0x5FbDB2315678afecb367f032d93F642f64180aa3",
      tx_lock: lockTx2,
      escrow_amount: 0.015,
      network: process.env.BLOCKCHAIN_NETWORK || "hardhat",
      status: "LOCKED",
    },
  });

  console.log(
    `Seeded 5 Enterprise Users, ${createdLots.length} Verified Lots, 2 B2B Escrow Orders & 1 Review! (On-chain live: ${Boolean(chainCtx)})`,
  );
}

main()
  .then(async () => {
    await prisma.$disconnect();
    process.exit(0);
  })
  .catch(async (err) => {
    console.error("Seed failed:", err);
    await prisma.$disconnect();
    process.exit(1);
  });
