"use client";

import React, { useEffect, useRef, useState } from "react";

interface LaneSpec {
  u: number;
  speed: number;
  offset: number;
  length: number;
  tone: "blue" | "amber";
}

const LANE_COUNT = 38;
const TARGET_FPS = 30;
const FRAME_INTERVAL_MS = 1000 / TARGET_FPS;

function buildLanes(): LaneSpec[] {
  const lanes: LaneSpec[] = [];
  for (let i = 0; i < LANE_COUNT; i += 1) {
    const t = i / (LANE_COUNT - 1) - 0.5; // -0.5 .. 0.5
    // Deterministic pseudo-random spread so SSR/client render cleanly without Math.random drift
    const hash = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
    const frac = hash - Math.floor(hash);
    const hash2 = Math.sin(i * 45.164 + 19.31) * 19341.123;
    const frac2 = hash2 - Math.floor(hash2);
    lanes.push({
      u: t + (frac - 0.5) * 0.018,
      speed: 0.14 + frac * 0.22,
      offset: frac2,
      length: 0.12 + frac * 0.14,
      tone: i % 3 === 0 ? "amber" : "blue",
    });
  }
  return lanes;
}

function isLowPowerOrSmallViewport(): boolean {
  if (typeof window === "undefined") return true;
  if (window.innerWidth < 640) return true;
  if (typeof window.matchMedia === "function" && window.matchMedia("(max-width: 639px)").matches) {
    return true;
  }
  const nav = navigator as Navigator & { deviceMemory?: number };
  if (
    typeof nav.hardwareConcurrency === "number" &&
    nav.hardwareConcurrency > 0 &&
    nav.hardwareConcurrency <= 2
  ) {
    return true;
  }
  if (typeof nav.deviceMemory === "number" && nav.deviceMemory <= 2) {
    return true;
  }
  return false;
}

function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return true;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function LightCoveBackground() {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [useFallback, setUseFallback] = useState<boolean>(() => {
    return prefersReducedMotion() || isLowPowerOrSmallViewport();
  });

  useEffect(() => {
    const evaluateStaticMode = () => {
      setUseFallback(prefersReducedMotion() || isLowPowerOrSmallViewport());
    };
    evaluateStaticMode();

    const reducedMq =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(prefers-reduced-motion: reduce)")
        : null;
    reducedMq?.addEventListener?.("change", evaluateStaticMode);
    window.addEventListener("resize", evaluateStaticMode);

    return () => {
      reducedMq?.removeEventListener?.("change", evaluateStaticMode);
      window.removeEventListener("resize", evaluateStaticMode);
    };
  }, []);

  useEffect(() => {
    if (useFallback) return;

    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const lanes = buildLanes();
    let rafId = 0;
    let isTabVisible = typeof document !== "undefined" ? !document.hidden : true;
    let isInViewport = true;
    let isLightTheme =
      typeof document !== "undefined" &&
      document.documentElement.getAttribute("data-theme") === "light";
    let width = 0;
    let height = 0;
    let lastDrawTime = 0;
    let animTime = 0;

    const updateSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = container.clientWidth || window.innerWidth;
      height = container.clientHeight || window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    updateSize();

    const drawFrame = (dtSec: number) => {
      animTime += dtSec;
      ctx.clearRect(0, 0, width, height);

      // Subtle base backdrop fill
      ctx.fillStyle = isLightTheme ? "#F8FAFC" : "#000000";
      ctx.fillRect(0, 0, width, height);

      const cx = width * 0.5;
      const coveY = height * 0.6;
      const wallSpan = width * 0.62;
      const floorSpan = width * 1.65;

      // Ambient cove horizon glow (blue + warm amber)
      const blueGlow = ctx.createRadialGradient(
        cx - width * 0.08,
        coveY,
        10,
        cx - width * 0.08,
        coveY,
        width * 0.45
      );
      blueGlow.addColorStop(
        0,
        isLightTheme ? "rgba(37, 99, 235, 0.09)" : "rgba(59, 130, 246, 0.18)"
      );
      blueGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = blueGlow;
      ctx.fillRect(0, 0, width, height);

      const amberGlow = ctx.createRadialGradient(
        cx + width * 0.08,
        coveY + height * 0.04,
        10,
        cx + width * 0.08,
        coveY + height * 0.04,
        width * 0.4
      );
      amberGlow.addColorStop(
        0,
        isLightTheme ? "rgba(217, 119, 6, 0.07)" : "rgba(245, 158, 11, 0.12)"
      );
      amberGlow.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = amberGlow;
      ctx.fillRect(0, 0, width, height);

      ctx.lineCap = "round";

      const samplePoint = (lane: LaneSpec, t: number): [number, number] => {
        const wallX = cx + lane.u * wallSpan;
        const floorX = cx + lane.u * floorSpan;
        if (t <= 0.6) {
          const local = t / 0.6;
          return [wallX, local * (coveY - 24)];
        }
        if (t <= 0.72) {
          const local = (t - 0.6) / 0.12;
          const ease = local * local;
          const x = wallX + (floorX - wallX) * ease * 0.12;
          const y = coveY - 24 + local * 38;
          return [x, y];
        }
        const local = (t - 0.72) / 0.28;
        const x = wallX + (floorX - wallX) * (0.12 + local * 0.88);
        const y = coveY + 14 + local * (height - coveY - 14);
        return [x, y];
      };

      for (const lane of lanes) {
        const wallX = cx + lane.u * wallSpan;
        const floorX = cx + lane.u * floorSpan;

        // Base lane hairline
        ctx.beginPath();
        ctx.moveTo(wallX, 0);
        ctx.lineTo(wallX, coveY - 24);
        ctx.quadraticCurveTo(wallX, coveY + 8, wallX + (floorX - wallX) * 0.12, coveY + 14);
        ctx.lineTo(floorX, height);
        ctx.lineWidth = 1;
        ctx.strokeStyle =
          lane.tone === "blue"
            ? isLightTheme
              ? "rgba(37, 99, 235, 0.07)"
              : "rgba(59, 130, 246, 0.13)"
            : isLightTheme
              ? "rgba(217, 119, 6, 0.06)"
              : "rgba(245, 158, 11, 0.1)";
        ctx.stroke();

        // Moving pulse along the lane
        const head = (lane.offset + animTime * lane.speed) % 1;
        const tail = Math.max(0, head - lane.length);
        const [x0, y0] = samplePoint(lane, tail);
        const [x1, y1] = samplePoint(lane, head);

        const grad = ctx.createLinearGradient(x0, y0, x1, y1);
        const pulseRgb =
          lane.tone === "blue"
            ? isLightTheme
              ? "37, 99, 235"
              : "96, 165, 250"
            : isLightTheme
              ? "217, 119, 6"
              : "251, 191, 36";
        const peakAlpha = isLightTheme ? 0.22 : 0.48;
        grad.addColorStop(0, `rgba(${pulseRgb}, 0)`);
        grad.addColorStop(0.7, `rgba(${pulseRgb}, ${peakAlpha * 0.65})`);
        grad.addColorStop(1, `rgba(${pulseRgb}, ${peakAlpha})`);

        ctx.beginPath();
        const steps = 6;
        for (let s = 0; s <= steps; s += 1) {
          const st = tail + ((head - tail) * s) / steps;
          const [px, py] = samplePoint(lane, st);
          if (s === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.lineWidth = 1.6;
        ctx.strokeStyle = grad;
        ctx.stroke();
      }
    };

    const scheduleNext = () => {
      if (!isTabVisible || !isInViewport || rafId !== 0) return;
      rafId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const tick = (now: number) => {
      rafId = 0;
      if (!isTabVisible || !isInViewport) return;

      if (lastDrawTime === 0) {
        lastDrawTime = now;
        drawFrame(0.016);
      } else {
        const elapsed = now - lastDrawTime;
        if (elapsed >= FRAME_INTERVAL_MS) {
          lastDrawTime = now - (elapsed % FRAME_INTERVAL_MS);
          drawFrame(Math.min(0.1, elapsed / 1000));
        }
      }
      scheduleNext();
    };

    const onVisibilityChange = () => {
      isTabVisible = !document.hidden;
      if (isTabVisible && isInViewport) {
        lastDrawTime = 0;
        scheduleNext();
      } else {
        stopLoop();
      }
    };

    let intersectionObserver: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== "undefined") {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          const visible = entries.some((e) => e.isIntersecting);
          isInViewport = visible;
          if (visible && isTabVisible) {
            lastDrawTime = 0;
            scheduleNext();
          } else {
            stopLoop();
          }
        },
        { threshold: 0.01 }
      );
      intersectionObserver.observe(container);
    }

    let themeObserver: MutationObserver | null = null;
    if (typeof MutationObserver !== "undefined") {
      themeObserver = new MutationObserver(() => {
        isLightTheme = document.documentElement.getAttribute("data-theme") === "light";
      });
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["data-theme"],
      });
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("resize", updateSize);
    scheduleNext();

    return () => {
      stopLoop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("resize", updateSize);
      intersectionObserver?.disconnect();
      themeObserver?.disconnect();
    };
  }, [useFallback]);

  if (useFallback) {
    return (
      <div
        aria-hidden="true"
        data-testid="light-cove-fallback"
        className="cs-cove-fallback pointer-events-none fixed inset-0 z-0"
      />
    );
  }

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      data-testid="light-cove-canvas-wrap"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
    >
      <canvas ref={canvasRef} className="block h-full w-full" />
    </div>
  );
}
