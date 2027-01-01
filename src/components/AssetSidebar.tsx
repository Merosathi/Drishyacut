import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeftRight,
  AudioWaveform,
  Check,
  Clapperboard,
  GripVertical,
  Layers,
  LayoutTemplate,
  Loader2,
  Mic,
  Music,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Square,
  Type,
  Upload,
  Volume2,
  Wand2,
} from "lucide-react";
import { AudioWaveformCanvas } from "./AudioWaveformCanvas";
import { AiVideoPanel } from "./AiVideoPanel";
import {
  AudioTrackItem,
  DragPayload,
  MediaAsset,
  PhotoTemplateId,
  SidebarTab,
  TextTemplateId,
  TransitionType,
  VideoEffectId,
} from "../types/editor";
import {
  PHOTO_TEMPLATES,
  TEXT_TEMPLATES,
} from "../data/presets";
import { EFFECT_CATEGORIES, STUDIO_EFFECTS_LIBRARY } from "../data/studio/effectsLibrary";
import { STUDIO_TRANSITIONS_LIBRARY, TRANSITION_CATEGORIES } from "../data/studio/transitionsLibrary";
import { extractAudioWaveform, formatShortTime, uid } from "../utils/time";

interface TranscribedSegment {
  text: string;
  startTime: number;
  duration: number;
}

interface AssetSidebarProps {
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  mediaLibrary: MediaAsset[];
  selectedClipId: string | null;
  selectedTransitionClipId: string | null;
  onUploadMediaFiles: (files: FileList) => void;
  onAddClipFromAsset: (asset: MediaAsset, template?: PhotoTemplateId) => void;
  onAddLayerFromAsset: (asset: MediaAsset) => void;
  onAddEffectToSelected: (effectId: VideoEffectId) => void;
  onAddTextTemplate: (templateId: TextTemplateId) => void;
  onApplyPhotoTemplate: (templateId: PhotoTemplateId) => void;
  onApplyTransition: (type: TransitionType, duration: number, applyAll: boolean) => void;
  onAddAudioAsset: (asset: MediaAsset) => void;
  onInsertCaptionsFromAudio: (
    segments: TranscribedSegment[],
    templateId: TextTemplateId,
    audioAsset?: MediaAsset | null
  ) => void;
  onAddGeneratedVideoToTimeline: (asset: MediaAsset, asLayer: boolean) => void;
  onRegisterGeneratedAsset: (asset: MediaAsset) => void;
  externalTranscribeTarget: AudioTrackItem | null;
  onClearExternalTranscribeTarget: () => void;
  audioTracks?: AudioTrackItem[];
  onOpenAudioEditor?: (track: AudioTrackItem) => void;
  onOpenStudioHub?: (tab: "images" | "videos" | "text" | "newsroom" | "audio" | "history") => void;
}

const RAIL_ITEMS: Array<{ id: SidebarTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: "media", label: "Media", icon: Layers },
  { id: "ai-video", label: "AI Video", icon: Clapperboard },
  { id: "effects", label: "Effects", icon: Sparkles },
  { id: "text", label: "Text", icon: Type },
  { id: "photo-templates", label: "Frames", icon: LayoutTemplate },
  { id: "transitions", label: "Trans.", icon: ArrowLeftRight },
  { id: "transcribe", label: "Audio→Text", icon: Mic },
  { id: "audio", label: "Audio", icon: Music },
];

const CAPTION_STYLES: Array<{ id: TextTemplateId; label: string }> = [
  { id: "minimal-subtitle", label: "Clean Sub" },
  { id: "podcast-caption", label: "Podcast" },
  { id: "karaoke-box", label: "Highlight" },
  { id: "lower-third-news", label: "Lower Third" },
];

function startDragPayload(e: React.DragEvent, payload: DragPayload) {
  e.dataTransfer.setData("application/x-drishya", JSON.stringify(payload));
  e.dataTransfer.effectAllowed = "copy";
}

export function AssetSidebar({
  activeTab,
  onTabChange,
  mediaLibrary,
  selectedClipId,
  selectedTransitionClipId,
  onUploadMediaFiles,
  onAddClipFromAsset,
  onAddLayerFromAsset,
  onAddEffectToSelected,
  onAddTextTemplate,
  onApplyPhotoTemplate,
  onApplyTransition,
  onAddAudioAsset,
  onInsertCaptionsFromAudio,
  onAddGeneratedVideoToTimeline,
  onRegisterGeneratedAsset,
  externalTranscribeTarget,
  onClearExternalTranscribeTarget,
  audioTracks = [],
  onOpenAudioEditor,
  onOpenStudioHub,
}: AssetSidebarProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioInputRef = useRef<HTMLInputElement | null>(null);
  const transcribeFileRef = useRef<HTMLInputElement | null>(null);

  const [transDuration, setTransDuration] = useState(0.8);
  const [effectCategory, setEffectCategory] = useState<string>("All");
  const [effectQuery, setEffectQuery] = useState("");
  const [transCategory, setTransCategory] = useState<string>("All");
  const [transQuery, setTransQuery] = useState("");
  const [textCategory, setTextCategory] = useState<"All" | "Titles" | "Captions" | "Social" | "News" | "Styled">("All");

  // Modern Audio Studio preview state
  const [audioPreviewId, setAudioPreviewId] = useState<string | null>(null);
  const [audioPreviewProgress, setAudioPreviewProgress] = useState(0);
  const [audioDragOver, setAudioDragOver] = useState(false);
  const sidebarAudioElRef = useRef<HTMLAudioElement | null>(null);

  // Audio-to-Text studio state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<BlobPart[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioFileName, setAudioFileName] = useState("");
  const [audioMime, setAudioMime] = useState("audio/webm");
  const [audioDurationSec, setAudioDurationSec] = useState(0);
  const [audioPreviewUrl, setAudioPreviewUrl] = useState<string | null>(null);
  const [transcribeMode, setTranscribeMode] = useState<"nepali" | "auto" | "english">("nepali");
  const [captionStyle, setCaptionStyle] = useState<TextTemplateId>("minimal-subtitle");
  const [alsoAddAudio, setAlsoAddAudio] = useState(true);

  const [isTranscribing, setIsTranscribing] = useState(false);
  const [isPolishing, setIsPolishing] = useState(false);
  const [transcribeError, setTranscribeError] = useState("");
  const [transcript, setTranscript] = useState("");
  const [segments, setSegments] = useState<TranscribedSegment[]>([]);
  const [insertedSuccess, setInsertedSuccess] = useState(false);

  useEffect(() => {
    return () => {
      if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    };
  }, [audioPreviewUrl]);

  useEffect(() => {
    return () => {
      sidebarAudioElRef.current?.pause();
    };
  }, []);

  const toggleSidebarAudioPreview = (id: string, url: string) => {
    if (audioPreviewId === id) {
      sidebarAudioElRef.current?.pause();
      setAudioPreviewId(null);
      setAudioPreviewProgress(0);
      return;
    }
    if (sidebarAudioElRef.current) {
      sidebarAudioElRef.current.pause();
    }
    const el = new Audio(url);
    sidebarAudioElRef.current = el;
    setAudioPreviewId(id);
    setAudioPreviewProgress(0);
    el.ontimeupdate = () => {
      if (el.duration > 0) setAudioPreviewProgress(el.currentTime / el.duration);
    };
    el.onended = () => {
      setAudioPreviewId(null);
      setAudioPreviewProgress(0);
    };
    el.play().catch(() => {
      setAudioPreviewId(null);
    });
  };

  useEffect(() => {
    if (!externalTranscribeTarget) return;
    onTabChange("transcribe");
    (async () => {
      try {
        const res = await fetch(externalTranscribeTarget.url);
        const blob = await res.blob();
        setAudioBlob(blob);
        setAudioFileName(externalTranscribeTarget.name);
        setAudioMime(blob.type || "audio/webm");
        setAudioDurationSec(externalTranscribeTarget.sourceDuration);
        if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
        setAudioPreviewUrl(URL.createObjectURL(blob));
        setAlsoAddAudio(false);
        setTranscribeError("");
      } catch {
        setTranscribeError("Could not read audio track.");
      } finally {
        onClearExternalTranscribeTarget();
      }
    })();
  }, [externalTranscribeTarget]);

  const measureAudioDuration = async (blob: Blob): Promise<number> => {
    try {
      const url = URL.createObjectURL(blob);
      const dur = await new Promise<number>((resolve) => {
        const el = document.createElement("audio");
        el.preload = "metadata";
        el.onloadedmetadata = () => resolve(Number.isFinite(el.duration) ? el.duration : 0);
        el.onerror = () => resolve(0);
        el.src = url;
        setTimeout(() => resolve(0), 2500);
      });
      URL.revokeObjectURL(url);
      return dur;
    } catch {
      return 0;
    }
  };

  const blobToBase64 = (blob: Blob): Promise<string> =>
    new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        if (typeof reader.result === "string") resolve(reader.result);
        else reject(new Error("Could not read audio."));
      };
      reader.onerror = () => reject(new Error("Audio file error."));
      reader.readAsDataURL(blob);
    });

  const startRecording = async () => {
    setTranscribeError("");
    setInsertedSuccess(false);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : "audio/webm";
      const recorder = new MediaRecorder(stream, { mimeType });
      recordChunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) recordChunksRef.current.push(e.data);
      };

      const startedAt = Date.now();
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const recorded = new Blob(recordChunksRef.current, { type: mimeType.split(";")[0] });
        const dur = Math.max(0.8, (Date.now() - startedAt) / 1000);
        setAudioBlob(recorded);
        setAudioMime(recorded.type || "audio/webm");
        setAudioFileName(`Voiceover ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`);
        setAudioDurationSec(dur);
        if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
        setAudioPreviewUrl(URL.createObjectURL(recorded));
        setAlsoAddAudio(true);
      };

      mediaRecorderRef.current = recorder;
      recorder.start(250);
      setIsRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => setRecordSeconds((s) => s + 1), 1000);
    } catch {
      setTranscribeError("Microphone access denied. Please allow mic permission or upload an audio file.");
    }
  };

  const stopRecording = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  };

  const handleTranscribeFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setTranscribeError("");
    setInsertedSuccess(false);
    setAudioBlob(file);
    setAudioFileName(file.name.replace(/\.[^.]+$/, ""));
    setAudioMime(file.type || "audio/mpeg");
    if (audioPreviewUrl) URL.revokeObjectURL(audioPreviewUrl);
    setAudioPreviewUrl(URL.createObjectURL(file));
    const dur = await measureAudioDuration(file);
    setAudioDurationSec(dur);
    setAlsoAddAudio(true);
    e.target.value = "";
  };

  const runTranscription = async () => {
    if (!audioBlob) {
      setTranscribeError("Please record or upload audio first.");
      return;
    }
    setIsTranscribing(true);
    setTranscribeError("");
    setInsertedSuccess(false);

    try {
      const base64 = await blobToBase64(audioBlob);
      const res = await fetch("/api/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64: base64,
          mimeType: audioMime,
          durationSec: audioDurationSec,
          mode: transcribeMode,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Transcription failed.");
      setTranscript(data.transcript || "");
      setSegments(Array.isArray(data.segments) ? data.segments : []);
    } catch (err: unknown) {
      setTranscribeError(err instanceof Error ? err.message : "Could not connect to transcription server.");
    } finally {
      setIsTranscribing(false);
    }
  };

  const handlePolishCaptions = async () => {
    if (!transcript.trim()) return;
    setIsPolishing(true);
    setTranscribeError("");
    try {
      const res = await fetch("/api/captions/polish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transcript,
          durationSec: audioDurationSec || Math.max(4, segments.length * 2.5),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not refine captions.");
      if (Array.isArray(data.segments) && data.segments.length > 0) {
        setSegments(data.segments);
        setTranscript(data.segments.map((s: TranscribedSegment) => s.text).join(" "));
      }
    } catch (err: unknown) {
      setTranscribeError(err instanceof Error ? err.message : "Caption refine failed.");
    } finally {
      setIsPolishing(false);
    }
  };

  const handleInsertToTimeline = async () => {
    const finalSegments =
      segments.length > 0
        ? segments
        : transcript.trim()
        ? [{ text: transcript.trim(), startTime: 0, duration: Math.max(3, audioDurationSec || 4) }]
        : [];
    if (finalSegments.length === 0) return;

    let audioAsset: MediaAsset | null = null;
    if (alsoAddAudio && audioBlob && audioPreviewUrl) {
      const url = URL.createObjectURL(audioBlob);
      const waveform = await extractAudioWaveform(audioBlob, 240);
      audioAsset = {
        id: uid("audio"),
        name: audioFileName || "Voiceover",
        type: "audio",
        url,
        duration: Math.max(1.5, audioDurationSec || finalSegments.reduce((s, c) => s + c.duration, 0)),
        mimeType: audioMime,
        waveform,
      };
    }

    onInsertCaptionsFromAudio(finalSegments, captionStyle, audioAsset);
    setInsertedSuccess(true);
    setTimeout(() => setInsertedSuccess(false), 2600);
  };

  const visualMedia = mediaLibrary.filter((m) => m.type === "image" || m.type === "video");
  const audioMedia = mediaLibrary.filter((m) => m.type === "audio");
  const filteredEffects = STUDIO_EFFECTS_LIBRARY.filter((fx) => {
    if (effectCategory !== "All" && fx.category !== effectCategory) return false;
    const q = effectQuery.trim().toLowerCase();
    if (!q) return true;
    return fx.label.toLowerCase().includes(q) || fx.category.toLowerCase().includes(q);
  });
  const filteredTransitions = STUDIO_TRANSITIONS_LIBRARY.filter((t) => {
    if (transCategory !== "All" && t.category !== transCategory) return false;
    const q = transQuery.trim().toLowerCase();
    if (!q) return true;
    return t.label.toLowerCase().includes(q) || t.category.toLowerCase().includes(q);
  });
  const filteredTexts =
    textCategory === "All"
      ? TEXT_TEMPLATES
      : TEXT_TEMPLATES.filter((tpl) => tpl.category === textCategory);

  return (
    <div className="flex shrink-0 h-full min-h-0">
      {/* Narrow Icon Navigation Rail */}
      <nav className="w-[68px] shrink-0 bg-[#0e1015] border-r border-[#212531] flex flex-col items-center py-2.5 gap-1">
        {RAIL_ITEMS.map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              onClick={() => onTabChange(id)}
              className={`w-[58px] py-2 px-1 rounded-lg flex flex-col items-center gap-1 transition-colors cursor-pointer ${
                active
                  ? "bg-[#e85d35]/15 text-[#ff8663]"
                  : "text-[#8e95a9] hover:text-white hover:bg-[#191c25]"
              }`}
            >
              <Icon className="w-[17px] h-[17px]" />
              <span className="text-[10px] font-medium leading-tight text-center whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Active Drawer Content */}
      <aside className="w-[276px] sm:w-[292px] shrink-0 bg-[#13151b] border-r border-[#232734] flex flex-col min-h-0 overflow-hidden">
        {/* MEDIA TAB */}
        {activeTab === "media" && (
          <>
            <div className="px-4 py-3 border-b border-[#232734] flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Media Library</h2>
              <button
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#e85d35] hover:bg-[#f26c44] text-white text-xs font-medium cursor-pointer transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Upload
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,video/*,audio/*,.mp3,.wav,.m4a,.aac,.ogg,.oga,.flac,.opus,.weba,.wma,.aiff,.aif"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) onUploadMediaFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-3 px-3 rounded-lg border border-dashed border-[#343a4d] hover:border-[#e85d35] bg-[#181b23] text-center transition-colors cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#e85d35] mx-auto mb-1" />
                <p className="text-xs font-medium text-[#d2d6e3]">Import Video, Photos or Audio</p>
                <p className="text-[11px] text-[#7e8599] mt-0.5">MP4, WebM, JPG, PNG, MP3, WAV, M4A</p>
              </button>

              <div className="grid grid-cols-2 gap-2">
                {visualMedia.map((asset) => (
                  <div
                    key={asset.id}
                    draggable
                    onDragStart={(e) => startDragPayload(e, { kind: "media", id: asset.id })}
                    onClick={() => onAddClipFromAsset(asset)}
                    className="group relative rounded-lg overflow-hidden bg-[#1a1d26] border border-[#262a36] hover:border-[#e85d35] text-left transition-colors cursor-pointer"
                  >
                    <div className="aspect-video w-full overflow-hidden bg-[#0c0e13] relative">
                      {asset.type === "video" ? (
                        <video
                          src={asset.url}
                          muted
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      ) : (
                        <img
                          src={asset.thumbnailUrl || asset.url}
                          alt={asset.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                        />
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onAddLayerFromAsset(asset);
                        }}
                        title="Add as PiP Overlay Layer"
                        className="absolute top-1 left-1 opacity-0 group-hover:opacity-100 px-1.5 py-0.5 rounded bg-[#0b0c10]/88 hover:bg-[#38bdf8] text-[#7dd3fc] hover:text-[#081018] text-[10px] font-semibold transition-all cursor-pointer border border-[#38bdf8]/50"
                      >
                        + Layer
                      </button>
                      <span className="absolute bottom-1 right-1 bg-black/75 px-1.5 py-0.5 rounded text-[10px] font-mono text-white">
                        {formatShortTime(asset.duration)}
                      </span>
                    </div>
                    <div className="px-2 py-1.5 text-[11px] font-medium text-[#d2d6e3] truncate">
                      {asset.name}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* AI IMAGE / CHARACTER TO VIDEO STUDIO */}
        {activeTab === "ai-video" && (
          <AiVideoPanel
            mediaLibrary={mediaLibrary}
            onAddGeneratedVideoToTimeline={onAddGeneratedVideoToTimeline}
            onRegisterGeneratedAsset={onRegisterGeneratedAsset}
          />
        )}

        {/* EFFECTS TAB (200+ Searchable Studio Effects) */}
        {activeTab === "effects" && (
          <>
            <div className="px-4 py-3 border-b border-[#232734]">
              <h2 className="text-sm font-semibold text-white">Effects ({STUDIO_EFFECTS_LIBRARY.length})</h2>
              <p className="text-[11px] text-[#8a91a6] mt-0.5">
                Drag onto any clip or click to apply
              </p>
              <div className="relative mt-2">
                <Search className="w-3.5 h-3.5 text-[#7e8599] absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={effectQuery}
                  onChange={(e) => setEffectQuery(e.target.value)}
                  placeholder="Search effects..."
                  className="w-full bg-[#0b0c10] border border-[#2a2f3e] focus:border-[#e85d35] rounded-md pl-7 pr-2 py-1 text-[11px] text-white outline-none"
                />
              </div>
            </div>

            <div className="px-3 pt-2 pb-1 shrink-0">
              <select
                value={effectCategory}
                onChange={(e) => setEffectCategory(e.target.value)}
                className="w-full bg-[#1a1d26] border border-[#2a2f3e] rounded px-2 py-1 text-[11px] text-[#e6e8f0] outline-none"
              >
                <option value="All">All Categories ({EFFECT_CATEGORIES.length})</option>
                {EFFECT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
            </div>

            <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 gap-2 content-start">
              {filteredEffects.map((fx) => (
                <button
                  key={fx.id}
                  draggable
                  onDragStart={(e) => startDragPayload(e, { kind: "effect", id: fx.id })}
                  onClick={() => onAddEffectToSelected(fx.id)}
                  className="group p-2 rounded-lg bg-[#181b24] hover:bg-[#1f232e] border border-[#262a36] hover:border-[#e85d35] text-left transition-colors cursor-grab active:cursor-grabbing"
                >
                  <div
                    className="aspect-[16/10] w-full rounded mb-1.5 relative overflow-hidden"
                    style={{ background: fx.swatch }}
                  >
                    <GripVertical className="w-3.5 h-3.5 text-white/75 absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                  <div className="text-[11px] font-semibold text-[#e6e8f0] truncate">{fx.label}</div>
                  <div className="text-[10px] text-[#7e8599]">{fx.category}</div>
                </button>
              ))}
            </div>
          </>
        )}

        {/* TEXT DESIGNS TAB */}
        {activeTab === "text" && (
          <>
            <div className="px-4 py-3 border-b border-[#232734] space-y-2">
              <div>
                <h2 className="text-sm font-semibold text-white">Text Designs</h2>
                <p className="text-[11px] text-[#8a91a6] mt-0.5">Quick titles or full 150+ library</p>
              </div>
              {onOpenStudioHub && (
                <button
                  onClick={() => onOpenStudioHub("text")}
                  className="w-full py-1.5 rounded-md bg-[#d4a24c]/15 hover:bg-[#d4a24c] text-[#f5d08a] hover:text-[#0b0c10] border border-[#d4a24c]/50 text-[11px] font-semibold cursor-pointer transition-colors"
                >
                  Browse 153+ Text Styles & 3D
                </button>
              )}
            </div>

            <div className="px-3 pt-2.5 flex items-center gap-1 overflow-x-auto shrink-0 pb-1">
              {(["All", "Titles", "Captions", "Social", "News", "Styled"] as const).map((cat) => (
                <button
                  key={cat}
                  onClick={() => setTextCategory(cat)}
                  className={`px-2 py-1 rounded text-[11px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    textCategory === cat
                      ? "bg-[#e85d35] text-white"
                      : "bg-[#1a1d26] text-[#9ea5b8] hover:text-white"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 gap-2 content-start">
              {filteredTexts.map((tpl) => (
                <button
                  key={tpl.id}
                  draggable
                  onDragStart={(e) => startDragPayload(e, { kind: "text-template", id: tpl.id })}
                  onClick={() => onAddTextTemplate(tpl.id)}
                  className="group p-2.5 rounded-lg bg-[#181b24] hover:bg-[#1f232e] border border-[#262a36] hover:border-[#e85d35] text-left transition-colors cursor-grab active:cursor-grabbing"
                >
                  <div className="h-11 rounded-md bg-[#0b0d12] flex items-center justify-center px-3 overflow-hidden mb-1.5">
                    <span
                      className="text-xs font-bold truncate"
                      style={{
                        color: tpl.color,
                        backgroundColor: tpl.bgOpacity > 0 ? tpl.bgColor : "transparent",
                        padding: tpl.bgOpacity > 0 ? "3px 8px" : "0",
                        borderRadius: tpl.id === "sticker-badge" ? "999px" : "4px",
                        border: tpl.id === "gold-luxury" || tpl.id === "retro-synth" ? `1px solid ${tpl.accentColor}` : undefined,
                        textShadow: tpl.id === "neon-cyber" ? `0 0 10px ${tpl.accentColor}` : undefined,
                        borderLeft: tpl.id === "lower-third-news" || tpl.id === "chapter-marker" || tpl.id === "stat-callout" ? `3px solid ${tpl.accentColor}` : undefined,
                      }}
                    >
                      {tpl.sampleText}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium text-[#e2e5ee]">{tpl.label}</span>
                    <span className="text-[#7e8599]">{tpl.category}</span>
                  </div>
                </button>
              ))}
            </div>
          </>
        )}

        {/* PHOTO TEMPLATES TAB */}
        {activeTab === "photo-templates" && (
          <>
            <div className="px-4 py-3 border-b border-[#232734]">
              <h2 className="text-sm font-semibold text-white">Photo Frame Templates</h2>
              <p className="text-[11px] text-[#8a91a6] mt-0.5">
                Drag onto a clip or click to apply
              </p>
            </div>
            <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 gap-2 content-start">
              {PHOTO_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.id}
                  draggable
                  onDragStart={(e) => startDragPayload(e, { kind: "photo-template", id: tpl.id })}
                  onClick={() => onApplyPhotoTemplate(tpl.id)}
                  className="group p-2 rounded-lg bg-[#181b24] hover:bg-[#1f232e] border border-[#262a36] hover:border-[#e85d35] text-left transition-colors cursor-grab active:cursor-grabbing"
                >
                  <div className="aspect-[16/10] w-full rounded bg-[#0c0e14] overflow-hidden relative flex items-center justify-center mb-1.5">
                    {tpl.id === "full-bleed" && <div className="w-full h-full bg-gradient-to-br from-[#2b3a4f] to-[#5b3a2e]" />}
                    {tpl.id === "polaroid" && (
                      <div className="w-[58%] h-[84%] bg-[#f5f1e8] p-1 pb-2.5 rounded-[2px] -rotate-3 shadow">
                        <div className="w-full h-full bg-gradient-to-tr from-[#35465d] to-[#c48252]" />
                      </div>
                    )}
                    {tpl.id === "cinema-letterbox" && (
                      <div className="w-full h-full bg-[#050507] flex flex-col justify-between py-2">
                        <div className="w-full h-full bg-gradient-to-r from-[#283344] to-[#684534]" />
                      </div>
                    )}
                    {tpl.id === "magazine-cover" && (
                      <div className="w-full h-full bg-gradient-to-b from-[#2f3c4e] to-[#1a1f28] p-1.5">
                        <div className="w-full h-full border border-[#d4a24c]/70 flex flex-col justify-between items-center py-0.5">
                          <span className="text-[7px] font-bold text-[#faf3e3]">HORIZON</span>
                          <span className="text-[5px] text-[#d4a24c]">ISSUE 2026</span>
                        </div>
                      </div>
                    )}
                    {tpl.id === "film-strip" && (
                      <div className="w-full h-full bg-[#111216] px-2 py-2 flex flex-col justify-between">
                        <div className="w-full h-full bg-gradient-to-br from-[#3a4252] to-[#7c5c3e]" />
                      </div>
                    )}
                    {tpl.id === "split-duo" && (
                      <div className="w-full h-full flex gap-0.5">
                        <div className="flex-1 bg-gradient-to-b from-[#33475e] to-[#1d2735]" />
                        <div className="flex-1 bg-gradient-to-b from-[#8b5539] to-[#2c1d18]" />
                      </div>
                    )}
                    {tpl.id === "collage-trio" && (
                      <div className="w-full h-full p-1 flex gap-0.5">
                        <div className="w-[58%] h-full bg-gradient-to-br from-[#2d4057] to-[#4e6378]" />
                        <div className="flex-1 flex flex-col gap-0.5">
                          <div className="flex-1 bg-[#7c553b]" />
                          <div className="flex-1 bg-[#3a685b]" />
                        </div>
                      </div>
                    )}
                    {tpl.id === "gallery-matte" && (
                      <div className="w-full h-full bg-[#e8e4dc] p-2">
                        <div className="w-full h-full bg-gradient-to-tr from-[#384759] to-[#8a6a4d]" />
                      </div>
                    )}
                    {tpl.id === "rounded-card" && (
                      <div className="w-full h-full bg-[#1c202a] p-1.5">
                        <div className="w-full h-full rounded-md bg-gradient-to-r from-[#34495e] to-[#b56747]" />
                      </div>
                    )}
                    {tpl.id === "shadow-float" && (
                      <div className="w-full h-full bg-[#13151c] p-2">
                        <div className="w-full h-full border border-white/80 shadow-lg bg-gradient-to-br from-[#374151] to-[#b45309]" />
                      </div>
                    )}
                    {tpl.id === "editorial-split" && (
                      <div className="w-full h-full bg-[#11131a] flex">
                        <div className="w-[28%] border-r-2 border-[#e85d35]" />
                        <div className="flex-1 bg-gradient-to-br from-[#35475f] to-[#6e4a3b]" />
                      </div>
                    )}
                    {tpl.id === "vintage-border" && (
                      <div className="w-full h-full bg-[#241e18] p-1.5">
                        <div className="w-full h-full border border-[#d4b885]/70 bg-gradient-to-br from-[#5c4936] to-[#3a2d21]" />
                      </div>
                    )}
                    {tpl.id === "diagonal-frame" && (
                      <div className="w-full h-full bg-gradient-to-tr from-[#2c3b4d] to-[#5a4233] relative overflow-hidden">
                        <div className="w-6 h-6 bg-[#e85d35] rotate-45 absolute -bottom-3 -left-3" />
                      </div>
                    )}
                    {tpl.id === "warm-vignette" && (
                      <div className="w-full h-full bg-[radial-gradient(circle,#b87d4b,#18120e)]" />
                    )}
                  </div>
                  <div className="text-[11px] font-semibold text-[#e6e8f0] truncate">{tpl.label}</div>
                  <div className="text-[10px] text-[#7e8599] truncate">{tpl.description}</div>
                </button>
              ))}
            </div>
          </>
        )}

        {/* TRANSITIONS TAB (110+ Searchable Studio Transitions) */}
        {activeTab === "transitions" && (
          <>
            <div className="px-4 py-3 border-b border-[#232734] space-y-2">
              <div>
                <h2 className="text-sm font-semibold text-white">Transitions ({STUDIO_TRANSITIONS_LIBRARY.length})</h2>
                <p className="text-[11px] text-[#8a91a6] mt-0.5">
                  Drag onto a clip junction or click to apply
                </p>
              </div>
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-[#7e8599] absolute left-2 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={transQuery}
                  onChange={(e) => setTransQuery(e.target.value)}
                  placeholder="Search transitions..."
                  className="w-full bg-[#0b0c10] border border-[#2a2f3e] focus:border-[#e85d35] rounded-md pl-7 pr-2 py-1 text-[11px] text-white outline-none"
                />
              </div>
              <select
                value={transCategory}
                onChange={(e) => setTransCategory(e.target.value)}
                className="w-full bg-[#1a1d26] border border-[#2a2f3e] rounded px-2 py-1 text-[11px] text-[#e6e8f0] outline-none"
              >
                <option value="All">All Categories ({TRANSITION_CATEGORIES.length})</option>
                {TRANSITION_CATEGORIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-[#b8bfd2]">Duration</span>
                  <span className="font-mono text-white">{transDuration.toFixed(1)}s</span>
                </div>
                <input
                  type="range"
                  min={0.2}
                  max={2.0}
                  step={0.1}
                  value={transDuration}
                  onChange={(e) => setTransDuration(parseFloat(e.target.value))}
                  className="studio-slider w-full"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {filteredTransitions.map((preset) => (
                  <button
                    key={preset.id}
                    draggable
                    onDragStart={(e) =>
                      startDragPayload(e, {
                        kind: "transition",
                        id: preset.id,
                        duration: transDuration,
                      })
                    }
                    onClick={() => onApplyTransition(preset.id, transDuration, false)}
                    className="group p-2 rounded-lg bg-[#181b24] hover:bg-[#1f232e] border border-[#262a36] hover:border-[#e85d35] text-left transition-colors cursor-grab active:cursor-grabbing"
                  >
                    <div className="flex items-center justify-between mb-1">
                      <ArrowLeftRight className="w-3 h-3 text-[#e85d35]" />
                      <span className="text-[9px] text-[#7e8599]">{preset.category}</span>
                    </div>
                    <div className="text-[11px] font-medium text-[#e6e8f0] truncate">{preset.label}</div>
                  </button>
                ))}
              </div>

              <button
                onClick={() => onApplyTransition("dissolve", transDuration, true)}
                className="w-full py-2 px-3 rounded-lg bg-[#1d212c] hover:bg-[#272c3a] border border-[#2f3547] text-xs font-medium text-white cursor-pointer"
              >
                Apply Dissolve to All Clips
              </button>
            </div>
          </>
        )}

        {/* NEPALI AUDIO -> TEXT STUDIO */}
        {activeTab === "transcribe" && (
          <>
            <div className="px-4 py-3 border-b border-[#232734]">
              <h2 className="text-sm font-semibold text-white">Audio to Text Captions</h2>
              <p className="text-[11px] text-[#8a91a6] mt-0.5">
                Transcribe Nepali or English speech directly
              </p>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                {!isRecording ? (
                  <button
                    onClick={startRecording}
                    className="py-2.5 px-2 rounded-lg bg-[#e85d35] hover:bg-[#f26c44] text-white text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Mic className="w-4 h-4" />
                    <span>Record Voice</span>
                  </button>
                ) : (
                  <button
                    onClick={stopRecording}
                    className="py-2.5 px-2 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-semibold flex flex-col items-center gap-1 cursor-pointer transition-colors"
                  >
                    <Square className="w-4 h-4 fill-current" />
                    <span className="font-mono">{formatShortTime(recordSeconds)} Stop</span>
                  </button>
                )}

                <button
                  onClick={() => transcribeFileRef.current?.click()}
                  className="py-2.5 px-2 rounded-lg bg-[#1d212c] hover:bg-[#272c3a] border border-[#2f3547] text-[#e6e8f0] text-xs font-medium flex flex-col items-center gap-1 cursor-pointer transition-colors"
                >
                  <Upload className="w-4 h-4 text-[#d4a24c]" />
                  <span>Upload Audio</span>
                </button>
                <input
                  ref={transcribeFileRef}
                  type="file"
                  accept="audio/*,video/*"
                  className="hidden"
                  onChange={handleTranscribeFileSelected}
                />
              </div>

              <div className="flex items-center gap-1 bg-[#181b23] p-0.5 rounded-lg border border-[#262a36]">
                {(
                  [
                    ["nepali", "Nepali"],
                    ["auto", "Auto"],
                    ["english", "English"],
                  ] as const
                ).map(([mode, label]) => (
                  <button
                    key={mode}
                    onClick={() => setTranscribeMode(mode)}
                    className={`flex-1 py-1 text-[11px] font-medium rounded-md cursor-pointer transition-colors ${
                      transcribeMode === mode
                        ? "bg-[#2a2f3d] text-white"
                        : "text-[#8a91a6] hover:text-white"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {audioPreviewUrl && (
                <div className="p-2.5 rounded-lg bg-[#181b24] border border-[#262a36] space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#e6e8f0] font-medium truncate pr-2">{audioFileName}</span>
                    {audioDurationSec > 0 && (
                      <span className="font-mono text-[#8a91a6] shrink-0">
                        {formatShortTime(audioDurationSec)}
                      </span>
                    )}
                  </div>
                  <audio src={audioPreviewUrl} controls className="w-full h-8" />
                  <button
                    onClick={runTranscription}
                    disabled={isTranscribing}
                    className="w-full py-2 px-3 rounded-md bg-[#e85d35] hover:bg-[#f26c44] disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    {isTranscribing ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Transcribing...</span>
                      </>
                    ) : (
                      <>
                        <Wand2 className="w-3.5 h-3.5" />
                        <span>Convert Audio to Text</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {transcribeError && (
                <div className="p-2.5 rounded-lg bg-red-950/40 border border-red-800/50 text-[11px] text-red-300 leading-relaxed">
                  {transcribeError}
                </div>
              )}

              {transcript && (
                <div className="space-y-2.5 pt-1 border-t border-[#232734]">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-[#d2d6e3]">Transcript</label>
                    <button
                      onClick={handlePolishCaptions}
                      disabled={isPolishing}
                      className="text-[11px] text-[#d4a24c] hover:text-[#f0c06c] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {isPolishing ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3" />}
                      <span>Auto Format</span>
                    </button>
                  </div>

                  <textarea
                    rows={4}
                    value={transcript}
                    onChange={(e) => {
                      const val = e.target.value;
                      setTranscript(val);
                      if (segments.length <= 1) {
                        setSegments([
                          {
                            text: val,
                            startTime: 0,
                            duration: Math.max(2.5, audioDurationSec || 4),
                          },
                        ]);
                      }
                    }}
                    className="w-full bg-[#181b24] border border-[#2a2f3e] focus:border-[#e85d35] rounded-lg px-2.5 py-2 text-xs text-white leading-relaxed outline-none resize-none"
                  />

                  <div>
                    <label className="block text-[11px] text-[#9ea5b8] mb-1">Caption Design</label>
                    <div className="grid grid-cols-2 gap-1">
                      {CAPTION_STYLES.map((st) => (
                        <button
                          key={st.id}
                          onClick={() => setCaptionStyle(st.id)}
                          className={`py-1.5 px-2 rounded text-[11px] border cursor-pointer ${
                            captionStyle === st.id
                              ? "bg-[#e85d35]/15 border-[#e85d35] text-white"
                              : "bg-[#1a1d26] border-[#262a36] text-[#9ea5b8] hover:text-white"
                          }`}
                        >
                          {st.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-[11px] text-[#c0c5d4] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={alsoAddAudio}
                      onChange={(e) => setAlsoAddAudio(e.target.checked)}
                      className="accent-[#e85d35]"
                    />
                    <span>Also add audio to timeline track</span>
                  </label>

                  <button
                    onClick={handleInsertToTimeline}
                    className="w-full py-2.5 px-3 rounded-lg bg-[#2d9b8f] hover:bg-[#35b3a5] text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    {insertedSuccess ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Added to Timeline!</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Captions to Timeline</span>
                      </>
                    )}
                  </button>
                </div>
              )}

              {!audioPreviewUrl && !transcript && (
                <p className="text-[11px] text-[#7e8599] leading-relaxed pt-1">
                  Record live Nepali or English voiceover, or upload MP3, WAV, M4A, or video audio to generate timed captions automatically.
                </p>
              )}
            </div>
          </>
        )}

        {/* AUDIO STUDIO TAB (Broadcast NLE Palette) */}
        {activeTab === "audio" && (
          <>
            <div className="px-4 py-3 border-b border-[#232734] flex items-center justify-between bg-[#12151d]">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-[#5fb3e8]" />
                <h2 className="text-sm font-semibold text-white">Audio Tracks</h2>
              </div>
              <button
                onClick={() => audioInputRef.current?.click()}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-[#256fa8] hover:bg-[#2f84c4] text-white text-xs font-semibold cursor-pointer transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                Import Audio
              </button>
              <input
                ref={audioInputRef}
                type="file"
                accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.oga,.flac,.opus,.weba,.wma,.aiff,.aif,.mpga,.amr,.m4b,.caf"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) onUploadMediaFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-[#101319]">
              {/* Clean Drag & Drop Audio Import Zone */}
              <div
                onClick={() => audioInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setAudioDragOver(true);
                }}
                onDragLeave={() => setAudioDragOver(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setAudioDragOver(false);
                  if (e.dataTransfer.files?.length) onUploadMediaFiles(e.dataTransfer.files);
                }}
                className={`rounded-lg border border-dashed p-3.5 text-center transition-all cursor-pointer ${
                  audioDragOver
                    ? "border-[#5fb3e8] bg-[#163042]/60"
                    : "border-[#2b3142] bg-[#151922] hover:border-[#3a7ca5] hover:bg-[#181e29]"
                }`}
              >
                <div className="w-8 h-8 rounded-full bg-[#163042] text-[#5fb3e8] flex items-center justify-center mx-auto mb-1.5">
                  <Music className="w-4 h-4" />
                </div>
                <p className="text-xs font-semibold text-white">Drop or Choose Audio File</p>
                <p className="text-[10px] text-[#848da3] mt-0.5">
                  MP3 · WAV · M4A · AAC · OGG · FLAC · OPUS
                </p>
              </div>

              {/* Sound & Music Library Banner */}
              {onOpenStudioHub && (
                <button
                  onClick={() => onOpenStudioHub("audio")}
                  className="w-full p-2.5 rounded-lg bg-[#16222e] hover:bg-[#1b2b3a] border border-[#294054] text-left flex items-center justify-between gap-2 cursor-pointer transition-all"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-white">Sound & Music Library</div>
                    <div className="text-[10px] text-[#8ebee0] mt-0.5">
                      166+ Royalty-Free Cues, Ambience & SFX
                    </div>
                  </div>
                  <span className="px-2 py-1 rounded bg-[#256fa8]/25 text-[#7cc4f0] text-[10px] font-semibold shrink-0">
                    Browse
                  </span>
                </button>
              )}

              {/* Active Timeline Audio Tracks with Lane Badge */}
              {audioTracks.length > 0 && (
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#848da3]">
                      On Timeline ({audioTracks.length})
                    </span>
                    <span className="text-[9px] font-mono text-[#697288]">Multi-layer</span>
                  </div>
                  {audioTracks.map((tr) => {
                    const isPlaying = audioPreviewId === `tr-${tr.id}`;
                    const laneIdx = Math.max(0, tr.trackIndex ?? 0);
                    const laneBadgeClasses =
                      laneIdx % 4 === 0
                        ? "bg-[#256fa8] text-white"
                        : laneIdx % 4 === 1
                        ? "bg-[#227a57] text-white"
                        : laneIdx % 4 === 2
                        ? "bg-[#246f73] text-white"
                        : "bg-[#495596] text-white";
                    const laneTone =
                      laneIdx % 4 === 0
                        ? "blue"
                        : laneIdx % 4 === 1
                        ? "green"
                        : laneIdx % 4 === 2
                        ? "teal"
                        : "indigo";
                    return (
                      <div
                        key={tr.id}
                        className="p-2.5 rounded-lg bg-[#151922] border border-[#242a38] hover:border-[#3a7ca5]/70 space-y-2 transition-colors"
                      >
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => toggleSidebarAudioPreview(`tr-${tr.id}`, tr.url)}
                            title={isPlaying ? "Pause preview" : "Play preview"}
                            className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                              isPlaying
                                ? "bg-[#256fa8] text-white"
                                : "bg-[#1e2433] hover:bg-[#256fa8] text-[#9cc6e6] hover:text-white"
                            }`}
                          >
                            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
                          </button>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className={`px-1 py-px rounded text-[9px] font-bold font-mono shrink-0 ${laneBadgeClasses}`}>
                                A{laneIdx + 1}
                              </span>
                              <div className="text-xs font-medium text-[#e6eaf2] truncate">{tr.name}</div>
                            </div>
                            <div className="text-[10px] font-mono text-[#7d869c]">
                              {formatShortTime(tr.duration)} · {tr.volume}%
                            </div>
                          </div>
                        </div>

                        <div className="h-7 rounded bg-[#0d1118] border border-[#1f2533] overflow-hidden px-1">
                          <AudioWaveformCanvas
                            waveform={tr.waveform || []}
                            waveformR={tr.waveformR}
                            widthPx={240}
                            heightPx={26}
                            volume={tr.volume ?? 100}
                            muted={tr.muted}
                            progress={isPlaying ? audioPreviewProgress : undefined}
                            variant="inline"
                            tone={laneTone}
                          />
                        </div>

                        {onOpenAudioEditor && (
                          <button
                            onClick={() => onOpenAudioEditor(tr)}
                            className="w-full py-1.5 rounded bg-[#1b212e] hover:bg-[#232b3b] border border-[#2b3447] text-[#b4cde0] hover:text-white text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                          >
                            <AudioWaveform className="w-3.5 h-3.5" />
                            <span>Edit Waveform & Audio</span>
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Imported Audio Library Files */}
              <div className="space-y-2 pt-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-[#727c94] px-0.5">
                  Imported Audio ({audioMedia.length})
                </div>

                {audioMedia.length === 0 ? (
                  <p className="text-[11px] text-[#727c94] px-1 py-2 leading-relaxed">
                    Imported MP3, WAV, M4A, or voiceover files will automatically land on an open audio layer (A1, A2, A3...).
                  </p>
                ) : (
                  audioMedia.map((asset) => {
                    const isPlaying = audioPreviewId === `lib-${asset.id}`;
                    return (
                      <div
                        key={asset.id}
                        className="p-2 rounded-lg bg-[#151922] hover:bg-[#1a1f2b] border border-[#232938] hover:border-[#3a7ca5]/65 flex items-center gap-2 transition-colors"
                      >
                        <button
                          onClick={() => toggleSidebarAudioPreview(`lib-${asset.id}`, asset.url)}
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                            isPlaying
                              ? "bg-[#256fa8] text-white"
                              : "bg-[#1e2433] hover:bg-[#256fa8] text-[#9cc6e6] hover:text-white"
                          }`}
                        >
                          {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 ml-0.5" />}
                        </button>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-medium text-white truncate">{asset.name}</span>
                            <span className="text-[9px] font-mono text-[#7d869c] shrink-0">
                              {formatShortTime(asset.duration)}
                            </span>
                          </div>
                          <div className="h-4 overflow-hidden">
                            <AudioWaveformCanvas
                              waveform={asset.waveform || []}
                              waveformR={asset.waveformR}
                              widthPx={150}
                              heightPx={16}
                              progress={isPlaying ? audioPreviewProgress : 0}
                              variant="inline"
                              tone="green"
                            />
                          </div>
                        </div>
                        <button
                          onClick={() => onAddAudioAsset(asset)}
                          title="Add to next free audio layer"
                          className="p-1.5 rounded bg-[#1e3d32] hover:bg-[#227a57] text-[#5edba7] hover:text-white transition-colors cursor-pointer shrink-0"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          </>
        )}
      </aside>
    </div>
  );
}
