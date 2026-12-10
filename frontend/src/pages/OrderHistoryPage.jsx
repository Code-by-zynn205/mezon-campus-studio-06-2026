// src/pages/OrderHistoryPage.jsx
// Quản lý đơn mua / đơn bán tích hợp đầy đủ Smart Contract Escrow:
// - Buyer: registerOrderOnChain + lockPaymentOnChain -> POST /api/order/:id/escrow
// - Farmer: POST /api/order/:id/ship
// - Buyer: releasePaymentOnChain -> POST /api/order/:id/complete + Đánh giá POST /api/reviews
// - Farmer / Admin: refundPaymentOnChain -> POST /api/order/:id/refund
// - Farmer: claimAfterTimelockOnChain -> POST /api/order/:id/complete

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { useContract } from "../hooks/useContract";
import {
  getMyOrders,
  confirmEscrow,
  shipOrder,
  completeOrder,
  refundOrder,
} from "../api/order.api";
import { getLotById } from "../api/lot.api";
import {
  formatAddress,
  formatTxHash,
  getEtherscanTxUrl,
  getLotImageUrl,
} from "../utils/format";
import ReviewOrderModal from "../components/common/ReviewOrderModal";
import {
  ArrowPathRoundedSquareIcon,
  ArrowRightIcon,
  ArrowTopRightOnSquareIcon,
  BanknotesIcon,
  CheckCircleIcon,
  ClockIcon,
  CubeTransparentIcon,
  ExclamationTriangleIcon,
  ShieldCheckIcon,
  ShoppingBagIcon,
  TruckIcon,
  UserCircleIcon,
  XCircleIcon,
} from "@heroicons/react/24/outline";
import { StarIcon as StarSolid } from "@heroicons/react/24/solid";

const TIMELOCK_MS = 14 * 24 * 60 * 60 * 1000; // 14 days default

const STATUS_CONFIG = {
  PENDING: {
    label: "Chờ khóa cọc Escrow",
    dotClass: "bg-amber-400 animate-pulse",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200",
  },
  ESCROW: {
    label: "Đã khóa Escrow - Chờ giao hàng",
    dotClass: "bg-blue-400 animate-pulse",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
  },
  SHIPPING: {
    label: "Đang giao hàng",
    dotClass: "bg-sky-400 animate-pulse",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200",
  },
  COMPLETED: {
    label: "Hoàn thành & Giải ngân",
    dotClass: "bg-emerald-500",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  CANCELLED: {
    label: "Đã hủy / Hoàn tiền Escrow",
    dotClass: "bg-red-400",
    badgeClass: "bg-red-50 text-red-600 border-red-200",
  },
  SOLD_OUT: {
    label: "Hết hàng",
    dotClass: "bg-slate-400",
    badgeClass: "bg-slate-50 text-slate-600 border-slate-200",
  },
};

const PIPELINE_STAGES = [
  { key: "PENDING", icon: ClockIcon, label: "Tạo đơn" },
  { key: "ESCROW", icon: CubeTransparentIcon, label: "Khóa Escrow" },
  { key: "SHIPPING", icon: TruckIcon, label: "Vận chuyển" },
  { key: "COMPLETED", icon: CheckCircleIcon, label: "Giải ngân" },
];

const getStageIndex = (status) => {
  if (status === "PENDING") return 0;
  if (status === "ESCROW") return 1;
  if (status === "SHIPPING") return 2;
  if (status === "COMPLETED") return 3;
  return -1;
};

const OrderPipeline = ({ status }) => {
  if (status === "CANCELLED" || status === "SOLD_OUT") {
    return (
      <div className="flex items-center gap-2 py-2">
        <XCircleIcon className="h-4 w-4 shrink-0 text-red-400" />
        <span className="text-xs font-medium text-red-500">
          {status === "SOLD_OUT"
            ? "Đã hủy - Lô hàng đã hết số lượng"
            : "Đã hủy - Tiền ký quỹ đã được hoàn trả cho người mua"}
        </span>
      </div>
    );
  }

  const currentIndex = getStageIndex(status);

  return (
    <div className="flex items-center gap-0 py-3">
      {PIPELINE_STAGES.map((stage, index) => {
        const isDone = currentIndex > index;
        const isActive = currentIndex === index;
        const Icon = stage.icon;

        return (
          <div key={stage.key} className="flex flex-1 items-center">
            <div className="flex flex-col items-center gap-1">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-full transition-all duration-300 ${isDone
                  ? "bg-emerald-500 text-white"
                  : isActive
                    ? "bg-sky-600 text-white ring-4 ring-sky-100"
                    : "border-2 border-slate-200 bg-white text-slate-300"
                  }`}
              >
                {isDone ? (
                  <CheckCircleIcon className="h-4 w-4" />
                ) : (
                  <Icon className="h-4 w-4" />
                )}
              </div>
              <span
                className={`hidden text-[9px] font-bold sm:block ${isActive
                  ? "text-sky-600"
                  : isDone
                    ? "text-emerald-600"
                    : "text-slate-400"
                  }`}
              >
                {stage.label}
              </span>
            </div>
            {index < PIPELINE_STAGES.length - 1 && (
              <div
                className={`mx-1 mb-4 h-[2px] flex-1 rounded-full transition-all duration-500 ${currentIndex > index ? "bg-emerald-400" : "bg-slate-200"
                  }`}
              />
            )}
          </div>
        );
      })}
    </div>
  );
};

const TxHashBadge = ({ label, txHash, chainId, isMockMode }) => {
  if (!txHash) return null;
  const url = !isMockMode ? getEtherscanTxUrl(txHash, chainId) : null;
  return (
    <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px]">
      <span className="font-semibold text-slate-500">{label}:</span>
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 font-mono font-semibold text-sky-700 hover:underline"
        >
          {formatTxHash(txHash)}
          <ArrowTopRightOnSquareIcon className="h-3 w-3" />
        </a>
      ) : (
        <span className="font-mono font-semibold text-slate-700">
          {formatTxHash(txHash)}
        </span>
      )}
    </div>
  );
};

const SkeletonOrderCard = () => (
  <div className="rounded-[var(--radius-xl)] border border-slate-200 bg-white p-5">
    <div className="flex gap-4">
      <div className="skeleton h-24 w-24 shrink-0 rounded-xl" />
      <div className="flex-1 space-y-3">
        <div className="skeleton h-3 w-1/3" />
        <div className="skeleton h-5 w-4/5" />
        <div className="skeleton h-3 w-2/3" />
        <div className="skeleton h-10 w-full rounded-xl" />
      </div>
    </div>
  </div>
);

const fallbackImage =
  "https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=900&q=85";

const STATUS_FILTERS = [
  { key: "ALL", label: "Tất cả" },
  { key: "PENDING", label: "Chờ khóa cọc" },
  { key: "ESCROW", label: "Đã khóa Escrow" },
  { key: "SHIPPING", label: "Đang giao hàng" },
  { key: "COMPLETED", label: "Hoàn thành" },
  { key: "REFUNDED", label: "Đã hủy / Hoàn tiền" },
];

const OrderHistoryPage = () => {
  const { user } = useAuth();
  const {
    registerOrderOnChain,
    lockPaymentOnChain,
    releasePaymentOnChain,
    refundPaymentOnChain,
    claimAfterTimelockOnChain,
    computeEscrowEthAmount,
    chainId,
    isMockMode,
    networkLabel,
    contractAddress,
  } = useContract();

  const isFarmer = user?.role === "FARMER";
  const isAdmin = user?.role === "ADMIN";

  const [selectedRoleTab, setSelectedRoleTab] = useState("FARMER");
  const viewRole = isFarmer ? selectedRoleTab : "BUYER";

  const [orders, setOrders] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [apiError, setApiError] = useState("");
  const [actionSuccessMsg, setActionSuccessMsg] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [processingId, setProcessingId] = useState(null);
  const [processingStepText, setProcessingStepText] = useState("");
  const [reviewOrder, setReviewOrder] = useState(null);
  const [isReviewOpen, setIsReviewOpen] = useState(false);
  const [shippingModalOrder, setShippingModalOrder] = useState(null);
  const [logisticsPartner, setLogisticsPartner] = useState(
    "ABA Cooltrans Cold-Chain",
  );
  const [trackingCode, setTrackingCode] = useState("");
  const [shipNotes, setShipNotes] = useState("");
  const [lastSync, setLastSync] = useState(null);
  const [nowEpochMs, setNowEpochMs] = useState(() => Date.now());

  const pollRef = useRef(null);

  /* ===== NORMALIZE ORDERS FROM REAL API (NO STALE LOCALSTORAGE) ===== */
  const normalizeOrders = useCallback(async (rawOrders) => {
    const cleanList = Array.isArray(rawOrders) ? rawOrders : [];
    const uniqueLotIds = [
      ...new Set(
        cleanList
          .filter((o) => !o.ShrimpLot && o.lot_id)
          .map((o) => String(o.lot_id)),
      ),
    ];

    const lotDataMap = {};
    const lotPromises = uniqueLotIds.map(async (lotId) => {
      try {
        const lotRes = await getLotById(lotId);
        const payload =
          lotRes.data?.data?.result ??
          lotRes.data?.result ??
          lotRes.data?.data ??
          lotRes.data;
        return { lotId, lotData: payload?.lot ?? payload };
      } catch {
        return { lotId, lotData: null };
      }
    });

    const fetchedLots = await Promise.all(lotPromises);
    fetchedLots.forEach(({ lotId, lotData }) => {
      if (lotData) lotDataMap[lotId] = lotData;
    });

    return cleanList.map((o) => {
      const lot_id = o.lot_id != null ? String(o.lot_id) : "";
      const lotData = o.ShrimpLot || lotDataMap[lot_id] || null;
      const idStr = o.id != null ? String(o.id) : "";

      const mediaImage = getLotImageUrl(lotData, fallbackImage);

      const unitPrice = o.unit_price
        ? Number(o.unit_price)
        : lotData?.price
          ? Number(lotData.price)
          : o.quantity && o.total_amount
            ? Number(o.total_amount) / Number(o.quantity)
            : 0;

      const escrowTx = Array.isArray(o.escrow_transactions)
        ? o.escrow_transactions[0]
        : o.escrow_transactions || null;

      return {
        ...o,
        id: idStr,
        lot_id,
        order_code:
          o.order_code || `ORD-${String(idStr).padStart(5, "0")}`,
        currency: o.currency || lotData?.currency || "VND",
        title: lotData?.title || o.title || `Lô tôm #${lot_id || idStr}`,
        price: unitPrice ? unitPrice.toLocaleString("vi-VN") : "0",
        unit: lotData?.unit || o.unit || "kg",
        image: mediaImage,
        farmer_id:
          lotData?.farmer_id != null
            ? String(lotData.farmer_id)
            : o.farmer_id != null
              ? String(o.farmer_id)
              : "",
        farmer_name:
          lotData?.user?.full_name || o.farmer_name || "Trang trại Mezon",
        farmer_wallet:
          lotData?.user?.wallet_address || o.farmer_wallet || "",
        buyer_id:
          o.buyer_id != null
            ? String(o.buyer_id)
            : o.user?.id != null
              ? String(o.user.id)
              : "",
        buyer_name: o.user?.full_name || o.buyer_name || "Người mua",
        buyer_wallet: o.user?.wallet_address || o.buyer_wallet || "",
        escrow_tx: escrowTx,
        reviewed: Boolean(o.reviewed || o.review),
        review_data: o.review || o.review_data || null,
      };
    });
  }, []);

  const extractOrderArray = (resData) => {
    const root =
      resData?.data?.result ?? resData?.result ?? resData?.data ?? resData;
    if (Array.isArray(root)) return root;
    if (Array.isArray(root?.orders)) return root.orders;
    if (Array.isArray(root?.items)) return root.items;
    return [];
  };

  const fetchOrdersSilent = useCallback(
    async (silent = false) => {
      if (!user?.id) return;
      if (!silent) setIsLoading(true);
      if (!silent) setApiError("");
      try {
        const response = await getMyOrders({
          role: viewRole,
          limit: 50,
        });
        const rawOrders = extractOrderArray(response.data);
        const normalized = await normalizeOrders(rawOrders);
        setOrders(normalized);
        const now = new Date();
        setLastSync(now);
        setNowEpochMs(now.getTime());
      } catch (err) {
        if (!silent) {
          setApiError(
            err.response?.data?.message ||
            "Không thể tải danh sách đơn hàng từ máy chủ.",
          );
        }
      } finally {
        if (!silent) setIsLoading(false);
      }
    },
    [user?.id, viewRole, normalizeOrders],
  );

  useEffect(() => {
    let ignore = false;
    const load = async () => {
      await Promise.resolve();
      if (!ignore) {
        fetchOrdersSilent(false);
      }
    };
    load();
    return () => {
      ignore = true;
    };
  }, [fetchOrdersSilent]);

  useEffect(() => {
    pollRef.current = setInterval(() => {
      fetchOrdersSilent(true);
    }, 15000);
    return () => clearInterval(pollRef.current);
  }, [fetchOrdersSilent]);

  const roleOrders = useMemo(() => {
    const currentUserId = user?.id ? String(user.id) : "";
    const currentWallet = user?.wallet_address?.toLowerCase() || "";

    if (viewRole === "FARMER") {
      return orders.filter((o) => {
        if (o.farmer_id && String(o.farmer_id) === currentUserId) return true;
        if (
          o.farmer_wallet &&
          currentWallet &&
          o.farmer_wallet.toLowerCase() === currentWallet
        ) {
          return true;
        }
        return false;
      });
    }

    return orders.filter((o) => {
      if (!isFarmer) return true;
      if (o.buyer_id && String(o.buyer_id) === currentUserId) return true;
      if (
        o.buyer_wallet &&
        currentWallet &&
        o.buyer_wallet.toLowerCase() === currentWallet
      ) {
        return true;
      }
      return false;
    });
  }, [orders, viewRole, user, isFarmer]);

  const isPending = (o) => o.order_status === "PENDING";
  const isEscrow = (o) => o.order_status === "ESCROW";
  const isShipping = (o) => o.order_status === "SHIPPING";
  const isCompleted = (o) => o.order_status === "COMPLETED";
  const isCancelled = (o) =>
    o.order_status === "CANCELLED" || o.order_status === "SOLD_OUT";

  const filteredOrders = useMemo(() => {
    return roleOrders.filter((order) => {
      if (statusFilter === "ALL") return true;
      if (statusFilter === "PENDING") return isPending(order);
      if (statusFilter === "ESCROW") return isEscrow(order);
      if (statusFilter === "SHIPPING") return isShipping(order);
      if (statusFilter === "COMPLETED") return isCompleted(order);
      if (statusFilter === "REFUNDED") return isCancelled(order);
      return order.order_status === statusFilter;
    });
  }, [roleOrders, statusFilter]);

  /* ===== 1. BUYER: REGISTER ORDER + LOCK ESCROW ON-CHAIN ===== */
  const handleConfirmEscrow = async (order) => {
    const ethDeposit = computeEscrowEthAmount(
      order.total_amount,
      order.currency,
    );
    const ok = window.confirm(
      `Xác nhận khóa cọc Escrow trên Smart Contract cho đơn hàng ${order.order_code}?\n\n` +
      `• Giá trị đơn hàng: ${Number(order.total_amount).toLocaleString("vi-VN")} ${order.currency}\n` +
      `• Giá trị ký quỹ On-chain: ${ethDeposit} ETH (${networkLabel})\n\n` +
      `Hệ thống sẽ gọi registerOrder và lockPayment qua ví MetaMask của bạn.`,
    );
    if (!ok) return;

    setProcessingId(order.id);
    setApiError("");
    try {
      setProcessingStepText("Bước 1/3: Đăng ký đơn hàng trên Smart Contract...");
      await registerOrderOnChain(
        order.id,
        order.lot_id,
        user?.wallet_address,
      );

      setProcessingStepText("Bước 2/3: Ký khóa tiền ký quỹ (lockPayment)...");
      const lockTx = await lockPaymentOnChain(order.id, ethDeposit);

      setProcessingStepText("Bước 3/3: Đồng bộ trạng thái Escrow với Backend...");
      await confirmEscrow(order.id, {
        txHash: lockTx.hash,
        network: lockTx.network || (isMockMode ? "mock" : "sepolia"),
        contractAddress,
        escrowAmount: Number(ethDeposit) || 0,
      });

      setActionSuccessMsg(
        `Đã khóa cọc Escrow thành công cho đơn ${order.order_code} (Tx: ${formatTxHash(lockTx.hash)}).`,
      );
      await fetchOrdersSilent(true);
    } catch (err) {
      setApiError(
        err?.response?.data?.message ||
        err?.message ||
        "Giao dịch khóa cọc Escrow thất bại.",
      );
    } finally {
      setProcessingId(null);
      setProcessingStepText("");
    }
  };

  /* ===== 2. FARMER: CONFIRM SHIPPING ===== */
  const handleShipOrder = (order) => {
    setShippingModalOrder(order);
    setLogisticsPartner(order.logistics_partner || "ABA Cooltrans Cold-Chain");
    setTrackingCode(
      order.tracking_code ||
      `COLD-${new Date().toISOString().slice(2, 10).replace(/-/g, "")}-${order.id}`,
    );
    setShipNotes("");
  };

  const handleConfirmShipModal = async (e) => {
    e.preventDefault();
    if (!shippingModalOrder) return;
    const order = shippingModalOrder;
    setProcessingId(order.id);
    setApiError("");
    try {
      setProcessingStepText("Đang cập nhật vận đơn chuỗi lạnh...");
      await shipOrder(order.id, {
        logistics_partner: logisticsPartner.trim() || "Vận tải lạnh nội bộ",
        tracking_code: trackingCode.trim() || undefined,
        notes: shipNotes.trim() || undefined,
      });
      setActionSuccessMsg(
        `Đã xuất kho & bàn giao vận chuyển lạnh đơn ${order.order_code} (${logisticsPartner} • Mã vận đơn: ${trackingCode}).`,
      );
      setShippingModalOrder(null);
      await fetchOrdersSilent(true);
    } catch (err) {
      setApiError(
        err?.response?.data?.message ||
        err?.message ||
        "Không thể xác nhận giao hàng.",
      );
    } finally {
      setProcessingId(null);
      setProcessingStepText("");
    }
  };

  /* ===== 3. BUYER: CONFIRM RECEIPT & RELEASE ESCROW ON-CHAIN ===== */
  const handleCompleteOrder = async (order) => {
    const ok = window.confirm(
      `Xác nhận đã nhận đủ hàng đạt chuẩn cho đơn ${order.order_code}?\n\n` +
      `MetaMask sẽ ký releasePayment(${order.id}) để giải ngân tiền ký quỹ cho Farmer.`,
    );
    if (!ok) return;

    setProcessingId(order.id);
    setApiError("");
    try {
      setProcessingStepText("Đang ký giải ngân (releasePayment) trên MetaMask...");
      const releaseTx = await releasePaymentOnChain(order.id);

      setProcessingStepText("Đang hoàn tất đơn hàng trên máy chủ...");
      await completeOrder(order.id, {
        txHash: releaseTx.hash,
      });

      setActionSuccessMsg(
        `Đã xác nhận nhận hàng & giải ngân thành công cho đơn ${order.order_code} (Tx: ${formatTxHash(releaseTx.hash)}).`,
      );
      await fetchOrdersSilent(true);
      setReviewOrder({ ...order, order_status: "COMPLETED" });
      setIsReviewOpen(true);
    } catch (err) {
      setApiError(
        err?.response?.data?.message ||
        err?.message ||
        "Giải ngân đơn hàng thất bại.",
      );
    } finally {
      setProcessingId(null);
      setProcessingStepText("");
    }
  };

  /* ===== 4. FARMER / ADMIN: REFUND ESCROW ON-CHAIN ===== */
  const handleRefundOrder = async (order) => {
    const ok = window.confirm(
      `Xác nhận hoàn trả tiền ký quỹ Escrow cho người mua đối với đơn ${order.order_code}?\n\n` +
      `Thao tác này sẽ gọi refundPayment(${order.id}) trên Smart Contract và hủy đơn hàng.`,
    );
    if (!ok) return;

    setProcessingId(order.id);
    setApiError("");
    try {
      setProcessingStepText("Đang ký hoàn tiền (refundPayment) trên MetaMask...");
      const refundTx = await refundPaymentOnChain(order.id);

      setProcessingStepText("Đang cập nhật hoàn tiền với Backend...");
      await refundOrder(order.id, {
        txHash: refundTx.hash,
      });

      setActionSuccessMsg(
        `Đã hoàn trả tiền ký quỹ Escrow cho đơn ${order.order_code} (Tx: ${formatTxHash(refundTx.hash)}).`,
      );
      await fetchOrdersSilent(true);
    } catch (err) {
      setApiError(
        err?.response?.data?.message ||
        err?.message ||
        "Hoàn tiền Escrow thất bại.",
      );
    } finally {
      setProcessingId(null);
      setProcessingStepText("");
    }
  };

  /* ===== 5. FARMER: CLAIM AFTER TIMELOCK ON-CHAIN ===== */
  const handleClaimTimelock = async (order) => {
    const ok = window.confirm(
      `Xác nhận rút tiền ký quỹ sau thời gian khóa an toàn (Time-lock) cho đơn ${order.order_code}?\n\n` +
      `Smart Contract sẽ kiểm tra điều kiện block.timestamp >= lockedAt + TIMELOCK_DURATION.`,
    );
    if (!ok) return;

    setProcessingId(order.id);
    setApiError("");
    try {
      setProcessingStepText(
        "Đang gọi claimAfterTimelock trên Smart Contract...",
      );
      const claimTx = await claimAfterTimelockOnChain(order.id);

      setProcessingStepText("Đang đồng bộ hoàn tất giải ngân...");
      await completeOrder(order.id, {
        txHash: claimTx.hash,
        isTimelockClaim: true,
      });

      setActionSuccessMsg(
        `Đã rút tiền ký quỹ sau Time-lock thành công cho đơn ${order.order_code} (Tx: ${formatTxHash(claimTx.hash)}).`,
      );
      await fetchOrdersSilent(true);
    } catch (err) {
      setApiError(
        err?.response?.data?.message ||
        err?.message ||
        "Rút tiền sau Time-lock thất bại.",
      );
    } finally {
      setProcessingId(null);
      setProcessingStepText("");
    }
  };

  const handleReviewSuccess = (orderId, reviewData) => {
    setOrders((prev) =>
      prev.map((item) =>
        String(item.id) === String(orderId)
          ? { ...item, reviewed: true, review_data: reviewData }
          : item,
      ),
    );
    setActionSuccessMsg("Cảm ơn bạn! Đánh giá đã được lưu công khai trên lô hàng.");
  };

  const pendingCount = roleOrders.filter(isPending).length;
  const escrowCount = roleOrders.filter(isEscrow).length;
  const shippingCount = roleOrders.filter(isShipping).length;
  const completedCount = roleOrders.filter(isCompleted).length;

  return (
    <main
      className="min-h-screen pb-16"
      style={{ background: "var(--surface-base)" }}
    >
      <div className="mx-auto max-w-5xl px-5 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${isMockMode
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-emerald-200 bg-emerald-50 text-emerald-800"
                  }`}
              >
                <CubeTransparentIcon className="h-3.5 w-3.5" />
                {networkLabel}
              </span>
              {!isMockMode && (
                <span className="font-mono text-[11px] text-slate-400">
                  Contract: {formatAddress(contractAddress)}
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {isFarmer
                ? viewRole === "FARMER"
                  ? "Quản lý đơn bán"
                  : "Quản lý đơn mua"
                : "Đơn mua của tôi"}
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              {viewRole === "FARMER"
                ? "Xác nhận vận chuyển, giải ngân Time-lock hoặc hoàn tiền bảo vệ người mua qua Smart Contract."
                : "Khóa cọc Escrow an toàn trên chuỗi, theo dõi vận chuyển và giải ngân khi nhận đủ hàng."}
            </p>

            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
                </span>
                Đồng bộ trực tiếp với máy chủ
              </span>
              {lastSync && (
                <span className="text-xs text-slate-400">
                  · Cập nhật lúc{" "}
                  {lastSync.toLocaleTimeString("vi-VN", {
                    hour: "2-digit",
                    minute: "2-digit",
                    second: "2-digit",
                  })}
                </span>
              )}
              <button
                type="button"
                id="orders-manual-refresh"
                onClick={() => fetchOrdersSilent(false)}
                className="ml-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition hover:border-sky-300 hover:bg-slate-50 hover:text-sky-700"
              >
                Làm mới
              </button>
            </div>
          </div>

          {/* Role toggle for Farmer */}
          {isFarmer ? (
            <div className="flex items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm">
              <button
                type="button"
                id="orders-view-farmer"
                onClick={() => setSelectedRoleTab("FARMER")}
                className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-all ${viewRole === "FARMER"
                  ? "bg-amber-500 text-white shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
                  }`}
              >
                <UserCircleIcon className="h-3.5 w-3.5" />
                Đơn bán
              </button>
              <button
                type="button"
                id="orders-view-buyer"
                onClick={() => setSelectedRoleTab("BUYER")}
                className={`flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-all ${viewRole === "BUYER"
                  ? "bg-sky-600 text-white shadow-sm"
                  : "text-slate-500 hover:text-slate-800"
                  }`}
              >
                <ShoppingBagIcon className="h-3.5 w-3.5" />
                Đơn mua
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-3.5 py-1.5 text-xs font-bold text-sky-800">
              <ShoppingBagIcon className="h-4 w-4 text-sky-600" />
              <span>Đơn mua của bạn</span>
            </div>
          )}
        </div>

        {/* Progress step indicator when signing MetaMask */}
        {processingId && processingStepText && (
          <div className="mb-5 flex items-center gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs font-semibold text-sky-800">
            <span className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-sky-300 border-t-sky-700" />
            <span>{processingStepText}</span>
          </div>
        )}

        {/* Action success banner */}
        {actionSuccessMsg && (
          <div className="mb-5 flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-semibold text-emerald-800 shadow-sm">
            <div className="flex items-center gap-2">
              <CheckCircleIcon className="h-4 w-4 shrink-0 text-emerald-600" />
              <span>{actionSuccessMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionSuccessMsg("")}
              className="text-emerald-600 hover:text-emerald-800"
            >
              Đóng
            </button>
          </div>
        )}

        {/* Error banner */}
        {apiError && (
          <div className="mb-5 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700">
            <div className="flex items-center gap-2">
              <ExclamationTriangleIcon className="h-4 w-4 shrink-0 text-red-500" />
              <span>{apiError}</span>
            </div>
            <button
              type="button"
              onClick={() => setApiError("")}
              className="text-red-500 hover:text-red-700"
            >
              Đóng
            </button>
          </div>
        )}

        {/* Filter tabs */}
        <div className="mb-6 flex flex-wrap gap-2">
          {STATUS_FILTERS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              id={`orders-filter-${tab.key.toLowerCase()}`}
              onClick={() => setStatusFilter(tab.key)}
              className={`rounded-xl border px-4 py-2 text-xs font-semibold transition ${statusFilter === tab.key
                ? "border-sky-500 bg-white text-sky-700 shadow-sm"
                : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700"
                }`}
            >
              {tab.label}
              {tab.key === "PENDING" && pendingCount > 0 && (
                <span className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-amber-100 px-1 text-[9px] font-bold text-amber-700">
                  {pendingCount}
                </span>
              )}
              {tab.key === "ESCROW" && escrowCount > 0 && (
                <span className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-100 px-1 text-[9px] font-bold text-blue-700">
                  {escrowCount}
                </span>
              )}
              {tab.key === "SHIPPING" && shippingCount > 0 && (
                <span className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-sky-100 px-1 text-[9px] font-bold text-sky-700">
                  {shippingCount}
                </span>
              )}
              {tab.key === "COMPLETED" && completedCount > 0 && (
                <span className="ml-1.5 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-100 px-1 text-[9px] font-bold text-emerald-700">
                  {completedCount}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Order cards */}
        {isLoading ? (
          <div className="space-y-4">
            {Array.from({ length: 3 }, (_, i) => (
              <SkeletonOrderCard key={i} />
            ))}
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-[var(--radius-xl)] border border-dashed border-slate-300 bg-white px-6 py-20 text-center">
            <ShoppingBagIcon className="h-10 w-10 text-slate-300" />
            <p className="mt-3 font-semibold text-slate-600">
              {viewRole === "FARMER"
                ? "Chưa có đơn bán nào thuộc trạng thái này"
                : "Chưa có đơn mua nào thuộc trạng thái này"}
            </p>
            <p className="mt-1 max-w-sm text-xs text-slate-400">
              {viewRole === "FARMER"
                ? "Khi khách đặt mua các lô tôm của bạn, đơn hàng sẽ hiển thị tại đây để bạn giao hàng và nhận thanh toán."
                : "Khám phá Marketplace để tìm mua các lô tôm được kiểm định kích cỡ AI và bảo lãnh Escrow."}
            </p>
            {statusFilter !== "ALL" ? (
              <button
                type="button"
                onClick={() => setStatusFilter("ALL")}
                className="mt-4 text-sm font-medium text-sky-600 hover:text-sky-800"
              >
                Xem tất cả đơn hàng
              </button>
            ) : viewRole === "BUYER" ? (
              <Link
                to="/marketplace"
                className="btn-primary mt-4 px-4 py-2 text-xs font-semibold"
              >
                Khám phá Marketplace
              </Link>
            ) : null}
          </div>
        ) : (
          <div className="space-y-4">
            {filteredOrders.map((order, index) => {
              const statusCfg =
                STATUS_CONFIG[order.order_status] || STATUS_CONFIG.ESCROW;
              const escrowTx = order.escrow_tx;
              const lockTxHash = escrowTx?.tx_lock || order.tx_lock || "";
              const releaseTxHash =
                escrowTx?.tx_release || order.tx_release || "";
              const refundTxHash =
                escrowTx?.tx_refund || order.tx_refund || "";

              const lockedAtMs = escrowTx?.locked_at
                ? new Date(escrowTx.locked_at).getTime()
                : order.created_at
                  ? new Date(order.created_at).getTime()
                  : 0;
              const unlockDate = lockedAtMs
                ? new Date(lockedAtMs + TIMELOCK_MS)
                : null;
              const isTimelockElapsed = Boolean(
                lockedAtMs && nowEpochMs >= lockedAtMs + TIMELOCK_MS,
              );

              return (
                <article
                  key={order.id || `order-${index}`}
                  className="overflow-hidden rounded-[var(--radius-xl)] border border-slate-200 bg-white shadow-[var(--shadow-card)] transition hover:shadow-[var(--shadow-raised)]"
                >
                  {/* Card header */}
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-3 ${isPending(order)
                      ? "bg-amber-50/60"
                      : isEscrow(order)
                        ? "bg-blue-50/60"
                        : isShipping(order)
                          ? "bg-sky-50/60"
                          : isCompleted(order)
                            ? "bg-emerald-50/60"
                            : isCancelled(order)
                              ? "bg-red-50/60"
                              : "bg-white"
                      }`}
                  >
                    <div className="flex items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-sky-700">
                        {order.order_code}
                      </span>
                      <span className="text-slate-300">|</span>
                      <span className="text-slate-500">
                        {order.created_at?.slice(0, 10)}
                      </span>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${statusCfg.badgeClass}`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${statusCfg.dotClass}`}
                      />
                      {statusCfg.label}
                    </span>
                  </div>

                  {/* Card body */}
                  <div className="p-5 sm:p-6">
                    <div className="flex flex-col gap-4 sm:flex-row">
                      {/* Image */}
                      <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 sm:h-28 sm:w-28">
                        <img
                          src={order.image || fallbackImage}
                          alt={order.title || "Lô hàng"}
                          className="h-full w-full object-cover"
                          onError={(e) => {
                            e.currentTarget.onerror = null;
                            e.currentTarget.src = fallbackImage;
                          }}
                        />
                      </div>

                      {/* Details */}
                      <div className="min-w-0 flex-1 space-y-2">
                        <Link
                          to={`/lots/${order.lot_id}`}
                          className="block truncate text-base font-bold text-slate-900 transition hover:text-sky-600"
                        >
                          {order.title}
                        </Link>

                        <div className="flex flex-wrap gap-3 text-xs text-slate-500">
                          <span>
                            Đơn giá:{" "}
                            <strong className="font-mono text-slate-900">
                              {order.price} {order.currency}
                            </strong>{" "}
                            / {order.unit}
                          </span>
                          <span>|</span>
                          <span>
                            Sản lượng đặt:{" "}
                            <strong className="text-slate-900">
                              {Number(order.quantity).toLocaleString("vi-VN")}{" "}
                              {order.unit}
                            </strong>
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                          <UserCircleIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          {viewRole === "BUYER" ? (
                            <span>
                              Người bán:{" "}
                              <strong className="text-slate-700">
                                {order.farmer_name}
                              </strong>
                            </span>
                          ) : (
                            <span>
                              Người mua:{" "}
                              <strong className="text-slate-700">
                                {order.buyer_name ||
                                  formatAddress(order.buyer_wallet) ||
                                  "Người mua"}
                              </strong>
                            </span>
                          )}
                          <span className="mx-1 text-slate-300">|</span>
                          <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span className="font-mono text-slate-600">
                            {viewRole === "BUYER"
                              ? formatAddress(order.farmer_wallet) || "N/A"
                              : formatAddress(order.buyer_wallet) || "N/A"}
                          </span>
                        </div>

                        {/* On-chain Transaction Hash Badges */}
                        {(lockTxHash || releaseTxHash || refundTxHash) && (
                          <div className="flex flex-wrap gap-2 pt-1">
                            <TxHashBadge
                              label="Tx Lock"
                              txHash={lockTxHash}
                              chainId={chainId}
                              isMockMode={isMockMode}
                            />
                            <TxHashBadge
                              label="Tx Giải ngân"
                              txHash={releaseTxHash}
                              chainId={chainId}
                              isMockMode={isMockMode}
                            />
                            <TxHashBadge
                              label="Tx Hoàn tiền"
                              txHash={refundTxHash}
                              chainId={chainId}
                              isMockMode={isMockMode}
                            />
                          </div>
                        )}

                        {/* Enterprise B2B Delivery, E-Invoice & Cold-Chain Tracking */}
                        {(order.shipping_address ||
                          order.invoice_tax_code ||
                          order.tracking_code ||
                          Number(order.vat_amount) > 0) && (
                            <div className="mt-2 grid gap-1.5 rounded-xl border border-slate-100 bg-slate-50/85 p-3 text-[11px] text-slate-600 sm:grid-cols-2">
                              {order.shipping_address && (
                                <div className="sm:col-span-2">
                                  <span className="font-semibold text-slate-700">
                                    Giao nhận B2B:{" "}
                                  </span>
                                  {order.recipient_name
                                    ? `${order.recipient_name} (${order.recipient_phone || "N/A"}) — `
                                    : ""}
                                  {order.shipping_address}
                                </div>
                              )}
                              {order.invoice_tax_code && (
                                <div>
                                  <span className="font-semibold text-slate-700">
                                    Hóa đơn VAT:{" "}
                                  </span>
                                  {order.invoice_company_name || "Doanh nghiệp"} •{" "}
                                  <span className="font-mono font-semibold text-emerald-700">
                                    MST {order.invoice_tax_code}
                                  </span>
                                </div>
                              )}
                              {Number(order.vat_amount) > 0 && (
                                <div>
                                  <span className="font-semibold text-slate-700">
                                    Thuế GTGT:{" "}
                                  </span>
                                  <span className="font-mono">
                                    {Number(order.vat_amount).toLocaleString("vi-VN")}{" "}
                                    {order.currency}
                                  </span>
                                </div>
                              )}
                              {(order.logistics_partner || order.tracking_code) && (
                                <div className="sm:col-span-2 flex flex-wrap items-center gap-2 pt-0.5 text-sky-800">
                                  <TruckIcon className="h-3.5 w-3.5 text-sky-600" />
                                  <span className="font-semibold">
                                    {order.logistics_partner || "Vận chuyển lạnh"}
                                  </span>
                                  {order.tracking_code && (
                                    <span className="rounded bg-sky-100 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-800">
                                      Mã vận đơn: {order.tracking_code}
                                    </span>
                                  )}
                                </div>
                              )}
                            </div>
                          )}

                        {/* Timelock info for Escrow/Shipping */}
                        {(isEscrow(order) || isShipping(order)) &&
                          unlockDate && (
                            <p className="text-[11px] text-slate-400">
                              Mốc bảo vệ Time-lock (14 ngày):{" "}
                              <span className="font-mono font-medium text-slate-600">
                                {unlockDate.toLocaleDateString("vi-VN")}
                              </span>
                              {isTimelockElapsed && (
                                <span className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                  Đã đủ điều kiện rút Time-lock
                                </span>
                              )}
                            </p>
                          )}

                        <OrderPipeline status={order.order_status} />
                      </div>

                      {/* Right actions */}
                      <div className="flex shrink-0 flex-col items-end justify-between gap-3">
                        <div className="text-right">
                          <p className="text-[10px] text-slate-400">
                            Tổng thanh toán (Escrow)
                          </p>
                          <p className="font-mono text-xl font-extrabold text-emerald-600">
                            {Number(order.total_amount).toLocaleString("vi-VN")}
                            <span className="ml-1 text-xs font-normal text-emerald-500">
                              {order.currency}
                            </span>
                          </p>
                        </div>

                        <div className="flex flex-col items-end gap-2">
                          {/* ===== FARMER / SELLER ACTIONS ===== */}
                          {(viewRole === "FARMER" || isAdmin) && (
                            <>
                              {isPending(order) && (
                                <span className="inline-flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-medium text-amber-700">
                                  <ClockIcon className="h-4 w-4 animate-pulse text-amber-500" />
                                  Chờ người mua khóa cọc
                                </span>
                              )}

                              {isEscrow(order) && (
                                <button
                                  type="button"
                                  id={`farmer-ship-${order.id}`}
                                  onClick={() => handleShipOrder(order)}
                                  disabled={processingId === order.id}
                                  className="btn-primary flex items-center gap-1.5 shadow-sm"
                                >
                                  <TruckIcon className="h-4 w-4" />
                                  {processingId === order.id
                                    ? "Đang xử lý..."
                                    : "Xác nhận giao hàng"}
                                </button>
                              )}

                              {(isEscrow(order) || isShipping(order)) && (
                                <div className="flex flex-wrap justify-end gap-1.5">
                                  <button
                                    type="button"
                                    id={`farmer-refund-${order.id}`}
                                    onClick={() => handleRefundOrder(order)}
                                    disabled={processingId === order.id}
                                    className="inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 transition hover:bg-red-100 disabled:opacity-50"
                                  >
                                    <ArrowPathRoundedSquareIcon className="h-3.5 w-3.5" />
                                    Hoàn tiền (Refund)
                                  </button>

                                  <button
                                    type="button"
                                    id={`farmer-timelock-${order.id}`}
                                    onClick={() => handleClaimTimelock(order)}
                                    disabled={processingId === order.id}
                                    title="Rút tiền ký quỹ khi đã hết thời hạn khóa Time-lock trên Smart Contract"
                                    className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition disabled:opacity-50 ${isTimelockElapsed
                                      ? "border-emerald-300 bg-emerald-600 text-white hover:bg-emerald-700"
                                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                                      }`}
                                  >
                                    <BanknotesIcon className="h-3.5 w-3.5" />
                                    Rút tiền sau Time-lock
                                  </button>
                                </div>
                              )}

                              {isCompleted(order) && (
                                <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-700">
                                  <CheckCircleIcon className="h-4 w-4 text-emerald-600" />
                                  Đã hoàn tất &amp; giải ngân
                                </span>
                              )}
                            </>
                          )}

                          {/* ===== BUYER ACTIONS ===== */}
                          {viewRole === "BUYER" && (
                            <>
                              {isPending(order) && (
                                <button
                                  type="button"
                                  id={`order-escrow-${order.id}`}
                                  onClick={() => handleConfirmEscrow(order)}
                                  disabled={processingId === order.id}
                                  className="btn-primary flex items-center gap-1.5 shadow-sm"
                                  style={{ background: "#d97706" }}
                                >
                                  <ShieldCheckIcon className="h-4 w-4" />
                                  {processingId === order.id
                                    ? "Đang khóa Escrow..."
                                    : "Khóa cọc Escrow"}
                                </button>
                              )}

                              {isEscrow(order) && (
                                <span className="inline-flex items-center gap-1 rounded-lg border border-blue-100 bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-600">
                                  <ShieldCheckIcon className="h-4 w-4 text-blue-500" />
                                  Đã khóa Escrow - Chờ giao hàng
                                </span>
                              )}

                              {isShipping(order) && (
                                <button
                                  type="button"
                                  id={`buyer-complete-${order.id}`}
                                  onClick={() => handleCompleteOrder(order)}
                                  disabled={processingId === order.id}
                                  className="btn-primary flex items-center gap-1.5 shadow-sm"
                                  style={{ background: "#059669" }}
                                >
                                  <CheckCircleIcon className="h-4 w-4" />
                                  {processingId === order.id
                                    ? "Đang giải ngân..."
                                    : "Xác nhận đã nhận hàng"}
                                </button>
                              )}

                              {isCompleted(order) && !order.reviewed && (
                                <button
                                  type="button"
                                  id={`order-review-${order.id}`}
                                  onClick={() => {
                                    setReviewOrder(order);
                                    setIsReviewOpen(true);
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 px-3 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-amber-600"
                                >
                                  <StarSolid className="h-3.5 w-3.5" />
                                  Đánh giá lô hàng
                                </button>
                              )}

                              {order.reviewed && (
                                <span className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                                  <StarSolid className="h-3 w-3" />
                                  {order.review_data?.rating || 5}/5 Đã đánh giá
                                </span>
                              )}
                            </>
                          )}

                          <Link
                            to={`/lots/${order.lot_id}`}
                            id={`order-detail-${order.id}`}
                            className="btn-ghost border border-slate-200 text-xs shadow-sm"
                          >
                            Xem lô hàng
                            <ArrowRightIcon className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <ReviewOrderModal
        isOpen={isReviewOpen}
        onClose={() => {
          setIsReviewOpen(false);
          setReviewOrder(null);
        }}
        order={reviewOrder}
        onSuccess={handleReviewSuccess}
      />

      {shippingModalOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-slate-100 bg-white p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">
              Xuất kho &amp; Bàn giao Vận chuyển Chuỗi lạnh
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Đơn hàng{" "}
              <strong className="font-mono text-sky-700">
                {shippingModalOrder.order_code}
              </strong>{" "}
              — cập nhật đơn vị vận tải lạnh và mã vận đơn để Buyer theo dõi.
            </p>
            <form onSubmit={handleConfirmShipModal} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Đơn vị vận tải chuỗi lạnh *
                </label>
                <input
                  type="text"
                  required
                  value={logisticsPartner}
                  onChange={(e) => setLogisticsPartner(e.target.value)}
                  placeholder="VD: ABA Cooltrans / Xe bồn oxy chuyên dụng"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Mã vận đơn / Biển số xe lạnh *
                </label>
                <input
                  type="text"
                  required
                  value={trackingCode}
                  onChange={(e) => setTrackingCode(e.target.value)}
                  placeholder="VD: COLD-261207-94C18291"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 font-mono text-sm text-slate-900 outline-none focus:border-sky-400"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Ghi chú niêm phong chì / nhiệt độ xuất kho
                </label>
                <input
                  type="text"
                  value={shipNotes}
                  onChange={(e) => setShipNotes(e.target.value)}
                  placeholder="VD: Chì niêm phong #SL-8841, nhiệt độ thùng -18.2°C"
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-900 outline-none focus:border-sky-400"
                />
              </div>
              <div className="flex gap-3 border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => setShippingModalOrder(null)}
                  className="flex-1 rounded-xl border border-slate-200 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={processingId === shippingModalOrder.id}
                  className="btn-primary flex-1 justify-center"
                >
                  <TruckIcon className="h-4 w-4" />
                  Xác nhận xuất kho
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </main>
  );
};

export default OrderHistoryPage;
