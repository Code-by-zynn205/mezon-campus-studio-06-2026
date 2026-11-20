// src/constants/demoShowcaseLots.js
// Dữ liệu mẫu minh họa giao diện (chỉ kích hoạt khi máy chủ Backend :5000 đang tắt / ERR_NETWORK)
// Khi Backend hoạt động, 100% dữ liệu thực từ MySQL/Prisma được sử dụng.

export const isNetworkOfflineError = (err) => {
  if (!err) return false;
  return (
    !err.response ||
    err.code === "ERR_NETWORK" ||
    /Network Error|Failed to fetch|ECONNREFUSED/i.test(err.message || "")
  );
};

export const DEMO_SHOWCASE_LOTS = [
  {
    id: "demo-1",
    isDemoPreview: true,
    lote_code: "LOT-CG-202601",
    title: "Lô Tôm Sú Sinh Thái Rừng Ngập Mặn Cần Giờ — Size 28 con/kg",
    shrimp_type: "Tom-Su",
    origin: "Cần Giờ, TP. Hồ Chí Minh",
    quantity: 1250,
    unit: "kg",
    price: 255000,
    currency: "VND",
    harvest_date: "2026-06-18T00:00:00.000Z",
    status: "LISTED",
    export_certification: "ASC",
    description:
      "Tôm sú nuôi quảng canh cải tiến dưới tán rừng ngập mặn Cần Giờ, mật độ thưa tự nhiên, nguồn nước lợ kiểm soát vi sinh định kỳ. Đã qua băng chuyền đếm & phân cỡ tự động YOLO11s-ByteTrack trước khi đóng thùng.",
    user: {
      id: "101",
      full_name: "HTX Thủy Sản Sinh Thái Cần Giờ",
      wallet_address: "0x71C95911E9a5D330f4D621842EC243EE1343292e",
    },
    lot_media: [
      {
        id: "m-1",
        media_type: "IMAGE",
        file_url:
          "https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=1200&q=85",
      },
      {
        id: "m-1b",
        media_type: "IMAGE",
        file_url:
          "https://images.unsplash.com/photo-1615141982883-c7ad0e69fd62?auto=format&fit=crop&w=1200&q=85",
      },
    ],
    ai_analysis: {
      model_name: "yolo11s-multiscale-bytetrack",
      model_version: "v4-multiscale",
      shrimp_count: 140,
      confidence: 0.946,
      quality_grade: "Tôm Loại 1 (Size Lớn)",
      average_size: 16.8,
      ai_result: {
        modelName: "yolo11s-multiscale-bytetrack",
        shrimpStage: "commercial",
        shrimpCount: 140,
        sizePerKg: 28.0,
        averageSize: 16.8,
        averageSizeMm: 168.0,
        uniformityPercent: 93.4,
        grade: "Tôm Loại 1 (Size Lớn)",
        pricingUnit: "VND/kg",
        suggestedUnitPrice: 250000,
        suggestedPricePerKg: 250000,
        estimatedTotalValue: 1250000,
        averageDetectionConfidence: 0.946,
      },
    },
    ipfs_metadata: {
      cid: "bafybeigdyrzt5sfp7udm7hu76uh7y26nf3efuylqabf3oclgtqy55fbzdi",
      video_cid: "bafybeihdwdcefgh4dqkjv67uzcmw7ojee6xedzdetojuzjevtenxquvyku",
    },
    blockchain_records: {
      network: "sepolia",
      smart_contract: "0x5FbDB2315678afecb367f032d93F642f64180aa3",
      tx_hash:
        "0x8a4d9f12c6e7b3091a25d8f44e119b70c3d5e6f7890123456789abcdef012345",
      status: "CONFIRMED",
    },
    reviews: [
      {
        id: "r-1",
        rating: 5,
        comment:
          "Kích cỡ thực tế rất đồng đều đúng 28 con/kg như thông số AI đo trên băng chuyền, hồ sơ ASC đầy đủ.",
        created_at: "2026-06-15T09:30:00.000Z",
        user: { full_name: "Công ty XNK Hải Sản Biển Đông" },
      },
    ],
  },
  {
    id: "demo-2",
    isDemoPreview: true,
    lote_code: "LOT-NT-PL12",
    title: "Đàn Tôm Giống Thẻ Chân Trắng Siêu Nhỏ PL12 Ninh Thuận — Chuẩn SPF",
    shrimp_type: "Tom-Giong",
    origin: "Ninh Hải, Ninh Thuận",
    quantity: 50,
    unit: "vạn con",
    price: 1400000,
    currency: "VND",
    harvest_date: "2026-06-19T00:00:00.000Z",
    status: "LISTED",
    export_certification: "BAP",
    description:
      "Tôm giống Post-Larvae PL12 sạch bệnh SPF từ trại giống công nghệ cao Ninh Thuận. Chụp khay đếm tự động bằng AI phân giải cao 1280px (2x2 Tile Slicing), kích cỡ đồng đều đạt trên 92%.",
    user: {
      id: "102",
      full_name: "Trại Giống Công Nghệ Cao Vĩnh Tân",
      wallet_address: "0x3C44CdDdB6a900fa2b585dd299e03d12FA4293BC",
    },
    lot_media: [
      {
        id: "m-2",
        media_type: "IMAGE",
        file_url:
          "https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1200&q=85",
      },
    ],
    ai_analysis: {
      model_name: "yolo11s-multiscale-bytetrack",
      model_version: "v4-multiscale",
      shrimp_count: 168,
      confidence: 0.918,
      quality_grade: "Tôm Giống Loại Vừa",
      average_size: 1.12,
      ai_result: {
        modelName: "yolo11s-multiscale-bytetrack",
        shrimpStage: "seed",
        shrimpCount: 168,
        sizePerKg: null,
        averageSize: 1.12,
        averageSizeMm: 11.2,
        uniformityPercent: 92.5,
        grade: "Tôm Giống Loại Vừa",
        pricingUnit: "VND/con",
        suggestedUnitPrice: 140,
        suggestedPricePerKg: null,
        estimatedTotalValue: 23520,
        averageDetectionConfidence: 0.918,
      },
    },
    ipfs_metadata: {
      cid: "bafybeiemxf5abjwjbikoz4mc3a3dla6ual3jsgpdr4cjr3oz3evfyavhwq",
      video_cid: "bafybeifx7yeb55armcsxwwitkymga5xf53dxiarykms3ygqic223w5sk3m",
    },
    blockchain_records: {
      network: "sepolia",
      smart_contract: "0x5FbDB2315678afecb367f032d93F642f64180aa3",
      tx_hash:
        "0x4b7e2c91a0d5f6831928374655647382910abcdef1234567890abcdef9876543",
      status: "CONFIRMED",
    },
    reviews: [
      {
        id: "r-2",
        rating: 5,
        comment:
          "Tôm giống PL12 bơi khỏe, chiều dài ~11.2mm rất đều cỡ khi thả ao ương tuần hoàn.",
        created_at: "2026-06-16T14:15:00.000Z",
        user: { full_name: "Trang Trại Nuôi Tôm Hòa Bình" },
      },
    ],
  },
  {
    id: "demo-3",
    isDemoPreview: true,
    lote_code: "LOT-BL-202603",
    title: "Lô Tôm Thẻ Chân Trắng Nuôi Ao Bạt Tuần Hoàn RAS Bạc Liêu — Xuất Khẩu",
    shrimp_type: "Tom-The-Chun-Trang",
    origin: "Hòa Bình, Bạc Liêu",
    quantity: 3200,
    unit: "kg",
    price: 7.4,
    currency: "USDT",
    harvest_date: "2026-06-20T00:00:00.000Z",
    status: "LISTED",
    export_certification: "HACCP",
    description:
      "Nuôi công nghệ tuần hoàn nước khép kín RAS siêu thâm canh, kiểm soát tự động oxy hòa tan và pH 24/7. Phù hợp đơn hàng xuất khẩu container lạnh đường biển.",
    user: {
      id: "103",
      full_name: "Bạc Liêu AquaTech Farm",
      wallet_address: "0x90F79bf6EB2c4f870365E785982E1f101E93b906",
    },
    lot_media: [
      {
        id: "m-3",
        media_type: "IMAGE",
        file_url:
          "https://images.unsplash.com/photo-1559737558-2f5a35f4523b?auto=format&fit=crop&w=1200&q=85",
      },
    ],
    ai_analysis: {
      model_name: "yolo11s-multiscale-bytetrack",
      model_version: "v4-multiscale",
      shrimp_count: 215,
      confidence: 0.932,
      quality_grade: "Tôm Loại 2 (Size Vừa)",
      average_size: 14.1,
      ai_result: {
        modelName: "yolo11s-multiscale-bytetrack",
        shrimpStage: "commercial",
        shrimpCount: 215,
        sizePerKg: 42.0,
        averageSize: 14.1,
        averageSizeMm: 141.0,
        uniformityPercent: 89.6,
        grade: "Tôm Loại 2 (Size Vừa)",
        pricingUnit: "VND/kg",
        suggestedUnitPrice: 180000,
        suggestedPricePerKg: 180000,
        estimatedTotalValue: 900000,
        averageDetectionConfidence: 0.932,
      },
    },
    ipfs_metadata: {
      cid: "bafybeiczsscdsbs7ffqz55asqdf3smv6klcw3gofszvwlyarci47bgf354",
      video_cid: "bafybeigvgzoolc3drupxhlevdp2ugqcrbcsqfmcek2zxiw5wctk3xjpjwy",
    },
    blockchain_records: {
      network: "sepolia",
      smart_contract: "0x5FbDB2315678afecb367f032d93F642f64180aa3",
      tx_hash:
        "0x2c9d8e7f6a5b4c3d2e1f0987654321fedcba0987654321abcdef1234567890ab",
      status: "CONFIRMED",
    },
    reviews: [],
  },
  {
    id: "demo-4",
    isDemoPreview: true,
    lote_code: "LOT-NT-PL15",
    title: "Tôm Giống Sú Gia Hóa PL15 Loại Lớn — Đã Kiểm Định Khay AI",
    shrimp_type: "Tom-Giong",
    origin: "Cà Ná, Ninh Thuận",
    quantity: 120000,
    unit: "con",
    price: 180,
    currency: "VND",
    harvest_date: "2026-06-21T00:00:00.000Z",
    status: "LISTED",
    export_certification: "GlobalG.A.P",
    description:
      "Đàn tôm giống sú gia hóa thế hệ G8 kích thước lớn (>13.4mm), sức đề kháng vượt trội cho vùng nuôi độ mặn biến động ở Đồng bằng sông Cửu Long.",
    user: {
      id: "104",
      full_name: "Trung Tâm Giống Biển Cà Ná",
      wallet_address: "0x15d34AAf54267DB7D7c367839AAf71A00a2C6A65",
    },
    lot_media: [
      {
        id: "m-4",
        media_type: "IMAGE",
        file_url:
          "https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1200&q=85",
      },
    ],
    ai_analysis: {
      model_name: "yolo11s-multiscale-bytetrack",
      model_version: "v4-multiscale",
      shrimp_count: 152,
      confidence: 0.905,
      quality_grade: "Tôm Giống Loại Lớn",
      average_size: 1.34,
      ai_result: {
        modelName: "yolo11s-multiscale-bytetrack",
        shrimpStage: "seed",
        shrimpCount: 152,
        sizePerKg: null,
        averageSize: 1.34,
        averageSizeMm: 13.4,
        uniformityPercent: 94.1,
        grade: "Tôm Giống Loại Lớn",
        pricingUnit: "VND/con",
        suggestedUnitPrice: 180,
        suggestedPricePerKg: null,
        estimatedTotalValue: 27360,
        averageDetectionConfidence: 0.905,
      },
    },
    ipfs_metadata: {
      cid: "bafybeihkoviema7g3gxyt6la7vd5ho32ictqbilu3wnlo3rs7ewhnp7lly",
    },
    blockchain_records: {
      network: "sepolia",
      smart_contract: "0x5FbDB2315678afecb367f032d93F642f64180aa3",
      tx_hash:
        "0x9f8e7d6c5b4a392817263544536271809abcdef0123456789abcdef012345678",
      status: "CONFIRMED",
    },
    reviews: [],
  },
  {
    id: "demo-5",
    isDemoPreview: true,
    lote_code: "LOT-DT-202605",
    title: "Lô Tôm Càng Xanh Sông Tiền Đồng Tháp — Hàng Tuyển Loại 1",
    shrimp_type: "Tom-Cang-Xanh",
    origin: "Cao Lãnh, Đồng Tháp",
    quantity: 850,
    unit: "kg",
    price: 11.2,
    currency: "USDT",
    harvest_date: "2026-06-22T00:00:00.000Z",
    status: "LISTED",
    export_certification: "VietGAP",
    description:
      "Tôm càng xanh nuôi đăng quầng ven sông Tiền, nguồn nước ngọt lưu thông tự nhiên, vỏ xanh bóng khỏe mạnh, kích cỡ lớn dưới 24 con/kg.",
    user: {
      id: "105",
      full_name: "Làng Bè Thủy Sản Sông Tiền",
      wallet_address: "0x9965507D1a55bcC2695C58ba16FB37d819B0A4dc",
    },
    lot_media: [
      {
        id: "m-5",
        media_type: "IMAGE",
        file_url:
          "https://images.unsplash.com/photo-1615141982883-c7ad0e69fd62?auto=format&fit=crop&w=1200&q=85",
      },
    ],
    ai_analysis: {
      model_name: "yolo11s-multiscale-bytetrack",
      model_version: "v4-multiscale",
      shrimp_count: 96,
      confidence: 0.954,
      quality_grade: "Tôm Loại 1 (Size Lớn)",
      average_size: 18.4,
      ai_result: {
        modelName: "yolo11s-multiscale-bytetrack",
        shrimpStage: "commercial",
        shrimpCount: 96,
        sizePerKg: 24.0,
        averageSize: 18.4,
        averageSizeMm: 184.0,
        uniformityPercent: 91.0,
        grade: "Tôm Loại 1 (Size Lớn)",
        pricingUnit: "VND/kg",
        suggestedUnitPrice: 250000,
        suggestedPricePerKg: 250000,
        estimatedTotalValue: 1000000,
        averageDetectionConfidence: 0.954,
      },
    },
    ipfs_metadata: {
      cid: "bafybeidj6326v23x7q2k2z5v3n6m8l9k0j1h2g3f4d5s6a7p8o9i0u1y2t",
    },
    blockchain_records: {
      network: "sepolia",
      smart_contract: "0x5FbDB2315678afecb367f032d93F642f64180aa3",
      tx_hash:
        "0x55aa66bb77cc88dd99ee00ff11223344556677889900aabbccddeeff00112233",
      status: "CONFIRMED",
    },
    reviews: [],
  },
  {
    id: "demo-6",
    isDemoPreview: true,
    lote_code: "LOT-CM-202606",
    title: "Lô Tôm Thẻ Thu Hoạch Cuối Vụ Đầm Dơi Cà Mau (Cảnh Báo Tôm Xô)",
    shrimp_type: "Tom-The-Chun-Trang",
    origin: "Đầm Dơi, Cà Mau",
    quantity: 2100,
    unit: "kg",
    price: 122000,
    currency: "VND",
    harvest_date: "2026-06-17T00:00:00.000Z",
    status: "LISTED",
    export_certification: "FDA",
    description:
      "Lô tôm thu hoạch vét ao cuối vụ dành cho nhà máy chế biến chả tôm / tôm bóc nõn. Hệ thống AI tự động gắn cờ Tôm Xô / Lẫn Size do độ đồng đều kích thước đạt 73.5%.",
    user: {
      id: "106",
      full_name: "Trại Nuôi Đầm Dơi Cà Mau",
      wallet_address: "0x976EA74026E726554dB657fA54763abd0C3a0aa9",
    },
    lot_media: [
      {
        id: "m-6",
        media_type: "IMAGE",
        file_url:
          "https://images.unsplash.com/photo-1534043464124-3be32fe000c9?auto=format&fit=crop&w=1200&q=85",
      },
    ],
    ai_analysis: {
      model_name: "yolo11s-multiscale-bytetrack",
      model_version: "v4-multiscale",
      shrimp_count: 190,
      confidence: 0.892,
      quality_grade: "Tôm Xô / Lẫn Size (Cảnh báo trộn tôm nhỏ)",
      average_size: 11.9,
      ai_result: {
        modelName: "yolo11s-multiscale-bytetrack",
        shrimpStage: "commercial",
        shrimpCount: 190,
        sizePerKg: 62.0,
        averageSize: 11.9,
        averageSizeMm: 119.0,
        uniformityPercent: 73.5,
        grade: "Tôm Xô / Lẫn Size (Cảnh báo trộn tôm nhỏ)",
        pricingUnit: "VND/kg",
        suggestedUnitPrice: 120000,
        suggestedPricePerKg: 120000,
        estimatedTotalValue: 360000,
        averageDetectionConfidence: 0.892,
      },
    },
    ipfs_metadata: {
      cid: "bafybeif234567890abcdef1234567890abcdef1234567890abcdef1234",
    },
    blockchain_records: {
      network: "sepolia",
      smart_contract: "0x5FbDB2315678afecb367f032d93F642f64180aa3",
      tx_hash:
        "0x11223344556677889900aabbccddeeff00112233445566778899aabbccddeeff",
      status: "CONFIRMED",
    },
    reviews: [],
  },
];
