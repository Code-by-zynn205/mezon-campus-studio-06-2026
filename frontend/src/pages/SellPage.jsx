// src/pages/SellPage.jsx
// Trang đăng bán lô hàng thủy sản mới dành cho Farmer
// Multi-step: 1) Tải lên Media & Chứng nhận PDF  2) Thông tin lô hàng  3) Xác nhận & Ký On-chain

import { useState, useRef, useCallback } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  CloudArrowUpIcon,
  CubeTransparentIcon,
  DocumentCheckIcon,
  DocumentTextIcon,
  PencilSquareIcon,
  PhotoIcon,
  ShieldCheckIcon,
  TrashIcon,
  VideoCameraIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { createLot, updateLot, recordLotBlockchain } from "../api/lot.api";
import { previewClassifyCountAndPrice } from "../api/market.api";
import { VIETNAM_SHRIMP_OPTIONS } from "../constants/vietnamShrimpSpecies";
import { useContract } from "../hooks/useContract";
import CertificateUploadModal from "../components/common/CertificateUploadModal";

/* ============================================
   CONSTANTS
   ============================================ */
const SHRIMP_TYPES = VIETNAM_SHRIMP_OPTIONS;

const CERTIFICATIONS = [
  "ASC",
  "BAP",
  "GlobalG.A.P",
  "VietGAP",
  "HACCP",
  "FDA",
  "Khác",
];

const INCOTERM_OPTIONS = [
  "EXW (Giao tại trại / nhà máy)",
  "FCA (Giao cho đơn vị vận chuyển)",
  "DDP (Giao tận kho người mua)",
  "FOB (Giao lên tàu cảng xuất)",
  "CIF (Tiền hàng, Bảo hiểm & Cước tàu)",
];

const STEPS = [
  { id: 1, label: "Media & Chứng nhận" },
  { id: 2, label: "Thông tin lô hàng" },
  { id: 3, label: "Xem lại & Ký On-chain" },
];

/* ============================================
   FORMAT HELPER
   ============================================ */
const formatWithCommas = (value) => {
  if (value === null || value === undefined || value === "") return "";
  const str = String(value);
  if (str.includes(".")) {
    const [intPart, decPart] = str.split(".");
    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return `${formattedInt}.${decPart}`;
  }
  return str.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
};

/* ============================================
   STEP INDICATOR
   ============================================ */
const StepBar = ({ currentStep }) => (
  <nav aria-label="Các bước đăng bán" className="mb-8">
    <ol className="flex items-center gap-0">
      {STEPS.map((step, index) => {
        const isDone = currentStep > step.id;
        const isActive = currentStep === step.id;
        return (
          <li key={step.id} className="flex flex-1 items-center">
            <div className="flex flex-col items-center gap-1.5">
              <span
                className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold transition-all duration-300 ${
                  isDone
                    ? "bg-emerald-500 text-white"
                    : isActive
                      ? "bg-sky-600 text-white ring-4 ring-sky-100"
                      : "border-2 border-slate-200 bg-white text-slate-400"
                }`}
              >
                {isDone ? <CheckCircleIcon className="h-4 w-4" /> : step.id}
              </span>
              <span
                className={`hidden text-[10px] font-semibold sm:block ${
                  isActive
                    ? "text-sky-600"
                    : isDone
                      ? "text-emerald-600"
                      : "text-slate-400"
                }`}
              >
                {step.label}
              </span>
            </div>
            {index < STEPS.length - 1 && (
              <div
                className={`mx-2 mb-5 h-[2px] flex-1 rounded-full transition-all duration-500 ${
                  currentStep > step.id ? "bg-emerald-400" : "bg-slate-200"
                }`}
              />
            )}
          </li>
        );
      })}
    </ol>
  </nav>
);

/* ============================================
   DROPZONE (Step 1)
   ============================================ */
const MediaDropzone = ({ files, onChange }) => {
  const inputRef = useRef(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const handleDrop = useCallback(
    (event) => {
      event.preventDefault();
      setIsDragOver(false);
      const dropped = Array.from(event.dataTransfer.files).filter(
        (f) => f.type.startsWith("image/") || f.type.startsWith("video/"),
      );
      onChange([...files, ...dropped].slice(0, 5));
    },
    [files, onChange],
  );

  const handleInput = (event) => {
    const selected = Array.from(event.target.files || []);
    onChange([...files, ...selected].slice(0, 5));
    event.target.value = "";
  };

  const removeFile = (index) => {
    onChange(files.filter((_, i) => i !== index));
  };

  const isVideo = (file) => file.type.startsWith("video/");

  return (
    <div className="space-y-4">
      <div
        role="button"
        tabIndex={0}
        id="sell-dropzone"
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => e.key === "Enter" && inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={handleDrop}
        className={`cursor-pointer rounded-[var(--radius-xl)] border-2 border-dashed px-8 py-10 text-center transition-all duration-200 ${
          isDragOver
            ? "border-sky-400 bg-sky-50"
            : "border-slate-300 hover:border-sky-300 hover:bg-slate-50"
        }`}
      >
        <CloudArrowUpIcon className="mx-auto h-11 w-11 text-slate-300" />
        <p className="mt-3 text-sm font-semibold text-slate-700">
          Kéo thả file vào đây hoặc{" "}
          <span className="text-sky-600">bấm để chọn</span>
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Hình ảnh (JPG, PNG, WEBP) hoặc Video băng chuyền/ao nuôi (MP4, WEBM) -
          tối đa 5 file, mỗi file tối đa 100MB
        </p>
        <input
          ref={inputRef}
          type="file"
          id="sell-file-input"
          accept="image/*,video/*"
          multiple
          className="hidden"
          onChange={handleInput}
        />
      </div>

      {files.length > 0 && (
        <ul className="space-y-2">
          {files.map((file, index) => (
            <li
              key={`${file.name}-${index}`}
              className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-sky-50 text-sky-600">
                {isVideo(file) ? (
                  <VideoCameraIcon className="h-5 w-5" />
                ) : (
                  <PhotoIcon className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-slate-800">
                  {file.name}
                </p>
                <p className="text-[11px] text-slate-400">
                  {isVideo(file) ? "Video" : "Hình ảnh"} •{" "}
                  {(file.size / 1024 / 1024).toFixed(2)} MB
                </p>
              </div>
              <button
                type="button"
                onClick={() => removeFile(index)}
                className="shrink-0 rounded-lg p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-500"
                aria-label={`Xóa file ${file.name}`}
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

const FieldError = ({ message }) =>
  message ? (
    <p className="mt-1 text-xs font-medium text-red-500">{message}</p>
  ) : null;

/* ============================================
   MAIN SELL PAGE
   ============================================ */
const SellPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    createLotListing,
    isMockMode,
    networkLabel,
    contractAddress,
  } = useContract();

  const editLot = location.state?.editLot ?? null;

  const [step, setStep] = useState(editLot ? 2 : 1);
  const [files, setFiles] = useState([]);
  const [certificateFile, setCertificateFile] = useState(null);
  const [isCertModalOpen, setIsCertModalOpen] = useState(false);

  const [form, setForm] = useState({
    title: editLot?.title ?? "",
    shrimp_type: editLot?.shrimp_type ?? "Tom-Su",
    batch_code: editLot?.batch_code ?? "",
    pond_code: editLot?.pond_code ?? "",
    province: editLot?.province ?? "",
    quantity: editLot?.quantity != null ? String(editLot.quantity) : "",
    min_order_quantity:
      editLot?.min_order_quantity != null
        ? String(editLot.min_order_quantity)
        : "",
    unit: editLot?.unit ?? "kg",
    price: editLot?.price != null ? String(editLot.price) : "",
    currency: editLot?.currency ?? "VND",
    pricing_mode: editLot?.pricing_mode ?? "MARKET_PEGGED",
    seller_margin_pct:
      editLot?.seller_margin_pct != null
        ? String(editLot.seller_margin_pct)
        : "8",
    vat_percent:
      editLot?.vat_percent != null ? String(editLot.vat_percent) : "5",
    incoterm: editLot?.incoterm ?? "EXW (Giao tại trại / nhà máy)",
    packaging_spec: editLot?.packaging_spec ?? "",
    cold_chain_temp: editLot?.cold_chain_temp ?? "",
    moisture_glaze_pct:
      editLot?.moisture_glaze_pct != null
        ? String(editLot.moisture_glaze_pct)
        : "",
    salinity_ppt:
      editLot?.salinity_ppt != null ? String(editLot.salinity_ppt) : "",
    quarantine_cert_no: editLot?.quarantine_cert_no ?? "",
    harvest_date: editLot?.harvest_date
      ? editLot.harvest_date.split("T")[0]
      : "",
    origin: editLot?.origin ?? "",
    description: editLot?.description ?? "",
    export_certification: editLot?.export_certification ?? "ASC",
  });
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStatusText, setSubmitStatusText] = useState("");
  const [submitError, setSubmitError] = useState("");
  const [isAiPreviewing, setIsAiPreviewing] = useState(false);
  const [aiPreviewResult, setAiPreviewResult] = useState(null);
  const [aiPreviewError, setAiPreviewError] = useState("");

  const handleRun3StageAiPreview = async () => {
    if (files.length === 0) {
      setAiPreviewError("Vui lòng chọn ít nhất 1 ảnh hoặc video tôm trước khi chạy AI.");
      return;
    }
    setIsAiPreviewing(true);
    setAiPreviewError("");
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append("files", f));
      if (form.quantity && Number(form.quantity) > 0 && form.unit === "kg") {
        fd.append("weight_kg", String(Number(form.quantity)));
      }
      fd.append("unit", form.unit || "kg");
      fd.append("export_certification", form.export_certification || "");
      fd.append("incoterm", form.incoterm || "");
      fd.append("seller_margin_pct", String(Number(form.seller_margin_pct || 8)));

      const res = await previewClassifyCountAndPrice(fd);
      const aiRes =
        res.data?.data?.aiResult ??
        res.data?.aiResult ??
        res.data?.data ??
        null;
      if (aiRes) {
        setAiPreviewResult(aiRes);
        setForm((prev) => {
          const detectedSp = aiRes.predictedSpecies || prev.shrimp_type;
          const isSeed = detectedSp === "Tom-Giong" || aiRes.shrimpStage === "seed";
          const nextUnit = isSeed
            ? prev.unit === "con" || prev.unit === "vạn con"
              ? prev.unit
              : "vạn con"
            : prev.unit === "con" || prev.unit === "vạn con"
              ? "kg"
              : prev.unit;
          let suggested = Number(
            aiRes.marketPricing?.suggestedFinalUnitPrice ||
              aiRes.suggestedUnitPrice ||
              0,
          );
          if (
            isSeed &&
            nextUnit === "vạn con" &&
            aiRes.marketPricing?.lotUnit === "con"
          ) {
            suggested = suggested * 10000;
          }
          return {
            ...prev,
            shrimp_type: detectedSp,
            unit: nextUnit,
            price:
              prev.currency === "VND" && suggested > 0
                ? String(Math.round(suggested))
                : prev.price,
          };
        });
      }
    } catch (err) {
      setAiPreviewError(
        err.response?.data?.message ||
          "Không thể chạy Chuỗi 3 AI lúc này. Hệ thống sẽ tự phân tích khi đăng lô.",
      );
    } finally {
      setIsAiPreviewing(false);
    }
  };

  const priceInputRef = useRef(null);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => {
      const next = { ...previous, [name]: value };
      if (name === "shrimp_type") {
        if (
          value === "Tom-Giong" &&
          previous.unit !== "con" &&
          previous.unit !== "vạn con"
        ) {
          next.unit = "vạn con";
        } else if (
          value !== "Tom-Giong" &&
          (previous.unit === "con" || previous.unit === "vạn con")
        ) {
          next.unit = "kg";
        }
      }
      return next;
    });
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handlePriceChange = (event) => {
    const input = event.target;
    const rawVal = input.value;
    const oldCursor = input.selectionStart ?? rawVal.length;
    const commasBeforeOld = (rawVal.slice(0, oldCursor).match(/,/g) || [])
      .length;

    let cleanVal = rawVal.replace(/,/g, "").replace(/[^0-9.]/g, "");
    const parts = cleanVal.split(".");
    if (parts.length > 2) {
      cleanVal = parts[0] + "." + parts.slice(1).join("");
    }

    const formatted = formatWithCommas(cleanVal);
    setForm((prev) => ({ ...prev, price: cleanVal }));
    if (errors.price) setErrors((prev) => ({ ...prev, price: "" }));

    requestAnimationFrame(() => {
      if (priceInputRef.current) {
        const commasBeforeNew = (
          formatted.slice(0, oldCursor).match(/,/g) || []
        ).length;
        const newCursor = oldCursor + (commasBeforeNew - commasBeforeOld);
        const safePos = Math.max(0, Math.min(newCursor, formatted.length));
        priceInputRef.current.setSelectionRange(safePos, safePos);
      }
    });
  };

  const validateStep1 = () => {
    if (!editLot && files.length === 0) {
      setErrors({
        files: "Vui lòng chọn ít nhất 1 hình ảnh hoặc video tôm để AI phân tích.",
      });
      return false;
    }
    setErrors({});
    return true;
  };

  const validateStep2 = () => {
    const nextErrors = {};
    if (!form.title.trim()) nextErrors.title = "Vui lòng nhập tiêu đề lô hàng.";
    if (!form.quantity || Number(form.quantity) <= 0)
      nextErrors.quantity = "Sản lượng phải là số lớn hơn 0.";
    if (!form.price || Number(form.price) <= 0)
      nextErrors.price = "Đơn giá đề xuất phải là số lớn hơn 0.";
    if (!form.harvest_date)
      nextErrors.harvest_date = "Vui lòng chọn ngày thu hoạch.";
    if (!form.description.trim())
      nextErrors.description = "Vui lòng mô tả quy trình nuôi.";
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  /* ===== SUBMIT (REAL API + METAMASK ON-CHAIN ANCHOR) ===== */
  const handleSubmit = async () => {
    setSubmitError("");
    setIsSubmitting(true);

    try {
      // Trường hợp chỉnh sửa lô hàng hiện có (PUT /api/lots/:id)
      if (editLot?.id) {
        setSubmitStatusText("Đang cập nhật thông tin lô hàng...");
        await updateLot(editLot.id, {
          title: form.title.trim(),
          shrimp_type: form.shrimp_type,
          unit: form.unit,
          currency: form.currency,
          origin: form.origin.trim() || form.province.trim() || undefined,
          harvest_date: form.harvest_date || undefined,
          price: Number(form.price),
          pricing_mode: form.pricing_mode,
          seller_margin_pct:
            form.seller_margin_pct !== "" ? Number(form.seller_margin_pct) : 8,
          quantity: Number(form.quantity),
          min_order_quantity:
            form.min_order_quantity !== ""
              ? Number(form.min_order_quantity)
              : null,
          vat_percent:
            form.vat_percent !== "" ? Number(form.vat_percent) : 0,
          batch_code: form.batch_code.trim(),
          pond_code: form.pond_code.trim(),
          province: form.province.trim(),
          incoterm: form.incoterm,
          packaging_spec: form.packaging_spec.trim(),
          cold_chain_temp: form.cold_chain_temp.trim(),
          moisture_glaze_pct:
            form.moisture_glaze_pct !== ""
              ? Number(form.moisture_glaze_pct)
              : null,
          salinity_ppt:
            form.salinity_ppt !== "" ? Number(form.salinity_ppt) : null,
          quarantine_cert_no: form.quarantine_cert_no.trim(),
          description: form.description.trim(),
          export_certification: form.export_certification,
        });
        navigate("/sell/manage", {
          state: { updatedLotId: editLot.id },
          replace: true,
        });
        return;
      }

      // 1. Gửi multipart/form-data lên POST /api/lots (IPFS + AI phân tích)
      setSubmitStatusText(
        "Đang tải Media & Chứng nhận lên IPFS và chạy phân tích AI...",
      );
      const formData = new FormData();
      files.forEach((file) => formData.append("files", file));
      if (certificateFile) {
        formData.append("certificate", certificateFile);
      }

      const submitData = {
        title: form.title.trim(),
        shrimp_type: form.shrimp_type,
        shrimp_stage: form.shrimp_type === "Tom-Giong" ? "seed" : "commercial",
        batch_code: form.batch_code.trim(),
        pond_code: form.pond_code.trim(),
        province: form.province.trim(),
        quantity: String(Number(form.quantity)),
        min_order_quantity: form.min_order_quantity,
        unit: form.unit,
        price: String(Number(form.price)),
        currency: form.currency,
        pricing_mode: form.pricing_mode,
        seller_margin_pct: String(Number(form.seller_margin_pct || 8)),
        vat_percent: form.vat_percent,
        incoterm: form.incoterm,
        packaging_spec: form.packaging_spec.trim(),
        cold_chain_temp: form.cold_chain_temp.trim(),
        moisture_glaze_pct: form.moisture_glaze_pct,
        salinity_ppt: form.salinity_ppt,
        quarantine_cert_no: form.quarantine_cert_no.trim(),
        harvest_date: form.harvest_date,
        origin: form.origin.trim() || form.province.trim() || "Việt Nam",
        description: form.description.trim(),
        export_certification: form.export_certification,
      };

      Object.entries(submitData).forEach(([key, value]) => {
        if (value !== "") formData.append(key, value);
      });

      const response = await createLot(formData);
      const rootPayload =
        response?.data?.data?.result ??
        response?.data?.result ??
        response?.data?.data ??
        response?.data;

      const createdLot =
        rootPayload?.lot?.lot ?? rootPayload?.lot ?? rootPayload;
      const createdLotId = createdLot?.id;

      if (!createdLotId) {
        throw new Error(
          "Máy chủ không trả về mã lô hàng hợp lệ. Vui lòng thử lại.",
        );
      }

      const metadataCid =
        rootPayload?.ipfsMetadata?.cid ||
        createdLot?.ipfs_metadata?.cid ||
        createdLot?.certificate_cid ||
        `lot-${createdLotId}-${createdLot?.lote_code || "proof"}`;

      // 2. Ký giao dịch MetaMask createLot(lotId, metadataCid) để neo Proof of Origin
      let txInfo = null;
      let chainWarning = "";
      try {
        setSubmitStatusText(
          isMockMode
            ? "Đang ghi nhận Proof of Origin (Chế độ Demo Contract)..."
            : "Vui lòng xác nhận chữ ký trên ví MetaMask để neo Proof of Origin...",
        );
        txInfo = await createLotListing(createdLotId, metadataCid);

        if (txInfo?.hash) {
          setSubmitStatusText("Đang đồng bộ Transaction Hash với Backend...");
          await recordLotBlockchain(createdLotId, {
            txHash: txInfo.hash,
            blockNumber: txInfo.blockNumber || 0,
            network: txInfo.network || (isMockMode ? "mock" : "sepolia"),
            contractAddress,
            metadataCid,
          });
        }
      } catch (chainErr) {
        // Lô hàng đã được lưu vào DB & IPFS thành công; ghi nhận cảnh báo để Farmer ký lại ở trang Quản lý
        chainWarning =
          chainErr?.message ||
          "Chưa hoàn tất ký xác thực trên MetaMask. Bạn có thể ký lại tại trang Quản lý lô hàng.";
      }

      navigate(`/sell/listing/${createdLotId}`, {
        state: {
          newLotId: createdLotId,
          title: form.title,
          justCreated: true,
          txHash: txInfo?.hash || null,
          isMockTx: Boolean(txInfo?.isMock),
          chainWarning,
          media: files.map((f) => ({
            name: f.name,
            type: f.type,
            size: f.size,
          })),
        },
        replace: true,
      });
    } catch (error) {
      const errMsg =
        error?.response?.data?.message ||
        error?.response?.data?.detail ||
        error?.message ||
        "Không thể đăng lô hàng lên máy chủ. Vui lòng kiểm tra kết nối Backend / AI Service.";
      setSubmitError(errMsg);
    } finally {
      setIsSubmitting(false);
      setSubmitStatusText("");
    }
  };

  const inputClass = (field) =>
    `w-full rounded-xl border px-4 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:ring-3 focus:ring-sky-100 ${
      errors[field]
        ? "border-red-300 bg-red-50 focus:border-red-400"
        : "border-slate-200 bg-white focus:border-sky-400"
    }`;

  return (
    <main
      className="min-h-screen pb-16"
      style={{ background: "var(--surface-base)" }}
    >
      <div className="mx-auto max-w-2xl px-5 py-10 sm:px-6">
        {/* Header + Smart Contract Mode Badge */}
        <div className="mb-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
                isMockMode
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
              }`}
            >
              <CubeTransparentIcon className="h-3.5 w-3.5" />
              {networkLabel}
            </span>
          </div>

          {editLot ? (
            <>
              <div className="mb-3 flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-2.5">
                <PencilSquareIcon className="h-4 w-4 shrink-0 text-sky-600" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold text-sky-800">
                    Đang chỉnh sửa lô hàng
                  </p>
                  <p className="truncate font-mono text-[11px] text-sky-600">
                    {editLot.lote_code ?? `LOT-${editLot.id}`} · {editLot.title}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate("/sell/manage")}
                  className="shrink-0 rounded-lg px-3 py-1 text-xs font-medium text-sky-600 transition hover:bg-sky-100"
                >
                  Hủy
                </button>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Cập nhật thông tin lô hàng
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Chỉnh sửa giá bán, sản lượng, mô tả hoặc chứng nhận xuất khẩu.
              </p>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                Đăng bán lô hàng thủy sản mới
              </h1>
              <p className="mt-1 text-sm text-slate-500">
                Tải video/ảnh thực tế và chứng nhận xuất khẩu PDF để lưu trữ
                IPFS, phân tích AI tự động và ký xác thực nguồn gốc lên
                Blockchain.
              </p>
            </>
          )}
        </div>

        <StepBar currentStep={step} />

        {/* Card container */}
        <div className="rounded-[var(--radius-xl)] border border-slate-200 bg-white p-6 shadow-[var(--shadow-raised)] sm:p-8">
          {/* ===== STEP 1: UPLOAD MEDIA + PDF CERTIFICATE ===== */}
          {step === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <CloudArrowUpIcon className="h-5 w-5 text-sky-600" />
                  1. Tải lên hình ảnh và video lô tôm
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Video hoặc ảnh mẫu sẽ được mô hình YOLO11s + ByteTrack đếm số
                  lượng, tính size con/kg và đánh giá độ đồng đều kích cỡ.
                </p>
              </div>

              <MediaDropzone files={files} onChange={setFiles} />

              {errors.files && (
                <p className="text-sm font-medium text-red-500">
                  {errors.files}
                </p>
              )}

              {/* Chuỗi 3 AI: Phân loại 8 loài tôm VN -> Đếm -> Gán giá thị trường 05:00 sáng */}
              {files.length > 0 && (
                <div className="border-t border-b border-sky-100 py-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="text-xs font-bold uppercase tracking-wider text-sky-700">
                        Chuỗi 3 AI Tự Động (8 Loài Tôm Việt Nam)
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Bước 1: Phân loại loài (YOLO11-cls) → Bước 2: Đếm &amp; Đo cỡ (YOLO11s-V7) → Bước 3: Gán giá thị trường 05:00 sáng.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleRun3StageAiPreview}
                      disabled={isAiPreviewing}
                      className="shrink-0 rounded-xl bg-sky-700 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-sky-800 disabled:opacity-60"
                    >
                      {isAiPreviewing
                        ? "Đang phân loại, đếm & tính giá..."
                        : "Phân loại → Đếm → Gán giá ngay"}
                    </button>
                  </div>

                  {aiPreviewError && (
                    <p className="mt-2 text-xs font-medium text-amber-700">
                      {aiPreviewError}
                    </p>
                  )}

                  {aiPreviewResult && (
                    <div className="mt-3 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3 text-xs sm:grid-cols-3">
                      <div>
                        <span className="text-slate-400">1. Loài nhận diện:</span>
                        <p className="mt-0.5 font-bold text-slate-900">
                          {aiPreviewResult.predictedSpeciesLabel ||
                            aiPreviewResult.predictedSpecies}
                        </p>
                        {aiPreviewResult.speciesConfidence != null && (
                          <span className="font-mono text-[11px] text-teal-700">
                            Độ tin cậy {(Number(aiPreviewResult.speciesConfidence) * 100).toFixed(1)}%
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="text-slate-400">2. Đếm &amp; Kích cỡ:</span>
                        <p className="mt-0.5 font-bold text-slate-900">
                          {aiPreviewResult.shrimpCount} cá thể ·{" "}
                          {aiPreviewResult.shrimpStage === "seed"
                            ? `${aiPreviewResult.averageSizeMm} mm`
                            : `${aiPreviewResult.sizePerKg} con/kg`}
                        </p>
                        <span className="font-mono text-[11px] text-slate-500">
                          Đồng đều {aiPreviewResult.uniformityPercent}%
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400">
                          3. Đơn giá gán tự động:
                        </span>
                        <p className="mt-0.5 font-mono font-bold text-sky-800">
                          {formatWithCommas(form.price)} VND/{form.unit}
                        </p>
                        {aiPreviewResult.marketPricing && (
                          <span className="text-[11px] text-emerald-700">
                            Giá sàn 5h sáng:{" "}
                            {formatWithCommas(
                              aiPreviewResult.marketPricing.rawMarketPriceVnd,
                            )}
                            đ/{aiPreviewResult.marketPricing.rawMarketUnit} (+
                            {aiPreviewResult.marketPricing.totalMultiplierPct}%)
                          </span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Export Certificate PDF Section */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-start gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 border border-emerald-100">
                      <DocumentCheckIcon className="h-5 w-5" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Chứng nhận Xuất khẩu PDF (Tùy chọn khuyến nghị)
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        Đính kèm file chứng chỉ HACCP, FDA, ASC, BAP, GlobalG.A.P
                        hoặc VietGAP để lưu lên IPFS cho người mua đối chiếu.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    id="sell-open-cert-modal"
                    onClick={() => setIsCertModalOpen(true)}
                    className="shrink-0 rounded-xl border border-sky-200 bg-white px-3.5 py-2 text-xs font-semibold text-sky-700 shadow-sm transition hover:bg-sky-50"
                  >
                    {certificateFile
                      ? "Đổi file PDF khác"
                      : "+ Tải lên PDF chứng nhận"}
                  </button>
                </div>

                {certificateFile && (
                  <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="shrink-0 rounded-md bg-red-50 border border-red-200 px-2 py-0.5 text-[10px] font-bold text-red-600">
                        PDF
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-slate-800">
                          {certificateFile.name}
                        </p>
                        <p className="font-mono text-[10px] text-slate-400">
                          {(certificateFile.size / 1024 / 1024).toFixed(2)} MB •
                          Sẵn sàng ghim lên IPFS
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCertificateFile(null)}
                      className="rounded-lg p-1 text-slate-400 transition hover:bg-red-50 hover:text-red-500"
                      title="Xóa chứng nhận PDF"
                    >
                      <TrashIcon className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex justify-end border-t border-slate-100 pt-3">
                <button
                  type="button"
                  id="sell-step1-next"
                  onClick={() => validateStep1() && setStep(2)}
                  className="btn-primary"
                >
                  Tiếp theo
                  <ArrowRightIcon className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* ===== STEP 2: FORM INFO ===== */}
          {step === 2 && (
            <div className="space-y-5">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <DocumentTextIcon className="h-5 w-5 text-sky-600" />
                  Thông tin chi tiết lô hàng
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Điền đầy đủ thông tin để người mua và mô hình AI định cỡ chính
                  xác giá trị lô tôm.
                </p>
              </div>

              {/* Title */}
              <div>
                <label
                  htmlFor="sell-title"
                  className="mb-1.5 block text-sm font-semibold text-slate-700"
                >
                  Tiêu đề lô hàng <span className="text-red-500">*</span>
                </label>
                <input
                  id="sell-title"
                  type="text"
                  name="title"
                  value={form.title}
                  onChange={handleChange}
                  placeholder="Ví dụ: Lô Tôm Sú Sinh Thái Cần Giờ - Size 40 con/kg"
                  className={inputClass("title")}
                />
                <FieldError message={errors.title} />
              </div>

              {/* Shrimp type + Origin */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="sell-shrimp-type"
                    className="mb-1.5 block text-sm font-semibold text-slate-700"
                  >
                    Loài thủy sản
                  </label>
                  <select
                    id="sell-shrimp-type"
                    name="shrimp_type"
                    value={form.shrimp_type}
                    onChange={handleChange}
                    className={inputClass("shrimp_type")}
                  >
                    {SHRIMP_TYPES.map((type) => (
                      <option key={type.value} value={type.value}>
                        {type.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="sell-origin"
                    className="mb-1.5 block text-sm font-semibold text-slate-700"
                  >
                    Vùng nuôi / Xuất xứ
                  </label>
                  <input
                    id="sell-origin"
                    type="text"
                    name="origin"
                    value={form.origin}
                    onChange={handleChange}
                    placeholder="Ví dụ: Bến Tre, Bạc Liêu, Cà Mau..."
                    className={inputClass("origin")}
                  />
                </div>
              </div>

              {/* Quantity + Price */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="sell-quantity"
                    className="mb-1.5 block text-sm font-semibold text-slate-700"
                  >
                    Sản lượng <span className="text-red-500">*</span>
                  </label>
                  <div className="flex">
                    <input
                      id="sell-quantity"
                      type="number"
                      name="quantity"
                      value={form.quantity}
                      onChange={handleChange}
                      min="0.1"
                      step="any"
                      placeholder="1000"
                      className={`flex-1 rounded-l-xl rounded-r-none border-r-0 px-4 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:ring-3 focus:ring-sky-100 ${
                        errors.quantity
                          ? "border border-red-300 bg-red-50 focus:border-red-400"
                          : "border border-slate-200 bg-white focus:border-sky-400"
                      }`}
                    />
                    <select
                      id="sell-unit"
                      name="unit"
                      value={form.unit}
                      onChange={handleChange}
                      className="rounded-l-none rounded-r-xl border border-l-0 border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-600 outline-none focus:border-sky-400 focus:ring-3 focus:ring-sky-100"
                    >
                      <option value="kg">kg</option>
                      <option value="tấn">tấn</option>
                      <option value="con">con</option>
                      <option value="vạn con">vạn con</option>
                    </select>
                  </div>
                  <FieldError message={errors.quantity} />
                </div>

                <div>
                  <label
                    htmlFor="sell-price"
                    className="mb-1.5 block text-sm font-semibold text-slate-700"
                  >
                    Đơn giá đề xuất / {form.unit}{" "}
                    <span className="text-red-500">*</span>
                  </label>
                  <div className="flex">
                    <input
                      ref={priceInputRef}
                      id="sell-price"
                      type="text"
                      inputMode="decimal"
                      name="price"
                      value={formatWithCommas(form.price)}
                      onChange={handlePriceChange}
                      placeholder={
                        form.currency === "VND"
                          ? form.unit === "con"
                            ? "140"
                            : form.unit === "vạn con"
                              ? "1,400,000"
                              : "180,000"
                          : "15.5"
                      }
                      className={`flex-1 rounded-l-xl rounded-r-none border-r-0 px-4 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:ring-3 focus:ring-sky-100 ${
                        errors.price
                          ? "border border-red-300 bg-red-50 focus:border-red-400"
                          : "border border-slate-200 bg-white focus:border-sky-400"
                      }`}
                    />
                    <select
                      id="sell-currency"
                      name="currency"
                      value={form.currency}
                      onChange={handleChange}
                      className="rounded-l-none rounded-r-xl border border-l-0 border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-600 outline-none focus:border-sky-400 focus:ring-3 focus:ring-sky-100"
                    >
                      <option value="VND">VND</option>
                      <option value="USDT">USDT</option>
                    </select>
                  </div>
                  {Boolean(form.price && Number(form.price) > 0) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs text-sky-800">
                      <span className="font-medium text-slate-500">Đơn giá:</span>
                      <span className="font-mono font-bold text-sky-700">
                        {formatWithCommas(form.price)} {form.currency} / {form.unit}
                      </span>
                      {Boolean(form.quantity && Number(form.quantity) > 0) && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="font-medium text-slate-500">Tổng:</span>
                          <span className="font-mono font-bold text-emerald-700">
                            ~
                            {formatWithCommas(
                              form.currency === "VND"
                                ? Math.round(
                                    Number(form.price) * Number(form.quantity),
                                  )
                                : (
                                    Number(form.price) * Number(form.quantity)
                                  ).toFixed(2),
                            )}{" "}
                            {form.currency}
                          </span>
                        </>
                      )}
                    </div>
                  )}
                  <FieldError message={errors.price} />
                </div>
              </div>

              {/* Chế độ Neo giá thị trường 05:00 sáng & Biên lợi nhuận thương lái */}
              {form.currency === "VND" && (
                <div className="grid gap-4 border-y border-slate-100 py-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="sell-pricing-mode"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Cơ chế biến động giá hàng ngày (05:00 sáng)
                    </label>
                    <select
                      id="sell-pricing-mode"
                      name="pricing_mode"
                      value={form.pricing_mode}
                      onChange={handleChange}
                      className={inputClass("pricing_mode")}
                    >
                      <option value="MARKET_PEGGED">
                        Tự động biến động theo giá thị trường 05:00 sáng
                      </option>
                      <option value="FIXED">
                        Khóa giá cố định (không đổi theo ngày)
                      </option>
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="sell-margin-pct"
                      className="mb-1.5 block text-xs font-semibold text-slate-700"
                    >
                      Biên lợi nhuận thương mại của Trại / Thương lái (%)
                    </label>
                    <input
                      id="sell-margin-pct"
                      type="number"
                      name="seller_margin_pct"
                      min="0"
                      max="50"
                      step="0.5"
                      disabled={form.pricing_mode === "FIXED"}
                      value={form.seller_margin_pct}
                      onChange={handleChange}
                      className={inputClass("seller_margin_pct")}
                    />
                    <p className="mt-1 text-[11px] text-slate-400">
                      Giá bán = Giá sàn AI cào lúc 5h sáng × (1 + Thưởng chứng chỉ/đồng đều + Biên lời %).
                    </p>
                  </div>
                </div>
              )}

              {/* Harvest date + Certification */}
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="sell-harvest-date"
                    className="mb-1.5 block text-sm font-semibold text-slate-700"
                  >
                    Ngày thu hoạch dự kiến <span className="text-red-500">*</span>
                  </label>
                  <input
                    id="sell-harvest-date"
                    type="date"
                    name="harvest_date"
                    value={form.harvest_date}
                    onChange={handleChange}
                    className={inputClass("harvest_date")}
                  />
                  <FieldError message={errors.harvest_date} />
                </div>
                <div>
                  <label
                    htmlFor="sell-certification"
                    className="mb-1.5 block text-sm font-semibold text-slate-700"
                  >
                    Chứng nhận xuất khẩu
                  </label>
                  <select
                    id="sell-certification"
                    name="export_certification"
                    value={form.export_certification}
                    onChange={handleChange}
                    className={inputClass("export_certification")}
                  >
                    {CERTIFICATIONS.map((cert) => (
                      <option key={cert} value={cert}>
                        {cert}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Enterprise B2B Commercial & Traceability Block */}
              <div className="space-y-4 rounded-2xl border border-sky-100 bg-sky-50/45 p-4 sm:p-5">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold uppercase tracking-wider text-sky-800">
                    Thông số Thương mại B2B, Chuỗi lạnh &amp; Truy xuất Ao nuôi
                  </p>
                  <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-sky-700 border border-sky-200">
                    Chuẩn Doanh nghiệp
                  </span>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Mã lô nội bộ (Batch)
                    </label>
                    <input
                      type="text"
                      name="batch_code"
                      value={form.batch_code}
                      onChange={handleChange}
                      placeholder="VD: BL-2026-B08"
                      className={inputClass("batch_code")}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Mã ao / Bể ương xuất
                    </label>
                    <input
                      type="text"
                      name="pond_code"
                      value={form.pond_code}
                      onChange={handleChange}
                      placeholder="VD: AO-RAS-04"
                      className={inputClass("pond_code")}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Tỉnh / Thành vùng nuôi
                    </label>
                    <input
                      type="text"
                      name="province"
                      value={form.province}
                      onChange={handleChange}
                      placeholder="VD: Bạc Liêu / Cà Mau"
                      className={inputClass("province")}
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      SL đặt tối thiểu (MOQ - {form.unit})
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      name="min_order_quantity"
                      value={form.min_order_quantity}
                      onChange={handleChange}
                      placeholder="VD: 100"
                      className={inputClass("min_order_quantity")}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Thuế suất VAT (%)
                    </label>
                    <select
                      name="vat_percent"
                      value={form.vat_percent}
                      onChange={handleChange}
                      className={inputClass("vat_percent")}
                    >
                      <option value="0">0% (Xuất khẩu / Sơ chế)</option>
                      <option value="5">5% (Thủy sản B2B nội địa)</option>
                      <option value="8">8% (Chế biến ưu đãi)</option>
                      <option value="10">10% (Tiêu chuẩn)</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Điều kiện giao hàng (Incoterm)
                    </label>
                    <select
                      name="incoterm"
                      value={form.incoterm}
                      onChange={handleChange}
                      className={inputClass("incoterm")}
                    >
                      {INCOTERM_OPTIONS.map((inc) => (
                        <option key={inc} value={inc}>
                          {inc}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Quy cách đóng gói B2B
                    </label>
                    <input
                      type="text"
                      name="packaging_spec"
                      value={form.packaging_spec}
                      onChange={handleChange}
                      placeholder={
                        form.shrimp_type === "Tom-Giong"
                          ? "VD: Túi PE 2 lớp bơm oxy tinh khiết (2.000 PL/túi)"
                          : "VD: Thùng xốp cách nhiệt 20kg / IQF Carton 10x1kg"
                      }
                      className={inputClass("packaging_spec")}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Chuỗi nhiệt độ bảo quản / vận chuyển
                    </label>
                    <input
                      type="text"
                      name="cold_chain_temp"
                      value={form.cold_chain_temp}
                      onChange={handleChange}
                      placeholder={
                        form.shrimp_type === "Tom-Giong"
                          ? "VD: 26°C - 28°C (Xe lạnh chuyên dụng trại giống)"
                          : "VD: Ướp đá vảy 0°C - 2°C / Kho lạnh IQF -18°C"
                      }
                      className={inputClass("cold_chain_temp")}
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  {form.shrimp_type === "Tom-Giong" ? (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Độ mặn thuần dưỡng (‰)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="45"
                        name="salinity_ppt"
                        value={form.salinity_ppt}
                        onChange={handleChange}
                        placeholder="VD: 15"
                        className={inputClass("salinity_ppt")}
                      />
                    </div>
                  ) : (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">
                        Tỷ lệ mạ băng / Độ ẩm (%)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="50"
                        name="moisture_glaze_pct"
                        value={form.moisture_glaze_pct}
                        onChange={handleChange}
                        placeholder="VD: 10"
                        className={inputClass("moisture_glaze_pct")}
                      />
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">
                      Số giấy chứng nhận kiểm dịch thủy sản
                    </label>
                    <input
                      type="text"
                      name="quarantine_cert_no"
                      value={form.quarantine_cert_no}
                      onChange={handleChange}
                      placeholder="VD: KDTS-2026-CM-04192"
                      className={inputClass("quarantine_cert_no")}
                    />
                  </div>
                </div>
              </div>

              {/* Quick attach certificate in step 2 as well */}
              {!editLot && (
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs">
                  <div className="min-w-0">
                    <span className="font-semibold text-slate-700">
                      Tài liệu chứng nhận PDF:{" "}
                    </span>
                    <span className="text-slate-500">
                      {certificateFile
                        ? certificateFile.name
                        : "Chưa đính kèm file PDF"}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsCertModalOpen(true)}
                    className="shrink-0 font-semibold text-sky-600 hover:text-sky-800"
                  >
                    {certificateFile ? "Đổi PDF" : "+ Đính kèm PDF"}
                  </button>
                </div>
              )}

              {/* Description */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="sell-description"
                    className="block text-sm font-semibold text-slate-700"
                  >
                    Mô tả quy trình nuôi <span className="text-red-500">*</span>
                  </label>
                  <span className="font-mono text-[11px] text-slate-400">
                    {form.description.length}/1000
                  </span>
                </div>
                <textarea
                  id="sell-description"
                  name="description"
                  rows={4}
                  maxLength={1000}
                  value={form.description}
                  onChange={handleChange}
                  placeholder="Mô tả chi tiết: nguồn nước, mật độ nuôi, công nghệ xử lý vi sinh, cam kết không dư lượng kháng sinh..."
                  className={`${inputClass("description")} resize-none`}
                />
                <FieldError message={errors.description} />
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                {!editLot ? (
                  <button
                    type="button"
                    id="sell-step2-back"
                    onClick={() => setStep(1)}
                    className="btn-ghost"
                  >
                    <ArrowLeftIcon className="h-4 w-4" />
                    Quay lại
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => navigate("/sell/manage")}
                    className="btn-ghost"
                  >
                    <ArrowLeftIcon className="h-4 w-4" />
                    Hủy chỉnh sửa
                  </button>
                )}

                <button
                  type="button"
                  id="sell-step2-next"
                  onClick={() => validateStep2() && setStep(3)}
                  className="btn-primary"
                >
                  Xem lại &amp; Xác nhận
                  <ArrowRightIcon className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* ===== STEP 3: REVIEW & SIGN ON-CHAIN ===== */}
          {step === 3 && (
            <div className="space-y-5">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <ShieldCheckIcon className="h-5 w-5 text-sky-600" />
                  Xác nhận thông tin &amp; Ký Proof of Origin
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Hệ thống sẽ tải Media + PDF lên IPFS, chạy AI kiểm định kích cỡ
                  và mở MetaMask để bạn ký giao dịch{" "}
                  <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">
                    createLot(lotId, metadataCid)
                  </code>
                  .
                </p>
              </div>

              {/* Summary */}
              <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-slate-50">
                {[
                  { label: "Tiêu đề", value: form.title },
                  {
                    label: "Loài thủy sản",
                    value: SHRIMP_TYPES.find(
                      (t) => t.value === form.shrimp_type,
                    )?.label,
                  },
                  {
                    label: "Sản lượng",
                    value: `${Number(form.quantity).toLocaleString("vi-VN")} ${form.unit}`,
                  },
                  {
                    label: "Đơn giá",
                    value: `${formatWithCommas(form.price)} ${form.currency} / ${form.unit}`,
                  },
                  {
                    label: "Tổng giá trị dự kiến",
                    value: `~${formatWithCommas(
                      form.currency === "VND"
                        ? Math.round(Number(form.price) * Number(form.quantity))
                        : (Number(form.price) * Number(form.quantity)).toFixed(2),
                    )} ${form.currency}`,
                  },
                  { label: "Ngày thu hoạch", value: form.harvest_date },
                  { label: "Vùng nuôi", value: form.origin || form.province || "Việt Nam" },
                  form.batch_code && {
                    label: "Mã lô / Mã ao nuôi",
                    value: `${form.batch_code}${form.pond_code ? ` • ${form.pond_code}` : ""}`,
                  },
                  form.min_order_quantity && {
                    label: "Đặt tối thiểu (MOQ)",
                    value: `${Number(form.min_order_quantity).toLocaleString("vi-VN")} ${form.unit}`,
                  },
                  {
                    label: "Điều kiện giao & VAT",
                    value: `${form.incoterm} • VAT ${form.vat_percent || 0}%`,
                  },
                  form.packaging_spec && {
                    label: "Quy cách đóng gói",
                    value: form.packaging_spec,
                  },
                  form.cold_chain_temp && {
                    label: "Bảo quản lạnh",
                    value: form.cold_chain_temp,
                  },
                  {
                    label: "Chứng nhận xuất khẩu",
                    value: form.export_certification,
                  },
                  !editLot && {
                    label: "Chứng chỉ PDF đính kèm",
                    value: certificateFile
                      ? certificateFile.name
                      : "Không đính kèm",
                  },
                  !editLot && {
                    label: "Số file hình ảnh/video",
                    value: `${files.length} file`,
                  },
                ]
                  .filter(Boolean)
                  .map(({ label, value }) => (
                    <div
                      key={label}
                      className="flex items-center justify-between gap-4 px-4 py-3"
                    >
                      <span className="text-xs text-slate-500">{label}</span>
                      <span className="text-right text-sm font-semibold text-slate-900">
                        {value}
                      </span>
                    </div>
                  ))}
              </div>

              {isSubmitting && submitStatusText && (
                <div className="flex items-center gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs font-medium text-sky-800">
                  <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-sky-300 border-t-sky-700" />
                  <span>{submitStatusText}</span>
                </div>
              )}

              {submitError && (
                <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
                  <XMarkIcon className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                  <span>{submitError}</span>
                </div>
              )}

              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <button
                  type="button"
                  id="sell-step3-back"
                  onClick={() => setStep(2)}
                  disabled={isSubmitting}
                  className="btn-ghost"
                >
                  <ArrowLeftIcon className="h-4 w-4" />
                  Chỉnh sửa
                </button>
                <button
                  type="button"
                  id="sell-step3-submit"
                  onClick={handleSubmit}
                  disabled={isSubmitting}
                  className="btn-primary px-6 py-3"
                >
                  {isSubmitting ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                      Đang xử lý...
                    </>
                  ) : editLot ? (
                    <>
                      <CheckCircleIcon className="h-5 w-5" />
                      Lưu cập nhật
                    </>
                  ) : (
                    <>
                      <ShieldCheckIcon className="h-5 w-5" />
                      Đăng bán &amp; Ký On-chain
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <CertificateUploadModal
        isOpen={isCertModalOpen}
        onClose={() => setIsCertModalOpen(false)}
        onConfirm={(selectedPdf) => setCertificateFile(selectedPdf)}
      />
    </main>
  );
};

export default SellPage;
