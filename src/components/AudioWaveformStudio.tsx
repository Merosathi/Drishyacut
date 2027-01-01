import { useCallback, useEffect, useRef, useState } from "react";
import {
  Check,
  Crop,
  Download,
  Loader2,
  Maximize2,
  Mic,
  Pause,
  Play,
  Redo2,
  Repeat,
  RotateCcw,
  Scissors,
  Sparkles,
  Square,
  TrendingDown,
  TrendingUp,
  Undo2,
  Volume2,
  VolumeX,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AudioTrackItem } from "../types/editor";
import { auditionHeatColor } from "./AudioWaveformCanvas";
import {
  applyGainDbToRange,
  applyPodcastChainToBuffer,
  cleanNoiseAndEchoBuffer,
  cropBufferToRange,
  decodeUrlToAudioBuffer,
  deleteRangeFromBuffer,
  encodeAudioBufferToWav,
  extractSpectralData,
  extractStereoPeaks,
  fadeRangeInBuffer,
  formatPreciseTime,
  normalizeBuffer,
  silenceRangeInBuffer,
  SpectralData,
} from "../utils/audioBufferOps";

interface AudioWaveformStudioProps {
  isOpen: boolean;
  track: AudioTrackItem | null;
  onClose: () => void;
  onSaveEditedTrack: (
    trackId: string,
    payload: {
      url: string;
      duration: number;
      sourceDuration: number;
      trimStart: number;
      waveform: number[];
      waveformR: number[];
    }
  ) => void;
}

const DB_TICKS = [0, -3, -6, -12, -18, -24, -36];
const FREQ_TICKS = ["10k", "5k", "2k", "1k", "500", "250", "80Hz"];

function linearToDb(v: number): number {
  if (v <= 0.0001) return -60;
  return Math.max(-60, Math.min(0, 20 * Math.log10(v)));
}

export function AudioWaveformStudio({
  isOpen,
  track,
  onClose,
  onSaveEditedTrack,
}: AudioWaveformStudioProps) {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [history, setHistory] = useState<AudioBuffer[]>([]);
  const [future, setFuture] = useState<AudioBuffer[]>([]);

  const [viewStart, setViewStart] = useState(0);
  const [viewEnd, setViewEnd] = useState(1);
  const [selStart, setSelStart] = useState<number | null>(null);
  const [selEnd, setSelEnd] = useState<number | null>(null);
  const [cursorTime, setCursorTime] = useState(0);

  const [isPlaying, setIsPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(false);
  const [pendingGainDb, setPendingGainDb] = useState(0);
  const [levels, setLevels] = useState<{ l: number; r: number }>({ l: -60, r: -60 });
  const [saving, setSaving] = useState(false);
  const [processingFx, setProcessingFx] = useState(false);
  const [statusNote, setStatusNote] = useState("");
  const [viewMode, setViewMode] = useState<"waveform" | "spectral" | "both">("both");
  const [spectralData, setSpectralData] = useState<SpectralData | null>(null);

  const overviewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rulerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const mainWrapRef = useRef<HTMLDivElement | null>(null);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const analyserLRef = useRef<AnalyserNode | null>(null);
  const analyserRRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number>(0);
  const playStartWallRef = useRef(0);
  const playStartOffsetRef = useRef(0);
  const playEndLimitRef = useRef(0);

  const duration = audioBuffer?.duration || 0;

  const stopPlayback = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.onended = null;
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceNodeRef.current = null;
    }
    setIsPlaying(false);
    setLevels({ l: -60, r: -60 });
  }, []);

  useEffect(() => {
    return () => {
      stopPlayback();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => undefined);
        audioCtxRef.current = null;
      }
    };
  }, [stopPlayback]);

  // Decode audio whenever opened on a track
  useEffect(() => {
    if (!isOpen || !track) {
      stopPlayback();
      return;
    }
    let cancelled = false;
    setLoading(true);
    setErrorMsg("");
    setStatusNote("");
    setHistory([]);
    setFuture([]);
    setSelStart(null);
    setSelEnd(null);
    setPendingGainDb(0);

    decodeUrlToAudioBuffer(track.url)
      .then((buf) => {
        if (cancelled) return;
        setAudioBuffer(buf);
        setViewStart(0);
        setViewEnd(Math.max(0.2, buf.duration));
        setCursorTime(0);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setErrorMsg(err instanceof Error ? err.message : "Could not decode audio file.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, track, stopPlayback]);

  // Compute Adobe Audition 1.5 FFT spectral pitch map whenever audioBuffer changes
  useEffect(() => {
    if (!audioBuffer || !isOpen) {
      setSpectralData(null);
      return;
    }
    const cols = Math.min(340, Math.max(140, Math.round(audioBuffer.duration * 18)));
    setSpectralData(extractSpectralData(audioBuffer, cols, 52));
  }, [audioBuffer, isOpen]);

  const normalizedSelection = useCallback((): { start: number; end: number } | null => {
    if (selStart === null || selEnd === null) return null;
    const s = Math.min(selStart, selEnd);
    const e = Math.max(selStart, selEnd);
    if (e - s < 0.015) return null;
    return { start: s, end: e };
  }, [selStart, selEnd]);

  const pushEditedBuffer = useCallback(
    (next: AudioBuffer, note: string) => {
      stopPlayback();
      if (audioBuffer) {
        setHistory((h) => [...h.slice(-14), audioBuffer]);
      }
      setFuture([]);
      setAudioBuffer(next);
      setViewStart((vs) => Math.max(0, Math.min(vs, Math.max(0, next.duration - 0.1))));
      setViewEnd((ve) => Math.min(next.duration, Math.max(ve, 0.2)));
      setCursorTime((ct) => Math.min(ct, next.duration));
      setStatusNote(note);
      setTimeout(() => setStatusNote(""), 2200);
    },
    [audioBuffer, stopPlayback]
  );

  const startPlayback = useCallback(
    (overrideOffset?: number) => {
      if (!audioBuffer) return;
      stopPlayback();

      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current) {
        audioCtxRef.current = new AudioCtor();
      }
      const ctx = audioCtxRef.current;
      if (ctx.state === "suspended") ctx.resume().catch(() => undefined);

      const sel = normalizedSelection();
      const startAt =
        overrideOffset !== undefined
          ? overrideOffset
          : sel
          ? sel.start
          : cursorTime >= audioBuffer.duration - 0.05
          ? 0
          : cursorTime;
      const endAt = sel ? sel.end : audioBuffer.duration;
      const playDur = Math.max(0.05, endAt - startAt);

      const src = ctx.createBufferSource();
      src.buffer = audioBuffer;

      const splitter = ctx.createChannelSplitter(2);
      const aL = ctx.createAnalyser();
      const aR = ctx.createAnalyser();
      aL.fftSize = 512;
      aR.fftSize = 512;
      analyserLRef.current = aL;
      analyserRRef.current = aR;

      src.connect(ctx.destination);
      src.connect(splitter);
      splitter.connect(aL, 0);
      splitter.connect(aR, audioBuffer.numberOfChannels > 1 ? 1 : 0);

      sourceNodeRef.current = src;
      playStartWallRef.current = performance.now();
      playStartOffsetRef.current = startAt;
      playEndLimitRef.current = endAt;
      setCursorTime(startAt);
      setIsPlaying(true);

      src.onended = () => {
        if (sourceNodeRef.current !== src) return;
        if (loopEnabled) {
          startPlayback(sel ? sel.start : 0);
        } else {
          stopPlayback();
          setCursorTime(endAt);
        }
      };

      src.start(0, startAt, playDur);

      const dataL = new Uint8Array(aL.frequencyBinCount);
      const dataR = new Uint8Array(aR.frequencyBinCount);
      const tick = () => {
        const elapsed = (performance.now() - playStartWallRef.current) / 1000;
        const pos = Math.min(playEndLimitRef.current, playStartOffsetRef.current + elapsed);
        setCursorTime(pos);

        aL.getByteTimeDomainData(dataL);
        aR.getByteTimeDomainData(dataR);
        let peakL = 0;
        let peakR = 0;
        for (let i = 0; i < dataL.length; i++) {
          const vl = Math.abs((dataL[i] - 128) / 128);
          const vr = Math.abs((dataR[i] - 128) / 128);
          if (vl > peakL) peakL = vl;
          if (vr > peakR) peakR = vr;
        }
        setLevels({ l: linearToDb(peakL), r: linearToDb(peakR) });
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    },
    [audioBuffer, stopPlayback, normalizedSelection, cursorTime, loopEnabled]
  );

  const togglePlay = useCallback(() => {
    if (isPlaying) stopPlayback();
    else startPlayback();
  }, [isPlaying, stopPlayback, startPlayback]);

  const zoomView = useCallback(
    (factor: number, centerSec?: number) => {
      if (!audioBuffer) return;
      const span = Math.max(0.05, viewEnd - viewStart);
      const nextSpan = Math.max(0.08, Math.min(audioBuffer.duration, span * factor));
      const anchor = centerSec !== undefined ? centerSec : (viewStart + viewEnd) / 2;
      const ratio = (anchor - viewStart) / span;
      let nextStart = anchor - nextSpan * ratio;
      let nextEnd = nextStart + nextSpan;
      if (nextStart < 0) {
        nextStart = 0;
        nextEnd = Math.min(audioBuffer.duration, nextSpan);
      }
      if (nextEnd > audioBuffer.duration) {
        nextEnd = audioBuffer.duration;
        nextStart = Math.max(0, nextEnd - nextSpan);
      }
      setViewStart(nextStart);
      setViewEnd(nextEnd);
    },
    [audioBuffer, viewStart, viewEnd]
  );

  const zoomToSelection = useCallback(() => {
    const sel = normalizedSelection();
    if (!sel || !audioBuffer) return;
    const pad = (sel.end - sel.start) * 0.08;
    setViewStart(Math.max(0, sel.start - pad));
    setViewEnd(Math.min(audioBuffer.duration, sel.end + pad));
  }, [normalizedSelection, audioBuffer]);

  const zoomFull = useCallback(() => {
    if (!audioBuffer) return;
    setViewStart(0);
    setViewEnd(audioBuffer.duration);
  }, [audioBuffer]);

  // Edit operations
  const handleApplyGain = () => {
    if (!audioBuffer || Math.abs(pendingGainDb) < 0.1) return;
    const sel = normalizedSelection();
    const s = sel ? sel.start : 0;
    const e = sel ? sel.end : audioBuffer.duration;
    const next = applyGainDbToRange(audioBuffer, pendingGainDb, s, e);
    pushEditedBuffer(next, `Applied ${pendingGainDb > 0 ? "+" : ""}${pendingGainDb.toFixed(1)} dB`);
    setPendingGainDb(0);
  };

  const handleSilence = () => {
    const sel = normalizedSelection();
    if (!audioBuffer || !sel) {
      setStatusNote("Drag on waveform to select a region first");
      return;
    }
    pushEditedBuffer(silenceRangeInBuffer(audioBuffer, sel.start, sel.end), "Silenced selected region");
  };

  const handleDeleteSelection = useCallback(() => {
    const sel = normalizedSelection();
    if (!audioBuffer || !sel) {
      setStatusNote("Drag on waveform to select a region to delete");
      return;
    }
    const next = deleteRangeFromBuffer(audioBuffer, sel.start, sel.end);
    setSelStart(null);
    setSelEnd(null);
    setViewStart(0);
    setViewEnd(next.duration);
    pushEditedBuffer(next, "Deleted selected audio");
  }, [audioBuffer, normalizedSelection, pushEditedBuffer]);

  const handleCrop = () => {
    const sel = normalizedSelection();
    if (!audioBuffer || !sel) {
      setStatusNote("Select a region to crop");
      return;
    }
    const next = cropBufferToRange(audioBuffer, sel.start, sel.end);
    setSelStart(null);
    setSelEnd(null);
    setViewStart(0);
    setViewEnd(next.duration);
    pushEditedBuffer(next, "Cropped to selection");
  };

  const handleFade = (dir: "in" | "out") => {
    if (!audioBuffer) return;
    const sel = normalizedSelection();
    const s = sel ? sel.start : dir === "in" ? 0 : Math.max(0, audioBuffer.duration - 1.5);
    const e = sel ? sel.end : dir === "in" ? Math.min(audioBuffer.duration, 1.5) : audioBuffer.duration;
    pushEditedBuffer(fadeRangeInBuffer(audioBuffer, s, e, dir), `Applied fade ${dir}`);
  };

  const handleNormalize = () => {
    if (!audioBuffer) return;
    pushEditedBuffer(normalizeBuffer(audioBuffer, -1), "Normalized peaks to -1.0 dB");
  };

  const handleCleanNoiseAndEcho = () => {
    if (!audioBuffer || processingFx) return;
    setProcessingFx(true);
    try {
      const cleaned = cleanNoiseAndEchoBuffer(audioBuffer, 0.85);
      pushEditedBuffer(cleaned, "Removed noise, hum & room echo (normalized -1.2 dB)");
    } finally {
      setProcessingFx(false);
    }
  };

  const handlePodcastPro = async () => {
    if (!audioBuffer || processingFx) return;
    setProcessingFx(true);
    try {
      const mastered = await applyPodcastChainToBuffer(audioBuffer, "studio");
      pushEditedBuffer(mastered, "Applied Podcast Studio mastering");
    } finally {
      setProcessingFx(false);
    }
  };

  const handleUndo = () => {
    if (history.length === 0 || !audioBuffer) return;
    stopPlayback();
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    setFuture((f) => [audioBuffer, ...f.slice(0, 14)]);
    setAudioBuffer(prev);
    setViewEnd(Math.min(prev.duration, Math.max(0.2, viewEnd)));
    setStatusNote("Undo");
  };

  const handleRedo = () => {
    if (future.length === 0 || !audioBuffer) return;
    stopPlayback();
    const next = future[0];
    setFuture((f) => f.slice(1));
    setHistory((h) => [...h.slice(-14), audioBuffer]);
    setAudioBuffer(next);
    setViewEnd(Math.min(next.duration, Math.max(0.2, viewEnd)));
    setStatusNote("Redo");
  };

  // Keyboard shortcuts inside studio
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "+" || e.key === "=") {
        e.preventDefault();
        zoomView(0.72);
      } else if (e.key === "-" || e.key === "_") {
        e.preventDefault();
        zoomView(1.38);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        handleDeleteSelection();
      } else if (e.key === "Escape") {
        e.preventDefault();
        if (selStart !== null) {
          setSelStart(null);
          setSelEnd(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, togglePlay, zoomView, handleDeleteSelection, selStart, onClose]);

  // Draw Overview Minimap Canvas
  useEffect(() => {
    if (!isOpen || !audioBuffer || !overviewCanvasRef.current) return;
    const canvas = overviewCanvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(300, Math.floor(rect.width));
    const h = Math.max(40, Math.floor(rect.height));
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = "#080a0d";
    ctx.fillRect(0, 0, w, h);

    const chL = audioBuffer.getChannelData(0);
    const chR = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : chL;
    const len = chL.length;
    const halfH = h / 2;

    const drawMiniChannel = (data: Float32Array, cy: number, maxAmp: number) => {
      ctx.fillStyle = "#6ca0d1";
      ctx.beginPath();
      for (let x = 0; x < w; x++) {
        const s = Math.floor((x / w) * len);
        const e = Math.min(len, Math.floor(((x + 1) / w) * len));
        const stride = Math.max(1, Math.floor((e - s) / 16));
        let peak = 0;
        for (let i = s; i < e; i += stride) {
          const v = Math.abs(data[i]);
          if (v > peak) peak = v;
        }
        const barH = Math.max(1, peak * maxAmp);
        ctx.fillRect(x, cy - barH, 1, barH * 2);
      }
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fillRect(0, cy, w, 1);
    };

    drawMiniChannel(chL, halfH * 0.5, halfH * 0.42);
    drawMiniChannel(chR, halfH * 1.5, halfH * 0.42);

    // Dim non-visible regions
    const dur = Math.max(0.01, audioBuffer.duration);
    const vx1 = (viewStart / dur) * w;
    const vx2 = (viewEnd / dur) * w;
    ctx.fillStyle = "rgba(0,0,0,0.62)";
    ctx.fillRect(0, 0, vx1, h);
    ctx.fillRect(vx2, 0, w - vx2, h);

    // Highlighted viewport box (like Audition)
    ctx.strokeStyle = "#cbd5e1";
    ctx.lineWidth = 1.5;
    ctx.strokeRect(vx1 + 0.5, 0.5, Math.max(6, vx2 - vx1 - 1), h - 1);
    ctx.fillStyle = "#e2e8f0";
    ctx.fillRect(vx1, 0, 3, h);
    ctx.fillRect(Math.max(vx1, vx2 - 3), 0, 3, h);

    // Playhead indicator
    const px = (cursorTime / dur) * w;
    ctx.fillStyle = "#ef4444";
    ctx.fillRect(px, 0, 1.5, h);
  }, [isOpen, audioBuffer, viewStart, viewEnd, cursorTime]);

  // Draw Time Ruler & Main Stereo Waveform Canvas (L + R with inverted Audition selection)
  useEffect(() => {
    if (!isOpen || !audioBuffer || !mainCanvasRef.current || !rulerCanvasRef.current) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    // Ruler
    const rCanvas = rulerCanvasRef.current;
    const rRect = rCanvas.getBoundingClientRect();
    const rw = Math.max(300, Math.floor(rRect.width));
    const rh = Math.max(22, Math.floor(rRect.height));
    rCanvas.width = rw * dpr;
    rCanvas.height = rh * dpr;
    const rCtx = rCanvas.getContext("2d");
    if (rCtx) {
      rCtx.scale(dpr, dpr);
      rCtx.fillStyle = "#111319";
      rCtx.fillRect(0, 0, rw, rh);
      rCtx.strokeStyle = "#252936";
      rCtx.beginPath();
      rCtx.moveTo(0, rh - 0.5);
      rCtx.lineTo(rw, rh - 0.5);
      rCtx.stroke();

      const span = Math.max(0.05, viewEnd - viewStart);
      const roughStep = span / 8;
      const steps = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60];
      const step = steps.find((s) => s >= roughStep) || 60;
      const firstTick = Math.ceil(viewStart / step) * step;

      rCtx.font = "10px ui-monospace, SFMono-Regular, monospace";
      rCtx.fillStyle = "#94a3b8";
      for (let t = firstTick; t <= viewEnd + 0.0001; t += step) {
        const x = ((t - viewStart) / span) * rw;
        rCtx.strokeStyle = "#3c4459";
        rCtx.beginPath();
        rCtx.moveTo(x, rh - 8);
        rCtx.lineTo(x, rh);
        rCtx.stroke();

        const mins = Math.floor(t / 60);
        const secs = t % 60;
        const label =
          step < 1
            ? `${mins}:${secs.toFixed(step <= 0.1 ? 2 : 1).padStart(step <= 0.1 ? 5 : 4, "0")}`
            : `${mins}:${String(Math.floor(secs)).padStart(2, "0")}`;
        rCtx.fillText(label, x + 3, 12);
      }
    }

    // Main Waveform
    const mCanvas = mainCanvasRef.current;
    const mRect = mCanvas.getBoundingClientRect();
    const w = Math.max(300, Math.floor(mRect.width));
    const h = Math.max(180, Math.floor(mRect.height));
    mCanvas.width = w * dpr;
    mCanvas.height = h * dpr;
    const ctx = mCanvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = "#080b12";
    ctx.fillRect(0, 0, w, h);

    const span = Math.max(0.05, viewEnd - viewStart);
    const sel = normalizedSelection();
    const selX1 = sel ? ((sel.start - viewStart) / span) * w : -1;
    const selX2 = sel ? ((sel.end - viewStart) / span) * w : -1;

    const showWave = viewMode === "waveform" || viewMode === "both";
    const showSpectral = viewMode === "spectral" || viewMode === "both";
    const waveAreaH = viewMode === "both" ? Math.floor(h * 0.52) : showWave ? h : 0;
    const specTopY = waveAreaH;
    const specAreaH = viewMode === "both" ? h - waveAreaH : showSpectral ? h : 0;

    // 1. Soft Premiere Pro-style Waveform Area (top / full)
    if (showWave && waveAreaH > 20) {
      if (sel && selX2 > 0 && selX1 < w) {
        ctx.fillStyle = "#dceaf7";
        ctx.fillRect(Math.max(0, selX1), 0, Math.min(w, selX2) - Math.max(0, selX1), waveAreaH);
      }

      const halfH = waveAreaH / 2;
      ctx.strokeStyle = "rgba(110,136,166,0.28)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, halfH);
      ctx.lineTo(w, halfH);
      ctx.stroke();

      for (const db of [-6, -12, -24]) {
        const lin = Math.pow(10, db / 20);
        [halfH * 0.5, halfH * 1.5].forEach((cy) => {
          const off = lin * halfH * 0.45;
          ctx.strokeStyle = "rgba(148,163,184,0.1)";
          ctx.beginPath();
          ctx.moveTo(0, cy - off);
          ctx.lineTo(w, cy - off);
          ctx.moveTo(0, cy + off);
          ctx.lineTo(w, cy + off);
          ctx.stroke();
        });
      }

      const sr = audioBuffer.sampleRate;
      const chL = audioBuffer.getChannelData(0);
      const chR = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : chL;
      const previewGain = Math.pow(10, pendingGainDb / 20);

      const drawChannel = (data: Float32Array, cy: number, maxAmp: number, label: string) => {
        ctx.strokeStyle = "rgba(148,175,204,0.24)";
        ctx.beginPath();
        ctx.moveTo(0, cy);
        ctx.lineTo(w, cy);
        ctx.stroke();

        for (let x = 0; x < w; x++) {
          const t0 = viewStart + (x / w) * span;
          const t1 = viewStart + ((x + 1) / w) * span;
          const s0 = Math.max(0, Math.floor(t0 * sr));
          const s1 = Math.min(data.length, Math.max(s0 + 1, Math.ceil(t1 * sr)));
          const stride = Math.max(1, Math.floor((s1 - s0) / 40));

          let minV = 0;
          let maxV = 0;
          for (let i = s0; i < s1; i += stride) {
            const val = data[i];
            if (val < minV) minV = val;
            if (val > maxV) maxV = val;
          }

          const inSel = sel && x >= selX1 && x <= selX2;
          const mult = inSel || !sel ? previewGain : 1;
          const clampedMax = Math.max(-1, Math.min(1, maxV * mult));
          const clampedMin = Math.max(-1, Math.min(1, minV * mult));

          const top = cy - clampedMax * maxAmp;
          const bot = cy - clampedMin * maxAmp;
          const barH = Math.max(1.2, bot - top);

          ctx.fillStyle = inSel ? "#1b334c" : "#6ea2d4";
          ctx.fillRect(x, top, 1, barH);
        }

        ctx.fillStyle = "rgba(15,23,42,0.78)";
        ctx.fillRect(8, cy - maxAmp + 4, 18, 15);
        ctx.strokeStyle = "#36465c";
        ctx.strokeRect(8.5, cy - maxAmp + 4.5, 17, 14);
        ctx.fillStyle = "#b5cde6";
        ctx.font = "bold 9px ui-monospace, monospace";
        ctx.fillText(label, 14, cy - maxAmp + 14.5);
      };

      drawChannel(chL, halfH * 0.5, halfH * 0.45, "L");
      drawChannel(chR, halfH * 1.5, halfH * 0.45, "R");
    }

    // Divider between Waveform and Audition 1.5 Spectral Pitch Display
    if (viewMode === "both") {
      ctx.fillStyle = "#262d3d";
      ctx.fillRect(0, specTopY, w, 2);
    }

    // 2. Adobe Audition 1.5 Spectral Frequency / Pitch Display
    if (showSpectral && specAreaH > 20) {
      ctx.fillStyle = "#05070e";
      ctx.fillRect(0, specTopY, w, specAreaH);

      if (spectralData && spectralData.columns > 0) {
        const dur = Math.max(0.05, spectralData.duration || audioBuffer.duration);
        const startFrac = Math.max(0, Math.min(0.99, viewStart / dur));
        const endFrac = Math.max(startFrac + 0.005, Math.min(1, viewEnd / dur));
        const c0 = Math.floor(startFrac * spectralData.columns);
        const c1 = Math.max(c0 + 1, Math.min(spectralData.columns, Math.ceil(endFrac * spectralData.columns)));
        const visCols = Math.max(1, c1 - c0);

        const off = document.createElement("canvas");
        off.width = visCols;
        off.height = spectralData.rows;
        const octx = off.getContext("2d");
        if (octx) {
          const img = octx.createImageData(visCols, spectralData.rows);
          for (let x = 0; x < visCols; x++) {
            const base = (c0 + x) * spectralData.rows;
            for (let r = 0; r < spectralData.rows; r++) {
              const [cr, cg, cb] = auditionHeatColor(spectralData.bins[base + r]);
              const py = spectralData.rows - 1 - r;
              const idx = (py * visCols + x) * 4;
              img.data[idx] = cr;
              img.data[idx + 1] = cg;
              img.data[idx + 2] = cb;
              img.data[idx + 3] = 255;
            }
          }
          octx.putImageData(img, 0, 0);
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(off, 0, specTopY, w, specAreaH);
        }

        // Frequency reference lines
        ctx.strokeStyle = "rgba(255,255,255,0.1)";
        ctx.lineWidth = 0.75;
        for (const f of [0.22, 0.44, 0.66, 0.84]) {
          const gy = Math.round(specTopY + specAreaH * (1 - f)) + 0.5;
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(w, gy);
          ctx.stroke();
        }

        // Glowing cyan pitch contour trace
        ctx.strokeStyle = "rgba(103,232,249,0.88)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        let started = false;
        for (let x = 0; x < visCols; x++) {
          const p = spectralData.pitchContour[c0 + x];
          if (p < 0) {
            started = false;
            continue;
          }
          const px = (x / Math.max(1, visCols - 1)) * w;
          const py = specTopY + specAreaH * (1 - p);
          if (!started) {
            ctx.moveTo(px, py);
            started = true;
          } else {
            ctx.lineTo(px, py);
          }
        }
        ctx.stroke();
      }

      // Highlighted selection overlay on spectral view
      if (sel && selX2 > 0 && selX1 < w) {
        ctx.fillStyle = "rgba(220,234,247,0.16)";
        ctx.fillRect(Math.max(0, selX1), specTopY, Math.min(w, selX2) - Math.max(0, selX1), specAreaH);
      }

      // Spectral badge
      ctx.fillStyle = "rgba(8,10,18,0.82)";
      ctx.fillRect(8, specTopY + 6, 128, 16);
      ctx.strokeStyle = "#48365c";
      ctx.strokeRect(8.5, specTopY + 6.5, 127, 15);
      ctx.fillStyle = "#fde68a";
      ctx.font = "bold 9px ui-monospace, monospace";
      ctx.fillText("SPECTRAL · PITCH (Hz)", 13, specTopY + 17);
    }

    // Selection edge markers
    if (sel && selX2 > 0 && selX1 < w) {
      ctx.strokeStyle = "#3ea6ff";
      ctx.lineWidth = 1.5;
      if (selX1 >= 0) {
        ctx.beginPath();
        ctx.moveTo(selX1, 0);
        ctx.lineTo(selX1, h);
        ctx.stroke();
      }
      if (selX2 <= w) {
        ctx.beginPath();
        ctx.moveTo(selX2, 0);
        ctx.lineTo(selX2, h);
        ctx.stroke();
      }
    }

    // Playhead line
    if (cursorTime >= viewStart && cursorTime <= viewEnd) {
      const px = ((cursorTime - viewStart) / span) * w;
      ctx.fillStyle = "#3ea6ff";
      ctx.fillRect(px - 0.75, 0, 1.5, h);
    }
  }, [isOpen, audioBuffer, viewStart, viewEnd, selStart, selEnd, cursorTime, pendingGainDb, normalizedSelection, viewMode, spectralData]);

  // Overview minimap drag/pan/resize
  const handleOverviewPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!audioBuffer || !overviewCanvasRef.current) return;
    const rect = overviewCanvasRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const dur = audioBuffer.duration;
    const clickTime = (x / rect.width) * dur;
    const span = viewEnd - viewStart;
    const vx1 = (viewStart / dur) * rect.width;
    const vx2 = (viewEnd / dur) * rect.width;

    const mode: "left" | "right" | "pan" =
      Math.abs(x - vx1) < 9 ? "left" : Math.abs(x - vx2) < 9 ? "right" : "pan";
    const initX = e.clientX;
    const initStart = viewStart;
    const initEnd = viewEnd;

    if (mode === "pan" && (x < vx1 || x > vx2)) {
      const nextS = Math.max(0, Math.min(dur - span, clickTime - span / 2));
      setViewStart(nextS);
      setViewEnd(Math.min(dur, nextS + span));
    }

    const onMove = (ev: PointerEvent) => {
      const dt = ((ev.clientX - initX) / rect.width) * dur;
      if (mode === "left") {
        setViewStart(Math.max(0, Math.min(initEnd - 0.1, initStart + dt)));
      } else if (mode === "right") {
        setViewEnd(Math.min(dur, Math.max(initStart + 0.1, initEnd + dt)));
      } else {
        const nextS = Math.max(0, Math.min(dur - span, initStart + dt));
        setViewStart(nextS);
        setViewEnd(nextS + span);
      }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Main waveform drag-to-select (just like Adobe Audition)
  const handleMainPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!audioBuffer || !mainCanvasRef.current) return;
    const rect = mainCanvasRef.current.getBoundingClientRect();
    const toTime = (clientX: number) => {
      const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return viewStart + frac * (viewEnd - viewStart);
    };
    const anchor = toTime(e.clientX);
    setSelStart(anchor);
    setSelEnd(anchor);
    setCursorTime(anchor);

    const onMove = (ev: PointerEvent) => {
      const curr = toTime(ev.clientX);
      setSelEnd(curr);
    };
    const onUp = (ev: PointerEvent) => {
      const curr = toTime(ev.clientX);
      if (Math.abs(curr - anchor) < 0.02) {
        setSelStart(null);
        setSelEnd(null);
        setCursorTime(curr);
      }
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!audioBuffer || !rulerCanvasRef.current) return;
    const rect = rulerCanvasRef.current.getBoundingClientRect();
    const seek = (clientX: number) => {
      const frac = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      setCursorTime(viewStart + frac * (viewEnd - viewStart));
    };
    seek(e.clientX);
    const onMove = (ev: PointerEvent) => seek(ev.clientX);
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const handleWheelZoom = (e: React.WheelEvent) => {
    if (!audioBuffer || !mainCanvasRef.current) return;
    e.preventDefault();
    const rect = mainCanvasRef.current.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const center = viewStart + frac * (viewEnd - viewStart);
    if (e.ctrlKey || e.metaKey || Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
      zoomView(e.deltaY < 0 ? 0.78 : 1.28, center);
    } else {
      const span = viewEnd - viewStart;
      const shift = (e.deltaX / rect.width) * span;
      const ns = Math.max(0, Math.min(audioBuffer.duration - span, viewStart + shift));
      setViewStart(ns);
      setViewEnd(ns + span);
    }
  };

  const handleDownloadWav = () => {
    if (!audioBuffer || !track) return;
    const wav = encodeAudioBufferToWav(audioBuffer);
    const url = URL.createObjectURL(wav);
    const a = document.createElement("a");
    const safe = track.name.trim().replace(/[^\w\-]+/g, "-") || "audio-edit";
    a.href = url;
    a.download = `${safe}-edited.wav`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };

  const handleSaveToTimeline = async () => {
    if (!audioBuffer || !track) return;
    setSaving(true);
    try {
      stopPlayback();
      const wavBlob = encodeAudioBufferToWav(audioBuffer);
      const url = URL.createObjectURL(wavBlob);
      const peaks = extractStereoPeaks(audioBuffer, 280);
      onSaveEditedTrack(track.id, {
        url,
        duration: Number(audioBuffer.duration.toFixed(2)),
        sourceDuration: Number(audioBuffer.duration.toFixed(2)),
        trimStart: 0,
        waveform: peaks.left,
        waveformR: peaks.right,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  if (!isOpen || !track) return null;

  const sel = normalizedSelection();
  const levelToPct = (db: number) => Math.max(0, Math.min(100, ((db + 60) / 60) * 100));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-2 sm:p-4">
      <div className="w-full max-w-6xl h-[86vh] min-h-[520px] rounded-xl bg-[#111319] border border-[#2a2f3e] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Audition-Style Studio Header */}
        <div className="h-11 shrink-0 px-3.5 border-b border-[#232734] bg-[#0d0f14] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="px-2 py-0.5 rounded bg-[#2ee6a6]/15 border border-[#2ee6a6]/40 text-[10px] font-semibold text-[#2ee6a6] tracking-wide uppercase">
              Waveform Editor
            </span>
            <span className="text-xs font-medium text-white truncate">{track.name}</span>
            {statusNote && (
              <span className="text-[10px] px-2 py-0.5 rounded bg-[#38bdf8]/20 text-[#7dd3fc] whitespace-nowrap">
                {statusNote}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={handleUndo}
              disabled={history.length === 0}
              title="Undo edit"
              className="p-1.5 rounded text-[#9ea5b8] hover:text-white hover:bg-[#1e222e] disabled:opacity-30 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleRedo}
              disabled={future.length === 0}
              title="Redo edit"
              className="p-1.5 rounded text-[#9ea5b8] hover:text-white hover:bg-[#1e222e] disabled:opacity-30 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={handleDownloadWav}
              disabled={!audioBuffer}
              className="px-2.5 py-1 rounded bg-[#181b24] hover:bg-[#232836] border border-[#2c3345] text-[11px] text-[#d2d6e3] flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <Download className="w-3 h-3 text-[#2ee6a6]" />
              <span className="hidden sm:inline">WAV</span>
            </button>
            <button
              onClick={handleSaveToTimeline}
              disabled={!audioBuffer || saving}
              className="px-3 py-1 rounded bg-[#2d9b8f] hover:bg-[#35b3a5] text-white text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>Save to Timeline</span>
            </button>
            <button
              onClick={() => {
                stopPlayback();
                onClose();
              }}
              className="p-1.5 rounded text-[#9096a8] hover:text-white hover:bg-[#1e222e] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Editing Action Bar */}
        <div className="h-9 shrink-0 px-3 border-b border-[#212531] bg-[#141720] flex items-center justify-between gap-2 overflow-x-auto">
          <div className="flex items-center gap-1 shrink-0">
            <button
              onClick={handleDeleteSelection}
              disabled={!sel}
              title="Cut / Delete selected audio range (Del)"
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#d2d6e3] hover:text-red-400 hover:bg-[#1f2432] disabled:opacity-35 cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Cut</span>
            </button>
            <button
              onClick={handleSilence}
              disabled={!sel}
              title="Silence selected region"
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#d2d6e3] hover:text-white hover:bg-[#1f2432] disabled:opacity-35 cursor-pointer"
            >
              <VolumeX className="w-3.5 h-3.5" />
              <span>Silence</span>
            </button>
            <button
              onClick={handleCrop}
              disabled={!sel}
              title="Keep only selected region"
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#d2d6e3] hover:text-white hover:bg-[#1f2432] disabled:opacity-35 cursor-pointer"
            >
              <Crop className="w-3.5 h-3.5" />
              <span>Crop</span>
            </button>
            <span className="h-3.5 w-px bg-[#252936] mx-1" />
            <button
              onClick={() => handleFade("in")}
              title="Smooth Fade In"
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#d2d6e3] hover:text-[#2ee6a6] hover:bg-[#1f2432] cursor-pointer"
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Fade In</span>
            </button>
            <button
              onClick={() => handleFade("out")}
              title="Smooth Fade Out"
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#d2d6e3] hover:text-[#2ee6a6] hover:bg-[#1f2432] cursor-pointer"
            >
              <TrendingDown className="w-3.5 h-3.5" />
              <span>Fade Out</span>
            </button>
            <button
              onClick={handleNormalize}
              title="Normalize peak volume to -1 dB"
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] text-[#d2d6e3] hover:text-[#7eb8ea] hover:bg-[#1f2432] cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Normalize</span>
            </button>
            <span className="h-3.5 w-px bg-[#252936] mx-1" />
            <button
              onClick={handleCleanNoiseAndEcho}
              disabled={!audioBuffer || processingFx}
              title="One-Click remove background noise, hum, hiss & room echo"
              className="flex items-center gap-1 px-2 py-1 rounded bg-[#2f6fa3]/25 hover:bg-[#2f6fa3]/45 border border-[#4c84b3]/50 text-[11px] font-medium text-[#d4e9fa] disabled:opacity-40 cursor-pointer"
            >
              <Wand2 className="w-3.5 h-3.5 text-[#7cc2f7]" />
              <span>{processingFx ? "Working..." : "Clean Noise+Echo"}</span>
            </button>
            <button
              onClick={handlePodcastPro}
              disabled={!audioBuffer || processingFx}
              title="One-Click Podcast Studio voice polish (warmth, clarity, compression, limiter)"
              className="flex items-center gap-1 px-2 py-1 rounded bg-[#3b4b63]/40 hover:bg-[#495f7d]/55 border border-[#617899]/50 text-[11px] font-medium text-[#e2ecf7] disabled:opacity-40 cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5 text-[#9bc3e8]" />
              <span>Podcast Pro</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="flex items-center rounded bg-[#0e1118] border border-[#2a3040] p-0.5 mr-1">
              {(
                [
                  { id: "waveform", label: "Wave" },
                  { id: "spectral", label: "Pitch" },
                  { id: "both", label: "Both" },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  onClick={() => setViewMode(m.id)}
                  className={`px-2 py-0.5 rounded-[3px] text-[10px] font-medium cursor-pointer transition-colors ${
                    viewMode === m.id
                      ? m.id === "spectral"
                        ? "bg-[#6d468c] text-[#ffe48c]"
                        : "bg-[#3b6f9c] text-white"
                      : "text-[#8e97aa] hover:text-white"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => zoomView(1.38)}
              title="Zoom out (-)"
              className="p-1 rounded text-[#9ea5b8] hover:text-white hover:bg-[#1f2432] cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => zoomView(0.72)}
              title="Zoom in (+)"
              className="p-1 rounded text-[#9ea5b8] hover:text-white hover:bg-[#1f2432] cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={zoomToSelection}
              disabled={!sel}
              title="Zoom to Selection"
              className="px-2 py-0.5 rounded text-[10px] font-medium bg-[#1b1f2a] hover:bg-[#262c3b] text-[#cbd5e1] disabled:opacity-35 cursor-pointer"
            >
              Zoom Sel
            </button>
            <button
              onClick={zoomFull}
              title="Zoom Out Full"
              className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-medium bg-[#1b1f2a] hover:bg-[#262c3b] text-[#cbd5e1] cursor-pointer"
            >
              <Maximize2 className="w-3 h-3" />
              <span>Full</span>
            </button>
          </div>
        </div>

        {/* Main Workspace Body */}
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-[#9ea5b8]">
            <Loader2 className="w-7 h-7 animate-spin text-[#2ee6a6]" />
            <span className="text-xs">Decoding stereo waveform...</span>
          </div>
        ) : errorMsg ? (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-red-400 p-6 text-center">
            <p className="text-sm">{errorMsg}</p>
            <button
              onClick={onClose}
              className="px-4 py-1.5 rounded bg-[#1e222e] text-xs text-white cursor-pointer"
            >
              Close
            </button>
          </div>
        ) : (
          <div className="flex-1 min-h-0 flex flex-col bg-[#080a0d]">
            {/* Top Overview Minimap (matching Adobe Audition) */}
            <div className="h-[58px] shrink-0 px-2 py-1.5 bg-[#0e1015] border-b border-[#232734]">
              <canvas
                ref={overviewCanvasRef}
                onPointerDown={handleOverviewPointerDown}
                title="Drag box to pan, drag edges to zoom in/out"
                className="w-full h-full rounded border border-[#232734] cursor-ew-resize"
              />
            </div>

            {/* Ruler + Main L/R Stereo Waveform + Right dB Scale */}
            <div className="flex-1 min-h-0 flex flex-col relative" onWheel={handleWheelZoom}>
              {/* Time Ruler */}
              <div className="h-6 shrink-0 flex border-b border-[#232734] bg-[#111319]">
                <canvas
                  ref={rulerCanvasRef}
                  onPointerDown={handleRulerPointerDown}
                  className="flex-1 h-full cursor-ew-resize"
                />
                <div className="w-10 shrink-0 border-l border-[#232734] flex items-center justify-center text-[9px] font-mono text-[#7c879c]">
                  {viewMode === "spectral" ? "Hz" : viewMode === "both" ? "dB/Hz" : "dB"}
                </div>
              </div>

              {/* Waveform / Spectral Canvas + Right dB / Hz Scale */}
              <div ref={mainWrapRef} className="flex-1 min-h-0 flex relative overflow-hidden">
                <canvas
                  ref={mainCanvasRef}
                  onPointerDown={handleMainPointerDown}
                  title="Drag to select region · Ctrl+Wheel or - / + to zoom"
                  className="flex-1 h-full cursor-text block"
                />

                {/* Right dB / Frequency Ruler (matching Adobe Audition 1.5) */}
                <div className="w-10 shrink-0 bg-[#0d0f14] border-l border-[#232734] flex flex-col justify-between text-[8.5px] font-mono text-[#828ea3] items-end pr-1.5 select-none">
                  {(viewMode === "waveform" || viewMode === "both") && (
                    <div
                      className={`flex flex-col justify-between items-end py-1.5 w-full ${
                        viewMode === "both" ? "h-[52%]" : "h-full"
                      }`}
                    >
                      {DB_TICKS.slice(0, viewMode === "both" ? 5 : 7).map((db) => (
                        <span key={`db-${db}`}>{db}</span>
                      ))}
                    </div>
                  )}
                  {(viewMode === "spectral" || viewMode === "both") && (
                    <div
                      className={`flex flex-col justify-between items-end py-1.5 w-full text-[#cbb2e8] ${
                        viewMode === "both" ? "h-[48%] border-t border-[#262d3d]" : "h-full"
                      }`}
                    >
                      {FREQ_TICKS.slice(0, viewMode === "both" ? 5 : 7).map((hz) => (
                        <span key={`hz-${hz}`}>{hz}</span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Floating Amplitude Gain HUD Badge (like Audition's floating 0 dB badge) */}
                <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#161922]/92 border border-[#343b4f] shadow-lg backdrop-blur-sm">
                  <Volume2 className="w-3.5 h-3.5 text-[#2ee6a6]" />
                  <input
                    type="range"
                    min={-24}
                    max={12}
                    step={0.5}
                    value={pendingGainDb}
                    onChange={(e) => setPendingGainDb(parseFloat(e.target.value))}
                    className="studio-slider w-24"
                  />
                  <span className="font-mono text-[11px] font-semibold text-white min-w-[48px] text-right">
                    {pendingGainDb > 0 ? `+${pendingGainDb.toFixed(1)}` : pendingGainDb.toFixed(1)} dB
                  </span>
                  <button
                    onClick={handleApplyGain}
                    disabled={Math.abs(pendingGainDb) < 0.1}
                    className="px-2 py-0.5 rounded bg-[#2ee6a6] hover:bg-[#49f0b5] text-[#052e20] text-[10px] font-bold disabled:opacity-35 cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
              </div>
            </div>

            {/* Bottom Audition-Style Transport, Live Stereo Levels & Selection/View Readout */}
            <div className="shrink-0 bg-[#0d0f14] border-t border-[#232734] px-3 py-2 flex flex-wrap items-center justify-between gap-3">
              {/* Timecode + Transport Controls */}
              <div className="flex items-center gap-3">
                <div className="font-mono text-lg font-bold text-[#38bdf8] min-w-[92px]">
                  {formatPreciseTime(cursorTime)}
                </div>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      stopPlayback();
                      setCursorTime(sel ? sel.start : 0);
                    }}
                    title="Rewind"
                    className="p-1.5 rounded bg-[#181b24] hover:bg-[#232836] text-[#cbd5e1] cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={togglePlay}
                    title="Play / Pause (Space)"
                    className="p-2 rounded-full bg-[#2ee6a6] hover:bg-[#4af2b8] text-[#062b1f] cursor-pointer"
                  >
                    {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
                  </button>
                  <button
                    onClick={stopPlayback}
                    title="Stop"
                    className="p-1.5 rounded bg-[#181b24] hover:bg-[#232836] text-[#cbd5e1] cursor-pointer"
                  >
                    <Square className="w-3.5 h-3.5 fill-current" />
                  </button>
                  <button
                    onClick={() => setLoopEnabled((v) => !v)}
                    title="Loop Playback / Selection"
                    className={`p-1.5 rounded cursor-pointer ${
                      loopEnabled
                        ? "bg-[#2ee6a6]/20 text-[#2ee6a6] ring-1 ring-[#2ee6a6]/50"
                        : "bg-[#181b24] text-[#8a91a6] hover:text-white"
                    }`}
                  >
                    <Repeat className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {/* Live Stereo Levels Meter (-60 to 0 dB) */}
              <div className="flex-1 min-w-[180px] max-w-sm space-y-1">
                {(["L", "R"] as const).map((ch) => {
                  const pct = levelToPct(ch === "L" ? levels.l : levels.r);
                  return (
                    <div key={ch} className="flex items-center gap-1.5">
                      <span className="text-[9px] font-mono text-[#7e8599] w-2.5">{ch}</span>
                      <div className="flex-1 h-2 bg-[#161922] rounded-sm overflow-hidden border border-[#232734]">
                        <div
                          className="h-full transition-all duration-75"
                          style={{
                            width: `${pct}%`,
                            background:
                              pct > 90
                                ? "linear-gradient(90deg, #2ee6a6 0%, #f59e0b 75%, #ef4444 100%)"
                                : pct > 72
                                ? "linear-gradient(90deg, #2ee6a6 0%, #f59e0b 100%)"
                                : "#2ee6a6",
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
                <div className="flex justify-between text-[8px] font-mono text-[#5c647a] pl-4">
                  <span>-60</span>
                  <span>-36</span>
                  <span>-24</span>
                  <span>-12</span>
                  <span>-6</span>
                  <span>0 dB</span>
                </div>
              </div>

              {/* Selection / View Table (matching Audition) */}
              <div className="grid grid-cols-3 gap-x-3 text-[10px] font-mono bg-[#141720] border border-[#232734] rounded px-2.5 py-1">
                <div>
                  <div className="text-[#6d748a] text-[8px] uppercase">Start</div>
                  <div className="text-[#38bdf8]">{formatPreciseTime(sel ? sel.start : viewStart)}</div>
                </div>
                <div>
                  <div className="text-[#6d748a] text-[8px] uppercase">End</div>
                  <div className="text-[#38bdf8]">{formatPreciseTime(sel ? sel.end : viewEnd)}</div>
                </div>
                <div>
                  <div className="text-[#6d748a] text-[8px] uppercase">Duration</div>
                  <div className="text-[#2ee6a6]">
                    {formatPreciseTime(sel ? sel.end - sel.start : viewEnd - viewStart)}
                  </div>
                </div>
              </div>

              {/* Technical Format Readout */}
              <div className="hidden lg:block text-[10px] font-mono text-[#7e8599] text-right">
                <div>{audioBuffer ? `${audioBuffer.sampleRate} Hz · ${audioBuffer.numberOfChannels > 1 ? "Stereo" : "Mono"}` : "—"}</div>
                <div>{formatPreciseTime(duration)} total</div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
