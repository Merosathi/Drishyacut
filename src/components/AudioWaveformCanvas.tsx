import { useEffect, useRef } from "react";

interface AudioWaveformCanvasProps {
  waveform: number[];
  waveformR?: number[];
  widthPx: number;
  heightPx: number;
  volume: number;
  muted?: boolean;
}

/**
 * High-DPI HTML5 Canvas waveform renderer for timeline audio clips.
 * Stays crystal-clear at extreme zoom levels (up to 600 px/s) with stereo L/R channels
 * in Adobe Audition's signature mint-emerald palette.
 */
export function AudioWaveformCanvas({
  waveform,
  waveformR,
  widthPx,
  heightPx,
  volume,
  muted,
}: AudioWaveformCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const w = Math.max(24, Math.min(4096, Math.round(widthPx)));
    const h = Math.max(20, Math.round(heightPx));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, w, h);

    if (!waveform || waveform.length === 0) return;

    const volScale = Math.max(0.05, Math.min(1.6, (volume ?? 100) / 100));
    const color = muted ? "rgba(148,163,184,0.35)" : volume > 100 ? "#f59e0b" : "#2ee6a6";
    const showStereo = Boolean(waveformR && waveformR.length > 0 && h >= 44);

    const drawChannel = (data: number[], cy: number, maxAmp: number) => {
      // Zero-crossing line
      ctx.fillStyle = "rgba(255,255,255,0.12)";
      ctx.fillRect(0, cy, w, 1);

      ctx.fillStyle = color;
      const step = w > 240 ? 2 : 2;
      const n = data.length;
      for (let x = 0; x < w; x += step) {
        const pos = (x / Math.max(1, w - 1)) * (n - 1);
        const i0 = Math.floor(pos);
        const i1 = Math.min(n - 1, i0 + 1);
        const frac = pos - i0;
        const amp = (data[i0] * (1 - frac) + data[i1] * frac) * volScale;
        const barH = Math.max(1.5, Math.min(maxAmp, amp * maxAmp));
        ctx.fillRect(x, cy - barH, 1.35, barH * 2);
      }
    };

    if (showStereo && waveformR) {
      // Stereo divider
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fillRect(0, h / 2, w, 1);
      drawChannel(waveform, h * 0.26, h * 0.22);
      drawChannel(waveformR, h * 0.75, h * 0.22);
    } else {
      drawChannel(waveform, h / 2, h * 0.44);
    }
  }, [waveform, waveformR, widthPx, heightPx, volume, muted]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
}
