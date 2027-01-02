import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  Compass,
  Download,
  Film,
  ImagePlus,
  Layers,
  Loader2,
  Map as MapIcon,
  MapPin,
  MousePointerClick,
  Pause,
  Pentagon,
  Play,
  Plus,
  RotateCcw,
  Route,
  Search,
  Sparkles,
  Trash2,
  Type,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  ImportedMapAsset,
  InteractionMode,
  LocationPin,
  LocationStudioScene,
  LocationTemplateId,
  LocationTemplateMeta,
  MapStyleId,
  PinIconStyle,
} from "../types/locationStudio";
import { LOCATION_TEMPLATES } from "../data/locationTemplates";
import {
  computeCameraState,
  latLngToWorldPx,
  renderLocationScene,
  unprojectScreenToLatLng,
  worldPxToLatLng,
} from "../engine/locationCanvasRenderer";

interface GeocodeSearchItem {
  id: string;
  name: string;
  displayName: string;
  lat: number;
  lng: number;
  district: string;
  country: string;
  type: string;
}

type StudioTab = "templates" | "search" | "route" | "map" | "text" | "3d";

interface LocationStudioModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImportToTimeline: (asset: ImportedMapAsset) => Promise<void> | void;
}

const PIN_COLORS = ["#ef4444", "#38bdf8", "#f59e0b", "#10b981", "#e85d35", "#a855f7", "#22d3ee", "#fbbf24"];
const MAP_STYLES: Array<{ id: MapStyleId; label: string; desc: string }> = [
  { id: "dark", label: "Dark Broadcast", desc: "Tactical newsroom slate" },
  { id: "satellite", label: "Satellite", desc: "Aerial imagery" },
  { id: "street", label: "Street Map", desc: "OpenStreetMap roads" },
  { id: "topo", label: "Voyager", desc: "Clean terrain labels" },
  { id: "custom", label: "Imported Map", desc: "Your custom image" },
];

function TemplateThumb({ meta }: { meta: LocationTemplateMeta }) {
  const c = meta.accent;
  return (
    <svg viewBox="0 0 120 72" className="w-full h-full bg-[#090d16] rounded-md block">
      <defs>
        <pattern id={`g-${meta.id}`} width="16" height="16" patternUnits="userSpaceOnUse">
          <path d="M 16 0 L 0 0 0 16" fill="none" stroke="rgba(148,163,184,0.12)" strokeWidth="0.6" />
        </pattern>
      </defs>
      <rect width="120" height="72" fill={`url(#g-${meta.id})`} />
      {meta.id === "map-zoom-in" && (
        <>
          <circle cx="60" cy="36" r="24" fill="none" stroke={c} strokeOpacity="0.3" strokeWidth="1.2" strokeDasharray="4 3" />
          <circle cx="60" cy="36" r="14" fill="none" stroke={c} strokeOpacity="0.6" strokeWidth="1.4" />
          <circle cx="60" cy="36" r="4" fill="#ef4444" />
        </>
      )}
      {meta.id === "location-pin" && (
        <>
          <ellipse cx="60" cy="48" rx="20" ry="7" fill="none" stroke={c} strokeOpacity="0.55" strokeWidth="1.4" />
          <path d="M60 46 C48 34 46 24 60 20 C74 24 72 34 60 46 Z" fill={c} stroke="#fff" strokeWidth="1.2" />
          <circle cx="60" cy="30" r="3.5" fill="#fff" />
        </>
      )}
      {(meta.id === "route-animation" || meta.id === "route-tracing") && (
        <>
          <path
            d={meta.id === "route-tracing" ? "M18 52 L42 36 L68 42 L98 20" : "M20 50 Q60 12 100 30"}
            fill="none"
            stroke={c}
            strokeWidth="2.8"
            strokeDasharray={meta.id === "route-tracing" ? "5 4" : undefined}
          />
          <circle cx="20" cy="50" r="4" fill="#10b981" stroke="#fff" strokeWidth="1" />
          <circle cx={meta.id === "route-tracing" ? 98 : 100} cy={meta.id === "route-tracing" ? 20 : 30} r="4.5" fill={c} stroke="#fff" strokeWidth="1" />
        </>
      )}
      {meta.id === "location-lower-third" && (
        <>
          <circle cx="80" cy="24" r="10" fill="none" stroke={c} strokeOpacity="0.45" strokeWidth="1.2" />
          <circle cx="80" cy="24" r="3" fill={c} />
          <rect x="10" y="42" width="76" height="20" rx="3" fill="#111827" stroke="rgba(255,255,255,0.2)" strokeWidth="0.8" />
          <rect x="10" y="42" width="4" height="20" rx="1" fill={c} />
          <rect x="20" y="48" width="38" height="4" rx="1" fill="#fff" />
          <rect x="20" y="55" width="24" height="3" rx="1" fill="#94a3b8" />
        </>
      )}
      {meta.id === "3d-map-flyover" && (
        <>
          <polygon points="10,56 110,56 92,22 28,22" fill="rgba(168,85,247,0.16)" stroke={c} strokeWidth="1.2" />
          <line x1="48" y1="44" x2="48" y2="24" stroke={c} strokeWidth="2" />
          <circle cx="48" cy="22" r="3.5" fill="#fff" />
          <line x1="76" y1="38" x2="76" y2="20" stroke="#38bdf8" strokeWidth="1.6" />
          <circle cx="76" cy="18" r="3" fill="#38bdf8" />
        </>
      )}
      {(meta.id === "highlighted-region" || meta.id === "district-boundary") && (
        <>
          <polygon
            points="44,18 76,20 88,38 72,56 42,52 30,34"
            fill={c}
            fillOpacity="0.22"
            stroke={meta.id === "district-boundary" ? "#a7f3d0" : c}
            strokeWidth="2.2"
          />
          <circle cx="58" cy="36" r="3" fill="#fff" />
        </>
      )}
      {meta.id === "multi-location-tracking" && (
        <>
          <circle cx="30" cy="26" r="4" fill="#f43f5e" stroke="#fff" strokeWidth="1" />
          <circle cx="62" cy="38" r="4" fill="#38bdf8" stroke="#fff" strokeWidth="1" />
          <circle cx="90" cy="24" r="4" fill="#f59e0b" stroke="#fff" strokeWidth="1" />
          <circle cx="48" cy="54" r="4" fill="#10b981" stroke="#fff" strokeWidth="1" />
        </>
      )}
      {meta.id === "before-after-map" && (
        <>
          <rect x="0" y="0" width="60" height="72" fill="#0f2822" />
          <rect x="60" y="0" width="60" height="72" fill="#2d2015" />
          <line x1="60" y1="0" x2="60" y2="72" stroke={c} strokeWidth="2.2" />
          <circle cx="60" cy="36" r="6" fill="#090d16" stroke={c} strokeWidth="1.5" />
        </>
      )}
      {meta.id === "location-callout" && (
        <>
          <circle cx="44" cy="48" r="3.5" fill="#ef4444" stroke="#fff" strokeWidth="1" />
          <polyline points="44,48 60,26 70,26" fill="none" stroke={c} strokeWidth="1.5" />
          <rect x="70" y="16" width="38" height="22" rx="3" fill="#0f172a" stroke={c} strokeWidth="1" />
          <rect x="75" y="22" width="24" height="3" rx="1" fill="#fff" />
          <rect x="75" y="28" width="16" height="2.5" rx="1" fill="#94a3b8" />
        </>
      )}
    </svg>
  );
}

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

export function LocationStudioModal({
  isOpen,
  onClose,
  onImportToTimeline,
}: LocationStudioModalProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>("templates");
  const [scene, setScene] = useState<LocationStudioScene>(() => LOCATION_TEMPLATES[0].createScene());
  const [interactionMode, setInteractionMode] = useState<InteractionMode>("pan");
  const [progress, setProgress] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [renderVersion, setRenderVersion] = useState(0);

  // Search state
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<GeocodeSearchItem[]>([]);

  // Export / Render state
  const [rendering, setRendering] = useState(false);
  const [renderPct, setRenderPct] = useState(0);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const afterFileInputRef = useRef<HTMLInputElement | null>(null);
  const pinPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const photoTargetPinIdRef = useRef<string | null>(null);

  // Drag pan state
  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    startLat: number;
    startLng: number;
  }>({ active: false, moved: false, startX: 0, startY: 0, startLat: 0, startLng: 0 });

  const sceneRef = useRef(scene);
  sceneRef.current = scene;

  const bumpRender = useCallback(() => {
    setRenderVersion((v) => v + 1);
  }, []);

  const flashStatus = useCallback((msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => {
      setStatusMsg((curr) => (curr === msg ? null : curr));
    }, 3200);
  }, []);

  // ESC closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !rendering) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose, rendering]);

  // Animation playback loop
  useEffect(() => {
    if (!isOpen || !isPlaying || rendering) return;
    let raf = 0;
    const startTs = performance.now() - progress * sceneRef.current.durationSec * 1000;
    const tick = (now: number) => {
      const durMs = Math.max(2000, sceneRef.current.durationSec * 1000);
      const next = (now - startTs) / durMs;
      if (next >= 1) {
        setProgress(1);
        setIsPlaying(false);
        return;
      }
      setProgress(next);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isOpen, isPlaying, rendering]);

  // Draw live preview canvas
  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    renderLocationScene(ctx, scene, canvas.width, canvas.height, progress, bumpRender);
  }, [isOpen, scene, progress, renderVersion, bumpRender]);

  const activeTemplate = useMemo(
    () => LOCATION_TEMPLATES.find((t) => t.id === scene.templateId) ?? LOCATION_TEMPLATES[0],
    [scene.templateId]
  );

  // Switch template preserving current map center & custom map if present
  const applyTemplate = (id: LocationTemplateId) => {
    const meta = LOCATION_TEMPLATES.find((t) => t.id === id);
    if (!meta) return;
    setScene((prev) => {
      const next = meta.createScene({ lat: prev.centerLat, lng: prev.centerLng });
      return {
        ...next,
        customMapUrl: prev.customMapUrl,
        afterMapUrl: prev.afterMapUrl,
        text: {
          ...next.text,
          placeName: prev.text.placeName || next.text.placeName,
          district: prev.text.district || next.text.district,
          country: prev.text.country || next.text.country,
        },
      };
    });
    setProgress(0);
    setIsPlaying(true);
    setInteractionMode("pan");
    flashStatus(`Loaded "${meta.name}" template`);
  };

  // Search Location via safe server-side Nominatim proxy
  const handleSearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = searchQuery.trim();
    if (q.length < 2) return;
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch(`/api/geocode/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok) {
        setSearchError(data.error || "Search failed.");
        setSearchResults([]);
        return;
      }
      setSearchResults(Array.isArray(data.results) ? data.results : []);
      if (!data.results?.length) {
        setSearchError("No matching locations found. Try a broader city or district name.");
      }
    } catch {
      setSearchError("Could not reach location search. Click directly on the map instead.");
    } finally {
      setSearching(false);
    }
  };

  const selectSearchResult = (item: GeocodeSearchItem) => {
    setScene((prev) => {
      const newPin: LocationPin = {
        id: uid("pin"),
        label: item.name,
        detail: [item.district, item.country].filter(Boolean).join(", ") || `${item.lat.toFixed(3)}, ${item.lng.toFixed(3)}`,
        district: item.district,
        country: item.country,
        lat: item.lat,
        lng: item.lng,
        color: prev.text.accentColor || "#ef4444",
        style: prev.templateId === "location-callout" ? "target" : "pin",
      };
      return {
        ...prev,
        centerLat: item.lat,
        centerLng: item.lng,
        zoom: Math.max(prev.zoom, 11.2),
        startZoom: Math.min(6.5, prev.startZoom),
        pins: prev.templateId === "multi-location-tracking" || prev.templateId === "location-callout"
          ? [...prev.pins, newPin]
          : [newPin, ...prev.pins.slice(1)],
        text: {
          ...prev.text,
          placeName: item.name,
          district: item.district,
          country: item.country,
        },
      };
    });
    setProgress(0);
    setIsPlaying(true);
    flashStatus(`Focused on ${item.name}`);
  };

  // Handle canvas pointer interactions (Pan / Select / Add Pin / Add Route Point / Draw Region)
  const getCanvasPoint = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pt = getCanvasPoint(e);
    dragRef.current = {
      active: true,
      moved: false,
      startX: pt.x,
      startY: pt.y,
      startLat: scene.centerLat,
      startLng: scene.centerLng,
    };
  };

  const handleCanvasMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!dragRef.current.active || interactionMode !== "pan") return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pt = getCanvasPoint(e);
    const dx = pt.x - dragRef.current.startX;
    const dy = pt.y - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;

    const cam = computeCameraState(scene, progress);
    const startWorld = latLngToWorldPx(dragRef.current.startLat, dragRef.current.startLng, cam.zoom);
    const rad = (-cam.bearingDeg * Math.PI) / 180;
    const rdx = dx * Math.cos(rad) - dy * Math.sin(rad);
    const rdy = dx * Math.sin(rad) + dy * Math.cos(rad);
    const nextCoord = worldPxToLatLng(startWorld.x - rdx, startWorld.y - rdy, cam.zoom);
    setScene((prev) => ({
      ...prev,
      centerLat: nextCoord.lat,
      centerLng: nextCoord.lng,
    }));
  };

  const handleCanvasMouseUp = async (e: React.MouseEvent<HTMLCanvasElement>) => {
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (wasMoved) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const pt = getCanvasPoint(e);
    const cam = computeCameraState(scene, progress);
    const coord = unprojectScreenToLatLng(pt.x, pt.y, cam, canvas.width, canvas.height);

    if (interactionMode === "pin") {
      const pinId = uid("pin");
      const pinColor = PIN_COLORS[scene.pins.length % PIN_COLORS.length];
      const newPin: LocationPin = {
        id: pinId,
        label: `Pin ${scene.pins.length + 1}`,
        detail: `${coord.lat.toFixed(4)}, ${coord.lng.toFixed(4)}`,
        lat: coord.lat,
        lng: coord.lng,
        color: pinColor,
        style: "pin",
        calloutOffset: { x: scene.pins.length % 2 === 0 ? -170 : 170, y: -90 },
      };
      setScene((prev) => ({ ...prev, pins: [...prev.pins, newPin] }));
      setProgress(1);
      flashStatus("Added location pin on map");

      // Best-effort reverse geocode to populate place name, district & country
      try {
        const res = await fetch(`/api/geocode/reverse?lat=${coord.lat}&lng=${coord.lng}`);
        if (res.ok) {
          const { result } = (await res.json()) as { result?: GeocodeSearchItem };
          if (result) {
            setScene((prev) => ({
              ...prev,
              pins: prev.pins.map((p) =>
                p.id === pinId
                  ? {
                      ...p,
                      label: result.name,
                      detail: [result.district, result.country].filter(Boolean).join(", ") || p.detail,
                      district: result.district,
                      country: result.country,
                    }
                  : p
              ),
              text: {
                ...prev.text,
                placeName: result.name || prev.text.placeName,
                district: result.district || prev.text.district,
                country: result.country || prev.text.country,
              },
            }));
          }
        }
      } catch {
        // Silent fallback to coordinates
      }
    } else if (interactionMode === "route") {
      setScene((prev) => {
        if (prev.routes.length === 0) {
          return {
            ...prev,
            routes: [
              {
                id: uid("route"),
                name: "Custom Route",
                color: "#f59e0b",
                width: 4,
                curved: prev.templateId !== "route-tracing",
                dashed: prev.templateId === "route-tracing",
                showMarker: true,
                points: [coord],
              },
            ],
          };
        }
        const [first, ...rest] = prev.routes;
        return {
          ...prev,
          routes: [{ ...first, points: [...first.points, coord] }, ...rest],
        };
      });
      setProgress(1);
      flashStatus("Added route waypoint");
    } else if (interactionMode === "region") {
      setScene((prev) => {
        if (prev.regions.length === 0) {
          return {
            ...prev,
            regions: [
              {
                id: uid("reg"),
                name: "Highlighted Area",
                color: prev.templateId === "district-boundary" ? "#34d399" : "#22d3ee",
                fillOpacity: 0.24,
                glow: true,
                points: [coord],
              },
            ],
          };
        }
        const [first, ...rest] = prev.regions;
        return {
          ...prev,
          regions: [{ ...first, points: [...first.points, coord] }, ...rest],
        };
      });
      setProgress(1);
      flashStatus("Added boundary vertex");
    }
  };

  const handleCanvasWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.5 : -0.5;
    setScene((prev) => ({
      ...prev,
      zoom: Math.max(2, Math.min(17, Number((prev.zoom + delta).toFixed(2)))),
    }));
  };

  // Upload custom map image / Before & After map / Callout pin photo
  const handleCustomMapUpload = (e: React.ChangeEvent<HTMLInputElement>, target: "primary" | "after") => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setScene((prev) =>
      target === "primary"
        ? { ...prev, customMapUrl: url, mapStyle: "custom" }
        : { ...prev, afterMapUrl: url }
    );
    flashStatus(target === "primary" ? "Custom map imported" : "After-comparison map imported");
    e.target.value = "";
  };

  const handlePinPhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const targetId = photoTargetPinIdRef.current;
    if (!file || !targetId) return;
    const url = URL.createObjectURL(file);
    setScene((prev) => ({
      ...prev,
      pins: prev.pins.map((p) => (p.id === targetId ? { ...p, photoUrl: url } : p)),
    }));
    flashStatus("Added photo to location callout");
    e.target.value = "";
  };

  // Export snapshot PNG
  const handleExportPng = () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 720;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    try {
      renderLocationScene(ctx, scene, 1280, 720, progress);
      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(scene.text.placeName || "location-map").replace(/[^a-z0-9-_]+/gi, "_")}.png`;
      a.click();
      flashStatus("Exported high-res PNG snapshot");
    } catch {
      flashStatus("Tip: Import a local map image if remote tiles restrict export.");
    }
  };

  // Render animated WebM video clip and send directly to DrishyaCut timeline
  const handleRenderToTimeline = async () => {
    if (rendering) return;
    setIsPlaying(false);
    setRendering(true);
    setRenderPct(4);

    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = 1280;
    exportCanvas.height = 720;
    const ctx = exportCanvas.getContext("2d");
    if (!ctx) {
      setRendering(false);
      flashStatus("Could not initialize video canvas");
      return;
    }

    // Pre-warm current tiles briefly before recording
    renderLocationScene(ctx, scene, 1280, 720, 0);
    await new Promise((r) => setTimeout(r, 250));

    try {
      const fps = 30;
      const stream = exportCanvas.captureStream(fps);
      const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
        ? "video/webm;codecs=vp9"
        : MediaRecorder.isTypeSupported("video/webm;codecs=vp8")
        ? "video/webm;codecs=vp8"
        : "video/webm";

      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 6_000_000,
      });

      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType.split(";")[0] }));
        recorder.onerror = () => reject(new Error("Recorder failed"));
      });

      const durationMs = Math.max(2000, scene.durationSec * 1000);
      recorder.start();
      const startTime = performance.now();

      await new Promise<void>((resolve) => {
        const step = () => {
          const elapsed = performance.now() - startTime;
          const p = Math.min(1, elapsed / durationMs);
          renderLocationScene(ctx, sceneRef.current, 1280, 720, p);
          setRenderPct(Math.round(p * 100));
          if (p < 1) {
            setTimeout(step, Math.round(1000 / fps));
          } else {
            resolve();
          }
        };
        step();
      });

      recorder.stop();
      const blob = await donePromise;
      const safeTitle = scene.text.placeName
        ? `${scene.text.placeName} - ${activeTemplate.name}`
        : activeTemplate.name;

      await onImportToTimeline({
        blob,
        filename: `${safeTitle.replace(/[^a-z0-9-_]+/gi, "_")}.webm`,
        mimeType: "video/webm",
        durationSec: scene.durationSec,
        title: safeTitle,
      });
      setRendering(false);
      setRenderPct(0);
      onClose();
    } catch (err) {
      console.error("Location studio render error:", err);
      setRendering(false);
      setRenderPct(0);
      flashStatus("Export blocked by remote tiles. Try importing a custom map image or Dark mode.");
    }
  };

  if (!isOpen) return null;

  const updatePin = (id: string, patch: Partial<LocationPin>) => {
    setScene((prev) => ({
      ...prev,
      pins: prev.pins.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }));
  };

  const primaryRoute = scene.routes[0];
  const primaryRegion = scene.regions[0];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4">
      <div className="w-full max-w-[1440px] h-[94vh] bg-[#0e1118] border border-[#262d3f] rounded-2xl shadow-2xl flex flex-col overflow-hidden text-[#e6e8f0]">
        {/* Hidden File Inputs */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleCustomMapUpload(e, "primary")}
        />
        <input
          ref={afterFileInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleCustomMapUpload(e, "after")}
        />
        <input
          ref={pinPhotoInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={handlePinPhotoUpload}
        />

        {/* Top Header */}
        <div className="h-14 shrink-0 bg-[#121621] border-b border-[#23293a] px-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0d2824] border border-[#1c5c50] flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4 text-[#34d399]" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <span>Location Studio</span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#182234] text-[#38bdf8] border border-[#2a3f5f]">
                  {activeTemplate.name}
                </span>
              </div>
              <div className="text-[11px] text-[#7f89a1] truncate">
                Animated newsroom maps, 3D flyovers, routes, boundaries & custom callouts
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {statusMsg && (
              <div className="hidden lg:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#112622] border border-[#1d5449] text-[11px] text-[#6ee7b7]">
                <Sparkles className="w-3 h-3" />
                <span>{statusMsg}</span>
              </div>
            )}
            <button
              onClick={() => fileInputRef.current?.click()}
              className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#191f2d] hover:bg-[#232b3e] border border-[#2c354c] text-xs font-medium text-[#d5dae8] cursor-pointer"
              title="Import your own map or satellite image"
            >
              <Upload className="w-3.5 h-3.5 text-[#38bdf8]" />
              <span>Import Map</span>
            </button>
            <button
              onClick={handleExportPng}
              disabled={rendering}
              className="hidden md:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#191f2d] hover:bg-[#232b3e] border border-[#2c354c] text-xs font-medium text-[#d5dae8] cursor-pointer disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PNG</span>
            </button>
            <button
              onClick={handleRenderToTimeline}
              disabled={rendering}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#e85d35] hover:bg-[#f26d46] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {rendering ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Rendering {renderPct}%</span>
                </>
              ) : (
                <>
                  <Film className="w-3.5 h-3.5" />
                  <span>Add to Timeline</span>
                </>
              )}
            </button>
            <button
              onClick={onClose}
              disabled={rendering}
              className="p-1.5 rounded-lg text-[#8a93ab] hover:text-white hover:bg-[#1e2433] cursor-pointer"
              aria-label="Close Location Studio"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {/* Left Navigation Rail */}
          <div className="w-[74px] shrink-0 bg-[#10131c] border-r border-[#212737] flex flex-col items-center py-2 gap-1">
            {(
              [
                { id: "templates", icon: Layers, label: "Templates" },
                { id: "search", icon: Search, label: "Search" },
                { id: "route", icon: Route, label: "Route" },
                { id: "map", icon: MapIcon, label: "Map" },
                { id: "text", icon: Type, label: "Text" },
                { id: "3d", icon: Box, label: "3D Map" },
              ] as Array<{ id: StudioTab; icon: React.ComponentType<{ className?: string }>; label: string }>
            ).map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setActiveTab(t.id)}
                  className={`w-[60px] py-2.5 rounded-xl flex flex-col items-center gap-1 text-[10px] font-medium transition-colors cursor-pointer ${
                    active
                      ? "bg-[#1a2638] text-[#38bdf8] border border-[#2c4666]"
                      : "text-[#828ba2] hover:text-white hover:bg-[#171c28] border border-transparent"
                  }`}
                >
                  <Icon className="w-4 h-4" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>

          {/* Left Tool Inspector Panel */}
          <div className="w-[310px] shrink-0 bg-[#121621] border-r border-[#23293a] overflow-y-auto p-3 space-y-3">
            {/* TEMPLATES TAB */}
            {activeTab === "templates" && (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#8e98b2]">
                    Map Templates ({LOCATION_TEMPLATES.length})
                  </span>
                </div>
                <div className="space-y-2">
                  {LOCATION_TEMPLATES.map((tpl) => {
                    const isActive = scene.templateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        onClick={() => applyTemplate(tpl.id)}
                        className={`w-full text-left p-2 rounded-xl border transition-all cursor-pointer flex gap-2.5 ${
                          isActive
                            ? "bg-[#182233] border-[#38bdf8]/70 shadow-sm"
                            : "bg-[#161a26] border-[#232a3c] hover:border-[#394563]"
                        }`}
                      >
                        <div className="w-[82px] h-[50px] shrink-0 rounded-md overflow-hidden border border-[#283146]">
                          <TemplateThumb meta={tpl} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11.5px] font-semibold text-white truncate">
                              {tpl.name}
                            </span>
                            {tpl.badge && (
                              <span className="text-[9px] font-bold px-1 py-0.5 rounded bg-[#23324a] text-[#7dd3fc] shrink-0">
                                {tpl.badge}
                              </span>
                            )}
                          </div>
                          <p className="text-[10.5px] text-[#838da6] line-clamp-2 mt-0.5 leading-snug">
                            {tpl.shortDesc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {/* SEARCH & PINS TAB */}
            {activeTab === "search" && (
              <div className="space-y-4">
                <form onSubmit={handleSearch} className="space-y-2">
                  <label className="text-xs font-semibold text-[#cbd5e1] flex items-center gap-1.5">
                    <Search className="w-3.5 h-3.5 text-[#38bdf8]" />
                    Search Location
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="City, district, landmark..."
                      className="flex-1 min-w-0 bg-[#0b0e15] border border-[#2a3247] focus:border-[#38bdf8] rounded-lg px-2.5 py-2 text-xs text-white outline-none"
                    />
                    <button
                      type="submit"
                      disabled={searching}
                      className="px-3 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {searching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : "Find"}
                    </button>
                  </div>
                  {searchError && (
                    <div className="text-[11px] text-[#fca5a5] bg-[#2a1418] border border-[#5c262e] rounded-lg px-2.5 py-1.5">
                      {searchError}
                    </div>
                  )}
                  {searchResults.length > 0 && (
                    <div className="space-y-1 max-h-48 overflow-y-auto pr-0.5">
                      {searchResults.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => selectSearchResult(item)}
                          className="w-full text-left px-2.5 py-2 rounded-lg bg-[#161c29] hover:bg-[#1e293b] border border-[#263147] cursor-pointer"
                        >
                          <div className="text-xs font-semibold text-white truncate">{item.name}</div>
                          <div className="text-[10px] text-[#8390ab] truncate">{item.displayName}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </form>

                {/* Quick Mode Action */}
                <div className="pt-3 border-t border-[#22293b] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#cbd5e1]">
                      Location Pins ({scene.pins.length})
                    </span>
                    <button
                      onClick={() => {
                        setInteractionMode("pin");
                        flashStatus("Click anywhere on the map to drop a pin");
                      }}
                      className="flex items-center gap-1 px-2 py-1 rounded-md bg-[#1a293d] hover:bg-[#243852] border border-[#2e4d70] text-[11px] font-semibold text-[#7dd3fc] cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      Add Location Pin
                    </button>
                  </div>

                  <div className="space-y-2 max-h-[340px] overflow-y-auto pr-0.5">
                    {scene.pins.map((pin) => (
                      <div
                        key={pin.id}
                        className="p-2.5 rounded-xl bg-[#161b27] border border-[#262f44] space-y-2"
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-full shrink-0 border border-white/60"
                            style={{ backgroundColor: pin.color }}
                          />
                          <input
                            type="text"
                            value={pin.label}
                            onChange={(e) => updatePin(pin.id, { label: e.target.value })}
                            className="flex-1 min-w-0 bg-[#0c1018] border border-[#283146] rounded px-2 py-1 text-xs text-white outline-none"
                          />
                          <button
                            onClick={() =>
                              setScene((prev) => ({
                                ...prev,
                                pins: prev.pins.filter((p) => p.id !== pin.id),
                              }))
                            }
                            className="p-1 text-[#7d87a0] hover:text-[#f87171] cursor-pointer"
                            title="Remove pin"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>

                        <input
                          type="text"
                          value={pin.detail}
                          onChange={(e) => updatePin(pin.id, { detail: e.target.value })}
                          placeholder="Event details / subtitle"
                          className="w-full bg-[#0c1018] border border-[#283146] rounded px-2 py-1 text-[11px] text-[#cbd5e1] outline-none"
                        />

                        <div className="flex items-center justify-between gap-2">
                          <select
                            value={pin.style}
                            onChange={(e) => updatePin(pin.id, { style: e.target.value as PinIconStyle })}
                            className="bg-[#0c1018] border border-[#283146] rounded px-1.5 py-1 text-[10.5px] text-[#cbd5e1] outline-none"
                          >
                            <option value="pin">Map Pin</option>
                            <option value="alert">Incident Alert</option>
                            <option value="target">Radar Target</option>
                            <option value="dot">Pulse Dot</option>
                            <option value="camera">Camera Spot</option>
                          </select>

                          <button
                            onClick={() => {
                              photoTargetPinIdRef.current = pin.id;
                              pinPhotoInputRef.current?.click();
                            }}
                            className="flex items-center gap-1 px-2 py-1 rounded bg-[#1f293b] hover:bg-[#2a3850] text-[10px] font-medium text-[#cbd5e1] cursor-pointer"
                          >
                            <ImagePlus className="w-3 h-3 text-[#38bdf8]" />
                            {pin.photoUrl ? "Change Photo" : "Callout Photo"}
                          </button>
                        </div>

                        <div className="flex items-center gap-1">
                          {PIN_COLORS.map((col) => (
                            <button
                              key={col}
                              onClick={() => updatePin(pin.id, { color: col })}
                              className={`w-4 h-4 rounded-full cursor-pointer ${
                                pin.color === col ? "ring-2 ring-white ring-offset-1 ring-offset-[#161b27]" : ""
                              }`}
                              style={{ backgroundColor: col }}
                            />
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* ROUTE & REGION TAB */}
            {activeTab === "route" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#cbd5e1] flex items-center gap-1.5">
                      <Route className="w-3.5 h-3.5 text-[#f59e0b]" />
                      Add Route
                    </span>
                    <button
                      onClick={() => {
                        setInteractionMode("route");
                        flashStatus("Click points on the map to trace a route");
                      }}
                      className={`px-2 py-1 rounded-md text-[10.5px] font-semibold border cursor-pointer ${
                        interactionMode === "route"
                          ? "bg-[#f59e0b]/20 border-[#f59e0b] text-[#fde68a]"
                          : "bg-[#1a2232] border-[#2d3852] text-[#cbd5e1]"
                      }`}
                    >
                      + Click Route Pt
                    </button>
                  </div>

                  {primaryRoute ? (
                    <div className="p-2.5 rounded-xl bg-[#161b27] border border-[#262f44] space-y-2.5">
                      <div className="text-[11px] text-[#94a3b8]">
                        {primaryRoute.points.length} waypoint{primaryRoute.points.length !== 1 ? "s" : ""} connected
                      </div>
                      <div className="flex items-center gap-3 text-[11px]">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={primaryRoute.curved}
                            onChange={(e) =>
                              setScene((prev) => ({
                                ...prev,
                                routes: prev.routes.map((r, i) =>
                                  i === 0 ? { ...r, curved: e.target.checked } : r
                                ),
                              }))
                            }
                          />
                          Curved
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={primaryRoute.dashed}
                            onChange={(e) =>
                              setScene((prev) => ({
                                ...prev,
                                routes: prev.routes.map((r, i) =>
                                  i === 0 ? { ...r, dashed: e.target.checked } : r
                                ),
                              }))
                            }
                          />
                          Dashed
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={primaryRoute.showMarker}
                            onChange={(e) =>
                              setScene((prev) => ({
                                ...prev,
                                routes: prev.routes.map((r, i) =>
                                  i === 0 ? { ...r, showMarker: e.target.checked } : r
                                ),
                              }))
                            }
                          />
                          Arrow
                        </label>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10.5px] text-[#8d97b0] w-12">Width</span>
                        <input
                          type="range"
                          min={2}
                          max={10}
                          step={0.5}
                          value={primaryRoute.width}
                          onChange={(e) =>
                            setScene((prev) => ({
                              ...prev,
                              routes: prev.routes.map((r, i) =>
                                i === 0 ? { ...r, width: Number(e.target.value) } : r
                              ),
                            }))
                          }
                          className="flex-1 accent-[#f59e0b]"
                        />
                      </div>
                      <div className="flex items-center gap-1">
                        {PIN_COLORS.map((col) => (
                          <button
                            key={col}
                            onClick={() =>
                              setScene((prev) => ({
                                ...prev,
                                routes: prev.routes.map((r, i) =>
                                  i === 0 ? { ...r, color: col } : r
                                ),
                              }))
                            }
                            className={`w-4 h-4 rounded-full cursor-pointer ${
                              primaryRoute.color === col ? "ring-2 ring-white" : ""
                            }`}
                            style={{ backgroundColor: col }}
                          />
                        ))}
                      </div>
                      <div className="flex gap-2">
                        <button
                          onClick={() => {
                            if (scene.pins.length >= 2) {
                              setScene((prev) => ({
                                ...prev,
                                routes: [
                                  {
                                    ...primaryRoute,
                                    points: prev.pins.map((p) => ({ lat: p.lat, lng: p.lng })),
                                  },
                                ],
                              }));
                              flashStatus("Connected all pins as route");
                            } else {
                              flashStatus("Add at least 2 pins first");
                            }
                          }}
                          className="flex-1 py-1.5 rounded-md bg-[#202a3f] hover:bg-[#2a3854] text-[10.5px] font-medium cursor-pointer"
                        >
                          Connect All Pins
                        </button>
                        <button
                          onClick={() => setScene((prev) => ({ ...prev, routes: [] }))}
                          className="px-2.5 py-1.5 rounded-md bg-[#2c191d] hover:bg-[#3d2127] text-[10.5px] text-[#fca5a5] cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-[#838da6] bg-[#161b27] border border-dashed border-[#2b3449] rounded-xl p-3">
                      Click <strong>+ Click Route Pt</strong> above and click locations on the map to build an animated route.
                    </div>
                  )}
                </div>

                {/* District / Region Boundary */}
                <div className="pt-3 border-t border-[#22293b] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#cbd5e1] flex items-center gap-1.5">
                      <Pentagon className="w-3.5 h-3.5 text-[#34d399]" />
                      Region / District Boundary
                    </span>
                    <button
                      onClick={() => {
                        setInteractionMode("region");
                        flashStatus("Click vertices on the map to draw a boundary");
                      }}
                      className={`px-2 py-1 rounded-md text-[10.5px] font-semibold border cursor-pointer ${
                        interactionMode === "region"
                          ? "bg-[#10b981]/20 border-[#10b981] text-[#a7f3d0]"
                          : "bg-[#1a2232] border-[#2d3852] text-[#cbd5e1]"
                      }`}
                    >
                      + Draw Border
                    </button>
                  </div>

                  {primaryRegion ? (
                    <div className="p-2.5 rounded-xl bg-[#161b27] border border-[#262f44] space-y-2">
                      <div className="text-[11px] text-[#94a3b8]">
                        {primaryRegion.points.length} border vertices
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-[10.5px] text-[#8d97b0] w-14">Fill</span>
                        <input
                          type="range"
                          min={0}
                          max={0.65}
                          step={0.02}
                          value={primaryRegion.fillOpacity}
                          onChange={(e) =>
                            setScene((prev) => ({
                              ...prev,
                              regions: prev.regions.map((r, i) =>
                                i === 0 ? { ...r, fillOpacity: Number(e.target.value) } : r
                              ),
                            }))
                          }
                          className="flex-1 accent-[#34d399]"
                        />
                      </div>
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                          <input
                            type="checkbox"
                            checked={primaryRegion.glow}
                            onChange={(e) =>
                              setScene((prev) => ({
                                ...prev,
                                regions: prev.regions.map((r, i) =>
                                  i === 0 ? { ...r, glow: e.target.checked } : r
                                ),
                              }))
                            }
                          />
                          Neon Glow Border
                        </label>
                        <button
                          onClick={() => setScene((prev) => ({ ...prev, regions: [] }))}
                          className="text-[10.5px] text-[#fca5a5] hover:underline cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-[11px] text-[#838da6] bg-[#161b27] border border-dashed border-[#2b3449] rounded-xl p-3">
                      Click <strong>+ Draw Border</strong> and click around any district or zone on the map.
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* MAP STYLE & IMPORT TAB */}
            {activeTab === "map" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <span className="text-xs font-semibold text-[#cbd5e1]">Map Style</span>
                  <div className="space-y-1.5">
                    {MAP_STYLES.map((s) => (
                      <button
                        key={s.id}
                        onClick={() => {
                          if (s.id === "custom" && !scene.customMapUrl) {
                            fileInputRef.current?.click();
                            return;
                          }
                          setScene((prev) => ({ ...prev, mapStyle: s.id }));
                        }}
                        className={`w-full text-left px-3 py-2 rounded-lg border cursor-pointer transition-colors ${
                          scene.mapStyle === s.id
                            ? "bg-[#19283c] border-[#38bdf8] text-white"
                            : "bg-[#161b27] border-[#252e42] text-[#cbd5e1] hover:border-[#3b4866]"
                        }`}
                      >
                        <div className="text-xs font-semibold">{s.label}</div>
                        <div className="text-[10px] text-[#828da6]">{s.desc}</div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="pt-3 border-t border-[#22293b] space-y-2">
                  <span className="text-xs font-semibold text-[#cbd5e1]">Import Custom Map</span>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-2.5 rounded-xl bg-[#182233] hover:bg-[#202d44] border border-dashed border-[#3b5d85] text-xs font-semibold text-[#93c5fd] flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Upload className="w-4 h-4" />
                    {scene.customMapUrl ? "Replace Imported Map" : "Upload Map / Screenshot"}
                  </button>

                  {scene.templateId === "before-after-map" && (
                    <div className="space-y-2 pt-2">
                      <button
                        onClick={() => afterFileInputRef.current?.click()}
                        className="w-full py-2 rounded-xl bg-[#272013] hover:bg-[#332a19] border border-dashed border-[#b45309] text-xs font-semibold text-[#fde68a] flex items-center justify-center gap-2 cursor-pointer"
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {scene.afterMapUrl ? "Replace After Map" : "Upload 'After' Comparison Map"}
                      </button>
                      <div className="flex items-center gap-2 text-[11px]">
                        <span className="text-[#8d97b0]">Split</span>
                        <input
                          type="range"
                          min={0.05}
                          max={0.95}
                          step={0.01}
                          value={scene.wipeSplit}
                          onChange={(e) =>
                            setScene((prev) => ({
                              ...prev,
                              autoWipeAnimate: false,
                              wipeSplit: Number(e.target.value),
                            }))
                          }
                          className="flex-1 accent-[#fbbf24]"
                        />
                      </div>
                      <label className="flex items-center gap-2 text-[11px] text-[#cbd5e1] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={scene.autoWipeAnimate}
                          onChange={(e) => setScene((prev) => ({ ...prev, autoWipeAnimate: e.target.checked }))}
                        />
                        Auto-animate split wipe
                      </label>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-[#22293b] space-y-2 text-[11px]">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scene.text.showScaleGrid}
                      onChange={(e) =>
                        setScene((prev) => ({
                          ...prev,
                          text: { ...prev.text, showScaleGrid: e.target.checked },
                        }))
                      }
                    />
                    Tactical coordinate grid
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scene.text.showCoords}
                      onChange={(e) =>
                        setScene((prev) => ({
                          ...prev,
                          text: { ...prev.text, showCoords: e.target.checked },
                        }))
                      }
                    />
                    Live Lat/Lng HUD badge
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scene.text.showCompass}
                      onChange={(e) =>
                        setScene((prev) => ({
                          ...prev,
                          text: { ...prev.text, showCompass: e.target.checked },
                        }))
                      }
                    />
                    Compass rose
                  </label>
                </div>
              </div>
            )}

            {/* TEXT TAB */}
            {activeTab === "text" && (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#cbd5e1]">Add Text & Lower Third</span>
                  <label className="flex items-center gap-1.5 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scene.text.showHeadline}
                      onChange={(e) =>
                        setScene((prev) => ({
                          ...prev,
                          text: { ...prev.text, showHeadline: e.target.checked },
                        }))
                      }
                    />
                    Show
                  </label>
                </div>

                <div>
                  <label className="block text-[10.5px] text-[#8d97b0] mb-1">Badge / Headline</label>
                  <input
                    type="text"
                    value={scene.text.headline}
                    onChange={(e) =>
                      setScene((prev) => ({ ...prev, text: { ...prev.text, headline: e.target.value } }))
                    }
                    className="w-full bg-[#0b0e15] border border-[#2a3247] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#38bdf8]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-[#8d97b0] mb-1">Place Name</label>
                  <input
                    type="text"
                    value={scene.text.placeName}
                    onChange={(e) =>
                      setScene((prev) => ({ ...prev, text: { ...prev.text, placeName: e.target.value } }))
                    }
                    placeholder="e.g. Kathmandu, Pokhara..."
                    className="w-full bg-[#0b0e15] border border-[#2a3247] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#38bdf8]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-[#8d97b0] mb-1">District / Province</label>
                  <input
                    type="text"
                    value={scene.text.district}
                    onChange={(e) =>
                      setScene((prev) => ({ ...prev, text: { ...prev.text, district: e.target.value } }))
                    }
                    className="w-full bg-[#0b0e15] border border-[#2a3247] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#38bdf8]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-[#8d97b0] mb-1">Country</label>
                  <input
                    type="text"
                    value={scene.text.country}
                    onChange={(e) =>
                      setScene((prev) => ({ ...prev, text: { ...prev.text, country: e.target.value } }))
                    }
                    className="w-full bg-[#0b0e15] border border-[#2a3247] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#38bdf8]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-[#8d97b0] mb-1">Position</label>
                  <select
                    value={scene.text.lowerThirdPosition}
                    onChange={(e) =>
                      setScene((prev) => ({
                        ...prev,
                        text: {
                          ...prev.text,
                          lowerThirdPosition: e.target.value as LocationStudioScene["text"]["lowerThirdPosition"],
                        },
                      }))
                    }
                    className="w-full bg-[#0b0e15] border border-[#2a3247] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                  >
                    <option value="bottom-left">Bottom Left</option>
                    <option value="bottom-center">Bottom Center</option>
                    <option value="top-left">Top Left</option>
                  </select>
                </div>

                {scene.templateId === "before-after-map" && (
                  <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#22293b]">
                    <div>
                      <label className="block text-[10px] text-[#8d97b0] mb-1">Left Badge</label>
                      <input
                        type="text"
                        value={scene.text.beforeLabel}
                        onChange={(e) =>
                          setScene((prev) => ({ ...prev, text: { ...prev.text, beforeLabel: e.target.value } }))
                        }
                        className="w-full bg-[#0b0e15] border border-[#2a3247] rounded px-2 py-1 text-xs text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-[#8d97b0] mb-1">Right Badge</label>
                      <input
                        type="text"
                        value={scene.text.afterLabel}
                        onChange={(e) =>
                          setScene((prev) => ({ ...prev, text: { ...prev.text, afterLabel: e.target.value } }))
                        }
                        className="w-full bg-[#0b0e15] border border-[#2a3247] rounded px-2 py-1 text-xs text-white"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-[10.5px] text-[#8d97b0] mb-1.5">Accent Color</label>
                  <div className="flex items-center gap-1.5">
                    {PIN_COLORS.map((col) => (
                      <button
                        key={col}
                        onClick={() =>
                          setScene((prev) => ({ ...prev, text: { ...prev.text, accentColor: col } }))
                        }
                        className={`w-5 h-5 rounded-full cursor-pointer ${
                          scene.text.accentColor === col ? "ring-2 ring-white ring-offset-1 ring-offset-[#121621]" : ""
                        }`}
                        style={{ backgroundColor: col }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 3D MAP & ANIMATION TAB */}
            {activeTab === "3d" && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#cbd5e1] flex items-center gap-1.5">
                    <Box className="w-3.5 h-3.5 text-[#a855f7]" />
                    3D Map Perspective
                  </span>
                  <button
                    onClick={() =>
                      setScene((prev) => ({
                        ...prev,
                        camera3D: {
                          ...prev.camera3D,
                          enabled: !prev.camera3D.enabled,
                          tiltDeg: !prev.camera3D.enabled && prev.camera3D.tiltDeg < 10 ? 48 : prev.camera3D.tiltDeg,
                        },
                      }))
                    }
                    className={`px-2.5 py-1 rounded-md text-[10.5px] font-semibold cursor-pointer ${
                      scene.camera3D.enabled
                        ? "bg-[#a855f7]/25 border border-[#a855f7] text-[#e9d5ff]"
                        : "bg-[#1a2232] border border-[#2d3852] text-[#94a3b8]"
                    }`}
                  >
                    {scene.camera3D.enabled ? "3D ON" : "3D OFF"}
                  </button>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-[#8d97b0]">3D Tilt Pitch</span>
                      <span className="font-mono text-white">{Math.round(scene.camera3D.tiltDeg)}°</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={62}
                      value={scene.camera3D.tiltDeg}
                      onChange={(e) =>
                        setScene((prev) => ({
                          ...prev,
                          camera3D: { ...prev.camera3D, enabled: Number(e.target.value) > 0, tiltDeg: Number(e.target.value) },
                        }))
                      }
                      className="w-full accent-[#a855f7]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-[#8d97b0]">Rotation / Bearing</span>
                      <span className="font-mono text-white">{Math.round(scene.camera3D.bearingDeg)}°</span>
                    </div>
                    <input
                      type="range"
                      min={-180}
                      max={180}
                      value={scene.camera3D.bearingDeg}
                      onChange={(e) =>
                        setScene((prev) => ({
                          ...prev,
                          camera3D: { ...prev.camera3D, enabled: true, bearingDeg: Number(e.target.value) },
                        }))
                      }
                      className="w-full accent-[#38bdf8]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-[#8d97b0]">Start Zoom</span>
                      <span className="font-mono text-white">{scene.startZoom.toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={15}
                      step={0.1}
                      value={scene.startZoom}
                      onChange={(e) => setScene((prev) => ({ ...prev, startZoom: Number(e.target.value) }))}
                      className="w-full accent-[#38bdf8]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-[#8d97b0]">Target Zoom</span>
                      <span className="font-mono text-white">{scene.zoom.toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={17}
                      step={0.1}
                      value={scene.zoom}
                      onChange={(e) => setScene((prev) => ({ ...prev, zoom: Number(e.target.value) }))}
                      className="w-full accent-[#10b981]"
                    />
                  </div>

                  <div>
                    <div className="flex justify-between text-[11px] mb-1">
                      <span className="text-[#8d97b0]">Duration</span>
                      <span className="font-mono text-white">{scene.durationSec}s</span>
                    </div>
                    <input
                      type="range"
                      min={3}
                      max={15}
                      value={scene.durationSec}
                      onChange={(e) => setScene((prev) => ({ ...prev, durationSec: Number(e.target.value) }))}
                      className="w-full accent-[#e85d35]"
                    />
                  </div>

                  <div>
                    <label className="block text-[10.5px] text-[#8d97b0] mb-1">Animation Easing</label>
                    <select
                      value={scene.easing}
                      onChange={(e) =>
                        setScene((prev) => ({ ...prev, easing: e.target.value as LocationStudioScene["easing"] }))
                      }
                      className="w-full bg-[#0b0e15] border border-[#2a3247] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                    >
                      <option value="cinematic">Cinematic Ease In-Out</option>
                      <option value="smooth">Smooth Decelerate</option>
                      <option value="linear">Linear Constant</option>
                    </select>
                  </div>

                  <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scene.camera3D.altitudeGlow}
                      onChange={(e) =>
                        setScene((prev) => ({
                          ...prev,
                          camera3D: { ...prev.camera3D, altitudeGlow: e.target.checked },
                        }))
                      }
                    />
                    Atmospheric horizon glow
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Center Interactive Map Canvas */}
          <div className="flex-1 min-w-0 flex flex-col bg-[#080a0f]">
            {/* Canvas Mode Toolbar */}
            <div className="h-11 shrink-0 bg-[#10131c] border-b border-[#202636] px-3 flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                {(
                  [
                    { id: "pan", icon: MousePointerClick, label: "Select on Map" },
                    { id: "pin", icon: MapPin, label: "Add Location Pin" },
                    { id: "route", icon: Route, label: "Add Route" },
                    { id: "region", icon: Pentagon, label: "Draw Region" },
                  ] as Array<{ id: InteractionMode; icon: React.ComponentType<{ className?: string }>; label: string }>
                ).map((m) => {
                  const Icon = m.icon;
                  const active = interactionMode === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => setInteractionMode(m.id)}
                      className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                        active
                          ? "bg-[#1b2b42] text-[#7dd3fc] border border-[#2f527a]"
                          : "text-[#8a93ab] hover:text-white hover:bg-[#191e2b] border border-transparent"
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      <span className="hidden xl:inline">{m.label}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setScene((prev) => ({ ...prev, zoom: Math.max(2, prev.zoom - 0.8) }))}
                  className="p-1.5 rounded bg-[#181d29] hover:bg-[#232a3b] text-[#cbd5e1] cursor-pointer"
                  title="Zoom out"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-mono text-[#94a3b8] w-10 text-center">
                  {scene.zoom.toFixed(1)}x
                </span>
                <button
                  onClick={() => setScene((prev) => ({ ...prev, zoom: Math.min(17, prev.zoom + 0.8) }))}
                  className="p-1.5 rounded bg-[#181d29] hover:bg-[#232a3b] text-[#cbd5e1] cursor-pointer"
                  title="Zoom in"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() =>
                    setScene((prev) => ({
                      ...prev,
                      camera3D: { ...prev.camera3D, bearingDeg: 0, tiltDeg: prev.camera3D.enabled ? 48 : 0 },
                    }))
                  }
                  className="p-1.5 rounded bg-[#181d29] hover:bg-[#232a3b] text-[#cbd5e1] cursor-pointer"
                  title="Reset North bearing"
                >
                  <Compass className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Canvas Stage */}
            <div className="flex-1 min-h-0 flex items-center justify-center p-3 overflow-hidden relative">
              <div className="relative w-full max-w-[980px] aspect-video rounded-xl overflow-hidden border border-[#283146] shadow-2xl bg-[#070a10]">
                <canvas
                  ref={canvasRef}
                  width={1280}
                  height={720}
                  onMouseDown={handleCanvasMouseDown}
                  onMouseMove={handleCanvasMouseMove}
                  onMouseUp={handleCanvasMouseUp}
                  onMouseLeave={() => {
                    dragRef.current.active = false;
                  }}
                  onWheel={handleCanvasWheel}
                  className={`w-full h-full block ${
                    interactionMode === "pan" ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"
                  }`}
                />
                {interactionMode !== "pan" && (
                  <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-[#090d16]/90 border border-[#38bdf8]/60 text-[11px] font-medium text-[#e0f2fe]">
                    {interactionMode === "pin"
                      ? "Click on the map to place a location pin"
                      : interactionMode === "route"
                      ? "Click on the map to add route waypoints"
                      : "Click around an area to draw its glowing boundary"}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Animation Transport Bar */}
            <div className="h-14 shrink-0 bg-[#111520] border-t border-[#22283a] px-4 flex items-center gap-3">
              <button
                onClick={() => {
                  setProgress(0);
                  setIsPlaying(true);
                }}
                className="p-2 rounded-lg bg-[#1a2030] hover:bg-[#252d42] text-[#cbd5e1] cursor-pointer"
                title="Replay animation"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  if (progress >= 0.99 && !isPlaying) setProgress(0);
                  setIsPlaying((p) => !p);
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#38bdf8] hover:bg-[#5ecbfa] text-[#08101c] text-xs font-bold cursor-pointer"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? "Pause" : "Animate"}</span>
              </button>

              <span className="text-[11px] font-mono text-[#94a3b8] w-12 text-right">
                {(progress * scene.durationSec).toFixed(1)}s
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.002}
                value={progress}
                onChange={(e) => {
                  setIsPlaying(false);
                  setProgress(Number(e.target.value));
                }}
                className="flex-1 accent-[#38bdf8] cursor-pointer"
              />
              <span className="text-[11px] font-mono text-[#64748b] w-10">
                {scene.durationSec.toFixed(0)}s
              </span>

              <button
                onClick={() =>
                  setScene((prev) => ({
                    ...prev,
                    camera3D: {
                      ...prev.camera3D,
                      enabled: !prev.camera3D.enabled,
                      tiltDeg: !prev.camera3D.enabled ? 48 : 0,
                    },
                  }))
                }
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                  scene.camera3D.enabled
                    ? "bg-[#a855f7]/25 border-[#a855f7] text-[#e9d5ff]"
                    : "bg-[#1a2030] border-[#2b344a] text-[#94a3b8]"
                }`}
              >
                3D Map
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
