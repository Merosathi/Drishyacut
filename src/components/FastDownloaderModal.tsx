import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  ClipboardPaste,
  Clock,
  Download,
  DownloadCloud,
  Film,
  History,
  Link2,
  Loader2,
  Music,
  Plus,
  Search,
  Sparkles,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";

type SupportedPlatform =
  | "youtube"
  | "tiktok"
  | "facebook"
  | "instagram"
  | "twitter"
  | "reddit"
  | "direct"
  | "other";

interface ResolvedFormat {
  id: string;
  label: string;
  quality: string;
  ext: string;
  mimeType: string;
  kind: "video" | "audio";
  hasAudio: boolean;
  sizeBytes?: number;
  note?: string;
  downloadPath: string;
}

interface ResolvedMediaInfo {
  platform: SupportedPlatform;
  platformLabel: string;
  sourceUrl: string;
  title: string;
  author?: string;
  thumbnail?: string;
  durationSec?: number;
  formats: ResolvedFormat[];
  warning?: string;
}

interface DownloadHistoryItem {
  id: string;
  url: string;
  title: string;
  platform: SupportedPlatform;
  platformLabel: string;
  thumbnail?: string;
  downloadedAt: number;
}

export interface ImportedDownloadedMedia {
  blob: Blob;
  filename: string;
  mimeType: string;
  kind: "video" | "audio";
  title: string;
  durationSec?: number;
}

interface FastDownloaderModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportToTimeline: (media: ImportedDownloadedMedia) => Promise<void> | void;
}

const HISTORY_KEY = "drishyacut_downloader_history_v1";

const PLATFORMS: Array<{ id: SupportedPlatform; label: string; color: string; bg: string }> = [
  { id: "youtube", label: "YouTube", color: "text-[#ff6b6b]", bg: "bg-[#ff3d3d]/15 border-[#ff3d3d]/35" },
  { id: "tiktok", label: "TikTok", color: "text-[#67e8f9]", bg: "bg-[#22d3ee]/15 border-[#22d3ee]/35" },
  { id: "facebook", label: "Facebook", color: "text-[#60a5fa]", bg: "bg-[#3b82f6]/15 border-[#3b82f6]/35" },
  { id: "instagram", label: "Instagram", color: "text-[#f472b6]", bg: "bg-[#ec4899]/15 border-[#ec4899]/35" },
  { id: "twitter", label: "X", color: "text-[#e2e8f0]", bg: "bg-[#64748b]/20 border-[#64748b]/40" },
  { id: "reddit", label: "Reddit", color: "text-[#fb923c]", bg: "bg-[#f97316]/15 border-[#f97316]/35" },
  { id: "direct", label: "Direct URL", color: "text-[#6ee7b7]", bg: "bg-[#10b981]/15 border-[#10b981]/35" },
];

function detectClientPlatform(raw: string): SupportedPlatform | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;
  if (s.includes("youtube.com") || s.includes("youtu.be")) return "youtube";
  if (s.includes("tiktok.com")) return "tiktok";
  if (s.includes("facebook.com") || s.includes("fb.watch") || s.includes("fb.com")) return "facebook";
  if (s.includes("instagram.com") || s.includes("instagr.am")) return "instagram";
  if (s.includes("x.com/") || s.includes("twitter.com/")) return "twitter";
  if (s.includes("reddit.com") || s.includes("redd.it")) return "reddit";
  if (/\.(mp4|webm|mov|m4v|m4a|mp3|wav|ogg)(\?|$)/i.test(s)) return "direct";
  return null;
}

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return "";
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

function formatDuration(sec?: number): string {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return "";
  const total = Math.round(sec);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${m}:${String(s).padStart(2, "0")}`;
}

function safeThumbnailUrl(url?: string): string | undefined {
  if (!url) return undefined;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}

function loadHistory(): DownloadHistoryItem[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 15) : [];
  } catch {
    return [];
  }
}

export function FastDownloaderModal({
  isOpen,
  onClose,
  onImportToTimeline,
}: FastDownloaderModalProps) {
  const [urlInput, setUrlInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [info, setInfo] = useState<ResolvedMediaInfo | null>(null);
  const [formatTab, setFormatTab] = useState<"all" | "video" | "audio">("all");
  const [activeTransfer, setActiveTransfer] = useState<{
    formatId: string;
    mode: "download" | "import";
    loaded: number;
    total: number;
    speedBps: number;
  } | null>(null);
  const [completedFormatId, setCompletedFormatId] = useState<string | null>(null);
  const [history, setHistory] = useState<DownloadHistoryItem[]>(() => loadHistory());
  const abortRef = useRef<AbortController | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 60);
    }
    return () => {
      abortRef.current?.abort();
    };
  }, [isOpen]);

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 15)));
    } catch {
      // ignore storage quota errors
    }
  }, [history]);

  const detectedPlatform = useMemo(() => detectClientPlatform(urlInput), [urlInput]);

  const visibleFormats = useMemo(() => {
    if (!info) return [];
    if (formatTab === "all") return info.formats;
    return info.formats.filter((f) => f.kind === formatTab);
  }, [info, formatTab]);

  if (!isOpen) return null;

  const pushHistory = (resolved: ResolvedMediaInfo) => {
    setHistory((prev) => {
      const filtered = prev.filter((item) => item.url !== resolved.sourceUrl);
      const entry: DownloadHistoryItem = {
        id: `${Date.now()}`,
        url: resolved.sourceUrl,
        title: resolved.title,
        platform: resolved.platform,
        platformLabel: resolved.platformLabel,
        thumbnail: safeThumbnailUrl(resolved.thumbnail),
        downloadedAt: Date.now(),
      };
      return [entry, ...filtered].slice(0, 15);
    });
  };

  const handleInspect = async (overrideUrl?: string) => {
    const target = (overrideUrl ?? urlInput).trim();
    if (!target) {
      setErrorMsg("Please paste a YouTube, Facebook, TikTok, Instagram, X, or direct video link.");
      return;
    }
    if (overrideUrl) setUrlInput(overrideUrl);

    setLoading(true);
    setErrorMsg(null);
    setCompletedFormatId(null);
    setFormatTab("all");

    try {
      const res = await fetch("/api/downloader/inspect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target }),
      });
      const data = await res.json();
      if (!res.ok) {
        setInfo(null);
        setErrorMsg(data?.error || "Could not analyze this link. Please check the URL.");
        return;
      }
      setInfo(data as ResolvedMediaInfo);
      pushHistory(data as ResolvedMediaInfo);
    } catch {
      setInfo(null);
      setErrorMsg("Network error while connecting to the downloader service.");
    } finally {
      setLoading(false);
    }
  };

  const handlePaste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text && text.trim()) {
        setUrlInput(text.trim());
        setErrorMsg(null);
      }
    } catch {
      inputRef.current?.focus();
    }
  };

  const streamFormatToBlob = async (fmt: ResolvedFormat, mode: "download" | "import"): Promise<Blob | null> => {
    if (activeTransfer) return null;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const startWall = performance.now();
    setCompletedFormatId(null);
    setErrorMsg(null);
    setActiveTransfer({
      formatId: fmt.id,
      mode,
      loaded: 0,
      total: fmt.sizeBytes || 0,
      speedBps: 0,
    });

    try {
      const res = await fetch(fmt.downloadPath, { signal: controller.signal });
      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        throw new Error(errJson?.error || `Download failed (HTTP ${res.status}).`);
      }

      const contentLen = Number(res.headers.get("content-length") || fmt.sizeBytes || 0);
      if (!res.body) {
        const fullBlob = await res.blob();
        setCompletedFormatId(fmt.id);
        return fullBlob;
      }

      const reader = res.body.getReader();
      const chunks: BlobPart[] = [];
      let loaded = 0;
      let lastUpdate = 0;

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        chunks.push(value);
        loaded += value.byteLength;
        const now = performance.now();
        if (now - lastUpdate > 90) {
          lastUpdate = now;
          const elapsed = Math.max(0.1, (now - startWall) / 1000);
          setActiveTransfer({
            formatId: fmt.id,
            mode,
            loaded,
            total: Math.max(contentLen, loaded),
            speedBps: loaded / elapsed,
          });
        }
      }

      const blob = new Blob(chunks, {
        type: res.headers.get("content-type")?.split(";")[0] || fmt.mimeType,
      });
      setCompletedFormatId(fmt.id);
      return blob;
    } catch (err: unknown) {
      if ((err as { name?: string })?.name !== "AbortError") {
        setErrorMsg(err instanceof Error ? err.message : "Download failed. Please try again.");
      }
      return null;
    } finally {
      setActiveTransfer(null);
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const handleDownloadFile = async (fmt: ResolvedFormat) => {
    const blob = await streamFormatToBlob(fmt, "download");
    if (!blob || !info) return;
    const cleanBase = info.title.replace(/[<>:"/\\|?*\x00-\x1f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 72) || "video";
    const filename = `${cleanBase}_${fmt.quality}.${fmt.ext}`;
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 15_000);
  };

  const handleImportFormat = async (fmt: ResolvedFormat) => {
    const blob = await streamFormatToBlob(fmt, "import");
    if (!blob || !info) return;
    const cleanBase = info.title.replace(/[<>:"/\\|?*\x00-\x1f]/g, " ").replace(/\s+/g, " ").trim().slice(0, 72) || "video";
    await onImportToTimeline({
      blob,
      filename: `${cleanBase}.${fmt.ext}`,
      mimeType: blob.type || fmt.mimeType,
      kind: fmt.kind,
      title: info.title,
      durationSec: info.durationSec,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] rounded-2xl bg-[#111319] border border-[#2a3142] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#232734] flex items-center justify-between gap-3 shrink-0 bg-[#0d1016]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#3ea6ff]/25 to-[#e85d35]/25 border border-[#3ea6ff]/40 flex items-center justify-center shrink-0">
              <DownloadCloud className="w-5 h-5 text-[#69bfff]" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-bold text-white truncate">Fast Media Downloader</h2>
                <span className="px-1.5 py-0.5 rounded bg-[#182838] border border-[#2f5273] text-[9.5px] font-semibold text-[#7cc4ff]">
                  HD &amp; Audio
                </span>
              </div>
              <p className="text-[11px] text-[#858fa6] truncate">
                Download directly to PC or send straight into DrishyaCut timeline
              </p>
            </div>
          </div>
          <button
            onClick={() => {
              abortRef.current?.abort();
              onClose();
            }}
            className="p-1.5 rounded-lg text-[#8c95ac] hover:text-white hover:bg-[#1e2330] cursor-pointer"
            title="Close Downloader"
          >
            <X className="w-4.5 h-4.5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Supported Platform Badges */}
          <div className="flex flex-wrap items-center gap-1.5">
            {PLATFORMS.map((p) => {
              const isMatched = detectedPlatform === p.id || info?.platform === p.id;
              return (
                <span
                  key={p.id}
                  className={`px-2 py-0.5 rounded-md border text-[10.5px] font-medium transition-all ${
                    isMatched
                      ? `${p.bg} ${p.color} ring-1 ring-white/25`
                      : "bg-[#151821] border-[#252a38] text-[#7e879e]"
                  }`}
                >
                  {p.label}
                </span>
              );
            })}
          </div>

          {/* URL Input Bar */}
          <div className="flex items-center gap-2">
            <div className="flex-1 flex items-center gap-2 bg-[#0a0c11] border border-[#2b3244] focus-within:border-[#3ea6ff] rounded-xl px-3 py-2.5 transition-colors">
              <Link2 className="w-4 h-4 text-[#6d7894] shrink-0" />
              <input
                ref={inputRef}
                type="url"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter") handleInspect();
                }}
                placeholder="Paste YouTube, TikTok, Facebook, Instagram, X, Reddit, or direct .mp4 link..."
                className="flex-1 bg-transparent text-xs sm:text-sm text-white placeholder-[#59627a] outline-none min-w-0"
              />
              {urlInput && (
                <button
                  onClick={() => {
                    setUrlInput("");
                    setInfo(null);
                    setErrorMsg(null);
                  }}
                  className="text-[#6d7894] hover:text-white cursor-pointer"
                  title="Clear link"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                onClick={handlePaste}
                className="flex items-center gap-1 px-2 py-1 rounded-md bg-[#181d28] hover:bg-[#232a3a] border border-[#2c3448] text-[11px] font-medium text-[#cbd5e1] cursor-pointer shrink-0"
                title="Paste from clipboard"
              >
                <ClipboardPaste className="w-3 h-3" />
                <span className="hidden sm:inline">Paste</span>
              </button>
            </div>

            <button
              onClick={() => handleInspect()}
              disabled={loading || !urlInput.trim()}
              className="px-4 py-2.5 rounded-xl bg-[#e85d35] hover:bg-[#f26c44] disabled:opacity-45 disabled:cursor-not-allowed text-white text-xs sm:text-sm font-semibold flex items-center gap-2 cursor-pointer shrink-0 transition-colors"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
              <span>{loading ? "Fetching..." : "Fetch"}</span>
            </button>
          </div>

          {/* Error Banner */}
          {errorMsg && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#2a1518] border border-[#6e2c33] flex items-start gap-2.5 text-xs text-[#ffb4bc]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#ff6b7a]" />
              <span className="leading-relaxed">{errorMsg}</span>
            </div>
          )}

          {/* Resolved Media Preview & Format Picker */}
          {info && (
            <div className="rounded-xl bg-[#0c0f16] border border-[#252c3d] overflow-hidden">
              {/* Top Media Card */}
              <div className="p-3.5 flex flex-col sm:flex-row gap-3.5 border-b border-[#1d2331]">
                <div className="w-full sm:w-44 h-28 rounded-lg overflow-hidden bg-[#06080c] border border-[#232a3b] shrink-0 relative flex items-center justify-center">
                  {safeThumbnailUrl(info.thumbnail) ? (
                    <img
                      src={safeThumbnailUrl(info.thumbnail)}
                      alt={info.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Film className="w-8 h-8 text-[#384158]" />
                  )}
                  {info.durationSec && info.durationSec > 0 && (
                    <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/80 text-[10px] font-mono text-white">
                      {formatDuration(info.durationSec)}
                    </span>
                  )}
                </div>

                <div className="flex-1 min-w-0 flex flex-col justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="px-1.5 py-0.5 rounded bg-[#182838] text-[9.5px] font-semibold text-[#7cc4ff]">
                        {info.platformLabel}
                      </span>
                      {info.author && (
                        <span className="text-[11px] text-[#8b95ad] truncate">
                          {info.author}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-semibold text-white line-clamp-2 leading-snug">
                      {info.title}
                    </h3>
                  </div>

                  {/* Format Filter Tabs */}
                  {info.formats.length > 0 && (
                    <div className="flex items-center gap-1.5">
                      {(["all", "video", "audio"] as const).map((t) => {
                        const count =
                          t === "all"
                            ? info.formats.length
                            : info.formats.filter((f) => f.kind === t).length;
                        if (t !== "all" && count === 0) return null;
                        return (
                          <button
                            key={t}
                            onClick={() => setFormatTab(t)}
                            className={`px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                              formatTab === t
                                ? "bg-[#25364a] text-white border border-[#3ea6ff]/50"
                                : "bg-[#151a24] text-[#8a94ac] hover:text-white border border-transparent"
                            }`}
                          >
                            {t === "all" ? `All (${count})` : t === "video" ? `Video (${count})` : `Audio (${count})`}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Warning Note (if platform blocked direct streams) */}
              {info.warning && (
                <div className="px-3.5 py-2.5 bg-[#241e12] border-b border-[#4d3f22] text-[11.5px] text-[#f6d086] flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#f0b44b]" />
                  <span>{info.warning}</span>
                </div>
              )}

              {/* Formats List */}
              {visibleFormats.length > 0 && (
                <div className="divide-y divide-[#1a202d]">
                  {visibleFormats.map((fmt) => {
                    const isBusy = activeTransfer?.formatId === fmt.id;
                    const isDone = completedFormatId === fmt.id;
                    const pct =
                      isBusy && activeTransfer.total > 0
                        ? Math.min(99, Math.round((activeTransfer.loaded / activeTransfer.total) * 100))
                        : 0;

                    return (
                      <div key={fmt.id} className="px-3.5 py-2.5 hover:bg-[#131823] transition-colors">
                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                                fmt.kind === "audio"
                                  ? "bg-[#2a223d] text-[#c4b5fd]"
                                  : "bg-[#182838] text-[#7cc4ff]"
                              }`}
                            >
                              {fmt.kind === "audio" ? (
                                <Music className="w-4 h-4" />
                              ) : (
                                <Film className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-semibold text-white">
                                  {fmt.label}
                                </span>
                                <span className="px-1.5 py-[1px] rounded bg-[#1d2332] text-[9.5px] font-mono uppercase text-[#9eb0c9]">
                                  {fmt.ext}
                                </span>
                                {fmt.kind === "video" && (
                                  <span
                                    className="inline-flex items-center gap-0.5 text-[9.5px] text-[#8b95ad]"
                                    title={fmt.hasAudio ? "Includes audio" : "Video stream only"}
                                  >
                                    {fmt.hasAudio ? (
                                      <Volume2 className="w-3 h-3 text-[#6ee7b7]" />
                                    ) : (
                                      <VolumeX className="w-3 h-3 text-[#fca5a5]" />
                                    )}
                                  </span>
                                )}
                                {fmt.note && (
                                  <span className="text-[10px] text-[#6ee7b7] flex items-center gap-0.5">
                                    <Sparkles className="w-2.5 h-2.5" />
                                    {fmt.note}
                                  </span>
                                )}
                              </div>
                              {fmt.sizeBytes && (
                                <div className="text-[10.5px] font-mono text-[#7c87a1]">
                                  Est. {formatBytes(fmt.sizeBytes)}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              disabled={Boolean(activeTransfer)}
                              onClick={() => handleImportFormat(fmt)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#1c2838] hover:bg-[#273a52] border border-[#325175] text-[11px] font-medium text-[#cbe4ff] disabled:opacity-40 cursor-pointer flex items-center gap-1 transition-colors"
                              title="Download & drop straight into DrishyaCut timeline"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Timeline</span>
                            </button>

                            <button
                              type="button"
                              disabled={Boolean(activeTransfer)}
                              onClick={() => handleDownloadFile(fmt)}
                              className="px-3 py-1.5 rounded-lg bg-[#e85d35] hover:bg-[#f26c44] text-white text-[11px] font-semibold disabled:opacity-45 cursor-pointer flex items-center gap-1.5 transition-colors"
                            >
                              {isDone ? (
                                <Check className="w-3.5 h-3.5" />
                              ) : isBusy ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Download className="w-3.5 h-3.5" />
                              )}
                              <span>{isDone ? "Saved" : isBusy ? "Saving..." : "Download"}</span>
                            </button>
                          </div>
                        </div>

                        {/* Live Download Speed & Progress Bar */}
                        {isBusy && (
                          <div className="mt-2 space-y-1">
                            <div className="h-1.5 rounded-full bg-[#1a2230] overflow-hidden">
                              <div
                                className="h-full bg-gradient-to-r from-[#3ea6ff] to-[#38d39f] transition-all duration-100"
                                style={{ width: `${activeTransfer.total > 0 ? Math.max(4, pct) : 40}%` }}
                              />
                            </div>
                            <div className="flex items-center justify-between text-[10px] font-mono text-[#8fb4d9]">
                              <span>
                                {formatBytes(activeTransfer.loaded)}
                                {activeTransfer.total > 0 ? ` / ${formatBytes(activeTransfer.total)}` : ""}
                                {activeTransfer.total > 0 ? ` (${pct}%)` : ""}
                              </span>
                              <div className="flex items-center gap-2">
                                <span>{formatBytes(activeTransfer.speedBps)}/s</span>
                                <button
                                  type="button"
                                  onClick={() => abortRef.current?.abort()}
                                  className="text-red-400 hover:underline cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* Recent History */}
          {history.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between px-0.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#7a849c]">
                  <History className="w-3.5 h-3.5" />
                  <span>Recent Links</span>
                </div>
                <button
                  onClick={() => setHistory([])}
                  className="text-[10.5px] text-[#7a849c] hover:text-red-400 flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {history.slice(0, 6).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    onClick={() => handleInspect(h.url)}
                    className="p-2 rounded-lg bg-[#0d1016] hover:bg-[#171c27] border border-[#202636] flex items-center gap-2.5 text-left cursor-pointer transition-colors min-w-0"
                  >
                    <div className="w-11 h-7 rounded overflow-hidden bg-[#161b26] shrink-0 flex items-center justify-center">
                      {safeThumbnailUrl(h.thumbnail) ? (
                        <img
                          src={safeThumbnailUrl(h.thumbnail)}
                          alt=""
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Film className="w-3.5 h-3.5 text-[#49536d]" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-[11px] font-medium text-[#dde3f0] truncate">
                        {h.title}
                      </div>
                      <div className="flex items-center gap-1.5 text-[9.5px] text-[#707b94]">
                        <span>{h.platformLabel}</span>
                        <span>·</span>
                        <Clock className="w-2.5 h-2.5" />
                        <span>{new Date(h.downloadedAt).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
