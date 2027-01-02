import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AudioLaneState,
  AudioTrackItem,
  CanvasPresetId,
  ColorAdjustments,
  DragPayload,
  LayerItem,
  MediaAsset,
  PhotoTemplateId,
  PreviewQuality,
  ProjectState,
  SelectedItem,
  SidebarTab,
  TextOverlay,
  TextTemplateId,
  TimelineClip,
  TimelineMarker,
  TrackControls,
  TransitionType,
  VideoEffectId,
} from "./types/editor";
import {
  CANVAS_PRESETS,
  createInitialProject,
  DEFAULT_ADJUSTMENTS,
  DEFAULT_BG_REMOVAL,
  DEFAULT_TRACK_CONTROLS,
  PHOTO_TEMPLATES,
  TEXT_TEMPLATES,
  VIDEO_EFFECTS,
} from "./data/presets";
import {
  computeClipTimings,
  computeTotalDuration,
  extractAudioMetaStereo,
  extractVideoAudioInfo,
  uid,
} from "./utils/time";
import { createMediaCache, getOrLoadVideo } from "./engine/canvasRenderer";
import { LiveAudioEngine } from "./engine/audioEngine";
import {
  applyGainDbToRange,
  cleanNoiseAndEchoBuffer,
  decodeUrlToAudioBuffer,
  deleteRangeFromBuffer,
  encodeAudioBufferToWav,
  extractStereoPeaks,
  fadeRangeInBuffer,
  silenceRangeInBuffer,
} from "./utils/audioBufferOps";
import { TopHeader } from "./components/TopHeader";
import { AssetSidebar } from "./components/AssetSidebar";
import { PreviewMonitor } from "./components/PreviewMonitor";
import { InspectorPanel } from "./components/InspectorPanel";
import { TimelinePanel } from "./components/TimelinePanel";
import { ExportModal } from "./components/ExportModal";
import { AudioWaveformStudio } from "./components/AudioWaveformStudio";
import { ShortcutsModal } from "./components/ShortcutsModal";
import { InstallAppModal } from "./components/InstallAppModal";
import { FastDownloaderModal, ImportedDownloadedMedia } from "./components/FastDownloaderModal";
import { LocationStudioModal } from "./components/LocationStudioModal";
import { ImportedMapAsset } from "./types/locationStudio";
import { OfflineIndicator } from "./components/OfflineIndicator";
import { CreativeHubModal, HubTab } from "./components/studio/CreativeHubModal";
import { STUDIO_EFFECT_MAP } from "./data/studio/effectsLibrary";
import {
  AudioLibraryItem,
  ProjectSnapshot,
  TextLibraryPreset,
  VideoTemplateDef,
} from "./types/studio";
import { usePWAInstall } from "./hooks/usePWAInstall";

const STORAGE_KEY = "drishyacut_project_v3";
const SNAPSHOTS_KEY = "drishyacut_snapshots_v1";

function normalizeClip(clip: TimelineClip): TimelineClip {
  return {
    ...clip,
    effects: Array.isArray(clip.effects) ? clip.effects : [],
    adjustments: { ...DEFAULT_ADJUSTMENTS, ...(clip.adjustments || {}) },
    bgRemoval: clip.bgRemoval ? { ...DEFAULT_BG_REMOVAL, ...clip.bgRemoval } : { ...DEFAULT_BG_REMOVAL },
    scale: clip.scale ?? 100,
    posX: clip.posX ?? 0.5,
    posY: clip.posY ?? 0.5,
    rotation: clip.rotation ?? 0,
    flipH: Boolean(clip.flipH),
    flipV: Boolean(clip.flipV),
    keyframes: clip.keyframes || {},
  };
}

function normalizeLayer(layer: LayerItem): LayerItem {
  return {
    ...layer,
    adjustments: { ...DEFAULT_ADJUSTMENTS, ...(layer.adjustments || {}) },
    bgRemoval: layer.bgRemoval ? { ...DEFAULT_BG_REMOVAL, ...layer.bgRemoval } : { ...DEFAULT_BG_REMOVAL },
    keyframes: layer.keyframes || {},
    visible: layer.visible !== false,
    locked: Boolean(layer.locked),
    flipH: Boolean(layer.flipH),
    flipV: Boolean(layer.flipV),
  };
}

function normalizeAudio(track: AudioTrackItem): AudioTrackItem {
  return {
    ...track,
    trimStart: track.trimStart ?? 0,
    trackIndex: Math.max(0, track.trackIndex ?? 0),
    speed: track.speed ?? 1,
    fadeIn: track.fadeIn ?? 0,
    fadeOut: track.fadeOut ?? 0,
    fadeCurve: track.fadeCurve || "smooth",
    effect: track.effect || "none",
    effectIntensity: track.effectIntensity ?? 65,
    waveform: Array.isArray(track.waveform) ? track.waveform : [],
  };
}

function findFreeAudioLane(
  existing: AudioTrackItem[],
  startTime: number,
  duration: number
): number {
  const end = startTime + Math.max(0.1, duration);
  let lane = 0;
  while (lane < 12) {
    const overlaps = existing.some((tr) => {
      if (Math.max(0, tr.trackIndex ?? 0) !== lane) return false;
      return tr.startTime < end - 0.05 && tr.startTime + tr.duration > startTime + 0.05;
    });
    if (!overlaps) return lane;
    lane += 1;
  }
  return lane;
}

function normalizeProject(parsed: ProjectState): ProjectState {
  const fallback = createInitialProject();
  const validMedia = (parsed.mediaLibrary || []).filter((m) => !m.url.startsWith("blob:"));
  const validClips = (parsed.clips || []).filter((c) => !c.url.startsWith("blob:")).map(normalizeClip);
  const validLayers = (parsed.layers || []).filter((l) => !l.url.startsWith("blob:")).map(normalizeLayer);
  const validAudio = (parsed.audioTracks || []).filter((a) => !a.url.startsWith("blob:")).map(normalizeAudio);
  const maxUsedLane = validAudio.reduce((m, t) => Math.max(m, t.trackIndex ?? 0), 0);
  const laneCount = Math.max(2, parsed.audioLaneCount ?? 2, maxUsedLane + 1);
  const laneStates: AudioLaneState[] = Array.isArray(parsed.audioLaneStates)
    ? parsed.audioLaneStates.map((l) => ({
        muted: Boolean(l?.muted),
        solo: Boolean(l?.solo),
        locked: Boolean(l?.locked),
      }))
    : [];
  while (laneStates.length < laneCount) {
    laneStates.push({ muted: false, solo: false, locked: false });
  }
  const preset = CANVAS_PRESETS.find((p) => p.id === parsed.canvasPreset);

  return {
    ...fallback,
    ...parsed,
    canvasPreset: parsed.canvasPreset || fallback.canvasPreset,
    canvasWidth: parsed.canvasWidth || preset?.width || fallback.canvasWidth,
    canvasHeight: parsed.canvasHeight || preset?.height || fallback.canvasHeight,
    mediaLibrary: validMedia.length > 0 ? validMedia : fallback.mediaLibrary,
    clips: validClips.length > 0 ? validClips : fallback.clips,
    layers: Array.isArray(parsed.layers) ? validLayers : fallback.layers,
    markers: Array.isArray(parsed.markers) ? parsed.markers : fallback.markers,
    trackControls: { ...DEFAULT_TRACK_CONTROLS, ...(parsed.trackControls || {}) },
    audioTracks: validAudio,
    audioLaneCount: laneCount,
    audioLaneStates: laneStates,
  };
}

function loadSavedProject(): ProjectState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialProject();
    const parsed = JSON.parse(raw) as ProjectState;
    if (!parsed || !Array.isArray(parsed.clips)) return createInitialProject();
    return normalizeProject(parsed);
  } catch {
    return createInitialProject();
  }
}

export default function App() {
  const [project, setProject] = useState<ProjectState>(() => loadSavedProject());
  const [historyMeta, setHistoryMeta] = useState<{ canUndo: boolean; canRedo: boolean }>({
    canUndo: false,
    canRedo: false,
  });
  const projectRef = useRef<ProjectState>(project);
  projectRef.current = project;
  const historyRef = useRef<ProjectState[]>([]);
  const futureRef = useRef<ProjectState[]>([]);
  const lastCoalesceRef = useRef<{ key: string; ts: number } | null>(null);

  const [activeTab, setActiveTab] = useState<SidebarTab>("effects");
  const [selected, setSelected] = useState<SelectedItem>(() => {
    const init = loadSavedProject();
    return init.clips[0] ? { kind: "clip", id: init.clips[0].id } : null;
  });
  const [currentTime, setCurrentTime] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [previewQuality, setPreviewQuality] = useState<PreviewQuality>("balanced");
  const [zoom, setZoom] = useState(64);
  const [exportOpen, setExportOpen] = useState(false);
  const [editingAudioTrackId, setEditingAudioTrackId] = useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [installOpen, setInstallOpen] = useState(false);
  const [downloaderOpen, setDownloaderOpen] = useState(false);
  const [locationStudioOpen, setLocationStudioOpen] = useState(false);
  const [studioHubOpen, setStudioHubOpen] = useState(false);
  const [studioHubTab, setStudioHubTab] = useState<HubTab>("images");
  const [snapshots, setSnapshots] = useState<ProjectSnapshot[]>(() => {
    try {
      const raw = localStorage.getItem(SNAPSHOTS_KEY);
      return raw ? (JSON.parse(raw) as ProjectSnapshot[]) : [];
    } catch {
      return [];
    }
  });
  const [rightPanelMode, setRightPanelMode] = useState<"inspector" | "effect-controls">("inspector");
  const [timelineTool, setTimelineTool] = useState<"select" | "razor">("select");
  const [linkedSelection, setLinkedSelection] = useState(true);
  const pwaInstall = usePWAInstall();
  const [renderVersion, setRenderVersion] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [externalTranscribeTarget, setExternalTranscribeTarget] = useState<AudioTrackItem | null>(null);

  const mediaCacheRef = useRef(createMediaCache());
  const audioEngineRef = useRef<LiveAudioEngine | null>(null);
  const projectFileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const bumpRafRef = useRef<number | null>(null);

  if (!audioEngineRef.current && typeof window !== "undefined") {
    audioEngineRef.current = new LiveAudioEngine();
  }

  useEffect(() => {
    return () => {
      if (bumpRafRef.current !== null) {
        cancelAnimationFrame(bumpRafRef.current);
        bumpRafRef.current = null;
      }
      audioEngineRef.current?.disposeAll();
    };
  }, []);

  const totalDuration = useMemo(() => {
    const base = computeTotalDuration(project.clips, project.texts, project.audioTracks);
    const maxLayerEnd = (project.layers || []).reduce(
      (max, l) => Math.max(max, l.startTime + l.duration),
      0
    );
    return Math.max(base, maxLayerEnd);
  }, [project.clips, project.layers, project.texts, project.audioTracks]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  useEffect(() => {
    try {
      const serializable: ProjectState = {
        ...project,
        mediaLibrary: project.mediaLibrary.filter((m) => !m.url.startsWith("blob:")),
        clips: project.clips.filter((c) => !c.url.startsWith("blob:")),
        layers: project.layers.filter((l) => !l.url.startsWith("blob:")),
        audioTracks: project.audioTracks.filter((a) => !a.url.startsWith("blob:")),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(serializable));
    } catch {
      // ignore quota errors
    }
  }, [project]);

  const syncHistoryMeta = useCallback(() => {
    setHistoryMeta({
      canUndo: historyRef.current.length > 0,
      canRedo: futureRef.current.length > 0,
    });
  }, []);

  const commitProject = useCallback(
    (updater: (prev: ProjectState) => ProjectState, recordHistory = true) => {
      const prev = projectRef.current;
      const next = updater(prev);
      if (next === prev) return;
      if (recordHistory) {
        historyRef.current = [...historyRef.current.slice(-49), prev];
        futureRef.current = [];
        lastCoalesceRef.current = null;
        syncHistoryMeta();
      }
      projectRef.current = next;
      setProject(next);
    },
    [syncHistoryMeta]
  );

  // Coalesce rapid continuous edits (sliders, drags, typing) into one clean Ctrl+Z step
  const commitProjectContinuous = useCallback(
    (updater: (prev: ProjectState) => ProjectState, coalesceKey: string) => {
      const prev = projectRef.current;
      const next = updater(prev);
      if (next === prev) return;
      const now = Date.now();
      const last = lastCoalesceRef.current;
      if (!last || last.key !== coalesceKey || now - last.ts > 650) {
        historyRef.current = [...historyRef.current.slice(-49), prev];
        futureRef.current = [];
        syncHistoryMeta();
      }
      lastCoalesceRef.current = { key: coalesceKey, ts: now };
      projectRef.current = next;
      setProject(next);
    },
    [syncHistoryMeta]
  );

  const handleUndo = useCallback(() => {
    if (historyRef.current.length === 0) {
      showToast("Nothing to undo");
      return;
    }
    const previous = historyRef.current[historyRef.current.length - 1];
    historyRef.current = historyRef.current.slice(0, -1);
    futureRef.current = [projectRef.current, ...futureRef.current.slice(0, 49)];
    lastCoalesceRef.current = null;
    projectRef.current = previous;
    setProject(previous);
    syncHistoryMeta();
    showToast("Undo");
  }, [syncHistoryMeta, showToast]);

  const handleRedo = useCallback(() => {
    if (futureRef.current.length === 0) {
      showToast("Nothing to redo");
      return;
    }
    const next = futureRef.current[0];
    futureRef.current = futureRef.current.slice(1);
    historyRef.current = [...historyRef.current.slice(-49), projectRef.current];
    lastCoalesceRef.current = null;
    projectRef.current = next;
    setProject(next);
    syncHistoryMeta();
    showToast("Redo");
  }, [syncHistoryMeta, showToast]);

  const bumpRender = useCallback(() => {
    if (bumpRafRef.current !== null) return;
    bumpRafRef.current = requestAnimationFrame(() => {
      bumpRafRef.current = null;
      setRenderVersion((v) => v + 1);
    });
  }, []);

  const syncMediaElements = useCallback(
    (time: number, playing: boolean) => {
      const timings = computeClipTimings(project.clips);
      const globalAudioMuted = isMuted || project.trackControls.audioMuted;

      const tryPlayVideo = (vid: HTMLVideoElement) => {
        if (!vid.paused) return;
        const playPromise = vid.play();
        if (playPromise && typeof playPromise.catch === "function") {
          playPromise.catch(() => {
            // If browser blocks unmuted autoplay, mute the video element so visual playback always runs
            if (!vid.muted) {
              vid.muted = true;
              vid.play().catch(() => undefined);
            }
          });
        }
      };

      for (const t of timings) {
        if (t.clip.type !== "video") continue;
        const vid = getOrLoadVideo(mediaCacheRef.current, t.clip.url, bumpRender);
        const inside = time >= t.startTime - 0.1 && time <= t.endTime + 0.1;
        vid.muted = globalAudioMuted || t.clip.muted || !inside;
        vid.volume = Math.max(0, Math.min(1, t.clip.volume / 100));
        const rate = Math.max(0.25, Math.min(4, t.clip.speed || 1));
        if (Math.abs(vid.playbackRate - rate) > 0.01) vid.playbackRate = rate;

        const targetVidTime = t.clip.trimStart + Math.max(0, time - t.startTime) * rate;
        if (inside) {
          if (vid.readyState >= 1) {
            const clampedTarget = Number.isFinite(vid.duration) && vid.duration > 0
              ? Math.max(0, Math.min(vid.duration - 0.01, targetVidTime))
              : Math.max(0, targetVidTime);
            const drift = Math.abs(vid.currentTime - clampedTarget);
            const threshold = playing ? 0.45 : 0.05;
            if (drift > threshold && !vid.seeking) {
              try {
                vid.currentTime = clampedTarget;
              } catch {
                // ignore seek race
              }
            }
          }
          if (playing) tryPlayVideo(vid);
          else if (!vid.paused) vid.pause();
        } else if (!vid.paused) {
          vid.pause();
        }
      }

      // Sync video overlay / PiP layers
      for (const layer of project.layers || []) {
        if (layer.type !== "video") continue;
        const vid = getOrLoadVideo(mediaCacheRef.current, layer.url, bumpRender);
        const inside = layer.visible && time >= layer.startTime - 0.1 && time <= layer.startTime + layer.duration + 0.1;
        vid.muted = true;
        const targetVidTime = layer.trimStart + Math.max(0, time - layer.startTime);
        if (inside) {
          if (vid.readyState >= 1) {
            const clampedTarget = Number.isFinite(vid.duration) && vid.duration > 0
              ? Math.max(0, Math.min(vid.duration - 0.01, targetVidTime))
              : Math.max(0, targetVidTime);
            const drift = Math.abs(vid.currentTime - clampedTarget);
            const threshold = playing ? 0.45 : 0.05;
            if (drift > threshold && !vid.seeking) {
              try {
                vid.currentTime = clampedTarget;
              } catch {
                // ignore seek race
              }
            }
          }
          if (playing) tryPlayVideo(vid);
          else if (!vid.paused) vid.pause();
        } else if (!vid.paused) {
          vid.pause();
        }
      }

      // Sync Audio Track via Web Audio LiveAudioEngine (supports multi-layer Mute/Solo, 0-200% boost, fades & DSP effects)
      audioEngineRef.current?.sync(
        project.audioTracks,
        time,
        playing,
        globalAudioMuted,
        project.audioLaneStates
      );
    },
    [project.clips, project.layers, project.audioTracks, project.audioLaneStates, project.trackControls.audioMuted, isMuted, bumpRender]
  );

  // Always keep latest syncMediaElements accessible inside rAF playback loop (fixes stale closure bug!)
  const syncMediaElementsRef = useRef(syncMediaElements);
  syncMediaElementsRef.current = syncMediaElements;

  useEffect(() => {
    if (!isPlaying) syncMediaElements(currentTime, false);
  }, [currentTime, isPlaying, isMuted, syncMediaElements]);

  const playStartWallRef = useRef(0);
  const playStartTimeRef = useRef(0);

  useEffect(() => {
    if (!isPlaying) return;
    playStartWallRef.current = performance.now();
    playStartTimeRef.current = currentTime >= totalDuration - 0.05 ? 0 : currentTime;

    let rafId = 0;
    const tick = () => {
      const elapsed = (performance.now() - playStartWallRef.current) / 1000;
      const nextTime = playStartTimeRef.current + elapsed;
      if (nextTime >= totalDuration) {
        setCurrentTime(totalDuration);
        setIsPlaying(false);
        syncMediaElementsRef.current(totalDuration, false);
        return;
      }
      setCurrentTime(nextTime);
      syncMediaElementsRef.current(nextTime, true);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlaying, totalDuration]);

  const handleTogglePlay = useCallback(() => {
    audioEngineRef.current?.unlock();
    setIsPlaying((prev) => {
      const nextPlaying = !prev;
      const startTime = nextPlaying && currentTime >= totalDuration - 0.05 ? 0 : currentTime;
      if (nextPlaying && startTime === 0 && currentTime >= totalDuration - 0.05) {
        setCurrentTime(0);
      }
      // Kick media play/pause synchronously inside user gesture for browser autoplay compliance
      syncMediaElementsRef.current(startTime, nextPlaying);
      return nextPlaying;
    });
  }, [currentTime, totalDuration]);

  const handleSeek = useCallback(
    (time: number) => {
      const clamped = Math.max(0, Math.min(totalDuration, time));
      setCurrentTime(clamped);
      if (isPlaying) {
        playStartWallRef.current = performance.now();
        playStartTimeRef.current = clamped;
      }
    },
    [totalDuration, isPlaying]
  );

  const getActiveClipIdAtPlayhead = useCallback((): string | null => {
    const timings = computeClipTimings(project.clips);
    const active = timings.find((t) => currentTime >= t.startTime && currentTime <= t.endTime);
    return active?.clip.id || project.clips[0]?.id || null;
  }, [project.clips, currentTime]);

  const handleSelectCanvasPreset = (presetId: CanvasPresetId) => {
    const preset = CANVAS_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    commitProject((p) => ({
      ...p,
      canvasPreset: preset.id,
      aspectRatio: preset.aspectRatio,
      canvasWidth: preset.width,
      canvasHeight: preset.height,
    }));
    showToast(`Canvas set to ${preset.label} (${preset.width}×${preset.height})`);
  };

  const handleSetCustomCanvasSize = (width: number, height: number) => {
    commitProject((p) => ({
      ...p,
      canvasPreset: "custom",
      aspectRatio: "custom",
      canvasWidth: width,
      canvasHeight: height,
    }));
    showToast(`Custom canvas set to ${width}×${height}`);
  };

  const handleUploadMediaFiles = async (
    files: FileList,
    options?: { autoAddAudio?: boolean }
  ): Promise<MediaAsset[]> => {
    const newAssets: MediaAsset[] = [];
    const newAudioAssets: MediaAsset[] = [];

    for (const file of Array.from(files)) {
      const url = URL.createObjectURL(file);
      const name = file.name.replace(/\.[^.]+$/, "") || file.name;

      const lowerName = file.name.toLowerCase();
      const isImage =
        file.type.startsWith("image/") ||
        /\.(jpg|jpeg|png|webp|gif|bmp|avif)$/i.test(lowerName);
      const isVideo =
        file.type.startsWith("video/") ||
        /\.(mp4|webm|mov|m4v|mkv|ogv)$/i.test(lowerName);
      const isAudio =
        file.type.startsWith("audio/") ||
        /\.(mp3|wav|m4a|aac|ogg|oga|flac|opus|weba|wma|aiff|aif|mpga|amr|m4b|caf)$/i.test(lowerName);

      if (isAudio && !isVideo) {
        const meta = await extractAudioMetaStereo(file, 240);
        let dur = meta.duration;
        if (!Number.isFinite(dur) || dur <= 0.05) {
          dur = await new Promise<number>((resolve) => {
            const a = document.createElement("audio");
            a.preload = "metadata";
            a.onloadedmetadata = () =>
              resolve(Number.isFinite(a.duration) && a.duration > 0 ? a.duration : 8);
            a.onerror = () => resolve(8);
            a.src = url;
            setTimeout(() => resolve(8), 3000);
          });
        }
        const safeDur = Math.max(0.5, Number(dur.toFixed(2)));
        const asset: MediaAsset = {
          id: uid("aud"),
          name,
          type: "audio",
          url,
          duration: safeDur,
          mimeType: file.type || (lowerName.endsWith(".wav") ? "audio/wav" : lowerName.endsWith(".m4a") ? "audio/mp4" : "audio/mpeg"),
          waveform: meta.waveform,
          waveformR: meta.waveformR,
        };
        newAssets.push(asset);
        newAudioAssets.push(asset);
      } else if (isImage) {
        newAssets.push({
          id: uid("img"),
          name,
          type: "image",
          url,
          thumbnailUrl: url,
          duration: 4.0,
          mimeType: file.type || "image/jpeg",
        });
      } else if (isVideo) {
        const dur = await new Promise<number>((resolve) => {
          const v = document.createElement("video");
          v.preload = "metadata";
          v.onloadedmetadata = () => resolve(Number.isFinite(v.duration) ? v.duration : 6);
          v.onerror = () => resolve(6);
          v.src = url;
          setTimeout(() => resolve(6), 3000);
        });
        newAssets.push({
          id: uid("vid"),
          name,
          type: "video",
          url,
          duration: Math.max(1.5, Number(dur.toFixed(2))),
          mimeType: file.type || "video/mp4",
        });
      }
    }

    if (newAssets.length > 0) {
      const shouldAddAudioToTrack =
        options?.autoAddAudio !== false && newAudioAssets.length > 0;
      const newTracks: AudioTrackItem[] = shouldAddAudioToTrack
        ? newAudioAssets.map((asset, idx) => ({
            id: uid("track"),
            assetId: asset.id,
            name: asset.name,
            url: asset.url,
            startTime: Number((currentTime + idx * 0.2).toFixed(2)),
            duration: asset.duration,
            trimStart: 0,
            sourceDuration: asset.duration,
            volume: 100,
            muted: false,
            speed: 1,
            fadeIn: 0,
            fadeOut: 0,
            fadeCurve: "smooth",
            effect: "none",
            effectIntensity: 65,
            waveform: asset.waveform || [],
            waveformR: asset.waveformR,
          }))
        : [];

      commitProject((prev) => ({
        ...prev,
        mediaLibrary: [...newAssets, ...prev.mediaLibrary],
        audioTracks: newTracks.length > 0 ? [...prev.audioTracks, ...newTracks] : prev.audioTracks,
      }));

      if (newTracks.length > 0) {
        audioEngineRef.current?.unlock();
        setSelected({ kind: "audio", id: newTracks[0].id });
        if (newAudioAssets.length === newAssets.length) {
          setActiveTab("audio");
        }
        showToast(
          `Imported ${newAudioAssets.length} audio file${newAudioAssets.length > 1 ? "s" : ""} to timeline`
        );
      } else {
        showToast(`Added ${newAssets.length} file${newAssets.length > 1 ? "s" : ""} to library`);
      }
      return newAssets;
    } else {
      showToast("Unsupported file format. Try MP3, WAV, M4A, AAC, OGG, MP4, or JPG.");
      return [];
    }
  };

  const handleAddClipFromAsset = async (asset: MediaAsset, template: PhotoTemplateId = "full-bleed") => {
    if (asset.type === "audio") {
      handleAddAudioAsset(asset);
      return;
    }
    const existingTimings = computeClipTimings(project.clips);
    const clipStart = existingTimings.length > 0 ? existingTimings[existingTimings.length - 1].endTime : 0;
    const clipId = uid("clip");
    const newClip: TimelineClip = {
      id: clipId,
      assetId: asset.id,
      type: asset.type,
      name: asset.name,
      url: asset.url,
      duration: asset.type === "video" ? asset.duration : 4.0,
      trimStart: 0,
      sourceDuration: asset.duration,
      fit: "cover",
      motion: asset.type === "image" ? "zoom-in" : "static",
      photoTemplate: template,
      filter: "original",
      adjustments: { ...DEFAULT_ADJUSTMENTS },
      effects: [],
      bgRemoval: { ...DEFAULT_BG_REMOVAL },
      scale: 100,
      rotation: 0,
      flipH: false,
      flipV: false,
      opacity: 100,
      speed: 1,
      muted: false,
      volume: 100,
      transitionOut: { type: "dissolve", duration: 0.8 },
    };
    commitProject((prev) => ({ ...prev, clips: [...prev.clips, newClip] }));
    setSelected({ kind: "clip", id: clipId });

    // Automatically bring embedded video audio onto the Audio track (with high-res stereo waveform!)
    if (asset.type === "video") {
      const audioInfo = await extractVideoAudioInfo(asset.url, 240);
      if (audioInfo.hasAudio) {
        const linkedAudio: AudioTrackItem = {
          id: uid("track"),
          assetId: asset.id,
          name: `${asset.name} (Audio)`,
          url: asset.url,
          startTime: Number(clipStart.toFixed(2)),
          duration: asset.duration,
          trimStart: 0,
          sourceDuration: asset.duration,
          volume: 100,
          muted: false,
          speed: 1,
          fadeIn: 0,
          fadeOut: 0,
          fadeCurve: "smooth",
          effect: "none",
          effectIntensity: 65,
          linkedClipId: clipId,
          waveform: audioInfo.waveform,
          waveformR: audioInfo.waveformR,
        };
        commitProject((prev) => {
          const freeLane = findFreeAudioLane(prev.audioTracks, clipStart, asset.duration);
          const nextAudio: AudioTrackItem = { ...linkedAudio, trackIndex: freeLane };
          const nextLaneCount = Math.max(2, prev.audioLaneCount ?? 2, freeLane + 1);
          return {
            ...prev,
            // Mute the <video> element once its audio lives on the editable Audio track to avoid double echo
            clips: prev.clips.map((c) => (c.id === clipId ? { ...c, muted: true } : c)),
            audioTracks: [...prev.audioTracks, nextAudio],
            audioLaneCount: nextLaneCount,
          };
        }, false);
        showToast(`Added "${asset.name}" with embedded audio`);
        return;
      }
    }
    showToast(`Added "${asset.name}" to timeline`);
  };

  const handleAddLayerFromAsset = (asset: MediaAsset, dropTime?: number) => {
    if (asset.type === "audio") {
      handleAddAudioAsset(asset);
      return;
    }
    const start = Number((dropTime ?? currentTime).toFixed(2));
    const offsetCount = (project.layers || []).length % 4;
    const newLayer: LayerItem = {
      id: uid("layer"),
      assetId: asset.id,
      type: asset.type,
      name: asset.name,
      url: asset.url,
      startTime: start,
      duration: asset.type === "video" ? Math.min(8, asset.duration) : 3.5,
      trimStart: 0,
      sourceDuration: asset.duration,
      x: 0.72 - offsetCount * 0.08,
      y: 0.3 + offsetCount * 0.07,
      scale: 0.28,
      rotation: 0,
      opacity: 100,
      borderRadius: 12,
      shadow: true,
      flipH: false,
      flipV: false,
      blendMode: "source-over",
      filter: "original",
      adjustments: { ...DEFAULT_ADJUSTMENTS },
      bgRemoval: { ...DEFAULT_BG_REMOVAL },
      visible: true,
      locked: false,
    };
    commitProject((prev) => ({ ...prev, layers: [...(prev.layers || []), newLayer] }));
    setSelected({ kind: "layer", id: newLayer.id });
    showToast(`Added "${asset.name}" as overlay layer`);
  };

  const handleAddAudioAsset = (asset: MediaAsset) => {
    audioEngineRef.current?.unlock();
    const startAt = Number(currentTime.toFixed(2));
    const newId = uid("track");
    const chosenLane = findFreeAudioLane(projectRef.current.audioTracks, startAt, asset.duration);
    commitProject((prev) => {
      const newTrack: AudioTrackItem = {
        id: newId,
        assetId: asset.id,
        name: asset.name,
        url: asset.url,
        startTime: startAt,
        duration: asset.duration,
        trimStart: 0,
        sourceDuration: asset.duration,
        volume: 100,
        muted: false,
        trackIndex: chosenLane,
        speed: 1,
        fadeIn: 0,
        fadeOut: 0,
        fadeCurve: "smooth",
        effect: "none",
        effectIntensity: 65,
        waveform: asset.waveform || [],
        waveformR: asset.waveformR,
      };
      const nextLaneCount = Math.max(2, prev.audioLaneCount ?? 2, chosenLane + 1);
      const nextStates = [...(prev.audioLaneStates || [])];
      while (nextStates.length < nextLaneCount) {
        nextStates.push({ muted: false, solo: false, locked: false });
      }
      return {
        ...prev,
        audioTracks: [...prev.audioTracks, newTrack],
        audioLaneCount: nextLaneCount,
        audioLaneStates: nextStates,
      };
    });
    setSelected({ kind: "audio", id: newId });
    showToast(`Added "${asset.name}" to A${chosenLane + 1}`);
  };

  const handleAddEffectToClip = useCallback(
    (clipId: string, effectId: VideoEffectId) => {
      const preset = STUDIO_EFFECT_MAP[effectId] || VIDEO_EFFECTS.find((e) => e.id === effectId);
      if (!preset) return;
      commitProject((prev) => ({
        ...prev,
        clips: prev.clips.map((c) => {
          if (c.id !== clipId) return c;
          const existing = c.effects || [];
          if (existing.some((item) => item.id === effectId)) return c;
          return {
            ...c,
            effects: [...existing, { id: effectId, intensity: preset.defaultIntensity }],
          };
        }),
      }));
      setSelected({ kind: "clip", id: clipId });
      showToast(`Applied "${preset.label}" effect`);
    },
    [commitProject, showToast]
  );

  const handleAddEffectToSelected = (effectId: VideoEffectId) => {
    const targetId = selected?.kind === "clip" ? selected.id : getActiveClipIdAtPlayhead();
    if (!targetId) {
      showToast("Add a clip to the timeline first");
      return;
    }
    handleAddEffectToClip(targetId, effectId);
  };

  const handleAddTextTemplate = (templateId: TextTemplateId) => {
    const tpl = TEXT_TEMPLATES.find((t) => t.id === templateId) || TEXT_TEMPLATES[0];
    const item: TextOverlay = {
      id: uid("text"),
      templateId: tpl.id,
      text: tpl.sampleText,
      subtitle: tpl.sampleSubtitle,
      startTime: Number(Math.max(0, Math.min(totalDuration - 0.5, currentTime)).toFixed(2)),
      duration: 3.5,
      x: tpl.x,
      y: tpl.y,
      fontSize: tpl.fontSize,
      color: tpl.color,
      accentColor: tpl.accentColor,
      bgColor: tpl.bgColor,
      bgOpacity: tpl.bgOpacity,
      align: tpl.align,
      bold: tpl.bold,
      shadow: tpl.shadow,
      animation: tpl.animation,
      opacity: 100,
    };
    commitProject((prev) => ({ ...prev, texts: [...prev.texts, item] }));
    setSelected({ kind: "text", id: item.id });
    showToast(`Added "${tpl.label}" text design`);
  };

  const handleApplyPhotoTemplate = (templateId: PhotoTemplateId, explicitClipId?: string) => {
    const tpl = PHOTO_TEMPLATES.find((t) => t.id === templateId);
    if (!tpl) return;
    const targetId = explicitClipId || (selected?.kind === "clip" ? selected.id : getActiveClipIdAtPlayhead());
    if (!targetId) {
      showToast("Add a clip first");
      return;
    }
    commitProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) =>
        c.id === targetId
          ? {
              ...c,
              photoTemplate: templateId,
              motion: tpl.defaultMotion,
              templateCaption: c.templateCaption || tpl.defaultCaption,
            }
          : c
      ),
    }));
    setSelected({ kind: "clip", id: targetId });
    showToast(`Applied "${tpl.label}" frame`);
  };

  const handleApplyTransition = (type: TransitionType, duration: number, applyAll: boolean, explicitClipId?: string) => {
    if (project.clips.length < 2) {
      showToast("Add at least 2 clips for transitions");
      return;
    }
    const targetId =
      explicitClipId ||
      (selected?.kind === "transition"
        ? selected.clipId
        : selected?.kind === "clip"
        ? selected.id
        : project.clips[0].id);

    commitProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c, idx) => {
        if (idx === prev.clips.length - 1) return c;
        if (applyAll || c.id === targetId) return { ...c, transitionOut: { type, duration } };
        return c;
      }),
    }));
    showToast(applyAll ? "Applied transition to all clips" : "Transition applied");
  };

  const handleApplyColorToAllClips = (filter: TimelineClip["filter"], adjustments: ColorAdjustments) => {
    commitProject((prev) => ({
      ...prev,
      clips: prev.clips.map((c) => ({ ...c, filter, adjustments: { ...adjustments } })),
    }));
    showToast("Applied Lumetri color to all clips");
  };

  const handleDropPayloadOnClip = (clipId: string, payload: DragPayload) => {
    if (payload.kind === "effect") {
      handleAddEffectToClip(clipId, payload.id as VideoEffectId);
    } else if (payload.kind === "photo-template") {
      handleApplyPhotoTemplate(payload.id as PhotoTemplateId, clipId);
    } else if (payload.kind === "transition") {
      handleApplyTransition(payload.id as TransitionType, payload.duration || 0.8, false, clipId);
    } else if (payload.kind === "text-template") {
      handleAddTextTemplate(payload.id as TextTemplateId);
    } else if (payload.kind === "media") {
      const asset = project.mediaLibrary.find((m) => m.id === payload.id);
      if (asset) handleAddClipFromAsset(asset);
    }
  };

  const handleDropPayloadOnLayerTrack = (payload: DragPayload, dropTime: number) => {
    if (payload.kind === "media") {
      const asset = project.mediaLibrary.find((m) => m.id === payload.id);
      if (asset) handleAddLayerFromAsset(asset, dropTime);
    } else if (payload.kind === "text-template") {
      handleAddTextTemplate(payload.id as TextTemplateId);
    }
  };

  const handleDropPayloadOnTrack = (payload: DragPayload) => {
    if (payload.kind === "media") {
      const asset = project.mediaLibrary.find((m) => m.id === payload.id);
      if (asset) handleAddClipFromAsset(asset);
    } else if (payload.kind === "text-template") {
      handleAddTextTemplate(payload.id as TextTemplateId);
    } else {
      const activeId = getActiveClipIdAtPlayhead();
      if (activeId) handleDropPayloadOnClip(activeId, payload);
    }
  };

  const handleDropPayloadOnPreview = (payload: DragPayload) => {
    if (payload.kind === "text-template") {
      handleAddTextTemplate(payload.id as TextTemplateId);
      return;
    }
    if (payload.kind === "media") {
      const asset = project.mediaLibrary.find((m) => m.id === payload.id);
      if (asset) {
        handleAddLayerFromAsset(asset);
        return;
      }
    }
    const targetId = selected?.kind === "clip" ? selected.id : getActiveClipIdAtPlayhead();
    if (targetId) handleDropPayloadOnClip(targetId, payload);
  };

  // Keeps embedded/linked audio locked to its video clip whenever clips reorder, shift, resize, or trim
  const syncLinkedAudioToClips = useCallback(
    (
      prevClips: TimelineClip[],
      nextClips: TimelineClip[],
      prevAudios: AudioTrackItem[],
      options?: { trimmedStartClipId?: string; trimmedStartDelta?: number; matchEndClipId?: string }
    ): AudioTrackItem[] => {
      const prevMap = new Map(computeClipTimings(prevClips).map((t) => [t.clip.id, t]));
      const nextMap = new Map(computeClipTimings(nextClips).map((t) => [t.clip.id, t]));
      return prevAudios.map((audio) => {
        if (!audio.linkedClipId) return audio;
        const prevT = prevMap.get(audio.linkedClipId);
        const nextT = nextMap.get(audio.linkedClipId);
        if (!prevT || !nextT) return audio;

        const relOffset = audio.startTime - prevT.startTime;
        const nextStart = Math.max(0, Number((nextT.startTime + relOffset).toFixed(2)));
        let nextDur = audio.duration;
        let nextTrimStart = audio.trimStart || 0;

        if (options?.trimmedStartClipId === audio.linkedClipId && options.trimmedStartDelta) {
          const cut = options.trimmedStartDelta;
          nextTrimStart = Number((nextTrimStart + cut * (audio.speed || 1)).toFixed(2));
          nextDur = Math.max(0.5, Number((audio.duration - cut).toFixed(2)));
        } else if (options?.matchEndClipId === audio.linkedClipId) {
          nextDur = Math.max(0.5, Math.min(audio.sourceDuration || nextT.clip.duration, Number(nextT.clip.duration.toFixed(2))));
        }

        if (
          nextStart === audio.startTime &&
          nextDur === audio.duration &&
          nextTrimStart === (audio.trimStart || 0)
        ) {
          return audio;
        }
        return {
          ...audio,
          startTime: nextStart,
          duration: nextDur,
          trimStart: nextTrimStart,
        };
      });
    },
    []
  );

  const handleUpdateClip = useCallback(
    (id: string, patch: Partial<TimelineClip>, discrete = false) => {
      const key = `clip:${id}:${Object.keys(patch).join(",")}`;
      const updater = (prev: ProjectState) => {
        const nextClips = prev.clips.map((c) => (c.id === id ? { ...c, ...patch } : c));
        const durationChanged = patch.duration !== undefined;
        return {
          ...prev,
          clips: nextClips,
          audioTracks:
            durationChanged && linkedSelection
              ? syncLinkedAudioToClips(prev.clips, nextClips, prev.audioTracks, { matchEndClipId: id })
              : prev.audioTracks,
        };
      };
      if (discrete) commitProject(updater, true);
      else commitProjectContinuous(updater, key);
    },
    [commitProject, commitProjectContinuous, linkedSelection, syncLinkedAudioToClips]
  );

  const handleUpdateLayer = useCallback(
    (id: string, patch: Partial<LayerItem>, discrete = false) => {
      const key = `layer:${id}:${Object.keys(patch).join(",")}`;
      const updater = (prev: ProjectState) => ({
        ...prev,
        layers: prev.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
      });
      if (discrete) commitProject(updater, true);
      else commitProjectContinuous(updater, key);
    },
    [commitProject, commitProjectContinuous]
  );

  const handleUpdateText = useCallback(
    (id: string, patch: Partial<TextOverlay>, discrete = false) => {
      const key = `text:${id}:${Object.keys(patch).join(",")}`;
      const updater = (prev: ProjectState) => ({
        ...prev,
        texts: prev.texts.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      });
      if (discrete) commitProject(updater, true);
      else commitProjectContinuous(updater, key);
    },
    [commitProject, commitProjectContinuous]
  );

  const handleUpdateAudio = useCallback(
    (id: string, patch: Partial<AudioTrackItem>, discrete = false) => {
      const key = `audio:${id}:${Object.keys(patch).join(",")}`;
      const updater = (prev: ProjectState) => ({
        ...prev,
        audioTracks: prev.audioTracks.map((a) => (a.id === id ? { ...a, ...patch } : a)),
      });
      if (discrete) commitProject(updater, true);
      else commitProjectContinuous(updater, key);
    },
    [commitProject, commitProjectContinuous]
  );

  const handleDuplicateAudio = useCallback((id: string) => {
    const track = project.audioTracks.find((a) => a.id === id);
    if (!track) return;
    const newId = uid("track");
    const chosenLane = findFreeAudioLane(projectRef.current.audioTracks, track.startTime, track.duration);
    commitProject((prev) => {
      const dup: AudioTrackItem = {
        ...track,
        id: newId,
        trackIndex: chosenLane,
      };
      const nextLaneCount = Math.max(2, prev.audioLaneCount ?? 2, chosenLane + 1);
      const nextStates = [...(prev.audioLaneStates || [])];
      while (nextStates.length < nextLaneCount) {
        nextStates.push({ muted: false, solo: false, locked: false });
      }
      return {
        ...prev,
        audioTracks: [...prev.audioTracks, dup],
        audioLaneCount: nextLaneCount,
        audioLaneStates: nextStates,
      };
    });
    setSelected({ kind: "audio", id: newId });
    showToast(`Duplicated audio to A${chosenLane + 1}`);
  }, [project.audioTracks, commitProject, showToast]);

  const handleAutoCrossfadeAudio = useCallback(() => {
    commitProject((prev) => ({
      ...prev,
      audioTracks: prev.audioTracks.map((a) => ({
        ...a,
        fadeIn: Number(Math.min(0.8, a.duration * 0.25).toFixed(2)),
        fadeOut: Number(Math.min(0.8, a.duration * 0.25).toFixed(2)),
        fadeCurve: "smooth",
      })),
    }));
    showToast("Applied 0.8s smooth crossfade to all audio");
  }, [commitProject, showToast]);

  const handleOneClickCleanAudio = useCallback(
    async (trackId: string) => {
      const target = projectRef.current.audioTracks.find((a) => a.id === trackId);
      if (!target) return;
      try {
        const decoded = await decodeUrlToAudioBuffer(target.url);
        const cleaned = cleanNoiseAndEchoBuffer(decoded, 0.85);
        const wavBlob = encodeAudioBufferToWav(cleaned);
        const nextUrl = URL.createObjectURL(wavBlob);
        const peaks = extractStereoPeaks(cleaned, 280);
        commitProject((prev) => ({
          ...prev,
          audioTracks: prev.audioTracks.map((a) =>
            a.id === trackId
              ? {
                  ...a,
                  url: nextUrl,
                  waveform: peaks.left,
                  waveformR: peaks.right,
                  effect: "clean-all",
                  effectIntensity: 68,
                }
              : a
          ),
        }));
        showToast("Cleaned background noise, hum & echo — waveform updated");
      } catch {
        handleUpdateAudio(trackId, { effect: "clean-all", effectIntensity: 80 });
        showToast("Applied live Noise + Echo Cleanup FX");
      }
    },
    [commitProject, handleUpdateAudio, showToast]
  );

  const getAudioLevels = useCallback(
    () => audioEngineRef.current?.getMasterLevels() ?? { lDb: -60, rDb: -60 },
    []
  );

  // Inline Timeline Stereo Range Editing (Gain dB / Silence / Cut)
  const mapRangeToBufferSeconds = (
    target: AudioTrackItem,
    bufDur: number,
    startFrac: number,
    endFrac: number
  ): [number, number] => {
    const trim = Math.max(0, target.trimStart || 0);
    const clipSpan = Math.max(0.05, target.duration || bufDur);
    const s = Math.max(0, Math.min(bufDur - 0.02, trim + startFrac * clipSpan));
    const e = Math.max(s + 0.02, Math.min(bufDur, trim + endFrac * clipSpan));
    return [s, e];
  };

  const handleApplyAudioRangeGain = useCallback(
    async (trackId: string, startFrac: number, endFrac: number, gainDb: number) => {
      const target = projectRef.current.audioTracks.find((a) => a.id === trackId);
      if (!target || Math.abs(gainDb) < 0.1) return;
      try {
        const decoded = await decodeUrlToAudioBuffer(target.url);
        const [s, e] = mapRangeToBufferSeconds(target, decoded.duration, startFrac, endFrac);
        const nextBuf = applyGainDbToRange(decoded, gainDb, s, e);
        const wavBlob = encodeAudioBufferToWav(nextBuf);
        const nextUrl = URL.createObjectURL(wavBlob);
        const peaks = extractStereoPeaks(nextBuf, 280);
        commitProject((prev) => ({
          ...prev,
          audioTracks: prev.audioTracks.map((a) =>
            a.id === trackId
              ? { ...a, url: nextUrl, waveform: peaks.left, waveformR: peaks.right }
              : a
          ),
        }));
        showToast(
          `Applied ${gainDb > 0 ? "+" : ""}${gainDb.toFixed(1)} dB to selected audio range`
        );
      } catch {
        showToast("Could not modify this audio source directly");
      }
    },
    [commitProject, showToast]
  );

  const handleSilenceAudioRange = useCallback(
    async (trackId: string, startFrac: number, endFrac: number) => {
      const target = projectRef.current.audioTracks.find((a) => a.id === trackId);
      if (!target) return;
      try {
        const decoded = await decodeUrlToAudioBuffer(target.url);
        const [s, e] = mapRangeToBufferSeconds(target, decoded.duration, startFrac, endFrac);
        const nextBuf = silenceRangeInBuffer(decoded, s, e);
        const wavBlob = encodeAudioBufferToWav(nextBuf);
        const nextUrl = URL.createObjectURL(wavBlob);
        const peaks = extractStereoPeaks(nextBuf, 280);
        commitProject((prev) => ({
          ...prev,
          audioTracks: prev.audioTracks.map((a) =>
            a.id === trackId
              ? { ...a, url: nextUrl, waveform: peaks.left, waveformR: peaks.right }
              : a
          ),
        }));
        showToast("Silenced selected stereo audio range");
      } catch {
        showToast("Could not silence this audio source directly");
      }
    },
    [commitProject, showToast]
  );

  const handleDeleteAudioRange = useCallback(
    async (trackId: string, startFrac: number, endFrac: number) => {
      const target = projectRef.current.audioTracks.find((a) => a.id === trackId);
      if (!target) return;
      try {
        const decoded = await decodeUrlToAudioBuffer(target.url);
        const [s, e] = mapRangeToBufferSeconds(target, decoded.duration, startFrac, endFrac);
        const nextBuf = deleteRangeFromBuffer(decoded, s, e);
        const wavBlob = encodeAudioBufferToWav(nextBuf);
        const nextUrl = URL.createObjectURL(wavBlob);
        const peaks = extractStereoPeaks(nextBuf, 280);
        const targetLane = Math.max(0, target.trackIndex ?? 0);
        const targetEnd = target.startTime + target.duration;
        const removedDur = Math.max(0, e - s);
        const newDur = Math.min(
          Math.max(0.4, Number((target.duration - removedDur).toFixed(2))),
          Number(nextBuf.duration.toFixed(2))
        );
        const actualRemoved = Math.max(0, target.duration - newDur);
        commitProject((prev) => ({
          ...prev,
          audioTracks: prev.audioTracks.map((a) => {
            if (a.id === trackId) {
              return {
                ...a,
                url: nextUrl,
                duration: newDur,
                sourceDuration: Number(nextBuf.duration.toFixed(2)),
                waveform: peaks.left,
                waveformR: peaks.right,
              };
            }
            // Ripple-close any subsequent clips on the same lane so front & back join tightly
            if (
              actualRemoved > 0.04 &&
              Math.max(0, a.trackIndex ?? 0) === targetLane &&
              a.startTime >= targetEnd - 0.08
            ) {
              return {
                ...a,
                startTime: Math.max(0, Number((a.startTime - actualRemoved).toFixed(2))),
              };
            }
            return a;
          }),
        }));
        showToast(`Cut ${removedDur.toFixed(1)}s & joined audio`);
      } catch {
        showToast("Could not cut this audio source directly");
      }
    },
    [commitProject, showToast]
  );

  // Fade Up (Fade In) or Fade Down (Fade Out) on ANY selected region of an audio clip
  const handleFadeAudioRange = useCallback(
    async (
      trackId: string,
      startFrac: number,
      endFrac: number,
      direction: "in" | "out"
    ) => {
      const target = projectRef.current.audioTracks.find((a) => a.id === trackId);
      if (!target) return;
      try {
        const decoded = await decodeUrlToAudioBuffer(target.url);
        const [s, e] = mapRangeToBufferSeconds(target, decoded.duration, startFrac, endFrac);
        const nextBuf = fadeRangeInBuffer(decoded, s, e, direction);
        const wavBlob = encodeAudioBufferToWav(nextBuf);
        const nextUrl = URL.createObjectURL(wavBlob);
        const peaks = extractStereoPeaks(nextBuf, 280);
        commitProject((prev) => ({
          ...prev,
          audioTracks: prev.audioTracks.map((a) =>
            a.id === trackId
              ? { ...a, url: nextUrl, waveform: peaks.left, waveformR: peaks.right }
              : a
          ),
        }));
        showToast(
          direction === "in"
            ? `Applied Fade In (${(e - s).toFixed(1)}s)`
            : `Applied Fade Out (${(e - s).toFixed(1)}s)`
        );
      } catch {
        showToast("Could not apply fade to this audio source directly");
      }
    },
    [commitProject, showToast]
  );

  // Ripple-delete an empty gap between audio clips on the same lane so front & back join flush
  const handleRippleDeleteAudioGap = useCallback(
    (laneIndex: number, gapStart: number, gapEnd: number) => {
      const gapDur = gapEnd - gapStart;
      if (gapDur <= 0.04) return;
      commitProject((prev) => ({
        ...prev,
        audioTracks: prev.audioTracks.map((a) => {
          if (Math.max(0, a.trackIndex ?? 0) !== laneIndex) return a;
          if (a.startTime >= gapEnd - 0.05) {
            return {
              ...a,
              startTime: Math.max(0, Number((a.startTime - gapDur).toFixed(2))),
            };
          }
          return a;
        }),
      }));
      showToast(`Closed ${gapDur.toFixed(1)}s gap & joined audio`);
    },
    [commitProject, showToast]
  );

  const handleZoomLayer = useCallback(
    (id: string, delta: number) => {
      commitProjectContinuous(
        (prev) => ({
          ...prev,
          layers: prev.layers.map((l) =>
            l.id === id
              ? { ...l, scale: Math.max(0.1, Math.min(3.0, Number((l.scale + delta).toFixed(2)))) }
              : l
          ),
        }),
        `layer:${id}:scale`
      );
    },
    [commitProjectContinuous]
  );

  // - and + strictly zoom the bottom timeline layer tracks horizontally (12–600 px/s for deep waveform & cut view)
  const handleZoomTimeline = useCallback((direction: number) => {
    setZoom((z) => {
      const factor = direction > 0 ? 1.28 : 1 / 1.28;
      return Math.max(12, Math.min(600, Math.round(z * factor)));
    });
  }, []);

  const handleRegisterGeneratedAsset = useCallback(
    (asset: MediaAsset) => {
      commitProject((prev) => ({
        ...prev,
        mediaLibrary: [asset, ...prev.mediaLibrary],
      }));
    },
    [commitProject]
  );

  const handleAddGeneratedVideoToTimeline = (asset: MediaAsset, asLayer: boolean) => {
    if (asLayer) handleAddLayerFromAsset(asset);
    else handleAddClipFromAsset(asset);
  };

  const handleReorderLayer = (id: string, direction: "up" | "down") => {
    commitProject((prev) => {
      const idx = prev.layers.findIndex((l) => l.id === id);
      if (idx < 0) return prev;
      const target = direction === "up" ? idx + 1 : idx - 1;
      if (target < 0 || target >= prev.layers.length) return prev;
      const copy = [...prev.layers];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return { ...prev, layers: copy };
    });
  };

  const handleToggleTrackControl = (key: keyof TrackControls) => {
    commitProject((prev) => ({
      ...prev,
      trackControls: { ...prev.trackControls, [key]: !prev.trackControls[key] },
    }), true);
  };

  const handleAddAudioLane = () => {
    let createdIndex = 2;
    commitProject((prev) => {
      const nextCount = Math.max(2, prev.audioLaneCount ?? 2) + 1;
      createdIndex = nextCount - 1;
      const nextStates = [...(prev.audioLaneStates || [])];
      while (nextStates.length < nextCount) {
        nextStates.push({ muted: false, solo: false, locked: false });
      }
      return { ...prev, audioLaneCount: nextCount, audioLaneStates: nextStates };
    }, true);
    showToast(`Added audio layer A${createdIndex + 1}`);
  };

  const handleToggleAudioLaneState = (laneIndex: number, key: "muted" | "solo" | "locked") => {
    commitProject((prev) => {
      const count = Math.max(2, prev.audioLaneCount ?? 2, laneIndex + 1);
      const nextStates = [...(prev.audioLaneStates || [])];
      while (nextStates.length < count) {
        nextStates.push({ muted: false, solo: false, locked: false });
      }
      nextStates[laneIndex] = {
        ...nextStates[laneIndex],
        [key]: !nextStates[laneIndex][key],
      };
      return { ...prev, audioLaneCount: count, audioLaneStates: nextStates };
    }, true);
  };

  const handleAddMarker = useCallback(() => {
    const marker: TimelineMarker = {
      id: uid("mk"),
      time: Number(currentTime.toFixed(2)),
      label: `Marker ${(project.markers || []).length + 1}`,
      color: "#d4a24c",
    };
    commitProject((prev) => ({
      ...prev,
      markers: [...(prev.markers || []), marker],
    }));
    showToast(`Added marker at ${marker.time.toFixed(1)}s`);
  }, [currentTime, project.markers, commitProject, showToast]);

  const handleDeleteMarker = (id: string) => {
    commitProject((prev) => ({
      ...prev,
      markers: (prev.markers || []).filter((m) => m.id !== id),
    }));
  };

  const sliceWaveform = (wf: number[], ratio: number): [number[], number[]] => {
    if (!wf || wf.length < 4) return [wf || [], wf || []];
    const idx = Math.max(2, Math.min(wf.length - 2, Math.round(wf.length * ratio)));
    return [wf.slice(0, idx), wf.slice(idx)];
  };

  // Premiere Pro-style simultaneous Video + Audio Split at any timestamp (used by S, Ctrl+K, and Razor Tool click)
  const handleSplitAtTime = useCallback(
    (cutTime: number) => {
      const timings = computeClipTimings(project.clips);
      const activeClip = timings.find((t) => cutTime > t.startTime + 0.15 && cutTime < t.endTime - 0.15);
      const overlappingAudios = project.audioTracks.filter(
        (a) => cutTime > a.startTime + 0.15 && cutTime < a.startTime + a.duration - 0.15
      );

      if (!activeClip && overlappingAudios.length === 0) {
        showToast("Click or move playhead inside a video/audio clip to split");
        return;
      }

      let nextSelected: SelectedItem = selected;
      let splitClipCount = 0;
      let splitAudioCount = 0;

      commitProject((prev) => {
        let nextClips = prev.clips;
        let firstClipId: string | null = null;
        let secondClipId: string | null = null;
        let splitClipRefId: string | null = null;

        if (activeClip) {
          splitClipRefId = activeClip.clip.id;
          const splitOffset = cutTime - activeClip.startTime;
          const firstPart: TimelineClip = {
            ...activeClip.clip,
            duration: Number(splitOffset.toFixed(2)),
            transitionOut: { type: "none", duration: 0.5 },
          };
          const secondPart: TimelineClip = {
            ...activeClip.clip,
            id: uid("clip"),
            duration: Number((activeClip.clip.duration - splitOffset).toFixed(2)),
            trimStart:
              activeClip.clip.type === "video"
                ? activeClip.clip.trimStart + splitOffset * (activeClip.clip.speed || 1)
                : 0,
          };
          firstClipId = firstPart.id;
          secondClipId = secondPart.id;
          const idx = prev.clips.findIndex((c) => c.id === activeClip.clip.id);
          if (idx >= 0) {
            nextClips = [...prev.clips];
            nextClips.splice(idx, 1, firstPart, secondPart);
            splitClipCount = 1;
            nextSelected = { kind: "clip", id: secondPart.id };
          }
        }

        const nextAudios: AudioTrackItem[] = [];
        for (const audio of prev.audioTracks) {
          const isInside = cutTime > audio.startTime + 0.15 && cutTime < audio.startTime + audio.duration - 0.15;
          const shouldSplitAudio = isInside && (
            !activeClip ||
            audio.linkedClipId === splitClipRefId ||
            (cutTime >= activeClip.startTime && cutTime <= activeClip.endTime)
          );
          if (shouldSplitAudio) {
            const offset = cutTime - audio.startTime;
            const ratio = audio.duration > 0 ? offset / audio.duration : 0.5;
            const [wf1, wf2] = sliceWaveform(audio.waveform, ratio);
            const [wfR1, wfR2] = audio.waveformR ? sliceWaveform(audio.waveformR, ratio) : [undefined, undefined];
            const speed = audio.speed || 1;
            const firstAudio: AudioTrackItem = {
              ...audio,
              duration: Number(offset.toFixed(2)),
              fadeOut: 0,
              linkedClipId: audio.linkedClipId === splitClipRefId ? (firstClipId || undefined) : audio.linkedClipId,
              waveform: wf1,
              waveformR: wfR1,
            };
            const secondAudio: AudioTrackItem = {
              ...audio,
              id: uid("track"),
              startTime: Number(cutTime.toFixed(2)),
              duration: Number((audio.duration - offset).toFixed(2)),
              trimStart: Number(((audio.trimStart || 0) + offset * speed).toFixed(2)),
              fadeIn: 0,
              linkedClipId: audio.linkedClipId === splitClipRefId ? (secondClipId || undefined) : audio.linkedClipId,
              waveform: wf2,
              waveformR: wfR2,
            };
            nextAudios.push(firstAudio, secondAudio);
            splitAudioCount += 1;
            if (!activeClip) {
              nextSelected = { kind: "audio", id: secondAudio.id };
            }
          } else {
            nextAudios.push(audio);
          }
        }

        return { ...prev, clips: nextClips, audioTracks: nextAudios };
      });

      if (nextSelected) setSelected(nextSelected);
      handleSeek(cutTime);

      if (splitClipCount > 0 && splitAudioCount > 0) {
        showToast("Split video & audio together");
      } else if (splitClipCount > 0) {
        showToast("Video clip split");
      } else if (splitAudioCount > 0) {
        showToast("Audio track split");
      }
    },
    [project.clips, project.audioTracks, selected, commitProject, handleSeek, showToast]
  );

  const handleSplitAtPlayhead = useCallback(() => {
    handleSplitAtTime(currentTime);
  }, [handleSplitAtTime, currentTime]);

  // Premiere Pro Q: Ripple Trim Start of clip to playhead
  const handleTrimStartToPlayhead = useCallback(() => {
    const timings = computeClipTimings(project.clips);
    const active = timings.find((t) => currentTime > t.startTime + 0.2 && currentTime < t.endTime - 0.4);
    if (!active) {
      showToast("Move playhead inside a clip to trim start");
      return;
    }
    const cut = currentTime - active.startTime;
    const nextDur = Math.max(0.5, Number((active.clip.duration - cut).toFixed(2)));
    const nextTrim = active.clip.type === "video" ? active.clip.trimStart + cut * active.clip.speed : 0;
    commitProject((prev) => {
      const nextClips = prev.clips.map((c) =>
        c.id === active.clip.id ? { ...c, duration: nextDur, trimStart: nextTrim } : c
      );
      return {
        ...prev,
        clips: nextClips,
        audioTracks: linkedSelection
          ? syncLinkedAudioToClips(prev.clips, nextClips, prev.audioTracks, {
              trimmedStartClipId: active.clip.id,
              trimmedStartDelta: cut,
            })
          : prev.audioTracks,
      };
    });
    handleSeek(active.startTime);
    showToast(`Trimmed start by ${cut.toFixed(1)}s`);
  }, [project.clips, currentTime, linkedSelection, commitProject, handleSeek, showToast, syncLinkedAudioToClips]);

  // Premiere Pro W: Ripple Trim End of clip to playhead
  const handleTrimEndToPlayhead = useCallback(() => {
    const timings = computeClipTimings(project.clips);
    const active = timings.find((t) => currentTime > t.startTime + 0.4 && currentTime < t.endTime - 0.2);
    if (!active) {
      showToast("Move playhead inside a clip to trim end");
      return;
    }
    const nextDur = Math.max(0.5, Number((currentTime - active.startTime).toFixed(2)));
    commitProject((prev) => {
      const nextClips = prev.clips.map((c) =>
        c.id === active.clip.id ? { ...c, duration: nextDur } : c
      );
      return {
        ...prev,
        clips: nextClips,
        audioTracks: linkedSelection
          ? syncLinkedAudioToClips(prev.clips, nextClips, prev.audioTracks, {
              matchEndClipId: active.clip.id,
            })
          : prev.audioTracks,
      };
    });
    showToast(`Trimmed end to ${nextDur.toFixed(1)}s`);
  }, [project.clips, currentTime, linkedSelection, commitProject, showToast, syncLinkedAudioToClips]);

  const handleDeleteSelected = useCallback(() => {
    if (!selected) return;
    if (selected.kind === "clip") {
      commitProject((prev) => {
        const nextClips = prev.clips.filter((c) => c.id !== selected.id);
        const filteredAudios = linkedSelection
          ? prev.audioTracks.filter((a) => a.linkedClipId !== selected.id)
          : prev.audioTracks;
        return {
          ...prev,
          clips: nextClips,
          audioTracks: linkedSelection
            ? syncLinkedAudioToClips(prev.clips, nextClips, filteredAudios)
            : filteredAudios,
        };
      });
    } else if (selected.kind === "layer") {
      commitProject((prev) => ({ ...prev, layers: prev.layers.filter((l) => l.id !== selected.id) }));
    } else if (selected.kind === "text") {
      commitProject((prev) => ({ ...prev, texts: prev.texts.filter((t) => t.id !== selected.id) }));
    } else if (selected.kind === "audio") {
      let autoJoined = false;
      commitProject((prev) => {
        const target = prev.audioTracks.find((a) => a.id === selected.id);
        const dropClipId = linkedSelection && target?.linkedClipId ? target.linkedClipId : null;
        let remainingAudios = prev.audioTracks.filter((a) => a.id !== selected.id);

        // Auto ripple-close gap on the same lane when deleting a middle/front audio clip
        if (target) {
          const laneIdx = Math.max(0, target.trackIndex ?? 0);
          const sameLane = remainingAudios
            .filter((a) => Math.max(0, a.trackIndex ?? 0) === laneIdx)
            .sort((a, b) => a.startTime - b.startTime);
          const prevNeighbor = [...sameLane]
            .reverse()
            .find((a) => a.startTime + a.duration <= target.startTime + 0.12);
          const nextNeighbor = sameLane.find(
            (a) => a.startTime >= target.startTime + target.duration - 0.12
          );

          if (prevNeighbor && nextNeighbor) {
            const snapLeft = nextNeighbor.startTime - (prevNeighbor.startTime + prevNeighbor.duration);
            if (snapLeft > 0.05) {
              autoJoined = true;
              remainingAudios = remainingAudios.map((a) =>
                Math.max(0, a.trackIndex ?? 0) === laneIdx && a.startTime >= nextNeighbor.startTime - 0.05
                  ? { ...a, startTime: Math.max(0, Number((a.startTime - snapLeft).toFixed(2))) }
                  : a
              );
            }
          }
        }

        const nextClips = dropClipId ? prev.clips.filter((c) => c.id !== dropClipId) : prev.clips;
        return {
          ...prev,
          audioTracks:
            dropClipId && linkedSelection
              ? syncLinkedAudioToClips(prev.clips, nextClips, remainingAudios)
              : remainingAudios,
          clips: nextClips,
        };
      });
      if (autoJoined) showToast("Deleted audio & joined surrounding clips");
    } else if (selected.kind === "transition") {
      handleUpdateClip(selected.clipId, { transitionOut: { type: "none", duration: 0.5 } });
    }
    setSelected(null);
  }, [selected, linkedSelection, commitProject, handleUpdateClip, syncLinkedAudioToClips, showToast]);

  const handleDuplicateClip = useCallback((id: string) => {
    const clip = project.clips.find((c) => c.id === id);
    if (!clip) return;
    const dup: TimelineClip = { ...clip, id: uid("clip") };
    commitProject((prev) => {
      const idx = prev.clips.findIndex((c) => c.id === id);
      const copy = [...prev.clips];
      copy.splice(idx + 1, 0, dup);
      return { ...prev, clips: copy };
    });
    setSelected({ kind: "clip", id: dup.id });
    showToast("Duplicated clip");
  }, [project.clips, commitProject, showToast]);

  const handleDuplicateLayer = useCallback((id: string) => {
    const layer = project.layers.find((l) => l.id === id);
    if (!layer) return;
    const dup: LayerItem = {
      ...layer,
      id: uid("layer"),
      startTime: Number((layer.startTime + 0.5).toFixed(2)),
      x: Math.min(0.92, layer.x + 0.04),
      y: Math.min(0.92, layer.y + 0.04),
    };
    commitProject((prev) => ({ ...prev, layers: [...prev.layers, dup] }));
    setSelected({ kind: "layer", id: dup.id });
    showToast("Duplicated layer");
  }, [project.layers, commitProject, showToast]);

  const handleDuplicateText = useCallback((id: string) => {
    const item = project.texts.find((t) => t.id === id);
    if (!item) return;
    const dup: TextOverlay = { ...item, id: uid("text"), startTime: item.startTime + 0.5 };
    commitProject((prev) => ({ ...prev, texts: [...prev.texts, dup] }));
    setSelected({ kind: "text", id: dup.id });
    showToast("Duplicated text");
  }, [project.texts, commitProject, showToast]);

  const handleDuplicateSelected = useCallback(() => {
    if (!selected) return;
    if (selected.kind === "clip") handleDuplicateClip(selected.id);
    else if (selected.kind === "layer") handleDuplicateLayer(selected.id);
    else if (selected.kind === "text") handleDuplicateText(selected.id);
  }, [selected, handleDuplicateClip, handleDuplicateLayer, handleDuplicateText]);

  const handleMoveClipOrder = (clipId: string, direction: -1 | 1) => {
    commitProject((prev) => {
      const idx = prev.clips.findIndex((c) => c.id === clipId);
      const target = idx + direction;
      if (idx < 0 || target < 0 || target >= prev.clips.length) return prev;
      const copy = [...prev.clips];
      const [moved] = copy.splice(idx, 1);
      copy.splice(target, 0, moved);
      return {
        ...prev,
        clips: copy,
        audioTracks: linkedSelection
          ? syncLinkedAudioToClips(prev.clips, copy, prev.audioTracks)
          : prev.audioTracks,
      };
    });
  };

  const handleReorderClipToIndex = (clipId: string, targetIndex: number) => {
    commitProject((prev) => {
      const idx = prev.clips.findIndex((c) => c.id === clipId);
      if (idx < 0 || targetIndex < 0 || targetIndex >= prev.clips.length || idx === targetIndex) {
        return prev;
      }
      const copy = [...prev.clips];
      const [moved] = copy.splice(idx, 1);
      copy.splice(targetIndex, 0, moved);
      return {
        ...prev,
        clips: copy,
        audioTracks: linkedSelection
          ? syncLinkedAudioToClips(prev.clips, copy, prev.audioTracks)
          : prev.audioTracks,
      };
    });
    if (linkedSelection) {
      showToast("Moved video clip with its linked audio");
    }
  };

  const handleInsertCaptionsFromAudio = (
    segments: Array<{ text: string; startTime: number; duration: number }>,
    templateId: TextTemplateId,
    audioAsset?: MediaAsset | null
  ) => {
    const tpl = TEXT_TEMPLATES.find((t) => t.id === templateId) || TEXT_TEMPLATES[5];
    const baseTime = currentTime;

    const newTexts: TextOverlay[] = segments.map((seg) => ({
      id: uid("cap"),
      templateId: tpl.id,
      text: seg.text,
      startTime: Number((baseTime + seg.startTime).toFixed(2)),
      duration: Math.max(1.2, Number(seg.duration.toFixed(2))),
      x: tpl.x,
      y: tpl.y,
      fontSize: tpl.fontSize,
      color: tpl.color,
      accentColor: tpl.accentColor,
      bgColor: tpl.bgColor,
      bgOpacity: tpl.bgOpacity,
      align: tpl.align,
      bold: tpl.bold,
      shadow: tpl.shadow,
      animation: tpl.animation,
      opacity: 100,
    }));

    commitProject((prev) => ({
      ...prev,
      mediaLibrary: audioAsset ? [audioAsset, ...prev.mediaLibrary] : prev.mediaLibrary,
      audioTracks: audioAsset
        ? [
            ...prev.audioTracks,
            {
              id: uid("track"),
              assetId: audioAsset.id,
              name: audioAsset.name,
              url: audioAsset.url,
              startTime: Number(baseTime.toFixed(2)),
              duration: audioAsset.duration,
              sourceDuration: audioAsset.duration,
              volume: 100,
              muted: false,
              fadeIn: 0,
              fadeOut: 0,
              waveform: audioAsset.waveform || [],
            },
          ]
        : prev.audioTracks,
      texts: [...prev.texts, ...newTexts],
    }));

    if (newTexts[0]) setSelected({ kind: "text", id: newTexts[0].id });
    showToast(`Added ${newTexts.length} caption${newTexts.length > 1 ? "s" : ""} to timeline`);
  };

  const handleSaveProjectJson = () => {
    const json = JSON.stringify(project, null, 2);
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = project.title.trim().replace(/\s+/g, "-") || "drishyacut-project";
    a.href = url;
    a.download = `${safeName}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast("Project JSON saved");
  };

  const handleLoadProjectFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as ProjectState;
        if (parsed && Array.isArray(parsed.clips)) {
          const normalized = normalizeProject(parsed);
          setProject(normalized);
          setSelected(normalized.clips[0] ? { kind: "clip", id: normalized.clips[0].id } : null);
          setCurrentTime(0);
          showToast("Project loaded");
        } else {
          showToast("Invalid project file");
        }
      } catch {
        showToast("Could not read project file");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  // Premiere Pro & CapCut Desktop Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inputType = target instanceof HTMLInputElement ? target.type.toLowerCase() : "";
      const isTextInput =
        target?.tagName === "TEXTAREA" ||
        target?.isContentEditable ||
        (target?.tagName === "INPUT" &&
          !["range", "checkbox", "radio", "color", "button", "submit", "reset"].includes(inputType));
      const isTyping = isTextInput || target?.tagName === "SELECT";

      // Always allow Ctrl/Cmd+Z and Ctrl/Cmd+Y unless actively typing inside a text field
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z" && !isTextInput) {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y" && !isTextInput) {
        e.preventDefault();
        handleRedo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d" && !isTyping) {
        e.preventDefault();
        handleDuplicateSelected();
        return;
      }
      if (isTyping) return;

      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && key === "k" && !isTextInput) {
        e.preventDefault();
        handleSplitAtPlayhead();
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        handleTogglePlay();
      } else if (key === "c" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        setTimelineTool("razor");
        showToast("Razor Cut tool active — click video or audio to split both (V to exit)");
      } else if ((key === "v" && !e.ctrlKey && !e.metaKey) || e.key === "Escape") {
        if (timelineTool === "razor") {
          e.preventDefault();
          setTimelineTool("select");
        }
      } else if (key === "s") {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (key === "q") {
        e.preventDefault();
        handleTrimStartToPlayhead();
      } else if (key === "w") {
        e.preventDefault();
        handleTrimEndToPlayhead();
      } else if (key === "m") {
        e.preventDefault();
        handleAddMarker();
      } else if (key === "j") {
        e.preventDefault();
        setIsPlaying(false);
        handleSeek(currentTime - 1);
      } else if (key === "k") {
        e.preventDefault();
        setIsPlaying(false);
      } else if (key === "l") {
        e.preventDefault();
        if (!isPlaying) setIsPlaying(true);
        else handleSeek(currentTime + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        handleSeek(currentTime - (e.shiftKey ? 0.5 : 0.04));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        handleSeek(currentTime + (e.shiftKey ? 0.5 : 0.04));
      } else if (e.key === "-" || e.key === "_" || e.code === "NumpadSubtract") {
        e.preventDefault();
        handleZoomTimeline(-1);
      } else if (e.key === "+" || e.key === "=" || e.code === "NumpadAdd") {
        e.preventDefault();
        handleZoomTimeline(1);
      } else if (e.key === "?") {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        handleDeleteSelected();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    currentTime,
    isPlaying,
    timelineTool,
    handleUndo,
    handleRedo,
    handleTogglePlay,
    handleSplitAtPlayhead,
    handleTrimStartToPlayhead,
    handleTrimEndToPlayhead,
    handleAddMarker,
    handleZoomTimeline,
    handleDuplicateSelected,
    handleDeleteSelected,
    handleSeek,
    showToast,
  ]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0b0c10] text-[#f2f3f7] overflow-hidden">
      <TopHeader
        title={project.title}
        onTitleChange={(title) => setProject((p) => ({ ...p, title }))}
        canvasPreset={project.canvasPreset}
        canvasWidth={project.canvasWidth}
        canvasHeight={project.canvasHeight}
        onSelectCanvasPreset={handleSelectCanvasPreset}
        onSetCustomCanvasSize={handleSetCustomCanvasSize}
        canUndo={historyMeta.canUndo}
        canRedo={historyMeta.canRedo}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onSaveProject={handleSaveProjectJson}
        onLoadProject={() => projectFileInputRef.current?.click()}
        onOpenExport={() => {
          setIsPlaying(false);
          setExportOpen(true);
        }}
        onOpenShortcuts={() => setShortcutsOpen(true)}
        onOpenStudioHub={(t) => {
          setIsPlaying(false);
          setStudioHubTab(t || "images");
          setStudioHubOpen(true);
        }}
        onOpenDownloader={() => {
          setIsPlaying(false);
          setDownloaderOpen(true);
        }}
        onOpenLocationStudio={() => {
          setIsPlaying(false);
          setLocationStudioOpen(true);
        }}
        showInstallButton={!pwaInstall.isInstalled}
        onOpenInstall={() => setInstallOpen(true)}
      />

      <input ref={projectFileInputRef} type="file" accept="application/json" className="hidden" onChange={handleLoadProjectFile} />

      <div className="flex-1 min-h-0 flex overflow-hidden">
        <AssetSidebar
          activeTab={activeTab}
          onTabChange={setActiveTab}
          mediaLibrary={project.mediaLibrary}
          selectedClipId={selected?.kind === "clip" ? selected.id : null}
          selectedTransitionClipId={selected?.kind === "transition" ? selected.clipId : null}
          onUploadMediaFiles={handleUploadMediaFiles}
          onAddClipFromAsset={handleAddClipFromAsset}
          onAddLayerFromAsset={(asset) => handleAddLayerFromAsset(asset)}
          onAddEffectToSelected={handleAddEffectToSelected}
          onAddTextTemplate={handleAddTextTemplate}
          onApplyPhotoTemplate={(id) => handleApplyPhotoTemplate(id)}
          onApplyTransition={(type, dur, all) => handleApplyTransition(type, dur, all)}
          onAddAudioAsset={handleAddAudioAsset}
          onInsertCaptionsFromAudio={handleInsertCaptionsFromAudio}
          onAddGeneratedVideoToTimeline={handleAddGeneratedVideoToTimeline}
          onRegisterGeneratedAsset={handleRegisterGeneratedAsset}
          externalTranscribeTarget={externalTranscribeTarget}
          onClearExternalTranscribeTarget={() => setExternalTranscribeTarget(null)}
          audioTracks={project.audioTracks}
          onOpenAudioEditor={(track) => {
            setIsPlaying(false);
            setEditingAudioTrackId(track.id);
          }}
          onOpenStudioHub={(t) => {
            setIsPlaying(false);
            setStudioHubTab(t);
            setStudioHubOpen(true);
          }}
        />

        <PreviewMonitor
          clips={project.clips}
          layers={project.layers}
          texts={project.texts}
          canvasWidth={project.canvasWidth}
          canvasHeight={project.canvasHeight}
          trackControls={project.trackControls}
          bgColor={project.bgColor}
          currentTime={currentTime}
          totalDuration={totalDuration}
          isPlaying={isPlaying}
          isMuted={isMuted || project.trackControls.audioMuted}
          previewQuality={previewQuality}
          selectedClipId={selected?.kind === "clip" ? selected.id : null}
          selectedTextId={selected?.kind === "text" ? selected.id : null}
          selectedLayerId={selected?.kind === "layer" ? selected.id : null}
          mediaCache={mediaCacheRef.current}
          renderVersion={renderVersion}
          onPreviewQualityChange={setPreviewQuality}
          onTogglePlay={handleTogglePlay}
          onSeek={handleSeek}
          onToggleMute={() => setIsMuted((m) => !m)}
          onSplitAtPlayhead={handleSplitAtPlayhead}
          onSelectClip={(id) => setSelected({ kind: "clip", id })}
          onTransformClip={(id, patch, discrete = false) => handleUpdateClip(id, patch, discrete)}
          onSelectText={(id) => setSelected({ kind: "text", id })}
          onMoveText={(id, x, y) => handleUpdateText(id, { x, y })}
          onSelectLayer={(id) => setSelected({ kind: "layer", id })}
          onMoveLayer={(id, x, y) => handleUpdateLayer(id, { x, y })}
          onTransformLayer={(id, patch, discrete = false) => handleUpdateLayer(id, patch, discrete)}
          onZoomLayer={handleZoomLayer}
          onDropPayloadOnPreview={handleDropPayloadOnPreview}
          onOpenEffectControls={() => setRightPanelMode("effect-controls")}
          onMediaReady={bumpRender}
        />

        <InspectorPanel
          selected={selected}
          clips={project.clips}
          layers={project.layers}
          texts={project.texts}
          audioTracks={project.audioTracks}
          mediaLibrary={project.mediaLibrary}
          canvasWidth={project.canvasWidth}
          canvasHeight={project.canvasHeight}
          currentTime={currentTime}
          panelMode={rightPanelMode}
          onPanelModeChange={setRightPanelMode}
          onSeek={handleSeek}
          onUpdateClip={handleUpdateClip}
          onApplyColorToAllClips={handleApplyColorToAllClips}
          onApplyTransitionAll={(type, duration) => handleApplyTransition(type, duration, true)}
          onDeleteClip={(id) => {
            commitProject((p) => ({ ...p, clips: p.clips.filter((c) => c.id !== id) }));
            setSelected(null);
          }}
          onDuplicateClip={handleDuplicateClip}
          onSplitAtPlayhead={handleSplitAtPlayhead}
          onUpdateLayer={handleUpdateLayer}
          onDeleteLayer={(id) => {
            commitProject((p) => ({ ...p, layers: p.layers.filter((l) => l.id !== id) }));
            setSelected(null);
          }}
          onDuplicateLayer={handleDuplicateLayer}
          onReorderLayer={handleReorderLayer}
          onUpdateText={handleUpdateText}
          onDeleteText={(id) => {
            commitProject((p) => ({ ...p, texts: p.texts.filter((t) => t.id !== id) }));
            setSelected(null);
          }}
          onDuplicateText={handleDuplicateText}
          onUpdateAudio={handleUpdateAudio}
          onDeleteAudio={(id) => {
            commitProject((p) => ({ ...p, audioTracks: p.audioTracks.filter((a) => a.id !== id) }));
            setSelected(null);
          }}
          onDuplicateAudio={handleDuplicateAudio}
          onAutoCrossfadeAudio={handleAutoCrossfadeAudio}
          onTranscribeAudioTrack={(track) => setExternalTranscribeTarget(track)}
          onOneClickCleanAudio={handleOneClickCleanAudio}
          onOpenAuditionEditor={(track) => {
            setIsPlaying(false);
            setEditingAudioTrackId(track.id);
          }}
        />
      </div>

      <TimelinePanel
        clips={project.clips}
        layers={project.layers}
        texts={project.texts}
        audioTracks={project.audioTracks}
        audioLaneCount={project.audioLaneCount}
        audioLaneStates={project.audioLaneStates}
        markers={project.markers}
        trackControls={project.trackControls}
        currentTime={currentTime}
        totalDuration={totalDuration}
        zoom={zoom}
        selected={selected}
        timelineTool={timelineTool}
        linkedSelection={linkedSelection}
        onToolChange={setTimelineTool}
        onToggleLinkedSelection={() => {
          setLinkedSelection((v) => {
            const next = !v;
            showToast(next ? "Linked Selection ON (video + audio together)" : "Linked Selection OFF (edit independently)");
            return next;
          });
        }}
        onZoomChange={setZoom}
        onSeek={handleSeek}
        onSelect={setSelected}
        onSplitAtPlayhead={handleSplitAtPlayhead}
        onSplitAtTime={handleSplitAtTime}
        onTrimStartToPlayhead={handleTrimStartToPlayhead}
        onTrimEndToPlayhead={handleTrimEndToPlayhead}
        onAddMarker={handleAddMarker}
        onDeleteMarker={handleDeleteMarker}
        onDeleteSelected={handleDeleteSelected}
        onMoveClipOrder={handleMoveClipOrder}
        onReorderClipToIndex={handleReorderClipToIndex}
        onResizeClipDuration={(id, newDuration) => handleUpdateClip(id, { duration: newDuration })}
        onUpdateLayerTiming={(id, startTime, duration) => handleUpdateLayer(id, { startTime, duration })}
        onUpdateTextTiming={(id, startTime, duration) => handleUpdateText(id, { startTime, duration })}
        onUpdateAudioTiming={(id, startTime, duration, trackIndex) =>
          handleUpdateAudio(id, trackIndex !== undefined ? { startTime, duration, trackIndex } : { startTime, duration })
        }
        onAddAudioLane={handleAddAudioLane}
        onToggleAudioLaneState={handleToggleAudioLaneState}
        onToggleTrackControl={handleToggleTrackControl}
        onOpenTransitionsTab={() => setActiveTab("transitions")}
        onOpenMediaForLayer={() => {
          setActiveTab("media");
          showToast("Hover any media card and click + Layer, or drag it onto the Layer track");
        }}
        onDropPayloadOnClip={handleDropPayloadOnClip}
        onDropPayloadOnLayerTrack={handleDropPayloadOnLayerTrack}
        onDropPayloadOnTrack={handleDropPayloadOnTrack}
        onOpenAudioEditor={(track) => {
          setIsPlaying(false);
          setEditingAudioTrackId(track.id);
        }}
        onApplyAudioRangeGain={handleApplyAudioRangeGain}
        onSilenceAudioRange={handleSilenceAudioRange}
        onDeleteAudioRange={handleDeleteAudioRange}
        onFadeAudioRange={handleFadeAudioRange}
        onRippleDeleteAudioGap={handleRippleDeleteAudioGap}
        isPlaying={isPlaying}
        getAudioLevels={getAudioLevels}
      />

      <ExportModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        project={project}
        totalDuration={totalDuration}
        currentTime={currentTime}
        selected={selected}
        onSaveProjectJson={handleSaveProjectJson}
      />

      <AudioWaveformStudio
        isOpen={Boolean(editingAudioTrackId)}
        track={project.audioTracks.find((a) => a.id === editingAudioTrackId) || null}
        onClose={() => setEditingAudioTrackId(null)}
        onSaveEditedTrack={(trackId, payload) => {
          commitProject((prev) => ({
            ...prev,
            audioTracks: prev.audioTracks.map((a) =>
              a.id === trackId
                ? {
                    ...a,
                    url: payload.url,
                    duration: payload.duration,
                    sourceDuration: payload.sourceDuration,
                    trimStart: payload.trimStart,
                    waveform: payload.waveform,
                    waveformR: payload.waveformR,
                  }
                : a
            ),
          }));
          showToast("Saved edited audio waveform to timeline");
        }}
      />

      <ShortcutsModal
        isOpen={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      <InstallAppModal
        isOpen={installOpen}
        onClose={() => setInstallOpen(false)}
        isInstallable={pwaInstall.isInstallable}
        isInstalled={pwaInstall.isInstalled}
        isIOS={pwaInstall.isIOS}
        isAndroid={pwaInstall.isAndroid}
        isInIframe={pwaInstall.isInIframe}
        onTriggerInstall={pwaInstall.install}
      />

      <FastDownloaderModal
        isOpen={downloaderOpen}
        onClose={() => setDownloaderOpen(false)}
        onImportToTimeline={async (media: ImportedDownloadedMedia) => {
          const file = new File([media.blob], media.filename, { type: media.mimeType });
          const dt = new DataTransfer();
          dt.items.add(file);
          const added = await handleUploadMediaFiles(dt.files, {
            autoAddAudio: media.kind === "audio",
          });
          if (media.kind === "video" && added[0]) {
            await handleAddClipFromAsset(added[0]);
            showToast(`Added "${media.title.slice(0, 36)}" to timeline`);
          }
        }}
      />

      <LocationStudioModal
        isOpen={locationStudioOpen}
        onClose={() => setLocationStudioOpen(false)}
        onImportToTimeline={async (asset: ImportedMapAsset) => {
          const file = new File([asset.blob], asset.filename, { type: asset.mimeType });
          const dt = new DataTransfer();
          dt.items.add(file);
          const added = await handleUploadMediaFiles(dt.files, { autoAddAudio: false });
          if (added[0]) {
            await handleAddClipFromAsset({
              ...added[0],
              duration: Math.max(2, Number(asset.durationSec.toFixed(2))),
            });
            showToast(`Added "${asset.title.slice(0, 36)}" map video to timeline`);
          }
        }}
      />

      <OfflineIndicator />

      {studioHubOpen && (
        <CreativeHubModal
          initialTab={studioHubTab}
          onClose={() => setStudioHubOpen(false)}
          onApplyVideoTemplate={(tpl: VideoTemplateDef, mode: "replace" | "append") => {
            const seq = tpl.buildSequence();
            commitProject((prev) => {
              if (mode === "replace") {
                return {
                  ...prev,
                  title: seq.title,
                  aspectRatio: tpl.aspectRatio,
                  canvasWidth: tpl.width,
                  canvasHeight: tpl.height,
                  bgColor: seq.bgColor,
                  clips: seq.clips,
                  layers: seq.layers,
                  texts: seq.texts,
                  markers: seq.markers,
                };
              }
              const offset = computeTotalDuration(prev.clips, prev.texts, prev.audioTracks);
              return {
                ...prev,
                clips: [...prev.clips, ...seq.clips],
                layers: [...prev.layers, ...seq.layers.map((l) => ({ ...l, startTime: l.startTime + offset }))],
                texts: [...prev.texts, ...seq.texts.map((t) => ({ ...t, startTime: t.startTime + offset }))],
                markers: [...prev.markers, ...seq.markers.map((m) => ({ ...m, time: m.time + offset }))],
              };
            });
            if (mode === "replace") {
              setCurrentTime(0);
              setSelected(seq.clips[0] ? { kind: "clip", id: seq.clips[0].id } : null);
            }
            showToast(`${mode === "replace" ? "Loaded" : "Appended"} "${tpl.name}" template`);
          }}
          onAddTextPreset={(preset: TextLibraryPreset) => {
            const item: TextOverlay = {
              id: uid("txt"),
              templateId: preset.baseTemplateId,
              text: preset.sampleText,
              subtitle: preset.sampleSubtitle,
              startTime: Number(currentTime.toFixed(2)),
              duration: 4.0,
              x: preset.x,
              y: preset.y,
              fontSize: preset.fontSize,
              color: preset.color,
              accentColor: preset.accentColor,
              bgColor: preset.bgColor,
              bgOpacity: preset.bgOpacity,
              align: preset.align,
              bold: preset.bold,
              shadow: preset.shadow,
              animation: preset.animation,
              opacity: 100,
              fontFamily: preset.fontFamily,
              letterSpacing: preset.letterSpacing,
              strokeColor: preset.strokeColor,
              strokeWidth: preset.strokeWidth,
              gradientEndColor: preset.gradientEndColor,
              textEffect: preset.textEffect,
              layoutMode: preset.layoutMode,
            };
            commitProject((prev) => ({ ...prev, texts: [...prev.texts, item] }));
            setSelected({ kind: "text", id: item.id });
            showToast(`Added "${preset.name}" text style`);
          }}
          onInsertGraphicToTimeline={(dataUrl: string, name: string, asLayer: boolean) => {
            const asset: MediaAsset = {
              id: uid("gfx"),
              name,
              type: "image",
              url: dataUrl,
              thumbnailUrl: dataUrl,
              duration: 5.0,
            };
            commitProject((prev) => ({ ...prev, mediaLibrary: [asset, ...prev.mediaLibrary] }));
            if (asLayer) {
              handleAddLayerFromAsset(asset);
            } else {
              handleAddClipFromAsset(asset);
            }
            showToast(`Inserted "${name}" onto timeline`);
          }}
          onAddAudioLibraryCue={(item: AudioLibraryItem, url: string, waveform: number[], waveformR: number[]) => {
            const startAt = Number(currentTime.toFixed(2));
            const newId = uid("aud");
            const chosenLane = findFreeAudioLane(projectRef.current.audioTracks, startAt, item.duration);
            commitProject((prev) => {
              const track: AudioTrackItem = {
                id: newId,
                assetId: item.id,
                name: item.name,
                url,
                startTime: startAt,
                duration: item.duration,
                trimStart: 0,
                sourceDuration: item.duration,
                volume: 95,
                muted: false,
                trackIndex: chosenLane,
                speed: 1,
                fadeIn: 0.25,
                fadeOut: 0.5,
                fadeCurve: "smooth",
                effect: "none",
                effectIntensity: 60,
                waveform,
                waveformR,
              };
              const nextLaneCount = Math.max(2, prev.audioLaneCount ?? 2, chosenLane + 1);
              const nextStates = [...(prev.audioLaneStates || [])];
              while (nextStates.length < nextLaneCount) {
                nextStates.push({ muted: false, solo: false, locked: false });
              }
              return {
                ...prev,
                audioTracks: [...prev.audioTracks, track],
                audioLaneCount: nextLaneCount,
                audioLaneStates: nextStates,
              };
            });
            setSelected({ kind: "audio", id: newId });
            showToast(`Added "${item.name}" to A${chosenLane + 1}`);
          }}
          snapshots={snapshots}
          onSaveSnapshot={(label: string) => {
            const snap: ProjectSnapshot = {
              id: uid("snap"),
              label,
              timestamp: Date.now(),
              clipCount: project.clips.length,
              duration: totalDuration,
              isAuto: false,
              data: JSON.stringify(project),
            };
            setSnapshots((prev) => {
              const next = [snap, ...prev].slice(0, 12);
              try { localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
              return next;
            });
            showToast(`Saved snapshot "${label}"`);
          }}
          onRestoreSnapshot={(snap: ProjectSnapshot) => {
            try {
              const parsed = JSON.parse(snap.data) as ProjectState;
              const normalized = normalizeProject(parsed);
              commitProject(() => normalized);
              setCurrentTime(0);
              showToast(`Restored "${snap.label}"`);
            } catch {
              showToast("Could not restore snapshot");
            }
          }}
          onDeleteSnapshot={(id: string) => {
            setSnapshots((prev) => {
              const next = prev.filter((s) => s.id !== id);
              try { localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(next)); } catch { /* ignore */ }
              return next;
            });
          }}
        />
      )}

      {toast && (
        <div className="fixed bottom-[284px] left-1/2 -translate-x-1/2 z-40 px-4 py-2 rounded-lg bg-[#1c202b] border border-[#32384c] text-xs font-medium text-white shadow-xl pointer-events-none">
          {toast}
        </div>
      )}
    </div>
  );
}
