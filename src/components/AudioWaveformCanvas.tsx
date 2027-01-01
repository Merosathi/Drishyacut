import { useEffect, useRef } from "react";

export type WaveformTone = "blue" | "green" | "teal" | "indigo";

const TONE_COLORS: Record<
  WaveformTone,
  { top: string; mid: string; stroke: string; axis: string }
> = {
  blue: {
    top: "rgba(95,179,232,0.34)",
    mid: "rgba(95,179,232,0.88)",
    stroke: "rgba(130,200,242,0.45)",
    axis: "rgba(191,226,248,0.28)",
  },
  green: {
    top: "rgba(66,214,155,0.32)",
    mid: "rgba(66,214,155,0.86)",
    stroke: "rgba(110,228,180,0.42)",
    axis: "rgba(187,247,208,0.26)",
  },
  teal: {
    top: "rgba(76,195,199,0.32)",
    mid: "rgba(76,195,199,0.86)",
    stroke: "rgba(120,214,217,0.42)",
    axis: "rgba(204,240,242,0.26)",
  },
  indigo: {
    top: "rgba(142,162,245,0.32)",
    mid: "rgba(142,162,245,0.86)",
    stroke: "rgba(173,189,250,0.42)",
    axis: "rgba(224,231,255,0.26)",
  },
};

interface AudioWaveformCanvasProps {
  waveform: number[];
  waveformR?: number[];
  widthPx: number;
  heightPx: number;
  volume?: number;
  muted?: boolean;
  progress?: number; // 0..1 optional playback highlight
  variant?: "timeline" | "inline" | "featured";
  tone?: WaveformTone;
}

/**
 * Crisp high-DPI filled symmetric waveform renderer inspired by broadcast NLEs.
 * Supports multi-lane color coding (A1 steel-blue, A2 emerald, A3 aqua-teal, A4+ indigo).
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
  tone = "blue",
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
    const maxAmp = h * (variant === "timeline" ? 0.41 : variant === "featured" ? 0.42 : 0.4);
    const palette = TONE_COLORS[tone] || TONE_COLORS.blue;

    // Resample smoothly into evenly spaced envelope points
    const pointCount = Math.max(24, Math.min(w, variant === "inline" ? 96 : Math.round(w / 2.2)));
    const xs: number[] = new Array(pointCount);
    const amps: number[] = new Array(pointCount);
    for (let i = 0; i < pointCount; i++) {
      const t = i / Math.max(1, pointCount - 1);
      const pos = t * (n - 1);
      const i0 = Math.floor(pos);
      const i1 = Math.min(n - 1, i0 + 1);
      const frac = pos - i0;
      const smoothFrac = frac * frac * (3 - 2 * frac);
      const val = (src[i0] * (1 - smoothFrac) + src[i1] * smoothFrac) * volScale;
      xs[i] = t * w;
      amps[i] = Math.max(1.0, Math.min(maxAmp, val * maxAmp));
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
        g.addColorStop(0, "rgba(148,163,184,0.18)");
        g.addColorStop(0.5, "rgba(148,163,184,0.34)");
        g.addColorStop(1, "rgba(148,163,184,0.18)");
      } else if (volume > 115 && variant === "timeline") {
        g.addColorStop(0, "rgba(235,179,80,0.36)");
        g.addColorStop(0.5, "rgba(235,179,80,0.88)");
        g.addColorStop(1, "rgba(235,179,80,0.36)");
      } else if (variant === "inline" && !active) {
        g.addColorStop(0, "rgba(120,134,158,0.22)");
        g.addColorStop(0.5, "rgba(148,163,184,0.48)");
        g.addColorStop(1, "rgba(120,134,158,0.22)");
      } else {
        g.addColorStop(0, palette.top);
        g.addColorStop(0.5, palette.mid);
        g.addColorStop(1, palette.top);
      }
      return g;
    };

    drawWavePath();
    ctx.fillStyle = makeGradient(typeof progress !== "number");
    ctx.fill();

    if (!muted) {
      ctx.strokeStyle =
        volume > 115 && variant === "timeline"
          ? "rgba(245,208,125,0.45)"
          : variant === "inline" && typeof progress === "number"
          ? "rgba(148,163,184,0.2)"
          : palette.stroke;
      ctx.lineWidth = variant === "timeline" ? 0.85 : 0.7;
      ctx.stroke();
    }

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

    ctx.fillStyle = muted ? "rgba(255,255,255,0.06)" : palette.axis;
    ctx.fillRect(0, Math.round(cy), w, 1);
  }, [waveform, waveformR, widthPx, heightPx, volume, muted, progress, variant, tone]);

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
