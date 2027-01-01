import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Move,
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
  ActiveClipBounds,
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
  selectedClipId: string | null;
  selectedTextId: string | null;
  selectedLayerId: string | null;
  mediaCache: MediaCache;
  renderVersion: number;
  onPreviewQualityChange: (quality: PreviewQuality) => void;
  onTogglePlay: () => void;
  onSeek: (time: number) => void;
  onToggleMute: () => void;
  onSplitAtPlayhead: () => void;
  onSelectClip: (id: string) => void;
  onTransformClip: (id: string, patch: Partial<TimelineClip>, discrete?: boolean) => void;
  onSelectText: (id: string) => void;
  onMoveText: (id: string, x: number, y: number) => void;
  onSelectLayer: (id: string) => void;
  onMoveLayer: (id: string, x: number, y: number) => void;
  onTransformLayer: (id: string, patch: Partial<LayerItem>, discrete?: boolean) => void;
  onZoomLayer?: (id: string, delta: number) => void;
  onDropPayloadOnPreview: (payload: DragPayload) => void;
  onOpenEffectControls?: () => void;
  onMediaReady: () => void;
}

const QUALITY_MAX_EDGE: Record<PreviewQuality, number> = {
  smooth: 720,
  balanced: 960,
  sharp: 1280,
};

type TransformDragState =
  | {
      kind: "clip-move";
      id: string;
      startClientX: number;
      startClientY: number;
      startPosX: number;
      startPosY: number;
    }
  | {
      kind: "clip-scale";
      id: string;
      centerClientX: number;
      centerClientY: number;
      startDist: number;
      startScale: number;
    }
  | {
      kind: "layer-scale";
      id: string;
      centerClientX: number;
      centerClientY: number;
      startDist: number;
      startScale: number;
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
  selectedClipId,
  selectedTextId,
  selectedLayerId,
  mediaCache,
  renderVersion,
  onPreviewQualityChange,
  onTogglePlay,
  onSeek,
  onToggleMute,
  onSplitAtPlayhead,
  onSelectClip,
  onTransformClip,
  onSelectText,
  onMoveText,
  onSelectLayer,
  onMoveLayer,
  onTransformLayer,
  onZoomLayer,
  onDropPayloadOnPreview,
  onOpenEffectControls,
  onMediaReady,
}: PreviewMonitorProps) {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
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
  const transformDragRef = useRef<TransformDragState | null>(null);

  const [stageSize, setStageSize] = useState<{ w: number; h: number }>({ w: 800, h: 450 });
  const [hoverDraggable, setHoverDraggable] = useState(false);
  const [isDragOver, setIsDragOver] = useState(false);
  const [showMotionHandles, setShowMotionHandles] = useState(true);
  const [activeClipBounds, setActiveClipBounds] = useState<ActiveClipBounds | null>(null);
  const [activeLayerBox, setActiveLayerBox] = useState<LayerBounds | null>(null);
  const [liveBadge, setLiveBadge] = useState<string | null>(null);
  const [snapCenter, setSnapCenter] = useState<{ x: boolean; y: boolean }>({ x: false, y: false });

  const safeW = Math.max(240, canvasWidth || 1920);
  const safeH = Math.max(240, canvasHeight || 1080);

  // Measure the available stage so ANY aspect ratio renders with exact proportions
  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const update = () => {
      const rect = el.getBoundingClientRect();
      const nextW = Math.max(120, Math.round(rect.width));
      const nextH = Math.max(120, Math.round(rect.height));
      setStageSize((prev) =>
        Math.abs(prev.w - nextW) < 1 && Math.abs(prev.h - nextH) < 1
          ? prev
          : { w: nextW, h: nextH }
      );
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const displayBox = useMemo(() => {
    const padX = 48;
    const padY = 40;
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

    const nextClipBounds = result.activeClipBounds;
    setActiveClipBounds((prev) => {
      if (!prev && !nextClipBounds) return prev;
      if (
        prev &&
        nextClipBounds &&
        prev.id === nextClipBounds.id &&
        Math.abs(prev.cx - nextClipBounds.cx) < 0.01 &&
        Math.abs(prev.cy - nextClipBounds.cy) < 0.01 &&
        Math.abs(prev.w - nextClipBounds.w) < 0.01 &&
        Math.abs(prev.h - nextClipBounds.h) < 0.01 &&
        Math.abs(prev.scale - nextClipBounds.scale) < 0.001 &&
        Math.abs(prev.rotation - nextClipBounds.rotation) < 0.01
      ) {
        return prev;
      }
      return nextClipBounds;
    });

    const nextLayerBox = selectedLayerId
      ? result.layerBounds.find((b) => b.id === selectedLayerId) || null
      : null;
    setActiveLayerBox((prev) => {
      if (!prev && !nextLayerBox) return prev;
      if (
        prev &&
        nextLayerBox &&
        prev.id === nextLayerBox.id &&
        Math.abs(prev.x - nextLayerBox.x) < 0.01 &&
        Math.abs(prev.y - nextLayerBox.y) < 0.01 &&
        Math.abs(prev.w - nextLayerBox.w) < 0.01 &&
        Math.abs(prev.h - nextLayerBox.h) < 0.01
      ) {
        return prev;
      }
      return nextLayerBox;
    });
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

  // Global pointer tracking for smooth Premiere-style corner-handle scaling & dragging
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const td = transformDragRef.current;
      if (!td) return;

      if (td.kind === "clip-move") {
        const dx = (e.clientX - td.startClientX) / displayBox.width;
        const dy = (e.clientY - td.startClientY) / displayBox.height;
        let nx = td.startPosX + dx;
        let ny = td.startPosY + dy;

        const snapX = Math.abs(nx - 0.5) < 0.015;
        const snapY = Math.abs(ny - 0.5) < 0.015;
        if (snapX) nx = 0.5;
        if (snapY) ny = 0.5;
        setSnapCenter({ x: snapX, y: snapY });

        nx = Math.max(-0.5, Math.min(1.5, nx));
        ny = Math.max(-0.5, Math.min(1.5, ny));

        onTransformClip(
          td.id,
          { posX: Number(nx.toFixed(4)), posY: Number(ny.toFixed(4)) },
          false
        );
        setLiveBadge(
          `X: ${(nx * safeW).toFixed(1)} · Y: ${(ny * safeH).toFixed(1)}`
        );
      } else if (td.kind === "clip-scale") {
        const dist = Math.hypot(
          e.clientX - td.centerClientX,
          e.clientY - td.centerClientY
        );
        const ratio = td.startDist > 4 ? dist / td.startDist : 1;
        const nextScale = Math.max(20, Math.min(400, td.startScale * ratio));
        onTransformClip(td.id, { scale: Number(nextScale.toFixed(1)) }, false);
        setLiveBadge(`Scale: ${nextScale.toFixed(1)}%`);
      } else if (td.kind === "layer-scale") {
        const dist = Math.hypot(
          e.clientX - td.centerClientX,
          e.clientY - td.centerClientY
        );
        const ratio = td.startDist > 4 ? dist / td.startDist : 1;
        const nextScale = Math.max(0.08, Math.min(3.0, td.startScale * ratio));
        onTransformLayer(td.id, { scale: Number(nextScale.toFixed(3)) }, false);
        setLiveBadge(`Layer Scale: ${(nextScale * 100).toFixed(0)}%`);
      }
    };

    const onUp = () => {
      if (transformDragRef.current) {
        transformDragRef.current = null;
        setLiveBadge(null);
        setSnapCenter({ x: false, y: false });
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [displayBox.width, displayBox.height, safeW, safeH, onTransformClip, onTransformLayer]);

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

    // 1. Hit test topmost text overlays first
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

    // 2. Hit test topmost overlay/PiP layers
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

    // 3. Hit test active video/photo clip directly (Premiere Pro Motion drag!)
    if (!trackControls.videoLocked && activeClipBounds) {
      const clip = clips.find((c) => c.id === activeClipBounds.id);
      if (clip) {
        onSelectClip(clip.id);
        setShowMotionHandles(true);
        transformDragRef.current = {
          kind: "clip-move",
          id: clip.id,
          startClientX: e.clientX,
          startClientY: e.clientY,
          startPosX: clip.posX ?? 0.5,
          startPosY: clip.posY ?? 0.5,
        };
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
    setHoverDraggable(Boolean(overText || overLayer || (showMotionHandles && activeClipBounds && !trackControls.videoLocked)));
  };

  const handlePointerUp = () => {
    draggingRef.current = null;
  };

  const startClipScaleDrag = (e: React.PointerEvent, clipId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const clip = clips.find((c) => c.id === clipId);
    const frameEl = frameRef.current;
    if (!clip || !frameEl || !activeClipBounds) return;
    const rect = frameEl.getBoundingClientRect();
    const cx = rect.left + (activeClipBounds.cx / dims.width) * displayBox.width;
    const cy = rect.top + (activeClipBounds.cy / dims.height) * displayBox.height;
    const startDist = Math.hypot(e.clientX - cx, e.clientY - cy);
    transformDragRef.current = {
      kind: "clip-scale",
      id: clip.id,
      centerClientX: cx,
      centerClientY: cy,
      startDist: Math.max(12, startDist),
      startScale: clip.scale ?? 100,
    };
  };

  const startLayerScaleDrag = (e: React.PointerEvent, layerId: string) => {
    e.preventDefault();
    e.stopPropagation();
    const layer = layers.find((l) => l.id === layerId);
    const frameEl = frameRef.current;
    if (!layer || !frameEl || !activeLayerBox) return;
    const rect = frameEl.getBoundingClientRect();
    const cx = rect.left + ((activeLayerBox.x + activeLayerBox.w / 2) / dims.width) * displayBox.width;
    const cy = rect.top + ((activeLayerBox.y + activeLayerBox.h / 2) / dims.height) * displayBox.height;
    const startDist = Math.hypot(e.clientX - cx, e.clientY - cy);
    transformDragRef.current = {
      kind: "layer-scale",
      id: layer.id,
      centerClientX: cx,
      centerClientY: cy,
      startDist: Math.max(12, startDist),
      startScale: layer.scale,
    };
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

  // Compute display-space bounding box for active clip (shows handles outside frame when scaled > 100%)
  const clipOverlayBox = useMemo(() => {
    if (!showMotionHandles || isPlaying || !activeClipBounds || selectedClipId !== activeClipBounds.id || selectedLayerId || selectedTextId) {
      return null;
    }
    const sx = displayBox.width / dims.width;
    const sy = displayBox.height / dims.height;
    return {
      id: activeClipBounds.id,
      cx: activeClipBounds.cx * sx,
      cy: activeClipBounds.cy * sy,
      w: activeClipBounds.w * sx,
      h: activeClipBounds.h * sy,
      rotation: activeClipBounds.rotation,
    };
  }, [showMotionHandles, isPlaying, activeClipBounds, selectedClipId, selectedLayerId, selectedTextId, displayBox, dims]);

  const layerOverlayBox = useMemo(() => {
    if (isPlaying || !activeLayerBox || !selectedLayerId) return null;
    const sx = displayBox.width / dims.width;
    const sy = displayBox.height / dims.height;
    return {
      id: activeLayerBox.id,
      x: activeLayerBox.x * sx,
      y: activeLayerBox.y * sy,
      w: activeLayerBox.w * sx,
      h: activeLayerBox.h * sy,
    };
  }, [isPlaying, activeLayerBox, selectedLayerId, displayBox, dims]);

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
          ref={frameRef}
          style={{ width: displayBox.width, height: displayBox.height }}
          className="relative"
        >
          {/* Clipped canvas surface */}
          <div
            className={`absolute inset-0 rounded-[4px] overflow-hidden bg-black shadow-2xl shadow-black/80 transition-shadow ${
              isDragOver ? "ring-2 ring-[#e85d35]" : "ring-1 ring-white/15"
            }`}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onDoubleClick={() => {
                setShowMotionHandles(true);
                if (activeClipBounds) {
                  onSelectClip(activeClipBounds.id);
                  onOpenEffectControls?.();
                }
              }}
              className={`w-full h-full block touch-none ${hoverDraggable ? "cursor-move" : "cursor-default"}`}
            />

            {/* Subtle Center Snap Guides */}
            {snapCenter.x && (
              <div className="absolute top-0 bottom-0 left-1/2 -translate-x-1/2 w-px bg-[#38bdf8]/80 pointer-events-none" />
            )}
            {snapCenter.y && (
              <div className="absolute left-0 right-0 top-1/2 -translate-y-1/2 h-px bg-[#38bdf8]/80 pointer-events-none" />
            )}

            {isDragOver && (
              <div className="absolute inset-0 bg-[#e85d35]/18 border-2 border-dashed border-[#e85d35] flex items-center justify-center pointer-events-none">
                <div className="px-4 py-2 rounded-lg bg-[#0b0c10]/90 text-white text-xs font-semibold">
                  Drop to apply on active clip
                </div>
              </div>
            )}
          </div>

          {/* Unclipped Premiere Pro-style Video Clip Transform Bounding Box & Corner Resize Handles */}
          {clipOverlayBox && (
            <div
              style={{
                left: clipOverlayBox.cx - clipOverlayBox.w / 2,
                top: clipOverlayBox.cy - clipOverlayBox.h / 2,
                width: clipOverlayBox.w,
                height: clipOverlayBox.h,
                transform: clipOverlayBox.rotation ? `rotate(${clipOverlayBox.rotation}deg)` : undefined,
              }}
              className="absolute border border-[#38bdf8] pointer-events-none z-20"
            >
              {/* Center Anchor Crosshair */}
              <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full border border-[#38bdf8] bg-[#0b0c10]/60 flex items-center justify-center">
                <div className="w-1 h-1 rounded-full bg-[#38bdf8]" />
              </div>

              {/* Corner Scale Handles (NW, NE, SW, SE) */}
              {[
                { cls: "-left-1.5 -top-1.5 cursor-nwse-resize" },
                { cls: "-right-1.5 -top-1.5 cursor-nesw-resize" },
                { cls: "-left-1.5 -bottom-1.5 cursor-nesw-resize" },
                { cls: "-right-1.5 -bottom-1.5 cursor-nwse-resize" },
              ].map((corner, idx) => (
                <div
                  key={idx}
                  onPointerDown={(e) => startClipScaleDrag(e, clipOverlayBox.id)}
                  title="Drag corner to resize clip scale"
                  className={`absolute ${corner.cls} w-3 h-3 rounded-full bg-white border-2 border-[#38bdf8] shadow-md pointer-events-auto hover:scale-125 transition-transform`}
                />
              ))}
            </div>
          )}

          {/* Unclipped Corner Resize Handles for Selected PiP Layer */}
          {layerOverlayBox && (
            <div
              style={{
                left: layerOverlayBox.x,
                top: layerOverlayBox.y,
                width: layerOverlayBox.w,
                height: layerOverlayBox.h,
              }}
              className="absolute pointer-events-none z-20"
            >
              {[
                { cls: "-left-1.5 -top-1.5 cursor-nwse-resize" },
                { cls: "-right-1.5 -top-1.5 cursor-nesw-resize" },
                { cls: "-left-1.5 -bottom-1.5 cursor-nesw-resize" },
                { cls: "-right-1.5 -bottom-1.5 cursor-nwse-resize" },
              ].map((corner, idx) => (
                <div
                  key={idx}
                  onPointerDown={(e) => startLayerScaleDrag(e, layerOverlayBox.id)}
                  title="Drag corner to resize layer"
                  className={`absolute ${corner.cls} w-3 h-3 rounded-full bg-white border-2 border-[#38bdf8] shadow-md pointer-events-auto hover:scale-125 transition-transform`}
                />
              ))}
            </div>
          )}

          {/* Live Numeric Readout while dragging/scaling */}
          {liveBadge && (
            <div className="absolute top-2.5 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-md bg-[#0b0c10]/92 border border-[#38bdf8]/60 text-[11px] font-mono font-semibold text-[#bae6fd] shadow-lg pointer-events-none z-30 whitespace-nowrap">
              {liveBadge}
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

        {/* Right: Transform Toggle + Preview Quality + Split + Mute */}
        <div className="flex items-center gap-1.5 min-w-[160px] justify-end">
          <button
            onClick={() => setShowMotionHandles((v) => !v)}
            title="Toggle direct on-canvas Motion handles (Move & Scale)"
            className={`p-1.5 rounded-md transition-colors cursor-pointer ${
              showMotionHandles
                ? "text-[#38bdf8] bg-[#38bdf8]/15"
                : "text-[#8a91a6] hover:text-white hover:bg-[#1c202b]"
            }`}
          >
            <Move className="w-3.5 h-3.5" />
          </button>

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
