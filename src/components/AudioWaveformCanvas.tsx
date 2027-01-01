import { useEffect, useRef, useState } from "react";
import {
  getCachedSpectral,
  getCachedStereoPCM,
  loadSpectralForUrl,
  loadStereoPCMForUrl,
  SpectralData,
  StereoWaveformPCM,
} from "../utils/audioBufferOps";

export type WaveformTone = "blue" | "green" | "teal" | "indigo";
export type AudioLayerViewMode = "waveform" | "spectral";

export interface AudioSelectionRange {
  startFrac: number;
  endFrac: number;
}

/** Audition-inspired crisp stereo waveform channel colors per lane (A1 = exact steel-blue #6ea2d4) */
const STEREO_TONES: Record<
  WaveformTone,
  {
    wave: string;
    waveMuted: string;
    waveSel: string;
    selBg: string;
    inlineTop: string;
    inlineMid: string;
    badgeText: string;
  }
> = {
  blue: {
    wave: "#6ea2d4",
    waveMuted: "rgba(110,162,212,0.34)",
    waveSel: "#1b334c",
    selBg: "#dceaf7",
    inlineTop: "rgba(110,162,212,0.28)",
    inlineMid: "rgba(110,162,212,0.86)",
    badgeText: "#b5cde6",
  },
  green: {
    wave: "#65b89a",
    waveMuted: "rgba(101,184,154,0.34)",
    waveSel: "#14382c",
    selBg: "#d5eee5",
    inlineTop: "rgba(101,184,154,0.28)",
    inlineMid: "rgba(101,184,154,0.86)",
    badgeText: "#b3e0cf",
  },
  teal: {
    wave: "#63b3c2",
    waveMuted: "rgba(99,179,194,0.34)",
    waveSel: "#133238",
    selBg: "#d6eaee",
    inlineTop: "rgba(99,179,194,0.28)",
    inlineMid: "rgba(99,179,194,0.86)",
    badgeText: "#b4dde5",
  },
  indigo: {
    wave: "#8e98d8",
    waveMuted: "rgba(142,152,216,0.34)",
    waveSel: "#1e2347",
    selBg: "#dfe2f5",
    inlineTop: "rgba(142,152,216,0.28)",
    inlineMid: "rgba(142,152,216,0.86)",
    badgeText: "#c8cef0",
  },
};

/** Authentic Adobe Audition 1.5 spectral heat palette (0..1 -> [r, g, b]) */
export function auditionHeatColor(v: number): [number, number, number] {
  const x = Math.max(0, Math.min(1, v));
  if (x < 0.22) {
    const t = x / 0.22;
    return [Math.round(6 + t * 24), Math.round(7 + t * 12), Math.round(16 + t * 62)];
  }
  if (x < 0.48) {
    const t = (x - 0.22) / 0.26;
    return [Math.round(30 + t * 118), Math.round(19 + t * 10), Math.round(78 + t * 44)];
  }
  if (x < 0.72) {
    const t = (x - 0.48) / 0.24;
    return [Math.round(148 + t * 92), Math.round(29 + t * 72), Math.round(122 - t * 88)];
  }
  if (x < 0.9) {
    const t = (x - 0.72) / 0.18;
    return [Math.round(240 + t * 15), Math.round(101 + t * 120), Math.round(34 + t * 18)];
  }
  const t = (x - 0.9) / 0.1;
  return [255, Math.round(221 + t * 34), Math.round(52 + t * 195)];
}

interface AudioWaveformCanvasProps {
  waveform: number[];
  waveformR?: number[];
  widthPx: number;
  heightPx: number;
  volume?: number;
  muted?: boolean;
  progress?: number;
  variant?: "timeline" | "inline" | "featured";
  tone?: WaveformTone;
  selected?: boolean;
  viewMode?: AudioLayerViewMode;
  audioUrl?: string;
  trimStartSec?: number;
  durationSec?: number;
  sourceDurationSec?: number;
  selectionRange?: AudioSelectionRange | null;
  previewGainDb?: number;
  topOffsetPx?: number;
}

/**
 * Dual-mode audio visualizer:
 * - "waveform" (timeline): Adobe Audition-style stacked Stereo L / R frame (#080b12 bg,
 *   centered bidirectional steel-blue peaks, subtle -6/-12/-24 dB guides, [L]/[R] badges,
 *   inverted icy selection highlight, and live zoomable PCM peaks).
 * - "spectral" (timeline): Adobe Audition 1.5 spectral frequency/pitch heatmap + vocal contour.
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
  viewMode = "waveform",
  audioUrl,
  trimStartSec = 0,
  durationSec = 0,
  sourceDurationSec = 0,
  selectionRange = null,
  previewGainDb = 0,
  topOffsetPx = 0,
}: AudioWaveformCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [pcm, setPcm] = useState<StereoWaveformPCM | null>(() =>
    variant === "timeline" && audioUrl ? getCachedStereoPCM(audioUrl) ?? null : null
  );

  const [spectral, setSpectral] = useState<SpectralData | null>(() =>
    viewMode === "spectral" && audioUrl ? getCachedSpectral(audioUrl) ?? null : null
  );

  // Lazy-decode stereo PCM once per URL so timeline L/R waveforms stay ultra-crisp when zoomed
  useEffect(() => {
    if (variant !== "timeline" || viewMode !== "waveform" || !audioUrl) return;
    const cached = getCachedStereoPCM(audioUrl);
    if (cached) {
      setPcm(cached);
      return;
    }
    let alive = true;
    loadStereoPCMForUrl(audioUrl).then((data) => {
      if (alive && data) setPcm(data);
    });
    return () => {
      alive = false;
    };
  }, [variant, viewMode, audioUrl]);

  // Lazy-decode FFT spectral pitch data only when Pitch/Spectral view is active
  useEffect(() => {
    if (viewMode !== "spectral" || !audioUrl) return;
    const cached = getCachedSpectral(audioUrl);
    if (cached) {
      setSpectral(cached);
      return;
    }
    let alive = true;
    loadSpectralForUrl(audioUrl).then((data) => {
      if (alive && data) setSpectral(data);
    });
    return () => {
      alive = false;
    };
  }, [viewMode, audioUrl]);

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

    // ── MODE 1: Adobe Audition 1.5 Spectral Pitch Heatmap on Timeline ──
    if (viewMode === "spectral" && variant === "timeline") {
      ctx.fillStyle = "#060811";
      ctx.fillRect(0, 0, w, h);

      const yStart = Math.max(0, Math.min(h - 12, topOffsetPx));
      const areaH = h - yStart;

      if (spectral && spectral.columns > 0 && spectral.rows > 0) {
        const srcDur = Math.max(0.1, sourceDurationSec || spectral.duration || durationSec || 1);
        const startFrac = Math.max(0, Math.min(0.99, trimStartSec / srcDur));
        const spanFrac = Math.max(0.01, Math.min(1 - startFrac, (durationSec || srcDur) / srcDur));
        const startCol = Math.floor(startFrac * spectral.columns);
        const endCol = Math.max(
          startCol + 1,
          Math.min(spectral.columns, Math.ceil((startFrac + spanFrac) * spectral.columns))
        );
        const visibleCols = Math.max(1, endCol - startCol);

        const off = document.createElement("canvas");
        off.width = visibleCols;
        off.height = spectral.rows;
        const octx = off.getContext("2d");
        if (octx) {
          const img = octx.createImageData(visibleCols, spectral.rows);
          const volBoost = Math.max(0.25, Math.min(1.4, volume / 100));
          for (let x = 0; x < visibleCols; x++) {
            const col = startCol + x;
            const base = col * spectral.rows;
            for (let r = 0; r < spectral.rows; r++) {
              const raw = spectral.bins[base + r] * (muted ? 0.35 : volBoost);
              const [cr, cg, cb] = auditionHeatColor(raw);
              const py = spectral.rows - 1 - r;
              const idx = (py * visibleCols + x) * 4;
              img.data[idx] = cr;
              img.data[idx + 1] = cg;
              img.data[idx + 2] = cb;
              img.data[idx + 3] = 255;
            }
          }
          octx.putImageData(img, 0, 0);
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(off, 0, yStart, w, areaH);
        }

        // Subtle horizontal pitch gridlines
        ctx.strokeStyle = "rgba(255,255,255,0.1)";
        ctx.lineWidth = 0.75;
        for (const frac of [0.28, 0.54, 0.78]) {
          const y = Math.round(yStart + areaH * (1 - frac)) + 0.5;
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
          ctx.stroke();
        }

        // Glowing vocal pitch contour trace
        ctx.strokeStyle = muted ? "rgba(148,163,184,0.45)" : "rgba(103,232,249,0.85)";
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        let started = false;
        for (let x = 0; x < visibleCols; x++) {
          const p = spectral.pitchContour[startCol + x];
          if (p < 0) {
            started = false;
            continue;
          }
          const px = (x / Math.max(1, visibleCols - 1)) * w;
          const py = yStart + areaH * (1 - p);
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
        }
        ctx.stroke();
      } else {
        const src =
          waveform && waveform.length > 0
            ? waveform
            : [0.2, 0.4, 0.55, 0.35, 0.6, 0.45, 0.3];
        const barW = Math.max(1, w / Math.max(1, src.length));
        for (let i = 0; i < src.length; i++) {
          const val = Math.max(0.05, Math.min(1, src[i] * (volume / 100)));
          const [cr, cg, cb] = auditionHeatColor(val);
          ctx.fillStyle = `rgb(${cr},${cg},${cb})`;
          const bh = Math.max(2, val * areaH * 0.9);
          ctx.fillRect(i * barW, yStart + areaH - bh, barW + 0.5, bh);
        }
      }

      // Selection overlay in spectral mode
      if (selectionRange && selectionRange.endFrac > selectionRange.startFrac) {
        const sx1 = Math.max(0, selectionRange.startFrac * w);
        const sx2 = Math.min(w, selectionRange.endFrac * w);
        ctx.fillStyle = "rgba(220,234,247,0.22)";
        ctx.fillRect(sx1, yStart, Math.max(1, sx2 - sx1), areaH);
        ctx.fillStyle = "#3ea6ff";
        ctx.fillRect(sx1, yStart, 1.5, areaH);
        ctx.fillRect(Math.max(0, sx2 - 1.5), yStart, 1.5, areaH);
      }
      return;
    }

    const palette = STEREO_TONES[tone] || STEREO_TONES.blue;
    const volScale = Math.max(0.06, Math.min(1.6, volume / 100));
    const previewMult = Math.pow(10, previewGainDb / 20);

    // ── MODE 2: Stacked Stereo L / R Audition Frame on Timeline (matches Screenshot 2) ──
    if (variant === "timeline") {
      const yStart = Math.max(0, Math.min(h - 16, topOffsetPx));
      const areaH = Math.max(16, h - yStart);
      const halfH = areaH / 2;

      // Deep dark studio frame background
      ctx.fillStyle = "#080b12";
      ctx.fillRect(0, 0, w, h);

      // Compute selection band pixel bounds
      const hasSel =
        Boolean(selectionRange) &&
        selectionRange !== null &&
        selectionRange.endFrac > selectionRange.startFrac + 0.0005;
      const selX1 = hasSel && selectionRange ? Math.max(0, selectionRange.startFrac * w) : -1;
      const selX2 = hasSel && selectionRange ? Math.min(w, selectionRange.endFrac * w) : -1;

      if (hasSel && selX2 > selX1) {
        ctx.fillStyle = palette.selBg;
        ctx.fillRect(selX1, yStart, selX2 - selX1, areaH);
      }

      // Subtle dB reference guide lines (-6 dB, -12 dB, -24 dB) inside L & R rows
      const cyL = yStart + halfH * 0.5;
      const cyR = yStart + halfH * 1.5;
      const maxAmp = halfH * 0.44;

      if (areaH >= 48) {
        for (const db of [-6, -12, -24]) {
          const lin = Math.pow(10, db / 20);
          const off = lin * maxAmp;
          ctx.strokeStyle = "rgba(148,163,184,0.09)";
          ctx.lineWidth = 0.75;
          [cyL, cyR].forEach((cy) => {
            ctx.beginPath();
            ctx.moveTo(0, Math.round(cy - off) + 0.5);
            ctx.lineTo(w, Math.round(cy - off) + 0.5);
            ctx.moveTo(0, Math.round(cy + off) + 0.5);
            ctx.lineTo(w, Math.round(cy + off) + 0.5);
            ctx.stroke();
          });
        }
      }

      // Center horizontal divider separating L and R channels
      ctx.strokeStyle = "rgba(110,136,166,0.32)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, Math.round(yStart + halfH) + 0.5);
      ctx.lineTo(w, Math.round(yStart + halfH) + 0.5);
      ctx.stroke();

      const drawZeroAxis = (cy: number) => {
        ctx.strokeStyle = "rgba(148,175,204,0.22)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, Math.round(cy) + 0.5);
        ctx.lineTo(w, Math.round(cy) + 0.5);
        ctx.stroke();
      };

      const drawChannelBadge = (cy: number, label: "L" | "R") => {
        if (halfH < 18 || w < 44) return;
        const bx = 5;
        const by = Math.round(cy - maxAmp + 1.5);
        const bw = 14;
        const bh = 12;
        ctx.fillStyle = "rgba(12,18,30,0.86)";
        ctx.fillRect(bx, by, bw, bh);
        ctx.strokeStyle = "rgba(74,98,128,0.8)";
        ctx.lineWidth = 0.75;
        ctx.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
        ctx.fillStyle = palette.badgeText;
        ctx.font = "bold 8px ui-monospace, monospace";
        ctx.fillText(label, bx + 4.5, by + 8.8);
      };

      const drawPCMChannel = (data: Float32Array, cy: number, label: "L" | "R") => {
        drawZeroAxis(cy);
        if (!pcm) return;
        const sr = pcm.sampleRate;
        const viewStartSec = Math.max(0, trimStartSec);
        const clipSpanSec = Math.max(0.05, durationSec || pcm.duration);

        for (let x = 0; x < w; x++) {
          const t0 = viewStartSec + (x / w) * clipSpanSec;
          const t1 = viewStartSec + ((x + 1) / w) * clipSpanSec;
          const s0 = Math.max(0, Math.floor(t0 * sr));
          const s1 = Math.min(data.length, Math.max(s0 + 1, Math.ceil(t1 * sr)));
          const stride = Math.max(1, Math.floor((s1 - s0) / 36));

          let minV = 0;
          let maxV = 0;
          for (let i = s0; i < s1; i += stride) {
            const val = data[i];
            if (val < minV) minV = val;
            if (val > maxV) maxV = val;
          }

          const inSel = hasSel && x >= selX1 && x <= selX2;
          const gain = volScale * (inSel || (!hasSel && Math.abs(previewGainDb) >= 0.1) ? previewMult : 1);
          const rawMax = maxV * gain;
          const rawMin = minV * gain;
          const clipped = !muted && (rawMax > 0.98 || rawMin < -0.98);
          const clampedMax = Math.max(-1, Math.min(1, rawMax));
          const clampedMin = Math.max(-1, Math.min(1, rawMin));

          const top = cy - clampedMax * maxAmp;
          const bot = cy - clampedMin * maxAmp;
          const barH = Math.max(1.1, bot - top);

          ctx.fillStyle = muted
            ? palette.waveMuted
            : inSel
            ? palette.waveSel
            : palette.wave;
          ctx.fillRect(x, top, 1, barH);

          if (clipped && halfH >= 20) {
            ctx.fillStyle = "#ef4444";
            if (rawMax > 0.98) ctx.fillRect(x, cy - maxAmp - 1, 1, 1.8);
            if (rawMin < -0.98) ctx.fillRect(x, cy + maxAmp - 0.8, 1, 1.8);
          }
        }

        drawChannelBadge(cy, label);
      };

      const drawFallbackChannel = (
        arr: number[],
        cy: number,
        label: "L" | "R"
      ) => {
        drawZeroAxis(cy);
        const n = arr.length;
        for (let x = 0; x < w; x++) {
          const t = x / Math.max(1, w - 1);
          const pos = t * (n - 1);
          const i0 = Math.floor(pos);
          const i1 = Math.min(n - 1, i0 + 1);
          const frac = pos - i0;
          const inSel = hasSel && x >= selX1 && x <= selX2;
          const gain = volScale * (inSel || (!hasSel && Math.abs(previewGainDb) >= 0.1) ? previewMult : 1);
          const val = (arr[i0] * (1 - frac) + arr[i1] * frac) * gain;
          const clamped = Math.max(0.015, Math.min(1, val));
          const amp = clamped * maxAmp;

          ctx.fillStyle = muted
            ? palette.waveMuted
            : inSel
            ? palette.waveSel
            : palette.wave;
          ctx.fillRect(x, cy - amp, 1, Math.max(1.2, amp * 2));
        }
        drawChannelBadge(cy, label);
      };

      if (pcm && pcm.left.length > 0) {
        drawPCMChannel(pcm.left, cyL, "L");
        drawPCMChannel(pcm.right, cyR, "R");
      } else {
        const fbL =
          waveform && waveform.length > 0
            ? waveform
            : [0.16, 0.34, 0.52, 0.44, 0.65, 0.48, 0.3, 0.58, 0.4, 0.25, 0.36, 0.2];
        const fbR = waveformR && waveformR.length > 0 ? waveformR : fbL;
        drawFallbackChannel(fbL, cyL, "L");
        drawFallbackChannel(fbR, cyR, "R");
      }

      // Crisp selection boundary edge markers
      if (hasSel && selX2 > selX1) {
        ctx.fillStyle = "#3ea6ff";
        ctx.fillRect(selX1, yStart, 1.5, areaH);
        ctx.fillRect(Math.max(0, selX2 - 1.5), yStart, 1.5, areaH);
      }

      // Subtle right-edge dB markers inside the audio clip frame when tall enough
      if (areaH >= 64 && w >= 120) {
        ctx.fillStyle = hasSel && selX2 > w - 26 ? "rgba(27,51,76,0.65)" : "rgba(148,163,184,0.42)";
        ctx.font = "7.5px ui-monospace, monospace";
        ctx.textAlign = "right";
        ctx.fillText("0", w - 3, yStart + 9);
        ctx.fillText("-12", w - 3, Math.round(cyL) - 2);
        ctx.fillText("0", w - 3, Math.round(yStart + halfH) + 8);
        ctx.textAlign = "left";
      }
      return;
    }

    // ── MODE 3: Inline / Featured symmetric waveform for Sidebar & Sound Library ──
    const src =
      waveform && waveform.length > 0
        ? waveform.map((v, i) =>
            waveformR && waveformR[i] !== undefined ? (v + waveformR[i]) * 0.5 : v
          )
        : [0.18, 0.34, 0.52, 0.44, 0.65, 0.48, 0.3, 0.58, 0.4, 0.25, 0.36, 0.2];
    const n = src.length;
    const cy = h / 2;
    const maxAmp = h * (variant === "featured" ? 0.42 : 0.39);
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

    const g = ctx.createLinearGradient(0, 0, 0, h);
    if (muted) {
      g.addColorStop(0, "rgba(148,163,184,0.18)");
      g.addColorStop(0.5, "rgba(148,163,184,0.34)");
      g.addColorStop(1, "rgba(148,163,184,0.18)");
    } else {
      g.addColorStop(0, palette.inlineTop);
      g.addColorStop(0.5, palette.inlineMid);
      g.addColorStop(1, palette.inlineTop);
    }

    drawWavePath();
    ctx.fillStyle = g;
    ctx.fill();

    if (typeof progress === "number" && progress > 0 && !muted) {
      const px = Math.max(0, Math.min(w, w * progress));
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, px, h);
      ctx.clip();
      drawWavePath();
      ctx.fillStyle = "#8ab7e2";
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = muted ? "rgba(255,255,255,0.06)" : "rgba(148,178,208,0.22)";
    ctx.fillRect(0, Math.round(cy), w, 1);
  }, [
    waveform,
    waveformR,
    widthPx,
    heightPx,
    volume,
    muted,
    progress,
    variant,
    tone,
    viewMode,
    pcm,
    spectral,
    trimStartSec,
    durationSec,
    sourceDurationSec,
    selectionRange,
    previewGainDb,
    topOffsetPx,
  ]);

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
