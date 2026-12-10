// src/components/admin/MarketEvidenceTab.jsx
// Kho Bằng Chứng AI Cào Giá Thị Trường 05:00 Sáng (Tamper-Evident SHA-256 Audit Vault)
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowPathIcon,
  ArrowTopRightOnSquareIcon,
  CheckCircleIcon,
  ClipboardDocumentCheckIcon,
  ClipboardDocumentIcon,
  ClockIcon,
  DocumentMagnifyingGlassIcon,
  ShieldCheckIcon,
} from "@heroicons/react/24/outline";
import {
  getAdminMarketEvidence,
  triggerAdminMarketScrape,
} from "../../api/admin.api";
import { VIETNAM_SHRIMP_LABELS } from "../../constants/vietnamShrimpSpecies";

const formatVnd = (val) => Number(val || 0).toLocaleString("vi-VN");

const formatDateTime = (iso) => {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleString("vi-VN", {
      hour12: false,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
  } catch {
    return String(iso);
  }
};

const TRIGGER_LABELS = {
  CRON_5AM: "Tự động 05:00 sáng",
  INITIAL_5AM_SYNC: "Khởi tạo đồng bộ đầu ngày",
  ADMIN_MANUAL: "Admin kích hoạt trực tiếp",
};

const MarketEvidenceTab = () => {
  const [runs, setRuns] = useState([]);
  const [currentPrices, setCurrentPrices] = useState([]);
  const [selectedRunId, setSelectedRunId] = useState(null);
  const [speciesFilter, setSpeciesFilter] = useState("All");
  const [isLoading, setIsLoading] = useState(true);
  const [isScraping, setIsScraping] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [copiedHash, setCopiedHash] = useState(false);

  const fetchArchive = useCallback(async () => {
    await Promise.resolve();
    setIsLoading(true);
    setErrorMsg("");
    try {
      const res = await getAdminMarketEvidence(20);
      const payload = res.data?.data ?? res.data ?? {};
      const runList = Array.isArray(payload.runs) ? payload.runs : [];
      const priceList = Array.isArray(payload.currentPrices)
        ? payload.currentPrices
        : [];
      setRuns(runList);
      setCurrentPrices(priceList);
      if (runList.length > 0) {
        setSelectedRunId((prev) =>
          prev && runList.some((r) => r.id === prev) ? prev : runList[0].id,
        );
      }
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message ||
          "Không thể tải Kho bằng chứng giá thị trường từ máy chủ.",
      );
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    (async () => {
      if (!ignore) {
        await fetchArchive();
      }
    })();
    return () => {
      ignore = true;
    };
  }, [fetchArchive]);

  const handleManualScrape = async () => {
    setIsScraping(true);
    setErrorMsg("");
    try {
      const res = await triggerAdminMarketScrape();
      const createdRun = res.data?.data?.run ?? res.data?.run ?? null;
      await fetchArchive();
      if (createdRun?.id) {
        setSelectedRunId(createdRun.id);
      }
    } catch (err) {
      setErrorMsg(
        err.response?.data?.message ||
          "Lỗi khi chạy phiên cào giá thị trường & tạo bằng chứng SHA-256.",
      );
    } finally {
      setIsScraping(false);
    }
  };

  const selectedRun = useMemo(
    () => runs.find((r) => r.id === selectedRunId) || runs[0] || null,
    [runs, selectedRunId],
  );

  const speciesTabs = useMemo(() => {
    const keys = Array.from(
      new Set(currentPrices.map((item) => item.shrimp_type).filter(Boolean)),
    );
    return ["All", ...keys];
  }, [currentPrices]);

  const filteredPrices = useMemo(() => {
    if (speciesFilter === "All") return currentPrices;
    return currentPrices.filter((p) => p.shrimp_type === speciesFilter);
  }, [currentPrices, speciesFilter]);

  const handleCopyHash = (hash) => {
    if (!hash) return;
    navigator.clipboard?.writeText(hash);
    setCopiedHash(true);
    setTimeout(() => setCopiedHash(false), 2000);
  };

  return (
    <div className="space-y-8">
      {/* Thanh điều hành Cron 05:00 sáng & Kích hoạt tạo bằng chứng */}
      <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                Cron 05:00 Sáng (GMT+7) Đang Hoạt Động
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-3 py-1 text-xs font-medium text-sky-800">
                <ShieldCheckIcon className="h-3.5 w-3.5" />
                Niêm phong bằng chứng SHA-256
              </span>
            </div>
            <h2 className="mt-2.5 text-xl font-bold text-slate-950">
              Kho Bằng Chứng AI Cào Giá Tôm Thị Trường Việt Nam
            </h2>
            <p className="mt-1 max-w-3xl text-xs leading-relaxed text-slate-500">
              Đúng 05:00 sáng mỗi ngày, hệ thống tự động thu thập tin giá tôm
              nguyên liệu toàn quốc (Tạp chí Thủy sản Việt Nam, VASEP, Google
              News Thủy sản), chuẩn hóa 8 loài tôm thương mại, khóa mã băm
              SHA-256 kèm trích đoạn báo gốc và tự động đồng bộ các lô mở bán
              theo thị trường (không thay đổi đơn hàng đã khóa giá).
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={fetchArchive}
              disabled={isLoading || isScraping}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
            >
              <ArrowPathIcon
                className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`}
              />
              Làm mới
            </button>
            <button
              type="button"
              onClick={handleManualScrape}
              disabled={isScraping}
              className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white shadow-xs transition hover:bg-sky-800 disabled:opacity-60"
            >
              <DocumentMagnifyingGlassIcon
                className={`h-4 w-4 ${isScraping ? "animate-pulse" : ""}`}
              />
              {isScraping
                ? "Đang cào báo & tạo bằng chứng..."
                : "Cập nhật giá & Tạo bằng chứng ngay"}
            </button>
          </div>
        </div>

        {errorMsg && (
          <p className="mt-4 border-l-2 border-red-500 pl-3 text-xs font-medium text-red-600">
            {errorMsg}
          </p>
        )}
      </section>

      {/* Bảng Giá Tôm 8 Loài Việt Nam Hiện Hành */}
      <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs">
        <div className="flex flex-col gap-4 border-b border-slate-100 pb-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
              Bảng giá tham chiếu trực tiếp hôm nay
            </p>
            <h3 className="mt-1 text-lg font-bold text-slate-950">
              Mặt Bằng Giá 8 Loài Tôm Việt Nam ({currentPrices.length} phân
              hạng)
            </h3>
          </div>
          {runs[0]?.scraped_at && (
            <p className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <ClockIcon className="h-4 w-4 text-slate-400" />
              Cập nhật gần nhất: {formatDateTime(runs[0].scraped_at)}
            </p>
          )}
        </div>

        {/* Bộ lọc nhanh 8 loài tôm */}
        <div className="mt-4 flex flex-wrap gap-1.5">
          {speciesTabs.map((sp) => {
            const active = speciesFilter === sp;
            return (
              <button
                key={sp}
                type="button"
                onClick={() => setSpeciesFilter(sp)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                  active
                    ? "bg-sky-700 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200/70"
                }`}
              >
                {sp === "All"
                  ? "Tất cả 8 loài"
                  : VIETNAM_SHRIMP_LABELS[sp] || sp}
              </button>
            );
          })}
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                <th className="py-3 pr-4">Loài tôm Việt Nam</th>
                <th className="py-3 pr-4">Phân hạng / Kích cỡ</th>
                <th className="py-3 pr-4">Vùng thu mua</th>
                <th className="py-3 pr-4 text-right">Giá hôm nay</th>
                <th className="py-3 pr-4 text-right">Biến động</th>
                <th className="py-3">Nguồn đối chiếu</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredPrices.map((row) => {
                const change = Number(row.change_pct || 0);
                return (
                  <tr key={`${row.shrimp_type}-${row.size_tier}`}>
                    <td className="py-3 pr-4 font-semibold text-slate-900">
                      {VIETNAM_SHRIMP_LABELS[row.shrimp_type] ||
                        row.shrimp_type}
                    </td>
                    <td className="py-3 pr-4 text-slate-700">
                      {row.size_tier}
                    </td>
                    <td className="py-3 pr-4 text-slate-500">
                      {row.province || "ĐBSCL"}
                    </td>
                    <td className="py-3 pr-4 text-right font-mono font-bold text-sky-800">
                      {formatVnd(row.price_vnd)}{" "}
                      <span className="font-sans font-normal text-slate-400">
                        đ/{row.unit || "kg"}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-right font-mono font-semibold">
                      <span
                        className={
                          change > 0
                            ? "text-emerald-600"
                            : change < 0
                              ? "text-rose-600"
                              : "text-slate-400"
                        }
                      >
                        {change > 0 ? `+${change}%` : `${change}%`}
                      </span>
                    </td>
                    <td className="py-3">
                      {row.source_url ? (
                        <a
                          href={row.source_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-sky-700 hover:underline"
                        >
                          <span className="max-w-[190px] truncate">
                            {row.source_name || "Nguồn báo thủy sản"}
                          </span>
                          <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5 shrink-0" />
                        </a>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {!isLoading && filteredPrices.length === 0 && (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-xs text-slate-400"
                  >
                    Chưa có dữ liệu giá thị trường. Hãy bấm &ldquo;Cập nhật giá
                    &amp; Tạo bằng chứng ngay&rdquo;.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Nhật ký Phiên Cào & Bằng Chứng Kiểm Toán Bất Biến */}
      <section className="rounded-3xl border border-slate-200/90 bg-white p-6 shadow-2xs">
        <div className="border-b border-slate-100 pb-4">
          <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700">
            Hồ sơ kiểm toán nguồn dữ liệu (Audit Trail)
          </p>
          <h3 className="mt-1 text-lg font-bold text-slate-950">
            Lịch Sử Phiên Cào Giá &amp; Bằng Chứng Gốc Đã Lưu Trữ ({runs.length}{" "}
            phiên)
          </h3>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-12">
          {/* Cột trái: Danh sách các phiên cào 5h sáng / thủ công */}
          <div className="space-y-2 border-b border-slate-100 pb-6 lg:col-span-4 lg:border-b-0 lg:border-r lg:pb-0 lg:pr-6">
            {runs.map((run) => {
              const active = selectedRun?.id === run.id;
              return (
                <button
                  key={run.id}
                  type="button"
                  onClick={() => setSelectedRunId(run.id)}
                  className={`w-full rounded-2xl px-4 py-3 text-left transition ${
                    active
                      ? "bg-slate-900 text-white"
                      : "hover:bg-slate-50 text-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className={`font-semibold ${
                        active ? "text-cyan-300" : "text-sky-700"
                      }`}
                    >
                      {TRIGGER_LABELS[run.trigger_type] || run.trigger_type}
                    </span>
                    <span
                      className={`font-mono ${
                        active ? "text-slate-300" : "text-slate-400"
                      }`}
                    >
                      #{run.id}
                    </span>
                  </div>
                  <p className="mt-1 text-xs font-bold">
                    {formatDateTime(run.scraped_at)}
                  </p>
                  <p
                    className={`mt-1 truncate font-mono text-[10px] ${
                      active ? "text-slate-300" : "text-slate-400"
                    }`}
                  >
                    SHA-256: {String(run.evidence_hash || "").slice(0, 22)}...
                  </p>
                  <p
                    className={`mt-1 text-[11px] ${
                      active ? "text-emerald-300" : "text-slate-500"
                    }`}
                  >
                    Đã đồng bộ {run.lots_updated_count || 0} lô mở bán ·{" "}
                    {run.duration_ms || 0} ms
                  </p>
                </button>
              );
            })}

            {!isLoading && runs.length === 0 && (
              <p className="py-6 text-xs text-slate-400">
                Chưa có phiên lưu bằng chứng nào.
              </p>
            )}
          </div>

          {/* Cột phải: Chi tiết Bằng chứng của phiên đang chọn */}
          <div className="space-y-6 lg:col-span-8">
            {selectedRun ? (
              <>
                {/* 1. Mã băm SHA-256 & Engine AI */}
                <div className="space-y-3 border-b border-slate-100 pb-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-900">
                      <CheckCircleIcon className="h-4 w-4 text-emerald-600" />
                      Phiên #{selectedRun.id} ·{" "}
                      {TRIGGER_LABELS[selectedRun.trigger_type] ||
                        selectedRun.trigger_type}
                    </span>
                    <span className="text-xs text-slate-500">
                      Bộ xử lý:{" "}
                      <strong className="text-slate-800">
                        {selectedRun.provider}
                      </strong>
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-slate-50 px-4 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Chữ ký Băm Bằng Chứng Bất Biến (SHA-256 Evidence Hash)
                      </p>
                      <p className="mt-0.5 break-all font-mono text-xs font-semibold text-slate-900">
                        {selectedRun.evidence_hash}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopyHash(selectedRun.evidence_hash)}
                      className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      {copiedHash ? (
                        <>
                          <ClipboardDocumentCheckIcon className="h-4 w-4 text-emerald-600" />
                          Đã chép
                        </>
                      ) : (
                        <>
                          <ClipboardDocumentIcon className="h-4 w-4" />
                          Chép Hash
                        </>
                      )}
                    </button>
                  </div>

                  {selectedRun.ai_metadata && (
                    <p className="text-[11px] leading-relaxed text-slate-500">
                      Khóa Gemini:{" "}
                      <span className="font-mono text-slate-700">
                        {selectedRun.ai_metadata.geminiKeyPrefix || "Chưa gắn"}
                      </span>{" "}
                      · Chế độ:{" "}
                      <span className="font-medium text-slate-700">
                        {selectedRun.ai_metadata.geminiLiveUsed
                          ? "Gemini API Trực tiếp"
                          : selectedRun.ai_metadata.geminiNote ||
                            "Bộ phân tích NLP Thủy Sản trực tiếp"}
                      </span>
                    </p>
                  )}
                </div>

                {/* 2. Nguồn báo Thủy sản đã truy xuất trực tiếp */}
                <div className="space-y-2.5 border-b border-slate-100 pb-5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Nguồn Báo Thủy Sản Đã Thu Thập Trực Tiếp
                  </h4>
                  <div className="divide-y divide-slate-100">
                    {(Array.isArray(selectedRun.sources)
                      ? selectedRun.sources
                      : []
                    ).map((src, idx) => (
                      <div
                        key={`${src.url}-${idx}`}
                        className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <a
                            href={src.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 font-semibold text-sky-800 hover:underline"
                          >
                            <span>{src.name}</span>
                            <ArrowTopRightOnSquareIcon className="h-3.5 w-3.5 shrink-0" />
                          </a>
                          <p className="truncate font-mono text-[11px] text-slate-400">
                            {src.url}
                          </p>
                        </div>
                        <span
                          className={`rounded-full px-2.5 py-0.5 font-mono text-[11px] font-semibold ${
                            src.httpStatus === 200
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-amber-50 text-amber-700"
                          }`}
                        >
                          HTTP {src.httpStatus || "—"} · {src.latencyMs || 0}ms
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 3. Văn bản trích xuất nguyên văn tại thời điểm cào (Verbatim Raw Excerpt) */}
                <div className="space-y-2 border-b border-slate-100 pb-5">
                  <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Bản Ghi Văn Bản Thô Chụp Tại Thời Điểm Cào (Raw Evidence
                    Snapshot)
                  </h4>
                  <pre className="max-h-52 overflow-y-auto whitespace-pre-wrap rounded-2xl bg-slate-950 p-4 font-mono text-[11px] leading-relaxed text-slate-200">
                    {selectedRun.raw_excerpt ||
                      "Không có bản ghi văn bản thô trong phiên này."}
                  </pre>
                </div>

                {/* 4. Nhật ký điều chỉnh giá các lô mở bán */}
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Nhật Ký Đồng Bộ Giá Các Lô Mở Bán (
                      {Array.isArray(selectedRun.lot_adjustments)
                        ? selectedRun.lot_adjustments.length
                        : 0}{" "}
                      lô)
                    </h4>
                    <span className="text-[11px] text-slate-400">
                      Các đơn hàng đã chốt được khóa cứng unit_price
                    </span>
                  </div>

                  {Array.isArray(selectedRun.lot_adjustments) &&
                  selectedRun.lot_adjustments.length > 0 ? (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[560px] text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-400">
                            <th className="py-2 pr-3">Mã lô</th>
                            <th className="py-2 pr-3">Loài &amp; Cỡ</th>
                            <th className="py-2 pr-3 text-right">Giá cũ</th>
                            <th className="py-2 pr-3 text-right">
                              Giá mới (+Hệ số)
                            </th>
                            <th className="py-2 text-right">Thay đổi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {selectedRun.lot_adjustments.map((adj) => (
                            <tr key={adj.lotId}>
                              <td className="py-2.5 pr-3 font-mono font-semibold text-slate-900">
                                {adj.loteCode}
                              </td>
                              <td className="py-2.5 pr-3 text-slate-600">
                                {VIETNAM_SHRIMP_LABELS[adj.species] ||
                                  adj.species}{" "}
                                · {adj.sizeTier}
                              </td>
                              <td className="py-2.5 pr-3 text-right font-mono text-slate-500">
                                {formatVnd(adj.oldPrice)} đ/{adj.unit}
                              </td>
                              <td className="py-2.5 pr-3 text-right font-mono font-bold text-sky-800">
                                {formatVnd(adj.newPrice)} đ/{adj.unit}{" "}
                                <span className="text-[10px] font-normal text-teal-700">
                                  (+{adj.totalMultiplierPct}%)
                                </span>
                              </td>
                              <td className="py-2.5 text-right font-mono font-semibold text-emerald-700">
                                {adj.changePct > 0
                                  ? `+${adj.changePct}%`
                                  : `${adj.changePct}%`}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-400">
                      Không có lô mở bán VND nào cần điều chỉnh trong phiên này.
                    </p>
                  )}
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-400">
                Chọn một phiên cào bên trái để kiểm tra bằng chứng SHA-256.
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
};

export default MarketEvidenceTab;
