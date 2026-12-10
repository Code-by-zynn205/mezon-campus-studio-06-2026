// src/components/layout/OceanBackdrop.jsx
// Môi trường Đại dương Sống động (HTML5 Canvas 60fps + Multi-layer SVG Sunbeams & Rolling Waves)
// - variant="hero": Đại dương sâu rực rỡ với tia nắng mặt nước, đàn cá bơi lội đa tầng, đàn tôm uốn mình, bọt khí & sinh vật phù du phát sáng
// - variant="ambient": Đầm phá pha lê xanh biếc toàn cục phía sau các thẻ kính mờ (glassmorphism) trên toàn bộ ứng dụng

import { useEffect, useRef } from "react";

function createSeededRandom(seedStart = 42) {
  let s = seedStart % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function drawFish(ctx, fish, time, isHero) {
  const { x, y, size, dir, speed, phaseOffset, depth, hueType } = fish;
  const tailSwing = Math.sin(time * (3.8 + speed * 1.6) + phaseOffset) * 0.28;
  const bodyWave = Math.sin(time * 2.4 + phaseOffset) * 1.8;

  ctx.save();
  ctx.translate(x, y + bodyWave);
  if (dir < 0) {
    ctx.scale(-1, 1);
  }

  const alpha = isHero
    ? 0.22 + depth * 0.62
    : 0.08 + depth * 0.16;

  // Chọn bảng màu sinh vật biển theo tầng sâu
  let bodyFill;
  let finFill;
  if (isHero) {
    const grad = ctx.createLinearGradient(-size, -size * 0.4, size, size * 0.4);
    if (hueType === 0) {
      // Cá bạc ánh ngọc lam
      grad.addColorStop(0, `rgba(56, 189, 248, ${alpha})`);
      grad.addColorStop(0.55, `rgba(186, 230, 253, ${alpha * 1.08})`);
      grad.addColorStop(1, `rgba(20, 184, 166, ${alpha * 0.9})`);
      finFill = `rgba(125, 211, 252, ${alpha * 0.78})`;
    } else if (hueType === 1) {
      // Cá nhiệt đới ánh vàng san hô
      grad.addColorStop(0, `rgba(251, 191, 36, ${alpha * 0.92})`);
      grad.addColorStop(0.5, `rgba(253, 230, 138, ${alpha})`);
      grad.addColorStop(1, `rgba(56, 189, 248, ${alpha * 0.85})`);
      finFill = `rgba(252, 211, 77, ${alpha * 0.75})`;
    } else {
      // Cá xanh biển sâu phát quang
      grad.addColorStop(0, `rgba(14, 165, 233, ${alpha})`);
      grad.addColorStop(0.6, `rgba(103, 232, 249, ${alpha})`);
      grad.addColorStop(1, `rgba(45, 212, 191, ${alpha * 0.9})`);
      finFill = `rgba(103, 232, 249, ${alpha * 0.7})`;
    }
    bodyFill = grad;
  } else {
    const grad = ctx.createLinearGradient(-size, 0, size, 0);
    grad.addColorStop(0, `rgba(2, 132, 199, ${alpha * 0.85})`);
    grad.addColorStop(0.6, `rgba(14, 165, 233, ${alpha})`);
    grad.addColorStop(1, `rgba(13, 148, 136, ${alpha * 0.8})`);
    bodyFill = grad;
    finFill = `rgba(2, 132, 199, ${alpha * 0.65})`;
  }

  // Vây đuôi uốn nhịp nhàng
  ctx.save();
  ctx.translate(-size * 0.78, 0);
  ctx.rotate(tailSwing);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-size * 0.45, -size * 0.44, -size * 0.68, -size * 0.52);
  ctx.quadraticCurveTo(-size * 0.34, 0, -size * 0.68, size * 0.52);
  ctx.quadraticCurveTo(-size * 0.45, size * 0.44, 0, 0);
  ctx.fillStyle = finFill;
  ctx.fill();
  ctx.restore();

  // Vây lưng & vây bụng
  ctx.beginPath();
  ctx.moveTo(-size * 0.15, -size * 0.32);
  ctx.quadraticCurveTo(-size * 0.35, -size * 0.66, -size * 0.52, -size * 0.25);
  ctx.closePath();
  ctx.fillStyle = finFill;
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-size * 0.05, size * 0.28);
  ctx.quadraticCurveTo(-size * 0.25, size * 0.54, -size * 0.38, size * 0.22);
  ctx.closePath();
  ctx.fillStyle = finFill;
  ctx.fill();

  // Thân cá thuôn khí động học
  ctx.beginPath();
  ctx.moveTo(size * 0.95, 0);
  ctx.bezierCurveTo(
    size * 0.55,
    -size * 0.48,
    -size * 0.35,
    -size * 0.42,
    -size * 0.82,
    0,
  );
  ctx.bezierCurveTo(
    -size * 0.35,
    size * 0.42,
    size * 0.55,
    size * 0.48,
    size * 0.95,
    0,
  );
  ctx.fillStyle = bodyFill;
  ctx.fill();

  // Đường sáng sống lưng & mắt cá ở tầng gần
  if (depth > 0.45) {
    ctx.beginPath();
    ctx.arc(size * 0.54, -size * 0.07, Math.max(1.2, size * 0.075), 0, Math.PI * 2);
    ctx.fillStyle = isHero
      ? `rgba(255, 255, 255, ${Math.min(0.95, alpha + 0.2)})`
      : `rgba(255, 255, 255, ${alpha * 1.8})`;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(size * 0.56, -size * 0.07, Math.max(0.7, size * 0.04), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(12, 74, 110, ${Math.min(0.9, alpha + 0.15)})`;
    ctx.fill();
  }

  ctx.restore();
}

function drawShrimp(ctx, shrimp, time, isHero) {
  const { x, y, size, dir, phaseOffset, depth } = shrimp;
  const pulse = Math.sin(time * 4.2 + phaseOffset);
  const arch = pulse * 2.2;

  ctx.save();
  ctx.translate(x, y + arch);
  if (dir < 0) {
    ctx.scale(-1, 1);
  }

  const alpha = isHero ? 0.28 + depth * 0.55 : 0.09 + depth * 0.14;
  const strokeColor = isHero
    ? `rgba(165, 243, 252, ${alpha * 0.9})`
    : `rgba(3, 105, 161, ${alpha * 0.85})`;
  const bodyColor = isHero
    ? `rgba(103, 232, 249, ${alpha * 0.82})`
    : `rgba(14, 165, 233, ${alpha * 0.85})`;

  // Thân tôm nhiều đốt cong tự nhiên
  ctx.beginPath();
  ctx.moveTo(size * 0.75, -size * 0.04);
  ctx.quadraticCurveTo(size * 0.15, -size * 0.42, -size * 0.55, -size * 0.12);
  ctx.quadraticCurveTo(-size * 0.82, 0.08 * size + pulse * 1.5, -size * 0.95, size * 0.25);
  ctx.quadraticCurveTo(-size * 0.48, size * 0.08, size * 0.12, size * 0.2);
  ctx.quadraticCurveTo(size * 0.5, size * 0.18, size * 0.75, -size * 0.04);
  ctx.fillStyle = bodyColor;
  ctx.fill();

  // Râu tôm dài uốn cong mềm mại
  ctx.beginPath();
  ctx.moveTo(size * 0.72, -size * 0.05);
  ctx.bezierCurveTo(
    size * 1.25,
    -size * 0.35 + pulse * 2,
    size * 1.55,
    -size * 0.18,
    size * 1.85,
    -size * 0.32 - pulse * 1.8,
  );
  ctx.moveTo(size * 0.7, 0);
  ctx.bezierCurveTo(
    size * 1.15,
    size * 0.18,
    size * 1.45,
    size * 0.28 - pulse * 1.5,
    size * 1.7,
    size * 0.15,
  );
  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = Math.max(0.8, size * 0.055);
  ctx.stroke();

  // Chân bơi nhỏ
  for (let i = 0; i < 4; i += 1) {
    const lx = size * (0.28 - i * 0.19);
    const legSwing = Math.sin(time * 7 + i * 0.9 + phaseOffset) * 2.2;
    ctx.beginPath();
    ctx.moveTo(lx, size * 0.13);
    ctx.lineTo(lx - 2 + legSwing, size * 0.34);
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  ctx.restore();
}

const OceanBackdrop = ({
  variant = "ambient",
  className = "",
  showBottomWaves = false,
}) => {
  const canvasRef = useRef(null);
  const isHero = variant === "hero";

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d");
    if (!ctx) return undefined;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;

    const rand = createSeededRandom(isHero ? 202606 : 202612);
    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = null;

    const fishes = [];
    const shrimps = [];
    const bubbles = [];
    const planktons = [];

    const populateEntities = (w, h) => {
      fishes.length = 0;
      shrimps.length = 0;
      bubbles.length = 0;
      planktons.length = 0;

      const fishCount = isHero
        ? Math.min(24, Math.max(14, Math.floor(w / 72)))
        : Math.min(14, Math.max(8, Math.floor(w / 130)));

      for (let i = 0; i < fishCount; i += 1) {
        const depth = 0.2 + rand() * 0.8;
        const dir = i % 3 === 0 ? -1 : 1;
        fishes.push({
          x: rand() * (w + 220) - 110,
          y: h * (0.14 + rand() * 0.72),
          baseY: h * (0.14 + rand() * 0.72),
          size: (isHero ? 10 : 9) + depth * (isHero ? 18 : 14),
          dir,
          speed: (isHero ? 0.38 : 0.22) + depth * (isHero ? 0.95 : 0.45),
          phaseOffset: rand() * Math.PI * 2,
          driftAmp: 6 + rand() * 18,
          driftFreq: 0.35 + rand() * 0.55,
          depth,
          hueType: i % 3,
        });
      }

      const shrimpCount = isHero ? 8 : 5;
      for (let i = 0; i < shrimpCount; i += 1) {
        const depth = 0.35 + rand() * 0.65;
        shrimps.push({
          x: rand() * w,
          y: h * (0.28 + rand() * 0.58),
          baseY: h * (0.28 + rand() * 0.58),
          size: (isHero ? 11 : 9) + depth * 11,
          dir: i % 2 === 0 ? 1 : -1,
          speed: (isHero ? 0.3 : 0.18) + depth * 0.45,
          phaseOffset: rand() * Math.PI * 2,
          depth,
        });
      }

      const bubbleCount = isHero ? 36 : 22;
      for (let i = 0; i < bubbleCount; i += 1) {
        bubbles.push({
          x: rand() * w,
          y: rand() * h,
          r: 1.4 + rand() * (isHero ? 5.2 : 3.8),
          speedY: (isHero ? 0.35 : 0.22) + rand() * 0.65,
          wobbleAmp: 0.3 + rand() * 0.9,
          phase: rand() * Math.PI * 2,
          alpha: isHero ? 0.18 + rand() * 0.38 : 0.14 + rand() * 0.24,
        });
      }

      const planktonCount = isHero ? 45 : 20;
      for (let i = 0; i < planktonCount; i += 1) {
        planktons.push({
          x: rand() * w,
          y: rand() * h,
          r: 0.8 + rand() * 1.9,
          phase: rand() * Math.PI * 2,
          vx: (rand() - 0.5) * 0.18,
          vy: (rand() - 0.5) * 0.14,
        });
      }
    };

    const handleResize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      width = Math.max(320, Math.floor(rect?.width || window.innerWidth));
      height = Math.max(320, Math.floor(rect?.height || window.innerHeight));
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = width * dpr;
      canvas.height = height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      populateEntities(width, height);
    };

    handleResize();
    window.addEventListener("resize", handleResize, { passive: true });

    const startMs = performance.now();

    const renderFrame = (nowMs) => {
      const time = (nowMs - startMs) * 0.001;
      ctx.clearRect(0, 0, width, height);

      // 1. Tia nắng mặt nước xuyên qua đại dương (Sunbeams / Caustic Rays)
      const rayCount = isHero ? 6 : 4;
      ctx.save();
      for (let r = 0; r < rayCount; r += 1) {
        const sway = Math.sin(time * 0.35 + r * 1.15) * 38;
        const topX = width * (0.12 + r * (0.78 / rayCount)) + sway * 0.35;
        const spreadTop = isHero ? 55 + (r % 2) * 28 : 70;
        const spreadBottom = isHero ? 190 + (r % 3) * 55 : 220;

        const rayGrad = ctx.createLinearGradient(topX, 0, topX + sway, height * 0.88);
        if (isHero) {
          rayGrad.addColorStop(0, "rgba(186, 230, 253, 0.16)");
          rayGrad.addColorStop(0.45, "rgba(56, 189, 248, 0.07)");
          rayGrad.addColorStop(1, "rgba(14, 165, 233, 0)");
        } else {
          rayGrad.addColorStop(0, "rgba(255, 255, 255, 0.42)");
          rayGrad.addColorStop(0.5, "rgba(186, 230, 253, 0.16)");
          rayGrad.addColorStop(1, "rgba(186, 230, 253, 0)");
        }

        ctx.beginPath();
        ctx.moveTo(topX - spreadTop * 0.5, -10);
        ctx.lineTo(topX + spreadTop * 0.5, -10);
        ctx.lineTo(topX + sway + spreadBottom * 0.65, height * 0.92);
        ctx.lineTo(topX + sway - spreadBottom * 0.35, height * 0.92);
        ctx.closePath();
        ctx.fillStyle = rayGrad;
        ctx.fill();
      }
      ctx.restore();

      // 2. Sinh vật phù du lấp lánh (Bioluminescent Plankton)
      for (let i = 0; i < planktons.length; i += 1) {
        const p = planktons[i];
        if (!prefersReducedMotion) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.x < 0) p.x = width;
          if (p.x > width) p.x = 0;
          if (p.y < 0) p.y = height;
          if (p.y > height) p.y = 0;
        }
        const glow = 0.35 + 0.65 * Math.abs(Math.sin(time * 1.4 + p.phase));
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = isHero
          ? `rgba(165, 243, 252, ${glow * 0.55})`
          : `rgba(14, 165, 233, ${glow * 0.22})`;
        ctx.fill();
      }

      // 3. Đàn tôm uốn lượn
      for (let i = 0; i < shrimps.length; i += 1) {
        const s = shrimps[i];
        if (!prefersReducedMotion) {
          const burst = 0.75 + 0.45 * Math.abs(Math.sin(time * 2.1 + s.phaseOffset));
          s.x += s.dir * s.speed * burst;
          s.y = s.baseY + Math.sin(time * 0.9 + s.phaseOffset) * 14;
          if (s.dir > 0 && s.x > width + 80) s.x = -80;
          if (s.dir < 0 && s.x < -80) s.x = width + 80;
        }
        drawShrimp(ctx, s, time, isHero);
      }

      // 4. Đàn cá bơi đa tầng
      for (let i = 0; i < fishes.length; i += 1) {
        const f = fishes[i];
        if (!prefersReducedMotion) {
          f.x += f.dir * f.speed;
          f.y = f.baseY + Math.sin(time * f.driftFreq + f.phaseOffset) * f.driftAmp;
          const margin = f.size * 3 + 40;
          if (f.dir > 0 && f.x > width + margin) f.x = -margin;
          if (f.dir < 0 && f.x < -margin) f.x = width + margin;
        }
        drawFish(ctx, f, time, isHero);
      }

    // 5. Thảm rong biển đung đưa dưới dòng hải lưu (Swaying Kelp Ribbons)
      const kelpClusters = isHero ? 7 : 5;
      ctx.save();
      for (let k = 0; k < kelpClusters; k += 1) {
        const baseX = width * (0.06 + k * (0.88 / Math.max(1, kelpClusters - 1)));
        const fronds = 2 + (k % 2);
        for (let fIdx = 0; fIdx < fronds; fIdx += 1) {
          const offsetX = (fIdx - 0.5) * 16;
          const kelpH = (isHero ? 78 : 62) + ((k * 17 + fIdx * 23) % 48);
          const swayTop = Math.sin(time * 1.15 + k * 0.9 + fIdx) * 18;
          const swayMid = Math.sin(time * 1.15 + k * 0.9 + fIdx - 0.6) * 10;
          ctx.beginPath();
          ctx.moveTo(baseX + offsetX, height + 6);
          ctx.bezierCurveTo(
            baseX + offsetX + swayMid,
            height - kelpH * 0.42,
            baseX + offsetX - swayMid * 0.6,
            height - kelpH * 0.74,
            baseX + offsetX + swayTop,
            height - kelpH,
          );
          ctx.strokeStyle = isHero
            ? `rgba(45, 212, 191, ${0.14 + (fIdx % 2) * 0.06})`
            : `rgba(13, 148, 136, ${0.09 + (fIdx % 2) * 0.04})`;
          ctx.lineWidth = isHero ? 3.2 : 2.6;
          ctx.lineCap = "round";
          ctx.stroke();
        }
      }
      ctx.restore();

      // 6. Bọt khí 3D nổi lên mặt nước kèm phản quang đôi
      for (let i = 0; i < bubbles.length; i += 1) {
        const b = bubbles[i];
        if (!prefersReducedMotion) {
          b.y -= b.speedY;
          b.x += Math.sin(time * 1.5 + b.phase) * b.wobbleAmp * 0.42;
          if (b.y < -24) {
            b.y = height + 24;
          }
        }
        const bubbleGrad = ctx.createRadialGradient(
          b.x - b.r * 0.28,
          b.y - b.r * 0.28,
          b.r * 0.1,
          b.x,
          b.y,
          b.r,
        );
        if (isHero) {
          bubbleGrad.addColorStop(0, `rgba(255, 255, 255, ${Math.min(0.75, b.alpha + 0.25)})`);
          bubbleGrad.addColorStop(0.45, `rgba(165, 243, 252, ${b.alpha * 0.22})`);
          bubbleGrad.addColorStop(1, `rgba(186, 230, 253, ${b.alpha * 0.95})`);
        } else {
          bubbleGrad.addColorStop(0, `rgba(255, 255, 255, 0.85)`);
          bubbleGrad.addColorStop(0.5, `rgba(125, 211, 252, ${b.alpha * 0.25})`);
          bubbleGrad.addColorStop(1, `rgba(14, 165, 233, ${b.alpha * 0.9})`);
        }
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
        ctx.fillStyle = bubbleGrad;
        ctx.fill();
        ctx.strokeStyle = isHero
          ? `rgba(224, 247, 255, ${Math.min(0.85, b.alpha + 0.18)})`
          : `rgba(56, 189, 248, ${b.alpha * 0.85})`;
        ctx.lineWidth = 0.9;
        ctx.stroke();

        // Điểm phản quang trăng khuyết trên bọt khí
        ctx.beginPath();
        ctx.arc(b.x - b.r * 0.34, b.y - b.r * 0.34, Math.max(0.7, b.r * 0.26), 0, Math.PI * 2);
        ctx.fillStyle = isHero
          ? `rgba(255, 255, 255, ${Math.min(0.95, b.alpha + 0.35)})`
          : `rgba(255, 255, 255, 0.9)`;
        ctx.fill();
      }

      if (!prefersReducedMotion) {
        rafId = requestAnimationFrame(renderFrame);
      }
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      window.removeEventListener("resize", handleResize);
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [isHero]);

  if (isHero) {
    return (
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden select-none ${className}`}
        style={{
          background:
            "radial-gradient(ellipse 90% 60% at 50% -10%, rgba(56, 189, 248, 0.42), transparent 65%), linear-gradient(180deg, #02182b 0%, #053863 42%, #086794 78%, #0d94b8 100%)",
        }}
      >
        <canvas ref={canvasRef} className="h-full w-full block" />

        {showBottomWaves && (
          <div className="absolute inset-x-0 bottom-0 leading-none">
            <svg
              viewBox="0 0 1440 150"
              fill="none"
              preserveAspectRatio="none"
              className="h-20 w-[200%] sm:h-28 ocean-wave-slow"
            >
              <path
                d="M0,74 C180,130 390,18 620,76 C850,134 1120,20 1440,74 L1440,150 L0,150 Z"
                fill="rgba(165, 243, 252, 0.24)"
              />
            </svg>
            <svg
              viewBox="0 0 1440 150"
              fill="none"
              preserveAspectRatio="none"
              className="absolute inset-x-0 bottom-0 h-16 w-[200%] sm:h-24 ocean-wave-fast"
            >
              <path
                d="M0,92 C240,34 480,136 740,84 C980,34 1210,128 1440,80 L1440,150 L0,150 Z"
                fill="rgba(214, 241, 253, 0.58)"
              />
            </svg>
            <svg
              viewBox="0 0 1440 150"
              fill="none"
              preserveAspectRatio="none"
              className="absolute inset-x-0 -bottom-px h-12 w-full sm:h-16"
            >
              <path
                d="M0,98 C310,142 590,54 910,104 C1150,140 1320,82 1440,96 L1440,150 L0,150 Z"
                fill="#d6f1fd"
              />
            </svg>
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 z-0 overflow-hidden select-none ${className}`}
      style={{
        background:
          "radial-gradient(ellipse 85% 45% at 50% 0%, rgba(125, 211, 252, 0.48), transparent 65%), radial-gradient(circle at 85% 75%, rgba(45, 212, 191, 0.16), transparent 45%), linear-gradient(180deg, #dff3fe 0%, #eef9ff 45%, #e0f4fe 80%, #d2eefc 100%)",
      }}
    >
      <canvas ref={canvasRef} className="h-full w-full block" />

      {/* Đáy biển mờ dịu ở chân màn hình */}
      <svg
        viewBox="0 0 1440 140"
        fill="none"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 h-24 w-full opacity-45"
      >
        <path
          d="M0,92 C280,132 520,54 820,94 C1100,132 1280,68 1440,86 L1440,140 L0,140 Z"
          fill="rgba(56, 189, 248, 0.22)"
        />
        <path
          d="M0,112 C320,82 640,136 960,106 C1180,86 1340,118 1440,108 L1440,140 L0,140 Z"
          fill="rgba(2, 132, 199, 0.16)"
        />
      </svg>
    </div>
  );
};

export default OceanBackdrop;
