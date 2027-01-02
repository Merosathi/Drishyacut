import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Box,
  ChevronDown,
  Compass,
  Download,
  Film,
  Flag,
  Globe,
  ImagePlus,
  Layers,
  Loader2,
  LocateFixed,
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
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  ChimeStyle,
  EXPORT_SIZE_PRESETS,
  ExportSizePresetId,
  GeoCoord,
  ImportedMapAsset,
  InteractionMode,
  LocationPin,
  LocationStudioScene,
  LocationTemplateId,
  LocationTemplateMeta,
  MapStyleId,
  RegionPolygon,
} from "../types/locationStudio";
import { LOCATION_TEMPLATES } from "../data/locationTemplates";
import {
  computeCameraState,
  latLngToWorldPx,
  preloadSceneAssets,
  renderLocationScene,
  unprojectScreenToLatLng,
  worldPxToLatLng,
} from "../engine/locationCanvasRenderer";
import {
  CHIME_STYLES,
  computeStopArrivalFractions,
  getPreviewAudioContext,
  playArrivalChime,
} from "../utils/mapChimeAudio";
import {
  computeRouteDistanceSummary,
  formatDistance,
  getDistanceSourcePoints,
  haversineMeters,
} from "../utils/geoDistance";
import { GeocodePlaceItem, PointSearchCard } from "./PointSearchCard";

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

interface BoundaryApiResult {
  id: string;
  name: string;
  displayName: string;
  countryCode: string;
  flagUrl: string | null;
  center: GeoCoord;
  boundingBox: [number, number, number, number]; // [south, north, west, east]
  rings: GeoCoord[][];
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
      {meta.id === "country-highlight" && (
        <>
          <polygon
            points="36,24 62,18 86,28 80,50 52,54 32,42"
            fill="#dc2626"
            fillOpacity="0.68"
            stroke="#ffffff"
            strokeWidth="2.4"
          />
          <text x="58" y="40" textAnchor="middle" fill="#ffffff" fontSize="9" fontWeight="900" letterSpacing="1">
            NEPAL
          </text>
        </>
      )}
      {meta.id === "street-map-animation" && (
        <>
          <rect width="120" height="72" fill="#27272a" />
          <path d="M0 24 H120 M0 48 H120 M36 0 V72 M84 0 V72" stroke="#52525b" strokeWidth="1.5" />
          <rect x="82" y="10" width="24" height="18" fill="#facc15" fillOpacity="0.5" stroke="#fef08a" strokeWidth="1.6" />
          <rect x="14" y="46" width="22" height="16" fill="#ef4444" fillOpacity="0.55" stroke="#fca5a5" strokeWidth="1.6" />
          <polyline points="94,28 94,40 58,40 58,54 36,54" fill="none" stroke="#facc15" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {meta.id === "flag-arc-travel" && (
        <>
          <polygon points="74,24 94,22 98,42 84,54 74,40" fill="#f97316" stroke="#fff" strokeWidth="1.2" />
          <polygon points="18,34 38,32 46,48 32,60 18,48" fill="#16a34a" stroke="#fff" strokeWidth="1.2" />
          <path d="M84 30 Q58 6 28 38" fill="none" stroke="#ffffff" strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="58" cy="18" r="3.4" fill="#ffffff" />
        </>
      )}
      {meta.id === "continent-glow" && (
        <>
          <polygon points="18,22 44,20 50,42 32,58 18,44" fill="#15803d" fillOpacity="0.8" stroke="#ffffff" strokeWidth="2" />
          <polygon points="70,18 100,22 96,48 76,56 66,36" fill="#b91c1c" fillOpacity="0.8" stroke="#ffffff" strokeWidth="2" />
        </>
      )}
      {meta.id === "multi-country-compare" && (
        <>
          <polygon points="20,24 44,20 40,48 22,42" fill="#15803d" fillOpacity="0.72" stroke="#fff" strokeWidth="1.5" />
          <polygon points="44,20 68,26 62,58 46,48" fill="#dc2626" fillOpacity="0.72" stroke="#fff" strokeWidth="1.5" />
          <polygon points="62,14 102,16 98,44 68,36" fill="#ea580c" fillOpacity="0.72" stroke="#fff" strokeWidth="1.5" />
        </>
      )}
      {meta.id === "satellite-zone-zoom" && (
        <>
          <rect width="120" height="72" fill="#1f2937" />
          <path d="M0 30 Q40 16 120 0 L120 0 L0 0 Z" fill="#1d4ed8" fillOpacity="0.45" />
          <polygon points="36,48 76,20 88,28 46,58" fill="#d97706" fillOpacity="0.72" stroke="#ffffff" strokeWidth="2.4" />
          <text x="61" y="42" textAnchor="middle" fill="#fff" fontSize="6.5" fontWeight="900" transform="rotate(-34 61 42)">
            ZONE
          </text>
        </>
      )}
    </svg>
  );
}

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Smoothly compute center & zoom so all pinned stops remain clearly framed */
function computeFramingForPins(pins: LocationPin[], fallbackZoom: number) {
  if (pins.length === 0) return null;
  if (pins.length === 1) {
    return { centerLat: pins[0].lat, centerLng: pins[0].lng, zoom: Math.max(10.5, fallbackZoom) };
  }
  const lats = pins.map((p) => p.lat);
  const lngs = pins.map((p) => p.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const dLat = Math.max(0.02, maxLat - minLat);
  const dLng = Math.max(0.02, maxLng - minLng);
  const maxSpan = Math.max(dLat, dLng);
  let zoom = 11.2;
  if (maxSpan > 40) zoom = 3.6;
  else if (maxSpan > 20) zoom = 4.6;
  else if (maxSpan > 10) zoom = 5.6;
  else if (maxSpan > 4) zoom = 6.8;
  else if (maxSpan > 1.8) zoom = 7.8;
  else if (maxSpan > 0.8) zoom = 8.8;
  else if (maxSpan > 0.35) zoom = 9.8;
  else if (maxSpan > 0.14) zoom = 10.8;
  else zoom = 11.8;
  return {
    centerLat: (minLat + maxLat) / 2,
    centerLng: (minLng + maxLng) / 2,
    zoom,
  };
}

/** Sync route points directly to pins array when auto-connect is enabled */
function syncRouteWithPins(prev: LocationStudioScene, nextPins: LocationPin[]): LocationStudioScene["routes"] {
  if (nextPins.length < 2) return prev.routes.length > 0 ? [{ ...prev.routes[0], points: nextPins.map((p) => ({ lat: p.lat, lng: p.lng })) }] : [];
  const base = prev.routes[0];
  return [
    {
      id: base?.id || uid("route"),
      name: base?.name || "Journey Route",
      color: base?.color || "#f59e0b",
      width: base?.width || 4,
      curved: base?.curved ?? prev.templateId !== "route-tracing",
      dashed: base?.dashed ?? prev.templateId === "route-tracing",
      showMarker: true,
      points: nextPins.map((p) => ({ lat: p.lat, lng: p.lng })),
    },
  ];
}

function computeRegionCentroid(points: GeoCoord[]): GeoCoord {
  if (points.length === 0) return { lat: 0, lng: 0 };
  const sum = points.reduce((acc, p) => ({ lat: acc.lat + p.lat, lng: acc.lng + p.lng }), { lat: 0, lng: 0 });
  return { lat: sum.lat / points.length, lng: sum.lng / points.length };
}

function computeZoomForRegions(regions: RegionPolygon[], fallbackZoom = 5): { centerLat: number; centerLng: number; zoom: number } | null {
  const allPts = regions.flatMap((r) => r.points);
  if (allPts.length === 0) return null;
  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;
  for (const p of allPts) {
    if (p.lat < minLat) minLat = p.lat;
    if (p.lat > maxLat) maxLat = p.lat;
    if (p.lng < minLng) minLng = p.lng;
    if (p.lng > maxLng) maxLng = p.lng;
  }
  const span = Math.max(0.03, maxLat - minLat, (maxLng - minLng) * 0.72);
  let zoom = fallbackZoom;
  if (span > 95) zoom = 2.15;
  else if (span > 65) zoom = 2.65;
  else if (span > 42) zoom = 3.2;
  else if (span > 25) zoom = 3.9;
  else if (span > 14) zoom = 4.8;
  else if (span > 7.5) zoom = 5.6;
  else if (span > 3.8) zoom = 6.5;
  else if (span > 1.8) zoom = 7.4;
  else if (span > 0.8) zoom = 8.4;
  else if (span > 0.35) zoom = 9.4;
  else zoom = 10.4;
  return {
    centerLat: (minLat + maxLat) / 2,
    centerLng: (minLng + maxLng) / 2,
    zoom,
  };
}

async function fetchBoundaryForRegion(
  query: string,
  options: {
    id?: string;
    name?: string;
    color: string;
    borderColor?: string;
    fillOpacity?: number;
    glow?: boolean;
    showLabel?: boolean;
    labelAngleDeg?: number;
    useFlagMask?: boolean;
    revealStart?: number;
  }
): Promise<{ region: RegionPolygon; center: GeoCoord; boundingBox: [number, number, number, number] } | null> {
  try {
    const res = await fetch(`/api/geocode/boundary?q=${encodeURIComponent(query)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as { boundary?: BoundaryApiResult };
    const b = data.boundary;
    if (!b || !b.rings?.length || !b.rings[0]?.length) return null;
    const [primary, ...extra] = b.rings;
    return {
      center: b.center,
      boundingBox: b.boundingBox,
      region: {
        id: options.id || uid("reg"),
        name: (options.name || b.name || query).toUpperCase(),
        color: options.color,
        borderColor: options.borderColor ?? "#ffffff",
        fillOpacity: options.fillOpacity ?? 0.62,
        glow: options.glow ?? true,
        showLabel: options.showLabel ?? true,
        labelAngleDeg: options.labelAngleDeg,
        countryCode: b.countryCode || undefined,
        flagUrl: b.flagUrl || undefined,
        useFlagMask: options.useFlagMask ?? false,
        revealStart: options.revealStart ?? 0,
        points: primary,
        extraRings: extra.length > 0 ? extra : undefined,
      },
    };
  } catch {
    return null;
  }
}

export function LocationStudioModal({
  isOpen,
  onClose,
  onImportToTimeline,
}: LocationStudioModalProps) {
  const [activeTab, setActiveTab] = useState<StudioTab>("search");
  const [scene, setScene] = useState<LocationStudioScene>(() => ({
    ...LOCATION_TEMPLATES[2].createScene(), // Default to Route Animation so multi-stop pinning + sound feels instant
    sound: { enabled: true, style: "bell", volume: 0.6 },
    autoConnectPins: true,
  }));
  const [interactionMode, setInteractionMode] = useState<InteractionMode>("pan");
  const [progress, setProgress] = useState(1);
  const [isPlaying, setIsPlaying] = useState(false);
  const [renderVersion, setRenderVersion] = useState(0);

  // Selected export aspect ratio / size (immediately drives live preview frame!)
  const [exportSizeId, setExportSizeId] = useState<ExportSizePresetId>("16:9-hd");
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  // Location / GPS state
  const [locatingGps, setLocatingGps] = useState(false);
  const [gpsPinId, setGpsPinId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [searchResults, setSearchResults] = useState<GeocodeSearchItem[]>([]);

  // Real Country / District Boundary search state
  const [boundaryQuery, setBoundaryQuery] = useState("");
  const [loadingBoundary, setLoadingBoundary] = useState(false);
  const boundaryReqIdRef = useRef(0);

  // Export / Render state
  const [rendering, setRendering] = useState(false);
  const [renderPct, setRenderPct] = useState(0);
  const [renderActionLabel, setRenderActionLabel] = useState("Rendering");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const exportMenuRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const afterFileInputRef = useRef<HTMLInputElement | null>(null);
  const pinPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const photoTargetPinIdRef = useRef<string | null>(null);

  // Track which stops already chimed in current playback cycle
  const triggeredStopsRef = useRef<Set<number>>(new Set());
  const prevProgressRef = useRef<number>(1);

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

  const activeSize = useMemo(
    () => EXPORT_SIZE_PRESETS.find((p) => p.id === exportSizeId) ?? EXPORT_SIZE_PRESETS[0],
    [exportSizeId]
  );

  // Preview canvas uses crisp internal size matching chosen aspect ratio (capped at 1280px long side for 60fps preview)
  const previewDims = useMemo(() => {
    const scale = Math.min(1, 1280 / Math.max(activeSize.width, activeSize.height));
    return {
      width: Math.round(activeSize.width * scale),
      height: Math.round(activeSize.height * scale),
    };
  }, [activeSize]);

  const soundCfg = scene.sound ?? { enabled: true, style: "bell" as ChimeStyle, volume: 0.6 };

  const bumpRender = useCallback(() => {
    setRenderVersion((v) => v + 1);
  }, []);

  const flashStatus = useCallback((msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => {
      setStatusMsg((curr) => (curr === msg ? null : curr));
    }, 3400);
  }, []);

  // Close export popover when clicking outside
  useEffect(() => {
    if (!exportMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [exportMenuOpen]);

  // ESC closes modal
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !rendering) {
        if (exportMenuOpen) setExportMenuOpen(false);
        else onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose, rendering, exportMenuOpen]);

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

  // Live soft arrival chime trigger when playback crosses each pinned stop!
  useEffect(() => {
    if (!isOpen || !isPlaying || rendering) {
      prevProgressRef.current = progress;
      return;
    }
    const prevP = prevProgressRef.current;
    prevProgressRef.current = progress;

    // Reset triggered stops on replay
    if (progress < prevP - 0.1 || progress <= 0.02) {
      triggeredStopsRef.current.clear();
    }

    const sCfg = scene.sound ?? { enabled: true, style: "bell" as ChimeStyle, volume: 0.6 };
    if (!sCfg.enabled || sCfg.style === "off") return;

    const fracs = computeStopArrivalFractions(scene);
    fracs.forEach((f, idx) => {
      if (progress >= f && !triggeredStopsRef.current.has(idx)) {
        triggeredStopsRef.current.add(idx);
        const ctx = getPreviewAudioContext();
        if (ctx) {
          playArrivalChime(ctx, ctx.destination, sCfg.style, sCfg.volume, idx);
        }
      }
    });
  }, [isOpen, isPlaying, rendering, progress, scene]);

  // Draw live preview canvas
  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    renderLocationScene(ctx, scene, canvas.width, canvas.height, progress, bumpRender);
  }, [isOpen, scene, progress, renderVersion, previewDims, bumpRender]);

  const activeTemplate = useMemo(
    () => LOCATION_TEMPLATES.find((t) => t.id === scene.templateId) ?? LOCATION_TEMPLATES[0],
    [scene.templateId]
  );

  const replayAnimation = useCallback(() => {
    triggeredStopsRef.current.clear();
    prevProgressRef.current = 0;
    getPreviewAudioContext();
    setProgress(0);
    setIsPlaying(true);
  }, []);

  const autoLoadBoundariesForTemplate = useCallback(
    async (id: LocationTemplateId) => {
      const reqId = ++boundaryReqIdRef.current;
      const isDocBoundary =
        id === "country-highlight" ||
        id === "flag-arc-travel" ||
        id === "continent-glow" ||
        id === "multi-country-compare" ||
        id === "satellite-zone-zoom";
      if (!isDocBoundary) return;

      setLoadingBoundary(true);
      try {
        if (id === "country-highlight") {
          const res = await fetchBoundaryForRegion("Nepal", {
            id: "ch-nepal",
            name: "NEPAL",
            color: "#dc2626",
            borderColor: "#ffffff",
            fillOpacity: 0.62,
            glow: true,
            showLabel: true,
            revealStart: 0.08,
          });
          if (!res || reqId !== boundaryReqIdRef.current) return;
          const framing = computeZoomForRegions([res.region], 6.4);
          setScene((prev) =>
            prev.templateId !== id
              ? prev
              : {
                  ...prev,
                  centerLat: framing?.centerLat ?? res.center.lat,
                  centerLng: framing?.centerLng ?? res.center.lng,
                  zoom: framing?.zoom ?? 6.4,
                  startZoom: Math.max(2.2, (framing?.zoom ?? 6.4) - 1.6),
                  regions: [res.region],
                }
          );
          replayAnimation();
        } else if (id === "flag-arc-travel") {
          const [inRes, brRes] = await Promise.all([
            fetchBoundaryForRegion("India", {
              id: "fa-in",
              name: "INDIA",
              color: "#f97316",
              borderColor: "#ffffff",
              fillOpacity: 0.94,
              glow: true,
              showLabel: false,
              useFlagMask: true,
              revealStart: 0,
            }),
            fetchBoundaryForRegion("Brazil", {
              id: "fa-br",
              name: "BRAZIL",
              color: "#16a34a",
              borderColor: "#ffffff",
              fillOpacity: 0.94,
              glow: true,
              showLabel: false,
              useFlagMask: true,
              revealStart: 0.48,
            }),
          ]);
          if (reqId !== boundaryReqIdRef.current) return;
          const loaded = [inRes, brRes].filter(Boolean) as NonNullable<typeof inRes>[];
          if (loaded.length === 0) return;
          setScene((prev) => {
            if (prev.templateId !== id) return prev;
            const nextRegions = loaded.map((l) => l.region);
            const nextRoutes =
              loaded.length >= 2
                ? [
                    {
                      id: "flag-arc-1",
                      name: "Global Connection",
                      color: "#ffffff",
                      width: 4,
                      curved: true,
                      dashed: false,
                      showMarker: true,
                      points: [loaded[0].center, loaded[1].center],
                    },
                  ]
                : prev.routes;
            return {
              ...prev,
              centerLat: 6.5,
              centerLng: 13.0,
              zoom: 2.35,
              startZoom: 2.85,
              regions: nextRegions,
              routes: nextRoutes,
            };
          });
          replayAnimation();
        } else if (id === "continent-glow") {
          const [brRes, zaRes] = await Promise.all([
            fetchBoundaryForRegion("Brazil", {
              id: "cg-1",
              name: "BRAZIL",
              color: "#15803d",
              borderColor: "#ffffff",
              fillOpacity: 0.68,
              glow: true,
              showLabel: true,
              revealStart: 0.05,
            }),
            fetchBoundaryForRegion("South Africa", {
              id: "cg-2",
              name: "SOUTH AFRICA",
              color: "#b91c1c",
              borderColor: "#ffffff",
              fillOpacity: 0.68,
              glow: true,
              showLabel: true,
              revealStart: 0.44,
            }),
          ]);
          if (reqId !== boundaryReqIdRef.current) return;
          const loaded = [brRes, zaRes].filter(Boolean) as NonNullable<typeof brRes>[];
          if (loaded.length === 0) return;
          setScene((prev) =>
            prev.templateId !== id
              ? prev
              : {
                  ...prev,
                  centerLat: -14.0,
                  centerLng: -16.0,
                  zoom: 2.35,
                  startZoom: 2.0,
                  regions: loaded.map((l) => l.region),
                }
          );
          replayAnimation();
        } else if (id === "multi-country-compare") {
          const [inRes, pkRes, cnRes] = await Promise.all([
            fetchBoundaryForRegion("India", {
              id: "mc-in",
              name: "INDIA",
              color: "#dc2626",
              borderColor: "#ffffff",
              fillOpacity: 0.6,
              glow: true,
              showLabel: true,
              revealStart: 0.04,
            }),
            fetchBoundaryForRegion("Pakistan", {
              id: "mc-pk",
              name: "PAKISTAN",
              color: "#15803d",
              borderColor: "#ffffff",
              fillOpacity: 0.62,
              glow: true,
              showLabel: true,
              labelAngleDeg: -48,
              revealStart: 0.28,
            }),
            fetchBoundaryForRegion("China", {
              id: "mc-cn",
              name: "CHINA",
              color: "#ea580c",
              borderColor: "#ffffff",
              fillOpacity: 0.58,
              glow: true,
              showLabel: true,
              revealStart: 0.52,
            }),
          ]);
          if (reqId !== boundaryReqIdRef.current) return;
          const loaded = [inRes, pkRes, cnRes].filter(Boolean) as NonNullable<typeof inRes>[];
          if (loaded.length === 0) return;
          setScene((prev) =>
            prev.templateId !== id
              ? prev
              : {
                  ...prev,
                  centerLat: 28.0,
                  centerLng: 86.0,
                  zoom: 3.45,
                  startZoom: 3.0,
                  regions: loaded.map((l) => l.region),
                }
          );
          replayAnimation();
        } else if (id === "satellite-zone-zoom") {
          const gzRes = await fetchBoundaryForRegion("Gaza Strip", {
            id: "szz-1",
            name: "GAZA STRIP",
            color: "#d97706",
            borderColor: "#ffffff",
            fillOpacity: 0.56,
            glow: true,
            showLabel: true,
            labelAngleDeg: -34,
            revealStart: 0.42,
          });
          if (!gzRes || reqId !== boundaryReqIdRef.current) return;
          const framing = computeZoomForRegions([gzRes.region], 10.2);
          setScene((prev) =>
            prev.templateId !== id
              ? prev
              : {
                  ...prev,
                  centerLat: framing?.centerLat ?? gzRes.center.lat,
                  centerLng: framing?.centerLng ?? gzRes.center.lng,
                  zoom: framing?.zoom ?? 10.2,
                  startZoom: 4.8,
                  regions: [gzRes.region],
                }
          );
          replayAnimation();
        }
      } finally {
        if (reqId === boundaryReqIdRef.current) {
          setLoadingBoundary(false);
        }
      }
    },
    [replayAnimation]
  );

  // Add real OSM GeoJSON border + real flag for ANY searched country/province/district
  const handleAddBoundaryBySearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const q = boundaryQuery.trim();
    if (q.length < 2 || loadingBoundary) return;
    setLoadingBoundary(true);
    try {
      const idx = scene.regions.length;
      const color = PIN_COLORS[idx % PIN_COLORS.length];
      const useFlag = scene.templateId === "flag-arc-travel";
      const res = await fetchBoundaryForRegion(q, {
        color,
        borderColor: "#ffffff",
        fillOpacity: useFlag ? 0.94 : 0.62,
        glow: true,
        showLabel: !useFlag,
        useFlagMask: useFlag,
        revealStart: Math.min(0.65, idx * 0.22),
      });
      if (!res) {
        flashStatus(`No exact border polygon found for "${q}". Try a country or district name.`);
        return;
      }
      setScene((prev) => {
        const nextRegions = [...prev.regions, res.region];
        const framing = computeZoomForRegions(nextRegions, prev.zoom);
        const nextRoutes =
          prev.templateId === "flag-arc-travel" && nextRegions.length >= 2
            ? [
                {
                  id: prev.routes[0]?.id || uid("route"),
                  name: "Global Connection",
                  color: "#ffffff",
                  width: 4,
                  curved: true,
                  dashed: false,
                  showMarker: true,
                  points: nextRegions.map((r) => computeRegionCentroid(r.points)),
                },
              ]
            : prev.routes;
        return {
          ...prev,
          centerLat: framing?.centerLat ?? res.center.lat,
          centerLng: framing?.centerLng ?? res.center.lng,
          zoom: framing?.zoom ?? prev.zoom,
          startZoom: Math.max(1.8, (framing?.zoom ?? prev.zoom) - 1.4),
          regions: nextRegions,
          routes: nextRoutes,
          text: {
            ...prev.text,
            placeName: res.region.name,
          },
        };
      });
      setBoundaryQuery("");
      replayAnimation();
      flashStatus(`Highlighted real border: ${res.region.name}`);
    } finally {
      setLoadingBoundary(false);
    }
  };

  const applyTemplate = (id: LocationTemplateId) => {
    const meta = LOCATION_TEMPLATES.find((t) => t.id === id);
    if (!meta) return;
    setScene((prev) => {
      const next = meta.createScene({ lat: prev.centerLat, lng: prev.centerLng });
      return {
        ...next,
        customMapUrl: prev.customMapUrl,
        afterMapUrl: prev.afterMapUrl,
        sound: prev.sound ?? { enabled: true, style: "bell", volume: 0.6 },
        autoConnectPins: prev.autoConnectPins ?? true,
        text: {
          ...next.text,
          placeName: next.text.placeName || prev.text.placeName,
          district: next.text.district || prev.text.district,
          country: next.text.country || prev.text.country,
        },
      };
    });
    setInteractionMode("pan");
    replayAnimation();
    flashStatus(`Loaded "${meta.name}"`);
    void autoLoadBoundariesForTemplate(id);
  };

  // Turn on Browser GPS Location & reverse-geocode current spot
  const handleUseMyLocation = () => {
    if (!("geolocation" in navigator)) {
      flashStatus("Location access is not supported in this browser.");
      return;
    }
    setLocatingGps(true);
    setSearchError(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let name = "My Location";
        let district = "";
        let country = "";
        try {
          const res = await fetch(`/api/geocode/reverse?lat=${lat}&lng=${lng}`);
          if (res.ok) {
            const { result } = (await res.json()) as { result?: GeocodeSearchItem };
            if (result) {
              name = result.name || name;
              district = result.district || "";
              country = result.country || "";
            }
          }
        } catch {
          // Use GPS coordinates if reverse geocode fails
        }
        const pin: LocationPin = {
          id: uid("pin"),
          label: name,
          detail: [district, country].filter(Boolean).join(", ") || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
          district,
          country,
          lat,
          lng,
          color: "#10b981",
          style: "pin",
        };
        setScene((prev) => {
          const nextPins = [pin, ...prev.pins.filter((p) => p.label !== "My Location")];
          const frame = computeFramingForPins(nextPins, 11.4);
          return {
            ...prev,
            centerLat: frame?.centerLat ?? lat,
            centerLng: frame?.centerLng ?? lng,
            zoom: frame?.zoom ?? 11.4,
            startZoom: Math.min(6.8, prev.startZoom),
            pins: nextPins,
            routes: prev.autoConnectPins ? syncRouteWithPins(prev, nextPins) : prev.routes,
            text: { ...prev.text, placeName: name, district, country },
          };
        });
        setLocatingGps(false);
        setActiveTab("search");
        replayAnimation();
        flashStatus(`Location enabled: ${name}`);
      },
      (err) => {
        setLocatingGps(false);
        setSearchError(
          err.code === err.PERMISSION_DENIED
            ? "Location permission denied. Allow location access or search a place below."
            : "Could not detect current location. Please search a place name below."
        );
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 }
    );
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

  // Add a search result as the NEXT sequential stop and auto-connect route!
  const addStopFromSearch = (item: GeocodeSearchItem, mode: "append" | "replace") => {
    setScene((prev) => {
      const newPin: LocationPin = {
        id: uid("pin"),
        label: item.name,
        detail: [item.district, item.country].filter(Boolean).join(", ") || `${item.lat.toFixed(3)}, ${item.lng.toFixed(3)}`,
        district: item.district,
        country: item.country,
        lat: item.lat,
        lng: item.lng,
        color: PIN_COLORS[(mode === "append" ? prev.pins.length : 0) % PIN_COLORS.length],
        style: prev.templateId === "location-callout" ? "target" : "pin",
        calloutOffset: { x: prev.pins.length % 2 === 0 ? -170 : 170, y: -90 },
      };

      const nextPins = mode === "append" ? [...prev.pins, newPin] : [newPin];
      const nextRoutes =
        prev.autoConnectPins && nextPins.length >= 2
          ? syncRouteWithPins(prev, nextPins)
          : mode === "replace" && prev.autoConnectPins
          ? []
          : prev.routes;

      const framing = computeFramingForPins(nextPins, prev.zoom);
      return {
        ...prev,
        centerLat: framing?.centerLat ?? item.lat,
        centerLng: framing?.centerLng ?? item.lng,
        zoom: framing?.zoom ?? Math.max(prev.zoom, 11.2),
        startZoom: Math.min(framing ? framing.zoom - 1.4 : 6.5, prev.startZoom),
        pins: nextPins,
        routes: nextRoutes,
        text: {
          ...prev.text,
          placeName: item.name,
          district: item.district,
          country: item.country,
        },
      };
    });
    // Gentle confirmation chime immediately when pinning a stop!
    const ctx = getPreviewAudioContext();
    if (ctx && soundCfg.enabled && soundCfg.style !== "off") {
      playArrivalChime(ctx, ctx.destination, soundCfg.style, soundCfg.volume * 0.7, mode === "append" ? scene.pins.length : 0);
    }
    replayAnimation();
    flashStatus(mode === "append" ? `Pinned Stop #${scene.pins.length + 1}: ${item.name}` : `Focused on ${item.name}`);
  };

  // Reorder sequential stops up/down
  const movePinOrder = (index: number, dir: -1 | 1) => {
    setScene((prev) => {
      const target = index + dir;
      if (target < 0 || target >= prev.pins.length) return prev;
      const nextPins = [...prev.pins];
      const [moved] = nextPins.splice(index, 1);
      nextPins.splice(target, 0, moved);
      return {
        ...prev,
        pins: nextPins,
        routes: prev.autoConnectPins ? syncRouteWithPins(prev, nextPins) : prev.routes,
      };
    });
  };

  const removePin = (id: string) => {
    setScene((prev) => {
      const nextPins = prev.pins.filter((p) => p.id !== id);
      return {
        ...prev,
        pins: nextPins,
        routes: prev.autoConnectPins ? syncRouteWithPins(prev, nextPins) : prev.routes,
      };
    });
  };

  // Add unlimited sequential Point 1, Point 2, Point 3... cards
  const handleAddBlankPoint = () => {
    const idx = scene.pins.length;
    const last = scene.pins[idx - 1];
    const newPin: LocationPin = {
      id: uid("pin"),
      label: `Point ${idx + 1}`,
      detail: "Search or pick location",
      lat: last ? Number((last.lat + 0.06).toFixed(5)) : scene.centerLat,
      lng: last ? Number((last.lng + 0.09).toFixed(5)) : scene.centerLng,
      color: PIN_COLORS[idx % PIN_COLORS.length],
      style: "pin",
      calloutOffset: { x: idx % 2 === 0 ? -170 : 170, y: -90 },
    };
    setScene((prev) => {
      const nextPins = [...prev.pins, newPin];
      const frame = computeFramingForPins(nextPins, prev.zoom);
      return {
        ...prev,
        centerLat: frame?.centerLat ?? prev.centerLat,
        centerLng: frame?.centerLng ?? prev.centerLng,
        zoom: frame?.zoom ?? prev.zoom,
        pins: nextPins,
        routes: prev.autoConnectPins ? syncRouteWithPins(prev, nextPins) : prev.routes,
      };
    });
    flashStatus(`Added Point ${idx + 1} — search a location right inside it!`);
  };

  // Picking a location RIGHT INSIDE a Point card updates it, auto-connects route, frames all points & AUTO-ANIMATES!
  const handleSelectPointLocation = (pinId: string, item: GeocodePlaceItem) => {
    const stopIdx = Math.max(0, scene.pins.findIndex((p) => p.id === pinId));
    setScene((prev) => {
      const nextPins = prev.pins.map((p) =>
        p.id === pinId
          ? {
              ...p,
              label: item.name,
              detail: [item.district, item.country].filter(Boolean).join(", ") || `${item.lat.toFixed(3)}, ${item.lng.toFixed(3)}`,
              district: item.district,
              country: item.country,
              lat: item.lat,
              lng: item.lng,
            }
          : p
      );
      const nextRoutes =
        prev.autoConnectPins && nextPins.length >= 2
          ? syncRouteWithPins(prev, nextPins)
          : prev.routes;
      const frame = computeFramingForPins(nextPins, prev.zoom);
      return {
        ...prev,
        centerLat: frame?.centerLat ?? item.lat,
        centerLng: frame?.centerLng ?? item.lng,
        zoom: frame?.zoom ?? prev.zoom,
        startZoom: Math.min((frame?.zoom ?? prev.zoom) - 1.5, 9.2),
        pins: nextPins,
        routes: nextRoutes,
        text: {
          ...prev.text,
          placeName: item.name,
          district: item.district || prev.text.district,
          country: item.country || prev.text.country,
        },
      };
    });
    const ctx = getPreviewAudioContext();
    if (ctx && soundCfg.enabled && soundCfg.style !== "off") {
      playArrivalChime(ctx, ctx.destination, soundCfg.style, soundCfg.volume * 0.7, stopIdx);
    }
    replayAnimation();
    flashStatus(`Point ${stopIdx + 1}: ${item.name} — auto-animating!`);
  };

  // Turn on GPS location directly for a specific Point card & AUTO-ANIMATE!
  const handleUseGpsForPoint = (pinId: string) => {
    if (!("geolocation" in navigator)) {
      flashStatus("Location access is not supported in this browser.");
      return;
    }
    setGpsPinId(pinId);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let item: GeocodePlaceItem = {
          id: `gps_${Date.now()}`,
          name: "My Location",
          displayName: `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
          lat,
          lng,
          district: "",
          country: "",
          type: "gps",
        };
        try {
          const res = await fetch(`/api/geocode/reverse?lat=${lat}&lng=${lng}`);
          if (res.ok) {
            const { result } = (await res.json()) as { result?: GeocodePlaceItem };
            if (result) item = { ...result, lat, lng };
          }
        } catch {
          // Fallback to coordinates
        }
        setGpsPinId(null);
        handleSelectPointLocation(pinId, item);
      },
      () => {
        setGpsPinId(null);
        flashStatus("Could not detect GPS location. Type a place name instead.");
      },
      { enableHighAccuracy: true, timeout: 9000, maximumAge: 60000 }
    );
  };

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
      const stopIdx = scene.pins.length;
      const newPin: LocationPin = {
        id: pinId,
        label: `Stop ${stopIdx + 1}`,
        detail: `${coord.lat.toFixed(4)}, ${coord.lng.toFixed(4)}`,
        lat: coord.lat,
        lng: coord.lng,
        color: PIN_COLORS[stopIdx % PIN_COLORS.length],
        style: "pin",
        calloutOffset: { x: stopIdx % 2 === 0 ? -170 : 170, y: -90 },
      };
      setScene((prev) => {
        const nextPins = [...prev.pins, newPin];
        return {
          ...prev,
          pins: nextPins,
          routes: prev.autoConnectPins ? syncRouteWithPins(prev, nextPins) : prev.routes,
        };
      });
      const ctx = getPreviewAudioContext();
      if (ctx && soundCfg.enabled && soundCfg.style !== "off") {
        playArrivalChime(ctx, ctx.destination, soundCfg.style, soundCfg.volume * 0.7, stopIdx);
      }
      setProgress(1);
      flashStatus(`Pinned Stop #${stopIdx + 1} on map`);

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
        // Silent fallback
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

  // Export PNG at exact chosen resolution preset — scaled logically from previewDims for 100% WYSIWYG match
  const handleExportPng = async () => {
    setExportMenuOpen(false);
    const logicalW = previewDims.width;
    const logicalH = previewDims.height;
    const frozenScene = sceneRef.current;

    await preloadSceneAssets(frozenScene, logicalW, logicalH, undefined, 6000);

    const canvas = document.createElement("canvas");
    canvas.width = activeSize.width;
    canvas.height = activeSize.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    try {
      const sx = activeSize.width / logicalW;
      const sy = activeSize.height / logicalH;
      ctx.setTransform(sx, 0, 0, sy, 0, 0);
      renderLocationScene(ctx, frozenScene, logicalW, logicalH, progress);
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      const url = canvas.toDataURL("image/png");
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(frozenScene.text.placeName || "location-map").replace(/[^a-z0-9-_]+/gi, "_")}_${activeSize.width}x${activeSize.height}.png`;
      a.click();
      flashStatus(`Downloaded PNG (${activeSize.width}×${activeSize.height})`);
    } catch {
      flashStatus("Tip: Import a local map image if remote tiles restrict export.");
    }
  };

  // Render animated video matching live preview PIXEL-FOR-PIXEL with ALL tiles/flags preloaded,
  // smooth rAF + requestFrame() pacing, and continuous Opus audio clock for zero muxer corruption!
  // destination = "download" saves file straight to PC, "timeline" imports into DrishyaCut!
  const handleRenderClip = async (destination: "download" | "timeline") => {
    if (rendering) return;
    setExportMenuOpen(false);
    setIsPlaying(false);
    setRendering(true);
    setRenderPct(2);

    const frozenScene = sceneRef.current;
    const logicalW = previewDims.width;
    const logicalH = previewDims.height;
    const outW = activeSize.width;
    const outH = activeSize.height;
    const sx = outW / logicalW;
    const sy = outH / logicalH;

    // Attach canvas temporarily off-screen in DOM so Chromium never throttles or drops frames
    const exportCanvas = document.createElement("canvas");
    exportCanvas.width = outW;
    exportCanvas.height = outH;
    exportCanvas.style.position = "fixed";
    exportCanvas.style.left = "-99999px";
    exportCanvas.style.top = "0";
    exportCanvas.style.pointerEvents = "none";
    document.body.appendChild(exportCanvas);

    const ctx = exportCanvas.getContext("2d", { alpha: false });
    if (!ctx) {
      exportCanvas.remove();
      setRendering(false);
      flashStatus("Could not initialize video canvas");
      return;
    }

    let recordAudioCtx: AudioContext | null = null;
    let keepAliveOsc: OscillatorNode | null = null;
    let mediaStream: MediaStream | null = null;

    try {
      // Step 1: Preload EVERY map tile, flag image, custom map & photo across p = 0..1
      setRenderActionLabel("Loading map");
      await preloadSceneAssets(
        frozenScene,
        logicalW,
        logicalH,
        (frac) => {
          setRenderPct(Math.max(2, Math.round(frac * 20)));
        },
        9000
      );

      // Draw crisp initial frame (p = 0) using exact preview logical coordinate system scaled up to outW × outH
      const drawFrame = (pVal: number) => {
        ctx.setTransform(sx, 0, 0, sy, 0, 0);
        renderLocationScene(ctx, frozenScene, logicalW, logicalH, pVal);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
      };

      drawFrame(0);
      await new Promise((r) => requestAnimationFrame(() => r(undefined)));

      // Verify canvas isn't CORS-tainted before starting recorder
      try {
        exportCanvas.toDataURL("image/png", 0.1);
      } catch {
        throw new Error("TAINTED_CANVAS");
      }

      const fps = 30;
      const frameIntervalMs = 1000 / fps;
      // Prefer manual captureStream(0) + requestFrame() for rock-solid exact frame pacing
      const rawVideoStream = exportCanvas.captureStream(0);
      const videoTrack = rawVideoStream.getVideoTracks()[0] as MediaStreamTrack & {
        requestFrame?: () => void;
      };
      const hasManualFrame = typeof videoTrack?.requestFrame === "function";
      const videoStream = hasManualFrame ? rawVideoStream : exportCanvas.captureStream(fps);
      const activeVideoTrack = videoStream.getVideoTracks()[0] as MediaStreamTrack & {
        requestFrame?: () => void;
      };

      const combinedTracks: MediaStreamTrack[] = [activeVideoTrack];

      const sCfg = frozenScene.sound ?? { enabled: true, style: "bell" as ChimeStyle, volume: 0.6 };
      const shouldRecordSound = sCfg.enabled && sCfg.style !== "off" && sCfg.volume > 0.01;
      let audioDest: MediaStreamAudioDestinationNode | null = null;

      if (shouldRecordSound) {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          recordAudioCtx = new AudioCtx();
          if (recordAudioCtx.state === "suspended") await recordAudioCtx.resume().catch(() => {});
          audioDest = recordAudioCtx.createMediaStreamDestination();

          // Continuous ultra-silent oscillator keeps Chromium's Opus/WebM audio clock ticking from t=0!
          // Without this, silence before the first chime stalls or corrupts muxed WebM timestamps.
          keepAliveOsc = recordAudioCtx.createOscillator();
          const silentGain = recordAudioCtx.createGain();
          silentGain.gain.value = 0.00005;
          keepAliveOsc.frequency.value = 440;
          keepAliveOsc.connect(silentGain);
          silentGain.connect(audioDest);
          keepAliveOsc.start();

          combinedTracks.push(...audioDest.stream.getAudioTracks());
        }
      }

      mediaStream = new MediaStream(combinedTracks);

      // Prefer widely compatible codecs in order (VP8 is rock-solid in Chrome, VLC, CapCut & timeline)
      const preferredTypes = [
        "video/webm;codecs=vp8,opus",
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8",
        "video/webm;codecs=vp9",
        "video/webm",
      ];
      const mimeType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || "video/webm";
      const outputMime = mimeType.split(";")[0] || "video/webm";

      const isFhd = outW * outH >= 1920 * 1000;
      const recorder = new MediaRecorder(mediaStream, {
        mimeType,
        videoBitsPerSecond: isFhd ? 10_000_000 : 6_500_000,
        audioBitsPerSecond: shouldRecordSound ? 128_000 : undefined,
      });

      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunks.push(ev.data);
      };

      const donePromise = new Promise<Blob>((resolve, reject) => {
        recorder.onstop = () => resolve(new Blob(chunks, { type: outputMime }));
        recorder.onerror = () => reject(new Error("Recorder failed"));
      });

      setRenderActionLabel(
        destination === "download" ? `Exporting ${activeSize.ratio}` : "Adding to Timeline"
      );

      const durationMs = Math.max(2000, frozenScene.durationSec * 1000);
      const tailMs = shouldRecordSound ? 600 : 350;
      const totalMs = durationMs + tailMs;
      const arrivalFracs = computeStopArrivalFractions(frozenScene);
      const fired = new Set<number>();

      // Flush chunks every 100ms so no tail frames are dropped
      recorder.start(100);

      // Push initial p = 0 frame cleanly
      drawFrame(0);
      if (hasManualFrame) activeVideoTrack.requestFrame?.();

      const startTime = performance.now();
      let lastFramePush = startTime;

      await new Promise<void>((resolve) => {
        const tick = (now: number) => {
          const elapsed = now - startTime;
          if (elapsed >= totalMs) {
            // Final crisp frame before closing recorder
            drawFrame(1);
            if (hasManualFrame) activeVideoTrack.requestFrame?.();
            setRenderPct(100);
            setTimeout(resolve, 120);
            return;
          }

          if (now - lastFramePush >= frameIntervalMs - 2) {
            lastFramePush = now;
            const p = Math.min(1, elapsed / durationMs);
            drawFrame(p);
            if (hasManualFrame) activeVideoTrack.requestFrame?.();

            if (shouldRecordSound && recordAudioCtx && audioDest) {
              arrivalFracs.forEach((f, idx) => {
                if (p >= f && !fired.has(idx)) {
                  fired.add(idx);
                  playArrivalChime(recordAudioCtx!, audioDest!, sCfg.style, sCfg.volume, idx);
                }
              });
            }

            setRenderPct(Math.min(99, 20 + Math.round(p * 79)));
          }

          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });

      // Request final pending data chunk cleanly before stop
      try {
        recorder.requestData();
      } catch {
        // Ignore if unsupported
      }
      recorder.stop();
      const blob = await donePromise;

      if (!blob || blob.size < 1024) {
        throw new Error("EMPTY_OUTPUT");
      }

      const safeTitle = frozenScene.text.placeName
        ? `${frozenScene.text.placeName} - ${activeTemplate.name}`
        : activeTemplate.name;
      const filename = `${safeTitle.replace(/[^a-z0-9-_]+/gi, "_")}_${outW}x${outH}.webm`;

      if (destination === "download") {
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 6000);
        flashStatus(`Downloaded exact ${outW}×${outH} video!`);
      } else {
        await onImportToTimeline({
          blob,
          filename,
          mimeType: outputMime,
          durationSec: frozenScene.durationSec,
          title: safeTitle,
        });
        onClose();
      }

      setRendering(false);
      setRenderPct(0);
    } catch (err) {
      console.error("Location studio render error:", err);
      setRendering(false);
      setRenderPct(0);
      const isTainted = err instanceof Error && err.message === "TAINTED_CANVAS";
      flashStatus(
        isTainted
          ? "Remote map tiles blocked video export. Try Dark mode or import a custom map image."
          : "Video export failed. Please try again or choose HD 720p."
      );
    } finally {
      try {
        keepAliveOsc?.stop();
        keepAliveOsc?.disconnect();
      } catch {
        // Ignore
      }
      mediaStream?.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // Ignore
        }
      });
      recordAudioCtx?.close().catch(() => {});
      exportCanvas.remove();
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
        <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleCustomMapUpload(e, "primary")} />
        <input ref={afterFileInputRef} type="file" accept="image/*" className="hidden" onChange={(e) => handleCustomMapUpload(e, "after")} />
        <input ref={pinPhotoInputRef} type="file" accept="image/*" className="hidden" onChange={handlePinPhotoUpload} />

        {/* Top Header */}
        <div className="h-14 shrink-0 bg-[#121621] border-b border-[#23293a] px-4 flex items-center justify-between gap-3 relative z-30">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#0d2824] border border-[#1c5c50] flex items-center justify-center shrink-0">
              <MapPin className="w-4 h-4 text-[#34d399]" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white flex items-center gap-2">
                <span>Location Studio</span>
                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#182234] text-[#38bdf8] border border-[#2a3f5f] truncate">
                  {activeTemplate.name}
                </span>
              </div>
              <div className="text-[11px] text-[#7f89a1] truncate hidden sm:block">
                Search or enable GPS, pin sequential stops with soft chime & download in any size
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {statusMsg && (
              <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#112622] border border-[#1d5449] text-[11px] text-[#6ee7b7]">
                <Sparkles className="w-3 h-3" />
                <span>{statusMsg}</span>
              </div>
            )}

            {/* Quick Frame Size Switcher */}
            <select
              value={exportSizeId}
              onChange={(e) => setExportSizeId(e.target.value as ExportSizePresetId)}
              disabled={rendering}
              title="Preview & download aspect ratio / size"
              className="hidden sm:block bg-[#181e2c] hover:bg-[#20283b] border border-[#2c364f] rounded-lg px-2 py-1.5 text-[11px] font-medium text-[#e2e8f0] outline-none cursor-pointer"
            >
              {EXPORT_SIZE_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.ratio} · {p.label} ({p.width}×{p.height})
                </option>
              ))}
            </select>

            {/* Multi-size Download / Export Dropdown */}
            <div className="relative" ref={exportMenuRef}>
              <button
                onClick={() => setExportMenuOpen((v) => !v)}
                disabled={rendering}
                className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#e85d35] hover:bg-[#f26d46] text-white text-xs font-semibold cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                {rendering ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{renderActionLabel} {renderPct}%</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Clip</span>
                    <ChevronDown className="w-3.5 h-3.5 opacity-85" />
                  </>
                )}
              </button>

              {exportMenuOpen && !rendering && (
                <div className="absolute right-0 top-full mt-2 w-[310px] rounded-xl bg-[#141824] border border-[#2e3750] shadow-2xl p-3 space-y-3 z-50">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#8e98b2]">
                      Choose Output Size
                    </span>
                    <span className="text-[10px] font-mono text-[#38bdf8]">
                      {activeSize.width}×{activeSize.height}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {EXPORT_SIZE_PRESETS.map((p) => {
                      const active = p.id === exportSizeId;
                      return (
                        <button
                          key={p.id}
                          onClick={() => setExportSizeId(p.id)}
                          className={`text-left px-2.5 py-2 rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? "bg-[#1a2940] border-[#38bdf8] text-white"
                              : "bg-[#10141f] border-[#252d42] text-[#cbd5e1] hover:border-[#3c4a6b]"
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold">{p.ratio}</span>
                            <span className="text-[9.5px] text-[#7f8aa5]">{p.label}</span>
                          </div>
                          <div className="text-[9.5px] font-mono text-[#94a3b8] mt-0.5">
                            {p.width}×{p.height} · {p.platformHint}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="pt-2 border-t border-[#232a3d] space-y-1.5">
                    <button
                      onClick={() => handleRenderClip("download")}
                      className="w-full flex items-center justify-center gap-2 py-2 rounded-lg bg-[#e85d35] hover:bg-[#f26d46] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download Video (.webm)</span>
                    </button>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        onClick={handleExportPng}
                        className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-[#1b2233] hover:bg-[#242e44] border border-[#2f3b56] text-[11px] font-medium text-[#e2e8f0] cursor-pointer"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-[#38bdf8]" />
                        <span>Save PNG</span>
                      </button>
                      <button
                        onClick={() => handleRenderClip("timeline")}
                        className="flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-[#132924] hover:bg-[#1a3831] border border-[#245e50] text-[11px] font-medium text-[#a7f3d0] cursor-pointer"
                      >
                        <Film className="w-3.5 h-3.5" />
                        <span>Add to Timeline</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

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
                { id: "search", icon: Search, label: "Search" },
                { id: "templates", icon: Layers, label: "Templates" },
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
          <div className="w-[320px] shrink-0 bg-[#121621] border-r border-[#23293a] overflow-y-auto p-3 space-y-3">
            {/* ALL-IN-ONE BUILDER TAB (Template + Map + Points with inline Search/GPS + Text) */}
            {activeTab === "search" && (
              <div className="space-y-3.5">
                {/* 1. Template & Map Style right at top */}
                <div className="p-2.5 rounded-xl bg-[#161b27] border border-[#262f44] space-y-2.5">
                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8e98b2]">
                        Template
                      </label>
                      <button
                        type="button"
                        onClick={() => setActiveTab("templates")}
                        className="text-[10px] text-[#38bdf8] hover:underline cursor-pointer"
                      >
                        Browse visual
                      </button>
                    </div>
                    <select
                      value={scene.templateId}
                      onChange={(e) => applyTemplate(e.target.value as LocationTemplateId)}
                      className="w-full bg-[#0b0f18] border border-[#2a334a] focus:border-[#38bdf8] rounded-lg px-2 py-1.5 text-xs font-medium text-white outline-none cursor-pointer"
                    >
                      {LOCATION_TEMPLATES.map((tpl) => (
                        <option key={tpl.id} value={tpl.id}>
                          {tpl.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8e98b2]">
                        Map Style
                      </span>
                      <button
                        type="button"
                        onClick={() => setScene((prev) => ({ ...prev, grayscaleMap: !prev.grayscaleMap }))}
                        className={`px-1.5 py-0.5 rounded text-[9.5px] font-semibold border cursor-pointer transition-colors ${
                          scene.grayscaleMap
                            ? "bg-[#e2e8f0] border-white text-[#090d16]"
                            : "bg-[#0c1018] border-[#252e42] text-[#8d98b0] hover:text-white"
                        }`}
                        title="High-contrast black & white look for Street Map Animation"
                      >
                        B&W Mode
                      </button>
                    </div>
                    <div className="grid grid-cols-5 gap-1">
                      {(
                        [
                          { id: "dark", label: "Dark" },
                          { id: "satellite", label: "Sat" },
                          { id: "street", label: "Road" },
                          { id: "topo", label: "Map" },
                          { id: "custom", label: "Img" },
                        ] as Array<{ id: MapStyleId; label: string }>
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            if (m.id === "custom" && !scene.customMapUrl) {
                              fileInputRef.current?.click();
                              return;
                            }
                            setScene((prev) => ({ ...prev, mapStyle: m.id }));
                          }}
                          className={`py-1 rounded-md text-[10px] font-semibold border cursor-pointer transition-colors ${
                            scene.mapStyle === m.id
                              ? "bg-[#1c324a] border-[#38bdf8] text-[#e0f2fe]"
                              : "bg-[#0c1018] border-[#252e42] text-[#8d98b0] hover:text-white"
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* 1b. Country / Region Border Highlight & Flag Mask Builder */}
                <div className="p-2.5 rounded-xl bg-[#161b27] border border-[#262f44] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8e98b2] flex items-center gap-1.5">
                      <Globe className="w-3.5 h-3.5 text-[#38bdf8]" />
                      Borders & Flags ({scene.regions.length})
                    </span>
                    {scene.regions.length >= 2 && (
                      <button
                        type="button"
                        onClick={() => {
                          setScene((prev) => ({
                            ...prev,
                            routes: [
                              {
                                id: prev.routes[0]?.id || uid("route"),
                                name: "Global Connection",
                                color: "#ffffff",
                                width: 4,
                                curved: true,
                                dashed: false,
                                showMarker: true,
                                points: prev.regions.map((r) => computeRegionCentroid(r.points)),
                              },
                            ],
                          }));
                          replayAnimation();
                          flashStatus("Connected highlighted borders with curved white arc");
                        }}
                        className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded bg-[#1b2c44] hover:bg-[#243b5c] text-[#7dd3fc] cursor-pointer"
                        title="Draw sweeping white travel arc between highlighted countries"
                      >
                        Arc Link
                      </button>
                    )}
                  </div>

                  <form onSubmit={handleAddBoundaryBySearch} className="flex gap-1.5">
                    <input
                      type="text"
                      value={boundaryQuery}
                      onChange={(e) => setBoundaryQuery(e.target.value)}
                      placeholder="Highlight country/district (e.g. Nepal)"
                      className="flex-1 min-w-0 bg-[#0b0f18] border border-[#2a334a] focus:border-[#38bdf8] rounded-lg px-2 py-1 text-[11px] text-white outline-none"
                    />
                    <button
                      type="submit"
                      disabled={loadingBoundary || boundaryQuery.trim().length < 2}
                      className="px-2 py-1 rounded-lg bg-[#2563eb] hover:bg-[#3b82f6] disabled:opacity-50 text-[10.5px] font-semibold text-white cursor-pointer flex items-center gap-1 shrink-0"
                    >
                      {loadingBoundary ? <Loader2 className="w-3 h-3 animate-spin" /> : <Plus className="w-3 h-3" />}
                      Add
                    </button>
                  </form>

                  {scene.regions.length > 0 && (
                    <div className="space-y-1.5 max-h-[210px] overflow-y-auto pr-0.5">
                      {scene.regions.map((reg, rIdx) => (
                        <div
                          key={reg.id}
                          className="p-2 rounded-lg bg-[#0d111b] border border-[#252f45] space-y-1.5"
                        >
                          <div className="flex items-center gap-1.5">
                            <span
                              className="w-2.5 h-2.5 rounded-full shrink-0"
                              style={{ backgroundColor: reg.color }}
                            />
                            <input
                              type="text"
                              value={reg.name}
                              onChange={(e) =>
                                setScene((prev) => ({
                                  ...prev,
                                  regions: prev.regions.map((item) =>
                                    item.id === reg.id ? { ...item, name: e.target.value } : item
                                  ),
                                }))
                              }
                              className="flex-1 min-w-0 bg-transparent text-[11px] font-semibold text-white outline-none border-b border-transparent focus:border-[#38bdf8]"
                            />
                            {reg.flagUrl && (
                              <button
                                type="button"
                                onClick={() =>
                                  setScene((prev) => ({
                                    ...prev,
                                    regions: prev.regions.map((item) =>
                                      item.id === reg.id
                                        ? {
                                            ...item,
                                            useFlagMask: !item.useFlagMask,
                                            showLabel: item.useFlagMask ? true : false,
                                            fillOpacity: !item.useFlagMask ? 0.94 : 0.62,
                                          }
                                        : item
                                    ),
                                  }))
                                }
                                title="Mask real country flag inside this border"
                                className={`p-1 rounded border cursor-pointer ${
                                  reg.useFlagMask
                                    ? "bg-[#1d3557] border-[#38bdf8] text-[#7dd3fc]"
                                    : "bg-[#161c2a] border-[#28324a] text-[#8d98b0] hover:text-white"
                                }`}
                              >
                                <Flag className="w-3 h-3" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() =>
                                setScene((prev) => ({
                                  ...prev,
                                  regions: prev.regions.filter((item) => item.id !== reg.id),
                                }))
                              }
                              className="p-1 rounded text-[#7f89a1] hover:text-[#fca5a5] cursor-pointer"
                              title="Remove border"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1">
                              {PIN_COLORS.slice(0, 6).map((col) => (
                                <button
                                  key={col}
                                  type="button"
                                  onClick={() =>
                                    setScene((prev) => ({
                                      ...prev,
                                      regions: prev.regions.map((item) =>
                                        item.id === reg.id ? { ...item, color: col } : item
                                      ),
                                    }))
                                  }
                                  className={`w-3.5 h-3.5 rounded-full cursor-pointer ${
                                    reg.color === col ? "ring-1.5 ring-white" : ""
                                  }`}
                                  style={{ backgroundColor: col }}
                                />
                              ))}
                            </div>
                            <div className="flex items-center gap-1.5 text-[9.5px] text-[#94a3b8]">
                              <button
                                type="button"
                                onClick={() =>
                                  setScene((prev) => ({
                                    ...prev,
                                    regions: prev.regions.map((item) =>
                                      item.id === reg.id ? { ...item, showLabel: !(item.showLabel ?? true) } : item
                                    ),
                                  }))
                                }
                                className={`px-1 py-0.5 rounded border cursor-pointer ${
                                  (reg.showLabel ?? true)
                                    ? "border-[#38bdf8]/70 text-[#7dd3fc]"
                                    : "border-[#28324a] text-[#64748b]"
                                }`}
                              >
                                Text
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setScene((prev) => ({
                                    ...prev,
                                    regions: prev.regions.map((item) =>
                                      item.id === reg.id ? { ...item, glow: !item.glow } : item
                                    ),
                                  }))
                                }
                                className={`px-1 py-0.5 rounded border cursor-pointer ${
                                  reg.glow
                                    ? "border-white/60 text-white"
                                    : "border-[#28324a] text-[#64748b]"
                                }`}
                              >
                                Glow
                              </button>
                            </div>
                          </div>

                          {(reg.showLabel ?? true) && (
                            <div className="flex items-center gap-2 text-[9.5px] text-[#8d98b0]">
                              <span className="w-9 shrink-0">Tilt {Math.round(reg.labelAngleDeg ?? 0)}°</span>
                              <input
                                type="range"
                                min={-65}
                                max={65}
                                value={reg.labelAngleDeg ?? 0}
                                onChange={(e) =>
                                  setScene((prev) => ({
                                    ...prev,
                                    regions: prev.regions.map((item) =>
                                      item.id === reg.id
                                        ? { ...item, labelAngleDeg: Number(e.target.value) }
                                        : item
                                    ),
                                  }))
                                }
                                className="flex-1 accent-[#38bdf8]"
                              />
                              <span className="text-[9px] font-mono text-[#64748b]">#{rIdx + 1}</span>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* 2. Turn On GPS Location shortcut */}
                <button
                  onClick={handleUseMyLocation}
                  disabled={locatingGps}
                  className="w-full py-1.5 px-3 rounded-lg bg-[#112824] hover:bg-[#163630] border border-[#206154] text-[11.5px] font-semibold text-[#6ee7b7] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {locatingGps ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Detecting Location...</span>
                    </>
                  ) : (
                    <>
                      <LocateFixed className="w-3.5 h-3.5" />
                      <span>Turn On My Location (GPS)</span>
                    </>
                  )}
                </button>

                {/* 3. Unlimited Points List (each Point has inline Search + GPS + auto-animate!) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#cbd5e1]">
                      Points ({scene.pins.length})
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handleAddBlankPoint}
                        className="flex items-center gap-1 px-2 py-1 rounded-md bg-[#2563eb] hover:bg-[#3b82f6] text-[10.5px] font-semibold text-white cursor-pointer"
                        title="Add Point 3, Point 4, etc."
                      >
                        <Plus className="w-3 h-3" />
                        Add Point
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setInteractionMode("pin");
                          flashStatus(`Click map to place Point ${scene.pins.length + 1}`);
                        }}
                        className="px-1.5 py-1 rounded-md bg-[#1a293d] hover:bg-[#243852] border border-[#2e4d70] text-[10px] font-semibold text-[#7dd3fc] cursor-pointer"
                        title="Click directly on the map"
                      >
                        Map
                      </button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    {scene.pins.map((pin, idx) => {
                      const nextPin = scene.pins[idx + 1];
                      const nextDistLabel = nextPin
                        ? formatDistance(haversineMeters(pin, nextPin))
                        : undefined;
                      return (
                        <PointSearchCard
                          key={pin.id}
                          pin={pin}
                          index={idx}
                          total={scene.pins.length}
                          colors={PIN_COLORS}
                          onChange={updatePin}
                          onSelectLocation={handleSelectPointLocation}
                          onUseGpsForPoint={handleUseGpsForPoint}
                          gpsLoading={gpsPinId === pin.id}
                          onMove={movePinOrder}
                          onRemove={removePin}
                          nextDistanceLabel={nextDistLabel}
                          onUploadPhoto={(id) => {
                            photoTargetPinIdRef.current = id;
                            pinPhotoInputRef.current?.click();
                          }}
                        />
                      );
                    })}
                  </div>

                  {/* Quick auto-connect toggle */}
                  <label className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-[#151a26] border border-[#242c40] text-[10.5px] text-[#cbd5e1] cursor-pointer">
                    <span>Auto-connect points with route</span>
                    <input
                      type="checkbox"
                      checked={Boolean(scene.autoConnectPins)}
                      onChange={(e) => {
                        const on = e.target.checked;
                        setScene((prev) => ({
                          ...prev,
                          autoConnectPins: on,
                          routes: on ? syncRouteWithPins(prev, prev.pins) : prev.routes,
                        }));
                      }}
                    />
                  </label>

                  {/* Live Distance Summary Card (meters < 1 km, km >= 1 km) */}
                  {(() => {
                    const distPts = getDistanceSourcePoints(scene);
                    if (distPts.length < 2) return null;
                    const summary = computeRouteDistanceSummary(distPts);
                    const isMulti = distPts.length >= 3;
                    return (
                      <div className="p-2.5 rounded-xl bg-[#131926] border border-[#283550] space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8e98b2]">
                            Distance ({distPts.length} pts)
                          </span>
                          <label className="flex items-center gap-1.5 text-[10px] text-[#cbd5e1] cursor-pointer">
                            <input
                              type="checkbox"
                              checked={scene.showDistances !== false}
                              onChange={(e) =>
                                setScene((prev) => ({ ...prev, showDistances: e.target.checked }))
                              }
                            />
                            Show on map
                          </label>
                        </div>

                        <div className="grid grid-cols-2 gap-1.5">
                          <div className="px-2 py-1.5 rounded-lg bg-[#0b101b] border border-[#222e47]">
                            <div className="text-[9px] font-semibold uppercase text-[#7f8ba8]">
                              {isMulti ? "Total Route" : "Distance"}
                            </div>
                            <div className="text-xs font-mono font-bold text-white">
                              {formatDistance(summary.totalMeters)}
                            </div>
                          </div>
                          {isMulti && (
                            <div className="px-2 py-1.5 rounded-lg bg-[#0b101b] border border-[#222e47]">
                              <div className="text-[9px] font-semibold uppercase text-[#7f8ba8]">
                                Start → End
                              </div>
                              <div className="text-xs font-mono font-bold text-[#7dd3fc]">
                                {formatDistance(summary.directMeters)}
                              </div>
                            </div>
                          )}
                        </div>

                        {isMulti && (
                          <div className="space-y-1 max-h-24 overflow-y-auto pr-0.5">
                            {summary.legs.map((legM, i) => (
                              <div
                                key={i}
                                className="flex items-center justify-between text-[10px] px-1.5 py-0.5 rounded bg-[#0d1320] text-[#cbd5e1]"
                              >
                                <span className="text-[#8d98b0]">
                                  P{i + 1} → P{i + 2}
                                </span>
                                <span className="font-mono font-semibold text-[#7dd3fc]">
                                  {formatDistance(legM)}
                                </span>
                              </div>
                            ))}
                          </div>
                        )}

                        {/* Live Label & Distance Text Size Sliders */}
                        <div className="pt-2 border-t border-[#222e47] space-y-1.5">
                          <div className="flex items-center gap-2 text-[10px]">
                            <span className="text-[#94a3b8] w-20 shrink-0">Point Text</span>
                            <input
                              type="range"
                              min={0.7}
                              max={2.2}
                              step={0.05}
                              value={scene.pinLabelScale ?? 1.3}
                              onChange={(e) =>
                                setScene((prev) => ({ ...prev, pinLabelScale: Number(e.target.value) }))
                              }
                              className="flex-1 accent-[#38bdf8]"
                            />
                            <span className="font-mono text-[10px] text-white w-8 text-right">
                              {Math.round((scene.pinLabelScale ?? 1.3) * 100)}%
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-[10px]">
                            <span className="text-[#94a3b8] w-20 shrink-0">Dist Text</span>
                            <input
                              type="range"
                              min={0.7}
                              max={2.2}
                              step={0.05}
                              value={scene.distanceLabelScale ?? 1.3}
                              onChange={(e) =>
                                setScene((prev) => ({ ...prev, distanceLabelScale: Number(e.target.value) }))
                              }
                              className="flex-1 accent-[#f59e0b]"
                            />
                            <span className="font-mono text-[10px] text-white w-8 text-right">
                              {Math.round((scene.distanceLabelScale ?? 1.3) * 100)}%
                            </span>
                          </div>
                        </div>
                      </div>
                    );
                  })()}
                </div>

                {/* 4. Compact Text & Title section right in the same panel */}
                <div className="p-2.5 rounded-xl bg-[#161b27] border border-[#262f44] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8e98b2]">
                      Text & Lower Third
                    </span>
                    <label className="flex items-center gap-1 text-[10px] text-[#cbd5e1] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={scene.text.showHeadline}
                        onChange={(e) =>
                          setScene((prev) => ({ ...prev, text: { ...prev.text, showHeadline: e.target.checked } }))
                        }
                      />
                      Show
                    </label>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <input
                      type="text"
                      value={scene.text.headline}
                      onChange={(e) =>
                        setScene((prev) => ({ ...prev, text: { ...prev.text, headline: e.target.value } }))
                      }
                      placeholder="Headline"
                      className="bg-[#0b0f18] border border-[#263047] rounded px-2 py-1 text-[11px] text-white outline-none focus:border-[#38bdf8]"
                    />
                    <input
                      type="text"
                      value={scene.text.placeName}
                      onChange={(e) =>
                        setScene((prev) => ({ ...prev, text: { ...prev.text, placeName: e.target.value } }))
                      }
                      placeholder="Place name"
                      className="bg-[#0b0f18] border border-[#263047] rounded px-2 py-1 text-[11px] text-white outline-none focus:border-[#38bdf8]"
                    />
                    <input
                      type="text"
                      value={scene.text.district}
                      onChange={(e) =>
                        setScene((prev) => ({ ...prev, text: { ...prev.text, district: e.target.value } }))
                      }
                      placeholder="District"
                      className="bg-[#0b0f18] border border-[#263047] rounded px-2 py-1 text-[11px] text-[#cbd5e1] outline-none focus:border-[#38bdf8]"
                    />
                    <input
                      type="text"
                      value={scene.text.country}
                      onChange={(e) =>
                        setScene((prev) => ({ ...prev, text: { ...prev.text, country: e.target.value } }))
                      }
                      placeholder="Country"
                      className="bg-[#0b0f18] border border-[#263047] rounded px-2 py-1 text-[11px] text-[#cbd5e1] outline-none focus:border-[#38bdf8]"
                    />
                  </div>
                </div>

                {/* Keep quick global search hidden-safe note if user cleared all points */}
                {scene.pins.length === 0 && (
                  <form onSubmit={handleSearch} className="space-y-1.5">
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search place to start Point 1..."
                        className="flex-1 min-w-0 bg-[#0b0e15] border border-[#2a3247] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                      />
                      <button
                        type="submit"
                        disabled={searching}
                        className="px-2.5 rounded-lg bg-[#2563eb] text-white text-xs font-semibold cursor-pointer"
                      >
                        Find
                      </button>
                    </div>
                    {searchError && <div className="text-[10.5px] text-[#fca5a5]">{searchError}</div>}
                    {searchResults.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => addStopFromSearch(item, "append")}
                        className="w-full text-left px-2 py-1.5 rounded bg-[#161c29] hover:bg-[#1f293d] text-[11px] text-white cursor-pointer"
                      >
                        {item.name}
                      </button>
                    ))}
                  </form>
                )}
              </div>
            )}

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

            {/* ROUTE & REGION TAB */}
            {activeTab === "route" && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#cbd5e1] flex items-center gap-1.5">
                      <Route className="w-3.5 h-3.5 text-[#f59e0b]" />
                      Route Path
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
                                routes: prev.routes.map((r, i) => (i === 0 ? { ...r, curved: e.target.checked } : r)),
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
                                routes: prev.routes.map((r, i) => (i === 0 ? { ...r, dashed: e.target.checked } : r)),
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
                                routes: prev.routes.map((r, i) => (i === 0 ? { ...r, showMarker: e.target.checked } : r)),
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
                              routes: prev.routes.map((r, i) => (i === 0 ? { ...r, width: Number(e.target.value) } : r)),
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
                                routes: prev.routes.map((r, i) => (i === 0 ? { ...r, color: col } : r)),
                              }))
                            }
                            className={`w-4 h-4 rounded-full cursor-pointer ${primaryRoute.color === col ? "ring-2 ring-white" : ""}`}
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
                                routes: syncRouteWithPins(prev, prev.pins),
                              }));
                              flashStatus("Connected all pinned stops");
                            } else {
                              flashStatus("Pin at least 2 stops first");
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
                      Search & pin stops in order, or click <strong>+ Click Route Pt</strong> to trace on the map.
                    </div>
                  )}
                </div>

                {/* Soft Arrival Sound Settings */}
                <div className="pt-3 border-t border-[#22293b] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#cbd5e1] flex items-center gap-1.5">
                      <Volume2 className="w-3.5 h-3.5 text-[#38bdf8]" />
                      Pin Arrival Sound
                    </span>
                    <button
                      onClick={() => {
                        const ctx = getPreviewAudioContext();
                        if (ctx) playArrivalChime(ctx, ctx.destination, soundCfg.style === "off" ? "bell" : soundCfg.style, soundCfg.volume, 0);
                      }}
                      className="text-[10.5px] px-2 py-0.5 rounded bg-[#1a293d] hover:bg-[#243852] text-[#7dd3fc] cursor-pointer"
                    >
                      Test Sound
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-1.5">
                    {CHIME_STYLES.map((c) => {
                      const active = (soundCfg.enabled ? soundCfg.style : "off") === c.id;
                      return (
                        <button
                          key={c.id}
                          onClick={() => {
                            setScene((prev) => ({
                              ...prev,
                              sound: {
                                enabled: c.id !== "off",
                                style: c.id,
                                volume: prev.sound?.volume ?? 0.6,
                              },
                            }));
                            if (c.id !== "off") {
                              const ctx = getPreviewAudioContext();
                              if (ctx) playArrivalChime(ctx, ctx.destination, c.id, soundCfg.volume, 1);
                            }
                          }}
                          className={`py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer ${
                            active
                              ? "bg-[#1a2940] border-[#38bdf8] text-white"
                              : "bg-[#161b27] border-[#252e42] text-[#94a3b8]"
                          }`}
                        >
                          {c.label}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-[#8d97b0] w-14">Volume</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={soundCfg.volume}
                      onChange={(e) =>
                        setScene((prev) => ({
                          ...prev,
                          sound: { ...soundCfg, volume: Number(e.target.value) },
                        }))
                      }
                      className="flex-1 accent-[#38bdf8]"
                    />
                  </div>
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
                      <div className="text-[11px] text-[#94a3b8]">{primaryRegion.points.length} border vertices</div>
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
                              regions: prev.regions.map((r, i) => (i === 0 ? { ...r, fillOpacity: Number(e.target.value) } : r)),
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
                                regions: prev.regions.map((r, i) => (i === 0 ? { ...r, glow: e.target.checked } : r)),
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
                      Click <strong>+ Draw Border</strong> and trace around any district on the map.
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
                          onChange={(e) => setScene((prev) => ({ ...prev, autoWipeAnimate: false, wipeSplit: Number(e.target.value) }))}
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
                      onChange={(e) => setScene((prev) => ({ ...prev, text: { ...prev.text, showScaleGrid: e.target.checked } }))}
                    />
                    Tactical coordinate grid
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scene.text.showCoords}
                      onChange={(e) => setScene((prev) => ({ ...prev, text: { ...prev.text, showCoords: e.target.checked } }))}
                    />
                    Live Lat/Lng HUD badge
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scene.text.showCompass}
                      onChange={(e) => setScene((prev) => ({ ...prev, text: { ...prev.text, showCompass: e.target.checked } }))}
                    />
                    Compass rose
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scene.showDistances !== false}
                      onChange={(e) => setScene((prev) => ({ ...prev, showDistances: e.target.checked }))}
                    />
                    Distance labels (m / km)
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
                      onChange={(e) => setScene((prev) => ({ ...prev, text: { ...prev.text, showHeadline: e.target.checked } }))}
                    />
                    Show
                  </label>
                </div>

                {/* Quick Map Label Sizing */}
                <div className="p-2.5 rounded-xl bg-[#161b27] border border-[#262f44] space-y-2">
                  <div className="text-[10.5px] font-semibold uppercase tracking-wider text-[#8e98b2]">
                    Map Label Sizes
                  </div>
                  <div className="flex items-center gap-2 text-[10.5px]">
                    <span className="text-[#cbd5e1] w-20 shrink-0">Point Name</span>
                    <input
                      type="range"
                      min={0.7}
                      max={2.2}
                      step={0.05}
                      value={scene.pinLabelScale ?? 1.3}
                      onChange={(e) =>
                        setScene((prev) => ({ ...prev, pinLabelScale: Number(e.target.value) }))
                      }
                      className="flex-1 accent-[#38bdf8]"
                    />
                    <span className="font-mono text-white w-9 text-right">
                      {Math.round((scene.pinLabelScale ?? 1.3) * 100)}%
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-[10.5px]">
                    <span className="text-[#cbd5e1] w-20 shrink-0">Distance</span>
                    <input
                      type="range"
                      min={0.7}
                      max={2.2}
                      step={0.05}
                      value={scene.distanceLabelScale ?? 1.3}
                      onChange={(e) =>
                        setScene((prev) => ({ ...prev, distanceLabelScale: Number(e.target.value) }))
                      }
                      className="flex-1 accent-[#f59e0b]"
                    />
                    <span className="font-mono text-white w-9 text-right">
                      {Math.round((scene.distanceLabelScale ?? 1.3) * 100)}%
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-[10.5px] text-[#8d97b0] mb-1">Badge / Headline</label>
                  <input
                    type="text"
                    value={scene.text.headline}
                    onChange={(e) => setScene((prev) => ({ ...prev, text: { ...prev.text, headline: e.target.value } }))}
                    className="w-full bg-[#0b0e15] border border-[#2a3247] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#38bdf8]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-[#8d97b0] mb-1">Place Name</label>
                  <input
                    type="text"
                    value={scene.text.placeName}
                    onChange={(e) => setScene((prev) => ({ ...prev, text: { ...prev.text, placeName: e.target.value } }))}
                    className="w-full bg-[#0b0e15] border border-[#2a3247] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#38bdf8]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-[#8d97b0] mb-1">District / Province</label>
                  <input
                    type="text"
                    value={scene.text.district}
                    onChange={(e) => setScene((prev) => ({ ...prev, text: { ...prev.text, district: e.target.value } }))}
                    className="w-full bg-[#0b0e15] border border-[#2a3247] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#38bdf8]"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-[#8d97b0] mb-1">Country</label>
                  <input
                    type="text"
                    value={scene.text.country}
                    onChange={(e) => setScene((prev) => ({ ...prev, text: { ...prev.text, country: e.target.value } }))}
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
                        text: { ...prev.text, lowerThirdPosition: e.target.value as LocationStudioScene["text"]["lowerThirdPosition"] },
                      }))
                    }
                    className="w-full bg-[#0b0e15] border border-[#2a3247] rounded-lg px-2.5 py-1.5 text-xs text-white outline-none"
                  >
                    <option value="bottom-left">Bottom Left</option>
                    <option value="bottom-center">Bottom Center</option>
                    <option value="top-left">Top Left</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] text-[#8d97b0] mb-1.5">Accent Color</label>
                  <div className="flex items-center gap-1.5">
                    {PIN_COLORS.map((col) => (
                      <button
                        key={col}
                        onClick={() => setScene((prev) => ({ ...prev, text: { ...prev.text, accentColor: col } }))}
                        className={`w-5 h-5 rounded-full cursor-pointer ${scene.text.accentColor === col ? "ring-2 ring-white ring-offset-1 ring-offset-[#121621]" : ""}`}
                        style={{ backgroundColor: col }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* 3D MAP TAB */}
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
                  <label className="flex items-center gap-2 text-[11px] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={scene.camera3D.altitudeGlow}
                      onChange={(e) => setScene((prev) => ({ ...prev, camera3D: { ...prev.camera3D, altitudeGlow: e.target.checked } }))}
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
                    { id: "pin", icon: MapPin, label: "Pin Next Stop" },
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
                <span className="hidden md:inline text-[10.5px] font-mono text-[#64748b] mr-1">
                  {activeSize.ratio} · {activeSize.width}×{activeSize.height}
                </span>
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

            {/* Canvas Stage — dynamically fits exact selected aspect ratio! */}
            <div className="flex-1 min-h-0 flex items-center justify-center p-3 overflow-hidden relative">
              <div
                className="relative max-w-full max-h-full rounded-xl overflow-hidden border border-[#283146] shadow-2xl bg-[#070a10] flex items-center justify-center"
                style={{
                  aspectRatio: `${activeSize.width} / ${activeSize.height}`,
                  height: activeSize.height > activeSize.width ? "100%" : undefined,
                  width: activeSize.width >= activeSize.height ? "100%" : undefined,
                }}
              >
                <canvas
                  ref={canvasRef}
                  width={previewDims.width}
                  height={previewDims.height}
                  onMouseDown={handleCanvasMouseDown}
                  onMouseMove={handleCanvasMouseMove}
                  onMouseUp={handleCanvasMouseUp}
                  onMouseLeave={() => {
                    dragRef.current.active = false;
                  }}
                  onWheel={handleCanvasWheel}
                  className={`w-full h-full block object-contain ${
                    interactionMode === "pan" ? "cursor-grab active:cursor-grabbing" : "cursor-crosshair"
                  }`}
                />
                {interactionMode !== "pan" && (
                  <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-[#090d16]/90 border border-[#38bdf8]/60 text-[11px] font-medium text-[#e0f2fe] whitespace-nowrap">
                    {interactionMode === "pin"
                      ? `Click map to pin Stop #${scene.pins.length + 1}`
                      : interactionMode === "route"
                      ? "Click on the map to add route waypoints"
                      : "Click around an area to draw its glowing boundary"}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Animation Transport & Sound Bar */}
            <div className="h-14 shrink-0 bg-[#111520] border-t border-[#22283a] px-4 flex items-center gap-3">
              <button
                onClick={replayAnimation}
                className="p-2 rounded-lg bg-[#1a2030] hover:bg-[#252d42] text-[#cbd5e1] cursor-pointer"
                title="Replay animation with chimes"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  getPreviewAudioContext();
                  if (progress >= 0.99 && !isPlaying) {
                    triggeredStopsRef.current.clear();
                    prevProgressRef.current = 0;
                    setProgress(0);
                  }
                  setIsPlaying((p) => !p);
                }}
                className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#38bdf8] hover:bg-[#5ecbfa] text-[#08101c] text-xs font-bold cursor-pointer shrink-0"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{isPlaying ? "Pause" : "Animate"}</span>
              </button>

              <span className="text-[11px] font-mono text-[#94a3b8] w-11 text-right shrink-0">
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
                  const val = Number(e.target.value);
                  prevProgressRef.current = val;
                  setProgress(val);
                }}
                className="flex-1 accent-[#38bdf8] cursor-pointer min-w-[80px]"
              />
              <span className="text-[11px] font-mono text-[#64748b] w-8 shrink-0">
                {scene.durationSec.toFixed(0)}s
              </span>

              {/* Quick Chime Sound Toggle */}
              <button
                onClick={() => {
                  const nextOn = !soundCfg.enabled || soundCfg.style === "off";
                  const nextStyle: ChimeStyle = nextOn ? (soundCfg.style === "off" ? "bell" : soundCfg.style) : soundCfg.style;
                  setScene((prev) => ({
                    ...prev,
                    sound: { enabled: nextOn, style: nextStyle, volume: soundCfg.volume },
                  }));
                  if (nextOn) {
                    const ctx = getPreviewAudioContext();
                    if (ctx) playArrivalChime(ctx, ctx.destination, nextStyle, soundCfg.volume, 0);
                  }
                }}
                title={soundCfg.enabled && soundCfg.style !== "off" ? "Arrival chime ON (click to mute)" : "Arrival chime MUTED (click to enable)"}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[11px] font-medium cursor-pointer shrink-0 ${
                  soundCfg.enabled && soundCfg.style !== "off"
                    ? "bg-[#122638] border-[#28567d] text-[#7dd3fc]"
                    : "bg-[#1a2030] border-[#2b344a] text-[#64748b]"
                }`}
              >
                {soundCfg.enabled && soundCfg.style !== "off" ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                <span className="hidden md:inline">
                  {soundCfg.enabled && soundCfg.style !== "off"
                    ? CHIME_STYLES.find((c) => c.id === soundCfg.style)?.label ?? "Chime"
                    : "Muted"}
                </span>
              </button>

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
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer shrink-0 ${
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
