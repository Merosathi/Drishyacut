import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  AudioWaveform,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Flag,
  Layers,
  Link2,
  Lock,
  MousePointer2,
  Music,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
  Type,
  Unlink2,
  Unlock,
  Video,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AudioWaveformCanvas, WaveformTone } from "./AudioWaveformCanvas";
import {
  AudioLaneState,
  AudioTrackItem,
  DragPayload,
  LayerItem,
  SelectedItem,
  TextOverlay,
  TimelineClip,
  TimelineMarker,
  TrackControls,
} from "../types/editor";
import { TRANSITION_PRESETS } from "../data/presets";
import { computeClipTimings, formatShortTime } from "../utils/time";

interface AudioLaneTheme {
  tone: WaveformTone;
  badgeBg: string;
  badgeText: string;
  clipBg: string;
  clipBorder: string;
  clipBorderHover: string;
  clipSelectedRing: string;
  labelText: string;
  chipBg: string;
  dropBg: string;
}

const AUDIO_LANE_THEMES: AudioLaneTheme[] = [
  {
    tone: "blue",
    badgeBg: "bg-[#256fa8]",
    badgeText: "text-white",
    clipBg: "bg-[#163042]",
    clipBorder: "border-[#3a7ca5]",
    clipBorderHover: "hover:border-[#5fb3e8]",
    clipSelectedRing: "ring-2 ring-[#7cc4f0] border-[#8fd0f5]",
    labelText: "text-[#e1f1fb]",
    chipBg: "bg-[#0d1f2b]/80",
    dropBg: "bg-[#256fa8]/18",
  },
  {
    tone: "green",
    badgeBg: "bg-[#227a57]",
    badgeText: "text-white",
    clipBg: "bg-[#142f26]",
    clipBorder: "border-[#2c8f68]",
    clipBorderHover: "hover:border-[#42d69b]",
    clipSelectedRing: "ring-2 ring-[#5ee0ab] border-[#7be6ba]",
    labelText: "text-[#ddf8ec]",
    chipBg: "bg-[#0b1d17]/80",
    dropBg: "bg-[#227a57]/18",
  },
  {
    tone: "teal",
    badgeBg: "bg-[#246f73]",
    badgeText: "text-white",
    clipBg: "bg-[#152e31]",
    clipBorder: "border-[#2d8589]",
    clipBorderHover: "hover:border-[#4cc3c7]",
    clipSelectedRing: "ring-2 ring-[#69d2d6] border-[#88dde0]",
    labelText: "text-[#dcf5f6]",
    chipBg: "bg-[#0c1d1f]/80",
    dropBg: "bg-[#246f73]/18",
  },
  {
    tone: "indigo",
    badgeBg: "bg-[#495596]",
    badgeText: "text-white",
    clipBg: "bg-[#22243a]",
    clipBorder: "border-[#5260a8]",
    clipBorderHover: "hover:border-[#8ea2f5]",
    clipSelectedRing: "ring-2 ring-[#9eb0f7] border-[#b7c4fa]",
    labelText: "text-[#e7ebfe]",
    chipBg: "bg-[#141624]/80",
    dropBg: "bg-[#495596]/18",
  },
];

function getAudioLaneTheme(laneIndex: number): AudioLaneTheme {
  return AUDIO_LANE_THEMES[laneIndex % AUDIO_LANE_THEMES.length];
}

interface TimelinePanelProps {
  clips: TimelineClip[];
  layers: LayerItem[];
  texts: TextOverlay[];
  audioTracks: AudioTrackItem[];
  audioLaneCount?: number;
  audioLaneStates?: AudioLaneState[];
  markers: TimelineMarker[];
  trackControls: TrackControls;
  currentTime: number;
  totalDuration: number;
  zoom: number;
  selected: SelectedItem;
  timelineTool: "select" | "razor";
  linkedSelection: boolean;
  onToolChange: (tool: "select" | "razor") => void;
  onToggleLinkedSelection: () => void;
  onZoomChange: (zoom: number) => void;
  onSeek: (time: number) => void;
  onSelect: (item: SelectedItem) => void;
  onSplitAtPlayhead: () => void;
  onSplitAtTime: (time: number) => void;
  onTrimStartToPlayhead: () => void;
  onTrimEndToPlayhead: () => void;
  onAddMarker: () => void;
  onDeleteMarker: (id: string) => void;
  onDeleteSelected: () => void;
  onMoveClipOrder: (clipId: string, direction: -1 | 1) => void;
  onResizeClipDuration: (clipId: string, newDuration: number) => void;
  onUpdateLayerTiming: (id: string, startTime: number, duration: number) => void;
  onUpdateTextTiming: (id: string, startTime: number, duration: number) => void;
  onUpdateAudioTiming: (id: string, startTime: number, duration: number, trackIndex?: number) => void;
  onAddAudioLane?: () => void;
  onToggleAudioLaneState?: (laneIndex: number, key: "muted" | "solo" | "locked") => void;
  onToggleTrackControl: (key: keyof TrackControls) => void;
  onOpenTransitionsTab: () => void;
  onOpenMediaForLayer: () => void;
  onDropPayloadOnClip: (clipId: string, payload: DragPayload) => void;
  onDropPayloadOnLayerTrack: (payload: DragPayload, dropTime: number) => void;
  onDropPayloadOnTrack: (payload: DragPayload) => void;
  onOpenAudioEditor?: (track: AudioTrackItem) => void;
}

export function TimelinePanel({
  clips,
  layers,
  texts,
  audioTracks,
  audioLaneCount,
  audioLaneStates = [],
  markers,
  trackControls,
  currentTime,
  totalDuration,
  zoom,
  selected,
  timelineTool,
  linkedSelection,
  onToolChange,
  onToggleLinkedSelection,
  onZoomChange,
  onSeek,
  onSelect,
  onSplitAtPlayhead,
  onSplitAtTime,
  onTrimStartToPlayhead,
  onTrimEndToPlayhead,
  onAddMarker,
  onDeleteMarker,
  onDeleteSelected,
  onMoveClipOrder,
  onResizeClipDuration,
  onUpdateLayerTiming,
  onUpdateTextTiming,
  onUpdateAudioTiming,
  onAddAudioLane,
  onToggleAudioLaneState,
  onToggleTrackControl,
  onOpenTransitionsTab,
  onOpenMediaForLayer,
  onDropPayloadOnClip,
  onDropPayloadOnLayerTrack,
  onDropPayloadOnTrack,
  onOpenAudioEditor,
}: TimelinePanelProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const [dragHoverClipId, setDragHoverClipId] = useState<string | null>(null);
  const [dragHoverTransId, setDragHoverTransId] = useState<string | null>(null);
  const [dragHoverLayerTrack, setDragHoverLayerTrack] = useState(false);
  const [dragHoverAudioLane, setDragHoverAudioLane] = useState<number | null>(null);
  const [razorHoverTime, setRazorHoverTime] = useState<number | null>(null);
  const [trackHeights, setTrackHeights] = useState({
    text: 32,
    layer: 36,
    video: 56,
    audio: 48,
  });

  const resolvedAudioLaneCount = useMemo(() => {
    const maxUsed = audioTracks.reduce((m, t) => Math.max(m, t.trackIndex ?? 0), 0);
    return Math.max(2, audioLaneCount ?? 2, maxUsed + 1);
  }, [audioTracks, audioLaneCount]);

  const anyLaneSolo = useMemo(
    () => audioLaneStates.some((l) => Boolean(l?.solo)),
    [audioLaneStates]
  );

  const startTrackResize = (
    e: React.PointerEvent,
    key: "text" | "layer" | "video" | "audio"
  ) => {
    e.preventDefault();
    e.stopPropagation();
    const startY = e.clientY;
    const startH = trackHeights[key];
    const onMove = (ev: PointerEvent) => {
      const nextH = Math.max(32, Math.min(180, Math.round(startH + (ev.clientY - startY))));
      setTrackHeights((prev) => ({ ...prev, [key]: nextH }));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const clipTimings = useMemo(() => computeClipTimings(clips), [clips]);
  const timelineWidth = Math.max(760, Math.ceil((totalDuration + 4) * zoom));

  // Keep playhead centered inside scroll viewport whenever user zooms with - / + or slider
  const prevZoomRef = useRef(zoom);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || prevZoomRef.current === zoom) return;
    prevZoomRef.current = zoom;
    const playheadX = currentTime * zoom;
    const halfView = el.clientWidth / 2;
    el.scrollLeft = Math.max(0, playheadX - halfView);
  }, [zoom, currentTime]);

  const rulerStep = useMemo(() => {
    if (zoom >= 360) return 0.25;
    if (zoom >= 180) return 0.5;
    if (zoom >= 90) return 1;
    if (zoom >= 45) return 2;
    return 5;
  }, [zoom]);

  const rulerTicks = useMemo(() => {
    const ticks: number[] = [];
    const maxT = Math.ceil(totalDuration + 4);
    for (let t = 0; t <= maxT + 0.001; t += rulerStep) {
      ticks.push(Number(t.toFixed(2)));
    }
    return ticks;
  }, [totalDuration, rulerStep]);

  const formatRulerTick = (t: number) => {
    if (rulerStep < 1) {
      const mins = Math.floor(t / 60);
      const secs = t % 60;
      return `${String(mins).padStart(2, "0")}:${secs.toFixed(rulerStep === 0.25 ? 2 : 1).padStart(rulerStep === 0.25 ? 5 : 4, "0")}`;
    }
    return formatShortTime(t);
  };

  const scrubFromClientX = (clientX: number) => {
    const el = rulerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = Math.max(0, clientX - rect.left);
    onSeek(Math.min(totalDuration, x / zoom));
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    scrubFromClientX(e.clientX);
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    scrubFromClientX(e.clientX);
  };

  const startClipResize = (e: React.PointerEvent, clip: TimelineClip) => {
    e.stopPropagation();
    if (trackControls.videoLocked) return;
    const startX = e.clientX;
    const initialDur = clip.duration;
    const maxDur = clip.type === "video" ? Math.max(2, clip.sourceDuration) : 20;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      onResizeClipDuration(clip.id, Number(Math.max(0.5, Math.min(maxDur, initialDur + dx / zoom)).toFixed(2)));
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startLayerDrag = (e: React.PointerEvent, item: LayerItem, mode: "move" | "resize-right") => {
    e.stopPropagation();
    onSelect({ kind: "layer", id: item.id });
    if (trackControls.layersLocked || item.locked) return;
    const startX = e.clientX;
    const initStart = item.startTime;
    const initDur = item.duration;

    const onMove = (ev: PointerEvent) => {
      const dt = (ev.clientX - startX) / zoom;
      if (mode === "move") {
        onUpdateLayerTiming(item.id, Math.max(0, Number((initStart + dt).toFixed(2))), initDur);
      } else {
        onUpdateLayerTiming(item.id, initStart, Math.max(0.5, Number((initDur + dt).toFixed(2))));
      }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startTextDrag = (e: React.PointerEvent, item: TextOverlay, mode: "move" | "resize-right") => {
    e.stopPropagation();
    onSelect({ kind: "text", id: item.id });
    if (trackControls.textLocked) return;
    const startX = e.clientX;
    const initStart = item.startTime;
    const initDur = item.duration;

    const onMove = (ev: PointerEvent) => {
      const dt = (ev.clientX - startX) / zoom;
      if (mode === "move") {
        onUpdateTextTiming(item.id, Math.max(0, Number((initStart + dt).toFixed(2))), initDur);
      } else {
        onUpdateTextTiming(item.id, initStart, Math.max(0.5, Number((initDur + dt).toFixed(2))));
      }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const startAudioDrag = (e: React.PointerEvent, item: AudioTrackItem, mode: "move" | "resize-right") => {
    e.stopPropagation();
    if (timelineTool === "razor") {
      const el = rulerRef.current;
      if (el) {
        const rect = el.getBoundingClientRect();
        const t = Math.max(0, Math.min(totalDuration, (e.clientX - rect.left) / zoom));
        onSplitAtTime(t);
      }
      return;
    }
    onSelect({ kind: "audio", id: item.id });
    const laneIdx = Math.max(0, item.trackIndex ?? 0);
    if (trackControls.audioLocked || audioLaneStates[laneIdx]?.locked) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const initStart = item.startTime;
    const initDur = item.duration;
    const laneH = Math.max(36, trackHeights.audio);

    const onMove = (ev: PointerEvent) => {
      const dt = (ev.clientX - startX) / zoom;
      if (mode === "move") {
        const deltaLane = Math.round((ev.clientY - startY) / laneH);
        const maxLane = Math.max(resolvedAudioLaneCount - 1, laneIdx);
        const nextLane = Math.max(0, Math.min(maxLane, laneIdx + deltaLane));
        if (nextLane !== laneIdx && audioLaneStates[nextLane]?.locked) {
          onUpdateAudioTiming(item.id, Math.max(0, Number((initStart + dt).toFixed(2))), initDur, laneIdx);
          setDragHoverAudioLane(null);
        } else {
          setDragHoverAudioLane(nextLane !== laneIdx ? nextLane : null);
          onUpdateAudioTiming(item.id, Math.max(0, Number((initStart + dt).toFixed(2))), initDur, nextLane);
        }
      } else {
        const nextDur = Math.max(0.8, Math.min(item.sourceDuration, initDur + dt));
        onUpdateAudioTiming(item.id, initStart, Number(nextDur.toFixed(2)), laneIdx);
      }
    };
    const onUp = () => {
      setDragHoverAudioLane(null);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const parseDragPayload = (e: React.DragEvent): DragPayload | null => {
    const raw = e.dataTransfer.getData("application/x-drishya");
    if (!raw) return null;
    try {
      return JSON.parse(raw) as DragPayload;
    } catch {
      return null;
    }
  };

  const selectedClipIndex =
    selected?.kind === "clip" ? clips.findIndex((c) => c.id === selected.id) : -1;

  return (
    <section className="h-[316px] shrink-0 bg-[#111319] border-t border-[#232734] flex flex-col select-none">
      {/* Desktop Editing Toolbar */}
      <div className="h-9 shrink-0 px-3 border-b border-[#212531] flex items-center justify-between gap-2 overflow-x-auto">
        <div className="flex items-center gap-0.5 shrink-0">
          {/* Select Tool (V) */}
          <button
            onClick={() => onToolChange("select")}
            title="Select Tool (V)"
            className={`p-1.5 rounded transition-colors cursor-pointer ${
              timelineTool === "select"
                ? "bg-[#38bdf8]/20 text-[#38bdf8] ring-1 ring-[#38bdf8]/50"
                : "text-[#9096a8] hover:text-white hover:bg-[#1e222e]"
            }`}
          >
            <MousePointer2 className="w-3.5 h-3.5" />
          </button>

          {/* Razor Cut Tool (C) — clicks directly on video OR audio to split both together */}
          <button
            onClick={() => onToolChange(timelineTool === "razor" ? "select" : "razor")}
            title="Razor Cut Tool (C) — click video or audio to split both together"
            className={`flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
              timelineTool === "razor"
                ? "bg-[#e85d35] text-white shadow-sm"
                : "text-[#b8bfd2] hover:text-white hover:bg-[#1e222e]"
            }`}
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>Cut</span>
            <span className={`text-[9px] font-mono ${timelineTool === "razor" ? "text-white/80" : "text-[#6d748a]"}`}>C</span>
          </button>

          {/* Linked Selection Toggle (Video + Audio together vs independent) */}
          <button
            onClick={onToggleLinkedSelection}
            title={
              linkedSelection
                ? "Linked Selection ON — deleting a clip also deletes its linked audio (click to unlink)"
                : "Linked Selection OFF — edit video and audio separately (click to link)"
            }
            className={`p-1.5 rounded transition-colors cursor-pointer ${
              linkedSelection
                ? "bg-[#2d9b8f]/25 text-[#4ad3c4] ring-1 ring-[#2d9b8f]/50"
                : "text-[#6d748a] hover:text-white hover:bg-[#1e222e]"
            }`}
          >
            {linkedSelection ? <Link2 className="w-3.5 h-3.5" /> : <Unlink2 className="w-3.5 h-3.5" />}
          </button>

          <span className="h-3.5 w-px bg-[#252936] mx-1" aria-hidden="true" />

          <button
            onClick={onSplitAtPlayhead}
            title="Split video & audio at playhead (S or Ctrl+K)"
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#b8bfd2] hover:text-white hover:bg-[#1e222e] whitespace-nowrap cursor-pointer"
          >
            <span>Split</span>
            <span className="text-[10px] text-[#6d748a] font-mono">S</span>
          </button>

          <button
            onClick={onTrimStartToPlayhead}
            title="Ripple trim clip start to playhead (Q)"
            className="px-2 py-1 rounded text-[11px] font-medium text-[#b8bfd2] hover:text-white hover:bg-[#1e222e] whitespace-nowrap cursor-pointer"
          >
            Trim L <span className="text-[10px] text-[#6d748a] font-mono ml-0.5">Q</span>
          </button>

          <button
            onClick={onTrimEndToPlayhead}
            title="Ripple trim clip end to playhead (W)"
            className="px-2 py-1 rounded text-[11px] font-medium text-[#b8bfd2] hover:text-white hover:bg-[#1e222e] whitespace-nowrap cursor-pointer"
          >
            Trim R <span className="text-[10px] text-[#6d748a] font-mono ml-0.5">W</span>
          </button>

          <span className="h-3.5 w-px bg-[#252936] mx-1" aria-hidden="true" />

          <button
            onClick={onAddMarker}
            title="Add timeline marker at playhead (M)"
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#d4a24c] hover:text-[#f5c870] hover:bg-[#1e222e] whitespace-nowrap cursor-pointer"
          >
            <Flag className="w-3 h-3" />
            <span>Marker</span>
          </button>

          <button
            onClick={onOpenMediaForLayer}
            title="Open Media tab to add overlay / PiP layer"
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#7dd3fc] hover:text-white hover:bg-[#1e222e] whitespace-nowrap cursor-pointer"
          >
            <Layers className="w-3 h-3" />
            <span>+ Layer</span>
          </button>

          <button
            onClick={onOpenTransitionsTab}
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#b8bfd2] hover:text-white hover:bg-[#1e222e] whitespace-nowrap cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-[#e85d35]" />
            <span>Transitions</span>
          </button>

          {onAddAudioLane && (
            <button
              onClick={onAddAudioLane}
              title="Add new audio layer (A3, A4, ...)"
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#7fb9e0] hover:text-white hover:bg-[#1e2636] whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-3 h-3" />
              <span>Audio Track</span>
            </button>
          )}

          {onOpenAudioEditor && audioTracks.length > 0 && (
            <button
              onClick={() => {
                const target =
                  (selected?.kind === "audio" && audioTracks.find((a) => a.id === selected.id)) ||
                  audioTracks[0];
                if (target) onOpenAudioEditor(target);
              }}
              title="Open Audio Waveform Editor (Audition-style stereo editor)"
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#52c99d] hover:text-white hover:bg-[#1f4d3b]/50 whitespace-nowrap cursor-pointer"
            >
              <AudioWaveform className="w-3.5 h-3.5" />
              <span>Wave Editor</span>
            </button>
          )}

          {selectedClipIndex >= 0 && (
            <>
              <button
                onClick={() => onMoveClipOrder(clips[selectedClipIndex].id, -1)}
                disabled={selectedClipIndex === 0}
                title="Move clip left"
                className="p-1 rounded text-[#b8bfd2] hover:text-white hover:bg-[#1e222e] disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => onMoveClipOrder(clips[selectedClipIndex].id, 1)}
                disabled={selectedClipIndex === clips.length - 1}
                title="Move clip right"
                className="p-1 rounded text-[#b8bfd2] hover:text-white hover:bg-[#1e222e] disabled:opacity-30 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <button
            onClick={onDeleteSelected}
            disabled={!selected}
            title="Delete selected (Del)"
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#b8bfd2] hover:text-red-400 hover:bg-[#1e222e] disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Delete</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={() => onZoomChange(Math.max(12, Math.round(zoom / 1.28)))}
            className="p-1 text-[#9096a8] hover:text-white cursor-pointer"
            title="Zoom out timeline (-)"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <input
            type="range"
            min={12}
            max={600}
            value={zoom}
            onChange={(e) => onZoomChange(parseInt(e.target.value, 10))}
            className="studio-slider w-20 sm:w-28"
          />
          <button
            onClick={() => onZoomChange(Math.min(600, Math.round(zoom * 1.28)))}
            className="p-1 text-[#9096a8] hover:text-white cursor-pointer"
            title="Zoom in timeline (+)"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <span className="font-mono text-[10px] text-[#8a91a6] min-w-[38px] text-right">
            {Math.round((zoom / 64) * 100)}%
          </span>
        </div>
      </div>

      {/* Tracks Layout */}
      <div className="flex-1 min-h-0 flex overflow-y-auto overflow-x-hidden">
        {/* Track Header Column with Eye/Lock/Mute Controls + Expandable Row Dividers */}
        <div className="w-[106px] shrink-0 bg-[#0e1015] border-r border-[#212531] flex flex-col">
          <div className="h-6 border-b border-[#212531] px-2 flex items-center text-[10px] font-mono text-[#6d748a] shrink-0">
            Tracks
          </div>

          {/* Text Track Header (ABOVE Layer & Video) */}
          <div
            style={{ height: trackHeights.text }}
            className="relative px-2 flex items-center justify-between gap-1 border-b border-[#1c202a] shrink-0"
          >
            <div className="flex items-center gap-1 min-w-0 text-[11px] font-medium text-[#fae1b2]">
              <Type className="w-3.5 h-3.5 text-[#d4a24c] shrink-0" />
              <span className="truncate">Text</span>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                onClick={() => onToggleTrackControl("textHidden")}
                title={trackControls.textHidden ? "Show text" : "Hide text"}
                className={`p-0.5 rounded cursor-pointer ${trackControls.textHidden ? "text-[#e85d35]" : "text-[#6d748a] hover:text-white"}`}
              >
                {trackControls.textHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              </button>
              <button
                onClick={() => onToggleTrackControl("textLocked")}
                title={trackControls.textLocked ? "Unlock text" : "Lock text"}
                className={`p-0.5 rounded cursor-pointer ${trackControls.textLocked ? "text-[#d4a24c]" : "text-[#6d748a] hover:text-white"}`}
              >
                {trackControls.textLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              </button>
            </div>
            <div
              onPointerDown={(e) => startTrackResize(e, "text")}
              title="Drag to resize Text track height"
              className="absolute inset-x-0 bottom-0 h-1.5 cursor-row-resize hover:bg-[#d4a24c]/50 transition-colors"
            />
          </div>

          {/* Overlay / PiP Layers Track Header */}
          <div
            style={{ height: trackHeights.layer }}
            className="relative px-2 flex items-center justify-between gap-1 border-b border-[#1c202a] shrink-0"
          >
            <div className="flex items-center gap-1 min-w-0 text-[11px] font-medium text-[#bae6fd]">
              <Layers className="w-3.5 h-3.5 text-[#38bdf8] shrink-0" />
              <span className="truncate">Layer</span>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                onClick={() => onToggleTrackControl("layersHidden")}
                title={trackControls.layersHidden ? "Show layers" : "Hide layers"}
                className={`p-0.5 rounded cursor-pointer ${trackControls.layersHidden ? "text-[#e85d35]" : "text-[#6d748a] hover:text-white"}`}
              >
                {trackControls.layersHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              </button>
              <button
                onClick={() => onToggleTrackControl("layersLocked")}
                title={trackControls.layersLocked ? "Unlock layers" : "Lock layers"}
                className={`p-0.5 rounded cursor-pointer ${trackControls.layersLocked ? "text-[#d4a24c]" : "text-[#6d748a] hover:text-white"}`}
              >
                {trackControls.layersLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              </button>
            </div>
            <div
              onPointerDown={(e) => startTrackResize(e, "layer")}
              title="Drag to resize Layer track height"
              className="absolute inset-x-0 bottom-0 h-1.5 cursor-row-resize hover:bg-[#38bdf8]/50 transition-colors"
            />
          </div>

          {/* Video Track Header */}
          <div
            style={{ height: trackHeights.video }}
            className="relative px-2 flex items-center justify-between gap-1 border-b border-[#1c202a] shrink-0"
          >
            <div className="flex items-center gap-1 min-w-0 text-[11px] font-medium text-[#c0c5d4]">
              <Video className="w-3.5 h-3.5 text-[#e85d35] shrink-0" />
              <span className="truncate">Video</span>
            </div>
            <div className="flex items-center gap-0.5 shrink-0">
              <button
                onClick={() => onToggleTrackControl("videoHidden")}
                title={trackControls.videoHidden ? "Show video" : "Hide video"}
                className={`p-0.5 rounded cursor-pointer ${trackControls.videoHidden ? "text-[#e85d35]" : "text-[#6d748a] hover:text-white"}`}
              >
                {trackControls.videoHidden ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
              </button>
              <button
                onClick={() => onToggleTrackControl("videoLocked")}
                title={trackControls.videoLocked ? "Unlock video" : "Lock video"}
                className={`p-0.5 rounded cursor-pointer ${trackControls.videoLocked ? "text-[#d4a24c]" : "text-[#6d748a] hover:text-white"}`}
              >
                {trackControls.videoLocked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              </button>
            </div>
            <div
              onPointerDown={(e) => startTrackResize(e, "video")}
              title="Drag to resize Video track height"
              className="absolute inset-x-0 bottom-0 h-1.5 cursor-row-resize hover:bg-[#e85d35]/60 transition-colors"
            />
          </div>

          {/* Multi-layer Audio Track Headers (Premiere Pro style A1 / A2 / A3+ with Lock / M / S) */}
          {Array.from({ length: resolvedAudioLaneCount }).map((_, laneIdx) => {
            const theme = getAudioLaneTheme(laneIdx);
            const laneState = audioLaneStates[laneIdx] || { muted: false, solo: false, locked: false };
            const isDimmed =
              trackControls.audioMuted ||
              laneState.muted ||
              (anyLaneSolo && !laneState.solo);
            return (
              <div
                key={`hdr-a-${laneIdx}`}
                style={{ height: trackHeights.audio }}
                className={`relative px-1.5 flex items-center justify-between gap-1 border-b border-[#1c202a] shrink-0 transition-opacity ${
                  isDimmed ? "bg-[#0c0e13]" : "bg-[#10131a]"
                }`}
              >
                <div className="flex items-center gap-1 min-w-0">
                  <button
                    onClick={() =>
                      onToggleAudioLaneState
                        ? onToggleAudioLaneState(laneIdx, "locked")
                        : onToggleTrackControl("audioLocked")
                    }
                    title={laneState.locked ? `Unlock A${laneIdx + 1}` : `Lock A${laneIdx + 1}`}
                    className={`p-0.5 rounded cursor-pointer ${
                      laneState.locked || trackControls.audioLocked
                        ? "text-[#d4a24c]"
                        : "text-[#636b82] hover:text-white"
                    }`}
                  >
                    {laneState.locked || trackControls.audioLocked ? (
                      <Lock className="w-3 h-3" />
                    ) : (
                      <Unlock className="w-3 h-3" />
                    )}
                  </button>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono leading-none shrink-0 ${theme.badgeBg} ${theme.badgeText} ${
                      isDimmed ? "opacity-50" : ""
                    }`}
                  >
                    A{laneIdx + 1}
                  </span>
                </div>

                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    onClick={() =>
                      onToggleAudioLaneState
                        ? onToggleAudioLaneState(laneIdx, "muted")
                        : onToggleTrackControl("audioMuted")
                    }
                    title={laneState.muted ? `Unmute A${laneIdx + 1}` : `Mute A${laneIdx + 1}`}
                    className={`w-[18px] h-[18px] rounded text-[9px] font-bold flex items-center justify-center cursor-pointer transition-colors ${
                      laneState.muted || trackControls.audioMuted
                        ? "bg-[#3f5970] text-white"
                        : "bg-[#1b202b] text-[#7c859e] hover:text-white hover:bg-[#252c3b]"
                    }`}
                  >
                    M
                  </button>
                  <button
                    onClick={() => onToggleAudioLaneState?.(laneIdx, "solo")}
                    title={laneState.solo ? `Disable Solo on A${laneIdx + 1}` : `Solo A${laneIdx + 1}`}
                    className={`w-[18px] h-[18px] rounded text-[9px] font-bold flex items-center justify-center cursor-pointer transition-colors ${
                      laneState.solo
                        ? "bg-[#c8963e] text-[#0c0e13]"
                        : "bg-[#1b202b] text-[#7c859e] hover:text-white hover:bg-[#252c3b]"
                    }`}
                  >
                    S
                  </button>
                </div>

                {laneIdx === resolvedAudioLaneCount - 1 && (
                  <div
                    onPointerDown={(e) => startTrackResize(e, "audio")}
                    title="Drag to resize audio lane height"
                    className="absolute inset-x-0 bottom-0 h-1.5 cursor-row-resize hover:bg-[#5fb3e8]/50 transition-colors"
                  />
                )}
              </div>
            );
          })}

          {onAddAudioLane && (
            <button
              onClick={onAddAudioLane}
              className="h-7 px-2 flex items-center justify-center gap-1 text-[10px] font-medium text-[#707a94] hover:text-[#a8d4f0] hover:bg-[#141923] border-b border-[#1c202a] cursor-pointer shrink-0 transition-colors"
            >
              <Plus className="w-3 h-3" />
              <span>Add Audio</span>
            </button>
          )}
        </div>

        {/* Scrollable Track Lanes */}
        <div
          ref={scrollRef}
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes("application/x-drishya")) {
              e.preventDefault();
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setDragHoverClipId(null);
            setDragHoverTransId(null);
            setDragHoverLayerTrack(false);
            const payload = parseDragPayload(e);
            if (payload) onDropPayloadOnTrack(payload);
          }}
          onWheel={(e) => {
            if (e.ctrlKey || e.metaKey) {
              e.preventDefault();
              const factor = e.deltaY < 0 ? 1.2 : 1 / 1.2;
              onZoomChange(Math.max(12, Math.min(600, Math.round(zoom * factor))));
            }
          }}
          onPointerMove={(e) => {
            if (timelineTool === "razor" && rulerRef.current) {
              const rect = rulerRef.current.getBoundingClientRect();
              const t = Math.max(0, Math.min(totalDuration, (e.clientX - rect.left) / zoom));
              setRazorHoverTime(t);
            } else if (razorHoverTime !== null) {
              setRazorHoverTime(null);
            }
          }}
          onPointerLeave={() => setRazorHoverTime(null)}
          className={`flex-1 overflow-x-auto overflow-y-hidden relative bg-[#0c0e13] ${
            timelineTool === "razor" ? "cursor-crosshair" : ""
          }`}
        >
          <div style={{ width: timelineWidth }} className="relative min-h-full">
            {/* Time Ruler + Markers */}
            <div
              ref={rulerRef}
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              className="h-6 border-b border-[#212531] relative cursor-ew-resize bg-[#111319]"
            >
              {rulerTicks.map((t, idx) => {
                const isMajor = rulerStep >= 1 || idx % 2 === 0;
                return (
                  <div
                    key={t}
                    style={{ left: t * zoom }}
                    className="absolute top-0 bottom-0 flex flex-col justify-between pointer-events-none"
                  >
                    <span className={`text-[10px] font-mono pl-1 leading-none pt-1 ${isMajor ? "text-[#8a91a6]" : "text-[#4e5568]"}`}>
                      {isMajor ? formatRulerTick(t) : ""}
                    </span>
                    <div className={`w-px ${isMajor ? "h-2 bg-[#3d455c]" : "h-1 bg-[#262b38]"}`} />
                  </div>
                );
              })}

              {/* Timeline Markers */}
              {markers.map((marker) => (
                <div
                  key={marker.id}
                  style={{ left: marker.time * zoom }}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSeek(marker.time);
                  }}
                  onDoubleClick={(e) => {
                    e.stopPropagation();
                    onDeleteMarker(marker.id);
                  }}
                  title={`${marker.label} (${formatShortTime(marker.time)}) — double-click to remove`}
                  className="group absolute top-0.5 -translate-x-1/2 z-20 cursor-pointer flex items-center gap-0.5 px-1 py-0.5 rounded bg-[#d4a24c]/25 border border-[#d4a24c]/80 hover:bg-[#d4a24c]/45"
                >
                  <Flag className="w-2.5 h-2.5 text-[#f3c46b] fill-[#f3c46b]" />
                  <span className="text-[9px] font-medium text-[#fae1b2] whitespace-nowrap max-w-[64px] truncate">
                    {marker.label}
                  </span>
                </div>
              ))}
            </div>

            {/* Text Track (ABOVE Layer & Video tracks to match canvas Z-order) */}
            <div
              style={{ height: trackHeights.text }}
              className={`border-b border-[#1c202a] relative ${
                trackControls.textHidden ? "opacity-45" : ""
              }`}
            >
              {texts.map((item) => {
                const left = item.startTime * zoom;
                const width = Math.max(32, item.duration * zoom);
                const isSelected = selected?.kind === "text" && selected.id === item.id;
                return (
                  <div
                    key={item.id}
                    onPointerDown={(e) => startTextDrag(e, item, "move")}
                    title={`${item.text}\nStart: ${formatShortTime(item.startTime)}\nEnd: ${formatShortTime(item.startTime + item.duration)}\nDuration: ${item.duration.toFixed(1)}s`}
                    style={{ left, width }}
                    className={`absolute top-1 bottom-1 rounded bg-[#d4a24c]/22 border px-2 flex items-center cursor-grab active:cursor-grabbing overflow-hidden ${
                      isSelected ? "border-[#f3c46b] ring-1 ring-[#f3c46b] z-10" : "border-[#d4a24c]/55 hover:border-[#d4a24c]"
                    }`}
                  >
                    <span className="text-[11px] font-medium text-[#fae1b2] truncate pointer-events-none">
                      {item.text}
                    </span>
                    <div
                      onPointerDown={(e) => startTextDrag(e, item, "resize-right")}
                      className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize hover:bg-[#d4a24c]"
                    />
                  </div>
                );
              })}
            </div>

            {/* Overlay / PiP Layers Track */}
            <div
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("application/x-drishya")) {
                  e.preventDefault();
                  e.stopPropagation();
                  if (!dragHoverLayerTrack) setDragHoverLayerTrack(true);
                }
              }}
              onDragLeave={() => setDragHoverLayerTrack(false)}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragHoverLayerTrack(false);
                const payload = parseDragPayload(e);
                if (!payload) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const dropTime = Math.max(0, (e.clientX - rect.left) / zoom);
                onDropPayloadOnLayerTrack(payload, Number(dropTime.toFixed(2)));
              }}
              style={{ height: trackHeights.layer }}
              className={`border-b border-[#1c202a] relative transition-colors ${
                dragHoverLayerTrack ? "bg-[#38bdf8]/12" : ""
              } ${trackControls.layersHidden ? "opacity-45" : ""}`}
            >
              {layers.length === 0 && (
                <div className="h-full flex items-center px-3 text-[10px] text-[#4b5369] pointer-events-none">
                  Drag image or video here to add a PiP overlay layer
                </div>
              )}

              {layers.map((layer) => {
                const left = layer.startTime * zoom;
                const width = Math.max(38, layer.duration * zoom);
                const isSelected = selected?.kind === "layer" && selected.id === layer.id;
                return (
                  <div
                    key={layer.id}
                    onPointerDown={(e) => startLayerDrag(e, layer, "move")}
                    title={`${layer.name}\nStart: ${formatShortTime(layer.startTime)}\nEnd: ${formatShortTime(layer.startTime + layer.duration)}\nDuration: ${layer.duration.toFixed(1)}s`}
                    style={{ left, width }}
                    className={`absolute top-1 bottom-1 rounded overflow-hidden flex items-center cursor-grab active:cursor-grabbing border ${
                      isSelected
                        ? "border-[#7dd3fc] ring-1 ring-[#38bdf8] bg-[#38bdf8]/30 z-10"
                        : "border-[#38bdf8]/55 bg-[#38bdf8]/18 hover:border-[#7dd3fc]"
                    } ${!layer.visible ? "opacity-45" : ""}`}
                  >
                    {layer.type === "video" ? (
                      <video
                        src={layer.url}
                        muted
                        className="w-7 h-full object-cover opacity-85 shrink-0 pointer-events-none"
                      />
                    ) : (
                      <img
                        src={layer.url}
                        alt={layer.name}
                        referrerPolicy="no-referrer"
                        className="w-7 h-full object-cover opacity-85 shrink-0 pointer-events-none"
                      />
                    )}
                    <span className="text-[10px] font-medium text-[#e0f2fe] px-1.5 truncate pointer-events-none">
                      {layer.name}
                    </span>
                    <div
                      onPointerDown={(e) => startLayerDrag(e, layer, "resize-right")}
                      className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize hover:bg-[#38bdf8]"
                    />
                  </div>
                );
              })}
            </div>

            {/* Video / Image Clips Track */}
            <div
              style={{ height: trackHeights.video }}
              className={`border-b border-[#1c202a] relative ${
                trackControls.videoHidden ? "opacity-45" : ""
              }`}
            >
              {clipTimings.map((timing) => {
                const { clip, startTime, index } = timing;
                const left = startTime * zoom;
                const width = Math.max(40, clip.duration * zoom);
                const selectedAudioTrack =
                  linkedSelection && selected?.kind === "audio"
                    ? audioTracks.find((a) => a.id === selected.id)
                    : null;
                const isSelected =
                  (selected?.kind === "clip" && selected.id === clip.id) ||
                  Boolean(selectedAudioTrack?.linkedClipId === clip.id);
                const isDropTarget = dragHoverClipId === clip.id;
                const hasNext = index < clipTimings.length - 1;
                const isTransSelected = selected?.kind === "transition" && selected.clipId === clip.id;
                const isTransDrop = dragHoverTransId === clip.id;
                const transLabel = TRANSITION_PRESETS.find((p) => p.id === clip.transitionOut.type)?.label || "";
                const fxCount = clip.effects?.length || 0;

                return (
                  <React.Fragment key={clip.id}>
                    <div
                      onClick={(e) => {
                        if (timelineTool === "razor" && rulerRef.current) {
                          e.stopPropagation();
                          const rect = rulerRef.current.getBoundingClientRect();
                          const t = Math.max(0, Math.min(totalDuration, (e.clientX - rect.left) / zoom));
                          onSplitAtTime(t);
                          return;
                        }
                        onSelect({ kind: "clip", id: clip.id });
                      }}
                      title={`${clip.name}\nStart: ${formatShortTime(startTime)}\nEnd: ${formatShortTime(timing.endTime)}\nDuration: ${clip.duration.toFixed(2)}s\n(${timelineTool === "razor" ? "Click to split Video + Audio here" : "Click to select · C for Razor Cut"})`}
                      onDragOver={(e) => {
                        if (e.dataTransfer.types.includes("application/x-drishya")) {
                          e.preventDefault();
                          e.stopPropagation();
                          if (dragHoverClipId !== clip.id) setDragHoverClipId(clip.id);
                        }
                      }}
                      onDragLeave={() => setDragHoverClipId((cur) => (cur === clip.id ? null : cur))}
                      onDrop={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        setDragHoverClipId(null);
                        const payload = parseDragPayload(e);
                        if (payload) onDropPayloadOnClip(clip.id, payload);
                      }}
                      style={{ left, width }}
                      className={`absolute top-1.5 bottom-1.5 rounded-md overflow-hidden transition-all group ${
                        timelineTool === "razor" ? "cursor-crosshair" : "cursor-pointer"
                      } ${
                        isDropTarget
                          ? "ring-2 ring-[#2d9b8f] z-20 brightness-125"
                          : isSelected
                          ? "ring-2 ring-white z-10 shadow-md"
                          : "ring-1 ring-[#303647] hover:ring-[#565f7a]"
                      }`}
                    >
                      {clip.type === "video" ? (
                        <video src={clip.url} muted className="w-full h-full object-cover opacity-80 pointer-events-none" />
                      ) : (
                        <img src={clip.url} alt={clip.name} referrerPolicy="no-referrer" className="w-full h-full object-cover opacity-80 pointer-events-none" />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/35 pointer-events-none" />

                      <div className="absolute top-1 left-1.5 flex items-center gap-1 pointer-events-none">
                        {fxCount > 0 && (
                          <span className="inline-flex items-center gap-0.5 px-1 py-0.2 rounded bg-black/70 text-[9px] font-mono text-[#ffab91]">
                            <Sparkles className="w-2.5 h-2.5" />
                            {fxCount}
                          </span>
                        )}
                        {clip.bgRemoval?.enabled && (
                          <span className="px-1 py-0.2 rounded bg-[#2d9b8f]/85 text-[9px] font-semibold text-white">
                            BG
                          </span>
                        )}
                        {clip.speed !== 1 && (
                          <span className="px-1 py-0.2 rounded bg-black/70 text-[9px] font-mono text-[#d4a24c]">
                            {clip.speed}x
                          </span>
                        )}
                      </div>

                      <div className="absolute bottom-1 left-2 right-4 flex items-center justify-between text-[10px] text-white font-medium pointer-events-none">
                        <span className="truncate">{clip.name}</span>
                        <span className="font-mono text-white/80 ml-1 shrink-0">{clip.duration.toFixed(1)}s</span>
                      </div>

                      {isDropTarget && (
                        <div className="absolute inset-0 bg-[#2d9b8f]/25 flex items-center justify-center pointer-events-none">
                          <span className="text-[10px] font-semibold text-white bg-black/75 px-2 py-0.5 rounded">
                            Drop to Apply
                          </span>
                        </div>
                      )}

                      <div
                        onPointerDown={(e) => startClipResize(e, clip)}
                        title="Drag to resize duration"
                        className="absolute right-0 top-0 bottom-0 w-2.5 cursor-col-resize bg-black/25 hover:bg-[#e85d35]/80 transition-colors"
                      />
                    </div>

                    {hasNext && (
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect({ kind: "transition", clipId: clip.id });
                        }}
                        onDragOver={(e) => {
                          if (e.dataTransfer.types.includes("application/x-drishya")) {
                            e.preventDefault();
                            e.stopPropagation();
                            setDragHoverTransId(clip.id);
                          }
                        }}
                        onDragLeave={() => setDragHoverTransId((cur) => (cur === clip.id ? null : cur))}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setDragHoverTransId(null);
                          const payload = parseDragPayload(e);
                          if (payload) onDropPayloadOnClip(clip.id, payload);
                        }}
                        title={`Transition: ${transLabel} (${clip.transitionOut.duration.toFixed(1)}s)`}
                        style={{
                          left: timing.endTime * zoom - (timing.transitionOutDuration * zoom) / 2 - 11,
                        }}
                        className={`absolute top-1/2 -translate-y-1/2 z-20 w-[22px] h-[22px] rounded-full flex items-center justify-center border transition-transform hover:scale-110 cursor-pointer ${
                          isTransDrop || isTransSelected
                            ? "bg-[#e85d35] border-white text-white scale-115"
                            : clip.transitionOut.type !== "none"
                            ? "bg-[#191d28] border-[#e85d35] text-[#ff8663]"
                            : "bg-[#181b23] border-[#454d66] text-[#9096a8]"
                        }`}
                      >
                        <ArrowLeftRight className="w-3 h-3" />
                      </button>
                    )}
                  </React.Fragment>
                );
              })}
            </div>

            {/* Multi-Layer Audio Tracks (A1 / A2 / A3+) with calm broadcast NLE waveforms */}
            {Array.from({ length: resolvedAudioLaneCount }).map((_, laneIdx) => {
              const theme = getAudioLaneTheme(laneIdx);
              const laneState = audioLaneStates[laneIdx] || { muted: false, solo: false, locked: false };
              const laneTracks = audioTracks.filter((tr) => Math.max(0, tr.trackIndex ?? 0) === laneIdx);
              const laneDimmed =
                trackControls.audioMuted ||
                laneState.muted ||
                (anyLaneSolo && !laneState.solo);

              return (
                <div
                  key={`lane-a-${laneIdx}`}
                  style={{ height: trackHeights.audio }}
                  className={`relative border-b border-[#191d27] transition-colors ${
                    dragHoverAudioLane === laneIdx ? theme.dropBg : laneIdx % 2 === 1 ? "bg-[#0d1016]" : ""
                  } ${laneDimmed ? "opacity-45" : ""}`}
                >
                  {laneTracks.length === 0 && (
                    <div className="h-full flex items-center px-3 text-[10px] text-[#3a4256] pointer-events-none">
                      {laneIdx === 0
                        ? "A1 · Dialogue / main audio"
                        : laneIdx === 1
                        ? "A2 · Music bed (drag audio here)"
                        : `A${laneIdx + 1} · Sound effects / extra layer`}
                    </div>
                  )}

                  {laneTracks.map((track) => {
                    const left = track.startTime * zoom;
                    const width = Math.max(36, track.duration * zoom);
                    const isSelected =
                      (selected?.kind === "audio" && selected.id === track.id) ||
                      Boolean(linkedSelection && selected?.kind === "clip" && track.linkedClipId === selected.id);
                    const fiPct = track.duration > 0 ? Math.min(45, ((track.fadeIn || 0) / track.duration) * 100) : 0;
                    const foPct = track.duration > 0 ? Math.min(45, ((track.fadeOut || 0) / track.duration) * 100) : 0;

                    return (
                      <div
                        key={track.id}
                        onPointerDown={(e) => startAudioDrag(e, track, "move")}
                        onDoubleClick={(e) => {
                          e.stopPropagation();
                          if (onOpenAudioEditor) onOpenAudioEditor(track);
                        }}
                        title={`${track.name} (A${laneIdx + 1})\nStart: ${formatShortTime(track.startTime)}\nEnd: ${formatShortTime(track.startTime + track.duration)}\nDuration: ${track.duration.toFixed(2)}s\n(${timelineTool === "razor" ? "Click to split Video + Audio here" : "Drag horizontally to move · Drag vertically to change lane · Double-click for Wave Editor"})`}
                        style={{ left, width }}
                        className={`absolute top-1 bottom-1 rounded-[5px] ${theme.clipBg} border px-1.5 flex items-center overflow-hidden transition-shadow ${
                          timelineTool === "razor" ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"
                        } ${
                          isSelected
                            ? `${theme.clipSelectedRing} z-10`
                            : `${theme.clipBorder} ${theme.clipBorderHover}`
                        } ${track.muted ? "opacity-40" : ""}`}
                      >
                        <AudioWaveformCanvas
                          waveform={track.waveform || []}
                          waveformR={track.waveformR}
                          widthPx={width}
                          heightPx={Math.max(24, trackHeights.audio - 10)}
                          volume={track.volume ?? 100}
                          muted={track.muted || laneDimmed}
                          variant="timeline"
                          tone={theme.tone}
                        />

                        {fiPct > 1 && (
                          <div
                            className="absolute left-0 top-0 bottom-0 pointer-events-none bg-gradient-to-r from-black/60 to-transparent"
                            style={{ width: `${fiPct}%` }}
                          />
                        )}
                        {foPct > 1 && (
                          <div
                            className="absolute right-0 top-0 bottom-0 pointer-events-none bg-gradient-to-l from-black/60 to-transparent"
                            style={{ width: `${foPct}%` }}
                          />
                        )}

                        <div className="relative z-10 flex items-center justify-between w-full gap-1 pointer-events-none self-start pt-0.5">
                          <span className={`text-[10px] font-medium ${theme.labelText} ${theme.chipBg} px-1 py-px rounded truncate`}>
                            {track.name}
                          </span>
                          <span className={`text-[9px] font-mono ${theme.labelText}/85 ${theme.chipBg} px-1 py-px rounded shrink-0`}>
                            {track.effect && track.effect !== "none" ? `${track.effect.split("-")[0]} · ` : ""}
                            {track.volume}%
                          </span>
                        </div>
                        <div
                          onPointerDown={(e) => startAudioDrag(e, track, "resize-right")}
                          className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize hover:bg-white/35 transition-colors"
                        />
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {onAddAudioLane && (
              <div className="h-7 border-b border-[#191d27] flex items-center px-3 text-[10px] text-[#4b546b]">
                <Music className="w-3 h-3 mr-1.5 opacity-60" />
                <span>Drag audio clips vertically across A1 / A2 / A3 lanes to layer dialogue, music & SFX</span>
              </div>
            )}

            {/* Razor Cut Laser Preview Line */}
            {timelineTool === "razor" && razorHoverTime !== null && (
              <div
                style={{ left: razorHoverTime * zoom }}
                className="absolute top-0 bottom-0 w-px bg-[#e85d35] pointer-events-none z-[25] border-l border-dashed border-[#ffab91]"
              >
                <div className="px-1 py-0.5 -ml-5 mt-0.5 rounded bg-[#e85d35] text-[9px] font-mono text-white whitespace-nowrap shadow">
                  {formatRulerTick(razorHoverTime)}
                </div>
              </div>
            )}

            {/* Playhead */}
            <div
              style={{ left: currentTime * zoom }}
              className="absolute top-0 bottom-0 w-[2px] bg-[#e85d35] pointer-events-none z-30"
            >
              <div className="w-3 h-3 -ml-[5px] bg-[#e85d35] rounded-b-sm" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
