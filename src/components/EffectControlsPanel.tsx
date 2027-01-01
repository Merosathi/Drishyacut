import React, { useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Diamond,
  FlipHorizontal2,
  FlipVertical2,
  RotateCcw,
  Sparkles,
  Timer,
  X,
} from "lucide-react";
import {
  BlendModeType,
  ColorAdjustments,
  KeyframeProperty,
  KeyframesMap,
  LayerItem,
  SelectedItem,
  TimelineClip,
} from "../types/editor";
import {
  BLEND_MODES,
  DEFAULT_ADJUSTMENTS,
  MOTION_PRESETS,
  VIDEO_EFFECTS,
} from "../data/presets";
import { computeClipTimings, formatShortTime } from "../utils/time";
import {
  clearPropertyKeyframes,
  evaluateKeyframes,
  getAdjacentKeyframeTime,
  getKeyframeAtTime,
  removeKeyframeAtTime,
  upsertKeyframe,
} from "../utils/keyframes";

interface ScrubNumberProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  decimals?: number;
  suffix?: string;
  sensitivity?: number;
  title?: string;
  onChange: (next: number) => void;
}

/**
 * Premiere Pro-style blue scrubbable numeric control.
 * Drag horizontally to scrub smoothly (Shift = 5x faster, Alt = 0.2x precision).
 * Double-click to type an exact value.
 */
function ScrubNumber({
  value,
  min,
  max,
  step = 0.1,
  decimals = 1,
  suffix = "",
  sensitivity = 0.5,
  title = "Drag left/right to scrub · Double-click to type",
  onChange,
}: ScrubNumberProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const dragRef = useRef<{ startX: number; startVal: number } | null>(null);

  const clamp = (v: number) => Math.max(min, Math.min(max, v));

  if (editing) {
    return (
      <input
        type="number"
        autoFocus
        step={step}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={() => {
          const parsed = parseFloat(draft);
          if (Number.isFinite(parsed)) onChange(clamp(parsed));
          setEditing(false);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            const parsed = parseFloat(draft);
            if (Number.isFinite(parsed)) onChange(clamp(parsed));
            setEditing(false);
          } else if (e.key === "Escape") {
            setEditing(false);
          }
        }}
        className="w-[58px] bg-[#0c0e13] border border-[#38bdf8] rounded px-1 py-0.5 font-mono text-[11px] text-white outline-none text-right"
      />
    );
  }

  return (
    <span
      title={title}
      onDoubleClick={() => {
        setDraft(value.toFixed(decimals));
        setEditing(true);
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = { startX: e.clientX, startVal: value };
      }}
      onPointerMove={(e) => {
        if (!dragRef.current) return;
        const dx = e.clientX - dragRef.current.startX;
        const mult = e.shiftKey ? 5 : e.altKey ? 0.2 : 1;
        const next = clamp(dragRef.current.startVal + dx * sensitivity * mult);
        onChange(Number(next.toFixed(decimals)));
      }}
      onPointerUp={() => {
        dragRef.current = null;
      }}
      onPointerCancel={() => {
        dragRef.current = null;
      }}
      className="font-mono text-[11px] font-medium text-[#38bdf8] hover:text-[#7dd3fc] hover:underline decoration-dashed underline-offset-2 cursor-ew-resize select-none px-0.5 rounded hover:bg-[#38bdf8]/10 transition-colors"
    >
      {value.toFixed(decimals)}
      {suffix}
    </span>
  );
}

interface EffectControlsPanelProps {
  selected: SelectedItem;
  clips: TimelineClip[];
  layers: LayerItem[];
  canvasWidth: number;
  canvasHeight: number;
  currentTime: number;
  onSeek: (time: number) => void;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>, discrete?: boolean) => void;
  onUpdateLayer: (id: string, patch: Partial<LayerItem>, discrete?: boolean) => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5, 2, 4];

const COLOR_ROWS: Array<{
  key: keyof ColorAdjustments;
  label: string;
  min: number;
  max: number;
  unit: string;
}> = [
  { key: "brightness", label: "Brightness", min: 50, max: 150, unit: "%" },
  { key: "contrast", label: "Contrast", min: 50, max: 150, unit: "%" },
  { key: "saturation", label: "Saturation", min: 0, max: 200, unit: "%" },
  { key: "temperature", label: "Temp", min: -50, max: 50, unit: "" },
  { key: "fade", label: "Matte", min: 0, max: 60, unit: "%" },
  { key: "blur", label: "Blur", min: 0, max: 20, unit: "px" },
  { key: "vignette", label: "Vignette", min: 0, max: 100, unit: "%" },
];

export function EffectControlsPanel({
  selected,
  clips,
  layers,
  canvasWidth,
  canvasHeight,
  currentTime,
  onSeek,
  onUpdateClip,
  onUpdateLayer,
}: EffectControlsPanelProps) {
  const [motionOpen, setMotionOpen] = useState(true);
  const [opacityOpen, setOpacityOpen] = useState(true);
  const [timeOpen, setTimeOpen] = useState(true);
  const [colorOpen, setColorOpen] = useState(false);
  const [fxOpen, setFxOpen] = useState(true);
  const rulerRef = useRef<HTMLDivElement | null>(null);

  const safeW = Math.max(240, canvasWidth || 1920);
  const safeH = Math.max(240, canvasHeight || 1080);

  const clipTimings = useMemo(() => computeClipTimings(clips), [clips]);

  const target = useMemo(() => {
    if (selected?.kind === "layer") {
      const layer = layers.find((l) => l.id === selected.id);
      if (layer) {
        return {
          kind: "layer" as const,
          layer,
          startTime: layer.startTime,
          duration: layer.duration,
          name: layer.name,
          keyframes: layer.keyframes || {},
        };
      }
    }
    if (selected?.kind === "clip") {
      const timing = clipTimings.find((t) => t.clip.id === selected.id);
      if (timing) {
        return {
          kind: "clip" as const,
          clip: timing.clip,
          startTime: timing.startTime,
          duration: timing.clip.duration,
          name: timing.clip.name,
          keyframes: timing.clip.keyframes || {},
        };
      }
    }
    return null;
  }, [selected, layers, clipTimings]);

  if (!target) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-5 text-center">
        <Sparkles className="w-6 h-6 text-[#565d72] mb-2.5" />
        <h3 className="text-xs font-semibold text-[#e6e8f0] mb-1">Effect Controls</h3>
        <p className="text-[11px] text-[#8a91a6] leading-relaxed">
          Select a video clip, photo, or overlay layer on the timeline to scrub Position, Scale, Rotation, Opacity, Blend Mode, and keyframes.
        </p>
      </div>
    );
  }

  const duration = Math.max(0.5, target.duration);
  const localTime = Math.max(0, Math.min(duration, currentTime - target.startTime));
  const playheadPct = Math.max(0, Math.min(100, (localTime / duration) * 100));

  const scrubLocalRuler = (clientX: number) => {
    const el = rulerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(target.startTime + ratio * duration);
  };

  const applyKeyframes = (nextKf: KeyframesMap, discrete = true) => {
    if (target.kind === "clip") {
      onUpdateClip(target.clip.id, { keyframes: nextKf }, discrete);
    } else {
      onUpdateLayer(target.layer.id, { keyframes: nextKf }, discrete);
    }
  };

  const setPropValue = (prop: KeyframeProperty, value: number) => {
    const kfPoints = target.keyframes[prop];
    const hasStopwatch = Boolean(kfPoints && kfPoints.length > 0);
    const nextKf = hasStopwatch ? upsertKeyframe(target.keyframes, prop, localTime, value) : target.keyframes;

    if (target.kind === "clip") {
      const patch: Partial<TimelineClip> = { keyframes: nextKf };
      if (prop === "x") patch.posX = value;
      else if (prop === "y") patch.posY = value;
      else if (prop === "scale") patch.scale = value;
      else if (prop === "rotation") patch.rotation = value;
      else if (prop === "opacity") patch.opacity = value;
      onUpdateClip(target.clip.id, patch);
    } else {
      const patch: Partial<LayerItem> = { keyframes: nextKf };
      if (prop === "x") patch.x = value;
      else if (prop === "y") patch.y = value;
      else if (prop === "scale") patch.scale = value;
      else if (prop === "rotation") patch.rotation = value;
      else if (prop === "opacity") patch.opacity = value;
      onUpdateLayer(target.layer.id, patch);
    }
  };

  const toggleStopwatch = (prop: KeyframeProperty, currentValue: number) => {
    const kfPoints = target.keyframes[prop];
    if (kfPoints && kfPoints.length > 0) {
      applyKeyframes(clearPropertyKeyframes(target.keyframes, prop), true);
    } else {
      applyKeyframes(upsertKeyframe(target.keyframes, prop, localTime, currentValue), true);
    }
  };

  const toggleKeyframeAtPlayhead = (prop: KeyframeProperty, currentValue: number) => {
    const existing = getKeyframeAtTime(target.keyframes[prop], localTime);
    if (existing) {
      applyKeyframes(removeKeyframeAtTime(target.keyframes, prop, localTime), true);
    } else {
      applyKeyframes(upsertKeyframe(target.keyframes, prop, localTime, currentValue), true);
    }
  };

  const jumpToAdjacent = (prop: KeyframeProperty, dir: "prev" | "next") => {
    const t = getAdjacentKeyframeTime(target.keyframes[prop], localTime, dir);
    if (t !== null) onSeek(target.startTime + t);
  };

  const currentX =
    target.kind === "clip"
      ? evaluateKeyframes(target.keyframes.x, localTime, target.clip.posX ?? 0.5)
      : evaluateKeyframes(target.keyframes.x, localTime, target.layer.x);
  const currentY =
    target.kind === "clip"
      ? evaluateKeyframes(target.keyframes.y, localTime, target.clip.posY ?? 0.5)
      : evaluateKeyframes(target.keyframes.y, localTime, target.layer.y);
  const currentScalePct =
    target.kind === "clip"
      ? evaluateKeyframes(target.keyframes.scale, localTime, target.clip.scale ?? 100)
      : evaluateKeyframes(target.keyframes.scale, localTime, target.layer.scale) * 100;
  const currentRot =
    target.kind === "clip"
      ? evaluateKeyframes(target.keyframes.rotation, localTime, target.clip.rotation ?? 0)
      : evaluateKeyframes(target.keyframes.rotation, localTime, target.layer.rotation);
  const currentOpacity =
    target.kind === "clip"
      ? evaluateKeyframes(target.keyframes.opacity, localTime, target.clip.opacity)
      : evaluateKeyframes(target.keyframes.opacity, localTime, target.layer.opacity);

  const posXPx = currentX * safeW;
  const posYPx = currentY * safeH;
  const posStopwatchOn =
    Boolean(target.keyframes.x?.length) || Boolean(target.keyframes.y?.length);

  const adj: ColorAdjustments = {
    ...DEFAULT_ADJUSTMENTS,
    ...(target.kind === "clip" ? target.clip.adjustments : target.layer.adjustments),
  };

  const activeBlendMode: BlendModeType =
    target.kind === "clip" ? target.clip.blendMode || "source-over" : target.layer.blendMode || "source-over";

  const renderKeyframeRow = (opts: {
    prop: KeyframeProperty;
    label: string;
    scrubValue: number;
    min: number;
    max: number;
    step: number;
    decimals?: number;
    suffix?: string;
    sensitivity?: number;
    rawValueForKf: number;
    onValueChange: (val: number) => void;
    onReset: () => void;
    showSlider?: boolean;
  }) => {
    const points = target.keyframes[opts.prop] || [];
    const stopwatchOn = points.length > 0;
    const atKf = Boolean(getKeyframeAtTime(points, localTime));
    const prevT = getAdjacentKeyframeTime(points, localTime, "prev");
    const nextT = getAdjacentKeyframeTime(points, localTime, "next");

    return (
      <div className="space-y-1 py-1.5 border-b border-[#1d202b] last:border-b-0">
        <div className="flex items-center justify-between gap-1">
          <div className="flex items-center gap-1 min-w-0">
            <button
              onClick={() => toggleStopwatch(opts.prop, opts.rawValueForKf)}
              title={stopwatchOn ? "Disable keyframes for this property" : "Toggle animation (add keyframe)"}
              className={`p-0.5 rounded cursor-pointer transition-colors ${
                stopwatchOn ? "text-[#38bdf8]" : "text-[#5f677d] hover:text-white"
              }`}
            >
              <Timer className="w-3 h-3" />
            </button>
            <span className="text-[11px] text-[#c8cddb] truncate">{opts.label}</span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <ScrubNumber
              value={opts.scrubValue}
              min={opts.min}
              max={opts.max}
              step={opts.step}
              decimals={opts.decimals ?? 1}
              suffix={opts.suffix ?? ""}
              sensitivity={opts.sensitivity ?? 0.5}
              onChange={opts.onValueChange}
            />
            {stopwatchOn && (
              <div className="flex items-center gap-0.5">
                <button
                  onClick={() => jumpToAdjacent(opts.prop, "prev")}
                  disabled={prevT === null}
                  title="Previous keyframe"
                  className="p-0.5 text-[#9096a8] hover:text-white disabled:opacity-25 cursor-pointer"
                >
                  <ChevronLeft className="w-2.5 h-2.5" />
                </button>
                <button
                  onClick={() => toggleKeyframeAtPlayhead(opts.prop, opts.rawValueForKf)}
                  title={atKf ? "Remove keyframe at playhead" : "Add keyframe at playhead"}
                  className={`p-0.5 cursor-pointer ${atKf ? "text-[#38bdf8]" : "text-[#6d748a] hover:text-white"}`}
                >
                  <Diamond className={`w-2.5 h-2.5 ${atKf ? "fill-[#38bdf8]" : ""}`} />
                </button>
                <button
                  onClick={() => jumpToAdjacent(opts.prop, "next")}
                  disabled={nextT === null}
                  title="Next keyframe"
                  className="p-0.5 text-[#9096a8] hover:text-white disabled:opacity-25 cursor-pointer"
                >
                  <ChevronRight className="w-2.5 h-2.5" />
                </button>
              </div>
            )}
            <button
              onClick={opts.onReset}
              title="Reset parameter"
              className="p-0.5 text-[#5f677d] hover:text-white cursor-pointer"
            >
              <RotateCcw className="w-2.5 h-2.5" />
            </button>
          </div>
        </div>

        {(opts.showSlider ?? true) && (
          <input
            type="range"
            min={opts.min}
            max={opts.max}
            step={opts.step}
            value={Math.max(opts.min, Math.min(opts.max, opts.scrubValue))}
            onChange={(e) => opts.onValueChange(parseFloat(e.target.value))}
            className="studio-slider w-full"
          />
        )}

        {stopwatchOn && (
          <div className="relative h-3 rounded bg-[#0c0e13] border border-[#222634] mt-0.5">
            <div
              className="absolute top-0 bottom-0 w-px bg-[#e85d35] pointer-events-none"
              style={{ left: `${playheadPct}%` }}
            />
            {points.map((pt) => {
              const pct = Math.max(0, Math.min(100, (pt.time / duration) * 100));
              const isHere = Math.abs(pt.time - localTime) <= 0.08;
              return (
                <button
                  key={pt.id}
                  onClick={() => onSeek(target.startTime + pt.time)}
                  title={`${opts.label} keyframe at ${pt.time.toFixed(2)}s`}
                  style={{ left: `${pct}%` }}
                  className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-2 h-2 rotate-45 cursor-pointer transition-transform hover:scale-125 ${
                    isHere ? "bg-[#38bdf8] ring-1 ring-white" : "bg-[#9096a8] hover:bg-[#38bdf8]"
                  }`}
                />
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Target Header + Local Time Ruler */}
      <div className="px-3 py-2 border-b border-[#232734] bg-[#0f1117] space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-white truncate">{target.name}</span>
          <span className="font-mono text-[#8a91a6] shrink-0">
            {formatShortTime(localTime)} / {formatShortTime(duration)}
          </span>
        </div>

        {/* Mini Interactive Keyframe Timeline */}
        <div
          ref={rulerRef}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            scrubLocalRuler(e.clientX);
          }}
          onPointerMove={(e) => {
            if (e.buttons === 1) scrubLocalRuler(e.clientX);
          }}
          title="Scrub inside selected clip/layer"
          className="relative h-5 rounded bg-[#161922] border border-[#2a2f3e] cursor-ew-resize overflow-hidden"
        >
          <div className="absolute inset-x-0 bottom-0 flex justify-between px-1.5 text-[9px] font-mono text-[#6d748a] pointer-events-none">
            <span>0.0s</span>
            <span>{(duration / 2).toFixed(1)}s</span>
            <span>{duration.toFixed(1)}s</span>
          </div>
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-[#e85d35] pointer-events-none"
            style={{ left: `${playheadPct}%` }}
          />
        </div>
      </div>

      {/* Collapsible Premiere Pro Effect Control Groups */}
      <div className="flex-1 overflow-y-auto divide-y divide-[#232734]">
        {/* MOTION */}
        <div>
          <div className="px-3 py-2 bg-[#161922] flex items-center justify-between">
            <button
              onClick={() => setMotionOpen((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              {motionOpen ? <ChevronDown className="w-3.5 h-3.5 text-[#9096a8]" /> : <ChevronRight className="w-3.5 h-3.5 text-[#9096a8]" />}
              <span className="text-[10px] font-mono text-[#38bdf8]">fx</span>
              <span>Motion</span>
            </button>
            <button
              onClick={() => {
                if (target.kind === "clip") {
                  onUpdateClip(target.clip.id, { posX: 0.5, posY: 0.5, scale: 100, rotation: 0, flipH: false, flipV: false, keyframes: {} }, true);
                } else {
                  onUpdateLayer(target.layer.id, { x: 0.5, y: 0.5, scale: 0.35, rotation: 0, flipH: false, flipV: false, keyframes: {} }, true);
                }
              }}
              title="Reset Motion & Keyframes"
              className="text-[10px] text-[#8a91a6] hover:text-white flex items-center gap-0.5 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>
          {motionOpen && (
            <div className="px-3 py-2 space-y-1">
              {/* Premiere Pro-style side-by-side pixel Position X / Y row */}
              <div className="py-1.5 border-b border-[#1d202b] space-y-1">
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => {
                        if (posStopwatchOn) {
                          const cleared = clearPropertyKeyframes(
                            clearPropertyKeyframes(target.keyframes, "x"),
                            "y"
                          );
                          applyKeyframes(cleared, true);
                        } else {
                          const withX = upsertKeyframe(target.keyframes, "x", localTime, currentX);
                          applyKeyframes(upsertKeyframe(withX, "y", localTime, currentY), true);
                        }
                      }}
                      title="Toggle Position keyframes"
                      className={`p-0.5 rounded cursor-pointer transition-colors ${
                        posStopwatchOn ? "text-[#38bdf8]" : "text-[#5f677d] hover:text-white"
                      }`}
                    >
                      <Timer className="w-3 h-3" />
                    </button>
                    <span className="text-[11px] text-[#c8cddb]">Position</span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <ScrubNumber
                      value={posXPx}
                      min={-safeW}
                      max={safeW * 2}
                      step={1}
                      decimals={1}
                      sensitivity={2.5}
                      title="Position X (px) — drag or double-click"
                      onChange={(px) => setPropValue("x", px / safeW)}
                    />
                    <ScrubNumber
                      value={posYPx}
                      min={-safeH}
                      max={safeH * 2}
                      step={1}
                      decimals={1}
                      sensitivity={2.5}
                      title="Position Y (px) — drag or double-click"
                      onChange={(px) => setPropValue("y", px / safeH)}
                    />
                    <button
                      onClick={() => {
                        setPropValue("x", 0.5);
                        setPropValue("y", 0.5);
                      }}
                      title="Center Position"
                      className="p-0.5 text-[#5f677d] hover:text-white cursor-pointer"
                    >
                      <RotateCcw className="w-2.5 h-2.5" />
                    </button>
                  </div>
                </div>
                <p className="text-[9px] text-[#6d748a] pl-5">
                  Drag directly on preview monitor or scrub blue numbers
                </p>
              </div>

              {renderKeyframeRow({
                prop: "scale",
                label: "Scale",
                scrubValue: currentScalePct,
                min: target.kind === "layer" ? 8 : 20,
                max: 400,
                step: 0.5,
                decimals: 1,
                suffix: "%",
                sensitivity: 0.4,
                rawValueForKf: target.kind === "layer" ? currentScalePct / 100 : currentScalePct,
                onValueChange: (v) => setPropValue("scale", target.kind === "layer" ? v / 100 : v),
                onReset: () => setPropValue("scale", target.kind === "layer" ? 0.35 : 100),
              })}

              {renderKeyframeRow({
                prop: "rotation",
                label: "Rotation",
                scrubValue: currentRot,
                min: -360,
                max: 360,
                step: 0.5,
                decimals: 1,
                suffix: "°",
                sensitivity: 0.5,
                rawValueForKf: currentRot,
                onValueChange: (v) => setPropValue("rotation", v),
                onReset: () => setPropValue("rotation", 0),
              })}

              <div className="grid grid-cols-2 gap-1.5 pt-1.5">
                <button
                  onClick={() =>
                    target.kind === "clip"
                      ? onUpdateClip(target.clip.id, { flipH: !target.clip.flipH }, true)
                      : onUpdateLayer(target.layer.id, { flipH: !target.layer.flipH }, true)
                  }
                  className={`py-1 rounded text-[10px] border flex items-center justify-center gap-1 cursor-pointer ${
                    (target.kind === "clip" ? target.clip.flipH : target.layer.flipH)
                      ? "bg-[#38bdf8]/20 border-[#38bdf8] text-white"
                      : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8]"
                  }`}
                >
                  <FlipHorizontal2 className="w-3 h-3" />
                  Flip H
                </button>
                <button
                  onClick={() =>
                    target.kind === "clip"
                      ? onUpdateClip(target.clip.id, { flipV: !target.clip.flipV }, true)
                      : onUpdateLayer(target.layer.id, { flipV: !target.layer.flipV }, true)
                  }
                  className={`py-1 rounded text-[10px] border flex items-center justify-center gap-1 cursor-pointer ${
                    (target.kind === "clip" ? target.clip.flipV : target.layer.flipV)
                      ? "bg-[#38bdf8]/20 border-[#38bdf8] text-white"
                      : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8]"
                  }`}
                >
                  <FlipVertical2 className="w-3 h-3" />
                  Flip V
                </button>
              </div>
            </div>
          )}
        </div>

        {/* OPACITY & BLEND MODE (for both clips and layers) */}
        <div>
          <button
            onClick={() => setOpacityOpen((v) => !v)}
            className="w-full px-3 py-2 bg-[#161922] flex items-center gap-1.5 text-xs font-semibold text-white cursor-pointer"
          >
            {opacityOpen ? <ChevronDown className="w-3.5 h-3.5 text-[#9096a8]" /> : <ChevronRight className="w-3.5 h-3.5 text-[#9096a8]" />}
            <span className="text-[10px] font-mono text-[#38bdf8]">fx</span>
            <span>Opacity</span>
          </button>
          {opacityOpen && (
            <div className="px-3 py-2 space-y-2">
              {renderKeyframeRow({
                prop: "opacity",
                label: "Opacity",
                scrubValue: currentOpacity,
                min: 0,
                max: 100,
                step: 1,
                decimals: 1,
                suffix: "%",
                sensitivity: 0.4,
                rawValueForKf: currentOpacity,
                onValueChange: (v) => setPropValue("opacity", v),
                onReset: () => setPropValue("opacity", 100),
              })}

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <label className="text-[11px] text-[#9ea5b8]">Blend Mode</label>
                <select
                  value={activeBlendMode}
                  onChange={(e) => {
                    const bm = e.target.value as BlendModeType;
                    if (target.kind === "clip") onUpdateClip(target.clip.id, { blendMode: bm }, true);
                    else onUpdateLayer(target.layer.id, { blendMode: bm }, true);
                  }}
                  className="bg-[#1a1d26] border border-[#2a2f3e] rounded px-2 py-1 text-[11px] text-white outline-none cursor-pointer"
                >
                  {BLEND_MODES.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </div>
            </div>
          )}
        </div>

        {/* TIME REMAPPING */}
        {target.kind === "clip" && (
          <div>
            <button
              onClick={() => setTimeOpen((v) => !v)}
              className="w-full px-3 py-2 bg-[#161922] flex items-center gap-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              {timeOpen ? <ChevronDown className="w-3.5 h-3.5 text-[#9096a8]" /> : <ChevronRight className="w-3.5 h-3.5 text-[#9096a8]" />}
              <span className="text-[10px] font-mono text-[#38bdf8]">fx</span>
              <span>Time Remapping</span>
            </button>
            {timeOpen && (
              <div className="px-3 py-2.5 space-y-2.5">
                <div>
                  <div className="flex items-center justify-between text-[11px] mb-1.5">
                    <span className="text-[#9ea5b8]">Speed</span>
                    <ScrubNumber
                      value={(target.clip.speed || 1) * 100}
                      min={25}
                      max={400}
                      step={5}
                      decimals={0}
                      suffix="%"
                      sensitivity={1.0}
                      onChange={(pct) => onUpdateClip(target.clip.id, { speed: Number((pct / 100).toFixed(2)) })}
                    />
                  </div>
                  <div className="grid grid-cols-6 gap-1">
                    {SPEED_OPTIONS.map((spd) => (
                      <button
                        key={spd}
                        onClick={() => onUpdateClip(target.clip.id, { speed: spd }, true)}
                        className={`py-1 rounded text-[10px] font-mono border cursor-pointer ${
                          Math.abs((target.clip.speed || 1) - spd) < 0.01
                            ? "bg-[#e85d35]/20 border-[#e85d35] text-white"
                            : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8]"
                        }`}
                      >
                        {spd}x
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-[10px] text-[#9ea5b8] mb-1">Auto Motion</label>
                  <div className="grid grid-cols-3 gap-1">
                    {MOTION_PRESETS.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => onUpdateClip(target.clip.id, { motion: m.id }, true)}
                        className={`py-1 rounded text-[10px] border cursor-pointer ${
                          target.clip.motion === m.id
                            ? "bg-[#e85d35]/20 border-[#e85d35] text-white"
                            : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8]"
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* LUMETRI COLOR */}
        <div>
          <div className="px-3 py-2 bg-[#161922] flex items-center justify-between">
            <button
              onClick={() => setColorOpen((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              {colorOpen ? <ChevronDown className="w-3.5 h-3.5 text-[#9096a8]" /> : <ChevronRight className="w-3.5 h-3.5 text-[#9096a8]" />}
              <span className="text-[10px] font-mono text-[#d4a24c]">fx</span>
              <span>Lumetri Color</span>
            </button>
            <button
              onClick={() =>
                target.kind === "clip"
                  ? onUpdateClip(target.clip.id, { filter: "original", adjustments: { ...DEFAULT_ADJUSTMENTS } }, true)
                  : onUpdateLayer(target.layer.id, { filter: "original", adjustments: { ...DEFAULT_ADJUSTMENTS } }, true)
              }
              className="text-[10px] text-[#8a91a6] hover:text-white cursor-pointer"
            >
              Reset
            </button>
          </div>
          {colorOpen && (
            <div className="px-3 py-2.5 space-y-2">
              {COLOR_ROWS.map(({ key, label, min, max, unit }) => (
                <div key={key}>
                  <div className="flex justify-between text-[10px] mb-0.5">
                    <span className="text-[#9ea5b8]">{label}</span>
                    <span className="font-mono text-white">
                      {Number(adj[key] ?? 0) > 0 && key === "temperature" ? `+${adj[key]}` : adj[key]}
                      {unit}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    value={Number(adj[key] ?? 0)}
                    onChange={(e) => {
                      const nextAdj = { ...adj, [key]: parseInt(e.target.value, 10) };
                      if (target.kind === "clip") onUpdateClip(target.clip.id, { adjustments: nextAdj });
                      else onUpdateLayer(target.layer.id, { adjustments: nextAdj });
                    }}
                    className="studio-slider w-full"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* APPLIED EFFECTS STACK */}
        {target.kind === "clip" && (
          <div>
            <button
              onClick={() => setFxOpen((v) => !v)}
              className="w-full px-3 py-2 bg-[#161922] flex items-center gap-1.5 text-xs font-semibold text-white cursor-pointer"
            >
              {fxOpen ? <ChevronDown className="w-3.5 h-3.5 text-[#9096a8]" /> : <ChevronRight className="w-3.5 h-3.5 text-[#9096a8]" />}
              <span className="text-[10px] font-mono text-[#e85d35]">fx</span>
              <span>Applied Effects ({target.clip.effects.length})</span>
            </button>
            {fxOpen && (
              <div className="px-3 py-2.5 space-y-2">
                {target.clip.effects.length === 0 ? (
                  <p className="text-[10px] text-[#6d748a]">
                    Drag effects from the Effects tab onto this clip to control them here.
                  </p>
                ) : (
                  target.clip.effects.map((fx) => {
                    const preset = VIDEO_EFFECTS.find((p) => p.id === fx.id);
                    return (
                      <div key={fx.id} className="p-2 rounded bg-[#181b24] border border-[#262a36] space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="text-white font-medium">{preset?.label || fx.id}</span>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[#9ea5b8]">{fx.intensity}%</span>
                            <button
                              onClick={() =>
                                onUpdateClip(
                                  target.clip.id,
                                  { effects: target.clip.effects.filter((i) => i.id !== fx.id) },
                                  true
                                )
                              }
                              className="text-[#7e8599] hover:text-red-400 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={100}
                          value={fx.intensity}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            onUpdateClip(target.clip.id, {
                              effects: target.clip.effects.map((i) =>
                                i.id === fx.id ? { ...i, intensity: val } : i
                              ),
                            });
                          }}
                          className="studio-slider w-full"
                        />
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
