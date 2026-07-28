// src/services/upload.service.js
import pinata from "../config/pinata.js";
import { toUploadResponse } from "../dto/upload.dto.js";
import fs from "fs";
import path from "path";
import crypto from "crypto";

function generateMockCid(buffer) {
  const hash = crypto.createHash("sha256").update(buffer).digest("hex");
  return `Qm${hash.substring(0, 44)}`;
}

const SAFE_LOCAL_EXTENSIONS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".mp4",
  ".mov",
  ".avi",
  ".mkv",
  ".webm",
  ".pdf",
]);

function saveFileLocally(file) {
  const uploadsDir = path.join(process.cwd(), "uploads");
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  const rawExt = path.extname(file.originalname || "").toLowerCase();
  const safeExt = SAFE_LOCAL_EXTENSIONS.has(rawExt) ? rawExt : ".bin";
  const uniqueName = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${safeExt}`;
  const filePath = path.join(uploadsDir, uniqueName);
  fs.writeFileSync(filePath, file.buffer);

  const cid = generateMockCid(file.buffer);
  const port = process.env.PORT || 5000;
  const fileUrl = `http://localhost:${port}/uploads/${uniqueName}`;

  console.log(`[IPFS Local Fallback] Saved ${file.originalname} -> ${fileUrl} (CID: ${cid})`);

  return {
    cid,
    url: fileUrl,
    name: path.basename(file.originalname || uniqueName),
    size: file.size,
    mimetype: file.mimetype,
    isLocalFallback: true,
  };
}

async function uploadSingleFile(file) {
  if (!process.env.PINATA_JWT || process.env.PINATA_JWT.trim() === "") {
    return saveFileLocally(file);
  }

  try {
    const blob = new Blob([file.buffer], { type: file.mimetype });
    const fileObject = new File([blob], file.originalname, {
      type: file.mimetype,
    });
    const uploadResult = await pinata.upload.file(fileObject);
    return {
      ...toUploadResponse(uploadResult),
      name: file.originalname,
      size: file.size,
      mimetype: file.mimetype,
      isLocalFallback: false,
    };
  } catch (error) {
    console.warn(
      `[IPFS] Pinata upload failed (${error.message}), fallback to local storage`,
    );
    return saveFileLocally(file);
  }
}

function buildUploadResult(results) {
  const uploaded = results
    .filter((item) => item.status === "fulfilled")
    .map((item) => item.value);

  const failed = results
    .filter((item) => item.status === "rejected")
    .map((item) => ({
      name: item.reason?.fileName || "unknown",
      reason: item.reason?.message || "upload failed",
    }));

  return {
    uploaded,
    failed,
  };
}

async function uploadFilesToPinata(files) {
  if (!files || files.length === 0) {
    return {
      uploaded: [],
      failed: [],
    };
  }

  const uploadPromises = files.map(uploadSingleFile);
  const results = await Promise.allSettled(uploadPromises);
  return buildUploadResult(results);
}

async function buildLotMetadata(lot, media) {
  const image = media.find((item) => item.mimetype?.startsWith("image/"));
  const video = media.find((item) => item.mimetype?.startsWith("video/"));
  const certificate = media.find(
    (item) =>
      item.mimetype === "application/pdf" ||
      item.name?.toLowerCase().endsWith(".pdf"),
  );

  return {
    name: lot.title,
    description: lot.description,
    lote_code: lot.lote_code,
    batch_code: lot.batch_code || null,
    pond_code: lot.pond_code || null,
    province: lot.province || null,
    shrimp_type: lot.shrimp_type,
    shrimp_stage: lot.shrimp_stage || "commercial",
    quantity: Number(lot.quantity),
    min_order_quantity:
      lot.min_order_quantity !== null && lot.min_order_quantity !== undefined
        ? Number(lot.min_order_quantity)
        : null,
    unit: lot.unit,
    price: Number(lot.price),
    currency: lot.currency,
    vat_percent: Number(lot.vat_percent || 0),
    packaging_spec: lot.packaging_spec || null,
    cold_chain_temp: lot.cold_chain_temp || null,
    incoterm: lot.incoterm || null,
    moisture_glaze_pct:
      lot.moisture_glaze_pct !== null && lot.moisture_glaze_pct !== undefined
        ? Number(lot.moisture_glaze_pct)
        : null,
    salinity_ppt:
      lot.salinity_ppt !== null && lot.salinity_ppt !== undefined
        ? Number(lot.salinity_ppt)
        : null,
    quarantine_cert_no: lot.quarantine_cert_no || null,
    harvest_date: lot.harvest_date
      ? new Date(lot.harvest_date).toISOString()
      : new Date().toISOString(),
    origin: lot.origin,
    export_certification: lot.export_certification || null,
    image: image ? `ipfs://${image.cid}` : null,
    video: video ? `ipfs://${video.cid}` : null,
    certificate: certificate
      ? `ipfs://${certificate.cid}`
      : lot.certificate_cid
        ? `ipfs://${lot.certificate_cid}`
        : null,
  };
}

async function uploadMetadataToPinata(lot, media) {
  const metadata = await buildLotMetadata(lot, media);

  if (!process.env.PINATA_JWT || process.env.PINATA_JWT.trim() === "") {
    const jsonBuffer = Buffer.from(JSON.stringify(metadata, null, 2));
    const cid = generateMockCid(jsonBuffer);
    return {
      cid,
      metadataUri: `ipfs://${cid}`,
      metadataUrl: `https://ipfs.io/ipfs/${cid}`,
      metadata,
    };
  }

  try {
    const uploadResult = await pinata.upload.json({
      content: metadata,
      name: `${lot.lote_code}.json`,
    });
    const cid = uploadResult.IpfsHash;
    const metadataUri = `ipfs://${cid}`;
    const gateway = (process.env.PINATA_GATEWAY_URL || "https://gateway.pinata.cloud").replace(/\/$/, "");
    const metadataUrl = `${gateway}/ipfs/${cid}`;

    return {
      cid,
      metadataUri,
      metadataUrl,
      metadata,
    };
  } catch (error) {
    console.warn(
      `[IPFS] Pinata metadata upload failed (${error.message}), fallback to local CID`,
    );
    const jsonBuffer = Buffer.from(JSON.stringify(metadata, null, 2));
    const cid = generateMockCid(jsonBuffer);
    return {
      cid,
      metadataUri: `ipfs://${cid}`,
      metadataUrl: `https://ipfs.io/ipfs/${cid}`,
      metadata,
    };
  }
}

export default {
  uploadFilesToPinata,
  uploadMetadataToPinata,
};
