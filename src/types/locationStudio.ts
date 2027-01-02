export type LocationTemplateId =
  | "map-zoom-in"
  | "location-pin"
  | "route-animation"
  | "location-lower-third"
  | "3d-map-flyover"
  | "highlighted-region"
  | "route-tracing"
  | "multi-location-tracking"
  | "before-after-map"
  | "location-callout"
  | "district-boundary"
  | "country-highlight"
  | "street-map-animation"
  | "flag-arc-travel"
  | "continent-glow"
  | "multi-country-compare"
  | "satellite-zone-zoom";

export type MapStyleId = "dark" | "satellite" | "street" | "topo" | "custom";

export type InteractionMode = "pan" | "pin" | "route" | "region";

export type PinIconStyle = "pin" | "alert" | "dot" | "target" | "camera";

export interface GeoCoord {
  lat: number;
  lng: number;
}

export interface LocationPin {
  id: string;
  label: string;
  detail: string;
  district?: string;
  country?: string;
  lat: number;
  lng: number;
  color: string;
  style: PinIconStyle;
  photoUrl?: string;
  calloutOffset?: { x: number; y: number };
}

export interface LocationRoute {
  id: string;
  name: string;
  color: string;
  width: number;
  curved: boolean;
  dashed: boolean;
  showMarker: boolean;
  points: GeoCoord[];
}

export interface RegionPolygon {
  id: string;
  name: string;
  color: string;
  fillOpacity: number;
  glow: boolean;
  points: GeoCoord[];
  /** Additional landmass/island outer rings for countries (from GeoJSON MultiPolygon) */
  extraRings?: GeoCoord[][];
  /** Optional ISO-2 country code and CORS-safe flag texture URL masked inside polygon */
  countryCode?: string;
  flagUrl?: string;
  useFlagMask?: boolean;
  borderColor?: string;
  showLabel?: boolean;
  labelAngleDeg?: number;
  /** Staggered reveal start [0..0.85] for multi-country / continent sequences */
  revealStart?: number;
}

export interface LocationTextConfig {
  showHeadline: boolean;
  headline: string;
  placeName: string;
  district: string;
  country: string;
  showCoords: boolean;
  showScaleGrid: boolean;
  showCompass: boolean;
  accentColor: string;
  lowerThirdPosition: "bottom-left" | "bottom-center" | "top-left";
  beforeLabel: string;
  afterLabel: string;
}

export interface Camera3DConfig {
  enabled: boolean;
  tiltDeg: number; // 0 to 62
  bearingDeg: number; // -180 to 180
  altitudeGlow: boolean;
}

export type ChimeStyle = "bell" | "pop" | "sonar" | "off";

export type ExportSizePresetId =
  | "16:9-hd"
  | "16:9-fhd"
  | "9:16-hd"
  | "9:16-fhd"
  | "1:1"
  | "4:5";

export interface ExportSizePreset {
  id: ExportSizePresetId;
  label: string;
  ratio: string;
  width: number;
  height: number;
  platformHint: string;
}

export const EXPORT_SIZE_PRESETS: ExportSizePreset[] = [
  { id: "16:9-hd", label: "HD 720p", ratio: "16:9", width: 1280, height: 720, platformHint: "YouTube / TV" },
  { id: "16:9-fhd", label: "Full HD 1080p", ratio: "16:9", width: 1920, height: 1080, platformHint: "YouTube / News" },
  { id: "9:16-hd", label: "Vertical HD", ratio: "9:16", width: 720, height: 1280, platformHint: "TikTok / Reels" },
  { id: "9:16-fhd", label: "Vertical 1080p", ratio: "9:16", width: 1080, height: 1920, platformHint: "Shorts / Reels" },
  { id: "1:1", label: "Square", ratio: "1:1", width: 1080, height: 1080, platformHint: "Facebook / IG" },
  { id: "4:5", label: "Portrait Feed", ratio: "4:5", width: 1080, height: 1350, platformHint: "Instagram / FB" },
];

export interface ArrivalSoundConfig {
  enabled: boolean;
  style: ChimeStyle;
  volume: number; // 0 to 1
}

export interface LocationStudioScene {
  templateId: LocationTemplateId;
  mapStyle: MapStyleId;
  customMapUrl: string | null;
  afterMapUrl: string | null; // Optional second image for Before & After Map
  centerLat: number;
  centerLng: number;
  zoom: number; // 1.5 to 17
  startZoom: number; // Used by zoom-in / flyover animation
  durationSec: number;
  easing: "smooth" | "cinematic" | "linear";
  pins: LocationPin[];
  routes: LocationRoute[];
  regions: RegionPolygon[];
  text: LocationTextConfig;
  camera3D: Camera3DConfig;
  sound?: ArrivalSoundConfig;
  autoConnectPins?: boolean;
  showDistances?: boolean;
  pinLabelScale?: number; // 0.7 to 2.2 (default 1.3)
  distanceLabelScale?: number; // 0.7 to 2.2 (default 1.3)
  grayscaleMap?: boolean;
  wipeSplit: number; // 0 to 1 manual/base split for Before & After
  autoWipeAnimate: boolean;
}

export interface LocationTemplateMeta {
  id: LocationTemplateId;
  name: string;
  category: "Camera" | "Markers" | "Routes" | "Broadcast" | "Comparison" | "Boundaries" | "Documentary";
  shortDesc: string;
  accent: string;
  badge?: string;
  createScene: (currentCenter?: { lat: number; lng: number }) => LocationStudioScene;
}

export interface ImportedMapAsset {
  blob: Blob;
  filename: string;
  mimeType: string;
  durationSec: number;
  title: string;
}
