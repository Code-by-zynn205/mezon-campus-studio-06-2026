// src/services/lot.service.js
import ipfsMetadataRepository from "../repository/ipfsMetadata.repository.js";
import lotRepository from "../repository/lot.repository.js";
import lotMediaRepository from "../repository/lotMedia.repository.js";
import reviewRepository from "../repository/review.repository.js";
import { getPrismaMediaType } from "../utils/prismafiletype.js";
import ApiError from "../utils/ApiError.js";
import aiService, { resolveShrimpStage } from "./ai.service.js";
import uploadService from "./upload.service.js";
import blockchainService from "../modules/blockchain/blockchain.service.js";
import websocketService from "../websocket/websocket.service.js";

function generateLotCode() {
  return `LOT-${Date.now()}`;
}

function toOptionalNum(val) {
  if (val === undefined || val === "" || val === null) return null;
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

async function createLot(data, userId, files) {
  const { tx_hash, ...restData } = data;
  const resolvedStage = resolveShrimpStage(
    { shrimp_type: restData.shrimp_type, unit: restData.unit },
    restData.shrimp_stage,
  );
  const stageValue = resolvedStage === "seed" ? "seed" : "commercial";

  const lotData = {
    title: restData.title,
    shrimp_type: restData.shrimp_type,
    shrimp_stage: stageValue,
    batch_code: restData.batch_code || `BATCH-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}`,
    pond_code: restData.pond_code || null,
    province: restData.province || null,
    quantity: restData.quantity,
    min_order_quantity: toOptionalNum(restData.min_order_quantity),
    unit: restData.unit,
    price: restData.price,
    currency: restData.currency,
    pricing_mode:
      restData.pricing_mode === "FIXED" ? "FIXED" : "MARKET_PEGGED",
    seller_margin_pct: toOptionalNum(restData.seller_margin_pct) ?? 8,
    vat_percent: toOptionalNum(restData.vat_percent) ?? 0,
    packaging_spec: restData.packaging_spec || null,
    cold_chain_temp:
      restData.cold_chain_temp ||
      (stageValue === "seed" ? "26°C - 28°C (Túi oxy chuyên dụng)" : "0°C - 4°C / IQF -18°C"),
    incoterm: restData.incoterm || "EXW (Giao tại trại / nhà máy)",
    moisture_glaze_pct: toOptionalNum(restData.moisture_glaze_pct),
    salinity_ppt: toOptionalNum(restData.salinity_ppt),
    quarantine_cert_no: restData.quarantine_cert_no || null,
    harvest_date: restData.harvest_date,
    origin: restData.origin,
    description: restData.description ?? "",
    export_certification: restData.export_certification || null,
    certificate_cid: restData.certificate_cid || null,
    certificate_url: restData.certificate_url || null,
    farmer_id: Number(userId),
    lote_code: generateLotCode(),
    status: "DRAFT",
  };

  if (
    lotData.min_order_quantity !== null &&
    Number(lotData.min_order_quantity) > Number(lotData.quantity)
  ) {
    throw new ApiError(
      400,
      "Số lượng đặt hàng tối thiểu (MOQ) không được lớn hơn tổng khối lượng lô hàng",
    );
  }

  let lot = await lotRepository.create(lotData);

  try {
    // Stage 1: IPFS / Media Upload
    websocketService.emitLotProgress({
      lotId: lot.id,
      stage: "UPLOAD",
      progress: 20,
      status: "IN_PROGRESS",
      message: "Đang tải video, hình ảnh và chứng nhận lên IPFS...",
    });

    const uploadFileIpfs = await uploadService.uploadFilesToPinata(files);
    const pdfFile = uploadFileIpfs.uploaded.find(
      (item) =>
        item.mimetype === "application/pdf" ||
        item.name?.toLowerCase().endsWith(".pdf"),
    );

    if (pdfFile && (!lot.certificate_cid || !lot.certificate_url)) {
      lot = await lotRepository.update(lot.id, {
        certificate_cid: lot.certificate_cid || pdfFile.cid,
        certificate_url: lot.certificate_url || pdfFile.url,
      });
    }

    const uploadMetadataIpfs = await uploadService.uploadMetadataToPinata(
      lot,
      uploadFileIpfs.uploaded,
    );

    const image = uploadFileIpfs.uploaded.find((item) =>
      item.mimetype?.startsWith("image/"),
    );
    const video = uploadFileIpfs.uploaded.find((item) =>
      item.mimetype?.startsWith("video/"),
    );

    const ipfsMetadataData = {
      lot_id: lot.id,
      cid: uploadMetadataIpfs.cid,
      metadata_uri: uploadMetadataIpfs.metadataUri,
      image_cid: image?.cid ?? "",
      video_cid: video?.cid ?? "",
      certificate_cid: pdfFile?.cid ?? lot.certificate_cid ?? null,
    };

    const lotMediaData = uploadFileIpfs.uploaded.map((item) => ({
      lot_id: lot.id,
      media_type: getPrismaMediaType(item.mimetype),
      file_url: item.url,
      thumbail_url: image?.url ?? "",
    }));

    const uploadResult = await lotMediaRepository.createMany(lotMediaData);
    const ipfsMetadata = await ipfsMetadataRepository.create(ipfsMetadataData);

    websocketService.emitLotProgress({
      lotId: lot.id,
      stage: "UPLOAD",
      progress: 45,
      status: "COMPLETED",
      message: "Đã lưu trữ dữ liệu nguồn gốc lên IPFS thành công.",
      data: { cid: ipfsMetadata.cid },
    });

    // Stage 2: AI Analysis
    websocketService.emitLotProgress({
      lotId: lot.id,
      stage: "AI",
      progress: 60,
      status: "IN_PROGRESS",
      message: "Đang chạy AI YOLO11s đếm số lượng và phân hạng kích cỡ tôm...",
    });

    const aiResult = await aiService.analyzeLot({
      lotId: lot.id,
      files,
      lot,
      shrimpStage: stageValue,
      nextStatus: "LISTED",
      autoAssignPrice:
        restData.auto_assign_price === true ||
        restData.auto_assign_price === "true",
      autoSyncSpecies:
        restData.auto_sync_species === true ||
        restData.auto_sync_species === "true",
    });

    lot = aiResult.lot || (await lotRepository.findById(lot.id));

    websocketService.emitLotProgress({
      lotId: lot.id,
      stage: "AI",
      progress: 80,
      status: "COMPLETED",
      message: `Phân tích AI hoàn tất: ${aiResult.aiResult?.grade || ""} (${aiResult.aiResult?.shrimpCount || 0} con).`,
      data: {
        shrimpCount: aiResult.aiResult?.shrimpCount,
        grade: aiResult.aiResult?.grade,
        sizePerKg: aiResult.aiResult?.sizePerKg,
      },
    });

    // Stage 3: Optional Blockchain recording if tx_hash already provided
    let blockchainResult = null;
    if (tx_hash) {
      blockchainResult = await blockchainService.recordLotOnChain({
        lotId: lot.id,
        txHash: tx_hash,
        metadataCid: ipfsMetadata.cid,
      });
      lot = blockchainResult.lot;
    } else {
      websocketService.emitLotProgress({
        lotId: lot.id,
        stage: "BLOCKCHAIN",
        progress: 90,
        status: "IN_PROGRESS",
        message: "Sẵn sàng ký xác thực nguồn gốc trên ví MetaMask...",
        data: { cid: ipfsMetadata.cid },
      });
    }

    const fullLot = await lotRepository.findById(lot.id);

    return {
      lot: fullLot,
      lotMedia: uploadResult,
      ipfsMetadata,
      ai: aiResult,
      blockchain: blockchainResult?.blockchainRecord || null,
    };
  } catch (err) {
    websocketService.emitLotProgress({
      lotId: lot.id,
      stage: "ERROR",
      progress: 0,
      status: "FAILED",
      message: err.message || "Có lỗi xảy ra khi xử lý lô hàng",
    });
    throw err;
  }
}

async function getLots({
  page = 1,
  limit = 10,
  search,
  status,
  shrimp_type,
  shrimp_stage,
  province,
  incoterm,
  certification,
  export_certification,
  minPrice,
  maxPrice,
  currency,
  farmerId,
  farmer_id,
  sortBy = "newest",
  requestUser = null,
}) {
  const skip = (page - 1) * limit;
  const where = {};

  const resolvedFarmerId = farmerId ?? farmer_id;
  if (resolvedFarmerId) {
    where.farmer_id = Number(resolvedFarmerId);
  }

  const normalizedStatus = status ? status.trim().toUpperCase() : "";
  if (normalizedStatus && normalizedStatus !== "ALL") {
    where.status = normalizedStatus;
  } else if (!resolvedFarmerId && requestUser?.role !== "ADMIN") {
    where.status = {
      notIn: ["DRAFT", "HIDDEN", "LOCKED"],
    };
  }

  if (shrimp_type && shrimp_type.trim().toUpperCase() !== "ALL") {
    where.shrimp_type = shrimp_type.trim();
  }

  if (shrimp_stage && shrimp_stage.trim().toUpperCase() !== "ALL") {
    where.shrimp_stage = shrimp_stage.trim().toLowerCase();
  }

  if (province && province.trim().toUpperCase() !== "ALL") {
    where.province = { contains: province.trim(), mode: "insensitive" };
  }

  if (incoterm && incoterm.trim().toUpperCase() !== "ALL") {
    where.incoterm = { contains: incoterm.trim(), mode: "insensitive" };
  }

  const resolvedCert = (certification || export_certification || "").trim();
  if (resolvedCert && resolvedCert.toUpperCase() !== "ALL") {
    where.export_certification = {
      contains: resolvedCert,
      mode: "insensitive",
    };
  }

  if (currency && currency.trim().toUpperCase() !== "ALL") {
    where.currency = currency.trim().toUpperCase();
  }

  if (minPrice !== undefined || maxPrice !== undefined) {
    where.price = {};
    if (minPrice !== undefined) {
      where.price.gte = minPrice;
    }
    if (maxPrice !== undefined) {
      where.price.lte = maxPrice;
    }
  }

  if (search && search.trim() !== "") {
    const keyword = search.trim();
    where.OR = [
      { title: { contains: keyword, mode: "insensitive" } },
      { origin: { contains: keyword, mode: "insensitive" } },
      { province: { contains: keyword, mode: "insensitive" } },
      { shrimp_type: { contains: keyword, mode: "insensitive" } },
      { lote_code: { contains: keyword, mode: "insensitive" } },
      { batch_code: { contains: keyword, mode: "insensitive" } },
      { pond_code: { contains: keyword, mode: "insensitive" } },
      { export_certification: { contains: keyword, mode: "insensitive" } },
    ];
  }

  const orderBy =
    {
      newest: { created_at: "desc" },
      priceAsc: { price: "asc" },
      priceDesc: { price: "desc" },
      weightDesc: { quantity: "desc" },
    }[sortBy] ?? { created_at: "desc" };

  const [lots, total] = await Promise.all([
    lotRepository.findMany({
      where,
      skip,
      take: limit,
      orderBy,
    }),
    lotRepository.count(where),
  ]);

  const totalPages = Math.ceil(total / limit);

  return {
    lots,
    pagination: {
      page,
      limit,
      total,
      totalPages,
    },
  };
}

async function getLotById(id) {
  const lot = await lotRepository.findById(id);
  if (!lot) {
    throw new ApiError(404, "Lot not found");
  }

  const reviews = await reviewRepository.findByLotId(id);
  const reviewCount = reviews.length;
  const averageRating =
    reviewCount > 0
      ? Number(
          (
            reviews.reduce((sum, r) => sum + Number(r.rating || 0), 0) /
            reviewCount
          ).toFixed(1),
        )
      : 0;

  const reviewSummary = {
    count: reviewCount,
    average_rating: averageRating,
  };

  return {
    lot: {
      ...lot,
      reviews,
      review_summary: reviewSummary,
    },
    reviews,
    review_summary: reviewSummary,
  };
}

async function updateLot(id, data, user) {
  const existing = await lotRepository.findById(id);
  if (!existing) {
    throw new ApiError(404, "Lot not found");
  }

  const isOwner = String(existing.farmer_id) === String(user.id);
  const isAdmin = user.role === "ADMIN";
  if (!isOwner && !isAdmin) {
    throw new ApiError(403, "Bạn không phải chủ sở hữu của lô hàng này");
  }

  const updatePayload = {};
  const allowedStringFields = [
    "title",
    "shrimp_type",
    "shrimp_stage",
    "batch_code",
    "pond_code",
    "province",
    "unit",
    "currency",
    "packaging_spec",
    "cold_chain_temp",
    "incoterm",
    "quarantine_cert_no",
    "harvest_date",
    "origin",
    "description",
    "export_certification",
    "certificate_cid",
    "certificate_url",
  ];

  for (const key of allowedStringFields) {
    if (data[key] !== undefined) {
      updatePayload[key] = data[key] === "" && key !== "description" ? null : data[key];
    }
  }

  for (const numKey of [
    "quantity",
    "price",
    "min_order_quantity",
    "vat_percent",
    "moisture_glaze_pct",
    "salinity_ppt",
  ]) {
    if (data[numKey] !== undefined) {
      updatePayload[numKey] =
        data[numKey] === "" || data[numKey] === null
          ? numKey === "vat_percent"
            ? 0
            : null
          : Number(data[numKey]);
    }
  }

  const nextQty =
    updatePayload.quantity !== undefined
      ? Number(updatePayload.quantity)
      : Number(existing.quantity);
  const nextMoq =
    updatePayload.min_order_quantity !== undefined
      ? updatePayload.min_order_quantity
      : existing.min_order_quantity !== null &&
          existing.min_order_quantity !== undefined
        ? Number(existing.min_order_quantity)
        : null;
  if (nextMoq !== null && nextQty > 0 && Number(nextMoq) > nextQty) {
    throw new ApiError(
      400,
      "Số lượng đặt hàng tối thiểu (MOQ) không được lớn hơn tổng khối lượng lô hàng",
    );
  }

  if (
    existing.status === "SOLD" &&
    updatePayload.quantity !== undefined &&
    Number(updatePayload.quantity) > 0
  ) {
    updatePayload.status = "LISTED";
  }

  const updated = await lotRepository.update(id, updatePayload);
  return { lot: updated };
}

async function recordLotBlockchain(id, payload, user) {
  const existing = await lotRepository.findById(id);
  if (!existing) {
    throw new ApiError(404, "Lot not found");
  }

  const isOwner = String(existing.farmer_id) === String(user.id);
  const isAdmin = user.role === "ADMIN";
  if (!isOwner && !isAdmin) {
    throw new ApiError(403, "Bạn không có quyền xác thực Blockchain cho lô này");
  }

  return await blockchainService.recordLotOnChain({
    lotId: id,
    txHash: payload.txHash,
    blockNumber: payload.blockNumber,
    network: payload.network,
    contractAddress: payload.contractAddress,
    metadataCid: payload.metadataCid,
  });
}

async function toggleHideLot(id, hideOverride) {
  const existing = await lotRepository.findById(id);
  if (!existing) {
    throw new ApiError(404, "Lot not found");
  }

  let nextStatus;
  if (typeof hideOverride === "boolean") {
    nextStatus = hideOverride ? "HIDDEN" : "LISTED";
  } else {
    nextStatus = existing.status === "HIDDEN" ? "LISTED" : "HIDDEN";
  }

  const updated = await lotRepository.update(id, { status: nextStatus });
  return { lot: updated };
}

export default {
  createLot,
  getLots,
  getLotById,
  updateLot,
  recordLotBlockchain,
  toggleHideLot,
};
