// src/pages/LotProgressPage.jsx
// Trang hiển thị tiến trình xử lý thực tế sau khi đăng lô hàng
// Kết nối Backend WebSocket (LOT_PROGRESS) kèm cơ chế tự động fallback sang polling GET /api/lots/:id

import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  ArrowRightIcon,
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
  ClockIcon,
  CubeTransparentIcon,
  ExclamationTriangleIcon,
  ShieldCheckIcon,
  SparklesIcon,
  SignalIcon,
} from "@heroicons/react/24/outline";
import { getLotById, recordLotBlockchain } from "../api/lot.api";
import { useContract } from "../hooks/useContract";
import {
  formatConfidencePct,
  formatTxHash,
  getEtherscanTxUrl,
} from "../utils/format";

const PROGRESS_STAGES = [
  {
    id: "UPLOAD",
    icon: CubeTransparentIcon,
    label: "1. Lưu trữ Media & Chứng nhận lên IPFS",
    desc: "Đang tải video, hình ảnh và chứng chỉ PDF lên mạng phi tập trung IPFS Pinata...",
    doneDesc: "Đã tạo CID bất biến trên IPFS cho hồ sơ lô hàng.",
    accentClass: "text-sky-600",
    bgClass: "bg-sky-50 border-sky-200",
    fillClass: "bg-sky-500",
  },
  {
    id: "AI",
    icon: SparklesIcon,
    label: "2. Kiểm định kích cỡ & độ đồng đều bằng AI",
    desc: "Mô hình YOLO11s + ByteTrack đang đếm số lượng tôm, ước tính size con/kg và độ đồng đều...",
    doneDesc: "Hoàn tất phân tích kích cỡ, độ đồng đều và phân hạng thương phẩm.",
    accentClass: "text-indigo-600",
    bgClass: "bg-indigo-50 border-indigo-200",
    fillClass: "bg-indigo-500",
  },
  {
    id: "BLOCKCHAIN",
    icon: ShieldCheckIcon,
    label: "3. Neo Proof of Origin trên Smart Contract",
    desc: "Xác thực chữ ký ví Farmer và ghi nhận mã hồ sơ CID lên mạng Blockchain...",
    doneDesc: "Đã ghi nhận Transaction Hash xác thực nguồn gốc lô hàng.",
    accentClass: "text-emerald-600",
    bgClass: "bg-emerald-50 border-emerald-200",
    fillClass: "bg-emerald-500",
  },
];

function resolveWsUrls() {
  const explicitWs = import.meta.env.VITE_WS_URL;
  if (explicitWs) return [explicitWs];
  const apiUrl = import.meta.env.VITE_API_URL || "http://localhost:5000";
  try {
    const u = new URL(apiUrl);
    const proto = u.protocol === "https:" ? "wss:" : "ws:";
    return [`${proto}//${u.host}`, `${proto}//${u.host}/ws`];
  } catch {
    return ["ws://localhost:5000", "ws://localhost:5000/ws"];
  }
}

const StatusBadge = ({ status }) => {
  if (status === "error") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-2.5 py-0.5 text-[10px] font-semibold text-red-700">
        <ExclamationTriangleIcon className="h-3 w-3" />
        Cần kiểm tra
      </span>
    );
  }
  if (status === "processing") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-2.5 py-0.5 text-[10px] font-semibold text-sky-700">
        <span className="h-2 w-2 animate-pulse rounded-full bg-sky-500" />
        Đang xử lý
      </span>
    );
  }
  if (status === "done") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-700">
        <CheckCircleIcon className="h-3 w-3" />
        Hoàn thành
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-semibold text-slate-500">
      <ClockIcon className="h-3 w-3" />
      Chờ xử lý
    </span>
  );
};

const StageRow = ({ stage, status, progress, customMessage }) => {
  const Icon = stage.icon;
  return (
    <li
      className={`rounded-[var(--radius-lg)] border p-5 transition-all duration-300 ${
        status === "done"
          ? "border-emerald-200 bg-emerald-50/60"
          : status === "error"
            ? "border-red-200 bg-red-50/60"
            : status === "processing"
              ? stage.bgClass
              : "border-slate-200 bg-white"
      }`}
    >
      <div className="flex items-start gap-4">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
            status === "done"
              ? "bg-emerald-100 text-emerald-600"
              : status === "error"
                ? "bg-red-100 text-red-600"
                : status === "processing"
                  ? `bg-white ${stage.accentClass} shadow-sm`
                  : "bg-slate-100 text-slate-400"
          }`}
        >
          {status === "done" ? (
            <CheckCircleIcon className="h-6 w-6" />
          ) : (
            <Icon
              className={`h-5 w-5 ${status === "processing" ? "animate-pulse" : ""}`}
            />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <p
              className={`text-sm font-bold ${
                status === "done" ? "text-emerald-900" : "text-slate-900"
              }`}
            >
              {stage.label}
            </p>
            <StatusBadge status={status} />
          </div>

          <p className="mt-1 text-xs leading-relaxed text-slate-600">
            {customMessage || (status === "done" ? stage.doneDesc : stage.desc)}
          </p>

          {(status === "processing" || status === "done") && (
            <div className="mt-3">
              <div className="mb-1 flex justify-between font-mono text-[10px] text-slate-400">
                <span>Tiến trình</span>
                <span>{status === "done" ? 100 : Math.round(progress)}%</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    status === "done" ? "bg-emerald-500" : stage.fillClass
                  }`}
                  style={{
                    width: `${status === "done" ? 100 : Math.max(progress, 12)}%`,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </li>
  );
};

const LotProgressPage = () => {
  const { id } = useParams();
  const location = useLocation();
  const {
    createLotListing,
    chainId,
    isMockMode,
    networkLabel,
    contractAddress,
  } = useContract();

  const initialTxHash = location.state?.txHash || "";
  const initialWarning = location.state?.chainWarning || "";

  const [lotData, setLotData] = useState(null);
  const [lotTitle, setLotTitle] = useState(
    location.state?.title || `Lô hàng #${id}`,
  );
  const [txHash, setTxHash] = useState(initialTxHash);
  const [wsConnected, setWsConnected] = useState(false);
  const [stageStates, setStageStates] = useState([
    "processing",
    "pending",
    "pending",
  ]);
  const [stageProgress, setStageProgress] = useState([25, 0, 0]);
  const [stageMessages, setStageMessages] = useState(["", "", ""]);
  const [errorBanner, setErrorBanner] = useState(initialWarning);
  const [isSigningChain, setIsSigningChain] = useState(false);

  const pollTimerRef = useRef(null);

  const syncStatesFromLot = useCallback(
    (lot) => {
      if (!lot) return;
      if (lot.title) setLotTitle(lot.title);
      setLotData(lot);

      const hasIpfs = Boolean(
        lot.ipfs_metadata?.cid ||
          (Array.isArray(lot.lot_media) && lot.lot_media.length > 0),
      );
      const hasAi = Boolean(lot.ai_analysis);
      const bcRec = Array.isArray(lot.blockchain_records)
        ? lot.blockchain_records[0]
        : lot.blockchain_records;
      const detectedTx =
        bcRec?.tx_hash || bcRec?.metadate_hash || lot.tx_hash || txHash;
      if (detectedTx && detectedTx.startsWith("0x")) {
        setTxHash(detectedTx);
      }
      const hasChain = Boolean(
        bcRec?.status === "CONFIRMED" ||
          (detectedTx && detectedTx.startsWith("0x")) ||
          lot.status === "LISTED",
      );

      setStageStates([
        hasIpfs ? "done" : "processing",
        hasAi ? "done" : hasIpfs ? "processing" : "pending",
        hasChain ? "done" : hasAi ? "processing" : "pending",
      ]);

      setStageProgress([
        hasIpfs ? 100 : 50,
        hasAi ? 100 : hasIpfs ? 60 : 0,
        hasChain ? 100 : hasAi ? 50 : 0,
      ]);

      if (hasAi && lot.ai_analysis) {
        const ai = lot.ai_analysis;
        const aiRaw = ai.ai_result?.aggregated || ai.ai_result || {};
        const summary = `Phát hiện ${ai.shrimp_count ?? aiRaw.shrimpCount ?? 0} con • ${
          ai.quality_grade || aiRaw.grade || "Đã phân hạng"
        } • Độ tin cậy ${formatConfidencePct(
          ai.confidence ?? aiRaw.averageDetectionConfidence,
        )}`;
        setStageMessages((prev) => [prev[0], summary, prev[2]]);
      }
    },
    [txHash],
  );

  const pollLotStatus = useCallback(async () => {
    if (!id || id === "processing") return;
    try {
      const res = await getLotById(id);
      const payload =
        res.data?.data?.result ??
        res.data?.result ??
        res.data?.data ??
        res.data;
      const fetched = payload?.lot ?? payload;
      if (fetched) {
        syncStatesFromLot(fetched);
      }
    } catch {
      // Giữ nguyên trạng thái hiện tại nếu API đang bận
    }
  }, [id, syncStatesFromLot]);

  /* ===== WEBSOCKET CONNECTION (LOT_PROGRESS) ===== */
  useEffect(() => {
    if (!id || id === "processing") return undefined;

    let socket = null;
    let closedByCleanup = false;
    const candidateUrls = resolveWsUrls();
    let urlIdx = 0;

    const connectWs = () => {
      if (closedByCleanup || urlIdx >= candidateUrls.length) return;
      try {
        socket = new WebSocket(candidateUrls[urlIdx]);
      } catch {
        urlIdx += 1;
        connectWs();
        return;
      }

      socket.onopen = () => {
        if (closedByCleanup) return;
        setWsConnected(true);
        socket.send(
          JSON.stringify({
            type: "SUBSCRIBE_LOT",
            lotId: Number(id) || id,
          }),
        );
      };

      socket.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          const isLotEvent =
            msg?.type === "LOT_PROGRESS" || msg?.event === "LOT_PROCESSING";
          if (!isLotEvent) return;
          if (msg.lotId && String(msg.lotId) !== String(id)) return;

          const stageKey = String(msg.stage || "").toUpperCase();
          const pct = Number(msg.progress ?? 50);

          if (stageKey === "UPLOAD") {
            setStageStates((p) => [
              pct >= 100 ? "done" : "processing",
              pct >= 100 && p[1] === "pending" ? "processing" : p[1],
              p[2],
            ]);
            setStageProgress((p) => [pct, p[1], p[2]]);
            if (msg.message) setStageMessages((p) => [msg.message, p[1], p[2]]);
          } else if (stageKey === "AI") {
            setStageStates((p) => [
              "done",
              pct >= 100 ? "done" : "processing",
              pct >= 100 && p[2] === "pending" ? "processing" : p[2],
            ]);
            setStageProgress((p) => [100, pct, p[2]]);
            if (msg.message) setStageMessages((p) => [p[0], msg.message, p[2]]);
          } else if (stageKey === "BLOCKCHAIN") {
            setStageStates(["done", "done", pct >= 100 ? "done" : "processing"]);
            setStageProgress([100, 100, pct]);
            if (msg.message) setStageMessages((p) => [p[0], p[1], msg.message]);
            if (msg.data?.txHash) setTxHash(msg.data.txHash);
          } else if (stageKey === "DONE") {
            setStageStates(["done", "done", "done"]);
            setStageProgress([100, 100, 100]);
            if (msg.data?.txHash) setTxHash(msg.data.txHash);
            pollLotStatus();
          } else if (stageKey === "ERROR") {
            setErrorBanner(
              msg.message || "Có lỗi xảy ra trong quá trình xử lý lô hàng.",
            );
          }
        } catch {
          // Bỏ qua bản tin không phải JSON
        }
      };

      socket.onerror = () => {
        setWsConnected(false);
      };

      socket.onclose = () => {
        setWsConnected(false);
        if (!closedByCleanup && urlIdx + 1 < candidateUrls.length) {
          urlIdx += 1;
          connectWs();
        }
      };
    };

    connectWs();

    return () => {
      closedByCleanup = true;
      if (socket && socket.readyState <= 1) {
        socket.close();
      }
    };
  }, [id, pollLotStatus]);

  /* ===== AUTOMATIC POLLING FALLBACK ===== */
  const allDone = stageStates.every((s) => s === "done");

  useEffect(() => {
    let ignore = false;
    const init = async () => {
      await Promise.resolve();
      if (!ignore) {
        pollLotStatus();
      }
    };
    init();

    if (!allDone) {
      pollTimerRef.current = setInterval(() => {
        pollLotStatus();
      }, 3500);
    }

    return () => {
      ignore = true;
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, [pollLotStatus, allDone]);

  const handleManualSignChain = async () => {
    if (!id) return;
    setIsSigningChain(true);
    setErrorBanner("");
    try {
      const cid =
        lotData?.ipfs_metadata?.cid ||
        lotData?.certificate_cid ||
        `lot-${id}-origin`;
      const tx = await createLotListing(id, cid);
      await recordLotBlockchain(id, {
        txHash: tx.hash,
        blockNumber: tx.blockNumber || 0,
        network: tx.network || (isMockMode ? "mock" : "sepolia"),
        contractAddress,
        metadataCid: cid,
      });
      setTxHash(tx.hash);
      setStageStates(["done", "done", "done"]);
      setStageProgress([100, 100, 100]);
      await pollLotStatus();
    } catch (err) {
      setErrorBanner(
        err?.response?.data?.message ||
          err?.message ||
          "Ký xác thực trên MetaMask thất bại.",
      );
    } finally {
      setIsSigningChain(false);
    }
  };

  const etherscanUrl = getEtherscanTxUrl(txHash, chainId);
  const needsChainSignature =
    stageStates[0] === "done" &&
    stageStates[1] === "done" &&
    stageStates[2] !== "done";

  return (
    <main
      className="min-h-screen pb-16"
      style={{ background: "var(--surface-base)" }}
    >
      <div className="mx-auto max-w-2xl px-5 py-10 sm:px-6">
        {/* Header */}
        <div className="mb-8 text-center">
          {allDone ? (
            <>
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
                <CheckCircleIcon className="h-10 w-10" />
              </div>
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
                Lô hàng đã hoàn tất kiểm định &amp; xác thực!
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                Hồ sơ IPFS, kết quả phân tích kích cỡ AI và chứng thực Smart
                Contract đã sẵn sàng trên Marketplace.
              </p>
            </>
          ) : (
            <>
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-sky-50 text-sky-600">
                <CubeTransparentIcon className="h-9 w-9 animate-pulse" />
              </div>
              <h1 className="mt-4 text-2xl font-bold tracking-tight text-slate-900">
                Đang đồng bộ tiến trình lô hàng
              </h1>
              <p className="mt-2 text-sm text-slate-500">
                Theo dõi trực tiếp quá trình ghim IPFS, kiểm định kích cỡ AI và
                xác thực Blockchain.
              </p>
            </>
          )}

          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            {id && id !== "processing" && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-xs shadow-sm">
                <span className="text-slate-400">Mã lô:</span>
                <span className="font-mono font-bold text-slate-700">
                  {lotData?.lote_code || `#${id}`}
                </span>
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
                wsConnected
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                  : "border-slate-200 bg-white text-slate-600"
              }`}
            >
              <SignalIcon className="h-3.5 w-3.5" />
              {wsConnected ? "WebSocket Realtime" : "Đồng bộ tự động (Polling)"}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold ${
                isMockMode
                  ? "border-amber-200 bg-amber-50 text-amber-800"
                  : "border-sky-200 bg-sky-50 text-sky-800"
              }`}
            >
              {networkLabel}
            </span>
          </div>
        </div>

        {/* Lot info card */}
        <div className="mb-6 rounded-[var(--radius-lg)] border border-slate-200 bg-white px-5 py-4 shadow-[var(--shadow-card)]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                Lô thủy sản
              </p>
              <p className="mt-1 font-semibold text-slate-900">{lotTitle}</p>
            </div>
            {txHash && (
              <div className="text-right">
                <p className="text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  Transaction Hash
                </p>
                {etherscanUrl && !isMockMode ? (
                  <a
                    href={etherscanUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 font-mono text-xs font-semibold text-emerald-700 hover:underline"
                  >
                    {formatTxHash(txHash)}
                    <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5" />
                  </a>
                ) : (
                  <p className="mt-1 font-mono text-xs font-semibold text-emerald-700">
                    {formatTxHash(txHash)} {isMockMode ? "(Demo)" : ""}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>

        {errorBanner && (
          <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-800">
            {errorBanner}
          </div>
        )}

        {/* Stages */}
        <ul className="space-y-3">
          {PROGRESS_STAGES.map((stage, index) => (
            <StageRow
              key={stage.id}
              stage={stage}
              status={stageStates[index]}
              progress={stageProgress[index]}
              customMessage={stageMessages[index]}
            />
          ))}
        </ul>

        {/* Action button if Farmer rejected/skipped MetaMask during creation */}
        {needsChainSignature && (
          <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-5 text-center">
            <p className="text-xs font-medium text-emerald-900">
              Dữ liệu IPFS và kết quả phân tích AI đã hoàn tất. Hãy ký xác thực
              trên ví MetaMask để mở bán lô hàng công khai.
            </p>
            <button
              type="button"
              disabled={isSigningChain}
              onClick={handleManualSignChain}
              className="btn-primary mt-3"
            >
              <ShieldCheckIcon className="h-4 w-4" />
              {isSigningChain
                ? "Đang chờ xác nhận MetaMask..."
                : "Ký xác thực Blockchain (MetaMask)"}
            </button>
          </div>
        )}

        {/* Navigation CTAs */}
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {id && id !== "processing" && (
            <Link
              to={`/lots/${id}`}
              id="progress-view-lot-detail"
              className="btn-primary px-6 py-3"
            >
              Xem chi tiết lô hàng
              <ArrowRightIcon className="h-4 w-4" />
            </Link>
          )}
          <Link
            to="/sell/manage"
            id="progress-manage-lots"
            className="btn-ghost border border-slate-200 bg-white px-5 py-3 shadow-sm"
          >
            Quản lý lô hàng của tôi
          </Link>
          <Link
            to="/marketplace"
            id="progress-view-marketplace"
            className="btn-ghost border border-slate-200 bg-white px-5 py-3 shadow-sm"
          >
            Xem Marketplace
          </Link>
        </div>
      </div>
    </main>
  );
};

export default LotProgressPage;
