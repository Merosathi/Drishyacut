import { useEffect, useRef, useState } from "react";
import {
  Copy,
  Download,
  Eye,
  EyeOff,
  Grid3X3,
  Image as ImageIcon,
  Layers,
  Lock,
  Minus,
  MoveDown,
  MoveUp,
  Plus,
  Send,
  ShieldAlert,
  Square,
  Star,
  Trash2,
  Type,
  Unlock,
  Upload,
  X,
} from "lucide-react";
import { BlendModeType } from "../../types/editor";
import { DesignLayer, ImageTemplate } from "../../types/studio";
import { BUILT_IN_MEDIA } from "../../data/presets";

interface GraphicDesignEditorProps {
  template: ImageTemplate;
  onClose: () => void;
  onSendToTimeline: (dataUrl: string, name: string, asLayer: boolean) => void;
  onSaveCustomTemplate: (tpl: ImageTemplate) => void;
  isFavorite?: boolean;
  onToggleFavorite?: (id: string) => void;
}

const FONT_OPTIONS = [
  { label: "Sans (EN / NE)", value: `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif` },
  { label: "Devanagari Bold", value: `"Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif` },
  { label: "Editorial Serif", value: `Georgia, "Noto Sans Devanagari", serif` },
  { label: "Mono Dossier", value: `"JetBrains Mono", "Noto Sans Devanagari", monospace` },
];

const BLEND_OPTIONS: BlendModeType[] = [
  "source-over",
  "screen",
  "multiply",
  "overlay",
  "lighten",
  "darken",
  "hard-light",
];

const CANVAS_SIZES = [
  { label: "16:9", w: 1280, h: 720 },
  { label: "9:16", w: 720, h: 1280 },
  { label: "1:1", w: 1080, h: 1080 },
  { label: "4:5", w: 1080, h: 1350 },
  { label: "A4", w: 1240, h: 1754 },
];

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines : [text];
}

function drawRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function GraphicDesignEditor({
  template,
  onClose,
  onSendToTimeline,
  onSaveCustomTemplate,
  isFavorite,
  onToggleFavorite,
}: GraphicDesignEditorProps) {
  const [design, setDesign] = useState<ImageTemplate>(() => ({
    ...template,
    layers: template.layers.map((l) => ({ ...l })),
  }));
  const [selectedId, setSelectedId] = useState<string | null>(template.layers[template.layers.length - 1]?.id || null);
  const [showGrid, setShowGrid] = useState(false);
  const [exportFormat, setExportFormat] = useState<"png" | "jpeg">("png");
  const [exportScale, setExportScale] = useState<1 | 2>(1);
  const [transparentBg, setTransparentBg] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [dragging, setDragging] = useState<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const replaceImgRef = useRef<HTMLInputElement | null>(null);
  const transparentBgRef = useRef(transparentBg);
  transparentBgRef.current = transparentBg;

  const selected = design.layers.find((l) => l.id === selectedId) || null;

  const flash = (msg: string) => {
    setStatusMsg(msg);
    window.setTimeout(() => setStatusMsg(null), 2400);
  };

  const renderDesign = (targetCanvas: HTMLCanvasElement, includeSelection = true, allowTransparent = false) => {
    const ctx = targetCanvas.getContext("2d");
    if (!ctx) return;
    const W = targetCanvas.width;
    const H = targetCanvas.height;
    const refScale = W / 1280;

    ctx.clearRect(0, 0, W, H);
    if (!allowTransparent) {
      if (design.bgGradientTo) {
        const g = ctx.createLinearGradient(0, 0, W, H);
        g.addColorStop(0, design.bgColor);
        g.addColorStop(1, design.bgGradientTo);
        ctx.fillStyle = g;
      } else {
        ctx.fillStyle = design.bgColor;
      }
      ctx.fillRect(0, 0, W, H);
    }

    for (const layer of design.layers) {
      if (!layer.visible) continue;
      const cx = layer.x * W;
      const cy = layer.y * H;
      const lw = layer.w * W;
      const lh = layer.h * H;

      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, layer.opacity / 100));
      ctx.globalCompositeOperation = layer.blendMode || "source-over";
      ctx.translate(cx, cy);
      if (layer.rotation) ctx.rotate((layer.rotation * Math.PI) / 180);

      if (layer.kind === "image" && layer.src) {
        let img = imgCacheRef.current.get(layer.src);
        if (!img) {
          img = new Image();
          img.onload = () => {
            if (canvasRef.current) renderDesign(canvasRef.current, true, transparentBgRef.current);
          };
          img.src = layer.src;
          imgCacheRef.current.set(layer.src, img);
        }
        if (img.complete && img.naturalWidth > 0) {
          const ir = img.naturalWidth / img.naturalHeight;
          const tr = lw / lh;
          let dw = lw;
          let dh = lh;
          if (layer.fit !== "contain") {
            if (ir > tr) { dh = lh; dw = lh * ir; } else { dw = lw; dh = lw / ir; }
          } else {
            if (ir > tr) { dw = lw; dh = lw / ir; } else { dh = lh; dw = lh * ir; }
          }
          ctx.beginPath();
          ctx.rect(-lw / 2, -lh / 2, lw, lh);
          ctx.clip();
          if (layer.filter) ctx.filter = layer.filter;
          ctx.drawImage(img, -dw / 2, -dh / 2, dw, dh);
          ctx.filter = "none";
        }
      } else if (layer.kind === "shape" || layer.kind === "redaction" || layer.kind === "line") {
        if (layer.borderRadius && layer.borderRadius > 0) {
          drawRoundRect(ctx, -lw / 2, -lh / 2, lw, lh, layer.borderRadius * refScale);
        } else if (layer.shapeType === "circle") {
          ctx.beginPath();
          ctx.ellipse(0, 0, lw / 2, lh / 2, 0, 0, Math.PI * 2);
        } else {
          ctx.beginPath();
          ctx.rect(-lw / 2, -lh / 2, lw, lh);
        }
        if (layer.fill && layer.fill !== "transparent") {
          if (layer.gradientTo) {
            const g = ctx.createLinearGradient(-lw / 2, 0, lw / 2, 0);
            g.addColorStop(0, layer.fill);
            g.addColorStop(1, layer.gradientTo);
            ctx.fillStyle = g;
          } else {
            ctx.fillStyle = layer.fill;
          }
          ctx.fill();
        }
        if (layer.borderColor && (layer.borderWidth ?? 0) > 0) {
          ctx.strokeStyle = layer.borderColor;
          ctx.lineWidth = (layer.borderWidth || 2) * refScale;
          ctx.stroke();
        }
      } else if (layer.kind === "badge") {
        drawRoundRect(ctx, -lw / 2, -lh / 2, lw, lh, (layer.borderRadius ?? 6) * refScale);
        if (layer.fill && layer.fill !== "transparent") {
          ctx.fillStyle = layer.fill;
          ctx.fill();
        }
        if (layer.borderColor && (layer.borderWidth ?? 0) > 0) {
          ctx.strokeStyle = layer.borderColor;
          ctx.lineWidth = (layer.borderWidth || 2) * refScale;
          ctx.stroke();
        }
        ctx.fillStyle = layer.color || "#ffffff";
        const fs = Math.max(12, Math.round((layer.fontSize || 22) * refScale));
        ctx.font = `${layer.fontWeight || 800} ${fs}px ${layer.fontFamily || `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(layer.text || "BADGE", 0, 1);
      } else if (layer.kind === "text") {
        const fs = Math.max(14, Math.round((layer.fontSize || 48) * refScale));
        ctx.font = `${layer.fontWeight || 700} ${fs}px ${layer.fontFamily || `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`}`;
        ctx.textBaseline = "middle";
        const lines = wrapText(ctx, layer.text || "", lw * 0.96);
        const lhPx = fs * (layer.lineHeight || 1.18);
        const startY = -((lines.length - 1) * lhPx) / 2;
        if (layer.shadow) {
          ctx.shadowColor = layer.shadowColor || "rgba(0,0,0,0.75)";
          ctx.shadowBlur = (layer.shadowBlur || 14) * refScale;
        }
        const align = layer.align || "center";
        ctx.textAlign = align;
        const tx = align === "left" ? -lw / 2 : align === "right" ? lw / 2 : 0;
        if (layer.strokeWidth && layer.strokeWidth > 0) {
          ctx.strokeStyle = layer.strokeColor || "#000000";
          ctx.lineWidth = layer.strokeWidth * refScale;
          ctx.lineJoin = "round";
          lines.forEach((ln, i) => ctx.strokeText(ln, tx, startY + i * lhPx));
        }
        ctx.fillStyle = layer.color || "#ffffff";
        lines.forEach((ln, i) => ctx.fillText(ln, tx, startY + i * lhPx));
      }

      if (includeSelection && layer.id === selectedId) {
        ctx.shadowColor = "transparent";
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = Math.max(2, 2.5 * refScale);
        ctx.setLineDash([8, 5]);
        ctx.strokeRect(-lw / 2, -lh / 2, lw, lh);
        ctx.setLineDash([]);
      }
      ctx.restore();
    }

    if (includeSelection && showGrid) {
      ctx.save();
      ctx.strokeStyle = "rgba(56,189,248,0.22)";
      ctx.lineWidth = 1;
      for (let i = 1; i < 4; i++) {
        ctx.beginPath(); ctx.moveTo((W * i) / 4, 0); ctx.lineTo((W * i) / 4, H); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, (H * i) / 4); ctx.lineTo(W, (H * i) / 4); ctx.stroke();
      }
      ctx.restore();
    }
  };

  useEffect(() => {
    if (canvasRef.current) {
      renderDesign(canvasRef.current, true, transparentBg);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [design, selectedId, showGrid, transparentBg]);

  const updateLayer = (id: string, patch: Partial<DesignLayer>) => {
    setDesign((d) => ({
      ...d,
      layers: d.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
    }));
  };

  const addLayer = (layer: DesignLayer) => {
    setDesign((d) => ({ ...d, layers: [...d.layers, layer] }));
    setSelectedId(layer.id);
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    // Hit test top-down
    for (let i = design.layers.length - 1; i >= 0; i--) {
      const l = design.layers[i];
      if (!l.visible || l.locked) continue;
      if (nx >= l.x - l.w / 2 && nx <= l.x + l.w / 2 && ny >= l.y - l.h / 2 && ny <= l.y + l.h / 2) {
        setSelectedId(l.id);
        setDragging({ id: l.id, startX: nx, startY: ny, origX: l.x, origY: l.y });
        return;
      }
    }
    setSelectedId(null);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragging) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const ny = (e.clientY - rect.top) / rect.height;
    let nextX = Math.max(0.02, Math.min(0.98, dragging.origX + (nx - dragging.startX)));
    let nextY = Math.max(0.02, Math.min(0.98, dragging.origY + (ny - dragging.startY)));
    if (Math.abs(nextX - 0.5) < 0.018) nextX = 0.5;
    if (Math.abs(nextY - 0.5) < 0.018) nextY = 0.5;
    updateLayer(dragging.id, { x: nextX, y: nextY });
  };

  const exportImage = (toTimelineAs?: "clip" | "layer") => {
    const out = document.createElement("canvas");
    out.width = design.width * exportScale;
    out.height = design.height * exportScale;
    renderDesign(out, false, transparentBg && exportFormat === "png");
    const mime = exportFormat === "jpeg" ? "image/jpeg" : "image/png";
    const dataUrl = out.toDataURL(mime, 0.94);
    if (toTimelineAs) {
      onSendToTimeline(dataUrl, design.name, toTimelineAs === "layer");
      flash(`Added to timeline as ${toTimelineAs === "layer" ? "PiP layer" : "clip"}`);
      return;
    }
    const a = document.createElement("a");
    a.href = dataUrl;
    a.download = `${design.name.replace(/[^a-z0-9]+/gi, "_")}.${exportFormat}`;
    a.click();
    flash(`Exported ${out.width}×${out.height} ${exportFormat.toUpperCase()}`);
  };

  const handleUploadImage = (file: File, replaceSelected: boolean) => {
    const reader = new FileReader();
    reader.onload = () => {
      const src = String(reader.result || "");
      if (replaceSelected && selected?.kind === "image") {
        updateLayer(selected.id, { src });
        flash("Image replaced");
      } else {
        addLayer({
          id: `l-img-${Date.now()}`,
          name: file.name.slice(0, 18),
          kind: "image",
          x: 0.5,
          y: 0.5,
          w: 0.5,
          h: 0.5,
          rotation: 0,
          opacity: 100,
          visible: true,
          locked: false,
          blendMode: "source-over",
          src,
          fit: "cover",
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const moveLayer = (dir: -1 | 1) => {
    if (!selectedId) return;
    setDesign((d) => {
      const idx = d.layers.findIndex((l) => l.id === selectedId);
      const next = idx + dir;
      if (idx < 0 || next < 0 || next >= d.layers.length) return d;
      const copy = [...d.layers];
      const [item] = copy.splice(idx, 1);
      copy.splice(next, 0, item);
      return { ...d, layers: copy };
    });
  };

  return (
    <div className="fixed inset-0 z-[70] bg-[#08090d] flex flex-col text-[#e6e8f0]">
      {/* Top Toolbar */}
      <div className="h-14 shrink-0 bg-[#111319] border-b border-[#232734] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-[#1e222e] text-[#9ea5b8] hover:text-white cursor-pointer"
            title="Back to Studio"
          >
            <X className="w-4 h-4" />
          </button>
          <input
            type="text"
            value={design.name}
            onChange={(e) => setDesign((d) => ({ ...d, name: e.target.value }))}
            className="bg-transparent hover:bg-[#181b23] focus:bg-[#181b23] border border-transparent focus:border-[#343a4d] rounded px-2 py-1 text-sm font-semibold text-white outline-none w-52 truncate"
          />
          <span className="text-[11px] font-mono text-[#7e8599] hidden lg:inline whitespace-nowrap">
            {design.width}×{design.height} · {design.category}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {CANVAS_SIZES.map((cs) => (
            <button
              key={cs.label}
              onClick={() => setDesign((d) => ({ ...d, width: cs.w, height: cs.h }))}
              className={`hidden md:inline-flex px-2 py-1 rounded text-[11px] font-medium cursor-pointer whitespace-nowrap ${
                design.width === cs.w && design.height === cs.h
                  ? "bg-[#38bdf8]/20 text-[#38bdf8] border border-[#38bdf8]/50"
                  : "text-[#9ea5b8] hover:text-white hover:bg-[#1d212c] border border-transparent"
              }`}
            >
              {cs.label}
            </button>
          ))}
          <button
            onClick={() => setShowGrid((g) => !g)}
            className={`p-1.5 rounded-md cursor-pointer ${showGrid ? "bg-[#38bdf8]/20 text-[#38bdf8]" : "text-[#9ea5b8] hover:text-white hover:bg-[#1d212c]"}`}
            title="Toggle Grid"
          >
            <Grid3X3 className="w-4 h-4" />
          </button>
          {onToggleFavorite && (
            <button
              onClick={() => onToggleFavorite(design.id)}
              className={`p-1.5 rounded-md cursor-pointer ${isFavorite ? "text-[#facc15]" : "text-[#9ea5b8] hover:text-white"}`}
              title="Favorite Template"
            >
              <Star className="w-4 h-4" fill={isFavorite ? "#facc15" : "none"} />
            </button>
          )}
          <button
            onClick={() => {
              onSaveCustomTemplate({ ...design, id: `custom-${Date.now()}`, isCustom: true });
              flash("Saved to My Templates");
            }}
            className="px-2.5 py-1.5 rounded-md bg-[#181b23] hover:bg-[#232836] border border-[#2d3345] text-[11px] font-medium cursor-pointer whitespace-nowrap"
          >
            Save Template
          </button>
          <button
            onClick={() => exportImage("layer")}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#1e293b] hover:bg-[#2c3b54] text-[#38bdf8] text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Send className="w-3.5 h-3.5" />
            To Timeline
          </button>
          <button
            onClick={() => exportImage()}
            className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#e85d35] hover:bg-[#f26c44] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            Export {exportFormat.toUpperCase()}
          </button>
        </div>
      </div>

      {/* Main Workspace */}
      <div className="flex-1 min-h-0 flex">
        {/* Left Tools & Layer Stack */}
        <aside className="w-64 shrink-0 bg-[#111319] border-r border-[#232734] flex flex-col min-h-0">
          <div className="p-3 border-b border-[#232734] grid grid-cols-2 gap-1.5">
            <button
              onClick={() =>
                addLayer({
                  id: `l-txt-${Date.now()}`,
                  name: "Text Layer",
                  kind: "text",
                  x: 0.5,
                  y: 0.5,
                  w: 0.65,
                  h: 0.16,
                  rotation: 0,
                  opacity: 100,
                  visible: true,
                  locked: false,
                  blendMode: "source-over",
                  text: "New Headline",
                  fontSize: 56,
                  fontWeight: 800,
                  color: "#ffffff",
                  align: "center",
                  shadow: true,
                })
              }
              className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-[#181b23] hover:bg-[#232836] text-[11px] font-medium cursor-pointer"
            >
              <Type className="w-3.5 h-3.5 text-[#d4a24c]" />
              Add Text
            </button>
            <button
              onClick={() =>
                addLayer({
                  id: `l-shp-${Date.now()}`,
                  name: "Rectangle",
                  kind: "shape",
                  shapeType: "rounded-rect",
                  x: 0.5,
                  y: 0.5,
                  w: 0.36,
                  h: 0.22,
                  rotation: 0,
                  opacity: 90,
                  visible: true,
                  locked: false,
                  blendMode: "source-over",
                  fill: design.accentColor,
                  borderRadius: 12,
                })
              }
              className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-[#181b23] hover:bg-[#232836] text-[11px] font-medium cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 text-[#38bdf8]" />
              Shape
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-[#181b23] hover:bg-[#232836] text-[11px] font-medium cursor-pointer"
            >
              <ImageIcon className="w-3.5 h-3.5 text-[#2ee6a6]" />
              Add Image
            </button>
            <button
              onClick={() =>
                addLayer({
                  id: `l-red-${Date.now()}`,
                  name: "Redaction Bar",
                  kind: "redaction",
                  x: 0.5,
                  y: 0.5,
                  w: 0.34,
                  h: 0.06,
                  rotation: 0,
                  opacity: 100,
                  visible: true,
                  locked: false,
                  blendMode: "source-over",
                  fill: "#050608",
                })
              }
              className="flex items-center gap-1.5 px-2 py-1.5 rounded bg-[#181b23] hover:bg-[#232836] text-[11px] font-medium cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-[#ef4444]" />
              Redaction
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleUploadImage(e.target.files[0], false)}
            />
            <input
              ref={replaceImgRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleUploadImage(e.target.files[0], true)}
            />
          </div>

          <div className="px-3 py-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-[#7e8599]">
            <span className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              Layers ({design.layers.length})
            </span>
            <div className="flex items-center gap-0.5">
              <button onClick={() => moveLayer(1)} className="p-1 hover:text-white cursor-pointer" title="Bring Forward">
                <MoveUp className="w-3 h-3" />
              </button>
              <button onClick={() => moveLayer(-1)} className="p-1 hover:text-white cursor-pointer" title="Send Backward">
                <MoveDown className="w-3 h-3" />
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-1">
            {[...design.layers].reverse().map((layer) => {
              const active = layer.id === selectedId;
              return (
                <div
                  key={layer.id}
                  onClick={() => setSelectedId(layer.id)}
                  className={`px-2 py-1.5 rounded-md flex items-center gap-2 cursor-pointer text-xs border ${
                    active
                      ? "bg-[#38bdf8]/15 border-[#38bdf8]/50 text-white"
                      : "bg-[#151821] border-transparent hover:border-[#2a2f3e] text-[#c0c5d4]"
                  }`}
                >
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      updateLayer(layer.id, { visible: !layer.visible });
                    }}
                    className="text-[#7e8599] hover:text-white cursor-pointer"
                  >
                    {layer.visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                  </button>
                  <span className="flex-1 truncate font-medium">{layer.name}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      updateLayer(layer.id, { locked: !layer.locked });
                    }}
                    className="text-[#7e8599] hover:text-white cursor-pointer"
                  >
                    {layer.locked ? <Lock className="w-3 h-3 text-[#f59e0b]" /> : <Unlock className="w-3 h-3" />}
                  </button>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Center Canvas Viewport */}
        <main className="flex-1 min-w-0 bg-[#08090d] flex flex-col items-center justify-center p-6 relative overflow-hidden">
          {statusMsg && (
            <div className="absolute top-4 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-md bg-[#13151b] border border-[#38bdf8]/60 text-xs font-medium text-[#e6e8f0] z-20">
              {statusMsg}
            </div>
          )}
          <div className="max-w-full max-h-full flex items-center justify-center shadow-2xl border border-[#232734] bg-[linear-gradient(45deg,#111319_25%,transparent_25%),linear-gradient(-45deg,#111319_25%,transparent_25%),linear-gradient(45deg,transparent_75%,#111319_75%),linear-gradient(-45deg,transparent_75%,#111319_75%)] bg-[length:20px_20px] bg-[position:0_0,0_10px,10px_-10px,-10px_0]">
            <canvas
              ref={canvasRef}
              width={design.width}
              height={design.height}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={() => setDragging(null)}
              onPointerLeave={() => setDragging(null)}
              className="max-w-[calc(100vw-38rem)] max-h-[calc(100vh-8rem)] w-auto h-auto cursor-move touch-none"
            />
          </div>
        </main>

        {/* Right Properties Inspector */}
        <aside className="w-72 shrink-0 bg-[#111319] border-l border-[#232734] p-3.5 overflow-y-auto space-y-4">
          {/* Canvas Background & Export Settings */}
          <div className="space-y-2 pb-3 border-b border-[#232734]">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#9ea5b8]">
              Canvas & Export
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#c0c5d4]">Background</span>
              <input
                type="color"
                value={design.bgColor}
                onChange={(e) => setDesign((d) => ({ ...d, bgColor: e.target.value }))}
                className="w-7 h-5 bg-transparent border-0 cursor-pointer"
              />
            </div>
            <label className="flex items-center justify-between text-xs text-[#c0c5d4] cursor-pointer">
              <span>Transparent PNG BG</span>
              <input
                type="checkbox"
                checked={transparentBg}
                onChange={(e) => setTransparentBg(e.target.checked)}
                className="accent-[#38bdf8]"
              />
            </label>
            <div className="flex items-center gap-1.5">
              {(["png", "jpeg"] as const).map((f) => (
                <button
                  key={f}
                  onClick={() => setExportFormat(f)}
                  className={`flex-1 py-1 rounded text-[11px] font-semibold uppercase cursor-pointer border ${
                    exportFormat === f
                      ? "bg-[#e85d35] border-[#e85d35] text-white"
                      : "bg-[#181b23] border-[#282d3c] text-[#9ea5b8]"
                  }`}
                >
                  {f}
                </button>
              ))}
              {([1, 2] as const).map((sc) => (
                <button
                  key={sc}
                  onClick={() => setExportScale(sc)}
                  className={`px-2.5 py-1 rounded text-[11px] font-mono cursor-pointer border ${
                    exportScale === sc
                      ? "bg-[#38bdf8]/20 border-[#38bdf8] text-[#38bdf8]"
                      : "bg-[#181b23] border-[#282d3c] text-[#9ea5b8]"
                  }`}
                >
                  {sc}x
                </button>
              ))}
            </div>
          </div>

          {/* Selected Layer Properties */}
          {selected ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#38bdf8] truncate">
                  {selected.name}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() =>
                      addLayer({ ...selected, id: `dup-${Date.now()}`, x: Math.min(0.92, selected.x + 0.04), y: Math.min(0.92, selected.y + 0.04), name: `${selected.name} copy` })
                    }
                    className="p-1 text-[#9ea5b8] hover:text-white cursor-pointer"
                    title="Duplicate"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => {
                      setDesign((d) => ({ ...d, layers: d.layers.filter((l) => l.id !== selected.id) }));
                      setSelectedId(null);
                    }}
                    className="p-1 text-[#ef4444] hover:text-[#fca5a5] cursor-pointer"
                    title="Delete"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {(selected.kind === "text" || selected.kind === "badge") && (
                <div className="space-y-2">
                  <textarea
                    rows={2}
                    value={selected.text || ""}
                    onChange={(e) => updateLayer(selected.id, { text: e.target.value })}
                    className="w-full bg-[#0b0c10] border border-[#2a2f3e] rounded px-2 py-1.5 text-xs text-white outline-none focus:border-[#38bdf8]"
                  />
                  <select
                    value={selected.fontFamily || FONT_OPTIONS[0].value}
                    onChange={(e) => updateLayer(selected.id, { fontFamily: e.target.value })}
                    className="w-full bg-[#0b0c10] border border-[#2a2f3e] rounded px-2 py-1.5 text-xs text-white outline-none"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.label} value={f.value}>{f.label}</option>
                    ))}
                  </select>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => updateLayer(selected.id, { fontSize: Math.max(12, (selected.fontSize || 40) - 4) })}
                      className="p-1.5 rounded bg-[#181b23] cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <span className="flex-1 text-center font-mono text-xs">{selected.fontSize || 40}px</span>
                    <button
                      onClick={() => updateLayer(selected.id, { fontSize: Math.min(180, (selected.fontSize || 40) + 4) })}
                      className="p-1.5 rounded bg-[#181b23] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    <input
                      type="color"
                      value={selected.color || "#ffffff"}
                      onChange={(e) => updateLayer(selected.id, { color: e.target.value })}
                      className="w-7 h-6 bg-transparent border-0 cursor-pointer"
                    />
                  </div>
                </div>
              )}

              {(selected.kind === "shape" || selected.kind === "badge" || selected.kind === "redaction") && (
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#c0c5d4]">Fill Color</span>
                  <input
                    type="color"
                    value={selected.fill?.startsWith("#") ? selected.fill : "#181b23"}
                    onChange={(e) => updateLayer(selected.id, { fill: e.target.value })}
                    className="w-7 h-5 bg-transparent border-0 cursor-pointer"
                  />
                </div>
              )}

              {selected.kind === "image" && (
                <div className="space-y-2">
                  <button
                    onClick={() => replaceImgRef.current?.click()}
                    className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded bg-[#181b23] hover:bg-[#232836] border border-[#2a2f3e] text-xs font-medium cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#38bdf8]" />
                    Replace Image
                  </button>
                  <div className="grid grid-cols-3 gap-1">
                    {BUILT_IN_MEDIA.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => updateLayer(selected.id, { src: m.url })}
                        className="aspect-video rounded overflow-hidden border border-[#2a2f3e] hover:border-[#38bdf8] cursor-pointer"
                      >
                        <img src={m.url} alt={m.name} className="w-full h-full object-cover" />
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Common Transform Controls */}
              <div className="space-y-2 pt-2 border-t border-[#232734]">
                {[
                  { k: "w", label: "Width", min: 0.04, max: 1.5, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
                  { k: "h", label: "Height", min: 0.01, max: 1.5, step: 0.01, fmt: (v: number) => `${Math.round(v * 100)}%` },
                  { k: "rotation", label: "Rotate", min: -180, max: 180, step: 1, fmt: (v: number) => `${v}°` },
                  { k: "opacity", label: "Opacity", min: 0, max: 100, step: 1, fmt: (v: number) => `${v}%` },
                ].map((ctrl) => (
                  <div key={ctrl.k} className="space-y-0.5">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-[#9ea5b8]">{ctrl.label}</span>
                      <span className="font-mono text-[#e6e8f0]">{ctrl.fmt(Number(selected[ctrl.k as keyof DesignLayer] ?? 0))}</span>
                    </div>
                    <input
                      type="range"
                      min={ctrl.min}
                      max={ctrl.max}
                      step={ctrl.step}
                      value={Number(selected[ctrl.k as keyof DesignLayer] ?? 0)}
                      onChange={(e) => updateLayer(selected.id, { [ctrl.k]: Number(e.target.value) })}
                      className="w-full accent-[#38bdf8]"
                    />
                  </div>
                ))}

                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="text-[#9ea5b8]">Blend</span>
                  <select
                    value={selected.blendMode}
                    onChange={(e) => updateLayer(selected.id, { blendMode: e.target.value as BlendModeType })}
                    className="bg-[#0b0c10] border border-[#2a2f3e] rounded px-2 py-1 text-[11px] text-white outline-none"
                  >
                    {BLEND_OPTIONS.map((b) => (
                      <option key={b} value={b}>{b}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          ) : (
            <div className="text-xs text-[#7e8599] py-6 text-center">
              Click any layer on the canvas or left panel to edit text, color, image, size, or blend mode.
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
