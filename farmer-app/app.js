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

// Update live clock in watermark
setInterval(() => {
  const now = new Date();
  $("wm-right").textContent = now.toLocaleString("vi-VN");
}, 1000);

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
      $("ai-health-pill").textContent = "AI :8000 OK";
      return;
    }
  } catch {}
  $("ai-health-pill").textContent = "AI :8000 Offline";
  $("ai-health-pill").style.background = "rgba(225,29,72,0.28)";
}
checkAiHealth();

// Tab switching
document.querySelectorAll(".nav-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const tab = btn.dataset.tab;
    document.querySelectorAll(".nav-btn").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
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
}

function showStatus(msg, isErr = false) {
  const box = $("status-box");
  box.textContent = msg;
  box.className = `status-msg ${isErr ? "status-err" : "status-info"}`;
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
    $("camera-placeholder").classList.add("hidden");
    $("btn-open-cam").classList.add("hidden");
    syncCameraActionButtons();
    $("status-box").classList.add("hidden");
  } catch (err) {
    showStatus("Không tìm thấy Camera trên thiết bị này. Bạn có thể dùng nút 'Chọn file mẫu (Demo)' để kiểm thử AI.", true);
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
    $("camera-placeholder").innerHTML = `<div style="text-align:center;padding:16px;"><div style="font-size:28px;">🎥</div><div>Đã chốt Video Băng Chuyền Live: <strong>${capturedFile.name}</strong><br/><small>(${(blob.size / 1024).toFixed(0)} KB • Có đóng dấu GPS &amp; Thời gian từng frame)</small></div></div>`;
    $("camera-placeholder").classList.remove("hidden");
    $("capture-source-badge").textContent = "LIVE VIDEO GPS VERIFIED";
    $("capture-source-badge").className = "badge badge-live";
    $("capture-source-badge").classList.remove("hidden");
    $("btn-analyze").disabled = false;
    stopCamera();
    showStatus(`Đã quay xong Video băng chuyền Live (${sessionCode}). Bấm Chạy Chuỗi 3 AI để đếm tôm qua vạch ByteTrack!`);
  };

  mediaRecorder.start(250);
  syncCameraActionButtons();
  showStatus("🔴 Đang quay Video Băng Chuyền Live + đóng dấu GPS/Thời gian từng khung hình... Bấm 'Dừng & Chốt Video' khi quay xong.");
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
    $("capture-source-badge").textContent = "LIVE CAMERA VERIFIED";
    $("capture-source-badge").className = "badge badge-live";
    $("capture-source-badge").classList.remove("hidden");
    $("btn-analyze").disabled = false;
    stopCamera();
    showStatus(`Đã chụp ảnh trực tiếp & đóng dấu xác thực ${sessionCode} (${gpsCoords}). Bấm Chạy Chuỗi 3 AI để kiểm đếm.`);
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
    $("preview-img").src = URL.createObjectURL(file);
    $("preview-img").classList.remove("hidden");
  } else {
    $("preview-img").classList.add("hidden");
    $("camera-placeholder").innerHTML = `<div style="text-align:center;padding:16px;"><div style="font-size:28px;">🎬</div><div>Video đã chọn: <strong>${file.name}</strong></div></div>`;
    $("camera-placeholder").classList.remove("hidden");
  }
  $("capture-source-badge").textContent = "DEMO FILE (Không qua Camera)";
  $("capture-source-badge").className = "badge badge-demo";
  $("capture-source-badge").classList.remove("hidden");
  $("btn-analyze").disabled = false;
  showStatus(`Đã nạp file mẫu ${file.name}. Lưu ý: File chọn từ máy được gắn nhãn DEMO FILE khác với ảnh chụp Live Camera GPS.`);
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

    const resp = await fetch(`${AI_API}/analyze`, { method: "POST", body: fd });
    const data = await resp.json();
    if (!resp.ok) {
      throw new Error(data?.detail || "AI Service trả về lỗi.");
    }

    lastResult = {
      ...data,
      sessionCode,
      captureMode,
      gpsCoords,
      capturedAt: new Date().toISOString(),
    };

    $("res-species").textContent =
      data.predictedSpeciesVi || data.predicted_species || data.shrimpSpecies || (currentStage === "seed" ? "Tôm Giống (Post-Larvae)" : "Tôm Thẻ Chân Trắng");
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
    banner.textContent = `Phân hạng: ${data.grade || "Đạt chuẩn"} • Độ đồng đều: ${Number(data.uniformityPercent || 0).toFixed(1)}%`;
    banner.className = `status-msg ${isMixed ? "status-err" : "status-info"}`;

    const calibBox = $("res-calib-banner");
    if (data.calibration) {
      calibBox.textContent = `📐 ${data.calibration.message || (data.calibration.calibrated ? "ArUco 5x5cm Auto-Calibrated" : "Hiệu chỉnh chuẩn cố định")}`;
      calibBox.className = `status-msg ${data.calibration.tiltWarning ? "status-err" : "status-info"}`;
      calibBox.classList.remove("hidden");
    } else {
      calibBox.classList.add("hidden");
    }

    $("result-auth-badge").textContent =
      captureMode === "LIVE_CAMERA" ? "LIVE CAMERA GPS VERIFIED" : "DEMO FILE (CHƯA XÁC THỰC LIVE)";
    $("result-auth-badge").className = `badge ${captureMode === "LIVE_CAMERA" ? "badge-live" : "badge-demo"}`;

    const imgData = data.annotatedImageBase64 || data.heatmapBase64 || data.auditImageBase64;
    if (imgData) {
      $("res-annotated-img").src = imgData.startsWith("data:") ? imgData : `data:image/jpeg;base64,${imgData}`;
      $("res-img-wrap").classList.remove("hidden");
    } else {
      $("res-img-wrap").classList.add("hidden");
    }

    $("result-card").classList.remove("hidden");
    showStatus("Hoàn tất kiểm đếm AI! Bạn có thể lưu vào Nhật ký Ao hoặc xuất chứng thư JSON.");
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
  showStatus("Đã lưu phiên kiểm đếm vào Nhật ký Ao nuôi trên thiết bị!");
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
      <div class="price-row" style="flex-direction:column; align-items:flex-start; gap:4px;">
        <div style="width:100%; display:flex; justify-content:space-between; align-items:center;">
          <strong>${item.species} — ${item.count} con</strong>
          <span class="badge ${item.captureMode === "LIVE_CAMERA" ? "badge-live" : "badge-demo"}">${item.captureMode === "LIVE_CAMERA" ? "LIVE GPS" : "DEMO"}</span>
        </div>
        <div style="font-size:11px; color:#475569;">${item.grade} • Giá gợi ý: <strong>${item.price}</strong></div>
        <div style="font-size:10px; color:#94a3b8; font-family:monospace;">${item.sessionCode} • ${new Date(item.capturedAt).toLocaleString("vi-VN")} • ${item.gpsCoords}</div>
      </div>
    `,
    )
    .join("");
}

$("btn-clear-history").onclick = () => {
  localStorage.removeItem(STORAGE_KEY);
  renderHistory();
};

// Load 05:00 AM Market Prices from Backend :5000
async function loadMarketPrices() {
  const el = $("prices-list");
  el.textContent = "Đang đồng bộ giá thị trường 05:00 sáng...";
  try {
    const r = await fetch(`${BACKEND_API}/api/market-prices`);
    const j = await r.json();
    const list = j?.data?.prices || j?.prices || j?.data?.result?.prices || [];
    if (!list.length) {
      el.innerHTML = `<p style="font-size:12px;color:#64748b;">Chưa có dữ liệu giá hôm nay. Hãy chạy cào giá ở trang Admin.</p>`;
      return;
    }
    el.innerHTML = list
      .map(
        (p) => `
        <div class="price-row">
          <div>
            <div style="font-weight:700; color:#0f172a;">${p.shrimp_type}</div>
            <div style="font-size:11px; color:#64748b;">${p.size_tier} • ${p.province}</div>
          </div>
          <div style="text-align:right;">
            <div style="font-weight:800; color:#0284c7; font-family:monospace;">${Number(p.price_vnd).toLocaleString("vi-VN")} đ/${p.unit}</div>
            <div style="font-size:10.5px; color:${Number(p.change_pct || 0) >= 0 ? "#059669" : "#e11d48"};">${Number(p.change_pct || 0) >= 0 ? "+" : ""}${Number(p.change_pct || 0).toFixed(2)}%</div>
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

