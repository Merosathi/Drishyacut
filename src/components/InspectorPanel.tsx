import {
  ArrowDown,
  ArrowUp,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  FlipHorizontal2,
  FlipVertical2,
  Layers,
  Lock,
  Mic,
  RotateCcw,
  Scissors,
  Sliders,
  Sparkles,
  Trash2,
  Type,
  Unlock,
  Volume2,
  VolumeX,
  Wand2,
  X,
} from "lucide-react";
import {
  AudioEffectId,
  AudioFadeCurve,
  AudioTrackItem,
  BackgroundRemovalConfig,
  BgRemovalMode,
  BgReplaceType,
  BlendModeType,
  ColorAdjustments,
  LayerItem,
  MediaAsset,
  SelectedItem,
  TextOverlay,
  TimelineClip,
} from "../types/editor";
import {
  AUDIO_EFFECTS,
  AUDIO_FADE_CURVES,
  BG_GRADIENT_PRESETS,
  BLEND_MODES,
  COLOR_FILTERS,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_BG_REMOVAL,
  MOTION_PRESETS,
  PHOTO_TEMPLATES,
  TEXT_TEMPLATES,
  TRANSITION_PRESETS,
  VIDEO_EFFECTS,
} from "../data/presets";
import { ColorGradingPanel } from "./studio/ColorGradingPanel";
import { STUDIO_EFFECT_MAP } from "../data/studio/effectsLibrary";
import { useState } from "react";
import { EffectControlsPanel } from "./EffectControlsPanel";

interface InspectorPanelProps {
  selected: SelectedItem;
  clips: TimelineClip[];
  layers: LayerItem[];
  texts: TextOverlay[];
  audioTracks: AudioTrackItem[];
  mediaLibrary: MediaAsset[];
  canvasWidth: number;
  canvasHeight: number;
  currentTime: number;
  panelMode?: "inspector" | "effect-controls";
  onPanelModeChange?: (mode: "inspector" | "effect-controls") => void;
  onSeek: (time: number) => void;
  onUpdateClip: (id: string, patch: Partial<TimelineClip>, discrete?: boolean) => void;
  onApplyColorToAllClips: (filter: TimelineClip["filter"], adjustments: ColorAdjustments) => void;
  onApplyTransitionAll: (type: TimelineClip["transitionOut"]["type"], duration: number) => void;
  onDeleteClip: (id: string) => void;
  onDuplicateClip: (id: string) => void;
  onSplitAtPlayhead: () => void;
  onUpdateLayer: (id: string, patch: Partial<LayerItem>, discrete?: boolean) => void;
  onDeleteLayer: (id: string) => void;
  onDuplicateLayer: (id: string) => void;
  onReorderLayer: (id: string, direction: "up" | "down") => void;
  onUpdateText: (id: string, patch: Partial<TextOverlay>, discrete?: boolean) => void;
  onDeleteText: (id: string) => void;
  onDuplicateText: (id: string) => void;
  onUpdateAudio: (id: string, patch: Partial<AudioTrackItem>, discrete?: boolean) => void;
  onDeleteAudio: (id: string) => void;
  onDuplicateAudio: (id: string) => void;
  onAutoCrossfadeAudio: () => void;
  onTranscribeAudioTrack: (track: AudioTrackItem) => void;
  onOneClickCleanAudio?: (trackId: string) => Promise<void> | void;
  onOpenAuditionEditor?: (track: AudioTrackItem) => void;
}

const SPEED_OPTIONS = [0.25, 0.5, 1, 1.5, 2, 4];

const LUMETRI_SLIDERS: Array<{
  key: keyof ColorAdjustments;
  label: string;
  min: number;
  max: number;
  unit: string;
}> = [
  { key: "brightness", label: "Brightness", min: 50, max: 150, unit: "%" },
  { key: "contrast", label: "Contrast", min: 50, max: 150, unit: "%" },
  { key: "saturation", label: "Saturation", min: 0, max: 200, unit: "%" },
  { key: "temperature", label: "Temperature", min: -50, max: 50, unit: "" },
  { key: "fade", label: "Matte Fade", min: 0, max: 60, unit: "%" },
  { key: "blur", label: "Blur", min: 0, max: 20, unit: "px" },
  { key: "vignette", label: "Vignette", min: 0, max: 100, unit: "%" },
];

export function InspectorPanel({
  selected,
  clips,
  layers,
  texts,
  audioTracks,
  mediaLibrary,
  canvasWidth,
  canvasHeight,
  currentTime,
  panelMode: controlledPanelMode,
  onPanelModeChange,
  onSeek,
  onUpdateClip,
  onApplyColorToAllClips,
  onApplyTransitionAll,
  onDeleteClip,
  onDuplicateClip,
  onSplitAtPlayhead,
  onUpdateLayer,
  onDeleteLayer,
  onDuplicateLayer,
  onReorderLayer,
  onUpdateText,
  onDeleteText,
  onDuplicateText,
  onUpdateAudio,
  onDeleteAudio,
  onDuplicateAudio,
  onAutoCrossfadeAudio,
  onTranscribeAudioTrack,
  onOneClickCleanAudio,
  onOpenAuditionEditor,
}: InspectorPanelProps) {
  const [internalPanelMode, setInternalPanelMode] = useState<"inspector" | "effect-controls">("inspector");
  const [cleaningAudio, setCleaningAudio] = useState(false);
  const panelMode = controlledPanelMode ?? internalPanelMode;
  const setPanelMode = onPanelModeChange ?? setInternalPanelMode;
  const imageAssets = mediaLibrary.filter((m) => m.type === "image");

  const modeTabs = (
    <div className="shrink-0 grid grid-cols-2 border-b border-[#232734] bg-[#0e1015]">
      <button
        onClick={() => setPanelMode("inspector")}
        className={`py-2 text-[11px] font-semibold transition-colors cursor-pointer border-b-2 ${
          panelMode === "inspector"
            ? "border-[#e85d35] text-white bg-[#13151b]"
            : "border-transparent text-[#8a91a6] hover:text-white"
        }`}
      >
        Inspector
      </button>
      <button
        onClick={() => setPanelMode("effect-controls")}
        className={`py-2 text-[11px] font-semibold transition-colors cursor-pointer border-b-2 ${
          panelMode === "effect-controls"
            ? "border-[#38bdf8] text-white bg-[#13151b]"
            : "border-transparent text-[#8a91a6] hover:text-white"
        }`}
      >
        Effect Controls
      </button>
    </div>
  );

  if (panelMode === "effect-controls") {
    return (
      <aside className="w-[292px] shrink-0 hidden lg:flex flex-col bg-[#13151b] border-l border-[#232734] overflow-hidden">
        {modeTabs}
        <EffectControlsPanel
          selected={selected}
          clips={clips}
          layers={layers}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          currentTime={currentTime}
          onSeek={onSeek}
          onUpdateClip={onUpdateClip}
          onUpdateLayer={onUpdateLayer}
        />
      </aside>
    );
  }

  if (!selected) {
    return (
      <aside className="w-[292px] shrink-0 hidden lg:flex flex-col bg-[#13151b] border-l border-[#232734] overflow-hidden">
        {modeTabs}
        <div className="flex-1 p-5 flex flex-col items-center justify-center text-center">
          <Sliders className="w-6 h-6 text-[#565d72] mb-3" />
          <h3 className="text-sm font-semibold text-[#e6e8f0] mb-1">Inspector</h3>
          <p className="text-xs text-[#8a91a6] leading-relaxed">
            Select a clip, overlay layer, transition, text design, or audio track to edit transform, speed, Lumetri color, effects, or background removal.
          </p>
        </div>
      </aside>
    );
  }

  // LAYER / PiP INSPECTOR
  if (selected.kind === "layer") {
    const layer = layers.find((l) => l.id === selected.id);
    if (!layer) return null;
    const layerIndex = layers.findIndex((l) => l.id === layer.id);
    const adj: ColorAdjustments = { ...DEFAULT_ADJUSTMENTS, ...layer.adjustments };
    const bgRem: BackgroundRemovalConfig = layer.bgRemoval || DEFAULT_BG_REMOVAL;

    return (
      <aside className="w-[292px] shrink-0 hidden lg:flex flex-col bg-[#13151b] border-l border-[#232734] overflow-hidden">
        {modeTabs}
        <div className="px-4 py-3 border-b border-[#232734] flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 min-w-0">
            <Layers className="w-4 h-4 text-[#38bdf8] shrink-0" />
            <h3 className="text-sm font-semibold text-white truncate">{layer.name}</h3>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              onClick={() => onUpdateLayer(layer.id, { visible: !layer.visible })}
              title={layer.visible ? "Hide layer" : "Show layer"}
              className="p-1.5 rounded text-[#9096a8] hover:text-white hover:bg-[#1e222e] cursor-pointer"
            >
              {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5 text-[#e85d35]" />}
            </button>
            <button
              onClick={() => onUpdateLayer(layer.id, { locked: !layer.locked })}
              title={layer.locked ? "Unlock layer" : "Lock layer"}
              className="p-1.5 rounded text-[#9096a8] hover:text-white hover:bg-[#1e222e] cursor-pointer"
            >
              {layer.locked ? <Lock className="w-3.5 h-3.5 text-[#d4a24c]" /> : <Unlock className="w-3.5 h-3.5" />}
            </button>
            <button onClick={() => onDuplicateLayer(layer.id)} title="Duplicate" className="p-1.5 rounded text-[#9096a8] hover:text-white hover:bg-[#1e222e] cursor-pointer">
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => onDeleteLayer(layer.id)} title="Delete" className="p-1.5 rounded text-[#9096a8] hover:text-red-400 hover:bg-[#1e222e] cursor-pointer">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Z-Order */}
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => onReorderLayer(layer.id, "up")}
              disabled={layerIndex === layers.length - 1}
              className="py-1.5 px-2 rounded-md bg-[#1a1d26] hover:bg-[#232836] border border-[#2a2f3e] text-[11px] font-medium text-[#d2d6e3] flex items-center justify-center gap-1 disabled:opacity-35 cursor-pointer"
            >
              <ArrowUp className="w-3 h-3" />
              Bring Forward
            </button>
            <button
              onClick={() => onReorderLayer(layer.id, "down")}
              disabled={layerIndex === 0}
              className="py-1.5 px-2 rounded-md bg-[#1a1d26] hover:bg-[#232836] border border-[#2a2f3e] text-[11px] font-medium text-[#d2d6e3] flex items-center justify-center gap-1 disabled:opacity-35 cursor-pointer"
            >
              <ArrowDown className="w-3 h-3" />
              Send Back
            </button>
          </div>

          {/* Timing */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-[11px] text-[#9ea5b8] mb-1">
                <span>Start</span>
                <span className="font-mono text-white">{layer.startTime.toFixed(1)}s</span>
              </div>
              <input
                type="number"
                min={0}
                step={0.1}
                value={Number(layer.startTime.toFixed(2))}
                onChange={(e) => onUpdateLayer(layer.id, { startTime: Math.max(0, parseFloat(e.target.value) || 0) })}
                className="w-full bg-[#1a1d26] border border-[#2a2f3e] rounded px-2 py-1 text-xs font-mono text-white outline-none"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-[#9ea5b8] mb-1">
                <span>Duration</span>
                <span className="font-mono text-white">{layer.duration.toFixed(1)}s</span>
              </div>
              <input
                type="number"
                min={0.5}
                step={0.2}
                value={Number(layer.duration.toFixed(2))}
                onChange={(e) => onUpdateLayer(layer.id, { duration: Math.max(0.5, parseFloat(e.target.value) || 0.5) })}
                className="w-full bg-[#1a1d26] border border-[#2a2f3e] rounded px-2 py-1 text-xs font-mono text-white outline-none"
              />
            </div>
          </div>

          {/* Transform & Style */}
          <div className="pt-3 border-t border-[#232734] space-y-3">
            <span className="text-xs font-semibold text-white">Layer Transform</span>

            <div>
              <div className="flex items-center justify-between text-[11px] mb-1.5">
                <span className="text-[#9ea5b8]">Scale</span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => onUpdateLayer(layer.id, { scale: Math.max(0.1, Number((layer.scale - 0.1).toFixed(2))) }, true)}
                    title="Decrease scale"
                    className="w-5 h-5 rounded bg-[#1a1d26] hover:bg-[#38bdf8] hover:text-[#081018] border border-[#2a2f3e] text-white text-xs font-bold flex items-center justify-center cursor-pointer"
                  >
                    −
                  </button>
                  <span className="font-mono text-white min-w-[38px] text-center">{Math.round(layer.scale * 100)}%</span>
                  <button
                    onClick={() => onUpdateLayer(layer.id, { scale: Math.min(3.0, Number((layer.scale + 0.1).toFixed(2))) }, true)}
                    title="Increase scale"
                    className="w-5 h-5 rounded bg-[#1a1d26] hover:bg-[#38bdf8] hover:text-[#081018] border border-[#2a2f3e] text-white text-xs font-bold flex items-center justify-center cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>
              <input
                type="range"
                min={10}
                max={300}
                value={Math.round(layer.scale * 100)}
                onChange={(e) => onUpdateLayer(layer.id, { scale: parseInt(e.target.value, 10) / 100 })}
                className="studio-slider w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-[#9ea5b8]">Pos X</span>
                  <span className="font-mono text-white">{Math.round(layer.x * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={Math.round(layer.x * 100)}
                  onChange={(e) => onUpdateLayer(layer.id, { x: parseInt(e.target.value, 10) / 100 })}
                  className="studio-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-[#9ea5b8]">Pos Y</span>
                  <span className="font-mono text-white">{Math.round(layer.y * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={95}
                  value={Math.round(layer.y * 100)}
                  onChange={(e) => onUpdateLayer(layer.id, { y: parseInt(e.target.value, 10) / 100 })}
                  className="studio-slider w-full"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-[#9ea5b8]">Rotation</span>
                <span className="font-mono text-white">{layer.rotation}°</span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                value={layer.rotation}
                onChange={(e) => onUpdateLayer(layer.id, { rotation: parseInt(e.target.value, 10) })}
                className="studio-slider w-full"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-[#9ea5b8]">Opacity</span>
                  <span className="font-mono text-white">{layer.opacity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={layer.opacity}
                  onChange={(e) => onUpdateLayer(layer.id, { opacity: parseInt(e.target.value, 10) })}
                  className="studio-slider w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-[#9ea5b8]">Radius</span>
                  <span className="font-mono text-white">{layer.borderRadius}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={60}
                  value={layer.borderRadius}
                  onChange={(e) => onUpdateLayer(layer.id, { borderRadius: parseInt(e.target.value, 10) })}
                  className="studio-slider w-full"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] text-[#9ea5b8] mb-1">Blend Mode</label>
              <select
                value={layer.blendMode}
                onChange={(e) => onUpdateLayer(layer.id, { blendMode: e.target.value as BlendModeType })}
                className="w-full bg-[#1a1d26] border border-[#2a2f3e] rounded px-2.5 py-1.5 text-xs text-white outline-none"
              >
                {BLEND_MODES.map((m) => (
                  <option key={m.id} value={m.id}>{m.label}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                onClick={() => onUpdateLayer(layer.id, { flipH: !layer.flipH })}
                className={`py-1.5 rounded text-[11px] border flex items-center justify-center gap-1 cursor-pointer ${
                  layer.flipH ? "bg-[#38bdf8]/20 border-[#38bdf8] text-white" : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8]"
                }`}
              >
                <FlipHorizontal2 className="w-3 h-3" />
                Flip H
              </button>
              <button
                onClick={() => onUpdateLayer(layer.id, { flipV: !layer.flipV })}
                className={`py-1.5 rounded text-[11px] border flex items-center justify-center gap-1 cursor-pointer ${
                  layer.flipV ? "bg-[#38bdf8]/20 border-[#38bdf8] text-white" : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8]"
                }`}
              >
                <FlipVertical2 className="w-3 h-3" />
                Flip V
              </button>
              <button
                onClick={() => onUpdateLayer(layer.id, { shadow: !layer.shadow })}
                className={`py-1.5 rounded text-[11px] border cursor-pointer ${
                  layer.shadow ? "bg-[#38bdf8]/20 border-[#38bdf8] text-white" : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8]"
                }`}
              >
                Shadow
              </button>
            </div>
          </div>

          {/* Layer Background Remover */}
          <div className="pt-3 border-t border-[#232734] space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Eraser className="w-3.5 h-3.5 text-[#2d9b8f]" />
                <span className="text-xs font-semibold text-white">BG Remover</span>
              </div>
              <button
                onClick={() =>
                  onUpdateLayer(layer.id, { bgRemoval: { ...bgRem, enabled: !bgRem.enabled } })
                }
                className={`px-2.5 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                  bgRem.enabled ? "bg-[#2d9b8f] text-white" : "bg-[#202430] text-[#9ea5b8]"
                }`}
              >
                {bgRem.enabled ? "ON" : "OFF"}
              </button>
            </div>
            {bgRem.enabled && (
              <div className="space-y-2 p-2.5 rounded-lg bg-[#181b24] border border-[#262a36]">
                <select
                  value={bgRem.mode}
                  onChange={(e) =>
                    onUpdateLayer(layer.id, {
                      bgRemoval: { ...bgRem, mode: e.target.value as BgRemovalMode },
                    })
                  }
                  className="w-full bg-[#111319] border border-[#2a2f3e] rounded px-2 py-1 text-xs text-white outline-none"
                >
                  <option value="chroma">Chroma Key</option>
                  <option value="corner-auto">Auto Corner</option>
                  <option value="luma-light">Remove White BG</option>
                  <option value="luma-dark">Remove Black BG</option>
                </select>
                <div>
                  <div className="flex justify-between text-[10px] mb-1 text-[#9ea5b8]">
                    <span>Tolerance</span>
                    <span className="font-mono text-white">{bgRem.tolerance}</span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={80}
                    value={bgRem.tolerance}
                    onChange={(e) =>
                      onUpdateLayer(layer.id, {
                        bgRemoval: { ...bgRem, tolerance: parseInt(e.target.value, 10) },
                      })
                    }
                    className="studio-slider w-full"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Layer Lumetri Color */}
          <div className="pt-3 border-t border-[#232734] space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-white">Layer Color</span>
              <button
                onClick={() =>
                  onUpdateLayer(layer.id, { filter: "original", adjustments: { ...DEFAULT_ADJUSTMENTS } })
                }
                className="text-[11px] text-[#8a91a6] hover:text-white flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset
              </button>
            </div>
            {LUMETRI_SLIDERS.map(({ key, label, min, max, unit }) => (
              <div key={key}>
                <div className="flex justify-between text-[11px] mb-1">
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
                  onChange={(e) =>
                    onUpdateLayer(layer.id, {
                      adjustments: { ...adj, [key]: parseInt(e.target.value, 10) },
                    })
                  }
                  className="studio-slider w-full"
                />
              </div>
            ))}
          </div>
        </div>
      </aside>
    );
  }

  // TRANSITION INSPECTOR
  if (selected.kind === "transition") {
    const clip = clips.find((c) => c.id === selected.clipId);
    if (!clip) return null;

    return (
      <aside className="w-[292px] shrink-0 hidden lg:flex flex-col bg-[#13151b] border-l border-[#232734] overflow-hidden">
        {modeTabs}
        <div className="px-4 py-3 border-b border-[#232734] flex items-center justify-between">
          <h3 className="text-sm font-semibold text-white">Transition</h3>
          <span className="text-[11px] font-mono text-[#8a91a6]">
            {clip.transitionOut.duration.toFixed(1)}s
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          <div>
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-[#b8bfd2]">Duration</label>
              <span className="text-xs font-mono text-white">
                {clip.transitionOut.duration.toFixed(2)}s
              </span>
            </div>
            <input
              type="range"
              min={0.2}
              max={2.0}
              step={0.1}
              value={clip.transitionOut.duration}
              onChange={(e) =>
                onUpdateClip(clip.id, {
                  transitionOut: { ...clip.transitionOut, duration: parseFloat(e.target.value) },
                })
              }
              className="studio-slider w-full"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#b8bfd2] mb-2">Effect Style</label>
            <div className="grid grid-cols-2 gap-1.5">
              {TRANSITION_PRESETS.map((preset) => {
                const active = clip.transitionOut.type === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() =>
                      onUpdateClip(clip.id, {
                        transitionOut: { ...clip.transitionOut, type: preset.id },
                      })
                    }
                    className={`px-2.5 py-2 rounded-md text-left text-xs transition-colors border cursor-pointer truncate ${
                      active
                        ? "bg-[#e85d35]/15 border-[#e85d35] text-white"
                        : "bg-[#1a1d26] border-[#262a36] text-[#c0c5d4] hover:border-[#3c4358]"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          <button
            onClick={() => onApplyTransitionAll(clip.transitionOut.type, clip.transitionOut.duration)}
            className="w-full py-2 px-3 rounded-lg bg-[#1d212c] hover:bg-[#272c3a] border border-[#2f3547] text-xs font-medium text-white transition-colors cursor-pointer"
          >
            Apply to All Transitions
          </button>
        </div>
      </aside>
    );
  }

  // TEXT INSPECTOR
  if (selected.kind === "text") {
    const item = texts.find((t) => t.id === selected.id);
    if (!item) return null;

    return (
      <aside className="w-[292px] shrink-0 hidden lg:flex flex-col bg-[#13151b] border-l border-[#232734] overflow-hidden">
        {modeTabs}
        <div className="px-4 py-3 border-b border-[#232734] flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <Type className="w-4 h-4 text-[#d4a24c]" />
            <h3 className="text-sm font-semibold text-white">Text Editor</h3>
          </div>
          <div className="flex items-center gap-1">
            <button onClick={() => onDuplicateText(item.id)} title="Duplicate" className="p-1.5 rounded text-[#9096a8] hover:text-white hover:bg-[#1e222e] cursor-pointer">
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => onDeleteText(item.id)} title="Delete" className="p-1.5 rounded text-[#9096a8] hover:text-red-400 hover:bg-[#1e222e] cursor-pointer">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#b8bfd2] mb-1.5">Main Text (English / Nepali)</label>
            <textarea
              rows={2}
              value={item.text}
              onChange={(e) => onUpdateText(item.id, { text: e.target.value })}
              className="w-full bg-[#1a1d26] border border-[#2a2f3e] focus:border-[#e85d35] rounded-lg px-2.5 py-2 text-sm text-white outline-none resize-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#b8bfd2] mb-1.5">Subtitle (Optional)</label>
            <input
              type="text"
              value={item.subtitle || ""}
              onChange={(e) => onUpdateText(item.id, { subtitle: e.target.value })}
              placeholder="Optional secondary line..."
              className="w-full bg-[#1a1d26] border border-[#2a2f3e] focus:border-[#e85d35] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#b8bfd2] mb-1.5">Design Preset</label>
            <select
              value={item.templateId}
              onChange={(e) => {
                const tpl = TEXT_TEMPLATES.find((t) => t.id === e.target.value);
                if (tpl) {
                  onUpdateText(item.id, {
                    templateId: tpl.id,
                    fontSize: tpl.fontSize,
                    color: tpl.color,
                    accentColor: tpl.accentColor,
                    bgColor: tpl.bgColor,
                    bgOpacity: tpl.bgOpacity,
                    align: tpl.align,
                    bold: tpl.bold,
                    shadow: tpl.shadow,
                    animation: tpl.animation,
                  });
                }
              }}
              className="w-full bg-[#1a1d26] border border-[#2a2f3e] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
            >
              {TEXT_TEMPLATES.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>{tpl.label}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-[11px] text-[#9ea5b8] mb-1">
                <span>Start</span>
                <span className="font-mono text-white">{item.startTime.toFixed(1)}s</span>
              </div>
              <input
                type="number"
                min={0}
                step={0.1}
                value={Number(item.startTime.toFixed(2))}
                onChange={(e) => onUpdateText(item.id, { startTime: Math.max(0, parseFloat(e.target.value) || 0) })}
                className="w-full bg-[#1a1d26] border border-[#2a2f3e] rounded px-2 py-1 text-xs font-mono text-white outline-none"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] text-[#9ea5b8] mb-1">
                <span>Duration</span>
                <span className="font-mono text-white">{item.duration.toFixed(1)}s</span>
              </div>
              <input
                type="number"
                min={0.5}
                step={0.2}
                value={Number(item.duration.toFixed(2))}
                onChange={(e) => onUpdateText(item.id, { duration: Math.max(0.5, parseFloat(e.target.value) || 0.5) })}
                className="w-full bg-[#1a1d26] border border-[#2a2f3e] rounded px-2 py-1 text-xs font-mono text-white outline-none"
              />
            </div>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-[#b8bfd2]">Font Size</span>
              <span className="font-mono text-white">{item.fontSize}px</span>
            </div>
            <input type="range" min={20} max={96} value={item.fontSize} onChange={(e) => onUpdateText(item.id, { fontSize: parseInt(e.target.value, 10) })} className="studio-slider w-full" />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-[#b8bfd2]">Background Opacity</span>
              <span className="font-mono text-white">{item.bgOpacity}%</span>
            </div>
            <input type="range" min={0} max={100} value={item.bgOpacity} onChange={(e) => onUpdateText(item.id, { bgOpacity: parseInt(e.target.value, 10) })} className="studio-slider w-full" />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <label className="text-[11px] text-[#9ea5b8] flex flex-col gap-1">
              Text
              <input type="color" value={item.color} onChange={(e) => onUpdateText(item.id, { color: e.target.value })} className="w-full h-7 rounded bg-transparent border border-[#2a2f3e] cursor-pointer" />
            </label>
            <label className="text-[11px] text-[#9ea5b8] flex flex-col gap-1">
              Accent
              <input type="color" value={item.accentColor} onChange={(e) => onUpdateText(item.id, { accentColor: e.target.value })} className="w-full h-7 rounded bg-transparent border border-[#2a2f3e] cursor-pointer" />
            </label>
            <label className="text-[11px] text-[#9ea5b8] flex flex-col gap-1">
              Box
              <input type="color" value={item.bgColor} onChange={(e) => onUpdateText(item.id, { bgColor: e.target.value })} className="w-full h-7 rounded bg-transparent border border-[#2a2f3e] cursor-pointer" />
            </label>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#b8bfd2] mb-1.5">Animation</label>
            <div className="grid grid-cols-3 gap-1">
              {(
                [
                  ["none", "None"],
                  ["fade", "Fade"],
                  ["slide-up", "Slide Up"],
                  ["slide-down", "Drop"],
                  ["pop", "Pop"],
                  ["typewriter", "Type"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => onUpdateText(item.id, { animation: id })}
                  className={`py-1.5 px-1 rounded text-[11px] border cursor-pointer transition-colors ${
                    item.animation === id
                      ? "bg-[#e85d35]/15 border-[#e85d35] text-white"
                      : "bg-[#1a1d26] border-[#262a36] text-[#a9b0c4] hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button onClick={() => onUpdateText(item.id, { bold: !item.bold })} className={`flex-1 py-1.5 rounded text-xs font-medium border cursor-pointer ${item.bold ? "bg-[#2a2f3d] border-[#454d66] text-white" : "bg-[#1a1d26] border-[#262a36] text-[#8a91a6]"}`}>
              Bold
            </button>
            <button onClick={() => onUpdateText(item.id, { shadow: !item.shadow })} className={`flex-1 py-1.5 rounded text-xs font-medium border cursor-pointer ${item.shadow ? "bg-[#2a2f3d] border-[#454d66] text-white" : "bg-[#1a1d26] border-[#262a36] text-[#8a91a6]"}`}>
              Shadow
            </button>
          </div>
        </div>
      </aside>
    );
  }

  // AUDIO INSPECTOR (Level Boost + Speed + Audio Effects + Audio Transitions)
  if (selected.kind === "audio") {
    const track = audioTracks.find((a) => a.id === selected.id);
    if (!track) return null;
    const activeEffect: AudioEffectId = track.effect || "none";
    const effectIntensity = track.effectIntensity ?? 65;
    const fadeCurve: AudioFadeCurve = track.fadeCurve || "smooth";
    const trackSpeed = track.speed || 1;

    return (
      <aside className="w-[292px] shrink-0 hidden lg:flex flex-col bg-[#13151b] border-l border-[#232734] overflow-hidden">
        {modeTabs}
        <div className="px-4 py-3 border-b border-[#232734] flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold text-white truncate">Audio Mixer</h3>
          <div className="flex items-center gap-0.5 shrink-0">
            <button onClick={() => onDuplicateAudio(track.id)} title="Duplicate" className="p-1.5 rounded text-[#9096a8] hover:text-white hover:bg-[#1e222e] cursor-pointer">
              <Copy className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => onDeleteAudio(track.id)} title="Delete" className="p-1.5 rounded text-[#9096a8] hover:text-red-400 hover:bg-[#1e222e] cursor-pointer">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs text-[#c9ddf0] font-medium truncate">{track.name}</div>
            {onOpenAuditionEditor && (
              <button
                onClick={() => onOpenAuditionEditor(track)}
                className="px-2 py-0.5 rounded bg-[#213142] hover:bg-[#2d455e] border border-[#3a5673] text-[10px] font-medium text-[#b8d4ee] shrink-0 cursor-pointer"
              >
                Pitch Editor
              </button>
            )}
          </div>

          {/* 1-Click Enhance: Noise + Echo Removal & Podcast Studio */}
          <div className="rounded-lg bg-[#171c25] border border-[#2c3b4d] p-2.5 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-[#dceaf7] flex items-center gap-1.5">
                <Wand2 className="w-3.5 h-3.5 text-[#7fb4e4]" />
                Quick Audio Repair
              </span>
              <span className="text-[9px] font-mono text-[#7c94ad]">1-Click</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                disabled={cleaningAudio}
                onClick={async () => {
                  if (onOneClickCleanAudio) {
                    setCleaningAudio(true);
                    try {
                      await onOneClickCleanAudio(track.id);
                    } finally {
                      setCleaningAudio(false);
                    }
                  } else {
                    onUpdateAudio(track.id, { effect: "clean-all", effectIntensity: 80 });
                  }
                }}
                className="py-2 px-2 rounded-md bg-[#2f6fa3] hover:bg-[#3b82bb] disabled:opacity-50 text-white text-[10px] font-semibold flex flex-col items-center gap-0.5 cursor-pointer transition-colors"
                title="Remove background noise, hum, hiss & room echo in one click and normalize loudness"
              >
                <span className="flex items-center gap-1">
                  <Sparkles className="w-3 h-3" />
                  {cleaningAudio ? "Cleaning..." : "Clean All"}
                </span>
                <span className="text-[8px] font-normal text-[#dceaf7]">Noise + Echo</span>
              </button>
              <button
                onClick={() =>
                  onUpdateAudio(track.id, { effect: "podcast-studio", effectIntensity: 78 })
                }
                className={`py-2 px-2 rounded-md border text-[10px] font-semibold flex flex-col items-center gap-0.5 cursor-pointer transition-colors ${
                  activeEffect === "podcast-studio"
                    ? "bg-[#3d5b77] border-[#8cb9e0] text-white"
                    : "bg-[#1e2632] hover:bg-[#273345] border-[#344457] text-[#cfe2f5]"
                }`}
                title="Apply broadcast podcast studio voice EQ, warmth, mud cut, compression & limiter"
              >
                <span className="flex items-center gap-1">
                  <Mic className="w-3 h-3" />
                  Podcast Pro
                </span>
                <span className="text-[8px] font-normal text-[#a5c0db]">Studio Voice</span>
              </button>
            </div>
          </div>

          {/* Audio Level / Volume (0% - 200%) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#b8bfd2] font-medium">Audio Level</span>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => onUpdateAudio(track.id, { volume: Math.max(0, track.volume - 10) })}
                  className="w-5 h-5 rounded bg-[#1a1d26] hover:bg-[#2d9b8f] border border-[#2a2f3e] text-white text-xs font-bold flex items-center justify-center cursor-pointer"
                  title="Lower volume"
                >
                  −
                </button>
                <span className={`font-mono min-w-[40px] text-center ${track.volume > 100 ? "text-[#f59e0b]" : "text-white"}`}>
                  {track.volume}%
                </span>
                <button
                  onClick={() => onUpdateAudio(track.id, { volume: Math.min(200, track.volume + 10) })}
                  className="w-5 h-5 rounded bg-[#1a1d26] hover:bg-[#2d9b8f] border border-[#2a2f3e] text-white text-xs font-bold flex items-center justify-center cursor-pointer"
                  title="Boost volume"
                >
                  +
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={200}
              value={track.volume}
              onChange={(e) => onUpdateAudio(track.id, { volume: parseInt(e.target.value, 10) })}
              className="studio-slider w-full"
            />
            <div className="grid grid-cols-4 gap-1">
              {[25, 50, 100, 150].map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => onUpdateAudio(track.id, { volume: lvl, muted: false })}
                  className={`py-1 rounded text-[10px] font-mono border cursor-pointer ${
                    track.volume === lvl ? "bg-[#2d9b8f]/25 border-[#2d9b8f] text-white" : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8] hover:text-white"
                  }`}
                >
                  {lvl}%
                </button>
              ))}
            </div>
            <button
              onClick={() => onUpdateAudio(track.id, { muted: !track.muted })}
              className="w-full py-1.5 px-3 rounded-lg bg-[#1a1d26] hover:bg-[#232836] border border-[#2a2f3e] text-xs font-medium text-white flex items-center justify-center gap-2 cursor-pointer"
            >
              {track.muted ? (
                <>
                  <VolumeX className="w-3.5 h-3.5 text-[#e85d35]" />
                  <span>Unmute Audio</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3.5 h-3.5 text-[#2d9b8f]" />
                  <span>Mute Audio</span>
                </>
              )}
            </button>
          </div>

          {/* Timing & Speed */}
          <div className="pt-3 border-t border-[#232734] space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[11px] text-[#9ea5b8] mb-1">
                  <span>Start</span>
                  <span className="font-mono text-white">{track.startTime.toFixed(1)}s</span>
                </div>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={Number(track.startTime.toFixed(2))}
                  onChange={(e) => onUpdateAudio(track.id, { startTime: Math.max(0, parseFloat(e.target.value) || 0) })}
                  className="w-full bg-[#1a1d26] border border-[#2a2f3e] rounded px-2 py-1 text-xs font-mono text-white outline-none"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] text-[#9ea5b8] mb-1">
                  <span>Duration</span>
                  <span className="font-mono text-white">{track.duration.toFixed(1)}s</span>
                </div>
                <input
                  type="number"
                  min={0.5}
                  max={Math.max(1, track.sourceDuration)}
                  step={0.1}
                  value={Number(track.duration.toFixed(2))}
                  onChange={(e) =>
                    onUpdateAudio(track.id, {
                      duration: Math.max(0.5, Math.min(track.sourceDuration, parseFloat(e.target.value) || 0.5)),
                    })
                  }
                  className="w-full bg-[#1a1d26] border border-[#2a2f3e] rounded px-2 py-1 text-xs font-mono text-white outline-none"
                />
              </div>
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-[#9ea5b8]">Playback Speed</span>
                <span className="font-mono text-white">{trackSpeed}x</span>
              </div>
              <div className="grid grid-cols-5 gap-1">
                {[0.5, 0.75, 1, 1.25, 1.5, 2].slice(0, 5).map((spd) => (
                  <button
                    key={spd}
                    onClick={() => onUpdateAudio(track.id, { speed: spd })}
                    className={`py-1 rounded text-[10px] font-mono border cursor-pointer ${
                      trackSpeed === spd ? "bg-[#2d9b8f]/25 border-[#2d9b8f] text-white" : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8]"
                    }`}
                  >
                    {spd}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Audio Effects (Cleanup & Restore / Podcast Studio / Creative FX) */}
          <div className="pt-3 border-t border-[#232734] space-y-3">
            <span className="text-xs font-semibold text-white">Audio Effects</span>

            {(
              [
                { key: "clean", title: "Noise & Echo Cleanup" },
                { key: "podcast", title: "Podcast & Voice Studio" },
                { key: "creative", title: "Tone & Space FX" },
              ] as const
            ).map((group) => (
              <div key={group.key} className="space-y-1.5">
                <div className="text-[9px] font-semibold uppercase tracking-wider text-[#7c8ca3]">
                  {group.title}
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {AUDIO_EFFECTS.filter((fx) => fx.category === group.key).map((fx) => (
                    <button
                      key={fx.id}
                      onClick={() => onUpdateAudio(track.id, { effect: fx.id })}
                      className={`p-2 rounded-md text-left border cursor-pointer transition-colors ${
                        activeEffect === fx.id
                          ? "bg-[#2f6fa3]/28 border-[#79add8] text-white"
                          : "bg-[#191d26] border-[#262d3b] text-[#b8c4d6] hover:text-white hover:border-[#3e5268]"
                      }`}
                    >
                      <div className="text-[11px] font-medium truncate">{fx.label}</div>
                      <div className="text-[9px] text-[#7c8a9e] truncate">{fx.description}</div>
                    </button>
                  ))}
                </div>
              </div>
            ))}

            {activeEffect !== "none" && (
              <div className="pt-1">
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-[#9ea5b8]">Effect Strength</span>
                  <span className="font-mono text-white">{effectIntensity}%</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={100}
                  value={effectIntensity}
                  onChange={(e) => onUpdateAudio(track.id, { effectIntensity: parseInt(e.target.value, 10) })}
                  className="studio-slider w-full"
                />
              </div>
            )}
          </div>

          {/* Audio Transitions (Fade In / Fade Out / Crossfade) */}
          <div className="pt-3 border-t border-[#232734] space-y-3">
            <span className="text-xs font-semibold text-white">Audio Transitions</span>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-[#9ea5b8]">Fade In</span>
                <span className="font-mono text-white">{(track.fadeIn || 0).toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.min(5, Math.max(1, track.duration / 2))}
                step={0.1}
                value={track.fadeIn || 0}
                onChange={(e) => onUpdateAudio(track.id, { fadeIn: parseFloat(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>

            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-[#9ea5b8]">Fade Out</span>
                <span className="font-mono text-white">{(track.fadeOut || 0).toFixed(1)}s</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.min(5, Math.max(1, track.duration / 2))}
                step={0.1}
                value={track.fadeOut || 0}
                onChange={(e) => onUpdateAudio(track.id, { fadeOut: parseFloat(e.target.value) })}
                className="studio-slider w-full"
              />
            </div>

            <div>
              <label className="block text-[11px] text-[#9ea5b8] mb-1">Transition Curve</label>
              <div className="grid grid-cols-3 gap-1">
                {AUDIO_FADE_CURVES.map((c) => (
                  <button
                    key={c.id}
                    onClick={() => onUpdateAudio(track.id, { fadeCurve: c.id })}
                    className={`py-1 rounded text-[10px] border cursor-pointer ${
                      fadeCurve === c.id
                        ? "bg-[#2d9b8f]/25 border-[#2d9b8f] text-white"
                        : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8]"
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={onAutoCrossfadeAudio}
              className="w-full py-1.5 px-3 rounded-lg bg-[#1d212c] hover:bg-[#272c3a] border border-[#2f3547] text-[11px] font-medium text-[#e6e8f0] cursor-pointer transition-colors"
            >
              Auto Crossfade All Audio (0.8s)
            </button>
          </div>

          <button
            onClick={() => onTranscribeAudioTrack(track)}
            className="w-full py-2.5 px-3 rounded-lg bg-[#e85d35] hover:bg-[#f26c44] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Generate Nepali Captions</span>
          </button>
        </div>
      </aside>
    );
  }

  // CLIP INSPECTOR (Transform + Speed + Lumetri Color + BG Remover + Effects)
  const clip = clips.find((c) => c.id === selected.id);
  if (!clip) return null;

  const adj: ColorAdjustments = { ...DEFAULT_ADJUSTMENTS, ...clip.adjustments };
  const bgRem: BackgroundRemovalConfig = clip.bgRemoval || DEFAULT_BG_REMOVAL;
  const clipEffects = clip.effects || [];
  const clipScale = clip.scale ?? 100;
  const clipRotation = clip.rotation ?? 0;

  const updateBg = (patch: Partial<BackgroundRemovalConfig>) => {
    onUpdateClip(clip.id, { bgRemoval: { ...bgRem, ...patch } });
  };

  return (
    <aside className="w-[292px] shrink-0 hidden lg:flex flex-col bg-[#13151b] border-l border-[#232734] overflow-hidden">
      {modeTabs}
      <div className="px-4 py-3 border-b border-[#232734] flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-white truncate">{clip.name}</h3>
        <div className="flex items-center gap-0.5 shrink-0">
          <button onClick={onSplitAtPlayhead} title="Split (S)" className="p-1.5 rounded text-[#9096a8] hover:text-white hover:bg-[#1e222e] cursor-pointer">
            <Scissors className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => onDuplicateClip(clip.id)} title="Duplicate (Ctrl+D)" className="p-1.5 rounded text-[#9096a8] hover:text-white hover:bg-[#1e222e] cursor-pointer">
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button onClick={() => onDeleteClip(clip.id)} title="Delete" className="p-1.5 rounded text-[#9096a8] hover:text-red-400 hover:bg-[#1e222e] cursor-pointer">
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-5">
        {/* Duration & Speed */}
        <div className="space-y-3">
          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-[#b8bfd2]">Clip Duration</span>
              <span className="font-mono text-white">{clip.duration.toFixed(1)}s</span>
            </div>
            <input
              type="range"
              min={0.5}
              max={clip.type === "video" ? Math.max(2, Math.round(clip.sourceDuration)) : 15}
              step={0.1}
              value={clip.duration}
              onChange={(e) => onUpdateClip(clip.id, { duration: parseFloat(e.target.value) })}
              className="studio-slider w-full"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-[#b8bfd2]">Playback Speed</span>
              <span className="font-mono text-white">{clip.speed}x</span>
            </div>
            <div className="grid grid-cols-6 gap-1">
              {SPEED_OPTIONS.map((spd) => (
                <button
                  key={spd}
                  onClick={() => onUpdateClip(clip.id, { speed: spd })}
                  className={`py-1 rounded text-[10px] font-mono border cursor-pointer transition-colors ${
                    clip.speed === spd
                      ? "bg-[#e85d35]/20 border-[#e85d35] text-white"
                      : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8] hover:text-white"
                  }`}
                >
                  {spd}x
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Transform (Premiere-style Scale / Rotation / Flip) */}
        <div className="pt-3 border-t border-[#232734] space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Transform</span>
            <button
              onClick={() =>
                onUpdateClip(clip.id, { scale: 100, rotation: 0, flipH: false, flipV: false })
              }
              className="text-[11px] text-[#8a91a6] hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-[#9ea5b8]">Scale</span>
                <span className="font-mono text-white">{clipScale}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={250}
                value={clipScale}
                onChange={(e) => onUpdateClip(clip.id, { scale: parseInt(e.target.value, 10) })}
                className="studio-slider w-full"
              />
            </div>
            <div>
              <div className="flex justify-between text-[11px] mb-1">
                <span className="text-[#9ea5b8]">Rotate</span>
                <span className="font-mono text-white">{clipRotation}°</span>
              </div>
              <input
                type="range"
                min={-180}
                max={180}
                value={clipRotation}
                onChange={(e) => onUpdateClip(clip.id, { rotation: parseInt(e.target.value, 10) })}
                className="studio-slider w-full"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={() => onUpdateClip(clip.id, { flipH: !clip.flipH })}
              className={`py-1.5 rounded text-[11px] border flex items-center justify-center gap-1 cursor-pointer ${
                clip.flipH ? "bg-[#e85d35]/20 border-[#e85d35] text-white" : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8]"
              }`}
            >
              <FlipHorizontal2 className="w-3 h-3" />
              Flip Horizontal
            </button>
            <button
              onClick={() => onUpdateClip(clip.id, { flipV: !clip.flipV })}
              className={`py-1.5 rounded text-[11px] border flex items-center justify-center gap-1 cursor-pointer ${
                clip.flipV ? "bg-[#e85d35]/20 border-[#e85d35] text-white" : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8]"
              }`}
            >
              <FlipVertical2 className="w-3 h-3" />
              Flip Vertical
            </button>
          </div>
        </div>

        {/* LUMETRI COLOR GRADING */}
        <div className="pt-3 border-t border-[#232734] space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white">Lumetri Color</span>
            <button
              onClick={() =>
                onUpdateClip(clip.id, { filter: "original", adjustments: { ...DEFAULT_ADJUSTMENTS } })
              }
              className="text-[11px] text-[#8a91a6] hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Reset
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1">
            {COLOR_FILTERS.map((f) => (
              <button
                key={f.id}
                onClick={() =>
                  onUpdateClip(clip.id, {
                    filter: f.id,
                    adjustments: { ...DEFAULT_ADJUSTMENTS, ...f.adjustments },
                  })
                }
                className={`py-1.5 px-2 rounded text-[11px] text-left border cursor-pointer transition-colors truncate ${
                  clip.filter === f.id
                    ? "bg-[#e85d35]/15 border-[#e85d35] text-white"
                    : "bg-[#1a1d26] border-[#262a36] text-[#a9b0c4] hover:text-white"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {LUMETRI_SLIDERS.map(({ key, label, min, max, unit }) => (
              <div key={key}>
                <div className="flex justify-between text-[11px] mb-1">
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
                  onChange={(e) =>
                    onUpdateClip(clip.id, {
                      adjustments: { ...adj, [key]: parseInt(e.target.value, 10) },
                    })
                  }
                  className="studio-slider w-full"
                />
              </div>
            ))}
          </div>

          <button
            onClick={() => onApplyColorToAllClips(clip.filter, adj)}
            className="w-full py-1.5 px-3 rounded-lg bg-[#1d212c] hover:bg-[#272c3a] border border-[#2f3547] text-[11px] font-medium text-[#e6e8f0] cursor-pointer transition-colors"
          >
            Apply Color to All Clips
          </button>
        </div>

        {/* BACKGROUND REMOVER STUDIO */}
        <div className="pt-3 border-t border-[#232734] space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Eraser className="w-3.5 h-3.5 text-[#2d9b8f]" />
              <span className="text-xs font-semibold text-white">Background Remover</span>
            </div>
            <button
              onClick={() => updateBg({ enabled: !bgRem.enabled })}
              className={`px-2.5 py-0.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                bgRem.enabled
                  ? "bg-[#2d9b8f] text-white"
                  : "bg-[#202430] text-[#9ea5b8] hover:text-white"
              }`}
            >
              {bgRem.enabled ? "ON" : "OFF"}
            </button>
          </div>

          {bgRem.enabled && (
            <div className="space-y-3 p-2.5 rounded-lg bg-[#181b24] border border-[#262a36]">
              <div>
                <label className="block text-[11px] text-[#9ea5b8] mb-1">Removal Mode</label>
                <select
                  value={bgRem.mode}
                  onChange={(e) => updateBg({ mode: e.target.value as BgRemovalMode })}
                  className="w-full bg-[#111319] border border-[#2a2f3e] rounded px-2 py-1.5 text-xs text-white outline-none"
                >
                  <option value="chroma">Chroma Key (Green / Color)</option>
                  <option value="corner-auto">Auto Corner Detect</option>
                  <option value="luma-light">Remove Bright / White BG</option>
                  <option value="luma-dark">Remove Dark / Black BG</option>
                </select>
              </div>

              {bgRem.mode === "chroma" && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] text-[#9ea5b8]">Key Color</span>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => updateBg({ keyColor: "#00c853" })}
                      className="w-5 h-5 rounded-full bg-[#00c853] border border-white/30 cursor-pointer"
                      title="Green Screen"
                    />
                    <button
                      onClick={() => updateBg({ keyColor: "#2563eb" })}
                      className="w-5 h-5 rounded-full bg-[#2563eb] border border-white/30 cursor-pointer"
                      title="Blue Screen"
                    />
                    <input
                      type="color"
                      value={bgRem.keyColor}
                      onChange={(e) => updateBg({ keyColor: e.target.value })}
                      className="w-6 h-6 rounded bg-transparent border border-[#2a2f3e] cursor-pointer"
                    />
                  </div>
                </div>
              )}

              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-[#9ea5b8]">Tolerance</span>
                  <span className="font-mono text-white">{bgRem.tolerance}</span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={80}
                  value={bgRem.tolerance}
                  onChange={(e) => updateBg({ tolerance: parseInt(e.target.value, 10) })}
                  className="studio-slider w-full"
                />
              </div>

              <div>
                <div className="flex justify-between text-[11px] mb-1">
                  <span className="text-[#9ea5b8]">Edge Softness</span>
                  <span className="font-mono text-white">{bgRem.softness}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={40}
                  value={bgRem.softness}
                  onChange={(e) => updateBg({ softness: parseInt(e.target.value, 10) })}
                  className="studio-slider w-full"
                />
              </div>

              <div>
                <label className="block text-[11px] text-[#9ea5b8] mb-1">Replace Backdrop</label>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      ["blur", "Blur"],
                      ["solid", "Color"],
                      ["gradient", "Grad"],
                      ["image", "Photo"],
                    ] as Array<[BgReplaceType, string]>
                  ).map(([type, label]) => (
                    <button
                      key={type}
                      onClick={() =>
                        updateBg({
                          replaceType: type,
                          bgImageUrl:
                            type === "image"
                              ? bgRem.bgImageUrl || imageAssets.find((i) => i.url !== clip.url)?.url
                              : bgRem.bgImageUrl,
                        })
                      }
                      className={`py-1 rounded text-[10px] font-medium border cursor-pointer ${
                        bgRem.replaceType === type
                          ? "bg-[#2d9b8f]/25 border-[#2d9b8f] text-white"
                          : "bg-[#111319] border-[#262a36] text-[#9ea5b8]"
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {bgRem.replaceType === "solid" && (
                <input
                  type="color"
                  value={bgRem.bgColor}
                  onChange={(e) => updateBg({ bgColor: e.target.value })}
                  className="w-full h-7 rounded bg-transparent border border-[#2a2f3e] cursor-pointer"
                />
              )}

              {bgRem.replaceType === "gradient" && (
                <div className="grid grid-cols-2 gap-1">
                  {BG_GRADIENT_PRESETS.map((g) => (
                    <button
                      key={g.id}
                      onClick={() => updateBg({ bgGradient: g.id })}
                      className={`py-1.5 px-2 rounded text-[10px] text-white border cursor-pointer ${
                        bgRem.bgGradient === g.id ? "border-white" : "border-transparent opacity-80"
                      }`}
                      style={{ background: `linear-gradient(135deg, ${g.colors[0]}, ${g.colors[1]})` }}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              )}

              {bgRem.replaceType === "image" && imageAssets.length > 0 && (
                <select
                  value={bgRem.bgImageUrl || ""}
                  onChange={(e) => updateBg({ bgImageUrl: e.target.value })}
                  className="w-full bg-[#111319] border border-[#2a2f3e] rounded px-2 py-1 text-[11px] text-white outline-none"
                >
                  {imageAssets.map((img) => (
                    <option key={img.id} value={img.url}>{img.name}</option>
                  ))}
                </select>
              )}
            </div>
          )}
        </div>

        {/* APPLIED EFFECTS STACK */}
        <div className="pt-3 border-t border-[#232734] space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#e85d35]" />
              <span className="text-xs font-semibold text-white">Active Effects ({clipEffects.length})</span>
            </div>
            {clipEffects.length > 0 && (
              <button
                onClick={() => onUpdateClip(clip.id, { effects: [] })}
                className="text-[11px] text-[#8a91a6] hover:text-red-400 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          {clipEffects.length === 0 ? (
            <p className="text-[11px] text-[#7e8599]">
              Drag effects from the Effects tab directly onto this clip.
            </p>
          ) : (
            <div className="space-y-2">
              {clipEffects.map((fx) => {
                const preset = STUDIO_EFFECT_MAP[fx.id] || VIDEO_EFFECTS.find((p) => p.id === fx.id);
                return (
                  <div key={fx.id} className="p-2 rounded-md bg-[#181b24] border border-[#262a36] space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-white">{preset?.label || fx.id}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[#9ea5b8]">{fx.intensity}%</span>
                        <button
                          onClick={() =>
                            onUpdateClip(clip.id, {
                              effects: clipEffects.filter((item) => item.id !== fx.id),
                            })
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
                        onUpdateClip(clip.id, {
                          effects: clipEffects.map((item) =>
                            item.id === fx.id ? { ...item, intensity: val } : item
                          ),
                        });
                      }}
                      className="studio-slider w-full"
                    />
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Photo Template */}
        <div className="pt-3 border-t border-[#232734]">
          <label className="block text-xs font-medium text-[#b8bfd2] mb-1.5">Frame Template</label>
          <select
            value={clip.photoTemplate}
            onChange={(e) => {
              const tpl = PHOTO_TEMPLATES.find((t) => t.id === e.target.value);
              if (tpl) {
                onUpdateClip(clip.id, {
                  photoTemplate: tpl.id,
                  motion: tpl.defaultMotion,
                  templateCaption: clip.templateCaption || tpl.defaultCaption,
                });
              }
            }}
            className="w-full bg-[#1a1d26] border border-[#2a2f3e] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
          >
            {PHOTO_TEMPLATES.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>{tpl.label}</option>
            ))}
          </select>

          {(clip.photoTemplate === "polaroid" ||
            clip.photoTemplate === "magazine-cover" ||
            clip.photoTemplate === "editorial-split" ||
            clip.photoTemplate === "diagonal-frame") && (
            <input
              type="text"
              value={clip.templateCaption || ""}
              onChange={(e) => onUpdateClip(clip.id, { templateCaption: e.target.value })}
              placeholder="Frame caption..."
              className="mt-2 w-full bg-[#1a1d26] border border-[#2a2f3e] focus:border-[#e85d35] rounded px-2.5 py-1.5 text-xs text-white outline-none"
            />
          )}
        </div>

        {/* Motion */}
        <div>
          <label className="block text-xs font-medium text-[#b8bfd2] mb-1.5">Camera Motion</label>
          <div className="grid grid-cols-3 gap-1">
            {MOTION_PRESETS.map((m) => (
              <button
                key={m.id}
                onClick={() => onUpdateClip(clip.id, { motion: m.id })}
                className={`py-1.5 px-1 rounded text-[11px] border cursor-pointer transition-colors ${
                  clip.motion === m.id
                    ? "bg-[#e85d35]/15 border-[#e85d35] text-white"
                    : "bg-[#1a1d26] border-[#262a36] text-[#a9b0c4] hover:text-white"
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Studio Color Wheels & LUTs */}
        <div className="pt-3 border-t border-[#232734]">
          <ColorGradingPanel
            adjustments={adj}
            onChange={(patch, filter) =>
              onUpdateClip(clip.id, {
                ...(filter ? { filter } : {}),
                adjustments: { ...adj, ...patch },
              })
            }
          />
        </div>

        {/* Mask & Identity Redaction */}
        <div className="pt-3 border-t border-[#232734] space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9ea5b8]">
            Mask & Redaction
          </div>
          <select
            value={clip.mask?.shape || "none"}
            onChange={(e) =>
              onUpdateClip(clip.id, {
                mask: {
                  shape: e.target.value as NonNullable<TimelineClip["mask"]>["shape"],
                  x: clip.mask?.x ?? 0.5,
                  y: clip.mask?.y ?? 0.5,
                  w: clip.mask?.w ?? 0.35,
                  h: clip.mask?.h ?? 0.25,
                  feather: clip.mask?.feather ?? 12,
                  inverted: clip.mask?.inverted ?? false,
                },
              })
            }
            className="w-full bg-[#1a1d26] border border-[#2a2f3e] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
          >
            <option value="none">None</option>
            <option value="redaction-blur">Identity Blur (Pixelate)</option>
            <option value="redaction-bar">Black Redaction Bar</option>
            <option value="rect">Rectangle Mask</option>
            <option value="circle">Circle Mask</option>
            <option value="ellipse">Ellipse Mask</option>
          </select>

          {clip.mask && clip.mask.shape !== "none" && (
            <div className="space-y-1.5 pt-1">
              {(
                [
                  { k: "x", label: "Position X" },
                  { k: "y", label: "Position Y" },
                  { k: "w", label: "Width" },
                  { k: "h", label: "Height" },
                ] as const
              ).map((m) => (
                <div key={m.k} className="space-y-0.5">
                  <div className="flex justify-between text-[10px] text-[#9ea5b8]">
                    <span>{m.label}</span>
                    <span className="font-mono">{Math.round((clip.mask?.[m.k] ?? 0.5) * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.05}
                    max={0.95}
                    step={0.01}
                    value={clip.mask?.[m.k] ?? 0.5}
                    onChange={(e) =>
                      onUpdateClip(clip.id, {
                        mask: { ...clip.mask!, [m.k]: Number(e.target.value) },
                      })
                    }
                    className="w-full accent-[#e85d35]"
                  />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
