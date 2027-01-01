import { useMemo, useRef, useState } from "react";
import {
  Clock,
  Download,
  Film,
  History,
  Image as ImageIcon,
  Layers,
  Music2,
  Newspaper,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Search,
  Star,
  Trash2,
  Type,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import {
  AudioLibraryItem,
  ImageTemplate,
  NewsroomGraphicKind,
  ProjectSnapshot,
  TextLibraryPreset,
  VideoTemplateDef,
} from "../../types/studio";
import {
  IMAGE_TEMPLATE_CATEGORIES,
  IMAGE_TEMPLATES,
} from "../../data/studio/imageTemplates";
import {
  VIDEO_TEMPLATE_CATEGORIES,
  VIDEO_TEMPLATES,
} from "../../data/studio/videoTemplates";
import {
  TEXT_LIBRARY_CATEGORIES,
  TEXT_LIBRARY_PRESETS,
} from "../../data/studio/textLibrary";
import {
  AUDIO_LIBRARY_CATEGORIES,
  AUDIO_LIBRARY_ITEMS,
} from "../../data/studio/audioLibrary";
import {
  NEWSROOM_DOC_PRESETS,
  renderNewsroomGraphicToDataUrl,
} from "../../data/studio/lutsAndNewsroom";
import { synthesizeAudioLibraryItem } from "../../utils/proceduralAudio";
import { generateDeterministicWaveform } from "../../utils/time";
import { AudioWaveformCanvas } from "../AudioWaveformCanvas";
import { GraphicDesignEditor } from "./GraphicDesignEditor";

export type HubTab = "images" | "videos" | "text" | "newsroom" | "audio" | "history";

interface CreativeHubModalProps {
  initialTab?: HubTab;
  onClose: () => void;
  onApplyVideoTemplate: (tpl: VideoTemplateDef, mode: "replace" | "append") => void;
  onAddTextPreset: (preset: TextLibraryPreset) => void;
  onInsertGraphicToTimeline: (dataUrl: string, name: string, asLayer: boolean) => void;
  onAddAudioLibraryCue: (item: AudioLibraryItem, url: string, waveform: number[], waveformR: number[]) => void;
  snapshots: ProjectSnapshot[];
  onSaveSnapshot: (label: string) => void;
  onRestoreSnapshot: (snap: ProjectSnapshot) => void;
  onDeleteSnapshot: (id: string) => void;
}

const FAV_KEY = "drishyacut_favorites_v1";
const CUSTOM_TPL_KEY = "drishyacut_custom_img_tpl_v1";

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function CreativeHubModal({
  initialTab = "images",
  onClose,
  onApplyVideoTemplate,
  onAddTextPreset,
  onInsertGraphicToTimeline,
  onAddAudioLibraryCue,
  snapshots,
  onSaveSnapshot,
  onRestoreSnapshot,
  onDeleteSnapshot,
}: CreativeHubModalProps) {
  const [tab, setTab] = useState<HubTab>(initialTab);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("All");
  const [onlyFavs, setOnlyFavs] = useState(false);

  const [favorites, setFavorites] = useState<string[]>(() => loadJson(FAV_KEY, []));
  const [customTemplates, setCustomTemplates] = useState<ImageTemplate[]>(() =>
    loadJson(CUSTOM_TPL_KEY, [])
  );
  const [editingTemplate, setEditingTemplate] = useState<ImageTemplate | null>(null);

  // Audio preview state
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [playingItem, setPlayingItem] = useState<AudioLibraryItem | null>(null);
  const [audioProgress, setAudioProgress] = useState(0);
  const [audioCurSec, setAudioCurSec] = useState(0);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);

  // Newsroom & Investigative builder state
  const [newsKind, setNewsKind] = useState<NewsroomGraphicKind>("breaking-banner");
  const activeNewsPreset = NEWSROOM_DOC_PRESETS.find((p) => p.kind === newsKind) || NEWSROOM_DOC_PRESETS[0];
  const [newsHeading, setNewsHeading] = useState(activeNewsPreset.defaultHeading);
  const [newsSub, setNewsSub] = useState(activeNewsPreset.defaultSubheading);
  const [newsDetail, setNewsDetail] = useState(activeNewsPreset.defaultDetail);
  const [newsAccent, setNewsAccent] = useState(activeNewsPreset.accentColor);

  const [snapLabel, setSnapLabel] = useState("");
  const jsonInputRef = useRef<HTMLInputElement | null>(null);

  const newsPreviewUrl = useMemo(
    () => renderNewsroomGraphicToDataUrl(newsKind, newsHeading, newsSub, newsDetail, newsAccent),
    [newsKind, newsHeading, newsSub, newsDetail, newsAccent]
  );

  const toggleFav = (id: string) => {
    setFavorites((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      try { localStorage.setItem(FAV_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const saveCustomTemplate = (tpl: ImageTemplate) => {
    setCustomTemplates((prev) => {
      const next = [tpl, ...prev];
      try { localStorage.setItem(CUSTOM_TPL_KEY, JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  };

  const allImageTemplates = useMemo(
    () => [...customTemplates, ...IMAGE_TEMPLATES],
    [customTemplates]
  );

  const filteredImages = useMemo(() => {
    const q = query.trim().toLowerCase();
    return allImageTemplates.filter((t) => {
      if (onlyFavs && !favorites.includes(t.id)) return false;
      if (category !== "All" && t.category !== category) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.tags.some((tg) => tg.includes(q))
      );
    });
  }, [allImageTemplates, category, favorites, onlyFavs, query]);

  const filteredVideos = useMemo(() => {
    const q = query.trim().toLowerCase();
    return VIDEO_TEMPLATES.filter((t) => {
      if (onlyFavs && !favorites.includes(t.id)) return false;
      if (category !== "All" && t.category !== category) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.description.toLowerCase().includes(q)
      );
    });
  }, [category, favorites, onlyFavs, query]);

  const filteredTexts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return TEXT_LIBRARY_PRESETS.filter((t) => {
      if (onlyFavs && !favorites.includes(t.id)) return false;
      if (category !== "All" && t.category !== category) return false;
      if (!q) return true;
      return (
        t.name.toLowerCase().includes(q) ||
        t.category.toLowerCase().includes(q) ||
        t.sampleText.toLowerCase().includes(q)
      );
    });
  }, [category, favorites, onlyFavs, query]);

  const filteredAudio = useMemo(() => {
    const q = query.trim().toLowerCase();
    return AUDIO_LIBRARY_ITEMS.filter((a) => {
      if (onlyFavs && !favorites.includes(a.id)) return false;
      if (category !== "All" && a.category !== category) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q) ||
        a.mood.toLowerCase().includes(q)
      );
    });
  }, [category, favorites, onlyFavs, query]);

  const switchTab = (next: HubTab) => {
    setTab(next);
    setCategory("All");
    setQuery("");
  };

  const handleTogglePlayAudio = async (item: AudioLibraryItem) => {
    if (playingId === item.id) {
      audioElRef.current?.pause();
      setPlayingId(null);
      return;
    }
    setLoadingAudioId(item.id);
    try {
      const synth = await synthesizeAudioLibraryItem(item);
      if (audioElRef.current) {
        audioElRef.current.pause();
      }
      const audio = new Audio(synth.url);
      audioElRef.current = audio;
      setPlayingItem(item);
      setAudioProgress(0);
      setAudioCurSec(0);
      audio.ontimeupdate = () => {
        if (audio.duration > 0) {
          setAudioCurSec(audio.currentTime);
          setAudioProgress(audio.currentTime / audio.duration);
        }
      };
      audio.onended = () => {
        setPlayingId(null);
        setAudioProgress(0);
        setAudioCurSec(0);
      };
      await audio.play();
      setPlayingId(item.id);
    } finally {
      setLoadingAudioId(null);
    }
  };

  const handleAddAudio = async (item: AudioLibraryItem) => {
    setLoadingAudioId(item.id);
    try {
      const synth = await synthesizeAudioLibraryItem(item);
      onAddAudioLibraryCue(item, synth.url, synth.waveform, synth.waveformR);
    } finally {
      setLoadingAudioId(null);
    }
  };

  const handleImportTemplateJson = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || "")) as ImageTemplate;
        if (parsed && Array.isArray(parsed.layers)) {
          const tpl = { ...parsed, id: `imported-${Date.now()}`, isCustom: true };
          saveCustomTemplate(tpl);
          setEditingTemplate(tpl);
        }
      } catch {
        // ignore invalid json
      }
    };
    reader.readAsText(file);
  };

  const exportTemplatesJson = () => {
    const blob = new Blob([JSON.stringify(customTemplates, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "drishyacut_custom_templates.json";
    a.click();
  };

  if (editingTemplate) {
    return (
      <GraphicDesignEditor
        template={editingTemplate}
        onClose={() => setEditingTemplate(null)}
        onSendToTimeline={(url, name, asLayer) => {
          onInsertGraphicToTimeline(url, name, asLayer);
        }}
        onSaveCustomTemplate={saveCustomTemplate}
        isFavorite={favorites.includes(editingTemplate.id)}
        onToggleFavorite={toggleFav}
      />
    );
  }

  const tabs: Array<{ id: HubTab; label: string; count?: number; icon: typeof ImageIcon }> = [
    { id: "images", label: "Image Designs", count: allImageTemplates.length, icon: ImageIcon },
    { id: "videos", label: "Video Templates", count: VIDEO_TEMPLATES.length, icon: Film },
    { id: "text", label: "Text Styles", count: TEXT_LIBRARY_PRESETS.length, icon: Type },
    { id: "newsroom", label: "Newsroom & Doc", count: NEWSROOM_DOC_PRESETS.length, icon: Newspaper },
    { id: "audio", label: "Audio & SFX", count: AUDIO_LIBRARY_ITEMS.length, icon: Music2 },
    { id: "history", label: "Snapshots", count: snapshots.length, icon: History },
  ];

  const categories =
    tab === "images"
      ? IMAGE_TEMPLATE_CATEGORIES
      : tab === "videos"
      ? VIDEO_TEMPLATE_CATEGORIES
      : tab === "text"
      ? TEXT_LIBRARY_CATEGORIES
      : tab === "audio"
      ? AUDIO_LIBRARY_CATEGORIES
      : [];

  return (
    <div className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5">
      <div className="w-full max-w-[1380px] h-[90vh] rounded-xl bg-[#111319] border border-[#2a2f3e] shadow-2xl flex flex-col overflow-hidden text-[#e6e8f0]">
        {/* Header */}
        <div className="h-14 shrink-0 px-5 border-b border-[#232734] flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <Layers className="w-4 h-4 text-[#e85d35] shrink-0" />
            <h2 className="text-sm font-bold text-white whitespace-nowrap">
              DrishyaCut Creative Studio
            </h2>
            <span className="hidden md:inline text-[11px] text-[#7e8599] font-mono whitespace-nowrap">
              {allImageTemplates.length} images · {VIDEO_TEMPLATES.length} videos · {TEXT_LIBRARY_PRESETS.length} texts · {AUDIO_LIBRARY_ITEMS.length} audio
            </span>
          </div>
          <button
            onClick={() => {
              audioElRef.current?.pause();
              onClose();
            }}
            className="p-1.5 rounded-lg text-[#9ea5b8] hover:text-white hover:bg-[#1e222e] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-4 border-b border-[#232734] flex items-center gap-1 overflow-x-auto bg-[#0e1015] shrink-0">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => switchTab(t.id)}
                className={`flex items-center gap-1.5 px-3 py-2.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors cursor-pointer ${
                  active
                    ? "border-[#e85d35] text-white"
                    : "border-transparent text-[#8a91a6] hover:text-[#e6e8f0]"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
                {typeof t.count === "number" && (
                  <span className="text-[10px] font-mono text-[#7e8599]">{t.count}</span>
                )}
              </button>
            );
          })}
        </div>

        {/* Filter Bar */}
        {tab !== "newsroom" && tab !== "history" && (
          <div className="px-4 py-2.5 border-b border-[#232734] flex flex-wrap items-center gap-2 shrink-0 bg-[#111319]">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search className="w-3.5 h-3.5 text-[#7e8599] absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Search ${tab}...`}
                className="w-full bg-[#0b0c10] border border-[#2a2f3e] focus:border-[#38bdf8] rounded-md pl-8 pr-3 py-1.5 text-xs text-white outline-none"
              />
            </div>

            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="bg-[#0b0c10] border border-[#2a2f3e] rounded-md px-2.5 py-1.5 text-xs text-[#e6e8f0] outline-none"
            >
              <option value="All">All Categories</option>
              {categories.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <button
              onClick={() => setOnlyFavs((f) => !f)}
              className={`flex items-center gap-1 px-2.5 py-1.5 rounded-md text-xs font-medium border cursor-pointer whitespace-nowrap ${
                onlyFavs
                  ? "bg-[#facc15]/15 border-[#facc15]/60 text-[#facc15]"
                  : "bg-[#181b23] border-[#2a2f3e] text-[#9ea5b8] hover:text-white"
              }`}
            >
              <Star className="w-3.5 h-3.5" fill={onlyFavs ? "#facc15" : "none"} />
              Favorites
            </button>

            {tab === "images" && (
              <div className="ml-auto flex items-center gap-1.5">
                <button
                  onClick={() =>
                    setEditingTemplate({
                      id: `blank-${Date.now()}`,
                      name: "Untitled Design",
                      category: "YouTube Thumbnail",
                      aspectRatio: "16:9",
                      width: 1280,
                      height: 720,
                      bgColor: "#0f172a",
                      bgGradientTo: "#1e293b",
                      accentColor: "#e85d35",
                      tags: ["custom"],
                      layers: [
                        {
                          id: `l-init-${Date.now()}`,
                          name: "Headline",
                          kind: "text",
                          x: 0.5,
                          y: 0.5,
                          w: 0.75,
                          h: 0.2,
                          rotation: 0,
                          opacity: 100,
                          visible: true,
                          locked: false,
                          blendMode: "source-over",
                          text: "YOUR HEADLINE HERE",
                          fontSize: 64,
                          fontWeight: 800,
                          color: "#ffffff",
                          align: "center",
                          shadow: true,
                        },
                      ],
                    })
                  }
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#e85d35] hover:bg-[#f26c44] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Blank Canvas
                </button>
                <button
                  onClick={() => jsonInputRef.current?.click()}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#181b23] hover:bg-[#232836] border border-[#2a2f3e] text-xs cursor-pointer whitespace-nowrap"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import JSON
                </button>
                {customTemplates.length > 0 && (
                  <button
                    onClick={exportTemplatesJson}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#181b23] hover:bg-[#232836] border border-[#2a2f3e] text-xs cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Export
                  </button>
                )}
                <input
                  ref={jsonInputRef}
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleImportTemplateJson(e.target.files[0])}
                />
              </div>
            )}
          </div>
        )}

        {/* Content Body */}
        <div className="flex-1 min-h-0 overflow-y-auto p-4">
          {/* IMAGE TEMPLATES */}
          {tab === "images" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {filteredImages.map((tpl) => {
                const isFav = favorites.includes(tpl.id);
                const headline = tpl.layers.find((l) => l.kind === "text")?.text || tpl.name;
                const badge = tpl.layers.find((l) => l.kind === "badge")?.text || tpl.category;
                const imgLayer = tpl.layers.find((l) => l.kind === "image" && l.src);
                return (
                  <div
                    key={tpl.id}
                    className="group rounded-lg bg-[#161922] border border-[#252a38] hover:border-[#38bdf8]/60 overflow-hidden flex flex-col transition-colors"
                  >
                    <button
                      onClick={() => setEditingTemplate(tpl)}
                      className="relative aspect-video w-full overflow-hidden text-left cursor-pointer"
                      style={{
                        background: tpl.bgGradientTo
                          ? `linear-gradient(135deg, ${tpl.bgColor}, ${tpl.bgGradientTo})`
                          : tpl.bgColor,
                      }}
                    >
                      {imgLayer?.src && (
                        <img
                          src={imgLayer.src}
                          alt={tpl.name}
                          className="absolute inset-0 w-full h-full object-cover opacity-55 group-hover:scale-105 transition-transform duration-300"
                        />
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-3 flex flex-col justify-between">
                        <span
                          className="self-start px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider"
                          style={{
                            background: tpl.accentColor,
                            color: tpl.accentColor === "#facc15" || tpl.accentColor === "#f5d08a" ? "#0b0c10" : "#ffffff",
                          }}
                        >
                          {badge}
                        </span>
                        <div className="text-sm font-extrabold text-white leading-tight line-clamp-2 drop-shadow">
                          {headline}
                        </div>
                      </div>
                    </button>
                    <div className="px-3 py-2 flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[#e6e8f0] truncate">{tpl.name}</div>
                        <div className="text-[10px] text-[#7e8599] font-mono">
                          {tpl.category} · {tpl.aspectRatio}
                        </div>
                      </div>
                      <button
                        onClick={() => toggleFav(tpl.id)}
                        className="p-1 text-[#7e8599] hover:text-[#facc15] cursor-pointer shrink-0"
                      >
                        <Star className="w-3.5 h-3.5" fill={isFav ? "#facc15" : "none"} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* VIDEO TEMPLATES */}
          {tab === "videos" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
              {filteredVideos.map((tpl) => {
                const isFav = favorites.includes(tpl.id);
                return (
                  <div
                    key={tpl.id}
                    className="rounded-lg bg-[#161922] border border-[#252a38] hover:border-[#e85d35]/60 overflow-hidden flex flex-col"
                  >
                    <div className="relative aspect-video overflow-hidden">
                      <img src={tpl.previewImageUrl} alt={tpl.name} className="w-full h-full object-cover" />
                      <div
                        className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent p-3 flex flex-col justify-between"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] font-mono text-white/90 bg-black/60 px-1.5 py-0.5 rounded">
                            {tpl.aspectRatio} · {tpl.duration}s
                          </span>
                          <button
                            onClick={() => toggleFav(tpl.id)}
                            className="p-1 text-white/70 hover:text-[#facc15] cursor-pointer"
                          >
                            <Star className="w-3.5 h-3.5" fill={isFav ? "#facc15" : "none"} />
                          </button>
                        </div>
                        <div>
                          <div className="text-xs font-bold text-white">{tpl.name}</div>
                          <div className="text-[10px] text-[#cbd5e1]">{tpl.category}</div>
                        </div>
                      </div>
                    </div>
                    <div className="p-2.5 flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          onApplyVideoTemplate(tpl, "replace");
                          onClose();
                        }}
                        className="flex-1 py-1.5 rounded bg-[#e85d35] hover:bg-[#f26c44] text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Load Timeline
                      </button>
                      <button
                        onClick={() => {
                          onApplyVideoTemplate(tpl, "append");
                          onClose();
                        }}
                        className="px-2.5 py-1.5 rounded bg-[#1d222e] hover:bg-[#2a3142] text-[#e6e8f0] text-[11px] font-medium cursor-pointer"
                      >
                        Append
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* TEXT STYLES */}
          {tab === "text" && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredTexts.map((preset) => {
                const isFav = favorites.includes(preset.id);
                const textStyle: React.CSSProperties = {
                  color: preset.color,
                  fontFamily: preset.fontFamily,
                  textShadow:
                    preset.textEffect === "neon" || preset.textEffect === "glow"
                      ? `0 0 14px ${preset.accentColor}`
                      : preset.textEffect === "3d"
                      ? `2px 2px 0 ${preset.accentColor}, 4px 4px 0 rgba(0,0,0,0.6)`
                      : preset.textEffect === "fire"
                      ? `0 0 12px #f97316, 0 -2px 6px #fef08a`
                      : preset.shadow
                      ? "0 2px 8px rgba(0,0,0,0.8)"
                      : undefined,
                };
                return (
                  <div
                    key={preset.id}
                    className="rounded-lg bg-[#161922] border border-[#252a38] hover:border-[#d4a24c]/60 p-3 flex flex-col gap-2.5"
                  >
                    <div
                      className="h-20 rounded-md flex flex-col items-center justify-center px-3 text-center overflow-hidden border border-white/5"
                      style={{
                        background:
                          preset.bgOpacity > 10
                            ? preset.bgColor
                            : "linear-gradient(135deg, #181c26, #0b0c10)",
                      }}
                    >
                      <span className="text-base font-extrabold truncate max-w-full" style={textStyle}>
                        {preset.sampleText}
                      </span>
                      {preset.sampleSubtitle && (
                        <span className="text-[10px] text-[#cbd5e1]/80 mt-0.5 truncate max-w-full">
                          {preset.sampleSubtitle}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{preset.name}</div>
                        <div className="text-[10px] text-[#7e8599] font-mono">
                          {preset.category} · {preset.textEffect}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => toggleFav(preset.id)}
                          className="p-1 text-[#7e8599] hover:text-[#facc15] cursor-pointer"
                        >
                          <Star className="w-3.5 h-3.5" fill={isFav ? "#facc15" : "none"} />
                        </button>
                        <button
                          onClick={() => {
                            onAddTextPreset(preset);
                            onClose();
                          }}
                          className="px-2.5 py-1 rounded bg-[#d4a24c] hover:bg-[#e5b865] text-[#0b0c10] text-[11px] font-bold cursor-pointer"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* NEWSROOM & INVESTIGATIVE DOCUMENTARY BUILDER */}
          {tab === "newsroom" && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 h-full">
              <div className="lg:col-span-4 space-y-2 overflow-y-auto pr-1">
                {NEWSROOM_DOC_PRESETS.map((p) => (
                  <button
                    key={p.kind}
                    onClick={() => {
                      setNewsKind(p.kind);
                      setNewsHeading(p.defaultHeading);
                      setNewsSub(p.defaultSubheading);
                      setNewsDetail(p.defaultDetail);
                      setNewsAccent(p.accentColor);
                    }}
                    className={`w-full text-left p-2.5 rounded-lg border transition-colors cursor-pointer ${
                      newsKind === p.kind
                        ? "bg-[#e85d35]/15 border-[#e85d35]/60 text-white"
                        : "bg-[#161922] border-[#252a38] hover:border-[#343a4d] text-[#c0c5d4]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{p.title}</span>
                      <span className="text-[9px] font-mono uppercase text-[#7e8599]">{p.group === "Newsroom" ? "News" : "Doc"}</span>
                    </div>
                    <div className="text-[11px] text-[#8a91a6] mt-0.5">{p.description}</div>
                  </button>
                ))}
              </div>

              <div className="lg:col-span-8 flex flex-col gap-3">
                <div className="aspect-video w-full rounded-lg border border-[#2a2f3e] overflow-hidden bg-[linear-gradient(45deg,#111319_25%,transparent_25%),linear-gradient(-45deg,#111319_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#111319_75%),linear-gradient(-45deg,transparent_75%,#111319_75%)] bg-[length:20px_20px] bg-[position:0_0,0_10px,10px_-10px,-10px_0] flex items-center justify-center">
                  <img src={newsPreviewUrl} alt={activeNewsPreset.title} className="w-full h-full object-contain" />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={newsHeading}
                    onChange={(e) => setNewsHeading(e.target.value)}
                    placeholder="Headline"
                    className="bg-[#0b0c10] border border-[#2a2f3e] rounded px-3 py-1.5 text-xs text-white outline-none focus:border-[#38bdf8]"
                  />
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={newsDetail}
                      onChange={(e) => setNewsDetail(e.target.value)}
                      placeholder="Badge / Tag"
                      className="flex-1 bg-[#0b0c10] border border-[#2a2f3e] rounded px-3 py-1.5 text-xs text-white outline-none focus:border-[#38bdf8]"
                    />
                    <input
                      type="color"
                      value={newsAccent}
                      onChange={(e) => setNewsAccent(e.target.value)}
                      className="w-9 h-8 bg-transparent border-0 cursor-pointer"
                    />
                  </div>
                  <input
                    type="text"
                    value={newsSub}
                    onChange={(e) => setNewsSub(e.target.value)}
                    placeholder="Subtext / Items separated by |"
                    className="sm:col-span-2 bg-[#0b0c10] border border-[#2a2f3e] rounded px-3 py-1.5 text-xs text-white outline-none focus:border-[#38bdf8]"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => {
                      onInsertGraphicToTimeline(newsPreviewUrl, activeNewsPreset.title, true);
                      onClose();
                    }}
                    className="px-4 py-2 rounded-lg bg-[#e85d35] hover:bg-[#f26c44] text-white text-xs font-semibold cursor-pointer"
                  >
                    Insert Overlay on Timeline
                  </button>
                  <button
                    onClick={() => {
                      const a = document.createElement("a");
                      a.href = newsPreviewUrl;
                      a.download = `${newsKind}.png`;
                      a.click();
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#181b23] hover:bg-[#232836] border border-[#2a2f3e] text-xs font-medium cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Download PNG
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* AUDIO & SFX LIBRARY (Broadcast NLE Theme) */}
          {tab === "audio" && (
            <div className="flex flex-col h-full min-h-0 -m-4 bg-[#101319]">
              <div className="flex-1 min-h-0 flex overflow-hidden">
                {/* Left Category Rail */}
                <div className="w-48 shrink-0 border-r border-[#212633] bg-[#0e1016] p-3 overflow-y-auto space-y-1 hidden sm:block">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#697288] px-2 pb-1">
                    Sound Library
                  </div>
                  <button
                    onClick={() => { setOnlyFavs(false); setCategory("All"); }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors ${
                      !onlyFavs && category === "All"
                        ? "bg-[#163042] text-[#7cc4f0]"
                        : "text-[#8e97ad] hover:text-white hover:bg-[#191d27]"
                    }`}
                  >
                    All Tracks ({AUDIO_LIBRARY_ITEMS.length})
                  </button>
                  <button
                    onClick={() => setOnlyFavs((f) => !f)}
                    className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
                      onlyFavs
                        ? "bg-[#d4a24c]/18 text-[#e6bd70]"
                        : "text-[#8e97ad] hover:text-white hover:bg-[#191d27]"
                    }`}
                  >
                    <Star className="w-3 h-3" fill={onlyFavs ? "#e6bd70" : "none"} />
                    Favorites
                  </button>
                  <div className="h-px bg-[#212633] my-2" />
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-[#697288] px-2 pb-1">
                    Categories
                  </div>
                  {AUDIO_LIBRARY_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => { setOnlyFavs(false); setCategory(cat); }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-md text-xs truncate cursor-pointer transition-colors ${
                        !onlyFavs && category === cat
                          ? "bg-[#163042] text-[#7cc4f0] font-medium"
                          : "text-[#8e97ad] hover:text-white hover:bg-[#191d27]"
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>

                {/* Main Audio Content */}
                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {/* Featured Track Banner */}
                  {filteredAudio.length > 0 && (() => {
                    const featured = filteredAudio[0];
                    const isFeaturedPlaying = playingId === featured.id;
                    const featuredWave = generateDeterministicWaveform(featured.id, 96);
                    return (
                      <div className="rounded-lg bg-[#14202c] border border-[#2a4257] p-4 flex flex-col md:flex-row items-start md:items-center gap-4">
                        <button
                          onClick={() => handleTogglePlayAudio(featured)}
                          disabled={loadingAudioId === featured.id}
                          className="w-11 h-11 rounded-full bg-[#256fa8] hover:bg-[#2f84c4] text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
                        >
                          {isFeaturedPlaying ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
                        </button>
                        <div className="min-w-0 flex-1 w-full space-y-1.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7cc4f0]">
                              Featured · {featured.category}
                            </span>
                            <span className="text-[10px] font-mono text-[#8492a8]">
                              {featured.mood} · {featured.duration}s
                            </span>
                          </div>
                          <div className="text-base font-bold text-white truncate">{featured.name}</div>
                          <div className="h-9 w-full max-w-xl">
                            <AudioWaveformCanvas
                              waveform={featuredWave}
                              widthPx={420}
                              heightPx={36}
                              progress={isFeaturedPlaying ? audioProgress : 0}
                              variant="featured"
                              tone="blue"
                            />
                          </div>
                        </div>
                        <button
                          onClick={() => handleAddAudio(featured)}
                          disabled={loadingAudioId === featured.id}
                          className="px-4 py-2 rounded-md bg-[#227a57] hover:bg-[#2a946a] text-white text-xs font-semibold shrink-0 cursor-pointer transition-colors"
                        >
                          {loadingAudioId === featured.id ? "Loading..." : "+ Add to Timeline"}
                        </button>
                      </div>
                    );
                  })()}

                  {/* Track Rows with Calm Broadcast Waveforms */}
                  <div className="space-y-1">
                    {filteredAudio.map((item) => {
                      const isPlaying = playingId === item.id;
                      const isLoading = loadingAudioId === item.id;
                      const isFav = favorites.includes(item.id);
                      const rowWave = generateDeterministicWaveform(item.id, 72);
                      return (
                        <div
                          key={item.id}
                          className={`group rounded-lg px-3 py-2 flex items-center gap-3 transition-colors border ${
                            isPlaying
                              ? "bg-[#162938] border-[#3a7ca5]/65"
                              : "bg-[#141720] hover:bg-[#191e2a] border-transparent hover:border-[#283044]"
                          }`}
                        >
                          <button
                            onClick={() => handleTogglePlayAudio(item)}
                            disabled={isLoading}
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                              isPlaying
                                ? "bg-[#256fa8] text-white"
                                : "bg-[#1f2533] group-hover:bg-[#256fa8] text-[#9cc6e6] group-hover:text-white"
                            }`}
                          >
                            {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
                          </button>

                          <div className="w-44 min-w-0 shrink-0">
                            <div className="text-xs font-semibold text-white truncate">{item.name}</div>
                            <div className="text-[10px] text-[#80899e] truncate">
                              {item.category} · {item.mood}
                            </div>
                          </div>

                          <div className="hidden md:block flex-1 h-7 px-2 overflow-hidden">
                            <AudioWaveformCanvas
                              waveform={rowWave}
                              widthPx={260}
                              heightPx={28}
                              progress={isPlaying ? audioProgress : 0}
                              variant="inline"
                              tone="green"
                            />
                          </div>

                          <span className="text-[11px] font-mono text-[#8e97ad] w-10 text-right shrink-0">
                            {item.duration}s
                          </span>

                          <button
                            onClick={() => toggleFav(item.id)}
                            className="p-1.5 text-[#697288] hover:text-[#e6bd70] cursor-pointer shrink-0"
                            title="Toggle favorite"
                          >
                            <Star className="w-3.5 h-3.5" fill={isFav ? "#e6bd70" : "none"} />
                          </button>

                          <button
                            onClick={() => handleAddAudio(item)}
                            disabled={isLoading}
                            className="px-3 py-1.5 rounded-md bg-[#1e3d32] hover:bg-[#227a57] text-[#5edba7] hover:text-white text-[11px] font-semibold cursor-pointer shrink-0 transition-colors"
                          >
                            {isLoading ? "..." : "+ Add"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Docked Mini Audio Player */}
              {playingItem && (
                <div className="h-14 shrink-0 px-4 border-t border-[#232836] bg-[#0e1016] flex items-center gap-4">
                  <button
                    onClick={() => handleTogglePlayAudio(playingItem)}
                    className="w-8 h-8 rounded-full bg-[#256fa8] text-white flex items-center justify-center shrink-0 cursor-pointer"
                  >
                    {playingId === playingItem.id ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                  </button>
                  <div className="w-44 min-w-0">
                    <div className="text-xs font-semibold text-white truncate">{playingItem.name}</div>
                    <div className="text-[10px] text-[#7cc4f0] font-mono">
                      {audioCurSec.toFixed(1)}s / {playingItem.duration}s
                    </div>
                  </div>
                  <div className="flex-1 h-7 max-w-2xl">
                    <AudioWaveformCanvas
                      waveform={generateDeterministicWaveform(playingItem.id, 100)}
                      widthPx={420}
                      heightPx={28}
                      progress={audioProgress}
                      variant="inline"
                      tone="teal"
                    />
                  </div>
                  <button
                    onClick={() => handleAddAudio(playingItem)}
                    className="px-3.5 py-1.5 rounded-md bg-[#227a57] hover:bg-[#2a946a] text-white text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    + Add to Timeline
                  </button>
                </div>
              )}
            </div>
          )}

          {/* VERSION HISTORY & SNAPSHOTS */}
          {tab === "history" && (
            <div className="max-w-2xl space-y-4">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={snapLabel}
                  onChange={(e) => setSnapLabel(e.target.value)}
                  placeholder="Snapshot name (e.g. Before final color grade)"
                  className="flex-1 bg-[#0b0c10] border border-[#2a2f3e] rounded-md px-3 py-2 text-xs text-white outline-none focus:border-[#38bdf8]"
                />
                <button
                  onClick={() => {
                    onSaveSnapshot(snapLabel.trim() || `Snapshot ${snapshots.length + 1}`);
                    setSnapLabel("");
                  }}
                  className="px-4 py-2 rounded-md bg-[#e85d35] hover:bg-[#f26c44] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  Save Snapshot
                </button>
              </div>

              <div className="space-y-2">
                {snapshots.length === 0 ? (
                  <div className="text-xs text-[#7e8599] py-8 text-center border border-dashed border-[#2a2f3e] rounded-lg">
                    Auto-backup snapshots will appear here as you edit. Click Save Snapshot to create a manual restore point.
                  </div>
                ) : (
                  snapshots.map((snap) => (
                    <div
                      key={snap.id}
                      className="p-3 rounded-lg bg-[#161922] border border-[#252a38] flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">
                          {snap.label} {snap.isAuto && <span className="text-[10px] text-[#38bdf8] font-mono ml-1">AUTO</span>}
                        </div>
                        <div className="text-[10px] text-[#7e8599] font-mono flex items-center gap-1.5 mt-0.5">
                          <Clock className="w-3 h-3" />
                          {new Date(snap.timestamp).toLocaleString()} · {snap.clipCount} clips · {snap.duration.toFixed(1)}s
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          onClick={() => {
                            onRestoreSnapshot(snap);
                            onClose();
                          }}
                          className="flex items-center gap-1 px-2.5 py-1.5 rounded bg-[#38bdf8]/15 hover:bg-[#38bdf8] text-[#38bdf8] hover:text-[#0b0c10] text-[11px] font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Restore
                        </button>
                        <button
                          onClick={() => onDeleteSnapshot(snap.id)}
                          className="p-1.5 text-[#7e8599] hover:text-[#ef4444] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
