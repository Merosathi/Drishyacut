import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Download,
  DownloadCloud,
  Film,
  FolderOpen,
  Keyboard,
  LayoutGrid,
  MapPin,
  Monitor,
  MonitorDown,
  Redo2,
  Save,
  Undo2,
} from "lucide-react";
import { CanvasPresetId } from "../types/editor";
import { CANVAS_PRESETS } from "../data/presets";

interface TopHeaderProps {
  title: string;
  onTitleChange: (title: string) => void;
  canvasPreset: CanvasPresetId;
  canvasWidth: number;
  canvasHeight: number;
  onSelectCanvasPreset: (presetId: CanvasPresetId) => void;
  onSetCustomCanvasSize: (width: number, height: number) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSaveProject: () => void;
  onLoadProject: () => void;
  onOpenExport: () => void;
  onOpenShortcuts: () => void;
  onOpenStudioHub?: (tab?: "images" | "videos" | "text" | "newsroom" | "audio" | "history") => void;
  onOpenDownloader?: () => void;
  onOpenLocationStudio?: () => void;
  showInstallButton?: boolean;
  onOpenInstall?: () => void;
}

export function TopHeader({
  title,
  onTitleChange,
  canvasPreset,
  canvasWidth,
  canvasHeight,
  onSelectCanvasPreset,
  onSetCustomCanvasSize,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onSaveProject,
  onLoadProject,
  onOpenExport,
  onOpenShortcuts,
  onOpenStudioHub,
  onOpenDownloader,
  onOpenLocationStudio,
  showInstallButton,
  onOpenInstall,
}: TopHeaderProps) {
  const [sizeMenuOpen, setSizeMenuOpen] = useState(false);
  const [customW, setCustomW] = useState(String(canvasWidth));
  const [customH, setCustomH] = useState(String(canvasHeight));
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setCustomW(String(canvasWidth));
    setCustomH(String(canvasHeight));
  }, [canvasWidth, canvasHeight]);

  useEffect(() => {
    if (!sizeMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setSizeMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [sizeMenuOpen]);

  const activePreset = CANVAS_PRESETS.find((p) => p.id === canvasPreset);
  const sizeButtonLabel = activePreset
    ? `${activePreset.ratioLabel} · ${canvasWidth}×${canvasHeight}`
    : `Custom · ${canvasWidth}×${canvasHeight}`;

  const handleApplyCustom = () => {
    const w = Math.max(240, Math.min(4096, Math.round(Number(customW) || canvasWidth)));
    const h = Math.max(240, Math.min(4096, Math.round(Number(customH) || canvasHeight)));
    const evenW = w % 2 === 0 ? w : w + 1;
    const evenH = h % 2 === 0 ? h : h + 1;
    onSetCustomCanvasSize(evenW, evenH);
    setSizeMenuOpen(false);
  };

  return (
    <header className="h-14 shrink-0 bg-[#111319] border-b border-[#232734] px-4 flex items-center justify-between gap-4 relative z-40">
      {/* Brand Zone */}
      <div className="flex items-center gap-2.5 min-w-0 shrink-0">
        <div className="w-8 h-8 rounded-lg bg-[#e85d35] flex items-center justify-center shrink-0">
          <Film className="w-4 h-4 text-white" strokeWidth={2.2} />
        </div>
        <span className="text-[16px] font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          DrishyaCut
        </span>
      </div>

      {/* Center Project Controls */}
      <div className="hidden md:flex items-center gap-3 min-w-0">
        <input
          type="text"
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          aria-label="Project title"
          className="bg-transparent hover:bg-[#1a1d26] focus:bg-[#1a1d26] border border-transparent focus:border-[#343a4d] rounded-md px-2.5 py-1 text-sm font-medium text-[#e6e8f0] outline-none transition-colors w-48 truncate text-center"
        />

        <span className="h-4 w-px bg-[#252936]" aria-hidden="true" />

        {/* Canvas Size / Aspect Ratio Dropdown */}
        <div className="relative" ref={menuRef}>
          <button
            onClick={() => setSizeMenuOpen((o) => !o)}
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[#181b23] hover:bg-[#202430] border border-[#2a2f3e] text-xs font-medium text-[#e6e8f0] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            title="Change canvas aspect ratio or custom resolution"
          >
            <Monitor className="w-3.5 h-3.5 text-[#e85d35]" />
            <span className="font-mono text-[11px]">{sizeButtonLabel}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[#8a91a6]" />
          </button>

          {sizeMenuOpen && (
            <div className="absolute left-1/2 -translate-x-1/2 top-full mt-2 w-[300px] rounded-xl bg-[#13151b] border border-[#2d3345] shadow-2xl p-3 space-y-3 z-50">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7e8599] px-1">
                Platform Canvas Sizes
              </div>

              <div className="space-y-1">
                {CANVAS_PRESETS.map((preset) => {
                  const isActive = canvasPreset === preset.id;
                  return (
                    <button
                      key={preset.id}
                      onClick={() => {
                        onSelectCanvasPreset(preset.id);
                        setSizeMenuOpen(false);
                      }}
                      className={`w-full px-2.5 py-2 rounded-lg flex items-center justify-between text-left transition-colors cursor-pointer ${
                        isActive
                          ? "bg-[#e85d35]/15 border border-[#e85d35]/60 text-white"
                          : "bg-transparent hover:bg-[#1c202b] border border-transparent text-[#d2d6e3]"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-7 h-7 rounded bg-[#0b0c10] border border-[#2a2f3e] flex items-center justify-center shrink-0">
                          <div
                            className="border border-[#e85d35]/80 rounded-[1px]"
                            style={{
                              width: preset.width >= preset.height ? 16 : Math.max(7, Math.round((16 * preset.width) / preset.height)),
                              height: preset.height >= preset.width ? 16 : Math.max(6, Math.round((16 * preset.height) / preset.width)),
                            }}
                          />
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-medium truncate">{preset.label}</div>
                          <div className="text-[10px] text-[#7e8599] font-mono">
                            {preset.ratioLabel} · {preset.width}×{preset.height}
                          </div>
                        </div>
                      </div>
                      {isActive && <Check className="w-3.5 h-3.5 text-[#e85d35] shrink-0" />}
                    </button>
                  );
                })}
              </div>

              <div className="pt-2.5 border-t border-[#232734] space-y-2">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#7e8599] px-1">
                  Manual Custom Size (px)
                </div>
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <label className="block text-[10px] text-[#7e8599] mb-0.5">Width</label>
                    <input
                      type="number"
                      min={240}
                      max={4096}
                      value={customW}
                      onChange={(e) => setCustomW(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleApplyCustom()}
                      className="w-full bg-[#0b0c10] border border-[#2d3345] focus:border-[#e85d35] rounded-md px-2 py-1 text-xs font-mono text-white outline-none"
                    />
                  </div>
                  <span className="text-[#565d72] pt-4">×</span>
                  <div className="flex-1">
                    <label className="block text-[10px] text-[#7e8599] mb-0.5">Height</label>
                    <input
                      type="number"
                      min={240}
                      max={4096}
                      value={customH}
                      onChange={(e) => setCustomH(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && handleApplyCustom()}
                      className="w-full bg-[#0b0c10] border border-[#2d3345] focus:border-[#e85d35] rounded-md px-2 py-1 text-xs font-mono text-white outline-none"
                    />
                  </div>
                  <button
                    onClick={handleApplyCustom}
                    className="mt-4 px-3 py-1.5 rounded-md bg-[#e85d35] hover:bg-[#f26c44] text-white text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Apply
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <span className="h-4 w-px bg-[#252936]" aria-hidden="true" />

        <div className="flex items-center gap-1">
          <button
            onClick={onUndo}
            disabled={!canUndo}
            title="Undo (Ctrl+Z)"
            className="p-1.5 rounded-md text-[#9ea5b8] hover:text-white hover:bg-[#1d212c] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            onClick={onRedo}
            disabled={!canRedo}
            title="Redo (Ctrl+Y)"
            className="p-1.5 rounded-md text-[#9ea5b8] hover:text-white hover:bg-[#1d212c] disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer"
          >
            <Redo2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Right Actions */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          onClick={onOpenShortcuts}
          title="Keyboard Shortcuts (?)"
          className="hidden sm:flex items-center justify-center p-1.5 rounded-lg text-[#9ea5b8] hover:text-white hover:bg-[#1d212c] transition-colors cursor-pointer"
        >
          <Keyboard className="w-4 h-4" />
        </button>
        <button
          onClick={onLoadProject}
          title="Open Project JSON"
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#c0c5d4] hover:text-white hover:bg-[#1d212c] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          <span>Open</span>
        </button>
        <button
          onClick={onSaveProject}
          title="Save Project JSON"
          className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#c0c5d4] hover:text-white hover:bg-[#1d212c] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
          <span>Save</span>
        </button>
        {onOpenLocationStudio && (
          <button
            onClick={onOpenLocationStudio}
            title="Location Studio (Animated Maps, Pins, Routes, 3D Flyover, Boundaries)"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#102420] hover:bg-[#16332d] border border-[#1f594d] text-xs font-medium text-[#b5f2e1] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MapPin className="w-3.5 h-3.5 text-[#34d399]" />
            <span className="hidden lg:inline">Location Studio</span>
          </button>
        )}
        {onOpenDownloader && (
          <button
            onClick={onOpenDownloader}
            title="Fast Media Downloader (YouTube, TikTok, Facebook, Instagram, X, Reddit)"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#152231] hover:bg-[#1d3247] border border-[#2c4f73] text-xs font-medium text-[#cbe6ff] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <DownloadCloud className="w-3.5 h-3.5 text-[#5eb5ff]" />
            <span className="hidden sm:inline">Downloader</span>
          </button>
        )}
        {onOpenStudioHub && (
          <button
            onClick={() => onOpenStudioHub("images")}
            title="Open DrishyaCut Creative Studio (150+ Image & Video Templates, Text, Newsroom, Audio)"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#181b23] hover:bg-[#232836] border border-[#2d3345] text-xs font-medium text-[#e6e8f0] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LayoutGrid className="w-3.5 h-3.5 text-[#d4a24c]" />
            <span className="hidden sm:inline">Studio Hub</span>
          </button>
        )}
        {showInstallButton && onOpenInstall && (
          <button
            onClick={onOpenInstall}
            title="Download & install DrishyaCut app"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#181b23] hover:bg-[#232836] border border-[#2d3345] text-xs font-medium text-[#e6e8f0] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <MonitorDown className="w-3.5 h-3.5 text-[#38bdf8]" />
            <span className="hidden md:inline">Install App</span>
          </button>
        )}
        <button
          onClick={onOpenExport}
          className="flex items-center gap-2 px-4 py-1.5 rounded-lg bg-[#e85d35] hover:bg-[#f26c44] text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export</span>
        </button>
      </div>
    </header>
  );
}
