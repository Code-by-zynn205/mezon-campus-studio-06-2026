// src/pages/EditLotPage.jsx
// Farmer chỉnh sửa giá và số lượng lô hàng đã đăng
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  CubeTransparentIcon,
  ExclamationCircleIcon,
  PencilSquareIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";
import { getLotById, updateLot } from "../api/lot.api";
import { useAuth } from "../hooks/useAuth";
import { getLotImageUrl } from "../utils/format";

const formatNumber = (v) => Number(v || 0).toLocaleString("vi-VN");

const LOT_STATUS = {
  DRAFT:       { label: "Nháp",               badge: "bg-slate-50 text-slate-600 border-slate-200" },
  AI_ANALYZED: { label: "AI đang phân tích",  badge: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  LISTED:      { label: "Đang bán",           badge: "bg-sky-50 text-sky-700 border-sky-200" },
  ACTIVE:      { label: "Đang bán",           badge: "bg-sky-50 text-sky-700 border-sky-200" },
  SOLD:        { label: "Hết hàng",           badge: "bg-red-50 text-red-600 border-red-200" },
  COMPLETED:   { label: "Hoàn thành",         badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};

export default function EditLotPage() {
  const { id } = useParams();
  const { user } = useAuth();

  const [lot,       setLot]       = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [pageError, setPageError] = useState("");

  const [price,    setPrice]    = useState("");
  const [quantity, setQuantity] = useState("");

  const [isSaving,    setIsSaving]    = useState(false);
  const [saveError,   setSaveError]   = useState("");
  const [saveSuccess, setSaveSuccess] = useState(false);

  /* ── Fetch ── */
  useEffect(() => {
    let ignore = false;
    (async () => {
      setIsLoading(true);
      setPageError("");
      try {
        const res     = await getLotById(id);
        const data    = res.data?.data?.result ?? res.data?.data ?? res.data;
        const fetched = data?.lot ?? data;
        if (!ignore) {
          setLot(fetched);
          setPrice(String(fetched.price ?? ""));
          setQuantity(String(fetched.quantity ?? ""));
        }
      } catch (err) {
        if (!ignore)
          setPageError(err.response?.data?.message || "Không thể tải thông tin lô hàng.");
      } finally {
        if (!ignore) setIsLoading(false);
      }
    })();
    return () => { ignore = true; };
  }, [id]);

  /* ── Guards ── */
  const isFarmer =
    lot && user &&
    (String(lot.farmer_id) === String(user.id) ||
     lot.user?.wallet_address?.toLowerCase() === user.wallet_address?.toLowerCase());

  /* ── Submit ── */
  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaveError("");
    const prc = Number(price);
    const qty = Number(quantity);
    if (!prc || prc <= 0) { setSaveError("Đơn giá phải lớn hơn 0."); return; }
    if (!qty || qty <= 0) { setSaveError("Số lượng phải lớn hơn 0."); return; }

    setIsSaving(true);
    try {
      await updateLot(id, { price: prc, quantity: qty });
      setSaveSuccess(true);
    } catch (err) {
      setSaveError(err.response?.data?.message || "Có lỗi xảy ra. Vui lòng thử lại.");
    } finally {
      setIsSaving(false);
    }
  };

  const totalEstimate =
    Number(price) > 0 && Number(quantity) > 0
      ? Number(price) * Number(quantity)
      : null;

  /* ══ LOADING ══ */
  if (isLoading) {
    return (
      <main className="min-h-screen pb-16" style={{ background: "var(--surface-base)" }}>
        <div className="mx-auto max-w-xl px-5 py-10 sm:px-8 space-y-4">
          <div className="skeleton h-4 w-32" />
          <div className="skeleton h-44 w-full rounded-[var(--radius-xl)]" />
          <div className="skeleton h-56 w-full rounded-[var(--radius-xl)]" />
        </div>
      </main>
    );
  }

  /* ══ ERROR ══ */
  if (pageError || !lot) {
    return (
      <main className="flex min-h-screen items-center justify-center px-5 text-center"
            style={{ background: "var(--surface-base)" }}>
        <div className="space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-100 text-red-500">
            <ExclamationCircleIcon className="h-8 w-8" />
          </div>
          <p className="font-semibold text-slate-700">{pageError || "Không tìm thấy lô hàng."}</p>
          <Link to="/sell/manage"
            className="inline-flex items-center gap-2 text-sm font-semibold text-sky-600 hover:text-sky-800 transition">
            <ArrowLeftIcon className="h-4 w-4" /> Quay lại quản lý đơn
          </Link>
        </div>
      </main>
    );
  }

  /* ══ SUCCESS ══ */
  if (saveSuccess) {
    return (
      <main className="flex min-h-screen items-center justify-center px-5 text-center"
            style={{ background: "var(--surface-base)" }}>
        <div className="space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
            <CheckCircleIcon className="h-8 w-8" />
          </div>
          <h2 className="text-lg font-bold text-slate-800">Cập nhật thành công!</h2>
          <p className="text-sm text-slate-500 max-w-xs mx-auto">
            Lô hàng <span className="font-mono font-bold text-sky-600">{lot.lote_code ?? `LOT-${id}`}</span> đã được cập nhật.
          </p>
          <div className="flex justify-center gap-3">
            <button type="button" onClick={() => setSaveSuccess(false)}
              className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50">
              Sửa thêm
            </button>
            <Link to="/sell/manage" className="btn-primary px-5 py-2.5 text-sm">
              Về quản lý đơn
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const statusMeta = LOT_STATUS[lot.status] ?? {
    label: lot.status,
    badge: "bg-slate-50 text-slate-600 border-slate-200",
  };
  const image = getLotImageUrl(lot);
  const currency = lot.currency ?? "USDT";
  const unit     = lot.unit ?? "kg";

  /* ══ MAIN ══ */
  return (
    <main className="min-h-screen pb-16" style={{ background: "var(--surface-base)" }}>
      <div className="mx-auto max-w-xl px-5 py-8 sm:px-8">

        {/* Breadcrumb */}
        <Link to="/sell/manage"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 transition hover:text-sky-600">
          <ArrowLeftIcon className="h-4 w-4" />
          Quay lại quản lý đơn hàng
        </Link>

        {/* Header */}
        <div className="mt-6 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-100 text-sky-600">
            <PencilSquareIcon className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">Sửa đơn hàng</h1>
            <p className="font-mono text-xs text-slate-400">{lot.lote_code ?? `LOT-${id}`}</p>
          </div>
        </div>

        {/* Lot preview card */}
        <div className="mt-6 overflow-hidden rounded-[var(--radius-xl)] border border-slate-200 bg-white shadow-[var(--shadow-card)]">
          {/* Thumbnail */}
          {image && (
            <div className="relative h-36 w-full overflow-hidden bg-slate-100">
              <img src={image} alt={lot.title}
                className="h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-900/60 via-transparent to-transparent" />
              <span className={`absolute right-3 top-3 rounded-full border px-3 py-0.5 text-[11px] font-bold ${statusMeta.badge}`}>
                {statusMeta.label}
              </span>
            </div>
          )}

          <div className="p-5">
            <p className="text-base font-bold text-slate-900 truncate">{lot.title}</p>
            <p className="mt-0.5 text-xs text-slate-400">{lot.origin} · {lot.shrimp_type}</p>

            {/* Current values */}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-xl bg-sky-50 px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-sky-400">Giá hiện tại</p>
                <p className="mt-1 text-sm font-bold text-sky-700">
                  {formatNumber(lot.price)} <span className="text-xs font-normal">{currency}/{unit}</span>
                </p>
              </div>
              <div className="rounded-xl bg-slate-50 px-4 py-3">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">SL hiện tại</p>
                <p className="mt-1 text-sm font-bold text-slate-800">
                  {formatNumber(lot.quantity)} <span className="text-xs font-normal text-slate-500">{unit}</span>
                </p>
              </div>
            </div>

            {/* Link to detail */}
            <Link
              to={`/lots/${id}`}
              className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-sky-600 hover:text-sky-800 transition"
            >
              <CubeTransparentIcon className="h-3.5 w-3.5" />
              Xem chi tiết lô hàng
            </Link>
          </div>
        </div>

        {/* Permission guard */}
        {!isFarmer ? (
          <div className="mt-5 rounded-[var(--radius-xl)] border border-amber-200 bg-amber-50 p-5 text-center">
            <ExclamationCircleIcon className="mx-auto mb-2 h-7 w-7 text-amber-400" />
            <p className="text-sm font-semibold text-amber-800">Bạn không có quyền chỉnh sửa lô hàng này.</p>
          </div>
        ) : (
          /* Edit form */
          <form onSubmit={handleSubmit}
            className="mt-5 space-y-5 rounded-[var(--radius-xl)] border border-slate-200 bg-white p-6 shadow-[var(--shadow-card)]">

            <h2 className="border-b border-slate-100 pb-3 text-sm font-bold text-slate-800">
              Cập nhật giá &amp; số lượng
            </h2>

            {/* Đơn giá */}
            <div>
              <label htmlFor="lot-price" className="mb-1.5 block text-sm font-semibold text-slate-700">
                Đơn giá mới <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="lot-price"
                  type="number"
                  min="1"
                  step="1"
                  value={price}
                  onChange={(e) => { setPrice(e.target.value); setSaveError(""); }}
                  placeholder="Nhập đơn giá mới"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:ring-3 focus:ring-sky-100"
                />
                <span className="shrink-0 text-sm font-medium text-slate-500">{currency}/{unit}</span>
              </div>
            </div>

            {/* Số lượng */}
            <div>
              <label htmlFor="lot-quantity" className="mb-1.5 block text-sm font-semibold text-slate-700">
                Số lượng mới <span className="text-red-500">*</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="lot-quantity"
                  type="number"
                  min="1"
                  step="1"
                  value={quantity}
                  onChange={(e) => { setQuantity(e.target.value); setSaveError(""); }}
                  placeholder="Nhập số lượng mới"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-sky-400 focus:ring-3 focus:ring-sky-100"
                />
                <span className="shrink-0 text-sm font-medium text-slate-500">{unit}</span>
              </div>
            </div>

            {/* Total preview */}
            {totalEstimate !== null && (
              <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
                <div className="flex items-center gap-1.5">
                  <ShieldCheckIcon className="h-4 w-4 text-emerald-600" />
                  <span className="text-xs font-medium text-emerald-700">Tổng giá trị ước tính</span>
                </div>
                <span className="font-mono text-sm font-bold text-emerald-700">
                  {formatNumber(totalEstimate)} {currency}
                </span>
              </div>
            )}

            {/* Error */}
            {saveError && (
              <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5">
                <ExclamationCircleIcon className="h-4 w-4 shrink-0 text-red-500" />
                <p className="text-xs text-red-600">{saveError}</p>
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-3 border-t border-slate-100 pt-4">
              <Link to="/sell/manage"
                className="flex-1 rounded-xl border border-slate-200 bg-white py-2.5 text-center text-sm font-medium text-slate-700 transition hover:bg-slate-50">
                Hủy
              </Link>
              <button
                type="submit"
                id="edit-lot-save-btn"
                disabled={isSaving}
                className="btn-primary flex-1 justify-center py-2.5 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isSaving ? (
                  <>
                    <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                    Đang lưu...
                  </>
                ) : (
                  <>
                    <CheckCircleIcon className="h-4 w-4" />
                    Lưu thay đổi
                  </>
                )}
              </button>
            </div>
          </form>
        )}
      </div>
    </main>
  );
}

