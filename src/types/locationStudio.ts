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
  | "district-boundary";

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
  wipeSplit: number; // 0 to 1 manual/base split for Before & After
  autoWipeAnimate: boolean;
}

export interface LocationTemplateMeta {
  id: LocationTemplateId;
  name: string;
  category: "Camera" | "Markers" | "Routes" | "Broadcast" | "Comparison" | "Boundaries";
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
