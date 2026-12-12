// src/pages/FarmerLotsPage.jsx
// Trang quản lý lô hàng dành riêng cho Farmer
// Hỗ trợ xem kết quả định cỡ AI, ký xác thực Proof of Origin lên Smart Contract và mở link Etherscan.

import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowRightIcon,
  ArrowTopRightOnSquareIcon,
  CheckBadgeIcon,
  ClockIcon,
  CubeTransparentIcon,
  ExclamationTriangleIcon,
  MapPinIcon,
  PlusIcon,
  ShieldCheckIcon,
  SparklesIcon,
  UserCircleIcon,
} from "@heroicons/react/24/outline";
import { getLots, recordLotBlockchain } from "../api/lot.api";
import { useAuth } from "../hooks/useAuth";
import { useContract } from "../hooks/useContract";
import {
  formatAddress,
  formatConfidencePct,
  formatDate,
  formatTxHash,
  getEtherscanTxUrl,
  getLotImageUrl,
} from "../utils/format";
import { VIETNAM_SHRIMP_LABELS } from "../constants/vietnamShrimpSpecies";

const fallbackImage =
  "https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=800&q=80";

const ANALYZING_STATUSES = new Set(["PENDING", "PROCESSING"]);

const isAnalyzing = (lot) => ANALYZING_STATUSES.has(lot.status);
const isDraft = (lot) => lot.status === "DRAFT";

const LOT_STATUS_BADGE = {
  DRAFT: { label: "Nháp / Chờ mở bán", cls: "bg-slate-600/90" },
  AI_ANALYZED: { label: "AI đã phân tích", cls: "bg-indigo-600/90" },
  LOCKED: { label: "Đang khóa", cls: "bg-amber-600/90" },
  HIDDEN: { label: "Đã ẩn (Admin)", cls: "bg-rose-600/90" },
  LISTED: { label: "Đang mở bán", cls: "bg-sky-600/90" },
  ACTIVE: { label: "Đang mở bán", cls: "bg-sky-600/90" },
  SOLD: { label: "Hết hàng", cls: "bg-red-600/90" },
  COMPLETED: { label: "Hoàn thành", cls: "bg-emerald-600/90" },
  PENDING: { label: "Chờ xử lý", cls: "bg-orange-500/90" },
  PROCESSING: { label: "Đang xử lý", cls: "bg-indigo-500/90" },
};

const SHRIMP_TYPE_LABELS = VIETNAM_SHRIMP_LABELS;

const formatNumber = (v) => Number(v || 0).toLocaleString("vi-VN");

const IndeterminateBar = () => (
  <div className="relative h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
    <div
      className="absolute inset-y-0 left-0 w-1/2 rounded-full bg-sky-500"
      style={{ animation: "shimmerProgress 1.5s ease-in-out infinite" }}
    />
    <style>{`
      @keyframes shimmerProgress {
        0% { transform: translateX(-100%) scaleX(0.4); }
        50% { transform: translateX(60%) scaleX(1); }
        100% { transform: translateX(200%) scaleX(0.4); }
      }
    `}</style>
  </div>
);

const LotCard = ({
  lot,
  isNew = false,
  signingId,
  chainId,
  onAnchorOnChain,
  onEdit,
  onCardClick,
}) => {
  const analyzing = isAnalyzing(lot);
  const draft = isDraft(lot);
  const image = getLotImageUrl(lot, fallbackImage);

  const bcRecord = Array.isArray(lot.blockchain_records)
    ? lot.blockchain_records[0]
    : lot.blockchain_records;
  const txHash = bcRecord?.tx_hash || bcRecord?.metadate_hash || lot.tx_hash || "";
  const isConfirmedOnChain =
    bcRecord?.status === "CONFIRMED" || Boolean(txHash && txHash.startsWith("0x"));
  const etherscanUrl = getEtherscanTxUrl(txHash, chainId);

  const ai = lot.ai_analysis;
  const aiRaw = ai?.ai_result?.aggregated || ai?.ai_result || {};
  const isSeedShrimp =
    aiRaw?.shrimpStage === "seed" ||
    lot.shrimp_type === "Tom-Giong" ||
    lot.unit === "con" ||
    lot.unit === "vạn con";
  const gradeLabel =
    ai?.quality_grade ||
    aiRaw?.grade ||
    (isSeedShrimp ? "Tôm Giống đã kiểm định" : "Đã kiểm định kích cỡ");
  const isMixedSize = /xô|lẫn|không đều/i.test(gradeLabel);
  const avgMm =
    aiRaw?.averageSizeMm ??
    (ai?.average_size ? Number(ai.average_size) * 10 : null);

  return (
    <article
      className={`group relative flex flex-col justify-between overflow-hidden rounded-[var(--radius-xl)] border transition-all duration-300 ${analyzing
        ? "border-slate-300 bg-slate-50/85 opacity-70 saturate-[0.65] shadow-sm"
        : "border-slate-200 bg-white opacity-100 shadow-[var(--shadow-card)] hover:-translate-y-1 hover:border-sky-300 hover:shadow-[var(--shadow-raised)]"
        }`}
    >
      {/* Top badges */}
      <div className="pointer-events-none absolute left-3 right-3 top-3 z-20 flex items-center justify-between gap-2">
        {isNew ? (
          <span className="inline-flex items-center gap-1 rounded-full border border-sky-300 bg-sky-600 px-2.5 py-0.5 text-[10px] font-bold text-white shadow-sm">
            <SparklesIcon className="h-3 w-3" />
            Vừa đăng
          </span>
        ) : (
          <span className="font-mono text-[10px] font-semibold text-white/90 drop-shadow">
            {lot.lote_code || `LOT-${lot.id}`}
          </span>
        )}

        <div className="flex items-center gap-1.5">
          {!analyzing && ai && (
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-600/95 px-2 py-0.5 text-[10px] font-bold text-white shadow-sm backdrop-blur">
              <CheckBadgeIcon className="h-3 w-3" />
              AI {formatConfidencePct(ai.confidence ?? aiRaw.averageDetectionConfidence)}
            </span>
          )}
          {LOT_STATUS_BADGE[lot.status] && (
            <span
              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold text-white shadow-sm ${LOT_STATUS_BADGE[lot.status].cls}`}
            >
              {LOT_STATUS_BADGE[lot.status].label}
            </span>
          )}
        </div>
      </div>

      {/* Clickable image + summary */}
      <div
        role={!analyzing ? "button" : undefined}
        tabIndex={!analyzing ? 0 : undefined}
        onClick={!analyzing ? () => onCardClick?.(lot.id) : undefined}
        onKeyDown={
          !analyzing
            ? (e) => e.key === "Enter" && onCardClick?.(lot.id)
            : undefined
        }
        className={!analyzing ? "cursor-pointer" : ""}
      >
        <div className="relative aspect-[1.45] overflow-hidden bg-slate-100">
          <img
            src={image}
            alt={lot.title}
            className={`h-full w-full object-cover transition-all duration-500 ${analyzing ? "blur-[0.5px]" : "group-hover:scale-[1.03]"
              }`}
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = fallbackImage;
            }}
          />
          {analyzing && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/45 p-4 text-center backdrop-blur-[2px]">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/90 text-sky-600 shadow-md">
                <CubeTransparentIcon
                  className="h-6 w-6 animate-spin"
                  style={{ animationDuration: "3s" }}
                />
              </div>
              <p className="text-xs font-bold text-white drop-shadow">
                Đang phân tích...
              </p>
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-900/60 via-transparent to-transparent" />
          {lot.export_certification && (
            <span className="absolute bottom-3 right-3 rounded-md bg-white/90 px-2 py-0.5 text-[10px] font-bold text-slate-800">
              {lot.export_certification}
            </span>
          )}
        </div>

        <div className="p-4">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <MapPinIcon className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{lot.origin || "Việt Nam"}</span>
            <span className="mx-1">•</span>
            <span>
              {SHRIMP_TYPE_LABELS[lot.shrimp_type] ||
                lot.shrimp_type ||
                "Tôm thương phẩm"}
            </span>
          </div>

          <h2
            className={`mt-1.5 line-clamp-2 min-h-[2.5rem] text-sm font-semibold leading-5 ${analyzing ? "text-slate-500" : "text-slate-900"
              }`}
          >
            {lot.title}
          </h2>

          {/* Stats */}
          <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl border border-slate-100 bg-slate-50 p-2.5">
            <div>
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                Sản lượng
              </p>
              <p className="mt-0.5 text-sm font-bold text-slate-800">
                {formatNumber(lot.quantity)}{" "}
                <span className="text-xs font-normal text-slate-500">
                  {lot.unit || "kg"}
                </span>
              </p>
            </div>
            <div className="border-l border-slate-200 pl-2.5">
              <p className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                Đơn giá
              </p>
              <p className="mt-0.5 text-sm font-bold text-sky-600">
                {formatNumber(lot.price)}{" "}
                <span className="text-xs font-normal text-slate-400">
                  {lot.currency || "VND"}
                </span>
              </p>
            </div>
          </div>

          {/* AI Size & Uniformity Badge (NO freshness) */}
          {!analyzing && ai && (
            <div
              className={`mt-3 flex items-start gap-2.5 rounded-xl border p-2.5 ${isMixedSize
                ? "border-amber-200 bg-amber-50/80"
                : "border-emerald-200 bg-emerald-50/80"
                }`}
            >
              {isMixedSize ? (
                <ExclamationTriangleIcon className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              ) : (
                <ShieldCheckIcon className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
              )}
              <div className="min-w-0 text-[11px] leading-tight">
                <p
                  className={`truncate font-bold ${isMixedSize ? "text-amber-900" : "text-emerald-900"
                    }`}
                >
                  {gradeLabel}
                </p>
                <p
                  className={`mt-0.5 ${isMixedSize ? "text-amber-700" : "text-emerald-700"
                    }`}
                >
                  {ai.shrimp_count ?? aiRaw?.shrimpCount
                    ? `${formatNumber(ai.shrimp_count ?? aiRaw?.shrimpCount)} con`
                    : "Đã kiểm định AI"}
                  {isSeedShrimp && avgMm
                    ? ` • Dài ~${Number(avgMm).toFixed(1)} mm`
                    : aiRaw?.sizePerKg
                      ? ` • ~${Number(aiRaw.sizePerKg).toFixed(0)} con/kg`
                      : ""}
                  {aiRaw?.uniformityPercent != null
                    ? ` • Đều ${Number(aiRaw.uniformityPercent).toFixed(0)}%`
                    : ""}
                </p>
              </div>
            </div>
          )}

          {/* Blockchain status */}
          <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px]">
            {isConfirmedOnChain ? (
              etherscanUrl ? (
                <a
                  href={etherscanUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="inline-flex items-center gap-1 font-mono text-emerald-700 hover:underline"
                >
                  <ShieldCheckIcon className="h-3.5 w-3.5" />
                  <span>On-chain: {formatTxHash(txHash)}</span>
                  <ArrowTopRightOnSquareIcon className="h-3 w-3" />
                </a>
              ) : (
                <span className="inline-flex items-center gap-1 font-mono text-emerald-700">
                  <ShieldCheckIcon className="h-3.5 w-3.5" />
                  <span>On-chain: {formatTxHash(txHash) || "Đã xác thực"}</span>
                </span>
              )
            ) : (
              <span className="text-amber-600 font-medium">
                Chưa neo TxHash On-chain
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Footer actions */}
      <div className="space-y-2 border-t border-slate-100 p-4 pt-3">
        {analyzing ? (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-medium text-slate-500">
              <span className="flex items-center gap-1">
                <ClockIcon className="h-3.5 w-3.5 animate-spin text-sky-500" />
                Đang xử lý IPFS &amp; AI...
              </span>
              <Link
                to={`/sell/listing/${lot.id}`}
                className="font-semibold text-sky-600 hover:underline"
              >
                Tiến trình →
              </Link>
            </div>
            <IndeterminateBar />
          </div>
        ) : (
          <>
            {!isConfirmedOnChain && (
              <button
                type="button"
                disabled={signingId === lot.id}
                onClick={() => onAnchorOnChain?.(lot)}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50"
              >
                <ShieldCheckIcon className="h-4 w-4" />
                {signingId === lot.id
                  ? "Đang ký MetaMask..."
                  : "Ký xác thực Blockchain (MetaMask)"}
              </button>
            )}

            <div className="flex items-center justify-between">
              <span className="text-[11px] text-slate-400">
                {formatDate(lot.created_at) || "Mới tạo"}
              </span>
              {draft ? (
                <button
                  type="button"
                  onClick={() => onEdit?.(lot)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-sky-300 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-700 transition hover:bg-sky-100"
                >
                  <span>Sửa thông tin</span>
                  <ArrowRightIcon className="h-3 w-3" />
                </button>
              ) : (
                <Link
                  to={`/sell/lots/${lot.id}/edit`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-sky-700"
                >
                  <span>Sửa giá / SL</span>
                  <ArrowRightIcon className="h-3 w-3" />
                </Link>
              )}
            </div>
          </>
        )}
      </div>
    </article>
  );
};

const SkeletonCard = () => (
  <div className="overflow-hidden rounded-[var(--radius-xl)] border border-slate-200 bg-white">
    <div className="skeleton aspect-[1.45]" />
    <div className="space-y-3 p-4">
      <div className="skeleton h-3 w-1/3" />
      <div className="skeleton h-4 w-4/5" />
      <div className="skeleton h-12 w-full rounded-xl" />
      <div className="skeleton h-3 w-2/3" />
    </div>
  </div>
);

const FarmerLotsPage = () => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    createLotListing,
    chainId,
    isMockMode,
    networkLabel,
    contractAddress,
  } = useContract();

  const currentUserId = user?.id;
  const currentWallet = user?.wallet_address?.toLowerCase();
  const justCreatedId = location.state?.newLotId;
  const chainWarningFromSell = location.state?.chainWarning;

  const [lots, setLots] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState("");
  const [feedbackMsg, setFeedbackMsg] = useState("");
  const [signingId, setSigningId] = useState(null);
  const [statusFilter, setStatusFilter] = useState("ALL");

  const pollRef = useRef(null);

  const fetchFarmerLots = useCallback(
    async (silent = false) => {
      if (!user) return;
      if (!silent) setIsLoading(true);
      setApiError("");
      try {
        const response = await getLots({
          farmerId: currentUserId,
          limit: 50,
          sortBy: "newest",
        });
        const payload =
          response.data?.data?.result ??
          response.data?.result ??
          response.data?.data ??
          response.data;
        const apiList = Array.isArray(payload?.lots)
          ? payload.lots
          : Array.isArray(payload)
            ? payload
            : [];

        const myLots = apiList.filter((lot) => {
          if (lot.farmer_id && currentUserId) {
            if (String(lot.farmer_id) === String(currentUserId)) return true;
          }
          if (currentWallet) {
            const lotWallet = (
              lot.user?.wallet_address || lot.farmer_address
            )?.toLowerCase();
            if (lotWallet && lotWallet === currentWallet) return true;
          }
          return false;
        });

        setLots(myLots);
      } catch (err) {
        if (!silent) {
          setApiError(
            err.response?.data?.message ||
            "Không thể tải danh sách lô hàng từ máy chủ.",
          );
        }
      } finally {
        if (!silent) setIsLoading(false);
      }
    },
    [user, currentUserId, currentWallet],
  );

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      await Promise.resolve();
      if (!ignore) {
        fetchFarmerLots(false);
      }
    };
    load();
    return () => {
      ignore = true;
    };
  }, [fetchFarmerLots, justCreatedId]);

  useEffect(() => {
    const hasAnalyzing = lots.some(isAnalyzing);
    if (hasAnalyzing) {
      pollRef.current = setInterval(() => fetchFarmerLots(true), 8000);
    } else if (pollRef.current) {
      clearInterval(pollRef.current);
    }
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [lots, fetchFarmerLots]);

  const handleAnchorOnChain = async (lot) => {
    setSigningId(lot.id);
    setApiError("");
    setFeedbackMsg("");
    try {
      const metadataCid =
        lot.ipfs_metadata?.cid ||
        lot.certificate_cid ||
        `lot-${lot.id}-${lot.lote_code || "origin"}`;
      const tx = await createLotListing(lot.id, metadataCid);
      await recordLotBlockchain(lot.id, {
        txHash: tx.hash,
        blockNumber: tx.blockNumber || 0,
        network: tx.network || (isMockMode ? "mock" : "sepolia"),
        contractAddress,
        metadataCid,
      });
      setFeedbackMsg(
        `Đã neo Proof of Origin cho lô ${lot.lote_code || `#${lot.id}`} lên Blockchain (${formatTxHash(tx.hash)}).`,
      );
      await fetchFarmerLots(true);
    } catch (err) {
      setApiError(
        err?.response?.data?.message ||
        err?.message ||
        "Ký xác thực Blockchain thất bại.",
      );
    } finally {
      setSigningId(null);
    }
  };

  const handleEdit = (lot) => {
    navigate("/sell", { state: { editLot: lot } });
  };

  const handleCardClick = (lotId) => {
    navigate(`/lots/${lotId}`);
  };

  const analyzingCount = lots.filter(isAnalyzing).length;
  const listedCount = lots.filter(
    (l) => l.status === "LISTED" || l.status === "ACTIVE",
  ).length;

  const filteredLots = lots.filter((lot) => {
    if (statusFilter === "LISTED")
      return lot.status === "LISTED" || lot.status === "ACTIVE";
    if (statusFilter === "DRAFT")
      return (
        lot.status === "DRAFT" ||
        lot.status === "AI_ANALYZED" ||
        isAnalyzing(lot)
      );
    return true;
  });

  const STATUS_TABS = [
    { key: "ALL", label: "Tất cả lô của tôi", count: lots.length },
    { key: "LISTED", label: "Đang mở bán", count: listedCount },
    {
      key: "DRAFT",
      label: "Nháp / Chờ xác thực",
      count: lots.length - listedCount,
    },
  ];

  return (
    <main
      className="min-h-screen pb-16"
      style={{ background: "var(--surface-base)" }}
    >
      <div className="mx-auto max-w-7xl px-5 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-sky-200 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-700">
                <UserCircleIcon className="h-4 w-4" />
                <span>Farmer: {formatAddress(user?.wallet_address || "")}</span>
              </span>
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${isMockMode
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
                  }`}
              >
                <CubeTransparentIcon className="h-3.5 w-3.5" />
                {networkLabel}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900">
              Quản lý lô hàng của tôi
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Theo dõi kết quả kiểm định AI, xác thực chứng từ IPFS &amp;
              Blockchain và điều chỉnh giá bán.
            </p>
          </div>
          <a
            href="http://localhost:5174"
            target="_blank"
            rel="noopener noreferrer"
            id="farmer-lots-create-btn"
            className="btn-primary shrink-0"
          >
            <PlusIcon className="h-4 w-4" />
            Mở App Farmer để Kiểm định &amp; Đăng lô
          </a>
        </div>

        {chainWarningFromSell && (
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
            {chainWarningFromSell}
          </div>
        )}

        {feedbackMsg && (
          <div className="mb-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800">
            {feedbackMsg}
          </div>
        )}

        {apiError && (
          <div className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            {apiError}
          </div>
        )}

        {/* Quick KPI */}
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-[var(--shadow-card)]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Tổng số lô hàng
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {lots.length}
            </p>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 shadow-[var(--shadow-card)]">
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-600">
              Đang mở bán (LISTED)
            </p>
            <p className="mt-1 text-2xl font-extrabold text-emerald-700">
              {listedCount}
            </p>
          </div>
          <div className="col-span-2 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-[var(--shadow-card)] sm:col-span-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
              Đang chờ xử lý
            </p>
            <p className="mt-1 text-2xl font-extrabold text-slate-900">
              {analyzingCount}
            </p>
          </div>
        </div>

        {/* Filter tabs */}
        <div className="mb-6 flex flex-wrap items-center gap-2">
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              id={`farmer-lots-tab-${tab.key.toLowerCase()}`}
              onClick={() => setStatusFilter(tab.key)}
              className={`rounded-xl border px-4 py-2 text-xs font-semibold transition ${statusFilter === tab.key
                ? "border-sky-500 bg-white text-sky-700 shadow-sm"
                : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700"
                }`}
            >
              {tab.label}
              <span
                className={`ml-1.5 inline-flex h-4 min-w-[1rem] items-center justify-center rounded-full px-1 text-[9px] font-bold ${statusFilter === tab.key
                  ? "bg-sky-100 text-sky-700"
                  : "bg-slate-100 text-slate-500"
                  }`}
              >
                {tab.count}
              </span>
            </button>
          ))}

          <button
            type="button"
            id="farmer-lots-refresh"
            onClick={() => fetchFarmerLots(false)}
            disabled={isLoading}
            className="ml-auto rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 shadow-sm transition hover:bg-slate-50 disabled:opacity-50"
          >
            {isLoading ? "Đang tải..." : "Làm mới"}
          </button>
        </div>

        {/* Grid */}
        {isLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
        ) : filteredLots.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[var(--radius-xl)] border border-dashed border-slate-300 bg-white px-6 py-20 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <CubeTransparentIcon className="h-7 w-7" />
            </div>
            <p className="mt-4 font-semibold text-slate-700">
              Chưa có lô hàng nào trong danh mục này
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Đăng lô tôm mới kèm video thực tế để hệ thống kiểm định AI và mở
              bán trên Marketplace.
            </p>
            {statusFilter === "ALL" && (
              <a
                href="http://localhost:5174"
                target="_blank"
                rel="noopener noreferrer"
                id="farmer-lots-empty-cta"
                className="btn-primary mt-5"
              >
                <PlusIcon className="h-4 w-4" />
                Mở App Farmer để Đăng lô đầu tiên
              </a>
            )}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {filteredLots.map((lot, index) => (
              <LotCard
                key={lot.id || `lot-${index}`}
                lot={lot}
                isNew={
                  justCreatedId && String(lot.id) === String(justCreatedId)
                }
                signingId={signingId}
                chainId={chainId}
                onAnchorOnChain={handleAnchorOnChain}
                onEdit={handleEdit}
                onCardClick={handleCardClick}
              />
            ))}
          </div>
        )}
      </div>
    </main>
  );
};

export default FarmerLotsPage;
