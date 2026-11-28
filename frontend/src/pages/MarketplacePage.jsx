// src/pages/MarketplacePage.jsx
// Sàn giao dịch lô tôm công khai — Thiết kế Đại dương Thoáng mở & Cân đối:
// - Khung Bộ lọc uốn lượn sóng nước kèm bọt khí nhẹ nhàng, danh sách lọc thoáng không đóng hộp chồng chéo
// - Thẻ lô hàng sạch thoáng, bỏ các hộp con bên trong, căn đều chiều cao trên từng hàng

import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  AdjustmentsHorizontalIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckBadgeIcon,
  ChevronDownIcon,
  MagnifyingGlassIcon,
  MapPinIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import OceanBackdrop from "../components/layout/OceanBackdrop";
import { getLots } from "../api/lot.api";
import {
  VIETNAM_SHRIMP_CODES,
  formatVietnamShrimpSpecies,
} from "../constants/vietnamShrimpSpecies";
import {
  formatConfidencePct,
  formatDate,
  getLotImageUrl,
} from "../utils/format";
import {
  DEMO_SHOWCASE_LOTS,
  isNetworkOfflineError,
} from "../constants/demoShowcaseLots";

const fallbackImage =
  "https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=900&q=85";

const formatNumber = (value) => Number(value || 0).toLocaleString("vi-VN");

const PUBLIC_STATUSES = new Set(["LISTED", "ACTIVE", "SOLD"]);

const STATUS_LABEL = {
  ACTIVE: "Đang mở bán",
  LISTED: "Đang mở bán",
  SOLD: "Hết hàng",
};

const DEFAULT_SPECIES = VIETNAM_SHRIMP_CODES;

const CERTIFICATION_OPTIONS = [
  "All",
  "ASC",
  "BAP",
  "GlobalG.A.P",
  "VietGAP",
  "HACCP",
  "FDA",
];

const INCOTERM_OPTIONS = ["All", "EXW", "FCA", "FOB", "CIF", "DDP"];

const PRICE_PRESETS = {
  VND: [
    { label: "< 500 đ (Tôm giống)", min: "", max: "500" },
    { label: "< 150k", min: "", max: "150000" },
    { label: "150k - 250k", min: "150000", max: "250000" },
    { label: "> 250k", min: "250000", max: "" },
  ],
  USDT: [
    { label: "< 12 USDT", min: "", max: "12" },
    { label: "12 - 20 USDT", min: "12", max: "20" },
    { label: "> 20 USDT", min: "20", max: "" },
  ],
};

const formatShrimpType = (value) => formatVietnamShrimpSpecies(value);

/* Đường kẻ gợn sóng mảnh bên trong khung bộ lọc */
const WaveSectionDivider = () => (
  <svg
    viewBox="0 0 240 8"
    fill="none"
    preserveAspectRatio="none"
    aria-hidden="true"
    className="my-1 h-2 w-full text-sky-500/35"
  >
    <path
      d="M0,4 C30,0 60,8 90,4 C120,0 150,8 180,4 C210,0 228,6 240,4"
      stroke="currentColor"
      strokeWidth="1.2"
      strokeLinecap="round"
    />
  </svg>
);

/* ============================================
   LOT CARD — CLEAN EDITORIAL, ZERO NESTED BOXES
   ============================================ */
const LotCard = ({ lot }) => {
  const image = getLotImageUrl(lot, fallbackImage);
  const isSold = lot.status === "SOLD";
  const cert = lot.export_certification || lot.certification || null;
  const ai = lot.ai_analysis;
  const aiRaw = ai?.ai_result || {};
  const aiConf = ai?.confidence ?? aiRaw?.averageDetectionConfidence;
  const isSeed =
    aiRaw?.shrimpStage === "seed" || lot.shrimp_type === "Tom-Giong";

  const metaParts = [];
  if (Number(lot.min_order_quantity) > 0) {
    metaParts.push(`MOQ ${formatNumber(lot.min_order_quantity)} ${lot.unit}`);
  }
  if (lot.incoterm) {
    metaParts.push(String(lot.incoterm).split(" ")[0]);
  }
  if (lot.harvest_date) {
    metaParts.push(formatDate(lot.harvest_date));
  }

  const cardInner = (
    <article
      className={`ocean-glass ocean-pebble-card group flex h-full flex-col overflow-hidden transition-all duration-300 ${isSold
        ? "opacity-70 saturate-50"
        : "hover:-translate-y-1.5 hover:shadow-[var(--shadow-raised)]"
        }`}
    >
      <div className="relative aspect-[1.45] overflow-hidden bg-sky-950">
        <img
          src={image}
          alt={lot.title || "Lô thủy sản"}
          className={`h-full w-full object-cover transition duration-700 ${isSold ? "" : "group-hover:scale-[1.05]"
            }`}
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = fallbackImage;
          }}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#031b30]/75 via-transparent to-transparent" />

        {ai && (
          <span className="absolute left-3.5 top-3.5 inline-flex items-center gap-1 rounded-full bg-white/92 px-2.5 py-0.5 text-[10px] font-semibold text-teal-800 shadow-xs backdrop-blur">
            <CheckBadgeIcon className="h-3.5 w-3.5 text-teal-600" />
            AI {formatConfidencePct(aiConf)}
          </span>
        )}

        {isSold && (
          <span className="absolute right-3.5 top-3.5 rounded-full bg-red-600/90 px-2.5 py-0.5 text-[10px] font-semibold text-white">
            {STATUS_LABEL.SOLD}
          </span>
        )}

        <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between gap-2 text-[11px] text-white">
          <span className="font-mono opacity-90">
            {lot.lote_code || `LOT-${lot.id}`}
          </span>
          <span className="truncate font-medium text-cyan-200">
            {isSeed ? "Tôm Giống PL" : "Thương Phẩm"}
            {cert ? ` · ${cert}` : ""}
          </span>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-center justify-between gap-2 text-xs text-sky-900/70">
          <span className="inline-flex min-w-0 items-center gap-1 truncate">
            <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-sky-600" />
            {lot.province || lot.location || lot.origin || "Việt Nam"}
          </span>
          {lot.user?.tax_code && (
            <span className="shrink-0 font-mono text-[10px] text-teal-700">
              MST {lot.user.tax_code}
            </span>
          )}
        </div>

        <h2
          className={`font-editorial mt-1.5 line-clamp-2 h-[2.76em] overflow-hidden text-[17px] font-bold leading-[1.38] ${isSold
            ? "text-slate-500"
            : "text-slate-900 transition-colors group-hover:text-sky-700"
            }`}
        >
          {lot.title || "Lô thủy sản đạt chuẩn"}
        </h2>

        {metaParts.length > 0 && (
          <p className="mt-2 truncate text-xs text-slate-500">
            {metaParts.join(" · ")}
          </p>
        )}

        {/* Open Hairline Footer — No Inner Box */}
        <div className="mt-auto flex items-end justify-between gap-3 border-t border-sky-900/10 pt-4">
          <div>
            <p className="text-[11px] text-slate-500">
              Còn {formatNumber(lot.quantity)} {lot.unit}
            </p>
            <p
              className={`mt-0.5 flex flex-wrap items-baseline gap-1.5 font-mono text-base font-bold ${isSold ? "text-slate-400" : "text-sky-800"
                }`}
            >
              <span>{formatNumber(lot.price)}</span>
              <span className="font-sans text-xs font-normal text-slate-500">
                {lot.currency}/{lot.unit || "kg"}
              </span>
              {lot.pricing_mode === "MARKET_PEGGED" &&
                lot.price_change_pct != null &&
                Number(lot.price_change_pct) !== 0 && (
                  <span
                    className={`text-[11px] font-semibold ${
                      Number(lot.price_change_pct) > 0
                        ? "text-emerald-600"
                        : "text-rose-600"
                    }`}
                  >
                    {Number(lot.price_change_pct) > 0
                      ? `↑${Number(lot.price_change_pct)}%`
                      : `↓${Math.abs(Number(lot.price_change_pct))}%`}
                  </span>
                )}
            </p>
          </div>

          <span
            className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-all duration-300 ${isSold
              ? "bg-slate-200 text-slate-400"
              : "bg-sky-600 text-white group-hover:bg-sky-700"
              }`}
          >
            <ArrowUpRightIcon className="h-4 w-4" />
          </span>
        </div>
      </div>
    </article>
  );

  if (isSold) return cardInner;

  return (
    <Link
      to={`/lots/${lot.id}`}
      aria-label={`Xem chi tiết ${lot.title || lot.lote_code}`}
      className="block h-full"
    >
      {cardInner}
    </Link>
  );
};

const SkeletonCard = () => (
  <div className="ocean-glass ocean-pebble-card flex flex-col overflow-hidden">
    <div className="skeleton aspect-[1.45]" />
    <div className="space-y-3 p-5">
      <div className="skeleton h-3 w-1/3" />
      <div className="skeleton h-4 w-4/5" />
      <div className="skeleton h-3 w-1/2" />
      <div className="skeleton h-8 w-full" />
    </div>
  </div>
);

const INITIAL_FILTERS = {
  species: "All",
  certification: "All",
  incoterm: "All",
  currency: "All",
  minPrice: "",
  maxPrice: "",
};

const MarketplacePage = () => {
  const [searchParams] = useSearchParams();
  const initialUrlSearch = searchParams.get("search") || "";
  const initialUrlSpecies = searchParams.get("species") || "All";

  const [rawLots, setRawLots] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState("");
  const [isOfflineDemo, setIsOfflineDemo] = useState(false);
  const [searchQuery, setSearchQuery] = useState(initialUrlSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialUrlSearch);
  const [sortBy, setSortBy] = useState("newest");
  const [filters, setFilters] = useState({
    ...INITIAL_FILTERS,
    species: initialUrlSpecies,
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const itemsPerPage = 12;

  const speciesOptions = useMemo(() => {
    const set = new Set([
      ...DEFAULT_SPECIES,
      ...rawLots.map((lot) => lot.shrimp_type).filter(Boolean),
    ]);
    return Array.from(set);
  }, [rawLots]);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearch(searchQuery);
      setCurrentPage(1);
    }, 350);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  useEffect(() => {
    let ignore = false;
    const fetchLots = async () => {
      await Promise.resolve();
      if (ignore) return;
      setIsLoading(true);
      setApiError("");
      try {
        const response = await getLots({
          page: currentPage,
          limit: itemsPerPage,
          search: debouncedSearch || undefined,
          shrimp_type: filters.species !== "All" ? filters.species : undefined,
          certification:
            filters.certification !== "All" ? filters.certification : undefined,
          currency: filters.currency !== "All" ? filters.currency : undefined,
          minPrice:
            filters.minPrice !== "" ? Number(filters.minPrice) : undefined,
          maxPrice:
            filters.maxPrice !== "" ? Number(filters.maxPrice) : undefined,
          sortBy,
        });
        if (ignore) return;
        const payload =
          response.data?.data?.result ??
          response.data?.result ??
          response.data?.data ??
          response.data;
        const allLots = Array.isArray(payload?.lots)
          ? payload.lots
          : Array.isArray(payload)
            ? payload
            : [];

        setRawLots(allLots.filter((lot) => PUBLIC_STATUSES.has(lot.status)));
        setIsOfflineDemo(false);
        setTotalPages(
          payload?.pagination?.totalPages ?? payload?.totalPages ?? 1,
        );
      } catch (error) {
        if (ignore) return;
        if (isNetworkOfflineError(error)) {
          setRawLots(DEMO_SHOWCASE_LOTS);
          setIsOfflineDemo(true);
          setApiError("");
          setTotalPages(1);
        } else {
          setIsOfflineDemo(false);
          setApiError(
            error.response?.data?.message ||
            "Không thể tải danh sách lô hàng. Vui lòng thử lại.",
          );
          setRawLots([]);
          setTotalPages(1);
        }
      } finally {
        if (!ignore) setIsLoading(false);
      }
    };
    fetchLots();
    return () => {
      ignore = true;
    };
  }, [currentPage, debouncedSearch, filters, sortBy]);

  const lots = useMemo(() => {
    const q = debouncedSearch.trim().toLowerCase();
    const filtered = rawLots.filter((lot) => {
      if (q) {
        const hay = `${lot.title || ""} ${lot.lote_code || ""} ${lot.origin || ""} ${lot.shrimp_type || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (filters.species !== "All" && lot.shrimp_type !== filters.species) {
        return false;
      }
      if (
        filters.currency !== "All" &&
        String(lot.currency || "").toUpperCase() !== filters.currency
      ) {
        return false;
      }
      if (
        filters.minPrice !== "" &&
        Number(lot.price) < Number(filters.minPrice)
      ) {
        return false;
      }
      if (
        filters.maxPrice !== "" &&
        Number(lot.price) > Number(filters.maxPrice)
      ) {
        return false;
      }
      if (filters.certification !== "All") {
        const lotCert = String(
          lot.export_certification || lot.certification || "",
        ).toLowerCase();
        if (
          !lotCert ||
          !lotCert.includes(filters.certification.toLowerCase())
        ) {
          return false;
        }
      }
      if (filters.incoterm !== "All") {
        const lotInco = String(lot.incoterm || "").toUpperCase();
        if (!lotInco.startsWith(filters.incoterm.toUpperCase())) {
          return false;
        }
      }
      return true;
    });

    if (!isOfflineDemo) return filtered;

    return [...filtered].sort((a, b) => {
      if (sortBy === "priceAsc") return Number(a.price) - Number(b.price);
      if (sortBy === "priceDesc") return Number(b.price) - Number(a.price);
      if (sortBy === "weightDesc")
        return Number(b.quantity) - Number(a.quantity);
      return (
        new Date(b.harvest_date || 0).getTime() -
        new Date(a.harvest_date || 0).getTime()
      );
    });
  }, [rawLots, filters, debouncedSearch, isOfflineDemo, sortBy]);

  const handleFilterChange = (key, value) => {
    setFilters((previous) => ({ ...previous, [key]: value }));
    setCurrentPage(1);
  };

  const handleCurrencySelect = (currency) => {
    setFilters((prev) => ({
      ...prev,
      currency,
      minPrice: "",
      maxPrice: "",
    }));
    setCurrentPage(1);
  };

  const handleApplyPreset = (preset) => {
    setFilters((prev) => ({
      ...prev,
      minPrice: preset.min,
      maxPrice: preset.max,
    }));
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    setFilters(INITIAL_FILTERS);
    setSearchQuery("");
    setSortBy("newest");
    setCurrentPage(1);
  };

  const activeFilterCount = [
    filters.species !== "All",
    filters.certification !== "All",
    filters.incoterm !== "All",
    filters.currency !== "All",
    filters.minPrice !== "" || filters.maxPrice !== "",
  ].filter(Boolean).length;

  const activePresets =
    filters.currency === "USDT" ? PRICE_PRESETS.USDT : PRICE_PRESETS.VND;

  return (
    <div className="min-h-screen pb-24">
      {/* ===== ANIMATED OCEAN HEADER WITH ROLLING SHORELINE WAVES ===== */}
      <section className="relative overflow-hidden pt-8 pb-16 text-white sm:pt-10 sm:pb-20">
        <OceanBackdrop variant="hero" showBottomWaves />
        <div className="relative z-10 mx-auto max-w-[1640px] px-4 sm:px-7 lg:px-10">
          <div className="flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2.5 text-cyan-200">
                <svg
                  width="32"
                  height="10"
                  viewBox="0 0 36 10"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M1 5C5.5 1 10 9 14.5 5C19 1 23.5 9 28 5C31 2.5 33.5 4 35 5"
                    stroke="currentColor"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
                <span className="font-mono text-xs tracking-wider text-cyan-100/90">
                  Sàn Thủy Sản Minh Bạch Trên Chuỗi
                </span>
              </div>
              <h1 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-5xl">
                Thị trường lô hàng{" "}
                <span className="italic font-semibold text-cyan-200">
                  thủy sản đại dương
                </span>
              </h1>
              <p className="mt-2.5 text-sm leading-relaxed text-sky-100/90 sm:text-base">
                Tìm kiếm lô tôm thương phẩm xuất khẩu và đàn giống Post-Larvae
                đã qua kiểm định kích cỡ AI &amp; ghim chứng thư IPFS.
              </p>
            </div>

            <div className="flex w-full flex-col gap-3 sm:flex-row lg:w-auto">
              <label
                className="relative block sm:w-76"
                htmlFor="marketplace-search"
              >
                <MagnifyingGlassIcon className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-700" />
                <input
                  id="marketplace-search"
                  type="search"
                  placeholder="Tìm tên lô, mã LOT, vùng nuôi..."
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  className="w-full rounded-full border border-white/85 bg-white/92 py-3 pl-11 pr-4 text-sm text-slate-900 shadow-[0_12px_28px_-8px_rgba(2,24,48,0.35)] outline-none transition placeholder:text-slate-400 focus:bg-white focus:ring-3 focus:ring-cyan-300/55"
                />
              </label>

              <div className="relative sm:w-48">
                <select
                  id="marketplace-sort"
                  value={sortBy}
                  onChange={(event) => setSortBy(event.target.value)}
                  className="w-full appearance-none rounded-full border border-white/85 bg-white/92 px-5 py-3 pr-10 text-sm font-medium text-slate-800 shadow-[0_12px_28px_-8px_rgba(2,24,48,0.35)] outline-none focus:bg-white focus:ring-3 focus:ring-cyan-300/55"
                >
                  <option value="newest">Mới nhất</option>
                  <option value="priceAsc">Giá: Thấp đến Cao</option>
                  <option value="priceDesc">Giá: Cao đến Thấp</option>
                  <option value="weightDesc">Sản lượng lớn nhất</option>
                </select>
                <ChevronDownIcon className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-sky-700" />
              </div>

              <button
                type="button"
                id="marketplace-filter-toggle"
                onClick={() => setIsSidebarOpen(!isSidebarOpen)}
                className="relative flex items-center justify-center gap-2 rounded-full border border-white/80 bg-white/90 px-5 py-3 text-sm font-semibold text-slate-800 shadow-lg transition hover:bg-white lg:hidden"
              >
                <AdjustmentsHorizontalIcon className="h-4 w-4 text-sky-600" />
                Bộ lọc
                {activeFilterCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-sky-600 text-[10px] font-bold text-white">
                    {activeFilterCount}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* ===== CONTENT CONTAINER ===== */}
      <div className="mx-auto max-w-[1640px] px-4 pt-2 sm:px-7 lg:px-10">
        {isOfflineDemo && (
          <div className="ocean-glass mb-6 flex flex-wrap items-center justify-between gap-2 rounded-full border-sky-300/80 px-5 py-3 text-xs text-sky-950">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-2.5 w-2.5 rounded-full bg-cyan-500 ring-4 ring-cyan-200/70" />
              <span className="font-semibold">
                Chế độ xem trước giao diện (Máy chủ Backend đang tắt — Đang hiển
                thị dữ liệu mẫu minh họa)
              </span>
            </div>
            <span className="font-mono text-[11px] text-sky-700">
              Tự động chuyển sang dữ liệu thật khi bật Backend :5000
            </span>
          </div>
        )}

        {apiError && (
          <div
            role="alert"
            className="mb-6 flex items-center gap-3 rounded-full border border-amber-200 bg-amber-50/95 px-5 py-3 text-sm text-amber-900 shadow-sm"
          >
            <span className="shrink-0 font-bold text-amber-600">!</span>
            {apiError}
          </div>
        )}

        {/* Main Grid — Balanced, Tall Sidebar & Wide Grid */}
        <div className="grid gap-6 lg:grid-cols-[298px_1fr] xl:grid-cols-[314px_1fr] xl:gap-8">
          {/* =========================================================
              FLUID WAVE SIDEBAR WITH SUBTLE SEA BUBBLES (TALL & PROPORTIONAL)
              ========================================================= */}
          <aside className={`${isSidebarOpen ? "block" : "hidden"} lg:block`}>
            <div className="relative sticky top-24">
              {/* Gentle 3D Water Bubbles around the Sidebar */}
              <span
                aria-hidden="true"
                className="ocean-bubble -right-2.5 -top-2.5 absolute z-20 h-7 w-7"
              />
              <span
                aria-hidden="true"
                style={{ animationDelay: "1.3s" }}
                className="ocean-bubble right-5 -top-3.5 absolute z-20 h-3.5 w-3.5"
              />
              <span
                aria-hidden="true"
                style={{ animationDelay: "2.1s" }}
                className="ocean-bubble -left-2 bottom-14 absolute z-20 h-5 w-5"
              />

              <div className="ocean-glass ocean-wave-sidebar flex flex-col justify-between overflow-hidden px-6 pb-9 pt-7 lg:min-h-[calc(100dvh-7.5rem)]">
                {/* Flowing Ocean Wave Header Ribbon */}
                <svg
                  viewBox="0 0 320 42"
                  fill="none"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-10 w-full"
                >
                  <path
                    d="M0,0 L320,0 L320,24 C250,42 180,6 110,26 C55,40 25,22 0,18 Z"
                    fill="rgba(56, 189, 248, 0.20)"
                  />
                  <path
                    d="M0,0 L320,0 L320,14 C235,32 150,4 70,20 C35,26 15,16 0,12 Z"
                    fill="rgba(45, 212, 191, 0.14)"
                  />
                </svg>

                {/* Rising Micro-Bubbles inside the Sea-Glass */}
                <span
                  aria-hidden="true"
                  style={{ animationDelay: "0.4s" }}
                  className="ocean-bubble-rising absolute bottom-8 left-7 h-3 w-3"
                />
                <span
                  aria-hidden="true"
                  style={{ animationDelay: "3.1s" }}
                  className="ocean-bubble-rising absolute bottom-12 right-9 h-4 w-4"
                />

                {/* Flowing Reef Wave Base */}
                <svg
                  viewBox="0 0 320 44"
                  fill="none"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-10 w-full"
                >
                  <path
                    d="M0,26 C70,6 145,42 225,20 C270,8 298,24 320,18 L320,44 L0,44 Z"
                    fill="rgba(14, 165, 233, 0.15)"
                  />
                </svg>

                <div className="relative space-y-5">
                  {/* Header */}
                  <div className="flex items-baseline justify-between pt-1">
                    <h2 className="font-editorial text-xl font-bold text-slate-900">
                      Bộ lọc chuyên sâu
                    </h2>
                    <button
                      type="button"
                      id="sidebar-reset-filters"
                      onClick={handleResetFilters}
                      className="text-xs font-semibold text-sky-700 transition hover:text-sky-950"
                    >
                      Đặt lại
                    </button>
                  </div>

                  <WaveSectionDivider />

                  {/* 1. Species filter — Open Unboxed List */}
                  <div className="space-y-2">
                    <p className="font-editorial text-xs italic font-semibold text-sky-900/75">
                      Danh mục loài tôm
                    </p>
                    <div className="space-y-1">
                      <button
                        type="button"
                        id="filter-species-all"
                        onClick={() => handleFilterChange("species", "All")}
                        className={`flex w-full items-center justify-between rounded-full px-4 py-2.5 text-left text-xs transition ${
                          filters.species === "All"
                            ? "bg-sky-600 font-semibold text-white shadow-xs"
                            : "text-slate-700 hover:bg-white/60 hover:text-sky-900"
                        }`}
                      >
                        <span>Tất cả loại tôm</span>
                      </button>
                      {speciesOptions.map((species) => {
                        const active = filters.species === species;
                        return (
                          <button
                            key={species}
                            type="button"
                            id={`filter-species-${species}`}
                            onClick={() =>
                              handleFilterChange("species", species)
                            }
                            className={`flex w-full items-center justify-between rounded-full px-4 py-2.5 text-left text-xs transition ${
                              active
                                ? "bg-sky-600 font-semibold text-white shadow-xs"
                                : "text-slate-700 hover:bg-white/60 hover:text-sky-900"
                            }`}
                          >
                            <span>{formatShrimpType(species)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <WaveSectionDivider />

                  {/* 2. Export Certification Filter */}
                  <div className="space-y-2.5">
                    <p className="font-editorial text-xs italic font-semibold text-sky-900/75">
                      Chứng nhận xuất khẩu
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {CERTIFICATION_OPTIONS.map((cert) => {
                        const active = filters.certification === cert;
                        return (
                          <button
                            key={cert}
                            type="button"
                            id={`filter-cert-${cert}`}
                            onClick={() =>
                              handleFilterChange("certification", cert)
                            }
                            className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                              active
                                ? "bg-sky-600 font-semibold text-white shadow-xs"
                                : "bg-white/65 text-slate-700 hover:bg-white hover:text-sky-900"
                            }`}
                          >
                            {cert === "All" ? "Tất cả" : cert}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <WaveSectionDivider />

                  {/* 3. Delivery Terms (Incoterm) */}
                  <div className="space-y-2.5">
                    <p className="font-editorial text-xs italic font-semibold text-sky-900/75">
                      Điều kiện giao nhận (Incoterm)
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {INCOTERM_OPTIONS.map((inco) => {
                        const active = filters.incoterm === inco;
                        return (
                          <button
                            key={inco}
                            type="button"
                            onClick={() =>
                              handleFilterChange("incoterm", inco)
                            }
                            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                              active
                                ? "bg-sky-600 font-semibold text-white shadow-xs"
                                : "bg-white/65 text-slate-700 hover:bg-white hover:text-sky-900"
                            }`}
                          >
                            {inco === "All" ? "Tất cả" : inco}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <WaveSectionDivider />

                  {/* 4. Currency-aware Min/Max Price Filter */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-editorial whitespace-nowrap text-xs italic font-semibold text-sky-900/75">
                        Khoảng đơn giá
                      </p>
                      <div className="flex shrink-0 gap-1 text-[11px]">
                        {["All", "VND", "USDT"].map((cur) => (
                          <button
                            key={cur}
                            type="button"
                            onClick={() => handleCurrencySelect(cur)}
                            className={`whitespace-nowrap rounded-full px-2.5 py-0.5 font-semibold transition ${
                              filters.currency === cur
                                ? "bg-sky-600 text-white"
                                : "text-slate-500 hover:text-slate-900"
                            }`}
                          >
                            {cur === "All" ? "Tất cả" : cur}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="filter-min-price"
                          className="mb-1 block text-[10px] text-slate-500"
                        >
                          Từ ({filters.currency === "USDT" ? "USDT" : "VND"})
                        </label>
                        <input
                          id="filter-min-price"
                          type="number"
                          min="0"
                          step="any"
                          value={filters.minPrice}
                          onChange={(e) =>
                            handleFilterChange("minPrice", e.target.value)
                          }
                          placeholder="0"
                          className="w-full border-b border-sky-900/25 bg-transparent px-1 py-2 text-xs text-slate-900 outline-none transition focus:border-sky-600"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="filter-max-price"
                          className="mb-1 block text-[10px] text-slate-500"
                        >
                          Đến ({filters.currency === "USDT" ? "USDT" : "VND"})
                        </label>
                        <input
                          id="filter-max-price"
                          type="number"
                          min="0"
                          step="any"
                          value={filters.maxPrice}
                          onChange={(e) =>
                            handleFilterChange("maxPrice", e.target.value)
                          }
                          placeholder={
                            filters.currency === "USDT" ? "50" : "300000"
                          }
                          className="w-full border-b border-sky-900/25 bg-transparent px-1 py-2 text-xs text-slate-900 outline-none transition focus:border-sky-600"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {activePresets.map((preset) => {
                        const isSelected =
                          filters.minPrice === preset.min &&
                          filters.maxPrice === preset.max;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => handleApplyPreset(preset)}
                            className={`rounded-full px-3 py-1.5 text-[11px] transition ${
                              isSelected
                                ? "bg-sky-600 font-semibold text-white"
                                : "bg-white/65 text-slate-600 hover:bg-white hover:text-slate-900"
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Bottom Section Anchored Above Reef Waves */}
                <div className="relative mt-6 pt-3">
                  {activeFilterCount > 0 && (
                    <div className="mb-4">
                      <WaveSectionDivider />
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {filters.species !== "All" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-[11px] font-semibold text-sky-800">
                            {formatShrimpType(filters.species)}
                            <button
                              type="button"
                              onClick={() =>
                                handleFilterChange("species", "All")
                              }
                            >
                              <XMarkIcon className="h-3 w-3" />
                            </button>
                          </span>
                        )}
                        {filters.certification !== "All" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-teal-100 px-2.5 py-0.5 text-[11px] font-semibold text-teal-800">
                            {filters.certification}
                            <button
                              type="button"
                              onClick={() =>
                                handleFilterChange("certification", "All")
                              }
                            >
                              <XMarkIcon className="h-3 w-3" />
                            </button>
                          </span>
                        )}
                        {filters.incoterm !== "All" && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-cyan-100 px-2.5 py-0.5 text-[11px] font-semibold text-cyan-900">
                            {filters.incoterm}
                            <button
                              type="button"
                              onClick={() =>
                                handleFilterChange("incoterm", "All")
                              }
                            >
                              <XMarkIcon className="h-3 w-3" />
                            </button>
                          </span>
                        )}
                        {(filters.minPrice !== "" ||
                          filters.maxPrice !== "") && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                            Giá: {filters.minPrice || "0"} -{" "}
                            {filters.maxPrice || "∞"}{" "}
                            {filters.currency !== "All"
                              ? filters.currency
                              : ""}
                            <button
                              type="button"
                              onClick={() => {
                                handleFilterChange("minPrice", "");
                                handleFilterChange("maxPrice", "");
                              }}
                            >
                              <XMarkIcon className="h-3 w-3" />
                            </button>
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2 border-t border-sky-900/10 pt-3 text-[11px] text-sky-900/65">
                    <span className="h-2 w-2 shrink-0 rounded-full bg-teal-500 shadow-[0_0_8px_#14b8a6]" />
                    <span>Bảo chứng Smart Escrow &amp; AI YOLO11s</span>
                  </div>
                </div>
              </div>
            </div>
          </aside>

          {/* Product Grid */}
          <section className="min-w-0">
            <div className="mb-4 flex items-center justify-between text-xs text-slate-600">
              <span>
                {isLoading ? (
                  "Đang tải danh sách lô thủy sản..."
                ) : (
                  <>
                    Hiển thị{" "}
                    <strong className="font-bold text-slate-900">
                      {lots.length}
                    </strong>{" "}
                    lô thủy sản{" "}
                    {isOfflineDemo ? "(mẫu minh họa)" : "công khai"}
                  </>
                )}
              </span>
              {totalPages > 1 && (
                <span className="font-mono text-[11px]">
                  Trang {currentPage} / {totalPages}
                </span>
              )}
            </div>

            {isLoading ? (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {Array.from({ length: 8 }, (_, index) => (
                  <SkeletonCard key={index} />
                ))}
              </div>
            ) : lots.length === 0 ? (
              <div className="ocean-glass ocean-wave-sidebar flex flex-col items-center justify-center px-6 py-20 text-center">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-sky-100 text-sky-600">
                  <MagnifyingGlassIcon className="h-7 w-7" />
                </div>
                <p className="font-editorial mt-4 text-xl font-bold text-slate-800">
                  Không tìm thấy lô hàng phù hợp
                </p>
                <p className="mt-1.5 text-sm text-slate-500">
                  Thử điều chỉnh khoảng giá, chứng nhận hoặc từ khóa tìm kiếm
                </p>
                <button
                  type="button"
                  id="empty-state-reset"
                  onClick={handleResetFilters}
                  className="btn-primary mt-6"
                >
                  Xóa toàn bộ bộ lọc
                </button>
              </div>
            ) : (
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {lots.map((lot, index) => (
                  <LotCard key={lot.id || `lot-${index}`} lot={lot} />
                ))}
              </div>
            )}

            {totalPages > 1 && !isLoading && (
              <nav
                aria-label="Phân trang marketplace"
                className="mt-12 flex items-center justify-between border-t border-sky-900/12 pt-6"
              >
                <button
                  type="button"
                  id="pagination-prev"
                  disabled={currentPage === 1}
                  onClick={() => setCurrentPage((p) => Math.max(p - 1, 1))}
                  className="ocean-glass inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-medium text-slate-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <ArrowLeftIcon className="h-4 w-4" />
                  Trước
                </button>

                <div className="flex gap-1.5">
                  {Array.from(
                    { length: totalPages },
                    (_, index) => index + 1,
                  ).map((pageNumber) => (
                    <button
                      key={pageNumber}
                      type="button"
                      id={`pagination-page-${pageNumber}`}
                      onClick={() => setCurrentPage(pageNumber)}
                      aria-current={
                        currentPage === pageNumber ? "page" : undefined
                      }
                      className={`h-9 w-9 rounded-full text-sm font-semibold transition ${currentPage === pageNumber
                        ? "bg-sky-600 text-white shadow-sm"
                        : "ocean-glass text-slate-600 hover:bg-white hover:text-slate-900"
                        }`}
                    >
                      {pageNumber}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  id="pagination-next"
                  disabled={currentPage === totalPages}
                  onClick={() =>
                    setCurrentPage((p) => Math.min(p + 1, totalPages))
                  }
                  className="ocean-glass inline-flex items-center gap-2 rounded-full px-5 py-2 text-sm font-medium text-slate-700 transition hover:bg-white disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Sau
                  <ArrowRightIcon className="h-4 w-4" />
                </button>
              </nav>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};

export default MarketplacePage;
