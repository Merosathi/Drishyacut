import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Pause,
  Play,
  Scissors,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  DragPayload,
  LayerItem,
  PreviewQuality,
  TextOverlay,
  TimelineClip,
  TrackControls,
} from "../types/editor";
import {
  LayerBounds,
  MediaCache,
  renderFrame,
  TextBounds,
} from "../engine/canvasRenderer";
import { formatTimecode } from "../utils/time";

interface PreviewMonitorProps {
  clips: TimelineClip[];
  layers: LayerItem[];
  texts: TextOverlay[];
  canvasWidth: number;
  canvasHeight: number;
  trackControls: TrackControls;
  bgColor: string;
  currentTime: number;
  totalDuration: number;
  isPlaying: boolean;
  isMuted: boolean;
  previewQuality: PreviewQuality;
  selectedTextId: string | null;
  selectedLayerId: string | null;
  mediaCache: MediaCache;
  renderVersion: number;
  onPreviewQualityChange: (quality: PreviewQuality) => void;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onToggleMute: () => void;
  onSplitAtPlayhead: () => void;
  onSelectText: (id: string) => void;
  onMoveText: (id: string, x: number, y: number) => void;
  onSelectLayer: (id: string) => void;
  onMoveLayer: (id: string, x: number, y: number) => void;
  onZoomLayer?: (id: string, delta: number) => void;
  onDropPayloadOnPreview: (payload: DragPayload) => void;
  onMediaReady: () => void;
}

const QUALITY_MAX_EDGE: Record<PreviewQuality, number> = {
  smooth: 720,
  balanced: 960,
  sharp: 1280,
};

export function PreviewMonitor({
  clips,
  layers,
  texts,
  canvasWidth,
  canvasHeight,
  trackControls,
  bgColor,
  currentTime,
  totalDuration,
  isPlaying,
  isMuted,
  previewQuality,
  selectedTextId,
  selectedLayerId,
  mediaCache,
  renderVersion,
  onPreviewQualityChange,
  onTogglePlay,
  onSeek,
  onToggleMute,
  onSplitAtPlayhead,
  onSelectText,
  onMoveText,
  onSelectLayer,
  onMoveLayer,
  onZoomLayer,
  onDropPayloadOnPreview,
  onMediaReady,
}: PreviewMonitorProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bufferARef = useRef<HTMLCanvasElement | null>(null);
  const bufferBRef = useRef<HTMLCanvasElement | null>(null);
  const textBoundsRef = useRef<TextBounds[]>([]);
  const layerBoundsRef = useRef<LayerBounds[]>([]);
  const draggingRef = useRef<{
    kind: "text" | "layer";
    id: string;
    dx: number;
    dy: number;
  } | null>(null);

  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 800, h: 450 });
  const [hoverDraggable, setHoverDraggable] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);

  const safeW = Math.max(240, canvasWidth || 1920);
  const safeH = Math.max(240, canvasHeight || 1080);

  // Measure the available stage so ANY aspect ratio renders with exact proportions
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      setStageSize({ w: Math.max(120, rect.width), h: Math.max(120, rect.height) });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const displayBox = useMemo(() => {
    const padX = 36;
    const padY = 28;
    const availW = Math.max(100, stageSize.w - padX);
    const availH = Math.max(100, stageSize.h - padY);
    const ratio = safeW / safeH;
    let dispW = availW;
    let dispH = dispW / ratio;
    if (dispH > availH) {
      dispH = availH;
      dispW = dispH * ratio;
    }
    return {
      width: Math.max(80, Math.round(dispW)),
      height: Math.max(80, Math.round(dispH)),
    };
  }, [stageSize.w, stageSize.h, safeW, safeH]);

  const dims = useMemo(() => {
    const maxEdge = QUALITY_MAX_EDGE[previewQuality];
    const longEdge = Math.max(safeW, safeH);
    const factor = longEdge > maxEdge ? maxEdge / longEdge : 1;
    const w = Math.max(120, Math.round((safeW * factor) / 2) * 2);
    const h = Math.max(120, Math.round((safeH * factor) / 2) * 2);
    return { width: w, height: h };
  }, [safeW, safeH, previewQuality]);

  useEffect(() => {
    if (!bufferARef.current) bufferARef.current = document.createElement("canvas");
    if (!bufferBRef.current) bufferBRef.current = document.createElement("canvas");
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (canvas.width !== dims.width || canvas.height !== dims.height) {
      canvas.width = dims.width;
      canvas.height = dims.height;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const result = renderFrame({
      ctx,
      width: dims.width,
      height: dims.height,
      currentTime,
      clips,
      layers,
      texts,
      trackControls,
      bgColor,
      cache: mediaCache,
      selectedTextId,
      selectedLayerId,
      onMediaReady,
      bufferA: bufferARef.current || undefined,
      bufferB: bufferBRef.current || undefined,
      isExporting: false,
    });
    textBoundsRef.current = result.textBounds;
    layerBoundsRef.current = result.layerBounds;
  }, [
    clips,
    layers,
    texts,
    trackControls,
    bgColor,
    currentTime,
    selectedTextId,
    selectedLayerId,
    dims.width,
    dims.height,
    mediaCache,
    renderVersion,
    onMediaReady,
  ]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * dims.width,
      y: ((e.clientY - rect.top) / rect.height) * dims.height,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    if (!pt) return;

    // Hit test topmost text overlays first
    if (!trackControls.textLocked) {
      const textHits = [...textBoundsRef.current].reverse();
      for (const b of textHits) {
        if (pt.x >= b.x - 10 && pt.x <= b.x + b.w + 10 && pt.y >= b.y - 10 && pt.y <= b.y + b.h + 10) {
          const target = texts.find((t) => t.id === b.id);
          if (target) {
            onSelectText(target.id);
            draggingRef.current = {
              kind: "text",
              id: target.id,
              dx: pt.x / dims.width - target.x,
              dy: pt.y / dims.height - target.y,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
            return;
          }
        }
      }
    }

    // Hit test topmost overlay/PiP layers
    if (!trackControls.layersLocked) {
      const layerHits = [...layerBoundsRef.current].reverse();
      for (const b of layerHits) {
        if (pt.x >= b.x - 6 && pt.x <= b.x + b.w + 6 && pt.y >= b.y - 6 && pt.y <= b.y + b.h + 6) {
          const target = layers.find((l) => l.id === b.id);
          if (target && !target.locked) {
            onSelectLayer(target.id);
            draggingRef.current = {
              kind: "layer",
              id: target.id,
              dx: pt.x / dims.width - target.x,
              dy: pt.y / dims.height - target.y,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
            return;
          }
        }
      }
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    if (!pt) return;

    if (draggingRef.current) {
      const nx = Math.max(0.05, Math.min(0.95, pt.x / dims.width - draggingRef.current.dx));
      const ny = Math.max(0.05, Math.min(0.95, pt.y / dims.height - draggingRef.current.dy));
      if (draggingRef.current.kind === "text") {
        onMoveText(draggingRef.current.id, nx, ny);
      } else {
        onMoveLayer(draggingRef.current.id, nx, ny);
      }
      return;
    }

    const overText =
      !trackControls.textLocked &&
      textBoundsRef.current.some(
        (b) => pt.x >= b.x - 8 && pt.x <= b.x + b.w + 8 && pt.y >= b.y - 8 && pt.y <= b.y + b.h + 8
      );
    const overLayer =
      !trackControls.layersLocked &&
      layerBoundsRef.current.some((b) => {
        const l = layers.find((item) => item.id === b.id);
        return (
          l &&
          !l.locked &&
          pt.x >= b.x - 4 &&
          pt.x <= b.x + b.w + 4 &&
          pt.y >= b.y - 4 &&
          pt.y <= b.y + b.h + 4
        );
      });
    setHoverDraggable(Boolean(overText || overLayer));
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes("application/x-drishya")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
      if (!isDragOver) setIsDragOver(true);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const raw = e.dataTransfer.getData("application/x-drishya");
    if (!raw) return;
    try {
      const payload = JSON.parse(raw) as DragPayload;
      onDropPayloadOnPreview(payload);
    } catch {
      // ignore invalid drag payload
    }
  };

  return (
    <section
      onDragOver={handleDragOver}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
      className="flex-1 min-w-0 min-h-0 flex flex-col bg-[#050608] relative"
    >
      {/* Exact Aspect-Ratio Canvas Stage */}
      <div
        ref={stageRef}
        className="flex-1 min-h-0 flex items-center justify-center overflow-hidden relative"
      >
        <div
          style={{ width: displayBox.width, height: displayBox.height }}
          className={`relative rounded-[4px] overflow-hidden bg-black shadow-2xl shadow-black/80 transition-shadow ${
            isDragOver ? "ring-2 ring-[#e85d35]" : "ring-1 ring-white/15"
          }`}
        >
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={`w-full h-full block touch-none ${hoverDraggable ? "cursor-move" : "cursor-default"}`}
          />

          {isDragOver && (
            <div className="absolute inset-0 bg-[#e85d35]/18 border-2 border-dashed border-[#e85d35] flex items-center justify-center pointer-events-none">
              <div className="px-4 py-2 rounded-lg bg-[#0b0c10]/90 text-white text-xs font-semibold">
                Drop to apply on active clip
              </div>
            </div>
          )}

          {selectedLayerId && onZoomLayer && (() => {
            const selLayer = layers.find((l) => l.id === selectedLayerId);
            if (!selLayer) return null;
            return (
              <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex items-center gap-1 px-1.5 py-1 rounded-lg bg-[#0b0c10]/88 border border-[#38bdf8]/50 shadow-lg backdrop-blur-sm z-20">
                <button
                  onClick={() => onZoomLayer(selLayer.id, -0.08)}
                  title="Decrease layer scale"
                  className="w-6 h-6 rounded bg-[#181c26] hover:bg-[#38bdf8] hover:text-[#081018] text-white text-sm font-bold flex items-center justify-center cursor-pointer transition-colors"
                >
                  −
                </button>
                <span className="px-2 font-mono text-[11px] font-semibold text-[#bae6fd] min-w-[46px] text-center">
                  {Math.round(selLayer.scale * 100)}%
                </span>
                <button
                  onClick={() => onZoomLayer(selLayer.id, 0.08)}
                  title="Increase layer scale"
                  className="w-6 h-6 rounded bg-[#181c26] hover:bg-[#38bdf8] hover:text-[#081018] text-white text-sm font-bold flex items-center justify-center cursor-pointer transition-colors"
                >
                  +
                </button>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Transport Bar */}
      <div className="h-12 shrink-0 bg-[#111319] border-t border-[#232734] px-4 flex items-center justify-between gap-3">
        {/* Left: Timecode + Exact Size Readout */}
        <div className="flex items-center gap-3 font-mono text-xs min-w-[160px]">
          <div className="flex items-center gap-1.5">
            <span className="text-white font-semibold">{formatTimecode(currentTime)}</span>
            <span className="text-[#565d72]">/</span>
            <span className="text-[#8a91a6]">{formatTimecode(totalDuration)}</span>
          </div>
          <span className="hidden xl:inline text-[10px] text-[#6d748a] border-l border-[#262a36] pl-2.5">
            {safeW}×{safeH}
          </span>
        </div>

        {/* Center: Playback Controls */}
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => onSeek(0)}
            title="Jump to start"
            className="p-2 rounded-md text-[#a9b0c4] hover:text-white hover:bg-[#1c202b] transition-colors cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            onClick={onTogglePlay}
            title={isPlaying ? "Pause (Space)" : "Play (Space)"}
            className="w-9 h-9 rounded-full bg-[#e85d35] hover:bg-[#f26c44] text-white flex items-center justify-center transition-colors cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            onClick={() => onSeek(totalDuration)}
            title="Jump to end"
            className="p-2 rounded-md text-[#a9b0c4] hover:text-white hover:bg-[#1c202b] transition-colors cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        {/* Right: Preview Quality + Split + Mute */}
        <div className="flex items-center gap-1.5 min-w-[160px] justify-end">
          <select
            value={previewQuality}
            onChange={(e) => onPreviewQualityChange(e.target.value as PreviewQuality)}
            title="Preview playback quality"
            className="hidden sm:block bg-[#181b23] border border-[#2a2f3e] rounded-md px-2 py-1 text-[11px] font-medium text-[#c8cddb] outline-none cursor-pointer"
          >
            <option value="smooth">Smooth</option>
            <option value="balanced">Balanced</option>
            <option value="sharp">Full HD</option>
          </select>

          <button
            onClick={onSplitAtPlayhead}
            title="Split clip at playhead (S)"
            className="flex items-center gap-1 px-2 py-1.5 rounded-md text-xs font-medium text-[#b8bfd2] hover:text-white hover:bg-[#1c202b] transition-colors cursor-pointer"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Split</span>
          </button>

          <button
            onClick={onToggleMute}
            title={isMuted ? "Unmute" : "Mute"}
            className="p-2 rounded-md text-[#a9b0c4] hover:text-white hover:bg-[#1c202b] transition-colors cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-4 h-4 text-[#e85d35]" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>
      </div>
    </section>
  );
}
