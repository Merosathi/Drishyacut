import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileText,
  Film,
  Loader2,
  Save,
  X,
  Zap,
} from "lucide-react";
import { ExportResolution, ExportSpeedPreset, ProjectState } from "../types/editor";
import { computeExportDimensions } from "../data/presets";
import { exportProjectToVideo, ExportResult } from "../engine/videoExporter";
import { buildSrtContent, formatShortTime } from "../utils/time";

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  project: ProjectState;
  totalDuration: number;
  onSaveProjectJson: () => void;
}

export function ExportModal({
  isOpen,
  onClose,
  project,
  totalDuration,
  onSaveProjectJson,
}: ExportModalProps) {
  const [resolution, setResolution] = useState<ExportResolution>("1080p");
  const [fps, setFps] = useState<24 | 30 | 60>(30);
  const [speedPreset, setSpeedPreset] = useState<ExportSpeedPreset>("turbo");
  const [status, setStatus] = useState<"idle" | "rendering" | "done" | "error">("idle");
  const [progress, setProgress] = useState(0);
  const [currentSec, setCurrentSec] = useState(0);
  const [etaSec, setEtaSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [result, setResult] = useState<ExportResult | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isOpen) {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      setStatus("idle");
      setProgress(0);
      setErrorMsg("");
    }
  }, [isOpen]);

  useEffect(() => {
    return () => {
      if (result?.url) URL.revokeObjectURL(result.url);
    };
  }, [result]);

  if (!isOpen) return null;

  const targetDims = computeExportDimensions(
    project.canvasWidth || 1920,
    project.canvasHeight || 1080,
    resolution
  );

  const handleStartExport = async () => {
    if (project.clips.length === 0) {
      setErrorMsg("Add at least one video or image clip before exporting.");
      setStatus("error");
      return;
    }

    if (result?.url) URL.revokeObjectURL(result.url);
    setResult(null);
    setErrorMsg("");
    setProgress(0);
    setEtaSec(Math.ceil(totalDuration));
    setStatus("rendering");

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const exported = await exportProjectToVideo(project, {
        resolution,
        fps,
        speedPreset,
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
    }
  };

  const handleDownloadVideo = () => {
    if (!result) return;
    const a = document.createElement("a");
    const safeName = project.title.trim().replace(/\s+/g, "-") || "drishyacut-video";
    a.href = result.url;
    a.download = `${safeName}-${resolution}.${result.extension}`;
    a.click();
  };

  const handleDownloadSrt = () => {
    const srt = buildSrtContent(project.texts);
    const blob = new Blob([srt], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const safeName = project.title.trim().replace(/\s+/g, "-") || "drishyacut-captions";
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-xl bg-[#13151b] border border-[#2a2f3e] shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#232734] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Film className="w-4 h-4 text-[#e85d35]" />
            <h2 className="text-base font-semibold text-white">Export & Save Video</h2>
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

        {/* Body */}
        <div className="p-5 space-y-5">
          {status === "idle" && (
            <>
              <div className="flex items-center justify-between text-xs text-[#9ea5b8] pb-3 border-b border-[#232734]">
                <span className="truncate pr-2">
                  Project: <strong className="text-white">{project.title}</strong>
                </span>
                <span className="font-mono text-[#c0c5d4] shrink-0">
                  {targetDims.width}×{targetDims.height} · {formatShortTime(totalDuration)}
                </span>
              </div>

              {/* Resolution 720p - 4K UHD */}
              <div>
                <label className="block text-xs font-medium text-[#c0c5d4] mb-2">
                  Resolution
                </label>
                <div className="grid grid-cols-5 gap-1.5">
                  {(["720p", "1080p", "2k", "4k", "custom"] as ExportResolution[]).map((res) => {
                    const info = computeExportDimensions(
                      project.canvasWidth || 1920,
                      project.canvasHeight || 1080,
                      res
                    );
                    return (
                      <button
                        key={res}
                        onClick={() => setResolution(res)}
                        className={`py-2 px-1.5 rounded-lg text-center border cursor-pointer transition-colors ${
                          resolution === res
                            ? "bg-[#e85d35]/15 border-[#e85d35] text-white"
                            : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8] hover:text-white"
                        }`}
                      >
                        <div className="text-[11px] font-semibold uppercase">
                          {res === "custom" ? "Exact" : res}
                        </div>
                        <div className="text-[9px] text-[#7e8599] font-mono mt-0.5 truncate">
                          {res === "custom"
                            ? `${info.width}×${info.height}`
                            : res === "4k"
                            ? "UHD"
                            : res === "2k"
                            ? "QHD"
                            : res === "1080p"
                            ? "FHD"
                            : "HD"}
                        </div>
                        <span className="sr-only">{info.width}×{info.height}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Frame Rate + Speed Preset */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#c0c5d4] mb-2">
                    Frame Rate
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {([24, 30, 60] as const).map((rate) => (
                      <button
                        key={rate}
                        onClick={() => setFps(rate)}
                        className={`py-2 rounded-lg text-xs font-medium border cursor-pointer transition-colors ${
                          fps === rate
                            ? "bg-[#e85d35]/15 border-[#e85d35] text-white"
                            : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8] hover:text-white"
                        }`}
                      >
                        {rate}fps
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#c0c5d4] mb-2">
                    Export Speed
                  </label>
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
                        className={`py-2 rounded-lg text-xs font-medium border cursor-pointer transition-colors flex items-center justify-center gap-0.5 ${
                          speedPreset === id
                            ? "bg-[#e85d35]/15 border-[#e85d35] text-white"
                            : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8] hover:text-white"
                        }`}
                      >
                        {id === "turbo" && <Zap className="w-3 h-3 text-[#facc15]" />}
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <p className="text-[11px] text-[#7e8599] leading-relaxed">
                Fast mode uses hardware-accelerated VP8 encoding with pre-allocated frame buffers for significantly faster renders across 720p, 1080p, 2K, and 4K UHD.
              </p>

              <button
                onClick={handleStartExport}
                className="w-full py-2.5 px-4 rounded-lg bg-[#e85d35] hover:bg-[#f26c44] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>Start {resolution.toUpperCase()} Export</span>
              </button>

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-[#232734]">
                <button
                  onClick={handleDownloadSrt}
                  disabled={project.texts.length === 0}
                  className="py-2 px-3 rounded-lg bg-[#1a1d26] hover:bg-[#232836] border border-[#2a2f3e] text-xs font-medium text-[#d2d6e3] flex items-center justify-center gap-1.5 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5 text-[#d4a24c]" />
                  <span>Export Captions (.SRT)</span>
                </button>
                <button
                  onClick={onSaveProjectJson}
                  className="py-2 px-3 rounded-lg bg-[#1a1d26] hover:bg-[#232836] border border-[#2a2f3e] text-xs font-medium text-[#d2d6e3] flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 text-[#2d9b8f]" />
                  <span>Save Project (.JSON)</span>
                </button>
              </div>
            </>
          )}

          {status === "rendering" && (
            <div className="py-6 space-y-4 text-center">
              <Loader2 className="w-8 h-8 text-[#e85d35] animate-spin mx-auto" />
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Rendering {resolution.toUpperCase()} ({targetDims.width}×{targetDims.height})...
                </h3>
                <p className="text-xs text-[#9096a8] mt-1 font-mono">
                  {speedPreset === "turbo" ? "Fast VP8 Mode" : speedPreset === "quality" ? "High Quality Mode" : "Balanced Mode"} · ETA {etaSec}s
                </p>
              </div>
              <div className="space-y-2">
                <div className="w-full h-2.5 bg-[#202430] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#e85d35] transition-all duration-150"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <div className="flex justify-between text-xs font-mono text-[#9ea5b8]">
                  <span>{formatShortTime(currentSec)} / {formatShortTime(totalDuration)}</span>
                  <span className="text-white font-semibold">{progress}%</span>
                </div>
              </div>
              <button
                onClick={() => abortRef.current?.abort()}
                className="px-4 py-1.5 rounded-lg border border-[#32384a] text-xs text-[#c0c5d4] hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </div>
          )}

          {status === "done" && result && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 text-emerald-400 text-sm font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Export complete in {result.renderSeconds.toFixed(1)}s!</span>
              </div>

              <div className="rounded-lg overflow-hidden bg-black border border-[#262a36]">
                <video src={result.url} controls className="w-full max-h-56 object-contain mx-auto" />
              </div>

              <div className="flex items-center justify-between text-xs text-[#9ea5b8] font-mono">
                <span>.{result.extension.toUpperCase()} · {result.width}×{result.height} · {fps}fps</span>
                <span>{formatBytes(result.sizeBytes)}</span>
              </div>

              <div className="flex gap-2.5">
                <button
                  onClick={handleDownloadVideo}
                  className="flex-1 py-2.5 px-4 rounded-lg bg-[#e85d35] hover:bg-[#f26c44] text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>Download Video</span>
                </button>
                <button
                  onClick={() => setStatus("idle")}
                  className="py-2.5 px-4 rounded-lg bg-[#1a1d26] hover:bg-[#232836] border border-[#2a2f3e] text-xs font-medium text-white cursor-pointer"
                >
                  Again
                </button>
              </div>
            </div>
          )}

          {status === "error" && (
            <div className="py-4 space-y-4 text-center">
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
    </div>
  );
}
