// src/pages/LotDetailPage.jsx
// Chi tiết lô tôm — Phong cách Hồ sơ Hải trình & Bản đồ Quang học Đại dương:
// - Loại bỏ hoàn toàn bố cục đóng nhiều khối hộp chồng chéo
// - Tiêu đề mở giữa lòng đại dương kèm sóng vỗ bờ chuyển tiếp mượt xuống sân khấu hình ảnh
// - Cột trái: Dòng chảy 4 chương thoáng mở + Khay nước phát quang 4×4 (Bioluminescent Optical Tray) cho Tôm Giống PL
// - Cột phải: Sổ giao dịch Kính biển neo cố định (Sticky Trade Ledger) không hộp con

import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeftIcon,
  ArrowTopRightOnSquareIcon,
  CheckBadgeIcon,
  ClockIcon,
  DocumentCheckIcon,
  ExclamationTriangleIcon,
  MapPinIcon,
  PlayCircleIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  StarIcon,
  UserCircleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { StarIcon as StarSolid } from "@heroicons/react/24/solid";
import OceanBackdrop from "../components/layout/OceanBackdrop";
import { getLotById } from "../api/lot.api";
import { createOrder } from "../api/order.api";
import { getReviewsByLotId } from "../api/review.api";
import { useAuth } from "../hooks/useAuth";
import { useContract } from "../hooks/useContract";
import {
  formatAddress,
  formatConfidencePct,
  formatDate,
  formatTxHash,
  getEtherscanAddressUrl,
  getEtherscanTxUrl,
  getIpfsGatewayUrl,
  normalizeConfidencePctNum,
} from "../utils/format";
import {
  DEMO_SHOWCASE_LOTS,
  isNetworkOfflineError,
} from "../constants/demoShowcaseLots";
import { VIETNAM_SHRIMP_LABELS } from "../constants/vietnamShrimpSpecies";

const fallbackImage =
  "https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=1200&q=85";

const SHRIMP_TYPE_LABELS = VIETNAM_SHRIMP_LABELS;

const formatNumber = (value) => Number(value || 0).toLocaleString("vi-VN");

const isVideoMedia = (media) =>
  media?.media_type === "VIDEO" ||
  media?.file_type?.startsWith("video/") ||
  /\.(mp4|webm|mov)(\?.*)?$/i.test(media?.file_url || "");

const isPdfMedia = (media) =>
  media?.media_type === "DOCUMENT" ||
  media?.file_type === "application/pdf" ||
  /\.pdf(\?.*)?$/i.test(media?.file_url || "");

/* ============================================
   BUY MODAL (REAL API, NO LOCALSTORAGE HACK)
   ============================================ */
const BuyModalContent = ({ onClose, lot }) => {
  const { isAuthenticated, user } = useAuth();
  const [quantity, setQuantity] = useState("");
  const [recipientName, setRecipientName] = useState(
    () => user?.full_name || "",
  );
  const [recipientPhone, setRecipientPhone] = useState(() => user?.phone || "");
  const [shippingAddress, setShippingAddress] = useState(
    () => user?.headquarters_address || "",
  );
  const [requestedDeliveryDate, setRequestedDeliveryDate] = useState("");
  const [needEInvoice, setNeedEInvoice] = useState(Boolean(user?.tax_code));
  const [invoiceCompany, setInvoiceCompany] = useState(
    () => user?.company || "",
  );
  const [invoiceTaxCode, setInvoiceTaxCode] = useState(
    () => user?.tax_code || "",
  );
  const [invoiceAddress, setInvoiceAddress] = useState(
    () => user?.headquarters_address || "",
  );
  const [notes, setNotes] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(null);

  const isRetailUser = String(user?.role || "").toUpperCase() === "USER";
  const isSeedLot =
    String(lot.shrimp_stage || "").toLowerCase() === "seed" ||
    String(lot.unit || "").toLowerCase().includes("vạn");
  const retailMaxQty = isSeedLot ? 2 : 20;

  const maxQty = Number(lot.quantity) || 0;
  const moq =
    lot.min_order_quantity != null && Number(lot.min_order_quantity) > 0
      ? Number(lot.min_order_quantity)
      : 0;
  const unitPrice = Number(lot.price) || 0;
  const vatPercent = Number(lot.vat_percent || 0);
  const qtyNum = Number(quantity) || 0;
  const subtotalNum = qtyNum * unitPrice;
  const vatNum = vatPercent > 0 ? (subtotalNum * vatPercent) / 100 : 0;
  const grandTotalNum = subtotalNum + vatNum;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!isAuthenticated) {
      setError("Bạn cần kết nối ví MetaMask để đặt hàng.");
      return;
    }
    const qty = Number(quantity);
    if (!qty || qty <= 0) {
      setError("Vui lòng nhập số lượng hợp lệ.");
      return;
    }
    if (isRetailUser) {
      if (qty > retailMaxQty) {
        setError(
          `Tài khoản Khách hàng lẻ (USER) chỉ được đặt mua tối đa ${retailMaxQty} ${lot.unit}. Muốn mua sỉ B2B số lượng lớn & xuất hóa đơn VAT, hãy nộp hồ sơ KYB nâng cấp lên Doanh nghiệp (BUYER) tại trang Hồ sơ.`,
        );
        return;
      }
    } else if (moq > 0 && maxQty >= moq && qty < moq) {
      setError(
        `Đơn hàng B2B yêu cầu số lượng đặt tối thiểu (MOQ) là ${formatNumber(moq)} ${lot.unit}.`,
      );
      return;
    }
    if (qty > maxQty) {
      setError(
        `Số lượng tối đa hiện có là ${formatNumber(maxQty)} ${lot.unit}.`,
      );
      return;
    }
    if (
      !shippingAddress.trim() ||
      !recipientName.trim() ||
      !recipientPhone.trim()
    ) {
      setError(
        "Vui lòng nhập đầy đủ Người nhận, Số điện thoại và Địa chỉ kho nhận hàng B2B.",
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await createOrder({
        lotId: Number(lot.id),
        quantity: qty,
        recipient_name: recipientName.trim(),
        recipient_phone: recipientPhone.trim(),
        shipping_address: shippingAddress.trim(),
        requested_delivery_date: requestedDeliveryDate || undefined,
        invoice_company_name: !isRetailUser && needEInvoice ? invoiceCompany.trim() : undefined,
        invoice_tax_code: !isRetailUser && needEInvoice ? invoiceTaxCode.trim() : undefined,
        invoice_address: !isRetailUser && needEInvoice ? invoiceAddress.trim() : undefined,
        notes: notes.trim() || undefined,
      });
      const order = res.data?.data?.result ?? res.data?.data ?? res.data;
      setSuccess(order || { ok: true });
    } catch (err) {
      setError(
        err.response?.data?.message ||
        "Có lỗi xảy ra khi đặt hàng. Vui lòng thử lại.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const fieldCls =
    "w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:ring-2 focus:ring-sky-100";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-[28px] bg-white p-6 shadow-[var(--shadow-float)]">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4">
          <div>
            <h3 className="font-editorial text-lg font-bold text-slate-900">
              Tạo Đơn Đặt Hàng B2B &amp; Ký Quỹ Escrow
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Khai báo thông tin giao nhận chuỗi lạnh, hóa đơn VAT và khởi tạo PO
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              onClose();
              setSuccess(null);
              setError("");
              setQuantity("");
            }}
            className="rounded-full p-1.5 text-slate-400 transition hover:bg-slate-100"
          >
            <XMarkIcon className="h-5 w-5" />
          </button>
        </div>

        {success ? (
          <div className="mt-5 space-y-4 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
              <ShieldCheckIcon className="h-7 w-7" />
            </div>
            <h4 className="font-editorial text-lg font-bold text-slate-900">
              Khởi tạo PO B2B {success.order_code || ""} thành công!
            </h4>
            <p className="text-sm text-slate-500">
              Đơn hàng đang chờ khóa cọc. Vào trang <strong>Đặt hàng</strong> để
              ký khóa tiền bảo lãnh Escrow qua ví MetaMask.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setSuccess(null);
                  setQuantity("");
                }}
                className="flex-1 rounded-full border border-slate-200 bg-white py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Đóng
              </button>
              <Link to="/orders" className="btn-primary flex-1 justify-center">
                Đến trang Đặt hàng
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            {isRetailUser ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/90 p-3 text-xs text-amber-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-bold">
                    Chế độ Khách hàng lẻ (USER) — Mua tối đa {retailMaxQty} {lot.unit}, không xuất VAT
                  </span>
                  <Link
                    to="/profile"
                    onClick={onClose}
                    className="rounded-lg bg-amber-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-amber-700"
                  >
                    Nâng cấp lên Doanh nghiệp (BUYER) →
                  </Link>
                </div>
                <p className="mt-1 text-[11px] text-amber-800">
                  Khách hàng Doanh nghiệp (BUYER đã duyệt KYB MST/GPKD) mới được đặt mua sỉ B2B số lượng lớn &amp; xuất hóa đơn VAT điện tử.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900">
                <span className="font-bold">
                  Khách hàng Doanh nghiệp ({user?.role || "BUYER"} · Đã xác minh KYB)
                </span>{" "}
                — Được đặt mua sỉ B2B không giới hạn (≥ MOQ) &amp; xuất hóa đơn VAT điện tử.
              </div>
            )}
            <div className="border-b border-slate-100 pb-3">
              <p className="truncate text-sm font-semibold text-slate-900">
                {lot.title}
              </p>
              <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                <span>
                  Đơn giá:{" "}
                  <strong className="font-mono text-sky-700">
                    {formatNumber(lot.price)} {lot.currency}
                  </strong>{" "}
                  / {lot.unit}
                </span>
                <span className="text-slate-300">|</span>
                <span>
                  Khả dụng:{" "}
                  <strong>
                    {formatNumber(lot.quantity)} {lot.unit}
                  </strong>
                </span>
                {moq > 0 && (
                  <>
                    <span className="text-slate-300">|</span>
                    <span className="font-semibold text-amber-700">
                      MOQ: {formatNumber(moq)} {lot.unit}
                    </span>
                  </>
                )}
                {vatPercent > 0 && (
                  <>
                    <span className="text-slate-300">|</span>
                    <span>VAT: {vatPercent}%</span>
                  </>
                )}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="buy-quantity"
                  className="mb-1 block text-xs font-semibold text-slate-700"
                >
                  Số lượng đặt mua ({lot.unit}){" "}
                  <span className="text-red-500">*</span>
                </label>
                <input
                  id="buy-quantity"
                  type="number"
                  min={moq > 0 && maxQty >= moq ? moq : 0.1}
                  max={maxQty}
                  step="any"
                  value={quantity}
                  onChange={(e) => {
                    setQuantity(e.target.value);
                    setError("");
                  }}
                  placeholder={
                    moq > 0
                      ? `Từ ${formatNumber(moq)} đến ${formatNumber(maxQty)}`
                      : `Tối đa ${formatNumber(maxQty)}`
                  }
                  className={fieldCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Ngày yêu cầu giao hàng
                </label>
                <input
                  type="date"
                  value={requestedDeliveryDate}
                  onChange={(e) => setRequestedDeliveryDate(e.target.value)}
                  className={fieldCls}
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Người nhận hàng tại kho <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={recipientName}
                  onChange={(e) => setRecipientName(e.target.value)}
                  placeholder="Họ tên thủ kho / cán bộ nhận"
                  className={fieldCls}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  SĐT liên hệ giao nhận <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  value={recipientPhone}
                  onChange={(e) => setRecipientPhone(e.target.value)}
                  placeholder="0912345678"
                  className={fieldCls}
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Địa chỉ kho lạnh / Trại nhận hàng{" "}
                <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={shippingAddress}
                onChange={(e) => setShippingAddress(e.target.value)}
                placeholder="VD: Kho lạnh Lô B2, KCN Sông Đốc, H. Trần Văn Thời, Cà Mau"
                className={fieldCls}
              />
            </div>

            <div className="border-y border-slate-100 py-3">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="checkbox"
                  checked={needEInvoice}
                  onChange={(e) => setNeedEInvoice(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-sky-600"
                />
                Yêu cầu xuất Hóa đơn GTGT điện tử (E-Invoice B2B)
              </label>

              {needEInvoice && (
                <div className="mt-3 space-y-2.5">
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    <input
                      type="text"
                      value={invoiceCompany}
                      onChange={(e) => setInvoiceCompany(e.target.value)}
                      placeholder="Tên pháp nhân trên hóa đơn"
                      className={fieldCls}
                    />
                    <input
                      type="text"
                      value={invoiceTaxCode}
                      onChange={(e) => setInvoiceTaxCode(e.target.value)}
                      placeholder="Mã số thuế (VD: 2000393273)"
                      className={fieldCls}
                    />
                  </div>
                  <input
                    type="text"
                    value={invoiceAddress}
                    onChange={(e) => setInvoiceAddress(e.target.value)}
                    placeholder="Địa chỉ đăng ký thuế xuất hóa đơn"
                    className={fieldCls}
                  />
                </div>
              )}
            </div>

            <div>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ghi chú kiểm dịch / yêu cầu xe lạnh đặc biệt (tùy chọn)"
                className={fieldCls}
              />
            </div>

            {qtyNum > 0 && (
              <div className="space-y-1 border-t border-slate-100 pt-3 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Tiền hàng trước thuế:</span>
                  <span className="font-mono font-semibold">
                    {formatNumber(subtotalNum)} {lot.currency}
                  </span>
                </div>
                {vatPercent > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Thuế GTGT ({vatPercent}%):</span>
                    <span className="font-mono font-semibold">
                      {formatNumber(vatNum)} {lot.currency}
                    </span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-1 font-bold text-teal-800">
                  <span>Tổng thanh toán khóa Escrow:</span>
                  <span className="font-mono text-sm">
                    {formatNumber(grandTotalNum)} {lot.currency}
                  </span>
                </div>
              </div>
            )}

            {error && (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
                {error}
              </p>
            )}

            <div className="flex gap-3 border-t border-slate-100 pt-3">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  setError("");
                  setQuantity("");
                }}
                className="flex-1 rounded-full border border-slate-200 bg-white py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                id="buy-confirm-btn"
                disabled={isSubmitting || !quantity}
                className="btn-primary flex-1 justify-center"
              >
                {isSubmitting ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    Đang khởi tạo PO...
                  </>
                ) : (
                  <>
                    <ShoppingBagIcon className="h-4 w-4" /> Tạo PO &amp; Đặt mua
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};

const BuyModal = (props) => {
  if (!props.isOpen || !props.lot) return null;
  return <BuyModalContent {...props} />;
};

/* ============================================
   MAIN LOT DETAIL PAGE
   ============================================ */
const LotDetailPage = () => {
  const { id } = useParams();
  const { isAuthenticated, user } = useAuth();
  const { chainId, contractAddress, isMockMode, networkLabel } = useContract();

  const [lot, setLot] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeMediaIndex, setActiveMediaIndex] = useState(0);
  const [isBuyModalOpen, setIsBuyModalOpen] = useState(false);

  useEffect(() => {
    let ignore = false;
    const fetchAll = async () => {
      await Promise.resolve();
      if (ignore) return;
      setIsLoading(true);
      setError("");

      if (String(id).startsWith("demo-")) {
        const demoLot = DEMO_SHOWCASE_LOTS.find(
          (item) => String(item.id) === String(id),
        );
        if (demoLot && !ignore) {
          setLot(demoLot);
          setReviews(demoLot.reviews || []);
          setActiveMediaIndex(0);
          setIsLoading(false);
          return;
        }
      }

      try {
        const [lotRes, reviewsRes] = await Promise.allSettled([
          getLotById(id),
          getReviewsByLotId(id),
        ]);

        if (lotRes.status === "rejected") {
          if (isNetworkOfflineError(lotRes.reason)) {
            const fallbackDemo =
              DEMO_SHOWCASE_LOTS.find(
                (item) => String(item.id) === String(id),
              ) || DEMO_SHOWCASE_LOTS[0];
            if (fallbackDemo && !ignore) {
              setLot(fallbackDemo);
              setReviews(fallbackDemo.reviews || []);
              setActiveMediaIndex(0);
              return;
            }
          }
          throw lotRes.reason;
        }

        const payload =
          lotRes.value.data?.data?.result ??
          lotRes.value.data?.result ??
          lotRes.value.data?.data ??
          lotRes.value.data;
        const fetchedLot = payload?.lot ?? payload;

        let fetchedReviews = Array.isArray(fetchedLot?.reviews)
          ? fetchedLot.reviews
          : [];
        if (reviewsRes.status === "fulfilled") {
          const revData =
            reviewsRes.value.data?.data?.reviews ??
            reviewsRes.value.data?.reviews ??
            reviewsRes.value.data?.data ??
            reviewsRes.value.data;
          if (Array.isArray(revData)) {
            fetchedReviews = revData;
          }
        }

        if (!ignore) {
          setLot(fetchedLot);
          setReviews(fetchedReviews);
          setActiveMediaIndex(0);
        }
      } catch (requestError) {
        if (!ignore) {
          setError(
            requestError?.response?.data?.message ||
            "Không thể tải thông tin lô hàng. Vui lòng thử lại.",
          );
        }
      } finally {
        if (!ignore) setIsLoading(false);
      }
    };

    fetchAll();
    return () => {
      ignore = true;
    };
  }, [id]);

  const reviewStats = useMemo(() => {
    if (!reviews.length) return { count: 0, average: 0 };
    const sum = reviews.reduce((acc, r) => acc + (Number(r.rating) || 0), 0);
    return {
      count: reviews.length,
      average: Number((sum / reviews.length).toFixed(1)),
    };
  }, [reviews]);

  if (isLoading) {
    return (
      <main className="min-h-screen pb-20">
        <div className="mx-auto max-w-7xl px-5 py-12 sm:px-8">
          <div className="skeleton mb-8 h-5 w-48" />
          <div className="skeleton mb-10 h-12 w-3/4" />
          <div className="grid gap-12 lg:grid-cols-[1.34fr_0.66fr]">
            <div className="skeleton aspect-[1.42] rounded-[28px]" />
            <div className="ocean-glass ocean-wave-sidebar space-y-5 p-8">
              <div className="skeleton h-4 w-1/3" />
              <div className="skeleton h-10 w-3/5" />
              <div className="skeleton h-32 w-full" />
              <div className="skeleton h-12 w-full rounded-full" />
            </div>
          </div>
        </div>
      </main>
    );
  }

  if (error || !lot) {
    return (
      <main className="flex min-h-screen items-center justify-center px-5 text-center">
        <div className="space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-100 text-red-500">
            <ExclamationTriangleIcon className="h-8 w-8" />
          </div>
          <p className="font-editorial text-xl font-bold text-slate-800">
            {error || "Không tìm thấy lô hàng yêu cầu."}
          </p>
          <Link
            to="/marketplace"
            className="inline-flex items-center gap-2 text-sm font-semibold text-sky-700 transition hover:text-sky-900"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            Quay lại Marketplace
          </Link>
        </div>
      </main>
    );
  }

  const isOwner =
    user && lot?.farmer_id && String(lot.farmer_id) === String(user.id);
  const isAdmin = user?.role === "ADMIN";
  const isRestrictedStatus =
    lot?.status === "DRAFT" ||
    lot?.status === "LOCKED" ||
    lot?.status === "HIDDEN";

  if (isRestrictedStatus && !isOwner && !isAdmin) {
    const statusMeta = {
      DRAFT: {
        title: "Lô hàng chưa được mở bán công khai",
        desc: "Lô hàng đang ở trạng thái Nháp, chờ hoàn tất xác thực.",
      },
      LOCKED: {
        title: "Lô hàng đang tạm khóa",
        desc: "Lô hàng hiện không khả dụng cho giao dịch mới.",
      },
      HIDDEN: {
        title: "Lô hàng đã bị ẩn khỏi Marketplace",
        desc: "Lô hàng này đã bị quản trị viên tạm ẩn để kiểm duyệt.",
      },
    };
    const meta = statusMeta[lot.status] || statusMeta.LOCKED;
    return (
      <main className="flex min-h-screen items-center justify-center px-5 text-center">
        <div className="space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-amber-600">
            <ExclamationTriangleIcon className="h-8 w-8" />
          </div>
          <h2 className="font-editorial text-2xl font-bold text-slate-800">
            {meta.title}
          </h2>
          <p className="mx-auto max-w-xs text-sm text-slate-500">{meta.desc}</p>
          <Link
            to="/marketplace"
            className="inline-flex items-center gap-2 text-sm font-semibold text-sky-700 transition hover:text-sky-900"
          >
            <ArrowLeftIcon className="h-4 w-4" />
            Quay lại Marketplace
          </Link>
        </div>
      </main>
    );
  }

  const allMedia = lot.lot_media || [];
  const visualMedia = allMedia.filter((m) => !isPdfMedia(m));
  const pdfMedia = allMedia.find((m) => isPdfMedia(m));

  const activeMedia = visualMedia[activeMediaIndex] || visualMedia[0];
  const displayImage =
    activeMedia?.thumbail_url ||
    (!isVideoMedia(activeMedia) ? activeMedia?.file_url : null) ||
    visualMedia.find((m) => !isVideoMedia(m))?.file_url ||
    fallbackImage;

  const sellerWallet = lot.user?.wallet_address;
  const sellerName = lot.user?.full_name || "Trang trại Mezon";
  const certBadge = lot.export_certification || lot.certification || null;

  // IPFS & Proof URLs
  const ipfsMeta = lot.ipfs_metadata || null;
  const metadataCid = ipfsMeta?.cid || "";
  const videoCid = ipfsMeta?.video_cid || "";
  const videoMediaItem = allMedia.find((m) => isVideoMedia(m));
  const ipfsVideoUrl =
    getIpfsGatewayUrl(videoMediaItem?.file_url || "") ||
    getIpfsGatewayUrl(videoCid);

  const certificateCid =
    lot.certificate_cid || ipfsMeta?.certificate_cid || "";
  const certificatePdfUrl =
    getIpfsGatewayUrl(lot.certificate_url || pdfMedia?.file_url || "") ||
    getIpfsGatewayUrl(certificateCid);

  const bcRecord = Array.isArray(lot.blockchain_records)
    ? lot.blockchain_records[0]
    : lot.blockchain_records || null;
  const txHash =
    bcRecord?.tx_hash || bcRecord?.metadate_hash || lot.tx_hash || "";
  const resolvedContract = bcRecord?.smart_contract || contractAddress || "";
  const etherscanTxUrl = getEtherscanTxUrl(txHash, chainId);
  const etherscanContractUrl = getEtherscanAddressUrl(
    resolvedContract,
    chainId,
  );

  // AI Data Extraction (Zero Freshness)
  const ai = lot.ai_analysis || null;
  const aiRaw = ai?.ai_result?.aggregated || ai?.ai_result || {};
  const isSeedShrimp =
    aiRaw?.shrimpStage === "seed" ||
    lot.shrimp_type === "Tom-Giong" ||
    lot.unit === "con" ||
    lot.unit === "vạn con";

  const confidenceRaw = ai?.confidence ?? aiRaw?.averageDetectionConfidence;
  const confidencePctText = formatConfidencePct(confidenceRaw);
  const confidencePctNum = normalizeConfidencePctNum(confidenceRaw);

  const gradeText =
    ai?.quality_grade ||
    aiRaw?.grade ||
    (isSeedShrimp ? "Tôm Giống Đạt Chuẩn" : "Đã kiểm định kích cỡ");
  const isMixedWarning = /xô|lẫn|không đều/i.test(gradeText);

  const shrimpCount = ai?.shrimp_count ?? aiRaw?.shrimpCount ?? 0;
  const avgSizeCm = Number(ai?.average_size ?? aiRaw?.averageSize ?? 0);
  const avgSizeMm = Number(
    aiRaw?.averageSizeMm ?? (avgSizeCm > 0 ? avgSizeCm * 10 : 0),
  );
  const sizePerKg =
    aiRaw?.sizePerKg != null ? Number(aiRaw.sizePerKg) : null;
  const uniformityPct =
    aiRaw?.uniformityPercent != null
      ? Number(aiRaw.uniformityPercent)
      : null;

  const pricingUnit =
    aiRaw?.pricingUnit || (isSeedShrimp ? "VND/con" : "VND/kg");
  const suggestedPrice =
    aiRaw?.suggestedUnitPrice ?? aiRaw?.suggestedPricePerKg ?? null;
  const estimatedTotalValue = aiRaw?.estimatedTotalValue ?? null;

  const specRows = [
    {
      label: "Loài thủy sản",
      value:
        SHRIMP_TYPE_LABELS[lot.shrimp_type] || lot.shrimp_type || "Tôm sạch",
    },
    {
      label: "Phân nhóm kiểm định",
      value: isSeedShrimp
        ? "Tôm Giống (Khay / Bể Ương PL)"
        : "Tôm Thương Phẩm (Băng Chuyền Phân Cỡ)",
    },
    { label: "Mã lô nội bộ (Batch)", value: lot.batch_code },
    {
      label: "Mã ao / Bể xuất trại",
      value: lot.pond_code || lot.user?.farmer_application?.pond_code,
    },
    {
      label: "Xuất xứ / Tỉnh vùng nuôi",
      value:
        lot.province && lot.origin && !lot.origin.includes(lot.province)
          ? `${lot.origin} (${lot.province})`
          : lot.origin || lot.province || lot.location,
    },
    {
      label: "Đặt hàng tối thiểu (MOQ)",
      value:
        lot.min_order_quantity != null && Number(lot.min_order_quantity) > 0
          ? `${formatNumber(lot.min_order_quantity)} ${lot.unit}`
          : null,
    },
    { label: "Điều kiện giao hàng (Incoterm)", value: lot.incoterm },
    {
      label: "Thuế suất GTGT (VAT)",
      value: lot.vat_percent != null ? `${Number(lot.vat_percent)}%` : null,
    },
    { label: "Quy cách đóng gói B2B", value: lot.packaging_spec },
    { label: "Chuỗi bảo quản lạnh", value: lot.cold_chain_temp },
    {
      label: isSeedShrimp ? "Độ mặn thuần dưỡng" : "Tỷ lệ mạ băng / Độ ẩm",
      value: isSeedShrimp
        ? lot.salinity_ppt != null
          ? `${Number(lot.salinity_ppt)} ‰`
          : null
        : lot.moisture_glaze_pct != null
          ? `${Number(lot.moisture_glaze_pct)}%`
          : null,
    },
    { label: "Số giấy kiểm dịch thủy sản", value: lot.quarantine_cert_no },
    {
      label: "Ngày thu hoạch / Xuất trại",
      value: formatDate(lot.harvest_date),
    },
    { label: "Chứng nhận xuất khẩu", value: certBadge },
  ].filter((row) => row.value);

  const auditSummary = aiRaw?.auditSummary || null;
  const grid4x4Counts = auditSummary?.grid4x4Counts || null;
  const crossingEvents = Array.isArray(auditSummary?.crossingEvents)
    ? auditSummary.crossingEvents
    : [];

  const gridCountsValues = grid4x4Counts
    ? Object.values(grid4x4Counts).map((v) => Number(v) || 0)
    : [];
  const maxCellCount =
    gridCountsValues.length > 0 ? Math.max(...gridCountsValues, 1) : 1;

  return (
    <main className="min-h-screen pb-24">
      {/* =========================================================
          1. IMMERSIVE DEEP-OCEAN SPECIMEN HEADER
          ========================================================= */}
      <section className="relative overflow-hidden pt-8 pb-24 text-white sm:pt-12 sm:pb-30">
        <OceanBackdrop variant="hero" showBottomWaves />

        <div className="relative z-10 mx-auto max-w-[1280px] px-4 sm:px-6 lg:px-8">
          {lot.isDemoPreview && (
            <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-full border border-cyan-300/35 bg-cyan-950/55 px-5 py-2 text-xs text-cyan-100 backdrop-blur-md">
              <span className="font-medium">
                Chế độ xem trước lô mẫu minh họa (Máy chủ Backend đang tắt)
              </span>
              <span className="font-mono text-[11px] text-cyan-300">
                Dữ liệu thật sẽ hiển thị khi bật Backend :5000
              </span>
            </div>
          )}

          {/* Top Breadcrumb & Network Pulse */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              to="/marketplace"
              className="group inline-flex items-center gap-2 text-sm font-medium text-sky-200/90 transition hover:text-white"
            >
              <ArrowLeftIcon className="h-4 w-4 transition-transform group-hover:-translate-x-1" />
              <span>Quay lại vịnh Marketplace</span>
            </Link>

            <span className="inline-flex items-center gap-2 font-mono text-xs text-cyan-200">
              <span
                className={`h-2 w-2 rounded-full ${isMockMode
                  ? "bg-amber-400"
                  : "bg-emerald-400 shadow-[0_0_10px_#34d399]"
                  }`}
              />
              {networkLabel}
            </span>
          </div>

          {/* Editorial Specimen Title */}
          <div className="mt-7 max-w-4xl">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-xs tracking-wider text-cyan-200/90">
              <span>{lot.lote_code || `LOT-${lot.id}`}</span>
              <span className="opacity-40">/</span>
              <span>
                {isSeedShrimp
                  ? "Đàn Giống Post-Larvae"
                  : "Tôm Thương Phẩm Xuất Khẩu"}
              </span>
              {certBadge && (
                <>
                  <span className="opacity-40">/</span>
                  <span className="font-semibold text-emerald-300">
                    Chuẩn {certBadge}
                  </span>
                </>
              )}
            </div>

            <h1 className="font-editorial mt-3 text-3xl font-bold leading-[1.12] text-white sm:text-5xl">
              {lot.title || "Lô thủy sản đạt chuẩn"}
            </h1>

            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-sky-100/85">
              {(lot.origin || lot.location) && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPinIcon className="h-4 w-4 shrink-0 text-cyan-300" />
                  {lot.origin || lot.location}
                </span>
              )}
              <span className="text-sky-200/75">
                {lot.user?.company || sellerName}
                {lot.user?.tax_code ? ` · MST ${lot.user.tax_code}` : ""}
              </span>
              {reviewStats.count > 0 && (
                <span className="inline-flex items-center gap-1 text-amber-300">
                  <StarSolid className="h-4 w-4" />
                  <strong className="font-mono">{reviewStats.average}</strong>
                  <span className="text-sky-200/75">
                    ({reviewStats.count} đánh giá)
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* =========================================================
          2. ASYMMETRIC OPEN EDITORIAL BODY + STICKY TRADE LEDGER
          ========================================================= */}
      <div className="relative z-20 mx-auto -mt-10 max-w-[1280px] px-4 sm:px-6 lg:px-8">
        <div className="grid items-start gap-9 lg:grid-cols-[1fr_380px]">
          {/* =====================================================
              LEFT COLUMN: FRAMELESS MEDIA & OPEN EDITORIAL CHAPTERS
              ===================================================== */}
          <div className="min-w-0 space-y-12">
            {/* Compact Ocean Media Showcase — Full Frame Uncropped */}
            <section aria-label="Hình ảnh và video lô hàng">
              <div className="relative overflow-hidden rounded-2xl bg-[#041829] shadow-[0_20px_44px_-14px_rgba(3,48,86,0.30)]">
                {isVideoMedia(activeMedia) ? (
                  <video
                    key={activeMedia.file_url}
                    controls
                    poster={displayImage}
                    className="h-[300px] w-full bg-[#041829] object-contain sm:h-[370px]"
                  >
                    <source
                      src={getIpfsGatewayUrl(activeMedia.file_url)}
                      type={activeMedia.file_type || undefined}
                    />
                  </video>
                ) : (
                  <img
                    src={getIpfsGatewayUrl(displayImage) || fallbackImage}
                    alt={lot.title || "Lô thủy sản"}
                    className="h-[300px] w-full object-contain sm:h-[370px]"
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = fallbackImage;
                    }}
                  />
                )}

                {/* Minimal Floating Watermark Pill */}
                <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap gap-2">
                  <span className="rounded-full bg-slate-950/70 px-3 py-1 text-[11px] font-medium text-white backdrop-blur-md">
                    {lot.status === "LISTED" || lot.status === "ACTIVE"
                      ? "Đang mở bán"
                      : lot.status === "SOLD"
                        ? "Đã bán hết"
                        : lot.status}
                  </span>
                  {ai && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-white/92 px-3 py-1 text-[11px] font-semibold text-teal-800 shadow-xs backdrop-blur-md">
                      <CheckBadgeIcon className="h-3.5 w-3.5 text-teal-600" />
                      AI {confidencePctText}
                    </span>
                  )}
                </div>
              </div>

              {visualMedia.length > 1 && (
                <div className="mt-4 flex flex-wrap gap-2.5">
                  {visualMedia.slice(0, 6).map((item, index) => (
                    <button
                      key={item.id || item.file_url || index}
                      type="button"
                      id={`media-thumb-${index}`}
                      onClick={() => setActiveMediaIndex(index)}
                      className={`relative h-14 w-20 overflow-hidden rounded-xl transition-all ${
                        activeMediaIndex === index
                          ? "ring-2 ring-sky-600 ring-offset-2 ring-offset-[#daf2fd]"
                          : "opacity-70 hover:opacity-100"
                      }`}
                    >
                      {isVideoMedia(item) ? (
                        <div className="flex h-full w-full items-center justify-center gap-1 bg-slate-900 text-white">
                          <PlayCircleIcon className="h-5 w-5 text-cyan-300" />
                          <span className="font-mono text-[10px]">VIDEO</span>
                        </div>
                      ) : (
                        <img
                          src={
                            getIpfsGatewayUrl(
                              item.thumbail_url || item.file_url,
                            ) || fallbackImage
                          }
                          alt={`Media ${index + 1}`}
                          className="h-full w-full object-cover"
                        />
                      )}
                    </button>
                  ))}
                </div>
              )}
            </section>

            {/* -----------------------------------------------------
                CHAPTER I: OPEN AI VISION & BIOLUMINESCENT TRAY SCAN
                ----------------------------------------------------- */}
            <section>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-editorial text-sm italic text-sky-700">
                    Chương I · Thị giác máy tính đa tỉ lệ
                  </p>
                  <h2 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
                    Phân tích kích cỡ &amp; mật độ{" "}
                    <span className="italic text-sky-700">YOLO11s</span>
                  </h2>
                </div>
                {ai && (
                  <span
                    className={`rounded-full px-3.5 py-1 text-xs font-semibold ${isMixedWarning
                      ? "bg-amber-100/90 text-amber-900"
                      : "bg-teal-100/85 text-teal-900"
                      }`}
                  >
                    {gradeText}
                  </span>
                )}
              </div>

              {!ai ? (
                <p className="mt-4 text-sm text-slate-500">
                  Lô hàng này chưa đính kèm dữ liệu phân tích thị giác máy tính.
                </p>
              ) : (
                <div className="mt-6 space-y-8">
                  {isMixedWarning && (
                    <div className="flex items-start gap-3 border-l-2 border-amber-500 pl-4 text-xs text-amber-900">
                      <ExclamationTriangleIcon className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                      <div>
                        <p className="font-semibold">
                          Lưu ý lô hàng không đồng đều kích cỡ (Tôm Xô / Lẫn Size)
                        </p>
                        <p className="mt-0.5 text-amber-800/90">
                          Độ đồng đều thấp hơn ngưỡng chuẩn 80%. Đề nghị đối
                          chiếu kỹ biểu giá tham chiếu trước khi ký quỹ.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Open Hairline Metrics — Zero Gray Boxes */}
                  <dl className="grid grid-cols-2 gap-y-6 border-y border-sky-900/12 py-6 sm:grid-cols-3 sm:divide-x sm:divide-sky-900/12">
                    <div className="pr-4 sm:pr-6">
                      <dt className="text-xs text-slate-500">
                        Cá thể nhận diện trên mẫu
                      </dt>
                      <dd className="font-editorial mt-1 text-3xl font-bold text-slate-900 sm:text-4xl">
                        {formatNumber(shrimpCount)}{" "}
                        <span className="font-sans text-sm font-normal text-slate-500">
                          con
                        </span>
                      </dd>
                    </div>

                    {isSeedShrimp ? (
                      <div className="sm:px-6">
                        <dt className="text-xs text-slate-500">
                          Chiều dài trung bình (PL)
                        </dt>
                        <dd className="font-editorial mt-1 text-3xl font-bold text-sky-800 sm:text-4xl">
                          {avgSizeMm > 0 ? avgSizeMm.toFixed(1) : "—"}{" "}
                          <span className="font-sans text-sm font-normal text-slate-500">
                            mm
                          </span>
                        </dd>
                      </div>
                    ) : (
                      <div className="sm:px-6">
                        <dt className="text-xs text-slate-500">
                          Biểu cỡ quy đổi
                        </dt>
                        <dd className="font-editorial mt-1 text-3xl font-bold text-sky-800 sm:text-4xl">
                          {sizePerKg != null ? sizePerKg.toFixed(1) : "—"}{" "}
                          <span className="font-sans text-sm font-normal text-slate-500">
                            con/kg
                          </span>
                        </dd>
                        {avgSizeCm > 0 && (
                          <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                            Dài TB {avgSizeCm.toFixed(1)} cm
                          </p>
                        )}
                      </div>
                    )}

                    <div className="col-span-2 sm:col-span-1 sm:pl-6">
                      <dt className="text-xs text-slate-500">
                        Độ đồng đều đàn mẫu
                      </dt>
                      <dd
                        className={`font-editorial mt-1 text-3xl font-bold sm:text-4xl ${uniformityPct != null && uniformityPct < 80
                          ? "text-amber-600"
                          : "text-teal-700"
                          }`}
                      >
                        {uniformityPct != null
                          ? `${uniformityPct.toFixed(1)}%`
                          : "—"}
                      </dd>
                    </div>
                  </dl>

                  {/* Fluid Confidence & Reference Price Line */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="max-w-md flex-1">
                      <div className="mb-1.5 flex items-center justify-between text-xs">
                        <span className="text-slate-600">
                          Độ tin cậy mô hình{" "}
                          <span className="font-mono text-sky-800">
                            {ai.model_name || aiRaw.modelName || "YOLO11s"}
                          </span>
                        </span>
                        <span className="font-mono font-bold text-teal-700">
                          {confidencePctText}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-sky-900/10">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-500 via-cyan-400 to-teal-400 transition-all duration-700"
                          style={{ width: `${confidencePctNum}%` }}
                        />
                      </div>
                    </div>

                    {suggestedPrice != null && (
                      <div className="sm:text-right">
                        <span className="text-xs text-slate-500">
                          Giá tham chiếu AI (05:00 sáng):{" "}
                        </span>
                        <strong className="font-mono text-sm text-teal-800">
                          {formatNumber(suggestedPrice)} {pricingUnit}
                        </strong>
                        {estimatedTotalValue != null && (
                          <p className="font-mono text-[11px] text-slate-500">
                            Mẫu kiểm định ~{formatNumber(estimatedTotalValue)} VND
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Dải đối chiếu Chuỗi 3 AI: Loài nhận diện + Giá sàn thị trường 05:00 sáng */}
                  {(aiRaw.predictedSpecies ||
                    lot.ai_predicted_species ||
                    lot.base_market_price ||
                    aiRaw.marketPricing) && (
                      <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-2 border-t border-sky-900/10 pt-3.5 text-xs">
                        {(aiRaw.predictedSpecies || lot.ai_predicted_species) && (
                          <div className="flex items-center gap-2">
                            <span className="text-slate-500">
                              AI #1 Phân loại loài:
                            </span>
                            <strong className="text-sky-900">
                              {aiRaw.predictedSpeciesLabel ||
                                SHRIMP_TYPE_LABELS[
                                aiRaw.predictedSpecies ||
                                lot.ai_predicted_species
                                ] ||
                                aiRaw.predictedSpecies ||
                                lot.ai_predicted_species}
                            </strong>
                            {aiRaw.speciesConfidence != null && (
                              <span className="font-mono text-[11px] text-teal-700">
                                ({(Number(aiRaw.speciesConfidence) * 100).toFixed(1)}%)
                              </span>
                            )}
                          </div>
                        )}

                        {(lot.base_market_price || aiRaw.marketPricing) && (
                          <div className="flex flex-wrap items-center gap-2 text-slate-600">
                            <span>Giá sàn 05:00 sáng:</span>
                            <strong className="font-mono text-sky-800">
                              {formatNumber(
                                lot.base_market_price ||
                                aiRaw.marketPricing?.normalizedBaseMarketPrice ||
                                aiRaw.marketPricing?.rawMarketPriceVnd,
                              )}{" "}
                              VND/{lot.unit}
                            </strong>
                            {lot.pricing_mode === "MARKET_PEGGED" && (
                              <span className="text-teal-700">
                                · Biên thương mại +{Number(lot.seller_margin_pct ?? 8)}%
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                  {/* CREATIVE BIOLUMINESCENT WATER-TRAY HEATMAP (Replaces 16 White Boxes!) */}
                  {grid4x4Counts && (
                    <div
                      className="relative overflow-hidden rounded-2xl p-4 text-white shadow-[0_18px_38px_-14px_rgba(2,28,54,0.42)] sm:p-5"
                      style={{
                        background:
                          "radial-gradient(circle at 20% 15%, rgba(56, 189, 248, 0.24), transparent 55%), linear-gradient(160deg, #031c32 0%, #052e4e 55%, #063d5e 100%)",
                      }}
                    >
                      <span
                        aria-hidden="true"
                        className="ocean-bubble-dark absolute right-6 top-5 h-6 w-6 opacity-60"
                      />
                      <div className="flex flex-wrap items-end justify-between gap-2 pb-4">
                        <div>
                          <p className="font-mono text-[11px] tracking-wider text-cyan-300">
                            BẢN ĐỒ MẬT ĐỘ KHAY NƯỚC 4×4 · QUANG HỌC VI ĐIỂM
                          </p>
                          <p className="mt-0.5 text-xs text-sky-200/80">
                            Độ phát quang từng vùng nước tỷ lệ thuận với mật độ
                            tôm giống đếm được tại ô A1–D4
                          </p>
                        </div>
                        <span className="font-mono text-xs text-cyan-200">
                          Tổng {formatNumber(shrimpCount)} PL
                        </span>
                      </div>

                      {/* Seamless Optical Crosshair Water Basin */}
                      <div className="mt-2 overflow-hidden rounded-2xl border border-cyan-300/25">
                        <div className="grid grid-cols-4 divide-x divide-y divide-cyan-300/18">
                          {["A", "B", "C", "D"].flatMap((row) =>
                            [1, 2, 3, 4].map((col) => {
                              const cell = `${row}${col}`;
                              const cnt = Number(grid4x4Counts[cell] ?? 0);
                              const ratio = Math.min(
                                1,
                                Math.max(0.08, cnt / maxCellCount),
                              );
                              return (
                                <div
                                  key={cell}
                                  style={{
                                    background: `radial-gradient(circle at 50% 55%, rgba(34, 211, 238, ${(
                                      ratio * 0.42
                                    ).toFixed(2)}), rgba(14, 165, 233, ${(
                                      ratio * 0.1
                                    ).toFixed(2)}) 75%)`,
                                  }}
                                  className="relative flex flex-col justify-between p-2.5 transition duration-300 hover:bg-cyan-400/20 sm:p-3"
                                >
                                  <div className="flex items-center justify-between">
                                    <span className="font-mono text-[10px] text-cyan-200/75">
                                      {cell}
                                    </span>
                                    <span
                                      style={{ opacity: 0.35 + ratio * 0.65 }}
                                      className="h-1.5 w-1.5 rounded-full bg-cyan-300 shadow-[0_0_8px_#67e8f9]"
                                    />
                                  </div>
                                  <p className="font-editorial mt-1 text-center text-lg font-bold text-white sm:text-xl">
                                    {cnt}
                                  </p>
                                  <p className="text-center font-mono text-[9px] text-sky-200/60">
                                    cá thể
                                  </p>
                                </div>
                              );
                            }),
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Streamlined Conveyor Crossing Log (if Commercial Shrimp) */}
                  {!isSeedShrimp && crossingEvents.length > 0 && (
                    <div className="pt-2">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="font-editorial text-base italic font-semibold text-sky-900">
                          Nhật ký cá thể trượt qua vạch đếm ({crossingEvents.length}{" "}
                          lượt)
                        </span>
                        <span className="font-mono text-xs text-sky-700">
                          {auditSummary?.countingMethod || "CrossY"}
                        </span>
                      </div>
                      <div className="max-h-44 overflow-y-auto border-y border-sky-900/12">
                        <table className="w-full text-left text-xs">
                          <thead className="sticky top-0 bg-[#dcf2fe]/95 font-mono text-[10px] uppercase text-sky-800 backdrop-blur">
                            <tr>
                              <th className="py-2 pr-3">Lượt</th>
                              <th className="px-3 py-2">Mã theo dõi</th>
                              <th className="px-3 py-2">Khung hình</th>
                              <th className="py-2 pl-3 text-right">
                                Chiều dài (cm)
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-sky-900/8 font-mono text-slate-700">
                            {crossingEvents.slice(0, 20).map((ev) => (
                              <tr key={`${ev.order}-${ev.trackId}`}>
                                <td className="py-1.5 pr-3 font-semibold text-teal-700">
                                  #{ev.order}
                                </td>
                                <td className="px-3 py-1.5">ID-{ev.trackId}</td>
                                <td className="px-3 py-1.5">
                                  F{ev.frameIndex ?? ev.frame ?? 0}
                                </td>
                                <td className="py-1.5 pl-3 text-right">
                                  {ev.lengthCm ?? ev.sizeCm ?? "—"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* -----------------------------------------------------
                CHAPTER II: OPEN FARM NARRATIVE & HAIRLINE SPECS
                ----------------------------------------------------- */}
            <section>
              <p className="font-editorial text-sm italic text-sky-700">
                Chương II · Hồ sơ vùng nuôi &amp; quy chuẩn xuất bến
              </p>
              <h2 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
                Thông số nuôi trồng &amp;{" "}
                <span className="italic text-sky-700">chuỗi bảo quản lạnh</span>
              </h2>

              {(lot.description || lot.farm_description) && (
                <p className="mt-4 whitespace-pre-wrap text-[15px] leading-[1.8] text-slate-700">
                  {lot.description || lot.farm_description}
                </p>
              )}

              {specRows.length > 0 && (
                <dl className="mt-7 grid gap-x-10 border-t border-sky-900/12 sm:grid-cols-2">
                  {specRows.map(({ label, value }) => (
                    <div
                      key={label}
                      className="flex items-baseline justify-between gap-4 border-b border-sky-900/10 py-3.5"
                    >
                      <dt className="flex items-center gap-1.5 text-xs text-slate-500">
                        {label.includes("Ngày") && (
                          <ClockIcon className="h-3.5 w-3.5 text-sky-600" />
                        )}
                        {label}
                      </dt>
                      <dd className="text-right text-sm font-semibold text-slate-900">
                        {value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>

            {/* -----------------------------------------------------
                CHAPTER III: CONNECTED PROVENANCE STREAM (NO GRAY BOXES)
                ----------------------------------------------------- */}
            <section>
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="font-editorial text-sm italic text-sky-700">
                    Chương III · Dấu vết bất biến trên chuỗi
                  </p>
                  <h2 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
                    Hải trình chứng thực{" "}
                    <span className="italic text-sky-700">
                      IPFS &amp; Smart Contract
                    </span>
                  </h2>
                </div>
                <span
                  className={`font-mono text-xs font-semibold ${txHash ? "text-teal-700" : "text-amber-700"
                    }`}
                >
                  {txHash ? "● Đã khắc dấu On-chain" : "○ Chờ xác thực"}
                </span>
              </div>

              <ol className="relative mt-7 ml-2 space-y-6 border-l border-sky-500/40 pl-7">
                <li className="relative">
                  <span className="absolute -left-[33px] top-1 flex h-3 w-3 items-center justify-center rounded-full bg-sky-500 ring-4 ring-sky-200/70" />
                  <p className="text-xs font-semibold text-slate-900">
                    Hồ sơ Metadata lưu trữ phi tập trung (IPFS CID)
                  </p>
                  <p className="mt-1 break-all font-mono text-xs text-sky-800">
                    {metadataCid || "Chưa ghi nhận CID"}
                  </p>
                </li>

                {videoCid && (
                  <li className="relative">
                    <span className="absolute -left-[33px] top-1 flex h-3 w-3 items-center justify-center rounded-full bg-cyan-500 ring-4 ring-cyan-200/70" />
                    <p className="text-xs font-semibold text-slate-900">
                      Băng ghi hình thu hoạch / khay giống gốc (Video CID)
                    </p>
                    <p className="mt-1 break-all font-mono text-xs text-sky-800">
                      {videoCid}
                    </p>
                  </li>
                )}

                <li className="relative">
                  <span className="absolute -left-[33px] top-1 flex h-3 w-3 items-center justify-center rounded-full bg-teal-500 ring-4 ring-teal-200/70" />
                  <p className="text-xs font-semibold text-slate-900">
                    Hợp đồng thông minh &amp; Mã giao dịch Blockchain
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-x-8 gap-y-2 text-xs">
                    <div>
                      <span className="text-slate-500">Contract: </span>
                      {etherscanContractUrl && !isMockMode ? (
                        <a
                          href={etherscanContractUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 font-mono font-semibold text-sky-700 hover:underline"
                        >
                          {formatAddress(resolvedContract)}
                          <ArrowTopRightOnSquareIcon className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="font-mono text-slate-800">
                          {formatAddress(resolvedContract) || "Demo Local"}
                        </span>
                      )}
                    </div>

                    <div>
                      <span className="text-slate-500">TxHash: </span>
                      {txHash ? (
                        etherscanTxUrl && !isMockMode ? (
                          <a
                            href={etherscanTxUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 font-mono font-semibold text-teal-700 hover:underline"
                          >
                            {formatTxHash(txHash)}
                            <ArrowTopRightOnSquareIcon className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="font-mono font-semibold text-teal-700">
                            {formatTxHash(txHash)}
                          </span>
                        )
                      ) : (
                        <span className="text-slate-400">Chưa ghi nhận</span>
                      )}
                    </div>
                  </div>
                </li>
              </ol>

              <div className="mt-6 flex flex-wrap gap-3 pl-9">
                {ipfsVideoUrl && (
                  <a
                    href={ipfsVideoUrl}
                    target="_blank"
                    rel="noreferrer"
                    id="lot-view-ipfs-video-btn"
                    className="inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-2 text-xs font-semibold text-sky-800 shadow-xs backdrop-blur transition hover:bg-white"
                  >
                    <PlayCircleIcon className="h-4 w-4 text-sky-600" />
                    Xem tư liệu gốc IPFS
                    <ArrowTopRightOnSquareIcon className="h-3 w-3" />
                  </a>
                )}

                {certificatePdfUrl ? (
                  <a
                    href={certificatePdfUrl}
                    target="_blank"
                    rel="noreferrer"
                    id="lot-view-cert-pdf-btn"
                    className="inline-flex items-center gap-2 rounded-full bg-white/80 px-4 py-2 text-xs font-semibold text-teal-800 shadow-xs backdrop-blur transition hover:bg-white"
                  >
                    <DocumentCheckIcon className="h-4 w-4 text-teal-600" />
                    Mở chứng nhận xuất khẩu (PDF)
                    <ArrowTopRightOnSquareIcon className="h-3 w-3" />
                  </a>
                ) : certBadge ? (
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-teal-800">
                    <DocumentCheckIcon className="h-4 w-4 text-teal-600" />
                    Tiêu chuẩn chứng nhận: <strong>{certBadge}</strong>
                  </span>
                ) : null}
              </div>
            </section>

            {/* -----------------------------------------------------
                CHAPTER IV: OPEN EDITORIAL BUYER REVIEWS
                ----------------------------------------------------- */}
            <section>
              <div className="flex flex-wrap items-end justify-between gap-3 border-b border-sky-900/12 pb-5">
                <div>
                  <p className="font-editorial text-sm italic text-sky-700">
                    Chương IV · Phản hồi sau giải ngân
                  </p>
                  <h2 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">
                    Đánh giá thực tế từ{" "}
                    <span className="italic text-sky-700">
                      Nhà thu mua ({reviewStats.count})
                    </span>
                  </h2>
                </div>

                {reviewStats.count > 0 && (
                  <div className="flex items-baseline gap-1.5">
                    <StarSolid className="h-5 w-5 self-center text-amber-400" />
                    <span className="font-editorial text-3xl font-bold text-slate-900">
                      {reviewStats.average}
                    </span>
                    <span className="text-xs text-slate-500">/ 5.0</span>
                  </div>
                )}
              </div>

              {reviews.length === 0 ? (
                <p className="py-8 text-sm text-slate-500">
                  Chưa có đánh giá nào cho lô hàng này. Các nhà thu mua hoàn tất
                  giải ngân hợp đồng (COMPLETED) có thể để lại nhận xét tại đây.
                </p>
              ) : (
                <ul className="divide-y divide-sky-900/10">
                  {reviews.map((rev, idx) => {
                    const reviewerName =
                      rev.user?.full_name ||
                      formatAddress(rev.user?.wallet_address) ||
                      `Buyer #${rev.buyer_id || idx + 1}`;
                    const starCount = Math.min(
                      Math.max(Number(rev.rating) || 5, 1),
                      5,
                    );

                    return (
                      <li key={rev.id || idx} className="py-5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-sky-600/12 font-editorial text-sm font-bold text-sky-800">
                              {reviewerName.charAt(0).toUpperCase()}
                            </span>
                            <div>
                              <p className="text-sm font-semibold text-slate-900">
                                {reviewerName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {formatDate(rev.created_at)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((s) =>
                              s <= starCount ? (
                                <StarSolid
                                  key={s}
                                  className="h-4 w-4 text-amber-400"
                                />
                              ) : (
                                <StarIcon
                                  key={s}
                                  className="h-4 w-4 text-slate-300"
                                />
                              ),
                            )}
                          </div>
                        </div>
                        <p className="mt-2.5 pl-10 text-sm leading-relaxed text-slate-700">
                          “{rev.comment}”
                        </p>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* =====================================================
              RIGHT COLUMN: SINGLE STICKY SEA-GLASS TRADE LEDGER
              (Zero inner boxes — pure typography, wave crest & bubbles)
              ===================================================== */}
          <aside className="lg:sticky lg:top-24">
            <div className="relative">
              <span
                aria-hidden="true"
                className="ocean-bubble -right-2.5 -top-2.5 absolute z-20 h-7 w-7"
              />
              <span
                aria-hidden="true"
                style={{ animationDelay: "1.4s" }}
                className="ocean-bubble right-5 -top-3.5 absolute z-20 h-3.5 w-3.5"
              />

              <div className="ocean-glass ocean-wave-sidebar overflow-hidden px-6 pb-8 pt-7 sm:px-7">
                {/* Flowing Ocean Wave Crown */}
                <svg
                  viewBox="0 0 360 42"
                  fill="none"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-9 w-full"
                >
                  <path
                    d="M0,0 L360,0 L360,24 C280,42 200,6 120,26 C60,40 25,22 0,18 Z"
                    fill="rgba(56, 189, 248, 0.20)"
                  />
                </svg>

                {/* Editorial Price Headline */}
                <div className="relative pt-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-editorial italic text-sky-800">
                      Đơn giá niêm yết
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-teal-700">
                      <ShieldCheckIcon className="h-4 w-4" />
                      Smart Escrow
                    </span>
                  </div>

                  <p className="font-editorial mt-2 flex flex-wrap items-baseline gap-2 text-3xl font-bold text-slate-900 sm:text-4xl">
                    <span>{formatNumber(lot.price)}</span>
                    <span className="font-sans text-sm font-normal text-slate-500">
                      {lot.currency} / {lot.unit || "kg"}
                    </span>
                  </p>
                </div>

                {/* Clean Hairline Ledger Breakdown — Zero Sub-Boxes */}
                <dl className="mt-6 divide-y divide-sky-900/10 border-y border-sky-900/10 text-sm">
                  <div className="flex items-baseline justify-between py-3">
                    <dt className="text-xs text-slate-500">
                      Sản lượng khả dụng
                    </dt>
                    <dd className="font-semibold text-slate-900">
                      {formatNumber(lot.quantity)} {lot.unit}
                    </dd>
                  </div>

                  {Number(lot.min_order_quantity) > 0 && (
                    <div className="flex items-baseline justify-between py-3">
                      <dt className="text-xs text-slate-500">
                        Đặt tối thiểu (MOQ)
                      </dt>
                      <dd className="font-medium text-slate-800">
                        {formatNumber(lot.min_order_quantity)} {lot.unit}
                      </dd>
                    </div>
                  )}

                  {lot.incoterm && (
                    <div className="flex items-baseline justify-between py-3">
                      <dt className="text-xs text-slate-500">
                        Điều kiện giao nhận
                      </dt>
                      <dd className="font-medium text-sky-800">
                        {lot.incoterm}
                      </dd>
                    </div>
                  )}

                  <div className="flex items-baseline justify-between py-3.5">
                    <dt className="text-xs font-medium text-slate-700">
                      Tổng giá trị toàn lô
                    </dt>
                    <dd className="font-mono text-base font-bold text-teal-700">
                      {formatNumber(Number(lot.price) * Number(lot.quantity))}{" "}
                      {lot.currency}
                    </dd>
                  </div>
                </dl>

                {/* Supplier Identity (Open, Unboxed) */}
                <div className="mt-5 flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-sky-600/10 text-sky-700">
                    <UserCircleIcon className="h-6 w-6" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold text-slate-900">
                      {lot.user?.company || sellerName}
                    </p>
                    <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                      {formatAddress(sellerWallet) || "Chưa cập nhật ví"}
                      {lot.user?.tax_code ? ` · MST ${lot.user.tax_code}` : ""}
                    </p>
                    {lot.user?.business_license_no && (
                      <p className="font-mono text-[10px] text-sky-700/80">
                        GPKD: {lot.user.business_license_no}
                      </p>
                    )}
                  </div>
                </div>

                {/* Purchase CTA */}
                <div className="mt-6">
                  {(() => {
                    const isSold =
                      lot.status === "SOLD" || Number(lot.quantity) <= 0;
                    const isNotListed =
                      lot.status === "DRAFT" ||
                      lot.status === "LOCKED" ||
                      lot.status === "HIDDEN";
                    const blocked =
                      isSold ||
                      isNotListed ||
                      isOwner ||
                      Boolean(lot.isDemoPreview);

                    const btnLabel = lot.isDemoPreview
                      ? "Bật Backend :5000 để đặt hàng thật"
                      : isOwner
                        ? "Bạn là chủ sở hữu lô hàng này"
                        : isSold
                          ? "Đã bán hết"
                          : isNotListed
                            ? "Chưa mở bán công khai"
                            : "Đặt mua qua hợp đồng Escrow";

                    return (
                      <>
                        <button
                          type="button"
                          id="lot-detail-buy-btn"
                          onClick={() => setIsBuyModalOpen(true)}
                          disabled={blocked}
                          className="btn-primary w-full justify-center py-3.5 text-[15px] disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <ShoppingBagIcon className="h-5 w-5" />
                          {btnLabel}
                        </button>

                        {!isAuthenticated && !blocked && (
                          <p className="mt-3 text-center text-xs text-slate-600">
                            Kết nối ví MetaMask trên thanh điều hướng để khởi
                            tạo hợp đồng ký quỹ.
                          </p>
                        )}
                      </>
                    );
                  })()}
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <BuyModal
        isOpen={isBuyModalOpen}
        onClose={() => setIsBuyModalOpen(false)}
        lot={lot}
      />
    </main>
  );
};

export default LotDetailPage;
