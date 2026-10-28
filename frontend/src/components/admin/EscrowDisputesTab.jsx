// src/components/admin/EscrowDisputesTab.jsx
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowPathIcon,
  ArrowPathRoundedSquareIcon,
  ArrowTopRightOnSquareIcon,
  CubeTransparentIcon,
  ScaleIcon,
  XMarkIcon,
} from "@heroicons/react/24/outline";
import { getAdminEscrows } from "../../api/admin.api";
import { refundOrder } from "../../api/order.api";
import { useContract } from "../../hooks/useContract";
import {
  formatAddress,
  formatDate,
  formatTxHash,
  getEtherscanTxUrl,
} from "../../utils/format";

const formatNumber = (v) => Number(v || 0).toLocaleString("vi-VN");

const ESCROW_TABS = [
  { key: "", label: "Tất cả" },
  { key: "LOCKED", label: "Đang khóa (LOCKED)" },
  { key: "RELEASED", label: "Đã giải ngân (RELEASED)" },
  { key: "REFUNDED", label: "Đã hoàn tiền (REFUNDED)" },
];

const ESCROW_BADGE = {
  LOCKED: "bg-blue-50 text-blue-700 border-blue-200",
  RELEASED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  REFUNDED: "bg-rose-50 text-rose-700 border-rose-200",
};

const EscrowDisputesTab = () => {
  const { refundPaymentOnChain, chainId, isMockMode, networkLabel } =
    useContract();

  const [orders, setOrders] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    total: 0,
    totalPages: 1,
  });
  const [page, setPage] = useState(1);
  const [escrowStatus, setEscrowStatus] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [refundingId, setRefundingId] = useState(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");

  const fetchEscrows = useCallback(async () => {
    setIsLoading(true);
    setErrorMsg("");
    try {
      const res = await getAdminEscrows({
        page,
        limit: 15,
        status: escrowStatus || undefined,
      });
      const root =
        res.data?.data?.result ?? res.data?.result ?? res.data?.data ?? res.data;
      const list = Array.isArray(root?.escrows)
        ? root.escrows
        : Array.isArray(root?.orders)
          ? root.orders
          : Array.isArray(root)
            ? root
            : [];
      setOrders(list);
      if (root?.pagination) {
        setPagination(root.pagination);
      }
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.message ||
          "Không thể tải danh sách giao dịch ký quỹ Escrow.",
      );
    } finally {
      setIsLoading(false);
    }
  }, [page, escrowStatus]);

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      await Promise.resolve();
      if (!ignore) {
        fetchEscrows();
      }
    };
    load();
    return () => {
      ignore = true;
    };
  }, [fetchEscrows]);

  const handleAdminRefund = async (item) => {
    const orderId = item.order_id || item.id;
    const reason = window.prompt(
      `Nhập lý do hoàn tiền bảo vệ người mua cho đơn #${orderId}:`,
      "Giải quyết tranh chấp bởi Quản trị viên sàn",
    );
    if (reason === null) return;

    setRefundingId(orderId);
    setErrorMsg("");
    setSuccessMsg("");
    try {
      const tx = await refundPaymentOnChain(orderId);
      await refundOrder(orderId, {
        txHash: tx.hash,
        reason: reason.trim() || "Admin hoàn tiền giải quyết tranh chấp",
      });
      setSuccessMsg(
        `Đã hoàn tiền Escrow cho đơn #${orderId} thành công (Tx: ${formatTxHash(tx.hash)}).`,
      );
      await fetchEscrows();
    } catch (err) {
      setErrorMsg(
        err?.response?.data?.message ||
          err?.message ||
          "Thực hiện hoàn tiền Escrow thất bại.",
      );
    } finally {
      setRefundingId(null);
    }
  };

  return (
    <section className="space-y-6">
      {/* Top bar */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-slate-200/60 p-1">
          {ESCROW_TABS.map((tab) => {
            const active = escrowStatus === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setEscrowStatus(tab.key);
                  setPage(1);
                }}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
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
          <span
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold ${
              isMockMode
                ? "border-amber-200 bg-amber-50 text-amber-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            <CubeTransparentIcon className="h-4 w-4" />
            {networkLabel}
          </span>

          <button
            type="button"
            onClick={fetchEscrows}
            disabled={isLoading}
            className="rounded-2xl border border-slate-200 bg-white p-2 text-slate-600 shadow-xs hover:bg-slate-50"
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
      {isLoading && orders.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white py-20 text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-3 border-sky-200 border-t-sky-600" />
          <p className="mt-3 text-xs text-slate-500">
            Đang tải danh sách ký quỹ Escrow...
          </p>
        </div>
      ) : orders.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white py-20 text-center">
          <ScaleIcon className="mx-auto h-10 w-10 text-slate-300" />
          <p className="mt-3 text-sm font-bold text-slate-800">
            Không có giao dịch ký quỹ nào thuộc trạng thái này
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50/90 font-mono text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-5 py-4">Đơn hàng</th>
                  <th className="px-5 py-4">Lô hàng &amp; Các bên</th>
                  <th className="px-5 py-4">Giá trị đơn</th>
                  <th className="px-5 py-4">TxHash On-chain</th>
                  <th className="px-5 py-4">Trạng thái Escrow</th>
                  <th className="px-5 py-4 text-right">Can thiệp Admin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((row) => {
                  // Row có thể là Order kèm escrow_transactions HOẶC bản ghi escrow_transactions kèm Order
                  const orderObj = row.Order || row;
                  const escrowObj =
                    row.escrow_transactions ||
                    (row.tx_lock !== undefined ? row : null);
                  const orderId = orderObj.id || row.order_id;
                  const lotObj = orderObj.ShrimpLot || row.ShrimpLot || null;
                  const buyerObj = orderObj.user || row.buyer || null;

                  const orderStatus = orderObj.order_status || "ESCROW";
                  const eStatus =
                    escrowObj?.status ||
                    (orderStatus === "COMPLETED"
                      ? "RELEASED"
                      : orderStatus === "CANCELLED"
                        ? "REFUNDED"
                        : orderStatus === "ESCROW" || orderStatus === "SHIPPING"
                          ? "LOCKED"
                          : "PENDING");

                  const txHash =
                    escrowObj?.tx_release ||
                    escrowObj?.tx_refund ||
                    escrowObj?.tx_lock ||
                    "";
                  const txUrl = !isMockMode
                    ? getEtherscanTxUrl(txHash, chainId)
                    : null;

                  const canRefund =
                    eStatus === "LOCKED" ||
                    orderStatus === "ESCROW" ||
                    orderStatus === "SHIPPING";

                  return (
                    <tr
                      key={`${orderId}-${row.id}`}
                      className="transition-colors hover:bg-slate-50/80"
                    >
                      <td className="px-5 py-4">
                        <p className="font-mono font-bold text-sky-700">
                          {orderObj.order_code ||
                            `ORD-${String(orderId).padStart(5, "0")}`}
                        </p>
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {formatDate(
                            escrowObj?.locked_at || orderObj.created_at,
                          )}
                        </p>
                      </td>

                      <td className="max-w-xs px-5 py-4">
                        {lotObj ? (
                          <Link
                            to={`/lots/${lotObj.id || orderObj.lot_id}`}
                            className="truncate font-bold text-slate-900 hover:text-sky-600 block"
                          >
                            {lotObj.title}
                          </Link>
                        ) : (
                          <p className="font-bold text-slate-800">
                            Lô #{orderObj.lot_id}
                          </p>
                        )}
                        <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                          Buyer:{" "}
                          {buyerObj?.full_name ||
                            formatAddress(buyerObj?.wallet_address) ||
                            `#${orderObj.buyer_id}`}
                        </p>
                      </td>

                      <td className="px-5 py-4 font-mono">
                        <p className="font-bold text-slate-900">
                          {formatNumber(
                            orderObj.total_amount || escrowObj?.escrow_amount,
                          )}{" "}
                          {orderObj.currency || "VND"}
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Đơn: {orderStatus}
                        </p>
                      </td>

                      <td className="px-5 py-4 font-mono text-[11px]">
                        {txHash ? (
                          txUrl ? (
                            <a
                              href={txUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-sky-700 hover:underline"
                            >
                              {formatTxHash(txHash)}
                              <ArrowTopRightOnSquareIcon className="h-3 w-3" />
                            </a>
                          ) : (
                            <span className="text-slate-700">
                              {formatTxHash(txHash)}
                            </span>
                          )
                        ) : (
                          <span className="text-slate-400">Chưa ký</span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                            ESCROW_BADGE[eStatus] ||
                            "border-slate-200 bg-slate-100 text-slate-600"
                          }`}
                        >
                          {eStatus}
                        </span>
                      </td>

                      <td className="px-5 py-4 text-right">
                        {canRefund ? (
                          <button
                            type="button"
                            id={`admin-refund-order-${orderId}`}
                            disabled={refundingId === orderId}
                            onClick={() => handleAdminRefund(row)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                          >
                            <ArrowPathRoundedSquareIcon className="h-3.5 w-3.5" />
                            {refundingId === orderId
                              ? "Đang hoàn tiền..."
                              : "Hoàn tiền (Refund)"}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            Đã đóng
                          </span>
                        )}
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
                Trang {pagination.page} / {pagination.totalPages}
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

export default EscrowDisputesTab;
