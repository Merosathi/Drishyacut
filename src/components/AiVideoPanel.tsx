import React, { useEffect, useRef, useState } from "react";
import {
  Clapperboard,
  Download,
  Layers,
  Loader2,
  Plus,
  Trash2,
  Upload,
  Wand2,
} from "lucide-react";
import { MediaAsset } from "../types/editor";
import { formatShortTime, uid } from "../utils/time";

interface GeneratedVideoClip {
  id: string;
  asset: MediaAsset;
  prompt: string;
  aspectRatio: "16:9" | "9:16";
  resolution: string;
  createdAt: string;
}

interface AiVideoPanelProps {
  mediaLibrary: MediaAsset[];
  onAddGeneratedVideoToTimeline: (asset: MediaAsset, asLayer: boolean) => void;
  onRegisterGeneratedAsset: (asset: MediaAsset) => void;
}

const MOTION_PRESETS = [
  "Slow cinematic camera push in, natural subtle lighting",
  "Character smiles warmly, blinks naturally, gentle wind moves hair",
  "Slow smooth drone pullback revealing dramatic Himalayan scenery",
  "Character walks forward confidently with soft cinematic bokeh",
  "Gentle golden hour sunlight flickering across the scene, slow pan",
  "Dynamic orbit shot around the subject, crisp 4K film look",
];

export function AiVideoPanel({
  mediaLibrary,
  onAddGeneratedVideoToTimeline,
  onRegisterGeneratedAsset,
}: AiVideoPanelProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [sourceImageUrl, setSourceImageUrl] = useState<string | null>(null);
  const [sourceImageName, setSourceImageName] = useState<string>("");
  const [sourceMime, setSourceMime] = useState<string>("image/jpeg");
  const [sourceBase64, setSourceBase64] = useState<string>("");

  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] = useState<"16:9" | "9:16">("16:9");
  const [durationSec, setDurationSec] = useState<number>(5);
  const [resolution, setResolution] = useState<"360p" | "720p" | "1080p">("720p");

  const [isGenerating, setIsGenerating] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [results, setResults] = useState<GeneratedVideoClip[]>([]);

  useEffect(() => {
    if (!isGenerating) return;
    setElapsedSec(0);
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [isGenerating]);

  const imageLibrary = mediaLibrary.filter((m) => m.type === "image");

  const blobToDataUrl = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === "string") resolve(reader.result);
        else reject(new Error("Could not read image."));
      };
      reader.onerror = () => reject(new Error("Image read failed."));
      reader.readAsDataURL(blob);
    });

  const handleUploadSource = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg("");
    try {
      const dataUrl = await blobToDataUrl(file);
      setSourceBase64(dataUrl);
      setSourceImageUrl(dataUrl);
      setSourceMime(file.type || "image/jpeg");
      setSourceImageName(file.name.replace(/\.[^.]+$/, ""));
    } catch {
      setErrorMsg("Could not load selected image.");
    }
    e.target.value = "";
  };

  const handlePickLibraryImage = async (asset: MediaAsset) => {
    setErrorMsg("");
    try {
      const res = await fetch(asset.url);
      const blob = await res.blob();
      const dataUrl = await blobToDataUrl(blob);
      setSourceBase64(dataUrl);
      setSourceImageUrl(asset.url);
      setSourceMime(blob.type || asset.mimeType || "image/jpeg");
      setSourceImageName(asset.name);
    } catch {
      setErrorMsg("Could not read image from Media Library.");
    }
  };

  const handleGenerate = async () => {
    const trimmed = prompt.trim();
    if (!trimmed) {
      setErrorMsg("Describe the motion or scene you want for your video footage.");
      return;
    }

    setIsGenerating(true);
    setErrorMsg("");

    try {
      const res = await fetch("/api/generate-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: trimmed,
          imageBase64: sourceBase64 || undefined,
          mimeType: sourceMime,
          aspectRatio,
          durationSec,
          resolution,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(errData.error || "Video generation failed.");
      }

      const contentType = res.headers.get("content-type") || "video/mp4";
      const headerDur = Number(res.headers.get("x-video-duration")) || durationSec;
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);

      const labelBase = sourceImageName ? `${sourceImageName} AI` : trimmed.slice(0, 22);
      const asset: MediaAsset = {
        id: uid("aivid"),
        name: labelBase,
        type: "video",
        url,
        duration: headerDur,
        mimeType: contentType.split(";")[0],
      };

      onRegisterGeneratedAsset(asset);
      setResults((prev) => [
        {
          id: uid("gen"),
          asset,
          prompt: trimmed,
          aspectRatio,
          resolution,
          createdAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        },
        ...prev,
      ]);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Could not generate AI video footage.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownload = (item: GeneratedVideoClip) => {
    const a = document.createElement("a");
    a.href = item.asset.url;
    a.download = `${item.asset.name.replace(/\s+/g, "-")}.mp4`;
    a.click();
  };

  return (
    <>
      <div className="px-4 py-3 border-b border-[#232734]">
        <div className="flex items-center gap-1.5">
          <Clapperboard className="w-4 h-4 text-[#e85d35]" />
          <h2 className="text-sm font-semibold text-white">AI Video Studio</h2>
        </div>
        <p className="text-[11px] text-[#8a91a6] mt-0.5">
          Turn any photo or character into animated video footage
        </p>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3.5">
        {/* Reference Photo / Character */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-[11px] font-semibold text-[#d2d6e3]">Photo / Character</label>
            {sourceImageUrl && (
              <button
                onClick={() => {
                  setSourceImageUrl(null);
                  setSourceBase64("");
                  setSourceImageName("");
                }}
                className="text-[10px] text-[#8a91a6] hover:text-red-400 flex items-center gap-0.5 cursor-pointer"
              >
                <Trash2 className="w-2.5 h-2.5" />
                Clear
              </button>
            )}
          </div>

          {sourceImageUrl ? (
            <div className="relative rounded-lg overflow-hidden border border-[#e85d35]/60 bg-[#0c0e13]">
              <img
                src={sourceImageUrl}
                alt={sourceImageName || "Reference"}
                referrerPolicy="no-referrer"
                className="w-full h-32 object-cover"
              />
              <button
                onClick={() => fileRef.current?.click()}
                className="absolute bottom-1.5 right-1.5 px-2 py-1 rounded bg-black/80 hover:bg-[#e85d35] text-[10px] font-medium text-white cursor-pointer"
              >
                Change
              </button>
            </div>
          ) : (
            <button
              onClick={() => fileRef.current?.click()}
              className="w-full py-4 px-3 rounded-lg border border-dashed border-[#343a4d] hover:border-[#e85d35] bg-[#181b23] text-center cursor-pointer transition-colors"
            >
              <Upload className="w-4 h-4 text-[#e85d35] mx-auto mb-1" />
              <p className="text-xs font-medium text-[#e6e8f0]">Upload Photo or Character</p>
              <p className="text-[10px] text-[#7e8599] mt-0.5">JPG, PNG, or WebP (or pick below)</p>
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={handleUploadSource}
          />

          {/* Quick-pick from Media Library */}
          {imageLibrary.length > 0 && (
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {imageLibrary.slice(0, 8).map((img) => {
                const isSelected = sourceImageUrl === img.url;
                return (
                  <button
                    key={img.id}
                    onClick={() => handlePickLibraryImage(img)}
                    title={`Use "${img.name}"`}
                    className={`w-12 h-9 rounded overflow-hidden shrink-0 border cursor-pointer transition-all ${
                      isSelected ? "border-[#e85d35] ring-1 ring-[#e85d35]" : "border-[#2a2f3e] hover:border-[#565f7a]"
                    }`}
                  >
                    <img
                      src={img.thumbnailUrl || img.url}
                      alt={img.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Motion / Scene Prompt */}
        <div className="space-y-1.5">
          <label className="text-[11px] font-semibold text-[#d2d6e3]">Motion & Scene Prompt</label>
          <textarea
            rows={3}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Describe how the character or photo should move..."
            className="w-full bg-[#181b24] border border-[#2a2f3e] focus:border-[#e85d35] rounded-lg px-2.5 py-2 text-xs text-white leading-relaxed outline-none resize-none"
          />
          <div className="flex flex-wrap gap-1">
            {MOTION_PRESETS.slice(0, 4).map((preset, idx) => (
              <button
                key={idx}
                onClick={() => setPrompt(preset)}
                className="px-1.5 py-0.5 rounded bg-[#1a1d26] hover:bg-[#252a38] border border-[#2a2f3e] text-[9px] text-[#b8bfd2] hover:text-white cursor-pointer"
              >
                {["Push In", "Smile & Blink", "Drone Pullback", "Walk Forward"][idx]}
              </button>
            ))}
          </div>
        </div>

        {/* Output Settings */}
        <div className="grid grid-cols-3 gap-1.5">
          <div>
            <label className="block text-[10px] text-[#8a91a6] mb-1">Aspect</label>
            <select
              value={aspectRatio}
              onChange={(e) => setAspectRatio(e.target.value as "16:9" | "9:16")}
              className="w-full bg-[#181b24] border border-[#2a2f3e] rounded px-1.5 py-1 text-[11px] text-white outline-none"
            >
              <option value="16:9">16:9</option>
              <option value="9:16">9:16</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[#8a91a6] mb-1">Duration</label>
            <select
              value={durationSec}
              onChange={(e) => setDurationSec(Number(e.target.value))}
              className="w-full bg-[#181b24] border border-[#2a2f3e] rounded px-1.5 py-1 text-[11px] text-white outline-none"
            >
              <option value={4}>4s</option>
              <option value={5}>5s</option>
              <option value={8}>8s</option>
              <option value={10}>10s</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] text-[#8a91a6] mb-1">Quality</label>
            <select
              value={resolution}
              onChange={(e) => setResolution(e.target.value as "360p" | "720p" | "1080p")}
              className="w-full bg-[#181b24] border border-[#2a2f3e] rounded px-1.5 py-1 text-[11px] text-white outline-none"
            >
              <option value="360p">360p</option>
              <option value="720p">720p</option>
              <option value="1080p">1080p</option>
            </select>
          </div>
        </div>

        {/* Generate Button */}
        <button
          onClick={handleGenerate}
          disabled={isGenerating}
          className="w-full py-2.5 px-3 rounded-lg bg-[#e85d35] hover:bg-[#f26c44] disabled:opacity-65 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          {isGenerating ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Generating Video... {formatShortTime(elapsedSec)}</span>
            </>
          ) : (
            <>
              <Wand2 className="w-3.5 h-3.5" />
              <span>Generate AI Footage</span>
            </>
          )}
        </button>

        {errorMsg && (
          <div className="p-2.5 rounded-lg bg-red-950/40 border border-red-800/50 text-[11px] text-red-300 leading-relaxed">
            {errorMsg}
          </div>
        )}

        {/* Generated Footage List */}
        {results.length > 0 && (
          <div className="pt-2 border-t border-[#232734] space-y-2.5">
            <div className="text-[11px] font-semibold text-[#d2d6e3]">
              Generated Clips ({results.length})
            </div>
            {results.map((item) => (
              <div
                key={item.id}
                className="rounded-lg overflow-hidden bg-[#181b24] border border-[#2a2f3e] space-y-2 pb-2"
              >
                <video
                  src={item.asset.url}
                  controls
                  loop
                  playsInline
                  className="w-full aspect-video object-cover bg-black"
                />
                <div className="px-2 space-y-1.5">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-white font-medium truncate pr-2">{item.asset.name}</span>
                    <span className="font-mono text-[#8a91a6] shrink-0">
                      {item.resolution} · {item.asset.duration}s
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      onClick={() => onAddGeneratedVideoToTimeline(item.asset, false)}
                      className="py-1 px-1.5 rounded bg-[#e85d35] hover:bg-[#f26c44] text-white text-[10px] font-semibold flex items-center justify-center gap-0.5 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Timeline
                    </button>
                    <button
                      onClick={() => onAddGeneratedVideoToTimeline(item.asset, true)}
                      className="py-1 px-1.5 rounded bg-[#1d2533] hover:bg-[#38bdf8] hover:text-[#081018] border border-[#38bdf8]/40 text-[#7dd3fc] text-[10px] font-semibold flex items-center justify-center gap-0.5 cursor-pointer"
                    >
                      <Layers className="w-3 h-3" />
                      Layer
                    </button>
                    <button
                      onClick={() => handleDownload(item)}
                      className="py-1 px-1.5 rounded bg-[#1f232e] hover:bg-[#2a2f3e] border border-[#303647] text-[#e6e8f0] text-[10px] font-medium flex items-center justify-center gap-0.5 cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      MP4
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
