// src/pages/HomePage.jsx
// Trang chủ ShrimpChain — Giao diện Đại dương Thoáng mở & Tối giản:
// 1. Hero mở thoáng giữa mặt biển sống động + 4 chỉ số kẻ mảnh
// 2. Bốn nhịp xác thực từ đầm nuôi đến cảng biển (4 cột thoáng, không đóng hộp)
// 3. Lô thủy sản tiêu biểu trên sàn (4 thẻ cân đối chiều cao)
// 4. Lời mời hành động tối giản cuối trang

import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRightIcon,
  ArrowUpRightIcon,
  CheckBadgeIcon,
  MapPinIcon,
  WalletIcon,
} from "@heroicons/react/24/outline";
import OceanBackdrop from "../components/layout/OceanBackdrop";
import { getLots } from "../api/lot.api";
import { useAuth } from "../hooks/useAuth";
import { formatConfidencePct, getLotImageUrl } from "../utils/format";
import {
  DEMO_SHOWCASE_LOTS,
  isNetworkOfflineError,
} from "../constants/demoShowcaseLots";

const WORKFLOW_STEPS = [
  {
    num: "01",
    phase: "Ghi hình tại bến",
    title: "Quay băng chuyền & khay giống",
    desc: "Trang trại ghi hình trực tiếp mẻ tôm thương phẩm vừa kéo lưới hoặc khay giống Post-Larvae kèm chứng thư xuất khẩu.",
  },
  {
    num: "02",
    phase: "Thị giác máy tính",
    title: "Phân loại, đếm cỡ & ghim IPFS",
    desc: "Chuỗi mô hình YOLO11 tự động nhận diện loài tôm Việt Nam, đếm số lượng, đo kích cỡ và lưu hồ sơ bất biến lên IPFS.",
  },
  {
    num: "03",
    phase: "Chứng thực nguồn gốc",
    title: "Ký niêm yết & đồng bộ giá",
    desc: "Chủ trại xác thực qua ví MetaMask lên hợp đồng thông minh và linh hoạt cập nhật đơn giá theo mặt bằng thị trường mỗi sáng.",
  },
  {
    num: "04",
    phase: "Thanh toán bảo đảm",
    title: "Ký quỹ Escrow & giải ngân",
    desc: "Khoản thanh toán được khóa an toàn trên Smart Contract và giải ngân ngay khi lô hàng chuỗi lạnh cập kho đúng cam kết.",
  },
];

const HERO_METRICS = [
  {
    value: "8 Loài Tôm VN",
    label: "Nhận diện hình thái tự động",
    sub: "YOLO11-cls · Thương phẩm & PL",
  },
  {
    value: "28 con/kg",
    label: "Kiểm định cỡ băng chuyền",
    sub: "YOLO11s-V7 · Auto-Axis Cross",
  },
  {
    value: "05:00 Sáng",
    label: "Cập nhật giá thị trường",
    sub: "Niêm phong bằng chứng SHA-256",
  },
  {
    value: "100% On-Chain",
    label: "Hồ sơ IPFS & Smart Escrow",
    sub: "ASC · BAP · VietGAP · GlobalG.A.P",
  },
];

const formatNumber = (v) => Number(v || 0).toLocaleString("vi-VN");

const FeaturedLotCard = ({ lot }) => {
  const image = getLotImageUrl(
    lot,
    "https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=900&q=85",
  );
  const ai = lot.ai_analysis;
  const aiRaw = ai?.ai_result || {};
  const isSeed =
    aiRaw?.shrimpStage === "seed" || lot.shrimp_type === "Tom-Giong";

  return (
    <Link to={`/lots/${lot.id}`} className="group block h-full">
      <article className="ocean-glass ocean-pebble-card flex h-full flex-col overflow-hidden transition-all duration-300 hover:-translate-y-1.5 hover:shadow-[var(--shadow-raised)]">
        <div className="relative aspect-[1.45] overflow-hidden bg-sky-950">
          <img
            src={image}
            alt={lot.title}
            className="h-full w-full object-cover transition duration-700 group-hover:scale-105"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#031b30]/75 via-transparent to-transparent" />

          {ai && (
            <span className="absolute left-3.5 top-3.5 inline-flex items-center gap-1 rounded-full bg-white/92 px-2.5 py-1 text-[10px] font-semibold text-teal-800 shadow-xs backdrop-blur-md">
              <CheckBadgeIcon className="h-3.5 w-3.5 text-teal-600" />
              AI{" "}
              {formatConfidencePct(
                ai.confidence ?? aiRaw.averageDetectionConfidence,
              )}
            </span>
          )}

          <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between text-[11px] text-white">
            <span className="font-mono opacity-90">
              {lot.lote_code || `LOT-${lot.id}`}
            </span>
            <span className="font-medium text-cyan-200">
              {isSeed ? "Tôm Giống PL" : "Thương Phẩm"}
              {lot.export_certification ? ` · ${lot.export_certification}` : ""}
            </span>
          </div>
        </div>

        <div className="flex flex-1 flex-col p-5 sm:p-6">
          <p className="flex items-center gap-1.5 text-xs text-sky-800/75">
            <MapPinIcon className="h-3.5 w-3.5 shrink-0 text-sky-600" />
            <span className="truncate">{lot.origin || "Vùng biển Việt Nam"}</span>
          </p>

          <h3 className="font-editorial mt-1.5 line-clamp-2 h-[2.76em] overflow-hidden text-[18px] font-bold leading-[1.38] text-slate-900 transition group-hover:text-sky-700">
            {lot.title}
          </h3>

          {ai && (
            <p className="mt-2.5 truncate text-xs text-slate-600">
              <span className="font-semibold text-sky-900">
                {ai.quality_grade || aiRaw.grade}
              </span>
              {aiRaw.uniformityPercent != null && (
                <span>
                  {" "}
                  · Đồng đều {Number(aiRaw.uniformityPercent).toFixed(1)}%
                </span>
              )}
            </p>
          )}

          <div className="mt-auto flex items-end justify-between gap-3 border-t border-sky-900/10 pt-4">
            <div>
              <p className="text-[11px] text-slate-500">Đơn giá niêm yết</p>
              <p className="mt-0.5 flex flex-wrap items-baseline gap-1 font-mono text-lg font-bold text-sky-800">
                <span>{formatNumber(lot.price)}</span>
                <span className="font-sans text-xs font-normal text-slate-500">
                  {lot.currency}/{lot.unit}
                </span>
              </p>
            </div>
            <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-600 text-white transition duration-300 group-hover:bg-sky-700">
              <ArrowUpRightIcon className="h-4 w-4" />
            </span>
          </div>
        </div>
      </article>
    </Link>
  );
};

const HomePage = () => {
  const { isAuthenticated, user, connectWallet, isLoading } = useAuth();
  const [featuredLots, setFeaturedLots] = useState([]);
  const [isOfflinePreview, setIsOfflinePreview] = useState(false);

  useEffect(() => {
    let ignore = false;
    const loadFeatured = async () => {
      await Promise.resolve();
      try {
        const res = await getLots({ page: 1, limit: 4, sortBy: "newest" });
        if (ignore) return;
        const payload =
          res.data?.data?.result ??
          res.data?.result ??
          res.data?.data ??
          res.data;
        const list = Array.isArray(payload?.lots)
          ? payload.lots
          : Array.isArray(payload)
            ? payload
            : [];
        setFeaturedLots(list.slice(0, 4));
        setIsOfflinePreview(false);
      } catch (err) {
        if (ignore) return;
        if (isNetworkOfflineError(err)) {
          setFeaturedLots(DEMO_SHOWCASE_LOTS.slice(0, 4));
          setIsOfflinePreview(true);
        }
      }
    };
    loadFeatured();
    return () => {
      ignore = true;
    };
  }, []);

  return (
    <div className="relative overflow-hidden">
      {/* =========================================================
          1. OPEN OCEAN EDITORIAL HERO (AIRY & UNCLUTTERED)
          ========================================================= */}
      <section className="relative flex min-h-[84dvh] flex-col justify-between overflow-hidden pt-14 pb-28 text-white sm:pt-20 sm:pb-34">
        <OceanBackdrop variant="hero" showBottomWaves />

        <div className="relative z-10 mx-auto w-full max-w-[1640px] px-4 sm:px-7 lg:px-10">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-3 text-cyan-200/90">
              <svg
                width="36"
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
                ShrimpChain · Hải trình Thủy sản Minh bạch
              </span>
            </div>

            <h1 className="mt-5 text-4xl font-bold leading-[1.08] text-white sm:text-6xl lg:text-[64px]">
              Sàn giao dịch thủy sản{" "}
              <span className="italic font-semibold text-cyan-200">
                giữa lòng Đại dương Số
              </span>
            </h1>

            <p className="mt-6 max-w-2xl text-base leading-[1.8] text-sky-100/90 sm:text-lg">
              Kiểm định tự động từng mẻ tôm thương phẩm xuất khẩu và khay giống
              Post-Larvae bằng thị giác máy tính đa tỉ lệ, niêm phong hồ sơ gốc
              trên IPFS và bảo chứng thanh toán qua hợp đồng thông minh Escrow.
            </p>

            <div className="mt-9 flex flex-wrap items-center gap-4">
              <Link
                to="/marketplace"
                id="hero-explore-marketplace"
                className="btn-ocean-pearl group"
              >
                <span>Khám phá Marketplace</span>
                <ArrowRightIcon className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" />
              </Link>

              {!isAuthenticated ? (
                <button
                  type="button"
                  id="hero-connect-wallet"
                  onClick={connectWallet}
                  disabled={isLoading}
                  className="btn-ocean-foam"
                >
                  <WalletIcon className="h-4 w-4 text-cyan-300" />
                  <span>
                    {isLoading ? "Đang kết nối..." : "Kết nối ví MetaMask"}
                  </span>
                </button>
              ) : user?.role === "FARMER" ? (
                <Link to="/sell" className="btn-ocean-foam">
                  <span>Đăng bán lô tôm mới</span>
                </Link>
              ) : (
                <Link to="/profile" className="btn-ocean-foam">
                  <span>Hồ sơ giao dịch của tôi</span>
                </Link>
              )}
            </div>
          </div>

          {/* Open Borderless Ocean Telemetry Strip */}
          <div className="mt-16 grid grid-cols-2 gap-y-8 border-t border-sky-200/20 pt-8 lg:grid-cols-4 lg:gap-y-0 lg:divide-x lg:divide-sky-200/20">
            {HERO_METRICS.map((item, idx) => (
              <div
                key={item.value}
                className={
                  idx === 0
                    ? "pr-4 lg:pr-8"
                    : idx === HERO_METRICS.length - 1
                      ? "pl-4 lg:pl-8"
                      : "px-4 lg:px-8"
                }
              >
                <p className="font-editorial text-2xl font-bold text-cyan-200 sm:text-3xl">
                  {item.value}
                </p>
                <p className="mt-1 text-sm font-medium text-white">
                  {item.label}
                </p>
                <p className="mt-0.5 font-mono text-[11px] text-sky-200/70">
                  {item.sub}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* =========================================================
          2. OPEN 4-COLUMN HORIZONTAL WORKFLOW (NO BOXES, LEVEL GRID)
          ========================================================= */}
      <section className="relative z-10 mx-auto max-w-[1640px] px-4 py-16 sm:px-7 lg:px-10">
        <div className="border-b border-sky-900/12 pb-8">
          <p className="font-editorial text-sm italic text-sky-700">
            Quy trình khép kín trên mặt nước
          </p>
          <h2 className="mt-1 text-3xl font-bold text-slate-900 sm:text-4xl">
            Bốn nhịp xác thực từ{" "}
            <span className="italic text-sky-700">đầm nuôi đến cảng biển</span>
          </h2>
        </div>

        <div className="mt-10 grid items-start gap-8 sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-sky-900/10">
          {WORKFLOW_STEPS.map((item, idx) => (
            <div
              key={item.num}
              className={idx === 0 ? "lg:pr-6" : "lg:px-6"}
            >
              <div className="flex items-baseline justify-between">
                <span className="font-editorial text-4xl italic font-semibold text-sky-600/45">
                  {item.num}
                </span>
                <span className="font-mono text-[11px] text-sky-800/70">
                  {item.phase}
                </span>
              </div>
              <h3 className="font-editorial mt-4 text-xl font-bold leading-snug text-slate-900">
                {item.title}
              </h3>
              <p className="mt-2.5 text-sm leading-[1.7] text-slate-600">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* =========================================================
          3. EDITORIAL MAGAZINE SPREADS (2 HÌNH SO LE CHÉO NHAU — CÂN ĐỐI)
          ========================================================= */}
      <section className="relative z-10 mx-auto max-w-[1480px] space-y-16 px-4 py-10 sm:px-7 lg:px-10">
        {/* Spread 1: Commercial Export Shrimp (Hình Trái — Chữ Phải) */}
        <div className="grid items-center gap-9 lg:grid-cols-2 lg:gap-14">
          <div className="relative">
            <span
              aria-hidden="true"
              className="ocean-bubble -right-3 -top-3 absolute z-10 h-7 w-7"
            />
            <div className="overflow-hidden rounded-[26px] shadow-[0_20px_46px_-14px_rgba(3,75,120,0.28)]">
              <img
                src="/home-commercial-conveyor.jpg"
                alt="Kiểm định Tôm Thương Phẩm trên băng chuyền"
                className="h-[250px] w-full object-cover sm:h-[320px]"
              />
            </div>
          </div>

          <div>
            <p className="font-mono text-xs tracking-wider text-sky-700">
              BĂNG CHUYỀN THU HOẠCH · VND/KG &amp; USDT/KG
            </p>
            <h2 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl lg:text-[34px]">
              Tôm Thương Phẩm{" "}
              <span className="italic text-sky-700">Xuất Khẩu</span>
            </h2>
            <p className="mt-3.5 text-[15px] leading-[1.75] text-slate-600">
              Theo dõi đa đối tượng trượt qua vạch đếm tự động (Auto-Axis CrossX
              / CrossY), ước lượng chính xác số con/kg, đo chiều dài trung bình
              từng cá thể và cảnh báo tức thì nếu phát hiện{" "}
              <strong className="text-slate-900">Tôm Xô / Lẫn Cỡ</strong>.
            </p>

            <dl className="mt-6 grid grid-cols-3 divide-x divide-sky-900/12 border-y border-sky-900/12 py-3.5">
              <div className="pr-4">
                <dt className="text-xs font-semibold text-slate-900">
                  Tôm Loại 1
                </dt>
                <dd className="mt-1 font-mono text-xs text-sky-700">
                  ≤ 30 con/kg
                </dd>
              </div>
              <div className="px-4">
                <dt className="text-xs font-semibold text-slate-900">
                  Tôm Loại 2
                </dt>
                <dd className="mt-1 font-mono text-xs text-sky-700">
                  31 – 50 con/kg
                </dd>
              </div>
              <div className="pl-4">
                <dt className="text-xs font-semibold text-amber-800">
                  Ngưỡng báo Xô
                </dt>
                <dd className="mt-1 font-mono text-xs text-amber-700">
                  Đồng đều &lt; 80%
                </dd>
              </div>
            </dl>
          </div>
        </div>

        {/* Spread 2: Post-Larvae Seed Shrimp (Chữ Trái — Hình Phải) */}
        <div className="grid items-center gap-9 lg:grid-cols-2 lg:gap-14">
          <div className="order-2 lg:order-1">
            <p className="font-mono text-xs tracking-wider text-teal-800">
              LƯỚI VI ĐIỂM 2×2 · KHAY TRẮNG 1280PX · VND/VẠN CON
            </p>
            <h2 className="mt-2 text-2xl font-bold text-slate-900 sm:text-3xl lg:text-[34px]">
              Đàn Tôm Giống{" "}
              <span className="italic text-teal-700">Siêu Nhỏ (Post-Larvae)</span>
            </h2>
            <p className="mt-3.5 text-[15px] leading-[1.75] text-slate-600">
              Tách biệt từng cá thể tôm bột mảnh li ti trên khay kiểm toán trại
              giống, đo chiều dài chính xác đến từng{" "}
              <strong className="text-slate-900">milimet (PL8–PL16)</strong> và
              đối chiếu biểu giá xuất trại minh bạch cho người nuôi.
            </p>

            <dl className="mt-6 grid grid-cols-3 divide-x divide-sky-900/12 border-y border-sky-900/12 py-3.5">
              <div className="pr-4">
                <dt className="text-xs font-semibold text-slate-900">
                  Giống Lớn
                </dt>
                <dd className="mt-1 font-mono text-xs text-teal-700">
                  ≥ 12 mm · 180đ
                </dd>
              </div>
              <div className="px-4">
                <dt className="text-xs font-semibold text-slate-900">
                  Giống Vừa
                </dt>
                <dd className="mt-1 font-mono text-xs text-teal-700">
                  9–12 mm · 140đ
                </dd>
              </div>
              <div className="pl-4">
                <dt className="text-xs font-semibold text-slate-900">
                  Giống Nhỏ
                </dt>
                <dd className="mt-1 font-mono text-xs text-teal-700">
                  &lt; 9 mm · 105đ
                </dd>
              </div>
            </dl>
          </div>

          <div className="relative order-1 lg:order-2">
            <span
              aria-hidden="true"
              style={{ animationDelay: "1.4s" }}
              className="ocean-bubble -left-3 -bottom-3 absolute z-10 h-7 w-7"
            />
            <div className="overflow-hidden rounded-[26px] shadow-[0_20px_46px_-14px_rgba(3,75,120,0.28)]">
              <img
                src="/home-seed-postlarvae.jpg"
                alt="Kiểm định Tôm Giống Post-Larvae siêu nhỏ trên khay trắng"
                className="h-[250px] w-full object-cover sm:h-[320px]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================
          4. FEATURED MARINE LOTS — CLEAN LEVEL 4-COLUMN GRID
          ========================================================= */}
      {featuredLots.length > 0 && (
        <section className="relative z-10 mx-auto max-w-[1640px] px-4 py-12 sm:px-7 lg:px-10">
          <div className="mb-9 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-editorial text-sm italic text-sky-700">
                Mẻ lưới vừa cập bến
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-3">
                <h2 className="text-3xl font-bold text-slate-900 sm:text-4xl">
                  Lô thủy sản tiêu biểu trên sàn
                </h2>
                {isOfflinePreview && (
                  <span className="rounded-full border border-sky-300 bg-sky-100/90 px-3 py-0.5 text-[11px] font-semibold text-sky-800">
                    Dữ liệu mẫu minh họa
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-sm text-slate-600">
                Mỗi lô hàng đều đi kèm chỉ số kích cỡ AI, mã hồ sơ IPFS và bảo
                lãnh hợp đồng thông minh.
              </p>
            </div>

            <Link
              to="/marketplace"
              className="group inline-flex items-center gap-2 text-sm font-semibold text-sky-800 transition hover:text-sky-950"
            >
              <span>Xem toàn bộ Marketplace</span>
              <ArrowRightIcon className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {featuredLots.map((lot) => (
              <FeaturedLotCard key={lot.id} lot={lot} />
            ))}
          </div>
        </section>
      )}

      {/* =========================================================
          4. OPEN HORIZON CALL-TO-ACTION (CLEAN & SYMMETRICAL)
          ========================================================= */}
      <section className="relative z-10 mx-auto max-w-[1640px] px-4 pt-6 pb-20 sm:px-7 lg:px-10">
        <div className="relative overflow-hidden rounded-[32px] px-6 py-14 text-center text-white shadow-2xl sm:px-14 sm:py-18">
          <OceanBackdrop variant="hero" />
          <div className="relative z-10 mx-auto max-w-2xl">
            <p className="font-editorial text-base italic text-cyan-200">
              Khởi hành mùa vụ minh bạch
            </p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight sm:text-[42px]">
              Sẵn sàng đưa chuỗi cung ứng vươn ra{" "}
              <span className="italic text-cyan-200">Đại dương Số?</span>
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-sky-100/90 sm:text-base">
              Kết nối ví MetaMask để đặt mua các lô tôm đạt chuẩn xuất khẩu
              hoặc đăng ký hồ sơ Trang trại ngay hôm nay.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link to="/marketplace" className="btn-ocean-pearl">
                <span>Mở Sàn Giao Dịch</span>
                <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};

export default HomePage;
