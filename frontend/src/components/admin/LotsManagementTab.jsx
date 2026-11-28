// src/components/admin/LotsManagementTab.jsx
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowPathIcon,
  ArrowTopRightOnSquareIcon,
  CheckBadgeIcon,
  EyeIcon,
  EyeSlashIcon,
  MagnifyingGlassIcon,
  ShoppingBagIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { getAdminLots, toggleHideLot } from "../../api/admin.api";
import { formatAddress, formatConfidencePct } from "../../utils/format";

const formatNumber = (v) => Number(v || 0).toLocaleString("vi-VN");

const STATUS_FILTERS = [
  { key: "", label: "Tất cả" },
  { key: "LISTED", label: "Đang mở bán" },
  { key: "DRAFT", label: "Nháp" },
  { key: "HIDDEN", label: "Đang ẩn" },
  { key: "SOLD", label: "Hết hàng" },
];

const LOT_BADGE = {
  LISTED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  ACTIVE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  DRAFT: "bg-slate-100 text-slate-600 border-slate-200",
  AI_ANALYZED: "bg-indigo-50 text-indigo-700 border-indigo-200",
  HIDDEN: "bg-rose-50 text-rose-700 border-rose-200",
  LOCKED: "bg-amber-50 text-amber-700 border-amber-200",
  SOLD: "bg-red-50 text-red-600 border-red-200",
};

const LotsManagementTab = () => {
  const [lots, setLots] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    total: 0,
    totalPages: 1,
  });
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [actionId, setActionId] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(t);
  }, [searchInput]);

  const fetchLots = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      const res = await getAdminLots({
        page,
        limit: 15,
        status: statusFilter || undefined,
        search: debouncedSearch || undefined,
      });
      const root =
        res.data?.data?.result ?? res.data?.result ?? res.data?.data ?? res.data;
      const list = Array.isArray(root?.lots)
        ? root.lots
        : Array.isArray(root)
          ? root
          : [];
      setLots(list);
      if (root?.pagination) {
        setPagination(root.pagination);
      }
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.message ||
          "Không thể tải danh sách lô hàng kiểm duyệt.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [page, statusFilter, debouncedSearch]);

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      await Promise.resolve();
      if (!ignore) {
        fetchLots();
      }
    };
    load();
    return () => {
      ignore = true;
    };
  }, [fetchLots]);

  const handleToggleVisibility = async (lot) => {
    const willHide = lot.status !== "HIDDEN";
    const ok = window.confirm(
      willHide
        ? `Xác nhận ẨN lô hàng "${lot.title}" khỏi Marketplace công khai?`
        : `Xác nhận HIỆN LẠI lô hàng "${lot.title}" trên Marketplace công khai?`,
    );
    if (!ok) return;

    setActionId(lot.id);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      await toggleHideLot(lot.id, { hidden: willHide });
      setSuccessMsg(
        willHide
          ? `Đã ẩn lô hàng ${lot.lote_code || `#${lot.id}`} khỏi Marketplace.`
          : `Đã mở hiển thị lại lô hàng ${lot.lote_code || `#${lot.id}`} trên Marketplace.`,
      );
      await fetchLots();
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.message ||
          "Thao tác ẩn/hiện lô hàng thất bại.",
      );
    } finally {
      setActionId(null);
    }
  };

  return (
    <section className="space-y-6">
      {/* Controls */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-slate-200/60 p-1">
          {STATUS_FILTERS.map((tab) => {
            const active = statusFilter === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setStatusFilter(tab.key);
                  setPage(1);
                }}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-white text-slate-950 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5">
          <div className="relative w-full md:w-64">
            <MagnifyingGlassIcon className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Tìm tên lô, mã LOT, xuất xứ..."
              className="w-full rounded-2xl border border-slate-200 bg-white py-2 pl-9 pr-8 text-xs text-slate-900 outline-none focus:border-sky-500"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => setSearchInput("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <XMarkIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={fetchLots}
            disabled={isLoading}
            className="rounded-2xl border border-slate-200 bg-white p-2 text-slate-600 shadow-xs hover:bg-slate-50"
            title="Tải lại"
          >
            <ArrowPathIcon
              className={`h-4 w-4 ${isLoading ? "animate-spin text-sky-600" : ""}`}
            />
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="flex items-center justify-between rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700">
          <span>{errorMsg}</span>
          <button type="button" onClick={() => setErrorMsg("")}>
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {successMsg && (
        <div className="flex items-center justify-between rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs font-semibold text-emerald-800">
          <span>{successMsg}</span>
          <button type="button" onClick={() => setSuccessMsg("")}>
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Table */}
      {isLoading && lots.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white py-20 text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-3 border-sky-200 border-t-sky-600" />
          <p className="mt-3 text-xs text-slate-500">
            Đang tải danh sách lô hàng...
          </p>
        </div>
      ) : lots.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white py-20 text-center">
          <ShoppingBagIcon className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-bold text-slate-800">
            Không có lô hàng nào phù hợp
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/90 font-mono text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-4">Mã Lô</th>
                  <th className="px-5 py-4">Tiêu đề &amp; Phân loại</th>
                  <th className="px-5 py-4">Người bán (Farmer)</th>
                  <th className="px-5 py-4">Sản lượng &amp; Giá</th>
                  <th className="px-5 py-4">Kiểm định AI</th>
                  <th className="px-5 py-4">Trạng thái</th>
                  <th className="px-5 py-4 text-right">Kiểm duyệt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {lots.map((lot) => {
                  const isHidden = lot.status === "HIDDEN";
                  const badgeCls =
                    LOT_BADGE[lot.status] ||
                    "bg-slate-100 text-slate-700 border-slate-200";
                  const ai = lot.ai_analysis;

                  return (
                    <tr
                      key={lot.id}
                      className={`transition-colors hover:bg-slate-50/80 ${
                        isHidden ? "bg-rose-50/20" : ""
                      }`}
                    >
                      <td className="px-5 py-4 font-mono font-bold text-slate-500">
                        {lot.lote_code || `#${lot.id}`}
                      </td>

                      <td className="max-w-xs px-5 py-4">
                        <p className="truncate text-sm font-bold text-slate-900">
                          {lot.title}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          {lot.shrimp_type} • {lot.origin || "Việt Nam"}
                          {lot.export_certification
                            ? ` • ${lot.export_certification}`
                            : ""}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <p className="font-semibold text-slate-800">
                          {lot.user?.full_name || `Farmer #${lot.farmer_id}`}
                        </p>
                        <p className="font-mono text-[11px] text-slate-400">
                          {formatAddress(lot.user?.wallet_address)}
                        </p>
                      </td>

                      <td className="px-5 py-4 font-mono">
                        <p className="font-bold text-slate-900">
                          {formatNumber(lot.price)} {lot.currency}/{lot.unit}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          SL: {formatNumber(lot.quantity)} {lot.unit}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        {ai ? (
                          <div>
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                              <CheckBadgeIcon className="h-3.5 w-3.5" />
                              {formatConfidencePct(ai.confidence)}
                            </span>
                            <p className="mt-0.5 line-clamp-1 text-[11px] text-slate-500">
                              {ai.quality_grade}
                            </p>
                          </div>
                        ) : (
                          <span className="text-slate-400">Chưa có</span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeCls}`}
                        >
                          {lot.status}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Link
                            to={`/lots/${lot.id}`}
                            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50"
                            title="Xem trang chi tiết lô hàng"
                          >
                            Xem
                            <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
                          </Link>

                          <button
                            type="button"
                            id={`admin-toggle-hide-lot-${lot.id}`}
                            disabled={actionId === lot.id}
                            onClick={() => handleToggleVisibility(lot)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${
                              isHidden
                                ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                                : "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                            }`}
                          >
                            {isHidden ? (
                              <>
                                <EyeIcon className="h-3.5 w-3.5" />
                                Hiện lại trên sàn
                              </>
                            ) : (
                              <>
                                <EyeSlashIcon className="h-3.5 w-3.5" />
                                Ẩn khỏi Marketplace
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 px-6 py-4 text-xs">
              <span className="font-medium text-slate-500">
                Trang {pagination.page} / {pagination.totalPages} (Tổng{" "}
                {pagination.total} lô hàng)
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Trước
                </button>
                <button
                  type="button"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  Sau
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default LotsManagementTab;
