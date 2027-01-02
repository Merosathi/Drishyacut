import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeftRight,
  AudioWaveform,
  ChevronLeft,
  ChevronRight,
  ClipboardPaste,
  Copy,
  Eye,
  EyeOff,
  Flag,
  GripHorizontal,
  Keyboard,
  Layers,
  Link2,
  Lock,
  MousePointer2,
  Music,
  Plus,
  Scissors,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Type,
  Unlink2,
  Unlock,
  Video,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AudioLayerViewMode, AudioWaveformCanvas, WaveformTone } from "./AudioWaveformCanvas";
import { StereoLevelMeter } from "./StereoLevelMeter";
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
  clipBgSelected: string;
  clipHeaderBg: string;
  clipHeaderBgSelected: string;
  clipBorder: string;
  clipBorderSelected: string;
  labelText: string;
  labelTextSelected: string;
  dropBg: string;
}

/** Soft Adobe Premiere Pro-inspired muted clip palettes (gentle on eyes during long edits) */
const AUDIO_LANE_THEMES: AudioLaneTheme[] = [
  {
    tone: "blue",
    badgeBg: "bg-[#2f6fa3]",
    badgeText: "text-white",
    clipBg: "bg-[#6589aa]",
    clipBgSelected: "bg-[#c9ddf0]",
    clipHeaderBg: "bg-[#7ea0be]",
    clipHeaderBgSelected: "bg-[#dceaf7]",
    clipBorder: "border-[#4b6c8b] hover:border-[#8eb2d2]",
    clipBorderSelected: "border-[#eef5fc] ring-1 ring-[#6fb0eb]",
    labelText: "text-[#0e2030]",
    labelTextSelected: "text-[#0b1b29]",
    dropBg: "bg-[#4f86b5]/20",
  },
  {
    tone: "green",
    badgeBg: "bg-[#2d7a64]",
    badgeText: "text-white",
    clipBg: "bg-[#5f9282]",
    clipBgSelected: "bg-[#c6e4da]",
    clipHeaderBg: "bg-[#78aa9a]",
    clipHeaderBgSelected: "bg-[#d9efe8]",
    clipBorder: "border-[#457264] hover:border-[#8abcae]",
    clipBorderSelected: "border-[#edf8f4] ring-1 ring-[#66c2a5]",
    labelText: "text-[#0c241d]",
    labelTextSelected: "text-[#0a1d17]",
    dropBg: "bg-[#3f8f76]/20",
  },
  {
    tone: "teal",
    badgeBg: "bg-[#2d6f7a]",
    badgeText: "text-white",
    clipBg: "bg-[#618e96]",
    clipBgSelected: "bg-[#c8e2e7]",
    clipHeaderBg: "bg-[#7aa4ad]",
    clipHeaderBgSelected: "bg-[#dceff2]",
    clipBorder: "border-[#476d74] hover:border-[#8fb8c0]",
    clipBorderSelected: "border-[#edf7f9] ring-1 ring-[#63b3c2]",
    labelText: "text-[#0e2226]",
    labelTextSelected: "text-[#0b1b1e]",
    dropBg: "bg-[#3d8895]/20",
  },
  {
    tone: "indigo",
    badgeBg: "bg-[#505b8f]",
    badgeText: "text-white",
    clipBg: "bg-[#7880aa]",
    clipBgSelected: "bg-[#d2d6ec]",
    clipHeaderBg: "bg-[#9097be]",
    clipHeaderBgSelected: "bg-[#e3e6f5]",
    clipBorder: "border-[#596088] hover:border-[#a5abd0]",
    clipBorderSelected: "border-[#f1f2fb] ring-1 ring-[#8a94cc]",
    labelText: "text-[#14172b]",
    labelTextSelected: "text-[#101324]",
    dropBg: "bg-[#646fa8]/20",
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
  onReorderClipToIndex?: (clipId: string, targetIndex: number) => void;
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
  onApplyAudioRangeGain?: (
    trackId: string,
    startFrac: number,
    endFrac: number,
    gainDb: number
  ) => Promise<void> | void;
  onSilenceAudioRange?: (
    trackId: string,
    startFrac: number,
    endFrac: number
  ) => Promise<void> | void;
  onDeleteAudioRange?: (
    trackId: string,
    startFrac: number,
    endFrac: number
  ) => Promise<void> | void;
  onFadeAudioRange?: (
    trackId: string,
    startFrac: number,
    endFrac: number,
    direction: "in" | "out"
  ) => Promise<void> | void;
  onRippleDeleteAudioGap?: (
    laneIndex: number,
    gapStart: number,
    gapEnd: number
  ) => void;
  onRippleDeleteVideoGap?: (gapStart: number, gapEnd: number) => void;
  onUpdateClipTiming?: (clipId: string, startTime: number, duration: number) => void;
  onMoveClipToLayer?: (clipId: string, startTime: number) => void;
  onMoveLayerToVideo?: (layerId: string, startTime: number) => void;
  onCopySelected?: () => void;
  onPasteClipboard?: () => void;
  hasClipboard?: boolean;
  cutShortcutKey?: string;
  onChangeCutShortcutKey?: (key: string) => void;
  cutKeyMode?: "razor" | "split";
  onChangeCutKeyMode?: (mode: "razor" | "split") => void;
  isPlaying?: boolean;
  getAudioLevels?: () => { lDb: number; rDb: number };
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
  onReorderClipToIndex,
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
  onApplyAudioRangeGain,
  onSilenceAudioRange,
  onDeleteAudioRange,
  onFadeAudioRange,
  onRippleDeleteAudioGap,
  onRippleDeleteVideoGap,
  onUpdateClipTiming,
  onMoveClipToLayer,
  onMoveLayerToVideo,
  onCopySelected,
  onPasteClipboard,
  hasClipboard = false,
  cutShortcutKey = "x",
  onChangeCutShortcutKey,
  cutKeyMode = "razor",
  onChangeCutKeyMode,
  isPlaying = false,
  getAudioLevels,
}: TimelinePanelProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const rulerRef = useRef<HTMLDivElement | null>(null);
  const [dragHoverClipId, setDragHoverClipId] = useState<string | null>(null);
  const [dragHoverTransId, setDragHoverTransId] = useState<string | null>(null);
  const [dragHoverLayerTrack, setDragHoverLayerTrack] = useState(false);
  const [dragHoverVideoTrack, setDragHoverVideoTrack] = useState(false);
  const [dragHoverAudioLane, setDragHoverAudioLane] = useState<number | null>(null);
  const [razorHoverTime, setRazorHoverTime] = useState<number | null>(null);
  const [audioViewMode, setAudioViewMode] = useState<AudioLayerViewMode>("waveform");
  const [cutKeyPopoverOpen, setCutKeyPopoverOpen] = useState(false);
  const [listeningCutKey, setListeningCutKey] = useState(false);
  const [viewport, setViewport] = useState({ left: 0, width: 1200 });
  const [audioSel, setAudioSel] = useState<{
    trackId: string;
    startFrac: number;
    endFrac: number;
  } | null>(null);
  const [selectedGap, setSelectedGap] = useState<{
    kind: "audio" | "video";
    laneIdx: number;
    startTime: number;
    endTime: number;
  } | null>(null);
  const [pendingRangeGainDb, setPendingRangeGainDb] = useState(0);
  const [rangeBusy, setRangeBusy] = useState(false);
  const [videoDrag, setVideoDrag] = useState<{
    clipId: string;
    active: boolean;
    dx: number;
    dy: number;
    overLayer: boolean;
  } | null>(null);
  const [layerDragOverVideo, setLayerDragOverVideo] = useState(false);
  const [trackHeights, setTrackHeights] = useState({
    text: 28,
    layer: 34,
    video: 56,
    audio: 96,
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
      const maxH = key === "audio" ? 220 : 180;
      const nextH = Math.max(32, Math.min(maxH, Math.round(startH + (ev.clientY - startY))));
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

  // Track visible horizontal scroll viewport so audio waveforms render 1:1 razor-sharp at any clip length
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    let raf = 0;
    let lastWidth = Math.round(el.clientWidth || 1200);
    const commitViewport = () => {
      const nextLeft = Math.round(el.scrollLeft);
      const nextWidth = Math.round(el.clientWidth || 1200);
      lastWidth = nextWidth;
      setViewport((prev) =>
        prev.left === nextLeft && prev.width === nextWidth
          ? prev
          : { left: nextLeft, width: nextWidth }
      );
    };
    const syncViewport = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(commitViewport);
    };
    commitViewport();
    el.addEventListener("scroll", syncViewport, { passive: true });
    const ro = new ResizeObserver(() => {
      const nextWidth = Math.round(el.clientWidth || 1200);
      if (Math.abs(nextWidth - lastWidth) >= 1) {
        syncViewport();
      }
    });
    ro.observe(el);
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener("scroll", syncViewport);
      ro.disconnect();
    };
  }, []);

  // Listen for a custom key press when user chooses "Custom" in Cut Key picker
  useEffect(() => {
    if (!listeningCutKey || !onChangeCutShortcutKey) return;
    const onCaptureKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === "Escape") {
        setListeningCutKey(false);
        return;
      }
      if (e.key.length === 1 && /^[a-z0-9]$/i.test(e.key)) {
        onChangeCutShortcutKey(e.key.toLowerCase());
        setListeningCutKey(false);
        setCutKeyPopoverOpen(false);
      }
    };
    window.addEventListener("keydown", onCaptureKey, true);
    return () => window.removeEventListener("keydown", onCaptureKey, true);
  }, [listeningCutKey, onChangeCutShortcutKey]);

  // Keep playhead centered inside scroll viewport whenever user zooms with - / + or slider
  const prevZoomRef = useRef(zoom);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || prevZoomRef.current === zoom) return;
    prevZoomRef.current = zoom;
    const playheadX = currentTime * zoom;
    const halfView = el.clientWidth / 2;
    el.scrollLeft = Math.max(0, playheadX - halfView);
    const nextLeft = Math.round(el.scrollLeft);
    const nextWidth = Math.round(el.clientWidth || 1200);
    setViewport((prev) =>
      prev.left === nextLeft && prev.width === nextWidth
        ? prev
        : { left: nextLeft, width: nextWidth }
    );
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
    const startY = e.clientY;
    const initStart = item.startTime;
    const initDur = item.duration;
    let lastStart = initStart;
    let dropOnVideo = false;
    const dropThresholdY = Math.max(24, trackHeights.layer * 0.72);

    const onMove = (ev: PointerEvent) => {
      const dt = (ev.clientX - startX) / zoom;
      if (mode === "move") {
        lastStart = Math.max(0, Number((initStart + dt).toFixed(2)));
        onUpdateLayerTiming(item.id, lastStart, initDur);
        dropOnVideo = Boolean(onMoveLayerToVideo) && !trackControls.videoLocked && ev.clientY - startY > dropThresholdY;
        setLayerDragOverVideo(dropOnVideo);
        setDragHoverVideoTrack(dropOnVideo);
      } else {
        onUpdateLayerTiming(item.id, initStart, Math.max(0.5, Number((initDur + dt).toFixed(2))));
      }
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setLayerDragOverVideo(false);
      setDragHoverVideoTrack(false);
      if (dropOnVideo && onMoveLayerToVideo) {
        onMoveLayerToVideo(item.id, lastStart);
      }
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
        // Allow dragging up to A1 or down onto a brand new lane slot (auto-creates A3/A4/...)
        const maxLane = Math.max(resolvedAudioLaneCount, laneIdx + 1);
        const nextLane = Math.max(0, Math.min(maxLane, laneIdx + deltaLane));
        const nextStart = Math.max(0, Number((initStart + dt).toFixed(2)));
        if (nextLane !== laneIdx && audioLaneStates[nextLane]?.locked) {
          onUpdateAudioTiming(item.id, nextStart, initDur, laneIdx);
          setDragHoverAudioLane(null);
        } else {
          setDragHoverAudioLane(nextLane !== laneIdx ? nextLane : null);
          onUpdateAudioTiming(item.id, nextStart, initDur, nextLane);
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

  // Free drag video clip horizontally in time (creates/closes gaps, moves linked audio)
  // OR drag UP onto the Layer track to promote into a PiP/overlay layer!
  const startVideoClipDrag = (
    e: React.PointerEvent,
    clip: TimelineClip,
    clipStartTime: number
  ) => {
    if (e.button !== 0 || timelineTool === "razor" || trackControls.videoLocked) return;
    if (!onUpdateClipTiming && !onReorderClipToIndex) return;
    const startX = e.clientX;
    const startY = e.clientY;
    const initStart = clipStartTime;
    const upThresholdY = Math.max(26, trackHeights.video * 0.55);
    let moved = false;
    let overLayer = false;
    let latestStart = initStart;

    const onMove = (ev: PointerEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved && Math.abs(dx) < 4 && Math.abs(dy) < 4) return;
      moved = true;
      overLayer = Boolean(onMoveClipToLayer) && !trackControls.layersLocked && dy < -upThresholdY;
      setDragHoverLayerTrack(overLayer);

      let nextStart = Math.max(0, initStart + dx / zoom);
      // Gentle magnetic snap to playhead and neighbor edges within 8px
      const snapPx = 8;
      if (Math.abs(nextStart - currentTime) * zoom < snapPx) {
        nextStart = currentTime;
      } else {
        for (const t of clipTimings) {
          if (t.clip.id === clip.id) continue;
          if (Math.abs(nextStart - t.endTime) * zoom < snapPx) {
            nextStart = t.endTime;
            break;
          }
          if (Math.abs(nextStart + clip.duration - t.startTime) * zoom < snapPx) {
            nextStart = Math.max(0, t.startTime - clip.duration);
            break;
          }
        }
      }
      latestStart = Number(nextStart.toFixed(2));
      if (onUpdateClipTiming && !overLayer) {
        onUpdateClipTiming(clip.id, latestStart, clip.duration);
        setVideoDrag(null);
      } else {
        setVideoDrag({ clipId: clip.id, active: true, dx, dy, overLayer });
      }
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setDragHoverLayerTrack(false);
      setVideoDrag(null);
      if (moved) {
        if (overLayer && onMoveClipToLayer) {
          onMoveClipToLayer(clip.id, latestStart);
        } else {
          onSelect({ kind: "clip", id: clip.id });
        }
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  // Drag directly inside stereo L/R waveform body to select an Audition-style time region
  const startAudioRangeSelect = (
    e: React.PointerEvent<HTMLDivElement>,
    item: AudioTrackItem
  ) => {
    if (e.button !== 0) return;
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

    const clipEl = e.currentTarget;
    const rect = clipEl.getBoundingClientRect();
    const fracFromX = (clientX: number) =>
      Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));

    const anchorFrac = fracFromX(e.clientX);
    let dragged = false;

    const onMove = (ev: PointerEvent) => {
      const curFrac = fracFromX(ev.clientX);
      if (!dragged && Math.abs(ev.clientX - e.clientX) < 3) return;
      dragged = true;
      const startFrac = Math.min(anchorFrac, curFrac);
      const endFrac = Math.max(anchorFrac, curFrac);
      setAudioSel({ trackId: item.id, startFrac, endFrac });
    };

    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      if (!dragged) {
        // Simple click seeks playhead to exact spot inside the stereo waveform & clears tiny selection
        onSeek(Math.max(0, Math.min(totalDuration, item.startTime + anchorFrac * item.duration)));
        setAudioSel((prev) => (prev?.trackId === item.id ? null : prev));
        setPendingRangeGainDb(0);
      }
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  };

  const clearAudioSelection = () => {
    setAudioSel(null);
    setPendingRangeGainDb(0);
  };

  const selectEntireAudioClip = (item: AudioTrackItem) => {
    onSelect({ kind: "audio", id: item.id });
    setAudioSel({ trackId: item.id, startFrac: 0, endFrac: 1 });
    setPendingRangeGainDb(0);
  };

  const zoomToAudioSelection = (item: AudioTrackItem) => {
    if (!audioSel || audioSel.trackId !== item.id || !scrollRef.current) return;
    const selDur = Math.max(0.15, (audioSel.endFrac - audioSel.startFrac) * item.duration);
    const viewW = Math.max(320, scrollRef.current.clientWidth - 40);
    const nextZoom = Math.max(12, Math.min(600, Math.round((viewW * 0.7) / selDur)));
    const centerT =
      item.startTime + ((audioSel.startFrac + audioSel.endFrac) * 0.5) * item.duration;
    onZoomChange(nextZoom);
    requestAnimationFrame(() => {
      if (scrollRef.current) {
        scrollRef.current.scrollLeft = Math.max(0, centerT * nextZoom - viewW * 0.5);
      }
    });
  };

  const runRangeGainApply = async (trackId: string) => {
    if (!audioSel || audioSel.trackId !== trackId || !onApplyAudioRangeGain) return;
    if (Math.abs(pendingRangeGainDb) < 0.1 || rangeBusy) return;
    setRangeBusy(true);
    try {
      await onApplyAudioRangeGain(trackId, audioSel.startFrac, audioSel.endFrac, pendingRangeGainDb);
      setPendingRangeGainDb(0);
    } finally {
      setRangeBusy(false);
    }
  };

  const runRangeSilence = async (trackId: string) => {
    if (!audioSel || audioSel.trackId !== trackId || !onSilenceAudioRange || rangeBusy) return;
    setRangeBusy(true);
    try {
      await onSilenceAudioRange(trackId, audioSel.startFrac, audioSel.endFrac);
    } finally {
      setRangeBusy(false);
    }
  };

  const runRangeDelete = async (trackId: string) => {
    if (!audioSel || audioSel.trackId !== trackId || !onDeleteAudioRange || rangeBusy) return;
    setRangeBusy(true);
    try {
      await onDeleteAudioRange(trackId, audioSel.startFrac, audioSel.endFrac);
      clearAudioSelection();
    } finally {
      setRangeBusy(false);
    }
  };

  const runRangeFade = async (trackId: string, direction: "in" | "out") => {
    if (!audioSel || audioSel.trackId !== trackId || !onFadeAudioRange || rangeBusy) return;
    setRangeBusy(true);
    try {
      await onFadeAudioRange(trackId, audioSel.startFrac, audioSel.endFrac, direction);
    } finally {
      setRangeBusy(false);
    }
  };

  const closeSelectedGap = () => {
    if (!selectedGap) return;
    if (selectedGap.kind === "video" && onRippleDeleteVideoGap) {
      onRippleDeleteVideoGap(selectedGap.startTime, selectedGap.endTime);
    } else if (selectedGap.kind === "audio" && onRippleDeleteAudioGap) {
      onRippleDeleteAudioGap(selectedGap.laneIdx, selectedGap.startTime, selectedGap.endTime);
    }
    setSelectedGap(null);
  };

  // Clear gap selection whenever user selects any clip/layer/text/audio
  useEffect(() => {
    if (selected && selectedGap) {
      setSelectedGap(null);
    }
  }, [selected, selectedGap]);

  // Press Delete / Backspace to ripple-close the highlighted video OR audio gap (Premiere Pro style)
  useEffect(() => {
    if (!selectedGap) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        (e.target as HTMLElement | null)?.isContentEditable
      ) {
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        e.stopPropagation();
        if (selectedGap.kind === "video" && onRippleDeleteVideoGap) {
          onRippleDeleteVideoGap(selectedGap.startTime, selectedGap.endTime);
        } else if (selectedGap.kind === "audio" && onRippleDeleteAudioGap) {
          onRippleDeleteAudioGap(selectedGap.laneIdx, selectedGap.startTime, selectedGap.endTime);
        }
        setSelectedGap(null);
      } else if (e.key === "Escape") {
        setSelectedGap(null);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [selectedGap, onRippleDeleteAudioGap, onRippleDeleteVideoGap]);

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
    <section className="h-[358px] shrink-0 bg-[#111319] border-t border-[#232734] flex flex-col select-none">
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

          {/* Customizable Razor Cut Tool (default X) + Key Picker */}
          <div className="relative flex items-center shrink-0">
            <button
              onClick={() => onToolChange(timelineTool === "razor" ? "select" : "razor")}
              title={`Cut / Razor Tool (${cutShortcutKey.toUpperCase()}) — click video or audio to cut both together`}
              className={`flex items-center gap-1 pl-2 pr-1.5 py-1 rounded-l text-[11px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                timelineTool === "razor"
                  ? "bg-[#e85d35] text-white shadow-sm"
                  : "text-[#b8bfd2] hover:text-white hover:bg-[#1e222e]"
              }`}
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Cut</span>
              <span
                className={`text-[9px] font-mono px-1 rounded ${
                  timelineTool === "razor" ? "bg-black/20 text-white" : "bg-[#1a1e29] text-[#9fb1cc]"
                }`}
              >
                {cutShortcutKey.toUpperCase()}
              </span>
            </button>
            {onChangeCutShortcutKey && (
              <button
                type="button"
                onClick={() => {
                  setListeningCutKey(false);
                  setCutKeyPopoverOpen((v) => !v);
                }}
                title="Change Cut shortcut key"
                className={`px-1 py-1 rounded-r text-[10px] border-l border-white/10 transition-colors cursor-pointer ${
                  timelineTool === "razor"
                    ? "bg-[#d64f29] text-white hover:bg-[#bf4320]"
                    : "text-[#7a8298] hover:text-white hover:bg-[#1e222e]"
                }`}
              >
                <Keyboard className="w-3 h-3" />
              </button>
            )}

            {cutKeyPopoverOpen && onChangeCutShortcutKey && (
              <div
                onPointerDown={(e) => e.stopPropagation()}
                className="absolute top-full left-0 mt-1.5 z-50 w-56 rounded-lg bg-[#141720] border border-[#2c3345] shadow-2xl p-2.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-[#9096a8]">
                    Cut Shortcut Key
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setCutKeyPopoverOpen(false);
                      setListeningCutKey(false);
                    }}
                    className="text-[#6d748a] hover:text-white cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1">
                  {["x", "c", "b", "r", "s"].map((k) => {
                    const active = cutShortcutKey.toLowerCase() === k;
                    return (
                      <button
                        key={k}
                        type="button"
                        onClick={() => {
                          onChangeCutShortcutKey(k);
                          setListeningCutKey(false);
                        }}
                        className={`px-2 py-1 rounded font-mono text-[11px] font-semibold cursor-pointer transition-colors ${
                          active
                            ? "bg-[#e85d35] text-white"
                            : "bg-[#0d0f15] border border-[#262c3c] text-[#c5cbdc] hover:border-[#4b5675]"
                        }`}
                      >
                        {k.toUpperCase()}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => setListeningCutKey(true)}
                    className={`px-2 py-1 rounded text-[10px] font-medium cursor-pointer transition-colors ${
                      listeningCutKey
                        ? "bg-[#38bdf8] text-[#081018] animate-pulse"
                        : "bg-[#1a1f2c] border border-[#2c3345] text-[#9fb1cc] hover:text-white"
                    }`}
                  >
                    {listeningCutKey ? "Press any key..." : "Custom"}
                  </button>
                </div>

                {onChangeCutKeyMode && (
                  <div className="pt-1.5 border-t border-[#222736] space-y-1">
                    <span className="text-[9.5px] font-semibold uppercase tracking-wider text-[#6d748a]">
                      When Key Is Pressed
                    </span>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        onClick={() => onChangeCutKeyMode("razor")}
                        className={`px-1.5 py-1 rounded text-[10px] font-medium cursor-pointer ${
                          cutKeyMode === "razor"
                            ? "bg-[#38bdf8]/20 text-[#7dd3fc] border border-[#38bdf8]/50"
                            : "bg-[#0d0f15] text-[#8a91a6] border border-[#222736] hover:text-white"
                        }`}
                      >
                        Razor Tool
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeCutKeyMode("split")}
                        className={`px-1.5 py-1 rounded text-[10px] font-medium cursor-pointer ${
                          cutKeyMode === "split"
                            ? "bg-[#38bdf8]/20 text-[#7dd3fc] border border-[#38bdf8]/50"
                            : "bg-[#0d0f15] text-[#8a91a6] border border-[#222736] hover:text-white"
                        }`}
                      >
                        Split Playhead
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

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

          {/* Wave | Pitch toggle (Premiere Pro Waveform vs Adobe Audition 1.5 Spectral Pitch View) */}
          <div
            className="flex items-center rounded bg-[#181b21] border border-[#2a2f3a] p-0.5 ml-1 shrink-0"
            title="Switch audio layer display between Premiere Waveform and Adobe Audition 1.5 Pitch/Spectral view"
          >
            <button
              onClick={() => setAudioViewMode("waveform")}
              className={`px-2 py-0.5 rounded-[3px] text-[10px] font-medium cursor-pointer transition-colors ${
                audioViewMode === "waveform"
                  ? "bg-[#3b6f9c] text-white"
                  : "text-[#8e97aa] hover:text-white"
              }`}
            >
              Wave
            </button>
            <button
              onClick={() => setAudioViewMode("spectral")}
              className={`px-2 py-0.5 rounded-[3px] text-[10px] font-medium cursor-pointer transition-colors ${
                audioViewMode === "spectral"
                  ? "bg-[#6d468c] text-[#ffe48c]"
                  : "text-[#8e97aa] hover:text-white"
              }`}
            >
              Pitch
            </button>
          </div>

          {onOpenAudioEditor && audioTracks.length > 0 && (
            <button
              onClick={() => {
                const target =
                  (selected?.kind === "audio" && audioTracks.find((a) => a.id === selected.id)) ||
                  audioTracks[0];
                if (target) onOpenAudioEditor(target);
              }}
              title="Open Audio Waveform Editor (Adobe Audition 1.5 style stereo + spectral editor)"
              className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#8dbde3] hover:text-white hover:bg-[#223446] whitespace-nowrap cursor-pointer"
            >
              <AudioWaveform className="w-3.5 h-3.5" />
              <span>Audition</span>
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

          {onCopySelected && (
            <button
              onClick={onCopySelected}
              disabled={!selected || selected.kind === "transition"}
              title="Copy selected video, audio, layer or text (Ctrl+C)"
              className="flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-medium text-[#b8bfd2] hover:text-white hover:bg-[#1e222e] disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Copy</span>
            </button>
          )}
          {onPasteClipboard && (
            <button
              onClick={onPasteClipboard}
              disabled={!hasClipboard}
              title="Paste copied clip at playhead (Ctrl+V)"
              className="flex items-center gap-1 px-1.5 py-1 rounded text-[11px] font-medium text-[#b8bfd2] hover:text-[#7dd3fc] hover:bg-[#1e222e] disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Paste</span>
            </button>
          )}

          <button
            onClick={() => {
              if (selectedGap) closeSelectedGap();
              else onDeleteSelected();
            }}
            disabled={!selected && !selectedGap}
            title={selectedGap ? "Delete selected gap & join clips (Del / Backspace)" : "Delete selected (leaves gap)"}
            className="flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#b8bfd2] hover:text-red-400 hover:bg-[#1e222e] disabled:opacity-35 disabled:cursor-not-allowed whitespace-nowrap cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{selectedGap ? "Close Gap" : "Delete"}</span>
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
                dragHoverLayerTrack ? "bg-[#38bdf8]/18 ring-1 ring-inset ring-[#38bdf8]/70" : ""
              } ${trackControls.layersHidden ? "opacity-45" : ""}`}
            >
              {layers.length === 0 && !dragHoverLayerTrack && (
                <div className="h-full flex items-center px-3 text-[10px] text-[#4b5369] pointer-events-none">
                  Drag image or video here to add a PiP overlay layer
                </div>
              )}
              {dragHoverLayerTrack && (
                <div className="h-full flex items-center justify-center text-[10px] font-semibold text-[#7dd3fc] pointer-events-none">
                  Drop to place on Layer track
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
              className={`border-b border-[#1c202a] relative transition-colors ${
                dragHoverVideoTrack ? "bg-[#e85d35]/14 ring-1 ring-inset ring-[#e85d35]/70" : ""
              } ${trackControls.videoHidden ? "opacity-45" : ""}`}
            >
              {layerDragOverVideo && (
                <div className="absolute inset-0 z-30 flex items-center justify-center text-[10px] font-semibold text-[#ffab91] pointer-events-none">
                  Drop to move to Video track
                </div>
              )}

              {/* Clickable empty gap zones on Video track (Click + Delete/Backspace to close gap) */}
              {onRippleDeleteVideoGap &&
                !trackControls.videoLocked &&
                (() => {
                  const sortedTimings = [...clipTimings].sort((a, b) => a.startTime - b.startTime);
                  const videoGaps: Array<{ startTime: number; endTime: number; duration: number }> = [];
                  let cursorEnd = 0;
                  for (const t of sortedTimings) {
                    if (t.startTime > cursorEnd + 0.08) {
                      videoGaps.push({
                        startTime: cursorEnd,
                        endTime: t.startTime,
                        duration: t.startTime - cursorEnd,
                      });
                    }
                    cursorEnd = Math.max(cursorEnd, t.endTime);
                  }
                  return videoGaps.map((gap) => {
                    const gapLeft = gap.startTime * zoom;
                    const gapWidth = Math.max(10, gap.duration * zoom);
                    const isGapSel =
                      selectedGap?.kind === "video" &&
                      Math.abs(selectedGap.startTime - gap.startTime) < 0.05;
                    return (
                      <div
                        key={`vgap-${gap.startTime.toFixed(2)}`}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelect(null);
                          clearAudioSelection();
                          setSelectedGap({
                            kind: "video",
                            laneIdx: -1,
                            startTime: gap.startTime,
                            endTime: gap.endTime,
                          });
                        }}
                        title={`Empty video gap (${gap.duration.toFixed(1)}s) — Click then press Delete / Backspace to join clips`}
                        style={{
                          left: gapLeft,
                          width: gapWidth,
                          backgroundImage: isGapSel
                            ? "repeating-linear-gradient(-45deg, rgba(232,93,53,0.24), rgba(232,93,53,0.24) 6px, rgba(32,18,14,0.32) 6px, rgba(32,18,14,0.32) 12px)"
                            : undefined,
                        }}
                        className={`absolute top-1.5 bottom-1.5 rounded-md flex items-center justify-center cursor-pointer transition-all group/vgap ${
                          isGapSel
                            ? "border border-[#ff9a76] ring-1 ring-[#e85d35]/80 z-10"
                            : "border border-dashed border-[#363d52]/60 hover:border-[#ff9a76]/70 hover:bg-[#e85d35]/10"
                        }`}
                      >
                        {isGapSel ? (
                          <button
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              onRippleDeleteVideoGap(gap.startTime, gap.endTime);
                              setSelectedGap(null);
                            }}
                            title="Close gap & join clips (Delete / Backspace)"
                            className="px-2 py-0.5 rounded bg-[#2a140e]/95 hover:bg-[#5e2718] border border-[#ff9a76] text-[9.5px] font-semibold text-[#ffe8df] shadow whitespace-nowrap cursor-pointer flex items-center gap-1"
                          >
                            <Trash2 className="w-2.5 h-2.5 text-[#ffab91]" />
                            <span>Join ({gap.duration.toFixed(1)}s)</span>
                          </button>
                        ) : (
                          gapWidth >= 46 && (
                            <span className="opacity-0 group-hover/vgap:opacity-100 text-[9px] font-mono text-[#ffab91] bg-[#16100e]/90 px-1.5 py-0.5 rounded pointer-events-none transition-opacity whitespace-nowrap">
                              Gap · {gap.duration.toFixed(1)}s
                            </span>
                          )
                        )}
                      </div>
                    );
                  });
                })()}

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

                const hasLinkedAudio = audioTracks.some((a) => a.linkedClipId === clip.id);
                const isDraggingThis = videoDrag?.active && videoDrag.clipId === clip.id;

                return (
                  <React.Fragment key={clip.id}>
                    <div
                      onPointerDown={(e) => startVideoClipDrag(e, clip, startTime)}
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
                      title={`${clip.name}\nStart: ${formatShortTime(startTime)}\nEnd: ${formatShortTime(timing.endTime)}\nDuration: ${clip.duration.toFixed(2)}s\n(${timelineTool === "razor" ? "Click to cut Video + Audio here" : `Drag left/right freely or UP to Layer track · ${cutShortcutKey.toUpperCase()} for Cut`})`}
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
                      style={{
                        left,
                        width,
                        transform: isDraggingThis
                          ? `translate(${videoDrag.dx}px, ${videoDrag.overLayer ? videoDrag.dy : 0}px)`
                          : undefined,
                      }}
                      className={`absolute top-1.5 bottom-1.5 rounded-md overflow-hidden group ${
                        isDraggingThis
                          ? "opacity-75 scale-[1.02] z-40 shadow-2xl ring-2 ring-[#38bdf8] cursor-grabbing"
                          : "transition-shadow"
                      } ${
                        timelineTool === "razor" ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"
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
                      {hasLinkedAudio && linkedSelection && (
                        <span
                          title="Linked to audio track — moving this video moves its audio together"
                          className="absolute top-1 right-2.5 z-10 inline-flex items-center justify-center w-4 h-4 rounded bg-[#0c1a26]/85 border border-[#3ea6ff]/50 text-[#7cc4ff] pointer-events-none"
                        >
                          <Link2 className="w-2.5 h-2.5" />
                        </span>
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

            {/* Multi-Layer Audio Tracks (A1 / A2 / A3+) — Audition-style Stacked Stereo L / R Frame */}
            {Array.from({ length: resolvedAudioLaneCount }).map((_, laneIdx) => {
              const theme = getAudioLaneTheme(laneIdx);
              const laneState = audioLaneStates[laneIdx] || { muted: false, solo: false, locked: false };
              const laneTracks = audioTracks
                .filter((tr) => Math.max(0, tr.trackIndex ?? 0) === laneIdx)
                .sort((a, b) => a.startTime - b.startTime);
              const laneDimmed =
                trackControls.audioMuted ||
                laneState.muted ||
                (anyLaneSolo && !laneState.solo);

              // Compute clickable empty gaps (including leading gap) on this audio lane
              const laneGaps: Array<{ startTime: number; endTime: number; duration: number }> = [];
              let runningEnd = 0;
              for (let gi = 0; gi < laneTracks.length; gi++) {
                const tr = laneTracks[gi];
                if (tr.startTime > runningEnd + 0.08) {
                  laneGaps.push({
                    startTime: runningEnd,
                    endTime: tr.startTime,
                    duration: tr.startTime - runningEnd,
                  });
                }
                runningEnd = Math.max(runningEnd, tr.startTime + tr.duration);
              }

              return (
                <div
                  key={`lane-a-${laneIdx}`}
                  style={{ height: trackHeights.audio }}
                  className={`relative border-b border-[#191d27] transition-colors ${
                    dragHoverAudioLane === laneIdx ? theme.dropBg : laneIdx % 2 === 1 ? "bg-[#0a0d14]" : "bg-[#070a10]"
                  } ${laneDimmed ? "opacity-45" : ""}`}
                >
                  {laneTracks.length === 0 && (
                    <div className="h-full flex items-center px-3 text-[10px] text-[#3a4256] pointer-events-none">
                      {laneIdx === 0
                        ? "A1 · Dialogue / Stereo L+R waveform"
                        : laneIdx === 1
                        ? "A2 · Music bed (drag audio here)"
                        : `A${laneIdx + 1} · Sound effects / extra layer`}
                    </div>
                  )}

                  {/* Clickable Premiere-style Audio Gap Zones (Click + Delete to join front & back audio) */}
                  {onRippleDeleteAudioGap &&
                    !laneState.locked &&
                    !trackControls.audioLocked &&
                    laneGaps.map((gap) => {
                      const gapLeft = gap.startTime * zoom;
                      const gapWidth = Math.max(10, gap.duration * zoom);
                      const isGapSel =
                        selectedGap?.kind === "audio" &&
                        selectedGap?.laneIdx === laneIdx &&
                        Math.abs(selectedGap.startTime - gap.startTime) < 0.05;
                      return (
                        <div
                          key={`gap-${laneIdx}-${gap.startTime.toFixed(2)}`}
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            onSelect(null);
                            clearAudioSelection();
                            setSelectedGap({
                              kind: "audio",
                              laneIdx,
                              startTime: gap.startTime,
                              endTime: gap.endTime,
                            });
                          }}
                          title={`Empty gap (${gap.duration.toFixed(1)}s) — Click to select, then press Delete / Backspace to close gap & join audio`}
                          style={{
                            left: gapLeft,
                            width: gapWidth,
                            backgroundImage: isGapSel
                              ? "repeating-linear-gradient(-45deg, rgba(62,166,255,0.22), rgba(62,166,255,0.22) 6px, rgba(16,32,48,0.28) 6px, rgba(16,32,48,0.28) 12px)"
                              : undefined,
                          }}
                          className={`absolute top-[4px] bottom-[4px] rounded-[2px] flex items-center justify-center cursor-pointer transition-all group/gap ${
                            isGapSel
                              ? "border border-[#7cc4ff] ring-1 ring-[#3ea6ff]/70 z-10"
                              : "border border-transparent hover:border-dashed hover:border-[#3ea6ff]/50 hover:bg-[#3ea6ff]/10"
                          }`}
                        >
                          {isGapSel ? (
                            <button
                              type="button"
                              onPointerDown={(e) => e.stopPropagation()}
                              onClick={(e) => {
                                e.stopPropagation();
                                onRippleDeleteAudioGap(laneIdx, gap.startTime, gap.endTime);
                                setSelectedGap(null);
                              }}
                              title="Close gap & join front/back audio (Delete)"
                              className="px-2 py-1 rounded bg-[#0c1c2c]/95 hover:bg-[#194a73] border border-[#62b5ff] text-[9.5px] font-semibold text-[#e6f3ff] shadow whitespace-nowrap cursor-pointer flex items-center gap-1"
                            >
                              <Trash2 className="w-2.5 h-2.5 text-[#7cc4ff]" />
                              <span>Join ({gap.duration.toFixed(1)}s)</span>
                            </button>
                          ) : (
                            gapWidth >= 46 && (
                              <span className="opacity-0 group-hover/gap:opacity-100 text-[9px] font-mono text-[#7cc4ff] bg-[#0a1320]/85 px-1.5 py-0.5 rounded pointer-events-none transition-opacity whitespace-nowrap">
                                Gap · {gap.duration.toFixed(1)}s
                              </span>
                            )
                          )}
                        </div>
                      );
                    })}

                  {laneTracks.map((track) => {
                    const left = track.startTime * zoom;
                    const width = Math.max(40, track.duration * zoom);
                    const isSelected =
                      (selected?.kind === "audio" && selected.id === track.id) ||
                      Boolean(linkedSelection && selected?.kind === "clip" && track.linkedClipId === selected.id);
                    const fiPct = track.duration > 0 ? Math.min(45, ((track.fadeIn || 0) / track.duration) * 100) : 0;
                    const foPct = track.duration > 0 ? Math.min(45, ((track.fadeOut || 0) / track.duration) * 100) : 0;
                    const isSpectral = audioViewMode === "spectral";
                    const headerH = 17;
                    const trackSel =
                      audioSel && audioSel.trackId === track.id && audioSel.endFrac - audioSel.startFrac > 0.004
                        ? { startFrac: audioSel.startFrac, endFrac: audioSel.endFrac }
                        : null;
                    const selDurSec = trackSel ? (trackSel.endFrac - trackSel.startFrac) * track.duration : 0;
                    const selCenterPx = trackSel
                      ? ((trackSel.startFrac + trackSel.endFrac) * 0.5) * width
                      : width * 0.5;
                    const hudCenterPx =
                      width < 320
                        ? width * 0.5
                        : Math.max(160, Math.min(width - 160, selCenterPx));
                    const volDb =
                      (track.volume ?? 100) <= 0
                        ? "-∞"
                        : `${(20 * Math.log10((track.volume ?? 100) / 100)) >= 0 ? "+" : ""}${(20 * Math.log10((track.volume ?? 100) / 100)).toFixed(1)} dB`;

                    const fxLabel =
                      track.effect === "clean-all"
                        ? "CLEAN"
                        : track.effect === "podcast-studio"
                        ? "POD"
                        : track.effect === "podcast-warm"
                        ? "FM"
                        : track.effect === "podcast-crisp"
                        ? "NEWS"
                        : track.effect && track.effect !== "none"
                        ? track.effect.split("-")[0].toUpperCase()
                        : "";

                    return (
                      <div
                        key={track.id}
                        style={{ left, width }}
                        className={`absolute top-[2px] bottom-[2px] rounded-[3px] border overflow-visible transition-shadow group ${
                          isSpectral
                            ? isSelected
                              ? "bg-[#060811] border-[#ffe48c] ring-1 ring-[#67e8f9] z-20"
                              : "bg-[#060811] border-[#31384d] hover:border-[#6d82b0]"
                            : isSelected
                            ? "bg-[#080b12] border-[#6ea2d4] ring-1 ring-[#3ea6ff]/80 z-20"
                            : "bg-[#080b12] border-[#253042] hover:border-[#4b6587]"
                        } ${track.muted ? "opacity-40" : ""}`}
                      >
                        {/* Inner clipped stereo waveform frame */}
                        <div className="relative w-full h-full rounded-[2px] overflow-hidden">
                          <AudioWaveformCanvas
                            waveform={track.waveform || []}
                            waveformR={track.waveformR}
                            widthPx={width}
                            heightPx={Math.max(28, trackHeights.audio - 6)}
                            volume={track.volume ?? 100}
                            muted={track.muted || laneDimmed}
                            variant="timeline"
                            tone={theme.tone}
                            selected={isSelected}
                            viewMode={audioViewMode}
                            audioUrl={track.url}
                            trimStartSec={track.trimStart || 0}
                            durationSec={track.duration}
                            sourceDurationSec={track.sourceDuration || track.duration}
                            selectionRange={trackSel}
                            previewGainDb={trackSel ? pendingRangeGainDb : 0}
                            topOffsetPx={headerH}
                            clipLeftPx={left}
                            viewportLeftPx={viewport.left}
                            viewportWidthPx={viewport.width}
                          />

                          {fiPct > 1 && (
                            <div
                              className="absolute left-0 top-[17px] bottom-0 pointer-events-none bg-gradient-to-r from-black/60 to-transparent"
                              style={{ width: `${fiPct}%` }}
                            />
                          )}
                          {foPct > 1 && (
                            <div
                              className="absolute right-0 top-[17px] bottom-0 pointer-events-none bg-gradient-to-l from-black/60 to-transparent"
                              style={{ width: `${foPct}%` }}
                            />
                          )}

                          {/* Interactive Stereo Waveform Selection Surface (drag to select range, click to seek, dbl-click for full Audition modal) */}
                          <div
                            onPointerDown={(e) => startAudioRangeSelect(e, track)}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              if (onOpenAudioEditor) onOpenAudioEditor(track);
                            }}
                            title={`Drag on waveform to select range · Click to seek · Double-click for full Audition Editor`}
                            className={`absolute left-0 right-2 bottom-0 ${
                              timelineTool === "razor" ? "cursor-crosshair" : "cursor-text"
                            }`}
                            style={{ top: headerH }}
                          />

                          {/* Clip Header Strip (Drag THIS strip horizontally to move, vertically to change lane A1/A2/A3+) */}
                          <div
                            onPointerDown={(e) => startAudioDrag(e, track, "move")}
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              if (onOpenAudioEditor) onOpenAudioEditor(track);
                            }}
                            title={`${track.name} (A${laneIdx + 1})\nDrag this bar to move horizontally or across A1 / A2 / A3+ lanes`}
                            className={`absolute top-0 left-0 right-0 h-[17px] px-1.5 flex items-center justify-between gap-1 border-b border-white/10 ${
                              timelineTool === "razor" ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"
                            } ${
                              isSpectral
                                ? "bg-[#0d111d] text-[#dbeafe]"
                                : isSelected
                                ? "bg-[#1a2b3f] text-[#eaf4ff]"
                                : "bg-[#111926] text-[#9fb8d1] hover:bg-[#162233]"
                            }`}
                          >
                            <div className="flex items-center gap-1 min-w-0">
                              <GripHorizontal className="w-2.5 h-2.5 opacity-60 shrink-0" />
                              {track.linkedClipId && linkedSelection && (
                                <Link2
                                  className="w-2.5 h-2.5 text-[#3ea6ff] shrink-0"
                                  aria-label="Linked to video clip"
                                />
                              )}
                              <span className="text-[10px] font-medium leading-none truncate">
                                {track.name}
                              </span>
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {width >= 110 && (
                                <button
                                  type="button"
                                  onPointerDown={(e) => e.stopPropagation()}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    selectEntireAudioClip(track);
                                  }}
                                  title="Select entire audio clip for dB gain / Silence / Cut"
                                  className="px-1 py-[1px] rounded text-[8.5px] font-semibold bg-[#223247] hover:bg-[#315072] text-[#b9d7f5] cursor-pointer transition-colors"
                                >
                                  All
                                </button>
                              )}
                              <span className="text-[9px] font-mono leading-none opacity-90">
                                {fxLabel ? `${fxLabel} · ` : ""}
                                {volDb}
                              </span>
                            </div>
                          </div>

                          {/* Right-edge trim handle */}
                          <div
                            onPointerDown={(e) => startAudioDrag(e, track, "resize-right")}
                            title="Drag to trim audio clip length"
                            className="absolute right-0 top-0 bottom-0 w-2 cursor-col-resize hover:bg-[#3ea6ff]/50 transition-colors"
                          />
                        </div>

                        {/* Floating Audition Gain & Range Action Pill (matches Screenshot 2!) */}
                        {trackSel && (
                          <div
                            onPointerDown={(e) => e.stopPropagation()}
                            style={{ left: hudCenterPx }}
                            className="absolute -top-9 -translate-x-1/2 z-40 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#131926]/95 border border-[#3a4d66] shadow-xl backdrop-blur-sm whitespace-nowrap"
                          >
                            <Volume2 className="w-3.5 h-3.5 text-[#38d39f] shrink-0" />
                            <input
                              type="range"
                              min={-24}
                              max={12}
                              step={0.5}
                              value={pendingRangeGainDb}
                              onChange={(e) => setPendingRangeGainDb(parseFloat(e.target.value))}
                              className="studio-slider w-20"
                              title="Preview dB gain on selected stereo region"
                            />
                            <span className="font-mono text-[10px] font-semibold text-white min-w-[42px] text-right">
                              {pendingRangeGainDb > 0
                                ? `+${pendingRangeGainDb.toFixed(1)}`
                                : pendingRangeGainDb.toFixed(1)}{" "}
                              dB
                            </span>
                            <button
                              type="button"
                              disabled={Math.abs(pendingRangeGainDb) < 0.1 || rangeBusy}
                              onClick={() => runRangeGainApply(track.id)}
                              className="px-2 py-0.5 rounded bg-[#2e8f6e] hover:bg-[#39aa83] text-white text-[9.5px] font-bold disabled:opacity-35 cursor-pointer"
                            >
                              Apply
                            </button>
                            <span className="h-3 w-px bg-[#2b374a]" />
                            <span className="text-[9.5px] font-mono text-[#8fb4d9]">
                              {selDurSec.toFixed(1)}s
                            </span>
                            {onFadeAudioRange && (
                              <>
                                <button
                                  type="button"
                                  disabled={rangeBusy}
                                  onClick={() => runRangeFade(track.id, "in")}
                                  title="Fade Up (Fade In) across selected audio region"
                                  className="px-1.5 py-0.5 rounded hover:bg-[#1f3b31] text-[#6ee7b7] hover:text-white cursor-pointer disabled:opacity-40 flex items-center gap-0.5 text-[9px] font-medium"
                                >
                                  <TrendingUp className="w-3 h-3" />
                                  <span>In</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={rangeBusy}
                                  onClick={() => runRangeFade(track.id, "out")}
                                  title="Fade Down (Fade Out) across selected audio region"
                                  className="px-1.5 py-0.5 rounded hover:bg-[#3d2d1d] text-[#fcd34d] hover:text-white cursor-pointer disabled:opacity-40 flex items-center gap-0.5 text-[9px] font-medium"
                                >
                                  <TrendingDown className="w-3 h-3" />
                                  <span>Out</span>
                                </button>
                              </>
                            )}
                            {onSilenceAudioRange && (
                              <button
                                type="button"
                                disabled={rangeBusy}
                                onClick={() => runRangeSilence(track.id)}
                                title="Silence selected audio region"
                                className="p-1 rounded hover:bg-[#233145] text-[#cbd5e1] hover:text-white cursor-pointer disabled:opacity-40"
                              >
                                <VolumeX className="w-3 h-3" />
                              </button>
                            )}
                            {onDeleteAudioRange && (
                              <button
                                type="button"
                                disabled={rangeBusy}
                                onClick={() => runRangeDelete(track.id)}
                                title="Cut selected audio region & join remaining parts"
                                className="p-1 rounded hover:bg-[#3a2224] text-[#fca5a5] hover:text-red-300 cursor-pointer disabled:opacity-40"
                              >
                                <Scissors className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => zoomToAudioSelection(track)}
                              title="Zoom to selected region"
                              className="p-1 rounded hover:bg-[#233145] text-[#7cc4ff] hover:text-white cursor-pointer"
                            >
                              <ZoomIn className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={clearAudioSelection}
                              title="Clear selection"
                              className="p-0.5 rounded hover:bg-[#233145] text-[#8d9cb3] hover:text-white cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}

            {onAddAudioLane && (
              <div
                className={`h-7 border-b border-[#191d27] flex items-center px-3 text-[10px] transition-colors ${
                  dragHoverAudioLane !== null && dragHoverAudioLane >= resolvedAudioLaneCount
                    ? "bg-[#38bdf8]/18 text-[#7dd3fc] font-semibold ring-1 ring-inset ring-[#38bdf8]/60"
                    : "text-[#555e73]"
                }`}
              >
                <Music className="w-3 h-3 mr-1.5 opacity-60" />
                <span>
                  {dragHoverAudioLane !== null && dragHoverAudioLane >= resolvedAudioLaneCount
                    ? `Drop here to create new audio lane A${dragHoverAudioLane + 1}`
                    : audioViewMode === "spectral"
                    ? "Pitch view (Audition 1.5 style): Low bass at bottom · High treble at top · Cyan line = vocal pitch"
                    : `Stereo L/R frame: Drag clips left/right/up/down across tracks · Click empty gap + Del to join · ${cutShortcutKey.toUpperCase()} for Cut · Ctrl+C / Ctrl+V copy & paste`}
                </span>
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

            {/* Premiere Pro-style cyan-blue Playhead */}
            <div
              style={{ left: currentTime * zoom }}
              className="absolute top-0 bottom-0 w-[1.5px] bg-[#3ea6ff] pointer-events-none z-30 shadow-[0_0_6px_rgba(62,166,255,0.45)]"
            >
              <div className="w-2.5 h-3 -ml-[4.5px] bg-[#3ea6ff] rounded-b-[2px]" />
            </div>
          </div>
        </div>

        {/* Premiere Pro-style Vertical Stereo dB Audio Level Meter */}
        <StereoLevelMeter
          isPlaying={isPlaying}
          getLevels={getAudioLevels ?? (() => ({ lDb: -60, rDb: -60 }))}
        />
      </div>
    </section>
  );
}
