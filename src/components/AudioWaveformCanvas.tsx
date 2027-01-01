import { useEffect, useRef } from "react";

interface AudioWaveformCanvasProps {
  waveform: number[];
  waveformR?: number[];
  widthPx: number;
  heightPx: number;
  volume?: number;
  muted?: boolean;
  progress?: number; // 0..1 optional playback highlight
  variant?: "timeline" | "inline" | "featured";
}

/**
 * Smooth high-DPI filled symmetric waveform renderer.
 * Uses quadratic spline interpolation + soft teal-cyan gradient
 * so audio clips stay silky-smooth at every zoom level (12–600 px/s).
 */
export function AudioWaveformCanvas({
  waveform,
  waveformR,
  widthPx,
  heightPx,
  volume = 100,
  muted = false,
  progress,
  variant = "timeline",
}: AudioWaveformCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = Math.max(24, Math.min(4096, Math.round(widthPx)));
    const h = Math.max(16, Math.round(heightPx));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    const src =
      waveform && waveform.length > 0
        ? waveform.map((v, i) =>
            waveformR && waveformR[i] !== undefined ? (v + waveformR[i]) * 0.5 : v
          )
        : [0.18, 0.34, 0.52, 0.44, 0.65, 0.48, 0.3, 0.58, 0.4, 0.25, 0.36, 0.2];

    const n = src.length;
    const volScale = Math.max(0.08, Math.min(1.45, volume / 100));
    const cy = h / 2;
    const maxAmp = h * (variant === "timeline" ? 0.43 : variant === "featured" ? 0.44 : 0.42);

    // Resample smoothly into evenly spaced envelope points
    const pointCount = Math.max(24, Math.min(w, variant === "inline" ? 96 : Math.round(w / 2.5)));
    const xs: number[] = new Array(pointCount);
    const amps: number[] = new Array(pointCount);
    for (let i = 0; i < pointCount; i++) {
      const t = i / Math.max(1, pointCount - 1);
      const pos = t * (n - 1);
      const i0 = Math.floor(pos);
      const i1 = Math.min(n - 1, i0 + 1);
      const frac = pos - i0;
      const smoothFrac = frac * frac * (3 - 2 * frac); // smoothstep
      const val = (src[i0] * (1 - smoothFrac) + src[i1] * smoothFrac) * volScale;
      xs[i] = t * w;
      amps[i] = Math.max(1.2, Math.min(maxAmp, val * maxAmp));
    }

    const drawWavePath = () => {
      ctx.beginPath();
      ctx.moveTo(xs[0], cy - amps[0]);
      for (let i = 0; i < pointCount - 1; i++) {
        const mx = (xs[i] + xs[i + 1]) / 2;
        const myTop = cy - (amps[i] + amps[i + 1]) / 2;
        ctx.quadraticCurveTo(xs[i], cy - amps[i], mx, myTop);
      }
      ctx.lineTo(xs[pointCount - 1], cy - amps[pointCount - 1]);
      ctx.lineTo(xs[pointCount - 1], cy + amps[pointCount - 1]);
      for (let i = pointCount - 2; i >= 0; i--) {
        const mx = (xs[i] + xs[i + 1]) / 2;
        const myBot = cy + (amps[i] + amps[i + 1]) / 2;
        ctx.quadraticCurveTo(xs[i + 1], cy + amps[i + 1], mx, myBot);
      }
      ctx.lineTo(xs[0], cy + amps[0]);
      ctx.closePath();
    };

    const makeGradient = (active: boolean) => {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      if (muted) {
        g.addColorStop(0, "rgba(148,163,184,0.22)");
        g.addColorStop(0.5, "rgba(148,163,184,0.40)");
        g.addColorStop(1, "rgba(148,163,184,0.22)");
      } else if (volume > 105 && variant === "timeline") {
        g.addColorStop(0, "rgba(251,191,36,0.35)");
        g.addColorStop(0.5, "rgba(245,158,11,0.92)");
        g.addColorStop(1, "rgba(251,191,36,0.35)");
      } else if (variant === "inline" && !active) {
        g.addColorStop(0, "rgba(100,116,139,0.28)");
        g.addColorStop(0.5, "rgba(148,163,184,0.58)");
        g.addColorStop(1, "rgba(100,116,139,0.28)");
      } else {
        g.addColorStop(0, "rgba(56,189,248,0.28)");
        g.addColorStop(0.5, "rgba(34,211,238,0.92)");
        g.addColorStop(1, "rgba(6,182,212,0.28)");
      }
      return g;
    };

    // Base smooth filled wave
    drawWavePath();
    ctx.fillStyle = makeGradient(typeof progress !== "number");
    ctx.fill();

    // Subtle crisp edge glow
    if (!muted) {
      ctx.strokeStyle =
        volume > 105 && variant === "timeline"
          ? "rgba(253,224,71,0.55)"
          : variant === "inline" && typeof progress === "number"
          ? "rgba(148,163,184,0.25)"
          : "rgba(125,211,252,0.55)";
      ctx.lineWidth = variant === "timeline" ? 1 : 0.75;
      ctx.stroke();
    }

    // Active playback progress overlay (for library mini-player & rows)
    if (typeof progress === "number" && progress > 0 && !muted) {
      const px = Math.max(0, Math.min(w, w * progress));
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, px, h);
      ctx.clip();
      drawWavePath();
      ctx.fillStyle = makeGradient(true);
      ctx.fill();
      ctx.restore();
    }

    // Delicate center axis sheen
    ctx.fillStyle = muted ? "rgba(255,255,255,0.08)" : "rgba(224,242,254,0.28)";
    ctx.fillRect(0, Math.round(cy), w, 1);
  }, [waveform, waveformR, widthPx, heightPx, volume, muted, progress, variant]);

  return (
    <canvas
      ref={canvasRef}
      className={
        variant === "timeline"
          ? "absolute inset-0 w-full h-full pointer-events-none"
          : "w-full h-full block pointer-events-none"
      }
    />
  );
}
