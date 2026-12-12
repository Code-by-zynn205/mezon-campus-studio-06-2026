// ShrimpCounter Farmer Companion App — Standalone Mobile-first PWA
// Tách biệt hoàn toàn khỏi Sàn B2B (:5173), kết nối trực tiếp AI Service (:8000) & Market API (:5000).

const AI_API = "http://localhost:8000";
const BACKEND_API = "http://localhost:5000";
const STORAGE_KEY = "shrimp_farmer_app_logs_v1";

let currentStage = "commercial"; // 'commercial' | 'seed'
let capturedFile = null;
let captureMode = "DEMO_FILE"; // 'LIVE_CAMERA' | 'DEMO_FILE'
let mediaStream = null;
let mediaRecorder = null;
let recordedChunks = [];
let recordRafId = null;
let lastResult = null;
let gpsCoords = "9.2940°N, 105.7216°E (Bạc Liêu)";
let sessionCode = "SC-LIVE-" + Math.random().toString(36).substring(2, 8).toUpperCase();

const $ = (id) => document.getElementById(id);

$("session-code").textContent = sessionCode;
$("wm-left").textContent = sessionCode;

// Update live clock in watermark & mobile status bar
function updateClock() {
  const now = new Date();
  $("wm-right").textContent = now.toLocaleString("vi-VN");
  if ($("phone-clock")) {
    $("phone-clock").textContent = now.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  }
}
updateClock();
setInterval(updateClock, 1000);

// Try device GPS (fallback cleanly if blocked/desktop)
if (navigator.geolocation) {
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      gpsCoords = `${pos.coords.latitude.toFixed(4)}°N, ${pos.coords.longitude.toFixed(4)}°E`;
      $("gps-text").textContent = gpsCoords;
    },
    () => {
      $("gps-text").textContent = gpsCoords;
    },
    { timeout: 4000 },
  );
} else {
  $("gps-text").textContent = gpsCoords;
}

// Check AI Service health
async function checkAiHealth() {
  try {
    const r = await fetch(`${AI_API}/health`);
    if (r.ok) {
      $("ai-health-pill").textContent = "AI Online";
      $("ai-dot").classList.remove("offline");
      return;
    }
  } catch {}
  $("ai-health-pill").textContent = "AI Offline";
  $("ai-dot").classList.add("offline");
}
checkAiHealth();

// Tab switching (syncs both desktop sidebar & mobile bottom nav + topbar title)
const TAB_TITLES = {
  counter: "App Hộ Nuôi & Trại Giống",
  history: "Lô Đã Kiểm Định",
  prices: "Bảng Giá Tôm 05:00 Sáng",
};

document.querySelectorAll(".nav-item[data-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll(".nav-item[data-tab]").forEach((b) => {
      b.classList.toggle("active", b.dataset.tab === tab);
    });
    if ($("topbar-title") && TAB_TITLES[tab]) {
      $("topbar-title").textContent = TAB_TITLES[tab];
    }
    ["counter", "history", "prices"].forEach((t) => {
      $(`tab-${t}`).classList.toggle("hidden", t !== tab);
    });
    if (tab === "history") renderHistory();
    if (tab === "prices") loadMarketPrices();
  });
});

// Stage toggle
function syncCameraActionButtons() {
  if (!mediaStream) return;
  const isRecording = mediaRecorder && mediaRecorder.state === "recording";
  $("btn-record-cam").classList.toggle("hidden", currentStage !== "commercial" || isRecording);
  $("btn-stop-record").classList.toggle("hidden", !isRecording);
  $("btn-snap-cam").classList.toggle("hidden", currentStage !== "seed" || isRecording);
}

$("stage-commercial").onclick = () => {
  currentStage = "commercial";
  $("stage-commercial").classList.add("active");
  $("stage-seed").classList.remove("active");
  syncCameraActionButtons();
};
$("stage-seed").onclick = () => {
  currentStage = "seed";
  $("stage-seed").classList.add("active");
  $("stage-commercial").classList.remove("active");
  syncCameraActionButtons();
};

function stopCamera() {
  if (recordRafId) {
    cancelAnimationFrame(recordRafId);
    recordRafId = null;
  }
  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
  }
  if (mediaStream) {
    mediaStream.getTracks().forEach((t) => t.stop());
    mediaStream = null;
  }
  $("live-video").classList.add("hidden");
  $("live-watermark").classList.add("hidden");
  $("btn-record-cam").classList.add("hidden");
  $("btn-stop-record").classList.add("hidden");
  $("btn-snap-cam").classList.add("hidden");
  $("btn-open-cam").classList.remove("hidden");
  const hasImg = !$("preview-img").classList.contains("hidden");
  const hasVid = $("preview-video") && !$("preview-video").classList.contains("hidden");
  if (!hasImg && !hasVid) {
    $("camera-box")?.classList.remove("has-media");
  }
}

function showStatus(msg, isErr = false) {
  const box = $("status-box");
  box.textContent = msg;
  box.className = `notice ${isErr ? "notice-err" : "notice-info"}`;
  box.classList.remove("hidden");
}

// Open Live Camera
$("btn-open-cam").onclick = async () => {
  try {
    mediaStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: "environment", width: { ideal: 1280 }, height: { ideal: 960 } },
      audio: false,
    });
    $("live-video").srcObject = mediaStream;
    $("live-video").classList.remove("hidden");
    $("live-watermark").classList.remove("hidden");
    $("preview-img").classList.add("hidden");
    $("preview-video")?.classList.add("hidden");
    $("camera-placeholder").classList.add("hidden");
    $("camera-box")?.classList.add("has-media");
    $("btn-open-cam").classList.add("hidden");
    syncCameraActionButtons();
    $("status-box").classList.add("hidden");
  } catch (err) {
    showStatus("Không tìm thấy Camera trên thiết bị này. Bạn có thể bấm 'Chọn Video / Ảnh từ máy' để kiểm định.", true);
  }
};

// Record Live Conveyor Video with real-time GPS + Timestamp Watermark baked into every frame
$("btn-record-cam").onclick = () => {
  const video = $("live-video");
  const canvas = $("capture-canvas");
  canvas.width = video.videoWidth || 960;
  canvas.height = video.videoHeight || 720;
  const ctx = canvas.getContext("2d");

  const drawFrame = () => {
    if (!mediaStream) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const barH = Math.max(38, Math.floor(canvas.height * 0.06));
    ctx.fillStyle = "rgba(2, 6, 23, 0.78)";
    ctx.fillRect(0, canvas.height - barH, canvas.width, barH);
    ctx.fillStyle = "#38bdf8";
    ctx.font = `bold ${Math.max(13, Math.floor(barH * 0.36))}px monospace`;
    ctx.fillText(
      `CONVEYOR LIVE | ${sessionCode} | ${new Date().toLocaleString("vi-VN")} | GPS: ${gpsCoords}`,
      12,
      canvas.height - Math.floor(barH * 0.32),
    );
    recordRafId = requestAnimationFrame(drawFrame);
  };
  drawFrame();

  const canvasStream = canvas.captureStream(20);
  recordedChunks = [];
  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
    ? "video/webm;codecs=vp8"
    : "video/webm";
  mediaRecorder = new MediaRecorder(canvasStream, { mimeType: mime });
  mediaRecorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) recordedChunks.push(e.data);
  };
  mediaRecorder.onstop = () => {
    if (recordRafId) {
      cancelAnimationFrame(recordRafId);
      recordRafId = null;
    }
    const blob = new Blob(recordedChunks, { type: "video/webm" });
    capturedFile = new File([blob], `${sessionCode}_conveyor.webm`, { type: "video/webm" });
    captureMode = "LIVE_CAMERA";
    $("preview-img").classList.add("hidden");
    $("camera-placeholder").innerHTML = `<div class="viewport-empty">Đã chốt video băng chuyền: <strong>${capturedFile.name}</strong><br/>(${(blob.size / 1024).toFixed(0)} KB · Đã đóng dấu GPS &amp; Thời gian thực)</div>`;
    $("camera-placeholder").classList.remove("hidden");
    $("capture-source-badge").textContent = "LIVE VIDEO GPS";
    $("capture-source-badge").className = "tag tag-live";
    $("capture-source-badge").classList.remove("hidden");
    $("btn-analyze").disabled = false;
    stopCamera();
    showStatus(`Đã ghi hình video băng chuyền (${sessionCode}). Bấm Phân tích Chuỗi 3 AI để đếm tôm qua vạch ByteTrack.`);
  };

  mediaRecorder.start(250);
  syncCameraActionButtons();
  showStatus("Đang ghi hình video băng chuyền kèm dấu GPS và thời gian thực. Bấm Dừng & Chốt Video khi hoàn tất.");
};

$("btn-stop-record").onclick = () => {
  if (mediaRecorder && mediaRecorder.state === "recording") {
    mediaRecorder.stop();
  }
};

// Capture Live Photo with baked-in GPS + Timestamp + Session Watermark
$("btn-snap-cam").onclick = () => {
  const video = $("live-video");
  const canvas = $("capture-canvas");
  canvas.width = video.videoWidth || 1280;
  canvas.height = video.videoHeight || 960;
  const ctx = canvas.getContext("2d");
  ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

  // Bake anti-fraud watermark directly onto pixels
  const barH = Math.max(42, Math.floor(canvas.height * 0.065));
  ctx.fillStyle = "rgba(2, 6, 23, 0.78)";
  ctx.fillRect(0, canvas.height - barH, canvas.width, barH);
  ctx.fillStyle = "#38bdf8";
  ctx.font = `bold ${Math.max(15, Math.floor(barH * 0.38))}px monospace`;
  const ts = new Date().toLocaleString("vi-VN");
  ctx.fillText(`SHRIMPCOUNTER LIVE | ${sessionCode} | ${ts} | GPS: ${gpsCoords}`, 14, canvas.height - Math.floor(barH * 0.34));

  canvas.toBlob((blob) => {
    capturedFile = new File([blob], `${sessionCode}.jpg`, { type: "image/jpeg" });
    captureMode = "LIVE_CAMERA";
    $("preview-img").src = URL.createObjectURL(blob);
    $("preview-img").classList.remove("hidden");
    $("camera-placeholder").classList.add("hidden");
    $("camera-box")?.classList.add("has-media");
    $("capture-source-badge").textContent = "LIVE CAMERA GPS";
    $("capture-source-badge").className = "tag tag-live";
    $("capture-source-badge").classList.remove("hidden");
    $("btn-analyze").disabled = false;
    stopCamera();
    showStatus(`Đã chụp ảnh trực tiếp kèm dấu xác thực ${sessionCode} (${gpsCoords}).`);
  }, "image/jpeg", 0.92);
};

// Demo file fallback
$("file-input").onchange = (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  stopCamera();
  capturedFile = file;
  captureMode = "DEMO_FILE";
  $("camera-placeholder").classList.add("hidden");
  if (file.type.startsWith("image/")) {
    $("preview-video")?.classList.add("hidden");
    $("preview-img").src = URL.createObjectURL(file);
    $("preview-img").classList.remove("hidden");
    $("camera-box")?.classList.add("has-media");
  } else {
    $("preview-img").classList.add("hidden");
    if ($("preview-video")) {
      $("preview-video").src = URL.createObjectURL(file);
      $("preview-video").classList.remove("hidden");
      $("camera-box")?.classList.add("has-media");
    } else {
      $("camera-box")?.classList.remove("has-media");
      $("camera-placeholder").innerHTML = `<div class="viewport-empty">Video đã nạp: <strong>${file.name}</strong></div>`;
      $("camera-placeholder").classList.remove("hidden");
    }
  }
  $("capture-source-badge").textContent = "FILE TẢI LÊN";
  $("capture-source-badge").className = "tag tag-demo";
  $("capture-source-badge").classList.remove("hidden");
  $("btn-analyze").disabled = false;
  showStatus(`Đã nạp tệp ${file.name}. Bấm Phân tích Chuỗi 3 AI để bắt đầu kiểm định.`);
};

// Run 3-Stage AI directly on FastAPI :8000
$("btn-analyze").onclick = async () => {
  if (!capturedFile) return;
  $("btn-analyze").disabled = true;
  showStatus("Đang chạy Chuỗi 3 AI (Phân loại 8 loài → Đếm & Đo cỡ → Ước tính giá 05:00 sáng)...");

  try {
    const fd = new FormData();
    fd.append("file", capturedFile);
    fd.append("shrimp_stage", currentStage);
    fd.append("weight_kg", $("sample-weight").value || "1.0");

    const resp = await fetch(`${AI_API}/api/analyze`, { method: "POST", body: fd });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data?.detail || "AI Service trả về lỗi.");
    }

    lastResult = {
      ...data,
      batchCode: $("batch-code")?.value?.trim() || "LOT-THUHOACH-01",
      sessionCode,
      captureMode,
      gpsCoords,
      capturedAt: new Date().toISOString(),
    };

    $("res-species").textContent =
      data.predictedSpeciesLabel || data.predictedSpecies || (currentStage === "seed" ? "Tôm Giống (Post-Larvae)" : "Tôm Thẻ Chân Trắng");
    $("res-count").textContent = `${Number(data.shrimpCount || 0).toLocaleString("vi-VN")} con`;
    $("res-size").textContent =
      currentStage === "seed"
        ? `${Number(data.averageSizeMm || data.averageSize || 0).toFixed(1)} mm (PL)`
        : `${Number(data.sizePerKg || 0).toFixed(1)} con/kg`;
    $("res-price").textContent = data.suggestedUnitPrice
      ? `${Number(data.suggestedUnitPrice).toLocaleString("vi-VN")} ${data.pricingUnit || "VND/kg"}`
      : "Theo bảng giá 05:00";

    const isMixed = String(data.grade || "").toLowerCase().includes("xô") || Number(data.uniformityPercent || 100) < 80;
    const banner = $("res-grade-banner");
    banner.textContent = `Phân hạng: ${data.grade || "Đạt chuẩn"} · Độ đồng đều: ${Number(data.uniformityPercent || 0).toFixed(1)}%`;
    banner.className = `notice ${isMixed ? "notice-err" : "notice-info"}`;

    const calibBox = $("res-calib-banner");
    if (data.calibration) {
      calibBox.textContent = data.calibration.message || (data.calibration.calibrated ? "Đã hiệu chỉnh tự động bằng thẻ ArUco 5x5cm" : "Đang dùng hệ số hiệu chỉnh chuẩn cố định");
      calibBox.className = `notice ${data.calibration.tiltWarning ? "notice-err" : ""}`;
      calibBox.classList.remove("hidden");
    } else {
      calibBox.classList.add("hidden");
    }

    $("result-auth-badge").textContent =
      captureMode === "LIVE_CAMERA" ? "LIVE CAMERA GPS" : "FILE TẢI LÊN";
    $("result-auth-badge").className = `tag ${captureMode === "LIVE_CAMERA" ? "tag-live" : "tag-demo"}`;

    const imgData = data.annotatedImageBase64 || data.heatmapBase64 || data.auditImageBase64;
    if (imgData) {
      $("res-annotated-img").src = imgData.startsWith("data:") ? imgData : `data:image/jpeg;base64,${imgData}`;
      $("res-img-wrap").classList.remove("hidden");
    } else {
      $("res-img-wrap").classList.add("hidden");
    }

    $("result-placeholder")?.classList.add("hidden");
    $("result-card").classList.remove("hidden");
    showStatus("Hoàn tất nhận diện & đếm tôm! Đang kích hoạt AI cào giá trực tiếp theo đúng loài vừa phát hiện...");
    setTimeout(() => {
      $("result-card").scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
    // Kích hoạt AI cào giá trực tiếp ngay lập tức theo đúng loài AI #1 vừa nhận diện
    await runLivePriceLookupForSpecies({
      species: data.predictedSpecies || "",
      speciesLabel: $("res-species").textContent || "",
      sizePerKg: data.sizePerKg ?? null,
      averageSizeMm: data.averageSizeMm ?? null,
    });
    showStatus("Hoàn tất Chuỗi 3 AI (Phân loại → Đếm → Cào giá trực tiếp theo loài). Bạn có thể đăng bán ngay lên Sàn B2B!");
  } catch (err) {
    showStatus(`Lỗi gọi AI Service (:8000): ${err.message}. Hãy đảm bảo uvicorn main:app đang chạy ở cổng 8000.`, true);
  } finally {
    $("btn-analyze").disabled = false;
  }
};

// Save log to localStorage
$("btn-save-log").onclick = () => {
  if (!lastResult) return;
  const logs = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  logs.unshift({
    id: Date.now(),
    batchCode: lastResult.batchCode || "LOT-THUHOACH-01",
    sessionCode: lastResult.sessionCode,
    captureMode: lastResult.captureMode,
    gpsCoords: lastResult.gpsCoords,
    capturedAt: lastResult.capturedAt,
    species: $("res-species").textContent,
    count: lastResult.shrimpCount || 0,
    grade: lastResult.grade || "Đạt chuẩn",
    price: $("res-price").textContent,
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(logs.slice(0, 30)));
  showStatus("Đã lưu bản ghi vào Lịch sử lô kiểm định.");
};

// Export JSON Proof
$("btn-export-json").onclick = () => {
  if (!lastResult) return;
  const blob = new Blob([JSON.stringify(lastResult, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${lastResult.sessionCode}_proof.json`;
  a.click();
};

function renderHistory() {
  const logs = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
  const el = $("history-list");
  if (!logs.length) {
    el.innerHTML = `<p style="font-size:12px;color:#64748b;text-align:center;padding:18px 0;">Chưa có phiên kiểm đếm nào được lưu.</p>`;
    return;
  }
  el.innerHTML = logs
    .map(
      (item) => `
      <div class="list-row" style="flex-direction:column; align-items:flex-start; gap:4px;">
        <div style="width:100%; display:flex; justify-content:space-between; align-items:center;">
          <strong>[${item.batchCode || "LOT-01"}] ${item.species} · ${item.count} con</strong>
          <span class="tag ${item.captureMode === "LIVE_CAMERA" ? "tag-live" : "tag-demo"}">${item.captureMode === "LIVE_CAMERA" ? "LIVE GPS" : "FILE"}</span>
        </div>
        <div style="font-size:11.5px; color:#475569;">${item.grade} · Giá tham chiếu: <strong class="num">${item.price}</strong></div>
        <div class="meta-mono">${item.sessionCode} · ${new Date(item.capturedAt).toLocaleString("vi-VN")} · ${item.gpsCoords}</div>
      </div>
    `,
    )
    .join("");
}

$("btn-clear-history").onclick = () => {
  localStorage.removeItem(STORAGE_KEY);
  renderHistory();
};

// Format date helper for scraped news articles
function fmtVnDate(dateStr) {
  if (!dateStr) return "";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function renderScrapedSourcesInto(containerEl, dateEl, latestRun, maxItems = 2) {
  if (!containerEl) return;
  const scrapedAt = latestRun?.scraped_at ? fmtVnDate(latestRun.scraped_at) : "";
  if (dateEl) dateEl.textContent = scrapedAt ? `Cào: ${scrapedAt}` : "";

  const rawSources = Array.isArray(latestRun?.sources) ? latestRun.sources : [];
  const validArticles = rawSources
    .filter((s) => s && s.url && s.name && Number(s.httpStatus || 200) === 200)
    .sort((a, b) => new Date(b.publishedAt || 0).getTime() - new Date(a.publishedAt || 0).getTime())
    .slice(0, maxItems);

  if (!validArticles.length) {
    containerEl.innerHTML = `<span style="color:var(--text-muted);">Chưa có bài báo nguồn trong phiên cào gần nhất.</span>`;
    return;
  }

  containerEl.innerHTML = validArticles
    .map((s) => {
      const pub = s.publishedAt ? fmtVnDate(s.publishedAt) : scrapedAt;
      return `
        <a href="${s.url}" target="_blank" rel="noopener noreferrer"
           style="display:block; padding:6px 8px; border-radius:10px; background:rgba(238,250,255,0.85); border:1px solid var(--border-subtle); text-decoration:none; color:var(--ocean-700); line-height:1.35;">
          <div style="font-weight:600; font-size:11.5px;">${s.name} &#8599;</div>
          <div class="meta-mono" style="margin-top:2px;">Đăng ngày: ${pub}</div>
        </a>
      `;
    })
    .join("");
}

async function runLivePriceLookupForSpecies({ species, speciesLabel, sizePerKg, averageSizeMm }) {
  const dateEl = $("res-price-date");
  const boxEl = $("res-price-sources");
  if (dateEl) dateEl.textContent = "Đang cào giá trực tiếp...";
  if (boxEl) {
    boxEl.innerHTML = `<span style="color:var(--text-muted);">Đang cào bài báo giá thị trường cho <strong>${speciesLabel || species}</strong>...</span>`;
  }
  try {
    const params = new URLSearchParams();
    if (species) params.set("species", species);
    if (speciesLabel) params.set("species_label", speciesLabel);
    if (sizePerKg != null) params.set("size_per_kg", String(sizePerKg));
    if (averageSizeMm != null) params.set("average_size_mm", String(averageSizeMm));

    const r = await fetch(`${BACKEND_API}/api/market-prices/live-lookup?${params.toString()}`);
    const j = await r.json();
    const live = j?.data || j;
    if (!r.ok || !live) throw new Error(j?.message || "Lỗi cào giá trực tiếp");

    if (live.priceVnd && Number(live.priceVnd) > 0) {
      const unitLabel = live.unit === "con" ? "VND/con" : "VND/kg";
      $("res-price").textContent = `${Number(live.priceVnd).toLocaleString("vi-VN")} ${unitLabel}`;
      if (lastResult) {
        lastResult.suggestedUnitPrice = Number(live.priceVnd);
        lastResult.pricingUnit = unitLabel;
        lastResult.livePriceLookup = live;
      }
    }

    if (dateEl) {
      dateEl.textContent = live.scrapedAt ? `Cào trực tiếp: ${fmtVnDate(live.scrapedAt)}` : "Vừa cào xong";
    }

    const articles = Array.isArray(live.articles) ? live.articles : [];
    if (boxEl) {
      if (!articles.length) {
        boxEl.innerHTML = `<span style="color:var(--text-muted);">Chưa tìm thấy bài báo mới riêng cho ${live.speciesNameVi || speciesLabel}.</span>`;
      } else {
        boxEl.innerHTML = articles
          .slice(0, 3)
          .map((a) => {
            const pubText = a.publishedLabel || `Đăng: ${a.publishedAt ? fmtVnDate(a.publishedAt) : fmtVnDate(live.scrapedAt)}`;
            return `
              <a href="${a.url}" target="_blank" rel="noopener noreferrer"
                 style="display:block; padding:6px 8px; border-radius:10px; background:rgba(238,250,255,0.85); border:1px solid var(--border-subtle); text-decoration:none; color:var(--ocean-700); line-height:1.35;">
                <div style="font-weight:600; font-size:11.5px;">${a.title} &#8599;</div>
                <div class="meta-mono" style="margin-top:2px;">${a.publisher || "Nguồn giá thị trường"} · ${pubText}</div>
              </a>
            `;
          })
          .join("");
      }
    }
  } catch (err) {
    if (dateEl) dateEl.textContent = "Lỗi cào trực tiếp";
    if (boxEl) {
      boxEl.innerHTML = `<span style="color:var(--red);">Không thể cào giá trực tiếp: ${err.message}</span>`;
    }
  }
}

async function loadMarketPriceSources() {
  try {
    const r = await fetch(`${BACKEND_API}/api/market-prices`);
    const j = await r.json();
    const latestRun = j?.data?.latestRun || j?.latestRun;
    if (latestRun) {
      renderScrapedSourcesInto($("prices-sources-box"), null, latestRun, 3);
    }
  } catch {}
}
loadMarketPriceSources();

// Load 05:00 AM Market Prices from Backend :5000
async function loadMarketPrices() {
  const el = $("prices-list");
  el.textContent = "Đang đồng bộ giá thị trường 05:00 sáng...";
  try {
    const r = await fetch(`${BACKEND_API}/api/market-prices`);
    const j = await r.json();
    const latestRun = j?.data?.latestRun || j?.latestRun;
    if (latestRun) {
      renderScrapedSourcesInto($("prices-sources-box"), null, latestRun, 3);
      renderScrapedSourcesInto($("res-price-sources"), $("res-price-date"), latestRun, 2);
    }
    const list = j?.data?.prices || j?.prices || j?.data?.result?.prices || [];
    if (!list.length) {
      el.innerHTML = `<p style="font-size:12px;color:#64748b;">Chưa có dữ liệu giá hôm nay. Hãy chạy cào giá ở trang Admin.</p>`;
      return;
    }
    el.innerHTML = list
      .map(
        (p) => `
        <div class="list-row">
          <div>
            <div style="font-weight:600; color:var(--text-primary);">${p.shrimp_type}</div>
            <div style="font-size:11px; color:var(--text-muted);">${p.size_tier} · ${p.province}</div>
          </div>
          <div style="text-align:right;">
            <div class="num" style="font-weight:700; color:var(--emerald);">${Number(p.price_vnd).toLocaleString("vi-VN")} đ/${p.unit}</div>
            <div class="num" style="font-size:10.5px; color:${Number(p.change_pct || 0) >= 0 ? "var(--emerald)" : "var(--red)"};">${Number(p.change_pct || 0) >= 0 ? "+" : ""}${Number(p.change_pct || 0).toFixed(2)}%</div>
          </div>
        </div>
      `,
      )
      .join("");
  } catch {
    el.innerHTML = `<p style="font-size:12px;color:#e11d48;">Không kết nối được Backend (:5000). Hãy bật server Backend để xem giá 05:00 sáng.</p>`;
  }
}
$("btn-reload-prices").onclick = loadMarketPrices;

// ============================================================================
// ĐĂNG NHẬP VÍ FARMER (EIP-191) & ĐĂNG BÁN LÔ TÔM TRỰC TIẾP TỪ APP LÊN WEB B2B
// ============================================================================
const FARMER_WALLETS = {
  farmer1: {
    label: "Farmer #1 (Bạc Liêu Xanh)",
    address: "0x70997970c51812dc3a010c7d01b50e0d17dc79c8",
    privateKey:
      "0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d",
    province: "Bạc Liêu",
    origin: "Huyện Đông Hải, Tỉnh Bạc Liêu",
  },
  farmer2: {
    label: "Farmer #2 (Ninh Thuận PL)",
    address: "0x3c44cdddb6a900fa2b585dd299e03d12fa4293bc",
    privateKey:
      "0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a",
    province: "Ninh Thuận",
    origin: "Huyện Ninh Phước, Tỉnh Ninh Thuận",
  },
};
const CONTRACT_ADDRESS = "0x5FbDB2315678afecb367f032d93F642f64180aa3";
const HARDHAT_RPC = "http://127.0.0.1:8545";

let farmerJwt = null;
let activeFarmerKey = "farmer1";
let mmConnectedAddress = null; // Real MetaMask address when connected

function shortAddr(addr) {
  if (!addr || addr.length < 10) return addr || "";
  return `${addr.slice(0, 6)}...${addr.slice(-4)}`;
}

async function ensureHardhatNetworkOnMetaMask() {
  if (!window.ethereum) return;
  try {
    const chainId = await window.ethereum.request({ method: "eth_chainId" });
    if (chainId?.toLowerCase() !== "0x7a69") {
      try {
        await window.ethereum.request({
          method: "wallet_switchEthereumChain",
          params: [{ chainId: "0x7a69" }],
        });
      } catch (swErr) {
        if (swErr?.code === 4902) {
          await window.ethereum.request({
            method: "wallet_addEthereumChain",
            params: [
              {
                chainId: "0x7a69",
                chainName: "Hardhat Localhost (ShrimpChain)",
                nativeCurrency: { name: "ETH", symbol: "ETH", decimals: 18 },
                rpcUrls: [HARDHAT_RPC],
              },
            ],
          });
        }
      }
    }
  } catch {
    // User may cancel network switch; handled gracefully on sign
  }
}

async function connectMetaMaskWallet() {
  // On mobile phone browser without injected provider -> open MetaMask Mobile Deep Link
  if (!window.ethereum) {
    const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
    if (isMobile) {
      const dappUrl = `${window.location.host}${window.location.pathname}`;
      window.location.href = `https://metamask.app.link/dapp/${dappUrl}`;
      return;
    }
    showStatus("Không phát hiện tiện ích MetaMask trên trình duyệt này. Bạn có thể cài MetaMask hoặc dùng ví Demo Hardhat kế bên.", true);
    return;
  }

  try {
    const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
    if (!accounts || !accounts.length) throw new Error("Bạn chưa chọn tài khoản MetaMask.");
    mmConnectedAddress = accounts[0];
    farmerJwt = null;
    await ensureHardhatNetworkOnMetaMask();

    if ($("mm-btn-label")) $("mm-btn-label").textContent = shortAddr(mmConnectedAddress);
    if ($("btn-connect-mm")) {
      $("btn-connect-mm").classList.remove("btn-amber");
      $("btn-connect-mm").classList.add("btn-ocean");
    }
    $("farmer-auth-status").textContent = `Đã kết nối MetaMask: ${shortAddr(mmConnectedAddress)} (Ký thật EIP-191 & On-chain)`;
    showStatus(`Đã kết nối ví MetaMask thật (${shortAddr(mmConnectedAddress)}). Mọi thao tác đăng bán sẽ hiện popup ký trực tiếp trên MetaMask!`);
  } catch (err) {
    showStatus(`Kết nối MetaMask thất bại: ${err.message}`, true);
  }
}

if ($("btn-connect-mm")) {
  $("btn-connect-mm").onclick = connectMetaMaskWallet;
}

if (window.ethereum) {
  window.ethereum.on?.("accountsChanged", (accounts) => {
    if (accounts && accounts.length > 0) {
      mmConnectedAddress = accounts[0];
      farmerJwt = null;
      if ($("mm-btn-label")) $("mm-btn-label").textContent = shortAddr(mmConnectedAddress);
      $("farmer-auth-status").textContent = `Đã chuyển ví MetaMask: ${shortAddr(mmConnectedAddress)}`;
    } else {
      mmConnectedAddress = null;
      farmerJwt = null;
      if ($("mm-btn-label")) $("mm-btn-label").textContent = "Kết nối MetaMask";
      $("farmer-auth-status").textContent = "Đã ngắt MetaMask (đang dùng ví Demo Hardhat)";
    }
  });
}

async function ensureFarmerLogin() {
  // 1. Prefer real MetaMask wallet if connected
  if (mmConnectedAddress && window.ethereum) {
    if (farmerJwt && activeFarmerKey === mmConnectedAddress.toLowerCase()) return farmerJwt;
    $("farmer-auth-status").textContent = "Mở MetaMask ký đăng nhập EIP-191...";

    const nonceRes = await fetch(
      `${BACKEND_API}/api/auth/nonce?address=${encodeURIComponent(mmConnectedAddress)}`,
    );
    const nonceJson = await nonceRes.json();
    const challenge = nonceJson?.data?.message || nonceJson?.data?.nonce || nonceJson?.message;
    if (!challenge) throw new Error("Không lấy được mã Nonce từ Backend.");

    const provider = new window.ethers.BrowserProvider(window.ethereum);
    const signer = await provider.getSigner();
    const signature = await signer.signMessage(challenge);

    const verifyRes = await fetch(`${BACKEND_API}/api/auth/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ address: mmConnectedAddress, signature }),
    });
    const verifyJson = await verifyRes.json();
    const token = verifyJson?.data?.token || verifyJson?.token;
    if (!token) throw new Error(verifyJson?.message || "Xác thực ví MetaMask thất bại.");

    farmerJwt = token;
    activeFarmerKey = mmConnectedAddress.toLowerCase();
    $("farmer-auth-status").textContent = `Đã xác thực MetaMask: ${shortAddr(mmConnectedAddress)}`;
    return token;
  }

  // 2. Fallback: Demo Hardhat Farmer Wallet
  const key = $("farmer-wallet-select")?.value || "farmer1";
  if (farmerJwt && activeFarmerKey === key) return farmerJwt;
  const wCfg = FARMER_WALLETS[key];
  $("farmer-auth-status").textContent = "Đang ký EIP-191...";

  const nonceRes = await fetch(
    `${BACKEND_API}/api/auth/nonce?address=${encodeURIComponent(wCfg.address)}`,
  );
  const nonceJson = await nonceRes.json();
  const challenge = nonceJson?.data?.message || nonceJson?.data?.nonce || nonceJson?.message;
  if (!challenge) throw new Error("Không lấy được mã Nonce từ Backend.");

  const wallet = new window.ethers.Wallet(wCfg.privateKey);
  const signature = await wallet.signMessage(challenge);

  const verifyRes = await fetch(`${BACKEND_API}/api/auth/verify`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ address: wCfg.address, signature }),
  });
  const verifyJson = await verifyRes.json();
  const token = verifyJson?.data?.token || verifyJson?.token;
  if (!token) throw new Error(verifyJson?.message || "Xác thực ví Farmer thất bại.");

  farmerJwt = token;
  activeFarmerKey = key;
  $("farmer-auth-status").textContent = `Đã xác thực: ${wCfg.label}`;
  return token;
}

$("farmer-wallet-select").onchange = () => {
  mmConnectedAddress = null;
  farmerJwt = null;
  if ($("mm-btn-label")) $("mm-btn-label").textContent = "Kết nối MetaMask";
  if ($("btn-connect-mm")) {
    $("btn-connect-mm").classList.remove("btn-ocean");
    $("btn-connect-mm").classList.add("btn-amber");
  }
  $("farmer-auth-status").textContent = "Đang dùng ví Demo Hardhat (tự ký EIP-191 khi đăng bán)";
};

$("btn-open-publish").onclick = () => {
  if (!lastResult) return;
  const wCfg = FARMER_WALLETS[$("farmer-wallet-select")?.value || "farmer1"];
  const isSeed = currentStage === "seed";
  const sp = $("res-species").textContent || (isSeed ? "Tôm Giống (Post-Larvae PL)" : "Tôm Thẻ Chân Trắng");
  const batch = $("batch-code")?.value?.trim() || "LOT-THUHOACH-01";
  const priceNum = Number(lastResult.suggestedUnitPrice) || (isSeed ? 1450000 : 185000);

  $("pub-title").value = `Lô ${sp} (${batch}) — Đã kiểm định ${lastResult.shrimpCount || 0} con`;
  $("pub-species").value = sp;
  $("pub-unit").value = isSeed ? "vạn con" : "kg";
  $("pub-qty").value = isSeed ? "50" : "500";
  $("pub-moq").value = isSeed ? "5" : "100";
  $("pub-price").value = String(priceNum);
  $("pub-date").value = new Date().toISOString().slice(0, 10);
  $("pub-province").value = wCfg.province;
  $("pub-origin").value = wCfg.origin;
  $("pub-desc").value = `Đăng trực tiếp từ ShrimpChain Farmer App (${lastResult.sessionCode}). AI đếm: ${lastResult.shrimpCount || 0} con, phân hạng: ${lastResult.grade || "Đạt chuẩn"}, độ đồng đều: ${Number(lastResult.uniformityPercent || 0).toFixed(1)}%. GPS: ${lastResult.gpsCoords}.`;

  $("publish-card").classList.remove("hidden");
  $("publish-card").scrollIntoView({ behavior: "smooth" });
};

function showPublishStatus(html, isErr = false) {
  const el = $("publish-status");
  el.innerHTML = html;
  el.className = `notice ${isErr ? "notice-err" : "notice-info"}`;
  el.classList.remove("hidden");
}

$("publish-form").onsubmit = async (e) => {
  e.preventDefault();
  if (!capturedFile) {
    showPublishStatus("Vui lòng chọn video hoặc chụp ảnh lô tôm trước khi đăng bán.", true);
    return;
  }
  const btn = $("btn-submit-publish");
  btn.disabled = true;
  try {
    showPublishStatus(
      mmConnectedAddress
        ? "Bước 1/3: Đang mở MetaMask xác thực ví Farmer (EIP-191)..."
        : "Bước 1/3: Đang xác thực ví Farmer (EIP-191)...",
    );
    const token = await ensureFarmerLogin();

    showPublishStatus("Bước 2/3: Đang gửi hồ sơ lô tôm & tệp bằng chứng lên Sàn B2B (Neon DB)...");
    const fd = new FormData();
    fd.append("files", capturedFile);
    fd.append("title", $("pub-title").value.trim());
    fd.append("shrimp_type", $("pub-species").value.trim());
    fd.append("shrimp_stage", currentStage);
    fd.append("quantity", String(Number($("pub-qty").value)));
    fd.append("min_order_quantity", String(Number($("pub-moq").value || 0)));
    fd.append("unit", $("pub-unit").value.trim());
    fd.append("price", String(Number($("pub-price").value)));
    fd.append("currency", "VND");
    fd.append("harvest_date", $("pub-date").value);
    fd.append("province", $("pub-province").value.trim());
    fd.append("origin", $("pub-origin").value.trim());
    fd.append("pond_code", $("batch-code")?.value?.trim() || "LOT-01");
    fd.append("export_certification", $("pub-cert").value);
    fd.append("description", $("pub-desc").value.trim());
    fd.append("pricing_mode", "MARKET_PEGGED");
    fd.append("auto_assign_price", "false");

    const createRes = await fetch(`${BACKEND_API}/api/lots`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
      },
      body: fd,
    });
    const createJson = await createRes.json();
    if (!createRes.ok) {
      throw new Error(createJson?.message || "Tạo lô trên Sàn B2B thất bại.");
    }
    const createdLot = createJson?.data?.lot || createJson?.data?.result || createJson?.data || createJson;
    const lotId = createdLot?.id;

    // Step 3: Sign createLot() on Hardhat Smart Contract (via real MetaMask if connected, else Demo Wallet)
    let txHash = "";
    const metadataCid = `QmFarmerAppLot${lotId}`;
    if (lotId && window.ethers) {
      try {
        showPublishStatus(
          mmConnectedAddress
            ? "Bước 3/3: Vui lòng bấm Xác nhận trên popup MetaMask để ký Smart Contract createLot()..."
            : "Bước 3/3: Đang ký Smart Contract createLot() lên Hardhat Localhost...",
        );
        let signer;
        if (mmConnectedAddress && window.ethereum) {
          await ensureHardhatNetworkOnMetaMask();
          const provider = new window.ethers.BrowserProvider(window.ethereum);
          signer = await provider.getSigner();
        } else {
          const wCfg = FARMER_WALLETS[activeFarmerKey] || FARMER_WALLETS.farmer1;
          const provider = new window.ethers.JsonRpcProvider(HARDHAT_RPC);
          signer = new window.ethers.Wallet(wCfg.privateKey, provider);
        }
        const contract = new window.ethers.Contract(
          CONTRACT_ADDRESS,
          ["function createLot(uint256 _lotId, string calldata _metadataCid) external"],
          signer,
        );
        const tx = await contract.createLot(BigInt(lotId), metadataCid);
        await tx.wait();
        txHash = tx.hash;

        await fetch(`${BACKEND_API}/api/lots/${lotId}/blockchain`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ tx_hash: txHash, metadata_cid: metadataCid }),
        }).catch(() => {});
      } catch (chainErr) {
        console.warn("Smart contract createLot warning:", chainErr);
      }
    }

    showPublishStatus(
      `<strong>Đăng bán thành công lô #${lotId || ""}.</strong> Lô hàng đã được niêm yết lên Sàn Web B2B.` +
        (txHash ? `<br/><span class="meta-mono">TX On-chain: ${txHash.slice(0, 20)}...</span>` : "") +
        `<br/><a href="http://localhost:5173/lots/${lotId}" target="_blank" style="display:inline-block;margin-top:6px;font-weight:700;color:var(--brand);text-decoration:underline;">Xem lô vừa đăng trên Sàn Web B2B</a>`,
    );
  } catch (err) {
    showPublishStatus(`Lỗi đăng bán: ${err.message}`, true);
  } finally {
    btn.disabled = false;
  }
};

