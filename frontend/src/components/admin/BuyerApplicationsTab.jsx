// src/components/admin/BuyerApplicationsTab.jsx
import { useCallback, useEffect, useState } from "react";
import {
  BuildingOffice2Icon,
  CheckCircleIcon,
  XCircleIcon,
  ArrowPathIcon,
} from "@heroicons/react/24/outline";
import {
  getBuyerApplications,
  approveBuyerApplication,
  rejectBuyerApplication,
} from "../../api/admin.api";
import { formatAddress, formatDate } from "../../utils/format";

const STATUS_BADGE = {
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
  APPROVED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
};

const BuyerApplicationsTab = () => {
  const [apps, setApps] = useState([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const fetchApps = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await getBuyerApplications({ status: statusFilter });
      const root = res.data?.data?.result ?? res.data?.result ?? res.data?.data ?? res.data;
      setApps(Array.isArray(root?.buyers) ? root.buyers : []);
    } catch (err) {
      setError(err?.response?.data?.message || "Không thể tải danh sách hồ sơ Buyer doanh nghiệp.");
    } finally {
      setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    fetchApps();
  }, [fetchApps]);

  const handleApprove = async (app) => {
    if (!window.confirm(`Phê duyệt nâng cấp "${app.company_name}" từ Khách lẻ (USER) lên Doanh nghiệp (BUYER)?`)) {
      return;
    }
    setBusyId(app.id);
    setNotice("");
    setError("");
    try {
      await approveBuyerApplication(app.id);
      setNotice(`Đã phê duyệt KYB cho ${app.company_name} — nâng quyền lên BUYER thành công.`);
      await fetchApps();
    } catch (err) {
      setError(err?.response?.data?.message || "Phê duyệt hồ sơ Buyer thất bại.");
    } finally {
      setBusyId(null);
    }
  };

  const handleReject = async (app) => {
    const reason = window.prompt("Nhập lý do từ chối hồ sơ pháp lý doanh nghiệp:", "Thông tin MST hoặc GPKD chưa khớp");
    if (reason === null) return;
    setBusyId(app.id);
    setNotice("");
    setError("");
    try {
      await rejectBuyerApplication(app.id, reason);
      setNotice(`Đã từ chối hồ sơ KYB của ${app.company_name}.`);
      await fetchApps();
    } catch (err) {
      setError(err?.response?.data?.message || "Từ chối hồ sơ Buyer thất bại.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-sky-50 text-sky-700">
              <BuildingOffice2Icon className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Xét Duyệt Hồ Sơ Khách Hàng Doanh Nghiệp (BUYER KYB)
              </h2>
              <p className="text-xs text-slate-500">
                Thẩm định pháp nhân (MST, GPKD, Đại diện pháp luật, Kho lạnh) trước khi nâng quyền từ Khách lẻ (USER) lên Buyer B2B.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {["ALL", "PENDING", "APPROVED", "REJECTED"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  statusFilter === st
                    ? "bg-slate-900 text-white"
                    : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                }`}
              >
                {st === "ALL" ? "Tất cả" : st === "PENDING" ? "Chờ duyệt" : st === "APPROVED" ? "Đã duyệt" : "Từ chối"}
              </button>
            ))}
            <button
              type="button"
              onClick={fetchApps}
              className="rounded-xl border border-slate-200 p-2 text-slate-600 hover:bg-slate-50"
              title="Làm mới"
            >
              <ArrowPathIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        {notice && (
          <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800">
            {notice}
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
            {error}
          </div>
        )}
      </div>

      {loading ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Đang tải danh sách hồ sơ Doanh nghiệp Buyer...
        </div>
      ) : apps.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">
          Chưa có hồ sơ đăng ký Khách hàng Doanh nghiệp (BUYER) nào trong bộ lọc này.
        </div>
      ) : (
        <div className="space-y-4">
          {apps.map((app) => (
            <div
              key={app.id}
              className="rounded-3xl border border-slate-200 bg-white p-6 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-bold text-slate-900">
                      {app.company_name}
                    </h3>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                        STATUS_BADGE[app.status] || "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {app.status}
                    </span>
                  </div>
                  <p className="mt-1 font-mono text-xs text-slate-500">
                    Ví Web3: {formatAddress(app.user?.wallet_address)} • Nộp lúc: {formatDate(app.submitted_at)}
                  </p>
                </div>

                {app.status === "PENDING" && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={busyId === app.id}
                      onClick={() => handleApprove(app)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      <CheckCircleIcon className="h-4 w-4" />
                      Phê duyệt lên BUYER
                    </button>
                    <button
                      type="button"
                      disabled={busyId === app.id}
                      onClick={() => handleReject(app)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:opacity-50"
                    >
                      <XCircleIcon className="h-4 w-4" />
                      Từ chối
                    </button>
                  </div>
                )}
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 rounded-2xl bg-slate-50 p-4 text-xs text-slate-700 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <span className="font-semibold text-slate-500">Mã số thuế (MST):</span>{" "}
                  <span className="font-mono font-bold text-slate-900">{app.tax_code}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Số GPKD / ĐKKD:</span>{" "}
                  <span className="font-mono font-bold text-slate-900">{app.business_license_no}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Đại diện pháp luật:</span>{" "}
                  <span className="font-semibold text-slate-900">{app.legal_representative}</span>
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Liên hệ:</span>{" "}
                  {app.phone || "—"} • {app.email || "—"}
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Trụ sở chính:</span>{" "}
                  {app.headquarters_address}
                </div>
                <div>
                  <span className="font-semibold text-slate-500">Kho lạnh / Sản lượng tháng:</span>{" "}
                  {app.warehouse_address || "Chưa khai báo"}
                  {app.monthly_volume_tons ? ` (${app.monthly_volume_tons} tấn/tháng)` : ""}
                </div>
              </div>

              {app.rejection_reason && (
                <p className="mt-3 text-xs text-rose-600">
                  Lý do từ chối: {app.rejection_reason}
                </p>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default BuyerApplicationsTab;

