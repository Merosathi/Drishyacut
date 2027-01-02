import { useEffect, useMemo, useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  FileAudio,
  FileText,
  Film,
  Image as ImageIcon,
  Loader2,
  Save,
  X,
  Zap,
} from "lucide-react";
import {
  ExportFormat,
  ExportResolution,
  ExportSpeedPreset,
  ProjectState,
  SelectedItem,
} from "../types/editor";
import { computeExportDimensions } from "../data/presets";
import {
  exportProjectToVideo,
  ExportResult,
  getDefaultBitrateMbps,
} from "../engine/videoExporter";
import { buildSrtContent, computeClipTimings, formatShortTime } from "../utils/time";

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectState;
  totalDuration: number;
  currentTime: number;
  selected?: SelectedItem;
  onSaveProjectJson: () => void;
}

type ExportScopeMode = "full" | "range" | "selected" | "parts";

interface ExportPartItem {
  id: string;
  label: string;
  startSec: number;
  endSec: number;
  durationSec: number;
}

interface BatchExportEntry {
  part: ExportPartItem;
  result: ExportResult;
}

type ExportSectionKey = "video" | "audio" | "captions" | "effects" | "metadata" | "general";

const FORMAT_OPTIONS: Array<{
  id: ExportFormat;
  label: string;
  tag: string;
  category: "video" | "audio" | "image";
}> = [
  { id: "h264", label: "H.264", tag: "MP4 · Standard", category: "video" },
  { id: "hevc", label: "HEVC (H.265)", tag: "MP4 · High Efficiency", category: "video" },
  { id: "webm-vp9", label: "WebM (VP9)", tag: "WebM · High Quality", category: "video" },
  { id: "webm-vp8", label: "WebM (VP8)", tag: "WebM · Fast Render", category: "video" },
  { id: "wav", label: "Waveform Audio (WAV)", tag: "48kHz PCM Lossless", category: "audio" },
  { id: "png", label: "PNG Frame", tag: "Lossless Still", category: "image" },
  { id: "jpeg", label: "JPEG Frame", tag: "Compact Still", category: "image" },
];

const RESOLUTION_OPTIONS: Array<{
  id: ExportResolution;
  label: string;
  sub: string;
}> = [
  { id: "480p", label: "480p", sub: "SD" },
  { id: "720p", label: "720p", sub: "HD" },
  { id: "1080p", label: "1080p", sub: "Full HD" },
  { id: "2k", label: "2K", sub: "QHD" },
  { id: "4k", label: "4K", sub: "UHD" },
  { id: "source", label: "Match", sub: "Source" },
  { id: "custom", label: "Custom", sub: "W × H" },
];

const PRESET_OPTIONS = [
  {
    id: "match-source",
    label: "Match Source - Adaptive High Bitrate",
    format: "h264" as ExportFormat,
    resolution: "source" as ExportResolution,
    fps: 30 as 24 | 25 | 30 | 60,
    speed: "balanced" as ExportSpeedPreset,
  },
  {
    id: "yt-1080p-turbo",
    label: "Fast 1080p Full HD (Turbo H.264 MP4)",
    format: "h264" as ExportFormat,
    resolution: "1080p" as ExportResolution,
    fps: 30 as 24 | 25 | 30 | 60,
    speed: "turbo" as ExportSpeedPreset,
  },
  {
    id: "yt-1080p",
    label: "YouTube 1080p Full HD",
    format: "h264" as ExportFormat,
    resolution: "1080p" as ExportResolution,
    fps: 30 as 24 | 25 | 30 | 60,
    speed: "balanced" as ExportSpeedPreset,
  },
  {
    id: "yt-4k",
    label: "YouTube 4K Ultra HD",
    format: "h264" as ExportFormat,
    resolution: "4k" as ExportResolution,
    fps: 30 as 24 | 25 | 30 | 60,
    speed: "balanced" as ExportSpeedPreset,
  },
  {
    id: "qhd-2k",
    label: "2K QHD High Detail",
    format: "webm-vp9" as ExportFormat,
    resolution: "2k" as ExportResolution,
    fps: 30 as 24 | 25 | 30 | 60,
    speed: "balanced" as ExportSpeedPreset,
  },
  {
    id: "hd-720p",
    label: "Social & Web 720p HD (Fast)",
    format: "webm-vp8" as ExportFormat,
    resolution: "720p" as ExportResolution,
    fps: 30 as 24 | 25 | 30 | 60,
    speed: "turbo" as ExportSpeedPreset,
  },
  {
    id: "sd-480p",
    label: "Compact 480p SD (Smallest)",
    format: "webm-vp8" as ExportFormat,
    resolution: "480p" as ExportResolution,
    fps: 24 as 24 | 25 | 30 | 60,
    speed: "turbo" as ExportSpeedPreset,
  },
  {
    id: "audio-wav",
    label: "Waveform Audio - Stereo 48kHz WAV",
    format: "wav" as ExportFormat,
    resolution: "1080p" as ExportResolution,
    fps: 30 as 24 | 25 | 30 | 60,
    speed: "balanced" as ExportSpeedPreset,
  },
  {
    id: "still-png",
    label: "Still Frame - PNG Lossless",
    format: "png" as ExportFormat,
    resolution: "source" as ExportResolution,
    fps: 30 as 24 | 25 | 30 | 60,
    speed: "quality" as ExportSpeedPreset,
  },
];

export function ExportModal({
  isOpen,
  onClose,
  project,
  totalDuration,
  currentTime,
  selected,
  onSaveProjectJson,
}: ExportModalProps) {
  const [fileName, setFileName] = useState(
    project.title.trim().replace(/\s+/g, "-") || "drishyacut-export"
  );
  const [presetId, setPresetId] = useState("yt-1080p");
  const [format, setFormat] = useState<ExportFormat>("h264");
  const [resolution, setResolution] = useState<ExportResolution>("1080p");
  const [customWidth, setCustomWidth] = useState(project.canvasWidth || 1920);
  const [customHeight, setCustomHeight] = useState(project.canvasHeight || 1080);
  const [fps, setFps] = useState<24 | 25 | 30 | 60>(30);
  const [speedPreset, setSpeedPreset] = useState<ExportSpeedPreset>("balanced");
  const [bitrateMbps, setBitrateMbps] = useState<number>(10);
  const [includeAudio, setIncludeAudio] = useState(true);
  const [audioSampleRate, setAudioSampleRate] = useState<44100 | 48000>(48000);
  const [audioChannels, setAudioChannels] = useState<1 | 2>(2);
  const [includeCaptions, setIncludeCaptions] = useState(true);
  const [authorTag, setAuthorTag] = useState("");
  const [scopeMode, setScopeMode] = useState<ExportScopeMode>("full");
  const [rangeStart, setRangeStart] = useState(0);
  const [rangeEnd, setRangeEnd] = useState(Math.max(0.5, totalDuration));
  const [selectedPartIds, setSelectedPartIds] = useState<string[]>([]);
  const [openSections, setOpenSections] = useState<Record<ExportSectionKey, boolean>>({
    video: true,
    audio: false,
    captions: false,
    effects: false,
    metadata: false,
    general: false,
  });

  const [status, setStatus] = useState<"idle" | "rendering" | "done" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [etaSec, setEtaSec] = useState(0);
  const [batchLabel, setBatchLabel] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [result, setResult] = useState<ExportResult | null>(null);
  const [batchResults, setBatchResults] = useState<BatchExportEntry[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  const clipParts = useMemo<ExportPartItem[]>(() => {
    const timings = computeClipTimings(project.clips);
    if (timings.length > 0) {
      return timings.map((t, idx) => ({
        id: t.clip.id,
        label: `Part ${idx + 1} · ${t.clip.name}`,
        startSec: Number(t.startTime.toFixed(2)),
        endSec: Number(t.endTime.toFixed(2)),
        durationSec: Number(Math.max(0.1, t.endTime - t.startTime).toFixed(2)),
      }));
    }
    return project.audioTracks.map((a, idx) => ({
      id: a.id,
      label: `Part ${idx + 1} · ${a.name}`,
      startSec: Number(a.startTime.toFixed(2)),
      endSec: Number((a.startTime + a.duration).toFixed(2)),
      durationSec: Number(Math.max(0.1, a.duration).toFixed(2)),
    }));
  }, [project.clips, project.audioTracks]);

  const selectedBounds = useMemo(() => {
    if (!selected) return null;
    if (selected.kind === "clip") {
      const timings = computeClipTimings(project.clips);
      const found = timings.find((t) => t.clip.id === selected.id);
      if (found) {
        return { label: found.clip.name, start: found.startTime, end: found.endTime };
      }
    }
    if (selected.kind === "audio") {
      const found = project.audioTracks.find((a) => a.id === selected.id);
      if (found) {
        return { label: found.name, start: found.startTime, end: found.startTime + found.duration };
      }
    }
    if (selected.kind === "layer") {
      const found = project.layers.find((l) => l.id === selected.id);
      if (found) {
        return { label: found.name, start: found.startTime, end: found.startTime + found.duration };
      }
    }
    return null;
  }, [selected, project.clips, project.audioTracks, project.layers]);

  useEffect(() => {
    if (isOpen) {
      setFileName(project.title.trim().replace(/\s+/g, "-") || "drishyacut-export");
      setCustomWidth(project.canvasWidth || 1920);
      setCustomHeight(project.canvasHeight || 1080);
      setRangeStart(0);
      setRangeEnd(Number(Math.max(0.5, totalDuration).toFixed(2)));
      setSelectedPartIds(clipParts.map((p) => p.id));
      setBatchLabel("");
    } else {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      setStatus("idle");
      setProgress(0);
      setErrorMsg("");
      setBatchLabel("");
    }
  }, [isOpen, project.title, project.canvasWidth, project.canvasHeight, totalDuration, clipParts]);

  useEffect(() => {
    setBitrateMbps(getDefaultBitrateMbps(resolution, speedPreset));
  }, [resolution, speedPreset]);

  useEffect(() => {
    return () => {
      if (result?.url) URL.revokeObjectURL(result.url);
    };
  }, [result]);

  useEffect(() => {
    return () => {
      batchResults.forEach((entry) => URL.revokeObjectURL(entry.result.url));
    };
  }, [batchResults]);

  const targetDims = useMemo(
    () =>
      computeExportDimensions(
        project.canvasWidth || 1920,
        project.canvasHeight || 1080,
        resolution,
        customWidth,
        customHeight
      ),
    [project.canvasWidth, project.canvasHeight, resolution, customWidth, customHeight]
  );

  const activeFormatInfo = FORMAT_OPTIONS.find((f) => f.id === format) || FORMAT_OPTIONS[0];
  const isAudioOnly = activeFormatInfo.category === "audio";
  const isImageOnly = activeFormatInfo.category === "image";

  const activePartsToExport = useMemo(
    () => clipParts.filter((p) => selectedPartIds.includes(p.id)),
    [clipParts, selectedPartIds]
  );

  const activeRange = useMemo(() => {
    const safeTotal = Math.max(0.5, totalDuration);
    if (scopeMode === "range") {
      const s = Math.max(0, Math.min(safeTotal - 0.1, rangeStart));
      const e = Math.max(s + 0.1, Math.min(safeTotal, rangeEnd));
      return { start: s, end: e, duration: e - s };
    }
    if (scopeMode === "selected" && selectedBounds) {
      const s = Math.max(0, Math.min(safeTotal - 0.1, selectedBounds.start));
      const e = Math.max(s + 0.1, Math.min(safeTotal, selectedBounds.end));
      return { start: s, end: e, duration: e - s };
    }
    if (scopeMode === "parts") {
      const sum = activePartsToExport.reduce((acc, p) => acc + p.durationSec, 0);
      return { start: 0, end: safeTotal, duration: Math.max(0.1, sum) };
    }
    return { start: 0, end: safeTotal, duration: safeTotal };
  }, [scopeMode, totalDuration, rangeStart, rangeEnd, selectedBounds, activePartsToExport]);

  const estimatedSizeMb = useMemo(() => {
    const dur = Math.max(0.5, activeRange.duration);
    if (isAudioOnly) {
      const bytesPerSec = audioSampleRate * audioChannels * 2;
      return (bytesPerSec * dur) / (1024 * 1024);
    }
    if (isImageOnly) {
      return format === "png" ? (targetDims.width * targetDims.height * 1.4) / (1024 * 1024) : 0.4;
    }
    const videoBytes = (bitrateMbps * 1_000_000 * dur) / 8;
    const audioBytes = includeAudio ? (192_000 * dur) / 8 : 0;
    return (videoBytes + audioBytes) / (1024 * 1024);
  }, [isAudioOnly, isImageOnly, audioSampleRate, audioChannels, activeRange.duration, format, targetDims, bitrateMbps, includeAudio]);

  const activeEffectsCount = useMemo(
    () => project.clips.reduce((acc, c) => acc + (c.effects?.length || 0), 0),
    [project.clips]
  );

  if (!isOpen) return null;

  const toggleSection = (key: ExportSectionKey) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const applyPreset = (id: string) => {
    const p = PRESET_OPTIONS.find((item) => item.id === id);
    if (!p) return;
    setPresetId(id);
    setFormat(p.format);
    setResolution(p.resolution);
    setFps(p.fps);
    setSpeedPreset(p.speed);
    if (p.format === "wav") {
      setOpenSections((prev) => ({ ...prev, audio: true, video: false }));
    } else {
      setOpenSections((prev) => ({ ...prev, video: true }));
    }
  };

  const handleStartExport = async () => {
    if (!isAudioOnly && project.clips.length === 0) {
      setErrorMsg("Add at least one video or image clip before exporting.");
      setStatus("error");
      return;
    }
    if (scopeMode === "parts" && !isImageOnly && activePartsToExport.length === 0) {
      setErrorMsg("Select at least one part to export.");
      setStatus("error");
      return;
    }
    if (scopeMode === "selected" && !selectedBounds) {
      setErrorMsg("Select a clip or audio track on the timeline first, or choose Entire Sequence.");
      setStatus("error");
      return;
    }

    if (result?.url) URL.revokeObjectURL(result.url);
    batchResults.forEach((entry) => URL.revokeObjectURL(entry.result.url));
    setResult(null);
    setBatchResults([]);
    setErrorMsg("");
    setProgress(0);
    setCurrentSec(0);
    setBatchLabel("");
    setEtaSec(isImageOnly ? 1 : Math.ceil(activeRange.duration));
    setStatus("rendering");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      if (scopeMode === "parts" && !isImageOnly) {
        const renderedList: BatchExportEntry[] = [];
        for (let i = 0; i < activePartsToExport.length; i++) {
          if (controller.signal.aborted) throw new Error("Export canceled.");
          const part = activePartsToExport[i];
          setBatchLabel(`Part ${i + 1} of ${activePartsToExport.length} · ${part.label}`);
          const exported = await exportProjectToVideo(project, {
            format,
            resolution,
            customWidth,
            customHeight,
            fps,
            speedPreset,
            bitrateMbps,
            includeAudio,
            audioSampleRate,
            audioChannels,
            includeCaptions,
            frameTimeSec: part.startSec,
            rangeStartSec: part.startSec,
            rangeEndSec: part.endSec,
            signal: controller.signal,
            onProgress: (pct, sec, _tot, eta) => {
              const overall = Math.round(((i + pct / 100) / activePartsToExport.length) * 100);
              setProgress(overall);
              setCurrentSec(sec);
              setEtaSec(eta);
            },
          });
          renderedList.push({ part, result: exported });
        }
        setBatchResults(renderedList);
        if (renderedList[0]) setResult(renderedList[0].result);
        setStatus("done");
        return;
      }

      const exported = await exportProjectToVideo(project, {
        format,
        resolution,
        customWidth,
        customHeight,
        fps,
        speedPreset,
        bitrateMbps,
        includeAudio,
        audioSampleRate,
        audioChannels,
        includeCaptions,
        frameTimeSec: scopeMode === "range" ? activeRange.start : currentTime,
        rangeStartSec: scopeMode === "full" ? undefined : activeRange.start,
        rangeEndSec: scopeMode === "full" ? undefined : activeRange.end,
        signal: controller.signal,
        onProgress: (pct, sec, _tot, eta) => {
          setProgress(pct);
          setCurrentSec(sec);
          setEtaSec(eta);
        },
      });
      setResult(exported);
      setStatus("done");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Export failed.");
      setStatus("error");
    } finally {
      abortRef.current = null;
      setBatchLabel("");
    }
  };

  const triggerDownload = (url: string, name: string) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
  };

  const handleDownloadResult = () => {
    if (!result) return;
    const safeName = (fileName || project.title).trim().replace(/[^\w\-]+/g, "-") || "drishyacut-export";
    const suffix = isAudioOnly
      ? "audio"
      : scopeMode === "range"
      ? `range-${Math.round(activeRange.start)}s-${Math.round(activeRange.end)}s`
      : scopeMode === "selected"
      ? "selected-clip"
      : `${targetDims.width}x${targetDims.height}`;
    triggerDownload(result.url, `${safeName}-${suffix}.${result.extension}`);
  };

  const handleDownloadBatchAll = () => {
    const safeName = (fileName || project.title).trim().replace(/[^\w\-]+/g, "-") || "drishyacut-export";
    batchResults.forEach((entry, idx) => {
      window.setTimeout(() => {
        triggerDownload(entry.result.url, `${safeName}-part-${idx + 1}.${entry.result.extension}`);
      }, idx * 280);
    });
  };

  const handleDownloadSrt = () => {
    const srt = buildSrtContent(project.texts);
    const blob = new Blob([srt], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = (fileName || project.title).trim().replace(/[^\w\-]+/g, "-") || "drishyacut-captions";
    a.href = url;
    a.download = `${safeName}.srt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const formatBytes = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-3 sm:p-4">
      <div className="w-full max-w-4xl max-h-[92vh] rounded-xl bg-[#12141a] border border-[#2a2f3e] shadow-2xl flex flex-col overflow-hidden">
        {/* Top Export Bar */}
        <div className="h-12 shrink-0 px-4 border-b border-[#232734] bg-[#0e1015] flex items-center justify-between">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex items-center gap-1.5 text-white font-semibold text-sm">
              <Download className="w-4 h-4 text-[#38bdf8]" />
              <span>Export</span>
            </div>
            <span className="h-4 w-px bg-[#262b38]" />
            <span className="text-[11px] text-[#8a91a6] truncate font-mono">
              Source: {project.title} · {project.canvasWidth}×{project.canvasHeight} · {formatShortTime(totalDuration)}
            </span>
          </div>
          <button
            onClick={() => {
              if (status === "rendering" && abortRef.current) abortRef.current.abort();
              onClose();
            }}
            className="p-1.5 rounded-lg text-[#9096a8] hover:text-white hover:bg-[#1e222e] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main Two-Column Premiere Pro Export Layout */}
        {status === "idle" && (
          <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
            {/* Left Sidebar: Media Destinations */}
            <div className="w-full md:w-[228px] shrink-0 bg-[#0e1015] border-b md:border-b-0 md:border-r border-[#232734] p-3 space-y-2 overflow-y-auto">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6d748a] px-1.5 mb-1">
                Output Type
              </div>

              <button
                onClick={() => {
                  if (isAudioOnly || isImageOnly) setFormat("h264");
                }}
                className={`w-full px-3 py-2.5 rounded-lg flex items-center justify-between border transition-colors cursor-pointer ${
                  !isAudioOnly && !isImageOnly
                    ? "bg-[#1a2230] border-[#38bdf8]/60 text-white"
                    : "bg-[#141720] border-[#232734] text-[#9ea5b8] hover:text-white"
                }`}
              >
                <div className="flex items-center gap-2">
                  <Film className="w-4 h-4 text-[#38bdf8]" />
                  <span className="text-xs font-medium">Media File</span>
                </div>
                <span
                  className={`w-3.5 h-3.5 rounded-full border-2 ${
                    !isAudioOnly && !isImageOnly
                      ? "bg-[#38bdf8] border-[#38bdf8]"
                      : "border-[#4b5369]"
                  }`}
                />
              </button>

              <button
                onClick={() => applyPreset("audio-wav")}
                className={`w-full px-3 py-2.5 rounded-lg flex items-center justify-between border transition-colors cursor-pointer ${
                  isAudioOnly
                    ? "bg-[#122624] border-[#32e2a0]/60 text-white"
                    : "bg-[#141720] border-[#232734] text-[#9ea5b8] hover:text-white"
                }`}
              >
                <div className="flex items-center gap-2">
                  <FileAudio className="w-4 h-4 text-[#32e2a0]" />
                  <span className="text-xs font-medium">Audio Only (WAV)</span>
                </div>
                <span
                  className={`w-3.5 h-3.5 rounded-full border-2 ${
                    isAudioOnly ? "bg-[#32e2a0] border-[#32e2a0]" : "border-[#4b5369]"
                  }`}
                />
              </button>

              <button
                onClick={() => applyPreset("still-png")}
                className={`w-full px-3 py-2.5 rounded-lg flex items-center justify-between border transition-colors cursor-pointer ${
                  isImageOnly
                    ? "bg-[#251f14] border-[#f59e0b]/60 text-white"
                    : "bg-[#141720] border-[#232734] text-[#9ea5b8] hover:text-white"
                }`}
              >
                <div className="flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-[#f59e0b]" />
                  <span className="text-xs font-medium">Still Frame</span>
                </div>
                <span
                  className={`w-3.5 h-3.5 rounded-full border-2 ${
                    isImageOnly ? "bg-[#f59e0b] border-[#f59e0b]" : "border-[#4b5369]"
                  }`}
                />
              </button>

              {/* Quick Output Summary Card */}
              <div className="mt-4 pt-3 border-t border-[#232734] space-y-2 text-[11px]">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#6d748a] px-1">
                  Summary
                </div>
                <div className="rounded-lg bg-[#141720] border border-[#232734] p-2.5 space-y-1.5 font-mono text-[10px]">
                  <div className="flex justify-between gap-2">
                    <span className="text-[#7e8599]">Format</span>
                    <span className="text-white truncate">{activeFormatInfo.label}</span>
                  </div>
                  {!isAudioOnly && (
                    <div className="flex justify-between gap-2">
                      <span className="text-[#7e8599]">Size</span>
                      <span className="text-[#38bdf8] font-semibold">
                        {targetDims.width}×{targetDims.height}
                      </span>
                    </div>
                  )}
                  {!isAudioOnly && !isImageOnly && (
                    <div className="flex justify-between gap-2">
                      <span className="text-[#7e8599]">FPS</span>
                      <span className="text-[#d2d6e3]">{fps} fps</span>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <span className="text-[#7e8599]">Scope</span>
                    <span className="text-[#d2d6e3]">
                      {scopeMode === "full"
                        ? "Entire Sequence"
                        : scopeMode === "range"
                        ? "Custom Range"
                        : scopeMode === "selected"
                        ? "Selected Clip"
                        : `${activePartsToExport.length} Parts`}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-[#7e8599]">Duration</span>
                    <span className="text-[#d2d6e3]">
                      {isImageOnly ? `Frame @ ${formatShortTime(currentTime)}` : formatShortTime(activeRange.duration)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2 pt-1 border-t border-[#232734]">
                    <span className="text-[#7e8599]">Est. Size</span>
                    <span className="text-[#32e2a0] font-semibold">
                      ~{estimatedSizeMb < 1 ? `${(estimatedSizeMb * 1024).toFixed(0)} KB` : `${estimatedSizeMb.toFixed(1)} MB`}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1.5 pt-2">
                  <button
                    onClick={handleDownloadSrt}
                    disabled={project.texts.length === 0}
                    className="w-full py-1.5 px-2.5 rounded-md bg-[#181b23] hover:bg-[#222736] border border-[#2a2f3e] text-[11px] font-medium text-[#d2d6e3] flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#d4a24c]" />
                    <span>Download Captions (.SRT)</span>
                  </button>
                  <button
                    onClick={onSaveProjectJson}
                    className="w-full py-1.5 px-2.5 rounded-md bg-[#181b23] hover:bg-[#222736] border border-[#2a2f3e] text-[11px] font-medium text-[#d2d6e3] flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5 text-[#32e2a0]" />
                    <span>Save Project (.JSON)</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Right Settings Column */}
            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                <div className="text-xs font-semibold text-[#d2d6e3] flex items-center gap-2">
                  <span>Settings:</span>
                  <span className="text-white">
                    {isAudioOnly ? "Audio File" : isImageOnly ? "Still Frame" : "Media File"}
                  </span>
                </div>

                {/* File Name / Preset / Format rows (matching Premiere Pro screenshot) */}
                <div className="space-y-3 pb-3 border-b border-[#232734]">
                  <div className="grid grid-cols-[90px_1fr] items-center gap-3">
                    <label className="text-xs text-[#9ea5b8] text-right">File Name</label>
                    <input
                      type="text"
                      value={fileName}
                      onChange={(e) => setFileName(e.target.value)}
                      className="w-full bg-[#0b0d12] border border-[#2c3345] focus:border-[#38bdf8] rounded-md px-3 py-1.5 text-xs text-white outline-none"
                    />
                  </div>

                  <div className="grid grid-cols-[90px_1fr] items-center gap-3">
                    <label className="text-xs text-[#9ea5b8] text-right">Preset</label>
                    <select
                      value={presetId}
                      onChange={(e) => applyPreset(e.target.value)}
                      className="w-full bg-[#1a1d26] border border-[#2c3345] focus:border-[#38bdf8] rounded-md px-3 py-1.5 text-xs text-white outline-none cursor-pointer"
                    >
                      {PRESET_OPTIONS.map((p) => (
                        <option key={p.id} value={p.id} className="bg-[#12141a]">
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-[90px_1fr] items-center gap-3">
                    <label className="text-xs text-[#9ea5b8] text-right">Format</label>
                    <select
                      value={format}
                      onChange={(e) => {
                        const next = e.target.value as ExportFormat;
                        setFormat(next);
                        if (next === "wav") {
                          setOpenSections((prev) => ({ ...prev, audio: true, video: false }));
                        } else {
                          setOpenSections((prev) => ({ ...prev, video: true }));
                        }
                      }}
                      className="w-full bg-[#1a1d26] border border-[#38bdf8]/70 focus:border-[#38bdf8] rounded-md px-3 py-1.5 text-xs font-medium text-white outline-none cursor-pointer"
                    >
                      {FORMAT_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id} className="bg-[#12141a]">
                          {opt.label} — {opt.tag}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Export Scope / Range / Part-by-Part Selector */}
                {!isImageOnly && (
                  <div className="rounded-lg border border-[#232734] bg-[#161922] p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold tracking-wide text-[#e6e8f0]">
                        EXPORT RANGE
                      </span>
                      <span className="text-[10px] font-mono text-[#7cc4f0]">
                        {formatShortTime(activeRange.duration)}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {(
                        [
                          ["full", "Full Video"],
                          ["range", "Custom Range"],
                          ["selected", "Selected Clip"],
                          ["parts", "Select Parts"],
                        ] as const
                      ).map(([mode, label]) => (
                        <button
                          key={mode}
                          onClick={() => {
                            setScopeMode(mode);
                            if (mode === "selected" && selectedBounds) {
                              setRangeStart(Number(selectedBounds.start.toFixed(2)));
                              setRangeEnd(Number(selectedBounds.end.toFixed(2)));
                            }
                          }}
                          className={`py-1.5 px-2 rounded text-[11px] font-medium border cursor-pointer transition-colors ${
                            scopeMode === mode
                              ? "bg-[#1c384f] border-[#5fb3e8] text-white"
                              : "bg-[#11131a] border-[#262a36] text-[#9ea5b8] hover:text-white"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    {scopeMode === "range" && (
                      <div className="space-y-2 pt-1">
                        <div className="grid grid-cols-2 gap-2.5">
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] text-[#8a91a6]">Start (In)</span>
                              <button
                                onClick={() => setRangeStart(Number(Math.min(currentTime, rangeEnd - 0.2).toFixed(2)))}
                                className="text-[9px] text-[#7cc4f0] hover:underline cursor-pointer"
                              >
                                Set Playhead
                              </button>
                            </div>
                            <input
                              type="number"
                              min={0}
                              max={Math.max(0.1, rangeEnd - 0.1)}
                              step={0.1}
                              value={rangeStart}
                              onChange={(e) => setRangeStart(Math.max(0, Math.min(rangeEnd - 0.1, Number(e.target.value) || 0)))}
                              className="w-full bg-[#0e1118] border border-[#2c3345] focus:border-[#5fb3e8] rounded px-2 py-1 text-xs font-mono text-white outline-none"
                            />
                          </div>
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <span className="text-[10px] text-[#8a91a6]">End (Out)</span>
                              <button
                                onClick={() => setRangeEnd(Number(Math.max(currentTime, rangeStart + 0.2).toFixed(2)))}
                                className="text-[9px] text-[#7cc4f0] hover:underline cursor-pointer"
                              >
                                Set Playhead
                              </button>
                            </div>
                            <input
                              type="number"
                              min={rangeStart + 0.1}
                              max={Math.max(0.5, totalDuration)}
                              step={0.1}
                              value={rangeEnd}
                              onChange={(e) => setRangeEnd(Math.max(rangeStart + 0.1, Math.min(totalDuration, Number(e.target.value) || totalDuration)))}
                              className="w-full bg-[#0e1118] border border-[#2c3345] focus:border-[#5fb3e8] rounded px-2 py-1 text-xs font-mono text-white outline-none"
                            />
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <input
                            type="range"
                            min={0}
                            max={Math.max(0.5, totalDuration)}
                            step={0.1}
                            value={rangeStart}
                            onChange={(e) => setRangeStart(Math.min(rangeEnd - 0.1, parseFloat(e.target.value)))}
                            className="studio-slider w-full"
                          />
                          <input
                            type="range"
                            min={0}
                            max={Math.max(0.5, totalDuration)}
                            step={0.1}
                            value={rangeEnd}
                            onChange={(e) => setRangeEnd(Math.max(rangeStart + 0.1, parseFloat(e.target.value)))}
                            className="studio-slider w-full"
                          />
                        </div>
                      </div>
                    )}

                    {scopeMode === "selected" && (
                      <div className="text-[11px] bg-[#10131a] border border-[#242a38] rounded px-2.5 py-2 text-[#b6bfd4]">
                        {selectedBounds ? (
                          <span>
                            Selected: <strong className="text-white">{selectedBounds.label}</strong>{" "}
                            <span className="font-mono text-[#7cc4f0]">
                              ({formatShortTime(selectedBounds.start)} – {formatShortTime(selectedBounds.end)})
                            </span>
                          </span>
                        ) : (
                          <span className="text-[#e6bd70]">
                            No clip or audio track is currently selected on the timeline.
                          </span>
                        )}
                      </div>
                    )}

                    {scopeMode === "parts" && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-[#8a91a6]">
                            Select parts to export separately ({activePartsToExport.length}/{clipParts.length})
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setSelectedPartIds(clipParts.map((p) => p.id))}
                              className="text-[#7cc4f0] hover:underline cursor-pointer"
                            >
                              Select All
                            </button>
                            <button
                              onClick={() => setSelectedPartIds([])}
                              className="text-[#8a91a6] hover:text-white cursor-pointer"
                            >
                              Clear
                            </button>
                          </div>
                        </div>
                        <div className="max-h-32 overflow-y-auto space-y-1 pr-1">
                          {clipParts.map((part) => {
                            const checked = selectedPartIds.includes(part.id);
                            return (
                              <label
                                key={part.id}
                                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border text-[11px] cursor-pointer transition-colors ${
                                  checked
                                    ? "bg-[#162938] border-[#3a7ca5] text-white"
                                    : "bg-[#10131a] border-[#232836] text-[#9ea5b8]"
                                }`}
                              >
                                <span className="flex items-center gap-2 min-w-0">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setSelectedPartIds((prev) =>
                                        prev.includes(part.id)
                                          ? prev.filter((id) => id !== part.id)
                                          : [...prev, part.id]
                                      )
                                    }
                                    className="accent-[#5fb3e8]"
                                  />
                                  <span className="truncate">{part.label}</span>
                                </span>
                                <span className="font-mono text-[10px] text-[#7cc4f0] shrink-0">
                                  {formatShortTime(part.startSec)}–{formatShortTime(part.endSec)}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Collapsible Accordion Sections */}
                <div className="space-y-1.5">
                  {/* VIDEO */}
                  {!isAudioOnly && (
                    <div className="rounded-lg border border-[#232734] bg-[#161922] overflow-hidden">
                      <button
                        onClick={() => toggleSection("video")}
                        className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold tracking-wide text-[#e6e8f0] hover:bg-[#1c202c] cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          {openSections.video ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                          VIDEO
                        </span>
                        <span className="font-mono text-[10px] font-normal text-[#38bdf8]">
                          {targetDims.width}×{targetDims.height}{!isImageOnly ? ` · ${fps}fps · ${bitrateMbps} Mbps` : ""}
                        </span>
                      </button>

                      {openSections.video && (
                        <div className="px-3.5 pb-3.5 pt-2 border-t border-[#232734] space-y-3.5">
                          <div>
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="text-[11px] text-[#9ea5b8]">Output Size / Resolution</span>
                              <span className="font-mono text-[11px] text-white">
                                {targetDims.width} × {targetDims.height} px
                              </span>
                            </div>
                            <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                              {RESOLUTION_OPTIONS.map((opt) => (
                                <button
                                  key={opt.id}
                                  onClick={() => setResolution(opt.id)}
                                  className={`py-1.5 px-1 rounded-md text-center border cursor-pointer transition-colors ${
                                    resolution === opt.id
                                      ? "bg-[#38bdf8]/20 border-[#38bdf8] text-white"
                                      : "bg-[#11131a] border-[#262a36] text-[#9ea5b8] hover:text-white"
                                  }`}
                                >
                                  <div className="text-[11px] font-semibold">{opt.label}</div>
                                  <div className="text-[9px] text-[#7e8599]">{opt.sub}</div>
                                </button>
                              ))}
                            </div>
                          </div>

                          {resolution === "custom" && (
                            <div className="grid grid-cols-2 gap-3 bg-[#101218] p-2.5 rounded-md border border-[#232734]">
                              <div>
                                <label className="block text-[10px] text-[#8a91a6] mb-1">Width (px)</label>
                                <input
                                  type="number"
                                  min={160}
                                  max={4096}
                                  step={2}
                                  value={customWidth}
                                  onChange={(e) => setCustomWidth(Math.max(160, Math.min(4096, Number(e.target.value) || 1920)))}
                                  className="w-full bg-[#1a1d26] border border-[#2c3345] focus:border-[#38bdf8] rounded px-2 py-1 text-xs font-mono text-white outline-none"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-[#8a91a6] mb-1">Height (px)</label>
                                <input
                                  type="number"
                                  min={160}
                                  max={4096}
                                  step={2}
                                  value={customHeight}
                                  onChange={(e) => setCustomHeight(Math.max(160, Math.min(4096, Number(e.target.value) || 1080)))}
                                  className="w-full bg-[#1a1d26] border border-[#2c3345] focus:border-[#38bdf8] rounded px-2 py-1 text-xs font-mono text-white outline-none"
                                />
                              </div>
                            </div>
                          )}

                          {!isImageOnly && (
                            <>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                  <label className="block text-[11px] text-[#9ea5b8] mb-1.5">Frame Rate</label>
                                  <div className="grid grid-cols-4 gap-1">
                                    {([24, 25, 30, 60] as const).map((rate) => (
                                      <button
                                        key={rate}
                                        onClick={() => setFps(rate)}
                                        className={`py-1.5 rounded text-xs font-medium border cursor-pointer ${
                                          fps === rate
                                            ? "bg-[#38bdf8]/20 border-[#38bdf8] text-white"
                                            : "bg-[#11131a] border-[#262a36] text-[#9ea5b8] hover:text-white"
                                        }`}
                                      >
                                        {rate}
                                      </button>
                                    ))}
                                  </div>
                                </div>

                                <div>
                                  <label className="block text-[11px] text-[#9ea5b8] mb-1.5">Encoding Speed</label>
                                  <div className="grid grid-cols-3 gap-1">
                                    {(
                                      [
                                        ["turbo", "Fast"],
                                        ["balanced", "Normal"],
                                        ["quality", "High"],
                                      ] as const
                                    ).map(([id, label]) => (
                                      <button
                                        key={id}
                                        onClick={() => setSpeedPreset(id)}
                                        className={`py-1.5 rounded text-xs font-medium border flex items-center justify-center gap-0.5 cursor-pointer ${
                                          speedPreset === id
                                            ? "bg-[#38bdf8]/20 border-[#38bdf8] text-white"
                                            : "bg-[#11131a] border-[#262a36] text-[#9ea5b8] hover:text-white"
                                        }`}
                                      >
                                        {id === "turbo" && <Zap className="w-3 h-3 text-[#facc15]" />}
                                        <span>{label}</span>
                                      </button>
                                    ))}
                                  </div>
                                </div>
                              </div>

                              <div>
                                <div className="flex justify-between text-[11px] mb-1">
                                  <span className="text-[#9ea5b8]">Target Bitrate</span>
                                  <span className="font-mono text-white">{bitrateMbps} Mbps</span>
                                </div>
                                <input
                                  type="range"
                                  min={1}
                                  max={45}
                                  step={0.5}
                                  value={bitrateMbps}
                                  onChange={(e) => setBitrateMbps(parseFloat(e.target.value))}
                                  className="studio-slider w-full"
                                />
                              </div>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  {/* AUDIO */}
                  {!isImageOnly && (
                    <div className="rounded-lg border border-[#232734] bg-[#161922] overflow-hidden">
                      <button
                        onClick={() => toggleSection("audio")}
                        className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold tracking-wide text-[#e6e8f0] hover:bg-[#1c202c] cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          {openSections.audio ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                          AUDIO
                        </span>
                        <span className="font-mono text-[10px] font-normal text-[#32e2a0]">
                          {isAudioOnly || includeAudio
                            ? `${audioSampleRate / 1000} kHz · ${audioChannels === 2 ? "Stereo" : "Mono"}`
                            : "Muted"}
                        </span>
                      </button>

                      {openSections.audio && (
                        <div className="px-3.5 pb-3.5 pt-2 border-t border-[#232734] space-y-3">
                          {!isAudioOnly && (
                            <label className="flex items-center gap-2 text-xs text-[#d2d6e3] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={includeAudio}
                                onChange={(e) => setIncludeAudio(e.target.checked)}
                                className="accent-[#32e2a0]"
                              />
                              <span>Export Audio Tracks</span>
                            </label>
                          )}

                          <div className="grid grid-cols-2 gap-3">
                            <div>
                              <label className="block text-[11px] text-[#9ea5b8] mb-1">Sample Rate</label>
                              <div className="grid grid-cols-2 gap-1">
                                {([44100, 48000] as const).map((sr) => (
                                  <button
                                    key={sr}
                                    onClick={() => setAudioSampleRate(sr)}
                                    className={`py-1.5 rounded text-xs font-mono border cursor-pointer ${
                                      audioSampleRate === sr
                                        ? "bg-[#32e2a0]/20 border-[#32e2a0] text-white"
                                        : "bg-[#11131a] border-[#262a36] text-[#9ea5b8]"
                                    }`}
                                  >
                                    {sr / 1000} kHz
                                  </button>
                                ))}
                              </div>
                            </div>
                            <div>
                              <label className="block text-[11px] text-[#9ea5b8] mb-1">Channels</label>
                              <div className="grid grid-cols-2 gap-1">
                                {([2, 1] as const).map((ch) => (
                                  <button
                                    key={ch}
                                    onClick={() => setAudioChannels(ch)}
                                    className={`py-1.5 rounded text-xs border cursor-pointer ${
                                      audioChannels === ch
                                        ? "bg-[#32e2a0]/20 border-[#32e2a0] text-white"
                                        : "bg-[#11131a] border-[#262a36] text-[#9ea5b8]"
                                    }`}
                                  >
                                    {ch === 2 ? "Stereo" : "Mono"}
                                  </button>
                                ))}
                              </div>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* CAPTIONS */}
                  {!isAudioOnly && (
                    <div className="rounded-lg border border-[#232734] bg-[#161922] overflow-hidden">
                      <button
                        onClick={() => toggleSection("captions")}
                        className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold tracking-wide text-[#e6e8f0] hover:bg-[#1c202c] cursor-pointer"
                      >
                        <span className="flex items-center gap-1.5">
                          {openSections.captions ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                          CAPTIONS
                        </span>
                        <span className="font-mono text-[10px] font-normal text-[#d4a24c]">
                          {project.texts.length} item{project.texts.length === 1 ? "" : "s"}
                        </span>
                      </button>

                      {openSections.captions && (
                        <div className="px-3.5 pb-3 pt-2 border-t border-[#232734] space-y-2.5">
                          <label className="flex items-center gap-2 text-xs text-[#d2d6e3] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={includeCaptions}
                              onChange={(e) => setIncludeCaptions(e.target.checked)}
                              className="accent-[#d4a24c]"
                            />
                            <span>Burn captions & titles into output</span>
                          </label>
                          <button
                            onClick={handleDownloadSrt}
                            disabled={project.texts.length === 0}
                            className="px-3 py-1.5 rounded-md bg-[#11131a] hover:bg-[#1f2330] border border-[#2a2f3e] text-xs text-[#fae1b2] disabled:opacity-40 cursor-pointer"
                          >
                            Export Sidecar .SRT File
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {/* EFFECTS */}
                  <div className="rounded-lg border border-[#232734] bg-[#161922] overflow-hidden">
                    <button
                      onClick={() => toggleSection("effects")}
                      className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold tracking-wide text-[#e6e8f0] hover:bg-[#1c202c] cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        {openSections.effects ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        EFFECTS
                      </span>
                      <span className="font-mono text-[10px] font-normal text-[#8a91a6]">
                        {activeEffectsCount} active
                      </span>
                    </button>
                    {openSections.effects && (
                      <div className="px-3.5 pb-3 pt-2 border-t border-[#232734] text-[11px] text-[#9ea5b8]">
                        All applied color filters, Lumetri adjustments, transitions, overlays, and audio DSP effects are baked into your final export automatically.
                      </div>
                    )}
                  </div>

                  {/* METADATA */}
                  <div className="rounded-lg border border-[#232734] bg-[#161922] overflow-hidden">
                    <button
                      onClick={() => toggleSection("metadata")}
                      className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold tracking-wide text-[#e6e8f0] hover:bg-[#1c202c] cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        {openSections.metadata ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        METADATA
                      </span>
                      <span className="text-[10px] font-normal text-[#6d748a]">Optional</span>
                    </button>
                    {openSections.metadata && (
                      <div className="px-3.5 pb-3 pt-2 border-t border-[#232734] space-y-2">
                        <div>
                          <label className="block text-[10px] text-[#8a91a6] mb-1">Creator / Author</label>
                          <input
                            type="text"
                            value={authorTag}
                            onChange={(e) => setAuthorTag(e.target.value)}
                            placeholder="Optional tag"
                            className="w-full bg-[#11131a] border border-[#2c3345] rounded px-2.5 py-1 text-xs text-white outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  {/* GENERAL */}
                  <div className="rounded-lg border border-[#232734] bg-[#161922] overflow-hidden">
                    <button
                      onClick={() => toggleSection("general")}
                      className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold tracking-wide text-[#e6e8f0] hover:bg-[#1c202c] cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        {openSections.general ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                        GENERAL
                      </span>
                      <span className="text-[10px] font-normal text-[#6d748a]">
                        {activeFormatInfo.label}
                      </span>
                    </button>
                    {openSections.general && (
                      <div className="px-3.5 pb-3 pt-2 border-t border-[#232734] text-[11px] text-[#9ea5b8] font-mono space-y-1">
                        <div>Clips: {project.clips.length} · Layers: {project.layers.length} · Audio: {project.audioTracks.length}</div>
                        <div>Output: {isAudioOnly ? "WAV Lossless Audio" : `${targetDims.width}×${targetDims.height} (${resolution.toUpperCase()})`}</div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Sticky Footer Action Bar */}
              <div className="shrink-0 px-5 py-3 border-t border-[#232734] bg-[#0e1015] flex items-center justify-between gap-3">
                <span className="text-[11px] text-[#8a91a6] truncate">
                  {isAudioOnly
                    ? `Lossless WAV · ${audioSampleRate / 1000}kHz ${audioChannels === 2 ? "Stereo" : "Mono"}`
                    : `${activeFormatInfo.label} · ${targetDims.width}×${targetDims.height}${!isImageOnly ? ` · ${fps}fps` : ""}`}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    onClick={onClose}
                    className="px-4 py-2 rounded-lg bg-[#1a1d26] hover:bg-[#232836] border border-[#2d3345] text-xs font-medium text-[#d2d6e3] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleStartExport}
                    className="px-5 py-2 rounded-lg bg-[#e85d35] hover:bg-[#f26c44] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {scopeMode === "parts" && !isImageOnly
                        ? `Export ${activePartsToExport.length} Part${activePartsToExport.length === 1 ? "" : "s"}`
                        : scopeMode === "range"
                        ? "Export Range"
                        : `Export ${isAudioOnly ? "WAV" : isImageOnly ? format.toUpperCase() : resolution.toUpperCase()}`}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Rendering Progress View */}
        {status === "rendering" && (
          <div className="p-8 space-y-5 text-center">
            <Loader2 className="w-9 h-9 text-[#5fb3e8] animate-spin mx-auto" />
            <div>
              <h3 className="text-base font-semibold text-white">
                Exporting {batchLabel || `${activeFormatInfo.label}${!isAudioOnly ? ` (${targetDims.width}×${targetDims.height})` : ""}`}...
              </h3>
              <p className="text-xs text-[#9096a8] mt-1 font-mono">
                {isAudioOnly
                  ? `${audioSampleRate / 1000}kHz PCM Audio`
                  : isImageOnly
                  ? "Rendering still frame..."
                  : `${fps} fps · ${bitrateMbps} Mbps · ETA ${etaSec}s`}
              </p>
            </div>
            <div className="max-w-md mx-auto space-y-2">
              <div className="w-full h-2.5 bg-[#202430] rounded-full overflow-hidden">
                <div
                  className="h-full bg-[#5fb3e8] transition-all duration-150"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div className="flex justify-between text-xs font-mono text-[#9ea5b8]">
                <span>{formatShortTime(currentSec)} / {formatShortTime(activeRange.duration)}</span>
                <span className="text-white font-semibold">{progress}%</span>
              </div>
            </div>
            <button
              onClick={() => abortRef.current?.abort()}
              className="px-4 py-1.5 rounded-lg border border-[#32384a] text-xs text-[#c0c5d4] hover:text-white cursor-pointer"
            >
              Cancel Export
            </button>
          </div>
        )}

        {/* Completed View */}
        {status === "done" && batchResults.length > 0 && (
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-400 text-sm font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Exported {batchResults.length} separate part{batchResults.length === 1 ? "" : "s"}!</span>
              </div>
              <span className="text-xs font-mono text-[#9ea5b8]">
                .{batchResults[0].result.extension.toUpperCase()}
              </span>
            </div>

            <div className="max-h-72 overflow-y-auto space-y-2 pr-1">
              {batchResults.map((entry, idx) => (
                <div
                  key={entry.part.id}
                  className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-[#161922] border border-[#262b3a]"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-white truncate">{entry.part.label}</div>
                    <div className="text-[10px] font-mono text-[#8a91a6]">
                      {formatShortTime(entry.part.startSec)}–{formatShortTime(entry.part.endSec)} · {formatBytes(entry.result.sizeBytes)}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      const safeName = (fileName || project.title).trim().replace(/[^\w\-]+/g, "-") || "drishyacut-export";
                      triggerDownload(entry.result.url, `${safeName}-part-${idx + 1}.${entry.result.extension}`);
                    }}
                    className="px-3 py-1.5 rounded bg-[#256fa8] hover:bg-[#2f84c4] text-white text-[11px] font-semibold flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    <span>Download</span>
                  </button>
                </div>
              ))}
            </div>

            <div className="flex gap-2.5 justify-end">
              <button
                onClick={() => setStatus("idle")}
                className="py-2.5 px-4 rounded-lg bg-[#1a1d26] hover:bg-[#232836] border border-[#2a2f3e] text-xs font-medium text-white cursor-pointer"
              >
                Back to Settings
              </button>
              <button
                onClick={handleDownloadBatchAll}
                className="py-2.5 px-5 rounded-lg bg-[#e85d35] hover:bg-[#f26c44] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download All ({batchResults.length})</span>
              </button>
            </div>
          </div>
        )}

        {status === "done" && batchResults.length === 0 && result && (
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-400 text-sm font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Export complete in {result.renderSeconds.toFixed(1)}s!</span>
              </div>
              <span className="text-xs font-mono text-[#9ea5b8]">
                .{result.extension.toUpperCase()}
                {result.width > 0 ? ` · ${result.width}×${result.height}` : ""}
                {` · ${formatBytes(result.sizeBytes)}`}
              </span>
            </div>

            {result.note && (
              <p className="text-[11px] text-[#fae1b2] bg-[#d4a24c]/15 border border-[#d4a24c]/40 rounded-lg px-3 py-2">
                {result.note}
              </p>
            )}

            <div className="rounded-lg overflow-hidden bg-black border border-[#262a36] p-2 flex items-center justify-center">
              {result.mimeType.startsWith("audio/") ? (
                <audio src={result.url} controls className="w-full max-w-lg my-4" />
              ) : result.mimeType.startsWith("image/") ? (
                <img src={result.url} alt="Exported frame" className="max-h-72 object-contain mx-auto rounded" />
              ) : (
                <video src={result.url} controls className="w-full max-h-72 object-contain mx-auto" />
              )}
            </div>

            <div className="flex gap-2.5 justify-end">
              <button
                onClick={() => setStatus("idle")}
                className="py-2.5 px-4 rounded-lg bg-[#1a1d26] hover:bg-[#232836] border border-[#2a2f3e] text-xs font-medium text-white cursor-pointer"
              >
                Back to Settings
              </button>
              <button
                onClick={handleDownloadResult}
                className="py-2.5 px-5 rounded-lg bg-[#e85d35] hover:bg-[#f26c44] text-white text-sm font-semibold flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Download .{result.extension.toUpperCase()}</span>
              </button>
            </div>
          </div>
        )}

        {/* Error View */}
        {status === "error" && (
          <div className="p-8 space-y-4 text-center">
            <p className="text-sm text-red-400">{errorMsg}</p>
            <button
              onClick={() => setStatus("idle")}
              className="px-4 py-2 rounded-lg bg-[#1a1d26] hover:bg-[#232836] border border-[#2a2f3e] text-xs font-medium text-white cursor-pointer"
            >
              Try Again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
