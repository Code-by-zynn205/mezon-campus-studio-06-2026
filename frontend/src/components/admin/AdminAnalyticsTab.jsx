// src/components/admin/AdminAnalyticsTab.jsx
import { useCallback, useEffect, useState } from "react";
import {
  ArrowPathIcon,
  BanknotesIcon,
  ClockIcon,
  CubeTransparentIcon,
  ShoppingBagIcon,
  UsersIcon,
} from "@heroicons/react/24/outline";
import { getAdminStats } from "../../api/admin.api";

const formatNumber = (v) => Number(v || 0).toLocaleString("vi-VN");

const BreakdownList = ({ title, subtitle, dataObj = {}, accentClass = "bg-sky-500" }) => {
  const entries = Object.entries(dataObj || {});
  const total = entries.reduce((sum, [, count]) => sum + (Number(count) || 0), 0);

  return (
    <article className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
      <h3 className="text-sm font-bold text-slate-900">{title}</h3>
      <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>

      {entries.length === 0 ? (
        <p className="mt-6 text-xs text-slate-400">Chưa có dữ liệu thống kê.</p>
      ) : (
        <div className="mt-5 space-y-3.5">
          {entries.map(([key, val]) => {
            const count = Number(val) || 0;
            const pct = total > 0 ? Math.round((count / total) * 100) : 0;
            return (
              <div key={key}>
                <div className="mb-1 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">{key}</span>
                  <span className="font-mono text-slate-500">
                    {formatNumber(count)} ({pct}%)
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${accentClass}`}
                    style={{ width: `${Math.max(pct, count > 0 ? 4 : 0)}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </article>
  );
};

const AdminAnalyticsTab = ({ onNavigateTab }) => {
  const [stats, setStats] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchStats = useCallback(async () => {
    setIsLoading(true);
    setError("");
    try {
      const res = await getAdminStats();
      const data =
        res.data?.data?.stats ??
        res.data?.stats ??
        res.data?.data ??
        res.data;
      setStats(data || {});
    } catch (err) {
      setError(
        err?.response?.data?.message ||
          "Không thể tải số liệu thống kê hệ thống.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      await Promise.resolve();
      if (!ignore) {
        fetchStats();
      }
    };
    load();
    return () => {
      ignore = true;
    };
  }, [fetchStats]);

  if (isLoading && !stats) {
    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div
            key={i}
            className="h-28 rounded-3xl border border-slate-200 bg-white p-5"
          >
            <div className="skeleton h-3 w-1/2" />
            <div className="skeleton mt-3 h-7 w-2/3" />
          </div>
        ))}
      </div>
    );
  }

  const totalVolume =
    stats?.totalTransactionVolume ?? stats?.totalEscrowAmount ?? 0;
  const volumeByCurrency = stats?.volumeByCurrency || {};

  return (
    <section className="space-y-6">
      {/* Header action */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Báo cáo Tổng quan Sàn giao dịch
          </h2>
          <p className="text-xs text-slate-500">
            Số liệu thời gian thực từ cơ sở dữ liệu PostgreSQL (Neon Cloud) &amp; hợp đồng Escrow
          </p>
        </div>
        <button
          type="button"
          onClick={fetchStats}
          disabled={isLoading}
          className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-xs transition hover:bg-slate-50"
        >
          <ArrowPathIcon
            className={`h-4 w-4 ${isLoading ? "animate-spin text-sky-600" : ""}`}
          />
          Làm mới số liệu
        </button>
      </div>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <article className="flex items-center justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Tổng người dùng
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-slate-950">
              {formatNumber(stats?.totalUsers)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              {stats?.lockedUsersCount
                ? `${stats.lockedUsersCount} tài khoản đang khóa`
                : "Tất cả đang hoạt động"}
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
            <UsersIcon className="h-6 w-6" />
          </div>
        </article>

        <article className="flex items-center justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Tổng lô thủy sản
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-slate-950">
              {formatNumber(stats?.totalLots)}
            </p>
            <p className="mt-0.5 text-[11px] text-slate-500">
              Thương phẩm &amp; Tôm giống
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <CubeTransparentIcon className="h-6 w-6" />
          </div>
        </article>

        <article className="flex items-center justify-between rounded-3xl border border-slate-200 bg-white p-5 shadow-xs">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Tổng đơn giao dịch
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-slate-950">
              {formatNumber(stats?.totalOrders)}
            </p>
            <p className="mt-0.5 text-[11px] text-emerald-600">
              Bảo vệ bởi Smart Contract
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <ShoppingBagIcon className="h-6 w-6" />
          </div>
        </article>

        <article
          onClick={() => onNavigateTab?.("FARMER_APPLICATIONS")}
          className="flex cursor-pointer items-center justify-between rounded-3xl border border-amber-200 bg-amber-50/50 p-5 shadow-xs transition hover:bg-amber-50"
        >
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
              Đơn Farmer chờ duyệt
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-amber-950">
              {formatNumber(stats?.pendingApplications)}
            </p>
            <p className="mt-0.5 text-[11px] font-medium text-amber-700">
              Bấm để xét duyệt ngay →
            </p>
          </div>
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-100 text-amber-700">
            <ClockIcon className="h-6 w-6" />
          </div>
        </article>
      </div>

      {/* Transaction Volume Card */}
      <article className="rounded-3xl border border-emerald-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <BanknotesIcon className="h-7 w-7" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                Tổng khối lượng giao dịch qua Escrow
              </p>
              <p className="mt-1 font-mono text-2xl font-extrabold text-emerald-700">
                {formatNumber(totalVolume)}
              </p>
            </div>
          </div>

          {Object.keys(volumeByCurrency).length > 0 && (
            <div className="flex flex-wrap gap-3">
              {Object.entries(volumeByCurrency).map(([cur, entry]) => {
                const numericAmount =
                  typeof entry === "object" && entry !== null
                    ? entry.amount
                    : entry;
                const orderCount =
                  typeof entry === "object" && entry !== null
                    ? entry.orders
                    : null;
                return (
                  <div
                    key={cur}
                    className="rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-right"
                  >
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      Khối lượng {cur}
                      {orderCount != null ? ` (${orderCount} đơn)` : ""}
                    </p>
                    <p className="font-mono text-sm font-bold text-slate-900">
                      {formatNumber(numericAmount)} {cur}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </article>

      {/* Visual Breakdowns */}
      <div className="grid gap-6 lg:grid-cols-3">
        <BreakdownList
          title="Cơ cấu Người dùng"
          subtitle="Phân bổ tài khoản theo vai trò"
          dataObj={stats?.usersByRole}
          accentClass="bg-sky-500"
        />
        <BreakdownList
          title="Trạng thái Lô hàng"
          subtitle="Tình trạng niêm yết & kiểm duyệt"
          dataObj={stats?.lotsByStatus}
          accentClass="bg-indigo-500"
        />
        <BreakdownList
          title="Trạng thái Đơn hàng"
          subtitle="Tiến độ thực hiện hợp đồng"
          dataObj={stats?.ordersByStatus || stats?.escrowByStatus}
          accentClass="bg-emerald-500"
        />
      </div>
    </section>
  );
};

export default AdminAnalyticsTab;
