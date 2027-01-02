import {
  GeoCoord,
  LocationPin,
  LocationRoute,
  LocationStudioScene,
  MapStyleId,
  RegionPolygon,
} from "../types/locationStudio";
import { computeStopArrivalFractions } from "../utils/mapChimeAudio";
import {
  computeRouteDistanceSummary,
  formatDistance,
  getDistanceSourcePoints,
  getSegmentMidpointGeo,
  haversineMeters,
} from "../utils/geoDistance";

const TILE_SIZE = 256;

export interface RenderCameraState {
  centerLat: number;
  centerLng: number;
  zoom: number;
  tiltDeg: number;
  bearingDeg: number;
}

export interface ProjectedPoint {
  x: number;
  y: number;
  scale: number;
  visible: boolean;
}

// ---------- In-memory CORS-safe Tile & Image Cache ----------
const tileCache = new Map<string, HTMLImageElement | "loading" | "error">();
const customImageCache = new Map<string, HTMLImageElement | "loading" | "error">();
const MAX_CACHED_TILES = 720;

function pruneTileCache() {
  if (tileCache.size <= MAX_CACHED_TILES) return;
  let drop = tileCache.size - MAX_CACHED_TILES;
  for (const key of tileCache.keys()) {
    tileCache.delete(key);
    drop -= 1;
    if (drop <= 0) break;
  }
}

function getTileUrl(style: MapStyleId, z: number, x: number, y: number): string {
  switch (style) {
    case "satellite":
      return `https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/${z}/${y}/${x}`;
    case "street":
      return `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
    case "topo":
      return `https://basemaps.cartocdn.com/rastertiles/voyager/${z}/${x}/${y}.png`;
    case "dark":
    default:
      return `https://basemaps.cartocdn.com/dark_all/${z}/${x}/${y}.png`;
  }
}

export function getOrLoadTile(
  style: MapStyleId,
  z: number,
  x: number,
  y: number,
  onLoaded?: () => void
): HTMLImageElement | null {
  const maxIdx = Math.pow(2, z);
  if (y < 0 || y >= maxIdx) return null;
  const wrappedX = ((x % maxIdx) + maxIdx) % maxIdx;
  const key = `${style}/${z}/${wrappedX}/${y}`;
  const entry = tileCache.get(key);
  if (entry instanceof HTMLImageElement) return entry;
  if (entry === "loading" || entry === "error") return null;

  pruneTileCache();
  tileCache.set(key, "loading");
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.decoding = "async";
  img.onload = () => {
    tileCache.set(key, img);
    onLoaded?.();
  };
  img.onerror = () => {
    tileCache.set(key, "error");
  };
  img.src = getTileUrl(style, z, wrappedX, y);
  return null;
}

export function getOrLoadImage(url: string | null | undefined, onLoaded?: () => void): HTMLImageElement | null {
  if (!url) return null;
  const entry = customImageCache.get(url);
  if (entry instanceof HTMLImageElement) return entry;
  if (entry === "loading" || entry === "error") return null;

  customImageCache.set(url, "loading");
  const img = new Image();
  if (!url.startsWith("blob:") && !url.startsWith("data:")) {
    img.crossOrigin = "anonymous";
  }
  img.onload = () => {
    customImageCache.set(url, img);
    onLoaded?.();
  };
  img.onerror = () => {
    customImageCache.set(url, "error");
  };
  img.src = url;
  return null;
}

// ---------- Web Mercator Helpers ----------
export function latLngToWorldPx(lat: number, lng: number, zoom: number): { x: number; y: number } {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const clampedLat = Math.max(-85.0511, Math.min(85.0511, lat));
  const sinLat = Math.sin((clampedLat * Math.PI) / 180);
  const x = ((lng + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

export function worldPxToLatLng(wx: number, wy: number, zoom: number): GeoCoord {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (wx / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * wy) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return {
    lat: Math.max(-85, Math.min(85, lat)),
    lng: ((((lng + 180) % 360) + 360) % 360) - 180,
  };
}

// ---------- Easing ----------
export function easeProgress(t: number, mode: LocationStudioScene["easing"]): number {
  const c = Math.max(0, Math.min(1, t));
  if (mode === "linear") return c;
  if (mode === "cinematic") {
    return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
  }
  // smooth cubic-out
  return 1 - Math.pow(1 - c, 3);
}

// ---------- Compute Animated Camera State ----------
export function computeCameraState(scene: LocationStudioScene, progress: number): RenderCameraState {
  const p = Math.max(0, Math.min(1, progress));
  const e = easeProgress(p, scene.easing);

  let zoom = scene.zoom;
  let tiltDeg = scene.camera3D.enabled ? scene.camera3D.tiltDeg : 0;
  let bearingDeg = scene.camera3D.enabled ? scene.camera3D.bearingDeg : 0;
  let centerLat = scene.centerLat;
  let centerLng = scene.centerLng;

  if (scene.templateId === "map-zoom-in") {
    zoom = scene.startZoom + (scene.zoom - scene.startZoom) * easeProgress(Math.min(1, p / 0.72), scene.easing);
  } else if (scene.templateId === "location-pin" || scene.templateId === "location-lower-third") {
    zoom = scene.startZoom + (scene.zoom - scene.startZoom) * easeProgress(Math.min(1, p / 0.55), scene.easing);
  } else if (scene.templateId === "3d-map-flyover") {
    const fly = easeProgress(p, scene.easing);
    zoom = scene.startZoom + (scene.zoom - scene.startZoom) * Math.min(1, fly * 1.15);
    if (scene.camera3D.enabled) {
      tiltDeg = Math.min(62, scene.camera3D.tiltDeg * (0.55 + 0.45 * Math.sin(Math.min(1, p * 1.25) * (Math.PI / 2))));
      bearingDeg = scene.camera3D.bearingDeg + (fly - 0.5) * 34;
    }
    if (scene.pins.length >= 2) {
      const n = scene.pins.length;
      const segFloat = fly * (n - 1);
      const i0 = Math.min(n - 2, Math.floor(segFloat));
      const frac = segFloat - i0;
      const a = scene.pins[i0];
      const b = scene.pins[i0 + 1];
      centerLat = a.lat + (b.lat - a.lat) * frac;
      centerLng = a.lng + (b.lng - a.lng) * frac;
    }
  } else if (
    scene.templateId === "highlighted-region" ||
    scene.templateId === "district-boundary" ||
    scene.templateId === "location-callout" ||
    scene.templateId === "multi-location-tracking" ||
    scene.templateId === "country-highlight" ||
    scene.templateId === "satellite-zone-zoom" ||
    scene.templateId === "continent-glow" ||
    scene.templateId === "multi-country-compare" ||
    scene.templateId === "flag-arc-travel"
  ) {
    const zoomDur = scene.templateId === "satellite-zone-zoom" ? 0.62 : 0.48;
    zoom = scene.startZoom + (scene.zoom - scene.startZoom) * easeProgress(Math.min(1, p / zoomDur), scene.easing);
    if (scene.camera3D.enabled) {
      tiltDeg = scene.camera3D.tiltDeg * (0.65 + 0.35 * e);
      bearingDeg = scene.camera3D.bearingDeg + Math.sin(p * Math.PI) * 5;
    }
  } else if (scene.templateId === "route-animation" || scene.templateId === "route-tracing" || scene.templateId === "street-map-animation") {
    zoom = scene.startZoom + (scene.zoom - scene.startZoom) * easeProgress(Math.min(1, p / 0.38), scene.easing);
  }

  return {
    centerLat,
    centerLng,
    zoom: Math.max(1.5, Math.min(17.5, zoom)),
    tiltDeg: Math.max(0, Math.min(64, tiltDeg)),
    bearingDeg,
  };
}

// ---------- Software 3D Ground-Plane Projection ----------
export function projectFlatOffset(
  dx: number,
  dy: number,
  cam: RenderCameraState,
  width: number,
  height: number
): ProjectedPoint {
  const radB = (cam.bearingDeg * Math.PI) / 180;
  const cosB = Math.cos(radB);
  const sinB = Math.sin(radB);
  const rx = dx * cosB - dy * sinB;
  const ry = dx * sinB + dy * cosB;

  if (cam.tiltDeg <= 0.4) {
    return {
      x: width / 2 + rx,
      y: height / 2 + ry,
      scale: 1,
      visible: true,
    };
  }

  const tilt = (cam.tiltDeg * Math.PI) / 180;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const fov = Math.max(width, height) * 0.95;
  const yTilted = ry * cosT;
  const zTilted = ry * sinT;
  const denom = fov + zTilted;
  if (denom < fov * 0.14) {
    return { x: width / 2 + rx, y: height / 2 + yTilted, scale: 0.1, visible: false };
  }
  const scale = fov / denom;
  return {
    x: width / 2 + rx * scale,
    y: height / 2 + yTilted * scale,
    scale,
    visible: true,
  };
}

export function projectLatLng(
  lat: number,
  lng: number,
  cam: RenderCameraState,
  width: number,
  height: number
): ProjectedPoint {
  const cWorld = latLngToWorldPx(cam.centerLat, cam.centerLng, cam.zoom);
  const pWorld = latLngToWorldPx(lat, lng, cam.zoom);
  return projectFlatOffset(pWorld.x - cWorld.x, pWorld.y - cWorld.y, cam, width, height);
}

export function unprojectScreenToLatLng(
  sx: number,
  sy: number,
  cam: RenderCameraState,
  width: number,
  height: number
): GeoCoord {
  const nx = sx - width / 2;
  const ny = sy - height / 2;

  let rx = nx;
  let ry = ny;

  if (cam.tiltDeg > 0.4) {
    const tilt = (cam.tiltDeg * Math.PI) / 180;
    const cosT = Math.cos(tilt);
    const sinT = Math.sin(tilt);
    const fov = Math.max(width, height) * 0.95;
    const denom = fov * cosT - ny * sinT;
    if (Math.abs(denom) > 1e-3) {
      ry = (ny * fov) / denom;
      const scale = fov / (fov + ry * sinT);
      rx = scale > 0.05 ? nx / scale : nx;
    }
  }

  const radB = (-cam.bearingDeg * Math.PI) / 180;
  const cosB = Math.cos(radB);
  const sinB = Math.sin(radB);
  const dx = rx * cosB - ry * sinB;
  const dy = rx * sinB + ry * cosB;

  const cWorld = latLngToWorldPx(cam.centerLat, cam.centerLng, cam.zoom);
  return worldPxToLatLng(cWorld.x + dx, cWorld.y + dy, cam.zoom);
}

// ---------- Draw Ground Map into Offscreen Flat Buffer ----------
function drawFlatMapLayer(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  style: MapStyleId,
  customMapUrl: string | null,
  cam: RenderCameraState,
  showGrid: boolean,
  onTileLoaded?: () => void
) {
  // Rich dark/tactical base background
  const baseGrad = ctx.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, Math.max(w, h) * 0.72);
  if (style === "street" || style === "topo") {
    baseGrad.addColorStop(0, "#1d2734");
    baseGrad.addColorStop(1, "#0f1520");
  } else if (style === "satellite") {
    baseGrad.addColorStop(0, "#112228");
    baseGrad.addColorStop(1, "#070c11");
  } else {
    baseGrad.addColorStop(0, "#111b28");
    baseGrad.addColorStop(1, "#070a10");
  }
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle fallback coordinate grid (always looks polished before tiles arrive)
  if (showGrid) {
    ctx.save();
    ctx.strokeStyle = style === "street" ? "rgba(148,163,184,0.12)" : "rgba(56,189,248,0.09)";
    ctx.lineWidth = 1;
    const step = 48;
    const cWorld = latLngToWorldPx(cam.centerLat, cam.centerLng, cam.zoom);
    const ox = -((cWorld.x % step) + step) % step;
    const oy = -((cWorld.y % step) + step) % step;
    ctx.beginPath();
    for (let x = ox; x < w; x += step) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
    }
    for (let y = oy; y < h; y += step) {
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
    }
    ctx.stroke();
    ctx.restore();
  }

  // Custom imported map image mode
  if (style === "custom" && customMapUrl) {
    const img = getOrLoadImage(customMapUrl, onTileLoaded);
    if (img) {
      const imgAspect = img.width / Math.max(1, img.height);
      const canvasAspect = w / Math.max(1, h);
      let drawW = w;
      let drawH = h;
      if (imgAspect > canvasAspect) {
        drawH = h;
        drawW = h * imgAspect;
      } else {
        drawW = w;
        drawH = w / imgAspect;
      }
      const zoomFactor = Math.pow(1.16, cam.zoom - 9);
      const scaledW = drawW * Math.max(0.65, Math.min(3.5, zoomFactor));
      const scaledH = drawH * Math.max(0.65, Math.min(3.5, zoomFactor));
      ctx.drawImage(img, (w - scaledW) / 2, (h - scaledH) / 2, scaledW, scaledH);
    }
    return;
  }

  // Standard CORS-safe Mercator Tile Layer
  const z = Math.max(2, Math.min(17, Math.round(cam.zoom)));
  const tileScale = Math.pow(2, cam.zoom - z);
  const effectiveTileSize = TILE_SIZE * tileScale;
  const cWorldZ = latLngToWorldPx(cam.centerLat, cam.centerLng, z);
  const halfCols = Math.ceil((w / 2) / effectiveTileSize) + 2;
  const halfRows = Math.ceil((h / 2) / effectiveTileSize) + 2;
  const cTileX = Math.floor(cWorldZ.x / TILE_SIZE);
  const cTileY = Math.floor(cWorldZ.y / TILE_SIZE);

  ctx.save();
  for (let ty = cTileY - halfRows; ty <= cTileY + halfRows; ty += 1) {
    for (let tx = cTileX - halfCols; tx <= cTileX + halfCols; tx += 1) {
      const tile = getOrLoadTile(style, z, tx, ty, onTileLoaded);
      if (!tile) continue;
      const dx = w / 2 + (tx * TILE_SIZE - cWorldZ.x) * tileScale;
      const dy = h / 2 + (ty * TILE_SIZE - cWorldZ.y) * tileScale;
      ctx.drawImage(tile, dx, dy, effectiveTileSize + 0.7, effectiveTileSize + 0.7);
    }
  }
  ctx.restore();

  // Broadcast dark atmospheric tint for readability on Dark & Satellite maps
  if (style === "dark") {
    ctx.fillStyle = "rgba(8, 13, 22, 0.25)";
    ctx.fillRect(0, 0, w, h);
  } else if (style === "satellite") {
    ctx.fillStyle = "rgba(6, 12, 20, 0.14)";
    ctx.fillRect(0, 0, w, h);
  }
}

// ---------- Offscreen Buffers (reused for 60fps performance) ----------
let flatBuffer: HTMLCanvasElement | null = null;
let afterBuffer: HTMLCanvasElement | null = null;
let rotatedBuffer: HTMLCanvasElement | null = null;

function ensureBuffer(buf: HTMLCanvasElement | null, w: number, h: number): HTMLCanvasElement {
  const c = buf ?? document.createElement("canvas");
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
}

function drawProjectedPlane(
  targetCtx: CanvasRenderingContext2D,
  sourceCanvas: HTMLCanvasElement,
  cam: RenderCameraState,
  width: number,
  height: number
) {
  const bw = sourceCanvas.width;
  const bh = sourceCanvas.height;

  if (cam.tiltDeg <= 0.4 && Math.abs(cam.bearingDeg) <= 0.2) {
    targetCtx.drawImage(sourceCanvas, (width - bw) / 2, (height - bh) / 2);
    return;
  }

  // Rotate into flat target space when bearing != 0
  if (cam.tiltDeg <= 0.4) {
    targetCtx.save();
    targetCtx.translate(width / 2, height / 2);
    targetCtx.rotate((cam.bearingDeg * Math.PI) / 180);
    targetCtx.drawImage(sourceCanvas, -bw / 2, -bh / 2);
    targetCtx.restore();
    return;
  }

  // Perspective scanline slicing for WebGL-free 3D tilt plane
  const tilt = (cam.tiltDeg * Math.PI) / 180;
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);
  const fov = Math.max(width, height) * 0.95;

  const stripCount = Math.min(120, Math.max(70, Math.round(height / 6)));
  const srcHalfH = bh / 2;

  // Create/reuse rotated source once if bearing is set
  let rotSrc = sourceCanvas;
  if (Math.abs(cam.bearingDeg) > 0.2) {
    rotatedBuffer = ensureBuffer(rotatedBuffer, bw, bh);
    const tCtx = rotatedBuffer.getContext("2d");
    if (tCtx) {
      tCtx.clearRect(0, 0, bw, bh);
      tCtx.save();
      tCtx.translate(bw / 2, bh / 2);
      tCtx.rotate((cam.bearingDeg * Math.PI) / 180);
      tCtx.drawImage(sourceCanvas, -bw / 2, -bh / 2);
      tCtx.restore();
      rotSrc = rotatedBuffer;
    }
  }

  for (let i = 0; i < stripCount; i += 1) {
    const sy0 = (i / stripCount) * bh;
    const sy1 = ((i + 1) / stripCount) * bh;
    const ry0 = sy0 - srcHalfH;
    const ry1 = sy1 - srcHalfH;

    const d0 = fov + ry0 * sinT;
    const d1 = fov + ry1 * sinT;
    if (d0 < fov * 0.14 || d1 < fov * 0.14) continue;

    const s0 = fov / d0;
    const s1 = fov / d1;
    const y0 = height / 2 + ry0 * cosT * s0;
    const y1 = height / 2 + ry1 * cosT * s1;
    if (y1 < -10 || y0 > height + 10) continue;

    const midScale = (s0 + s1) / 2;
    const drawW = bw * midScale;
    const drawH = Math.max(1.2, y1 - y0 + 0.9);
    targetCtx.drawImage(rotSrc, 0, sy0, bw, Math.max(1, sy1 - sy0), width / 2 - drawW / 2, y0, drawW, drawH);
  }
}

// ---------- Route Path Sampling ----------
function buildRouteSamples(route: LocationRoute): GeoCoord[] {
  const pts = route.points;
  if (pts.length < 2) return pts;
  if (!route.curved) return pts;

  const samples: GeoCoord[] = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i];
    const b = pts[i + 1];
    const midLat = (a.lat + b.lat) / 2;
    const midLng = (a.lng + b.lng) / 2;
    const dLat = b.lat - a.lat;
    const dLng = b.lng - a.lng;
    const len = Math.hypot(dLat, dLng) || 0.01;
    // gentle perpendicular arc lift
    const ctrlLat = midLat + (dLng / len) * (len * 0.18);
    const ctrlLng = midLng - (dLat / len) * (len * 0.18);
    const steps = 28;
    for (let s = 0; s <= steps; s += 1) {
      if (i > 0 && s === 0) continue;
      const t = s / steps;
      const inv = 1 - t;
      samples.push({
        lat: inv * inv * a.lat + 2 * inv * t * ctrlLat + t * t * b.lat,
        lng: inv * inv * a.lng + 2 * inv * t * ctrlLng + t * t * b.lng,
      });
    }
  }
  return samples;
}

function drawRegion(
  ctx: CanvasRenderingContext2D,
  region: RegionPolygon,
  cam: RenderCameraState,
  width: number,
  height: number,
  progress: number,
  isBoundaryTemplate: boolean,
  isSpotlightTemplate: boolean,
  onLoaded?: () => void
) {
  if (region.points.length < 2) return;

  const rStart = region.revealStart ?? 0;
  const localP = Math.max(0, Math.min(1, (progress - rStart) / Math.max(0.2, 0.55 - rStart * 0.25)));
  if (localP <= 0.005) return;

  const allRingsGeo = [region.points, ...(region.extraRings ?? [])];
  const allRingsProj = allRingsGeo
    .filter((r) => r.length >= 2)
    .map((r) => r.map((pt) => projectLatLng(pt.lat, pt.lng, cam, width, height)));
  if (allRingsProj.length === 0) return;

  const mainProj = allRingsProj[0];
  const reveal = Math.max(0, Math.min(1, localP / 0.85));

  // Bounding box of projected rings for flag texture masking & label placement
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const ring of allRingsProj) {
    for (const pt of ring) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }
  }
  const boxW = Math.max(12, maxX - minX);
  const boxH = Math.max(12, maxY - minY);

  const buildAllRingsPath = () => {
    ctx.beginPath();
    for (const ring of allRingsProj) {
      if (ring.length < 3) continue;
      ctx.moveTo(ring[0].x, ring[0].y);
      for (let i = 1; i < ring.length; i += 1) {
        ctx.lineTo(ring[i].x, ring[i].y);
      }
      ctx.closePath();
    }
  };

  // Optional outer spotlight dim for Highlighted Region Map
  if (isSpotlightTemplate && mainProj.length >= 3) {
    ctx.save();
    ctx.fillStyle = `rgba(3, 6, 12, ${0.58 * Math.min(1, reveal * 1.4)})`;
    ctx.beginPath();
    ctx.rect(0, 0, width, height);
    for (const ring of allRingsProj) {
      if (ring.length < 3) continue;
      ctx.moveTo(ring[0].x, ring[0].y);
      for (let i = 1; i < ring.length; i += 1) ctx.lineTo(ring[i].x, ring[i].y);
      ctx.closePath();
    }
    ctx.fill("evenodd");
    ctx.restore();
  }

  // Dramatic interior fill OR Real Flag Image masked inside the country silhouette!
  if (mainProj.length >= 3) {
    const fillAlpha = Math.min(1, reveal * 1.6);
    if (region.useFlagMask && region.flagUrl) {
      const flagImg = getOrLoadImage(region.flagUrl, onLoaded);
      ctx.save();
      buildAllRingsPath();
      ctx.clip();
      ctx.globalAlpha = Math.min(0.95, (region.fillOpacity + 0.35) * fillAlpha);
      if (flagImg) {
        // Cover-fit flag cleanly inside country bounding box
        const imgAspect = flagImg.width / Math.max(1, flagImg.height);
        const boxAspect = boxW / Math.max(1, boxH);
        let dw = boxW, dh = boxH;
        if (imgAspect > boxAspect) {
          dh = boxH;
          dw = boxH * imgAspect;
        } else {
          dw = boxW;
          dh = boxW / imgAspect;
        }
        ctx.drawImage(flagImg, minX + (boxW - dw) / 2, minY + (boxH - dh) / 2, dw, dh);
      } else {
        ctx.fillStyle = region.color;
        ctx.fillRect(minX, minY, boxW, boxH);
      }
      ctx.restore();
    } else {
      ctx.save();
      buildAllRingsPath();
      ctx.globalAlpha = region.fillOpacity * fillAlpha;
      ctx.fillStyle = region.color;
      ctx.fill();
      // Subtle documentary inner luminance gradient
      const rad = ctx.createRadialGradient(
        (minX + maxX) / 2,
        (minY + maxY) / 2,
        Math.min(boxW, boxH) * 0.08,
        (minX + maxX) / 2,
        (minY + maxY) / 2,
        Math.max(boxW, boxH) * 0.65
      );
      rad.addColorStop(0, "rgba(255,255,255,0.22)");
      rad.addColorStop(1, "rgba(0,0,0,0.25)");
      ctx.globalAlpha = 0.55 * fillAlpha;
      ctx.fillStyle = rad;
      ctx.fill();
      ctx.restore();
    }
  }

  // Progressive animated glowing perimeter trace on primary ring + instant stroke on islands
  const borderCol = region.borderColor || (isBoundaryTemplate ? "#a7f3d0" : region.color);
  const closedPts = mainProj.length >= 3 ? [...mainProj, mainProj[0]] : mainProj;
  let totalLen = 0;
  const segLens: number[] = [];
  for (let i = 0; i < closedPts.length - 1; i += 1) {
    const l = Math.hypot(closedPts[i + 1].x - closedPts[i].x, closedPts[i + 1].y - closedPts[i].y);
    segLens.push(l);
    totalLen += l;
  }
  const targetLen = isBoundaryTemplate ? totalLen * reveal : totalLen * Math.min(1, reveal * 1.35);

  const traceMainPath = () => {
    ctx.beginPath();
    ctx.moveTo(closedPts[0].x, closedPts[0].y);
    let acc = 0;
    for (let i = 0; i < segLens.length; i += 1) {
      const seg = segLens[i];
      if (acc + seg <= targetLen) {
        ctx.lineTo(closedPts[i + 1].x, closedPts[i + 1].y);
        acc += seg;
      } else {
        const frac = seg > 0 ? (targetLen - acc) / seg : 0;
        const hx = closedPts[i].x + (closedPts[i + 1].x - closedPts[i].x) * frac;
        const hy = closedPts[i].y + (closedPts[i + 1].y - closedPts[i].y) * frac;
        ctx.lineTo(hx, hy);
        return { hx, hy };
      }
    }
    return { hx: closedPts[closedPts.length - 1].x, hy: closedPts[closedPts.length - 1].y };
  };

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  if (region.glow) {
    ctx.strokeStyle = borderCol;
    ctx.shadowColor = borderCol;
    ctx.shadowBlur = 18;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 7;
    traceMainPath();
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 3.8;
    traceMainPath();
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = borderCol;
  ctx.lineWidth = 2.4;
  const head = traceMainPath();
  ctx.stroke();

  // Stroke secondary island rings softly once main ring is mostly revealed
  if (allRingsProj.length > 1 && reveal > 0.45) {
    ctx.globalAlpha = Math.min(1, (reveal - 0.45) / 0.55);
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.8;
    for (let r = 1; r < allRingsProj.length; r += 1) {
      const ring = allRingsProj[r];
      if (ring.length < 3) continue;
      ctx.beginPath();
      ctx.moveTo(ring[0].x, ring[0].y);
      for (let i = 1; i < ring.length; i += 1) ctx.lineTo(ring[i].x, ring[i].y);
      ctx.closePath();
      ctx.stroke();
    }
  }

  // Leading spark dot during perimeter trace
  if (targetLen < totalLen - 2 && totalLen > 10) {
    const g = ctx.createRadialGradient(head.hx, head.hy, 1, head.hx, head.hy, 16);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.35, borderCol);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(head.hx, head.hy, 16, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Bold documentary label centered inside the polygon (supports optional angle tilt!)
  if (region.showLabel && region.name && reveal > 0.25 && boxW > 42 && boxH > 26) {
    const labelAlpha = Math.min(1, (reveal - 0.25) / 0.45);
    const labelText = region.name.toUpperCase();
    const fontSize = Math.max(13, Math.min(44, Math.min(boxW / Math.max(4.2, labelText.length * 0.72), boxH * 0.34)));
    // Centroid of primary ring for balanced visual placement
    let cx = 0, cy = 0;
    for (const pt of mainProj) {
      cx += pt.x;
      cy += pt.y;
    }
    cx /= Math.max(1, mainProj.length);
    cy /= Math.max(1, mainProj.length);

    ctx.save();
    ctx.globalAlpha = labelAlpha;
    ctx.translate(cx, cy);
    if (region.labelAngleDeg) {
      ctx.rotate((region.labelAngleDeg * Math.PI) / 180);
    }
    ctx.font = `900 ${Math.round(fontSize)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.shadowColor = "rgba(0, 0, 0, 0.85)";
    ctx.shadowBlur = 12;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = "#ffffff";
    ctx.fillText(labelText, 0, 0);
    ctx.restore();
  }
}

function drawRoute(
  ctx: CanvasRenderingContext2D,
  route: LocationRoute,
  cam: RenderCameraState,
  width: number,
  height: number,
  progress: number
) {
  if (route.points.length < 2) return;
  const samples = buildRouteSamples(route);
  const proj = samples.map((s) => projectLatLng(s.lat, s.lng, cam, width, height));

  let totalLen = 0;
  const segLens: number[] = [];
  for (let i = 0; i < proj.length - 1; i += 1) {
    const l = Math.hypot(proj[i + 1].x - proj[i].x, proj[i + 1].y - proj[i].y);
    segLens.push(l);
    totalLen += l;
  }

  const drawProgress = Math.max(0.02, Math.min(1, progress / 0.86));
  const targetLen = totalLen * drawProgress;

  const trace = () => {
    ctx.beginPath();
    ctx.moveTo(proj[0].x, proj[0].y);
    let acc = 0;
    for (let i = 0; i < segLens.length; i += 1) {
      const seg = segLens[i];
      if (acc + seg <= targetLen) {
        ctx.lineTo(proj[i + 1].x, proj[i + 1].y);
        acc += seg;
      } else {
        const f = seg > 0 ? (targetLen - acc) / seg : 0;
        const hx = proj[i].x + (proj[i + 1].x - proj[i].x) * f;
        const hy = proj[i].y + (proj[i + 1].y - proj[i].y) * f;
        const ang = Math.atan2(proj[i + 1].y - proj[i].y, proj[i + 1].x - proj[i].x);
        ctx.lineTo(hx, hy);
        return { hx, hy, ang };
      }
    }
    const last = proj[proj.length - 1];
    const prev = proj[Math.max(0, proj.length - 2)];
    return { hx: last.x, hy: last.y, ang: Math.atan2(last.y - prev.y, last.x - prev.x) };
  };

  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  // Subtle ghost path ahead
  ctx.strokeStyle = route.color;
  ctx.globalAlpha = 0.2;
  ctx.lineWidth = Math.max(1.5, route.width * 0.6);
  ctx.setLineDash([5, 7]);
  ctx.beginPath();
  ctx.moveTo(proj[0].x, proj[0].y);
  for (let i = 1; i < proj.length; i += 1) ctx.lineTo(proj[i].x, proj[i].y);
  ctx.stroke();

  // Outer glow
  ctx.setLineDash([]);
  ctx.globalAlpha = 0.3;
  ctx.lineWidth = route.width + 8;
  trace();
  ctx.stroke();

  // Active route line
  ctx.globalAlpha = 1;
  ctx.lineWidth = route.width;
  if (route.dashed) {
    ctx.setLineDash([12, 8]);
    ctx.lineDashOffset = -progress * 90;
  }
  const head = trace();
  ctx.stroke();
  ctx.setLineDash([]);

  // Traveling marker / arrow head
  if (route.showMarker) {
    ctx.save();
    ctx.translate(head.hx, head.hy);
    ctx.rotate(head.ang);
    // Glow halo
    const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
    g.addColorStop(0, "rgba(255,255,255,0.95)");
    g.addColorStop(0.4, route.color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.fill();
    // Crisp arrow chevron
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.moveTo(9, 0);
    ctx.lineTo(-6, -6);
    ctx.lineTo(-3, 0);
    ctx.lineTo(-6, 6);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.restore();
}

function drawDistanceTag(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  accentColor: string,
  alpha = 1,
  scale = 1.3
) {
  if (alpha <= 0.02) return;
  const s = Math.max(0.7, Math.min(2.2, scale));
  const fontSize = Math.round(11.5 * s);
  const padX = Math.round(14 * s);
  const bh = Math.round(22 * s);

  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `800 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
  const tw = ctx.measureText(label).width;
  const bw = tw + padX;
  const bx = x - bw / 2;
  const by = y - bh / 2;

  ctx.fillStyle = "rgba(8, 12, 22, 0.92)";
  drawRoundedRect(ctx, bx, by, bw, bh, Math.round(5.5 * s));
  ctx.fill();
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = Math.max(1.2, 1.3 * s);
  ctx.stroke();

  ctx.fillStyle = "#f8fafc";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, x, y + 0.5);
  ctx.restore();
}

function drawLegDistanceLabels(
  ctx: CanvasRenderingContext2D,
  points: GeoCoord[],
  curved: boolean,
  accentColor: string,
  cam: RenderCameraState,
  width: number,
  height: number,
  progress: number,
  drawConnectLine: boolean,
  distanceScale = 1.3
) {
  if (points.length < 2) return;
  const s = Math.max(0.7, Math.min(2.2, distanceScale));
  const nSeg = points.length - 1;
  // Stagger badges cleanly along route animation
  const drawP = Math.max(0, Math.min(1, progress / 0.86));
  const usedRects: Array<{ x: number; y: number }> = [];

  for (let i = 0; i < nSeg; i += 1) {
    const a = points[i];
    const b = points[i + 1];
    const segStart = i / nSeg;
    const segMid = (i + 0.5) / nSeg;
    if (drawP < segStart + 0.04) continue;

    const pA = projectLatLng(a.lat, a.lng, cam, width, height);
    const pB = projectLatLng(b.lat, b.lng, cam, width, height);
    if (!pA.visible || !pB.visible) continue;

    const distScreen = Math.hypot(pB.x - pA.x, pB.y - pA.y);
    // Avoid cluttering tiny overlapping segments when zoomed far out
    if (distScreen < 28 && nSeg > 2) continue;

    if (drawConnectLine) {
      ctx.save();
      ctx.strokeStyle = accentColor;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.moveTo(pA.x, pA.y);
      ctx.lineTo(pB.x, pB.y);
      ctx.stroke();
      ctx.restore();
    }

    const midGeo = getSegmentMidpointGeo(a, b, curved);
    const midPt = projectLatLng(midGeo.lat, midGeo.lng, cam, width, height);
    if (!midPt.visible) continue;

    // Slight nudge upward if two badges are very close
    let lx = midPt.x;
    let ly = midPt.y - Math.round(14 * s);
    for (const r of usedRects) {
      if (Math.abs(lx - r.x) < 62 * s && Math.abs(ly - r.y) < 22 * s) {
        ly = r.y - Math.round(25 * s);
      }
    }
    const edgePadX = Math.round(48 * s);
    const edgePadY = Math.round(28 * s);
    lx = Math.max(edgePadX, Math.min(width - edgePadX, lx));
    ly = Math.max(edgePadY, Math.min(height - edgePadY, ly));
    usedRects.push({ x: lx, y: ly });

    const meters = haversineMeters(a, b);
    const label = formatDistance(meters);
    const fadeIn = Math.max(0, Math.min(1, (drawP - segMid + 0.18) / 0.2));
    drawDistanceTag(ctx, lx, ly, label, accentColor, fadeIn, s);
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.arcTo(x + w, y, x + w, y + h, rad);
  ctx.arcTo(x + w, y + h, x, y + h, rad);
  ctx.arcTo(x, y + h, x, y, rad);
  ctx.arcTo(x, y, x + w, y, rad);
  ctx.closePath();
}

function drawPin(
  ctx: CanvasRenderingContext2D,
  pin: LocationPin,
  idx: number,
  total: number,
  cam: RenderCameraState,
  width: number,
  height: number,
  progress: number,
  isCalloutTemplate: boolean,
  isMultiTemplate: boolean,
  arrivalFraction: number,
  showStopNumber: boolean,
  labelScale = 1.3,
  onLoaded?: () => void
) {
  const pt = projectLatLng(pin.lat, pin.lng, cam, width, height);
  if (!pt.visible) return;

  // Stagger entry for multi-location pins
  const stagger = isMultiTemplate ? idx * (0.45 / Math.max(1, total)) : idx * 0.08;
  const localP = Math.max(0, Math.min(1, (progress - stagger) / 0.28));
  if (localP <= 0.01) return;

  // Bounce drop offset
  const dropOffset =
    localP < 1
      ? Math.max(0, (1 - localP) * 52 - Math.sin(localP * Math.PI * 2.2) * 8 * (1 - localP))
      : 0;
  const pulsePhase = (progress * 3.2 + idx * 0.37) % 1;

  // Soft arrival shockwave flash synced to the exact chime moment
  const arrivalDelta = progress - arrivalFraction;
  if (arrivalDelta >= 0 && arrivalDelta <= 0.2) {
    const ap = arrivalDelta / 0.2;
    const ar = 16 + ap * 76;
    const ry = ar * (cam.tiltDeg > 1 ? Math.max(0.32, Math.cos((cam.tiltDeg * Math.PI) / 180)) : 1);
    ctx.save();
    ctx.strokeStyle = "#ffffff";
    ctx.shadowColor = pin.color;
    ctx.shadowBlur = 16;
    ctx.globalAlpha = (1 - ap) * 0.9;
    ctx.lineWidth = 3.5 * (1 - ap * 0.5);
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, ar, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  ctx.save();
  ctx.globalAlpha = Math.min(1, localP * 1.6);

  // Radar ripple rings on the ground
  for (let r = 0; r < 2; r += 1) {
    const rp = (pulsePhase + r * 0.5) % 1;
    const rx = (10 + rp * 38) * Math.max(0.7, pt.scale);
    const ry = rx * (cam.tiltDeg > 1 ? Math.max(0.32, Math.cos((cam.tiltDeg * Math.PI) / 180)) : 1);
    ctx.strokeStyle = pin.color;
    ctx.globalAlpha = (1 - rp) * 0.65 * localP;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = Math.min(1, localP * 1.6);

  // 3D extruded vertical beacon pillar when camera tilted
  const pillarH = cam.tiltDeg > 4 ? Math.min(64, 24 + cam.tiltDeg * 0.65) : 0;
  const headX = pt.x;
  const headY = pt.y - pillarH - dropOffset;

  if (pillarH > 0) {
    const pGrad = ctx.createLinearGradient(pt.x, pt.y, headX, headY);
    pGrad.addColorStop(0, "rgba(255,255,255,0.12)");
    pGrad.addColorStop(1, pin.color);
    ctx.strokeStyle = pGrad;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    ctx.lineTo(headX, headY);
    ctx.stroke();

    // Base dot
    ctx.fillStyle = pin.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw Marker Icon
  ctx.save();
  ctx.translate(headX, headY);
  if (pin.style === "pin" || pin.style === "alert") {
    // Classic drop pin
    ctx.shadowColor = pin.color;
    ctx.shadowBlur = 16;
    ctx.fillStyle = pin.color;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-13, -12, -16, -24, -14, -30);
    ctx.arc(0, -30, 14, Math.PI, 0, false);
    ctx.bezierCurveTo(16, -24, 13, -12, 0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();

    // Inner glyph (stop number when sequential multi-stop route is active)
    ctx.fillStyle = "#ffffff";
    if (showStopNumber) {
      ctx.font = "bold 12.5px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(idx + 1), 0, -29.5);
    } else if (pin.style === "alert") {
      ctx.font = "bold 14px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("!", 0, -29);
    } else {
      ctx.beginPath();
      ctx.arc(0, -30, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (pin.style === "target") {
    ctx.strokeStyle = pin.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-18, 0);
    ctx.lineTo(-8, 0);
    ctx.moveTo(8, 0);
    ctx.lineTo(18, 0);
    ctx.moveTo(0, -18);
    ctx.lineTo(0, -8);
    ctx.moveTo(0, 8);
    ctx.lineTo(0, 18);
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
    ctx.fill();
  } else if (pin.style === "camera") {
    ctx.fillStyle = pin.color;
    ctx.beginPath();
    ctx.arc(0, -14, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    drawRoundedRect(ctx, -6, -19, 12, 9, 2);
    ctx.fill();
    ctx.fillStyle = pin.color;
    ctx.beginPath();
    ctx.arc(0, -14.5, 2.5, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.shadowColor = pin.color;
    ctx.shadowBlur = 14;
    ctx.fillStyle = pin.color;
    ctx.beginPath();
    ctx.arc(0, 0, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  ctx.restore();

  // Callout Card with animated leader line (for Location Callout template or pins with photoUrl)
  const ls = Math.max(0.7, Math.min(2.2, labelScale));
  const useCallout = isCalloutTemplate || Boolean(pin.photoUrl);
  if (useCallout && localP > 0.35) {
    const callP = Math.max(0, Math.min(1, (localP - 0.35) / 0.65));
    const offsetX = pin.calloutOffset?.x ?? (idx % 2 === 0 ? -175 : 155);
    const offsetY = pin.calloutOffset?.y ?? -95;
    const anchorY = pin.style === "pin" || pin.style === "alert" ? headY - 30 : headY;
    const photoH = Math.round(62 * Math.min(1.4, Math.max(0.85, ls * 0.85)));
    const titlePx = Math.round(12 * ls);
    const subPx = Math.round(10.5 * ls);
    ctx.font = `bold ${titlePx}px system-ui, sans-serif`;
    const estTitleW = ctx.measureText(pin.label.slice(0, 26)).width;
    const cardW = Math.min(width - 40, Math.max(pin.photoUrl ? 220 : 188, estTitleW + 32));
    const cardH = pin.photoUrl ? photoH + titlePx + subPx + 32 : titlePx + subPx + 28;
    const targetX = Math.max(16, Math.min(width - cardW - 16, headX + offsetX - cardW / 2));
    const targetY = Math.max(54, Math.min(height - cardH - 96, anchorY + offsetY - cardH / 2));
    const lineEndX = targetX + (headX < targetX + cardW / 2 ? 0 : cardW);
    const lineEndY = targetY + cardH * 0.5;
    const elbowX = headX + (lineEndX - headX) * 0.45;

    ctx.save();
    ctx.strokeStyle = pin.color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(headX, anchorY);
    if (callP < 0.5) {
      const f = callP * 2;
      ctx.lineTo(headX + (elbowX - headX) * f, anchorY + (lineEndY - anchorY) * f);
    } else {
      const f = (callP - 0.5) * 2;
      ctx.lineTo(elbowX, lineEndY);
      ctx.lineTo(elbowX + (lineEndX - elbowX) * f, lineEndY);
    }
    ctx.stroke();

    if (callP > 0.55) {
      ctx.globalAlpha = Math.min(1, (callP - 0.55) / 0.45);
      // Card background
      ctx.fillStyle = "rgba(11, 15, 24, 0.92)";
      drawRoundedRect(ctx, targetX, targetY, cardW, cardH, 8);
      ctx.fill();
      ctx.strokeStyle = pin.color;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      let textY = targetY + 12 + titlePx / 2;
      if (pin.photoUrl) {
        const photo = getOrLoadImage(pin.photoUrl, onLoaded);
        ctx.save();
        drawRoundedRect(ctx, targetX + 6, targetY + 6, cardW - 12, photoH, 5);
        ctx.clip();
        if (photo) {
          ctx.drawImage(photo, targetX + 6, targetY + 6, cardW - 12, photoH);
        } else {
          ctx.fillStyle = "#1e293b";
          ctx.fillRect(targetX + 6, targetY + 6, cardW - 12, photoH);
        }
        ctx.restore();
        textY = targetY + photoH + 14 + titlePx / 2;
      }

      ctx.fillStyle = "#ffffff";
      ctx.font = `bold ${titlePx}px system-ui, sans-serif`;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(pin.label.slice(0, 26), targetX + 12, textY);

      ctx.fillStyle = "#94a3b8";
      ctx.font = `${subPx}px system-ui, sans-serif`;
      ctx.fillText((pin.detail || `${pin.lat.toFixed(3)}, ${pin.lng.toFixed(3)}`).slice(0, 32), targetX + 12, textY + Math.round(titlePx * 0.95) + 4);
    }
    ctx.restore();
  } else if (pin.label) {
    // Crisp broadcast tag beside pin (scalable!)
    const titlePx = Math.round(12 * ls);
    const detPx = Math.round(9.5 * ls);
    const padX = Math.round(20 * ls);
    const accentW = Math.max(3.5, 3.5 * ls);
    ctx.font = `800 ${titlePx}px system-ui, sans-serif`;
    const textW = ctx.measureText(pin.label).width;
    const detailText = isMultiTemplate && pin.detail ? pin.detail.slice(0, 26) : "";
    ctx.font = `500 ${detPx}px system-ui, sans-serif`;
    const detW = detailText ? ctx.measureText(detailText).width : 0;
    const boxW = Math.min(width - 24, Math.max(textW, detW) + padX + accentW);
    const boxH = detailText ? Math.round(titlePx + detPx + 16 * Math.min(1.3, ls)) : Math.round(titlePx + 12 * Math.min(1.35, ls));
    const pinTopGap = pin.style === "pin" || pin.style === "alert" ? 42 + boxH / 2 : 18 + boxH / 2;
    const labelY = headY - pinTopGap;
    const bx = Math.max(12, Math.min(width - boxW - 12, headX - boxW / 2));
    const by = Math.max(12, Math.min(height - boxH - 12, labelY - boxH / 2));

    ctx.fillStyle = "rgba(9, 13, 21, 0.90)";
    drawRoundedRect(ctx, bx, by, boxW, boxH, Math.round(6 * Math.min(1.4, ls)));
    ctx.fill();
    ctx.strokeStyle = pin.color;
    ctx.lineWidth = Math.max(1.2, 1.3 * Math.min(1.4, ls));
    ctx.stroke();

    // Accent bar on left
    ctx.fillStyle = pin.color;
    drawRoundedRect(ctx, bx + 1, by + 1, accentW, boxH - 2, 2);
    ctx.fill();

    ctx.fillStyle = "#f8fafc";
    ctx.font = `800 ${titlePx}px system-ui, sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const textX = bx + accentW + Math.round(8 * Math.min(1.35, ls));
    if (detailText) {
      ctx.fillText(pin.label, textX, by + boxH * 0.36);
      ctx.fillStyle = "#cbd5e1";
      ctx.font = `500 ${detPx}px system-ui, sans-serif`;
      ctx.fillText(detailText, textX, by + boxH * 0.72);
    } else {
      ctx.fillText(pin.label, textX, by + boxH / 2 + 0.5);
    }
  }

  ctx.restore();
}

function drawHUDAndLowerThird(
  ctx: CanvasRenderingContext2D,
  scene: LocationStudioScene,
  cam: RenderCameraState,
  width: number,
  height: number,
  progress: number
) {
  const { text } = scene;
  const accent = text.accentColor || "#38bdf8";

  // Top-right Compass Rose
  if (text.showCompass) {
    ctx.save();
    const cx = width - 44;
    const cy = 44;
    ctx.fillStyle = "rgba(9, 13, 22, 0.72)";
    ctx.beginPath();
    ctx.arc(cx, cy, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.35)";
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.translate(cx, cy);
    ctx.rotate((cam.bearingDeg * Math.PI) / 180);
    ctx.fillStyle = "#ef4444";
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(-4.5, 0);
    ctx.lineTo(4.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#94a3b8";
    ctx.beginPath();
    ctx.moveTo(0, 14);
    ctx.lineTo(-4.5, 0);
    ctx.lineTo(4.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 9px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("N", 0, -16);
    ctx.restore();
  }

  // Top-left Live Coordinates HUD badge
  if (text.showCoords) {
    const coordStr = `${Math.abs(cam.centerLat).toFixed(4)}°${cam.centerLat >= 0 ? "N" : "S"}  ${Math.abs(cam.centerLng).toFixed(4)}°${cam.centerLng >= 0 ? "E" : "W"}  ·  Z${cam.zoom.toFixed(1)}`;
    ctx.save();
    ctx.font = "600 11px ui-monospace, SFMono-Regular, Menlo, monospace";
    const cw = ctx.measureText(coordStr).width + 24;
    ctx.fillStyle = "rgba(9, 13, 22, 0.78)";
    drawRoundedRect(ctx, 18, 18, cw, 28, 6);
    ctx.fill();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(30, 32, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e2e8f0";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(coordStr, 39, 32);
    ctx.restore();
  }

  // Top-right Distance Summary HUD Card (Total Start->End + Direct when 3+ points)
  const showDist = scene.showDistances !== false;
  const distPts = showDist ? getDistanceSourcePoints(scene) : [];
  if (showDist && distPts.length >= 2) {
    const ds = Math.max(0.7, Math.min(1.9, scene.distanceLabelScale ?? 1.3));
    const summary = computeRouteDistanceSummary(distPts);
    const isMultiLeg = distPts.length >= 3;
    const totalStr = formatDistance(summary.totalMeters);
    const directStr = formatDistance(summary.directMeters);
    const revealD = Math.max(0, Math.min(1, progress / 0.35));

    const headerPx = Math.round(9.5 * ds);
    const totalPx = Math.round(16.5 * ds);
    const subPx = Math.round(10 * ds);
    const directPx = Math.round(11.5 * ds);

    ctx.save();
    ctx.globalAlpha = revealD;
    ctx.font = `800 ${totalPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const totalW = ctx.measureText(totalStr).width;
    ctx.font = `700 ${directPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const directW = ctx.measureText(directStr).width;
    const minCardW = Math.round((isMultiLeg ? 194 : 146) * ds);
    const cardW = Math.min(width - 36, Math.max(minCardW, totalW + 34 * ds, directW + 115 * ds));
    const dividerY = Math.round(14 + headerPx + totalPx + 12 * ds * 0.6);
    const cardH = isMultiLeg ? Math.round(dividerY + subPx + 16 * ds * 0.85) : Math.round(14 + headerPx + totalPx + 16);
    const dx = width - cardW - 18;
    const dy = text.showCompass ? 80 : 18;

    ctx.fillStyle = "rgba(9, 13, 22, 0.90)";
    drawRoundedRect(ctx, dx, dy, cardW, cardH, 8);
    ctx.fill();
    ctx.strokeStyle = scene.routes[0]?.color || accent;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Accent strip
    ctx.fillStyle = scene.routes[0]?.color || accent;
    drawRoundedRect(ctx, dx, dy, Math.max(4, Math.round(4 * ds)), cardH, 3);
    ctx.fill();

    const textLeft = dx + Math.round(13 * Math.min(1.3, ds));
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#94a3b8";
    ctx.font = `700 ${headerPx}px system-ui, sans-serif`;
    ctx.fillText(isMultiLeg ? `TOTAL · ${distPts.length} POINTS` : "DISTANCE", textLeft, dy + 10 + headerPx / 2);

    ctx.fillStyle = "#ffffff";
    ctx.font = `800 ${totalPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    ctx.fillText(totalStr, textLeft, dy + 14 + headerPx + totalPx / 2);

    if (isMultiLeg) {
      ctx.strokeStyle = "rgba(148, 163, 184, 0.24)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(dx + 12, dy + dividerY);
      ctx.lineTo(dx + cardW - 12, dy + dividerY);
      ctx.stroke();

      const rowY = dy + dividerY + (cardH - dividerY) / 2;
      ctx.fillStyle = "#94a3b8";
      ctx.font = `600 ${subPx}px system-ui, sans-serif`;
      ctx.fillText("START → END", textLeft, rowY);

      ctx.fillStyle = "#7dd3fc";
      ctx.textAlign = "right";
      ctx.font = `800 ${directPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
      ctx.fillText(directStr, dx + cardW - 12, rowY);
    }
    ctx.restore();
  }

  // Broadcast Lower Third / Location Title Block
  if (!text.showHeadline || (!text.placeName && !text.headline && !text.district && !text.country)) {
    return;
  }

  const reveal = Math.max(0, Math.min(1, progress / 0.28));
  const slideOffset = (1 - easeProgress(reveal, "smooth")) * 34;

  const isLowerThirdTemplate = scene.templateId === "location-lower-third";
  const subParts = [text.district, text.country].filter(Boolean).join(" · ");
  const titleText = text.placeName || text.headline || "Location";
  const tagText = text.headline || "LOCATION REPORT";

  ctx.save();
  ctx.globalAlpha = Math.min(1, reveal * 1.4);

  const cardW = isLowerThirdTemplate
    ? Math.min(width - 48, Math.max(320, Math.max(titleText.length * 14, subParts.length * 8.5) + 96))
    : Math.min(width - 48, Math.max(250, Math.max(titleText.length * 11, subParts.length * 7.5) + 52));
  const cardH = isLowerThirdTemplate ? 82 : 68;

  let bx = 24;
  let by = height - cardH - 24;
  if (text.lowerThirdPosition === "bottom-center") {
    bx = (width - cardW) / 2;
    by = height - cardH - 24;
  } else if (text.lowerThirdPosition === "top-left") {
    bx = 24;
    by = text.showCoords ? 56 : 24;
  }
  by += text.lowerThirdPosition === "top-left" ? -slideOffset : slideOffset;

  // Background plate
  const plateGrad = ctx.createLinearGradient(bx, by, bx + cardW, by + cardH);
  plateGrad.addColorStop(0, "rgba(10, 14, 24, 0.94)");
  plateGrad.addColorStop(1, "rgba(16, 23, 38, 0.86)");
  ctx.fillStyle = plateGrad;
  drawRoundedRect(ctx, bx, by, cardW, cardH, 8);
  ctx.fill();
  ctx.strokeStyle = "rgba(148, 163, 184, 0.28)";
  ctx.lineWidth = 1;
  ctx.stroke();

  // Accent bar left
  ctx.fillStyle = accent;
  drawRoundedRect(ctx, bx, by, 5, cardH, 4);
  ctx.fill();

  // Mini radar icon box on Location Lower Third template
  let textX = bx + 18;
  if (isLowerThirdTemplate) {
    const ix = bx + 16;
    const iy = by + 16;
    const isz = 50;
    ctx.fillStyle = "#080d16";
    drawRoundedRect(ctx, ix, iy, isz, isz, 6);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(ix + isz / 2, iy + isz / 2, 16, 0, Math.PI * 2);
    ctx.strokeStyle = "rgba(255,255,255,0.2)";
    ctx.stroke();
    const pr = 5 + ((progress * 2.5) % 1) * 14;
    ctx.beginPath();
    ctx.arc(ix + isz / 2, iy + isz / 2, pr, 0, Math.PI * 2);
    ctx.strokeStyle = accent;
    ctx.globalAlpha = (1 - ((progress * 2.5) % 1)) * 0.8;
    ctx.stroke();
    ctx.globalAlpha = Math.min(1, reveal * 1.4);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.arc(ix + isz / 2, iy + isz / 2, 4.5, 0, Math.PI * 2);
    ctx.fill();
    textX = bx + 78;
  }

  // Category tag
  ctx.fillStyle = accent;
  ctx.font = "bold 10px system-ui, sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillText(tagText.toUpperCase(), textX, by + 20);

  // Place name headline
  ctx.fillStyle = "#ffffff";
  ctx.font = isLowerThirdTemplate ? "bold 22px system-ui, sans-serif" : "bold 18px system-ui, sans-serif";
  ctx.fillText(titleText.slice(0, 34), textX, by + (isLowerThirdTemplate ? 46 : 40));

  // District / Country subtitle
  if (subParts) {
    ctx.fillStyle = "#cbd5e1";
    ctx.font = "500 12px system-ui, sans-serif";
    ctx.fillText(subParts.slice(0, 48), textX, by + (isLowerThirdTemplate ? 68 : 57));
  }

  ctx.restore();
}

// ---------- Main Frame Render Function ----------
export function renderLocationScene(
  ctx: CanvasRenderingContext2D,
  scene: LocationStudioScene,
  width: number,
  height: number,
  progress: number,
  onAssetLoaded?: () => void
): RenderCameraState {
  const cam = computeCameraState(scene, progress);
  ctx.save();
  ctx.clearRect(0, 0, width, height);

  // Oversize offscreen buffer when rotated or tilted so corners & bottom edge stay filled
  const padFactor = cam.tiltDeg > 20 ? 1.85 : cam.tiltDeg > 0.5 || Math.abs(cam.bearingDeg) > 0.5 ? 1.5 : 1;
  const bw = Math.round(width * padFactor);
  const bh = Math.round(height * padFactor);

  flatBuffer = ensureBuffer(flatBuffer, bw, bh);
  const fCtx = flatBuffer.getContext("2d");
  if (fCtx) {
    drawFlatMapLayer(
      fCtx,
      bw,
      bh,
      scene.mapStyle,
      scene.customMapUrl,
      cam,
      scene.text.showScaleGrid,
      onAssetLoaded
    );
  }

  // Draw base map (tilted 3D or flat) with optional high-contrast monochrome grayscale filter
  if (scene.grayscaleMap) {
    ctx.save();
    ctx.filter = "grayscale(100%) contrast(1.22) brightness(0.92)";
    drawProjectedPlane(ctx, flatBuffer, cam, width, height);
    ctx.restore();
  } else {
    drawProjectedPlane(ctx, flatBuffer, cam, width, height);
  }

  // Before & After Split Wipe Comparison
  if (scene.templateId === "before-after-map") {
    const splitFrac = scene.autoWipeAnimate
      ? 0.12 + 0.76 * (0.5 - 0.5 * Math.cos(progress * Math.PI * 2))
      : scene.wipeSplit;
    const splitX = Math.max(18, Math.min(width - 18, splitFrac * width));

    afterBuffer = ensureBuffer(afterBuffer, bw, bh);
    const aCtx = afterBuffer.getContext("2d");
    if (aCtx) {
      const afterStyle: MapStyleId = scene.afterMapUrl
        ? "custom"
        : scene.mapStyle === "satellite"
        ? "dark"
        : "satellite";
      drawFlatMapLayer(
        aCtx,
        bw,
        bh,
        afterStyle,
        scene.afterMapUrl,
        cam,
        scene.text.showScaleGrid,
        onAssetLoaded
      );
    }

    ctx.save();
    ctx.beginPath();
    ctx.rect(splitX, 0, width - splitX, height);
    ctx.clip();
    drawProjectedPlane(ctx, afterBuffer, cam, width, height);
    ctx.restore();

    // Glowing split line & handle
    ctx.save();
    ctx.strokeStyle = scene.text.accentColor || "#fbbf24";
    ctx.shadowColor = scene.text.accentColor || "#fbbf24";
    ctx.shadowBlur = 12;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(splitX, 0);
    ctx.lineTo(splitX, height);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Center drag knob
    ctx.fillStyle = "#0b0f18";
    ctx.beginPath();
    ctx.arc(splitX, height / 2, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = scene.text.accentColor || "#fbbf24";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "bold 12px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("⇆", splitX, height / 2);

    // BEFORE / AFTER badges
    const bLabel = scene.text.beforeLabel || "BEFORE";
    const aLabel = scene.text.afterLabel || "AFTER";
    ctx.font = "bold 11px system-ui, sans-serif";
    const bw1 = ctx.measureText(bLabel).width + 20;
    const bw2 = ctx.measureText(aLabel).width + 20;
    ctx.fillStyle = "rgba(9, 13, 22, 0.85)";
    drawRoundedRect(ctx, 18, 56, bw1, 24, 5);
    ctx.fill();
    ctx.fillStyle = "#e2e8f0";
    ctx.fillText(bLabel, 18 + bw1 / 2, 68);

    ctx.fillStyle = scene.text.accentColor || "#fbbf24";
    drawRoundedRect(ctx, width - bw2 - 18, 56, bw2, 24, 5);
    ctx.fill();
    ctx.fillStyle = "#0b0f18";
    ctx.fillText(aLabel, width - bw2 / 2 - 18, 68);
    ctx.restore();
  }

  // Horizon atmospheric fog on 3D flyover / tilted mode
  if (cam.tiltDeg > 6) {
    const fogGrad = ctx.createLinearGradient(0, 0, 0, height * 0.42);
    fogGrad.addColorStop(0, scene.camera3D.altitudeGlow ? "rgba(30, 58, 95, 0.78)" : "rgba(6, 10, 18, 0.82)");
    fogGrad.addColorStop(1, "rgba(6, 10, 18, 0)");
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, 0, width, height * 0.42);
  }

  // Subtle tactical vignette
  const vig = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.36, width / 2, height / 2, Math.max(width, height) * 0.72);
  vig.addColorStop(0, "rgba(0,0,0,0)");
  vig.addColorStop(1, "rgba(4, 7, 13, 0.55)");
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);

  // Highlighted regions, Country Flags & District Boundaries
  const isBoundary = scene.templateId === "district-boundary";
  const isSpotlight = scene.templateId === "highlighted-region";
  for (const reg of scene.regions) {
    drawRegion(ctx, reg, cam, width, height, progress, isBoundary, isSpotlight, onAssetLoaded);
  }

  // Animated routes & leg distance tags (meters < 1km, km >= 1km)
  const showDistances = scene.showDistances !== false;
  const distScale = scene.distanceLabelScale ?? 1.3;
  const pinLabelScale = scene.pinLabelScale ?? 1.3;
  for (const route of scene.routes) {
    drawRoute(ctx, route, cam, width, height, progress);
    if (showDistances && route.points.length >= 2) {
      drawLegDistanceLabels(
        ctx,
        route.points,
        route.curved,
        route.color,
        cam,
        width,
        height,
        progress,
        false,
        distScale
      );
    }
  }
  // Also show nearest/sequential pin distances when 2+ pins exist without an explicit route
  if (showDistances && scene.routes.length === 0 && scene.pins.length >= 2) {
    drawLegDistanceLabels(
      ctx,
      scene.pins.map((p) => ({ lat: p.lat, lng: p.lng })),
      false,
      scene.text.accentColor || "#38bdf8",
      cam,
      width,
      height,
      progress,
      true,
      distScale
    );
  }

  // Location pins & callouts
  const isCallout = scene.templateId === "location-callout";
  const isMulti = scene.templateId === "multi-location-tracking";
  const arrivalFractions = computeStopArrivalFractions(scene);
  const showStopNumbers = scene.pins.length >= 2 && (scene.routes.length > 0 || isMulti);
  scene.pins.forEach((pin, idx) => {
    drawPin(
      ctx,
      pin,
      idx,
      scene.pins.length,
      cam,
      width,
      height,
      progress,
      isCallout,
      isMulti,
      arrivalFractions[idx] ?? 0.25,
      showStopNumbers,
      pinLabelScale,
      onAssetLoaded
    );
  });

  // Broadcast HUD & Lower Third
  drawHUDAndLowerThird(ctx, scene, cam, width, height, progress);

  ctx.restore();
  return cam;
}

/**
 * Pre-fetch and decode every map tile, custom image, pin photo, and country flag
 * referenced across the entire animation (p = 0..1) so exported video matches preview
 * with zero blank tiles, blurry pops, or missing flag masks.
 */
export async function preloadSceneAssets(
  scene: LocationStudioScene,
  logicalWidth: number,
  logicalHeight: number,
  onProgress?: (fraction: number) => void,
  timeoutMs = 8000
): Promise<void> {
  const tileKeys = new Set<string>();
  const imageUrls = new Set<string>();

  if (scene.customMapUrl) imageUrls.add(scene.customMapUrl);
  if (scene.afterMapUrl) imageUrls.add(scene.afterMapUrl);
  for (const reg of scene.regions) {
    if (reg.useFlagMask && reg.flagUrl) imageUrls.add(reg.flagUrl);
  }
  for (const pin of scene.pins) {
    if (pin.photoUrl) imageUrls.add(pin.photoUrl);
  }

  // Trigger image fetches
  for (const url of imageUrls) {
    getOrLoadImage(url);
  }

  // Sample animation keyframes to gather every visible tile at every zoom level visited
  if (scene.mapStyle !== "custom") {
    const sampleSteps = 10;
    const afterStyle: MapStyleId = scene.afterMapUrl
      ? "custom"
      : scene.mapStyle === "satellite"
      ? "dark"
      : "satellite";
    const stylesToWarm: MapStyleId[] =
      scene.templateId === "before-after-map" && afterStyle !== "custom"
        ? [scene.mapStyle, afterStyle]
        : [scene.mapStyle];

    for (let s = 0; s <= sampleSteps; s += 1) {
      const p = s / sampleSteps;
      const cam = computeCameraState(scene, p);
      const padFactor =
        cam.tiltDeg > 20 ? 1.85 : cam.tiltDeg > 0.5 || Math.abs(cam.bearingDeg) > 0.5 ? 1.5 : 1;
      const bw = Math.round(logicalWidth * padFactor);
      const bh = Math.round(logicalHeight * padFactor);

      const z = Math.max(2, Math.min(17, Math.round(cam.zoom)));
      const tileScale = Math.pow(2, cam.zoom - z);
      const eff = TILE_SIZE * tileScale;
      const cWorldZ = latLngToWorldPx(cam.centerLat, cam.centerLng, z);
      const halfCols = Math.ceil(bw / 2 / eff) + 1;
      const halfRows = Math.ceil(bh / 2 / eff) + 1;
      const cTileX = Math.floor(cWorldZ.x / TILE_SIZE);
      const cTileY = Math.floor(cWorldZ.y / TILE_SIZE);
      const maxIdx = Math.pow(2, z);

      for (const st of stylesToWarm) {
        for (let ty = cTileY - halfRows; ty <= cTileY + halfRows; ty += 1) {
          if (ty < 0 || ty >= maxIdx) continue;
          for (let tx = cTileX - halfCols; tx <= cTileX + halfCols; tx += 1) {
            const wx = ((tx % maxIdx) + maxIdx) % maxIdx;
            const key = `${st}/${z}/${wx}/${ty}`;
            if (!tileKeys.has(key)) {
              tileKeys.add(key);
              getOrLoadTile(st, z, wx, ty);
            }
          }
        }
      }
    }
  }

  const total = tileKeys.size + imageUrls.size;
  if (total === 0) {
    onProgress?.(1);
    return;
  }

  const deadline = performance.now() + timeoutMs;
  while (performance.now() < deadline) {
    let pending = 0;
    for (const key of tileKeys) {
      if (tileCache.get(key) === "loading") pending += 1;
    }
    for (const url of imageUrls) {
      if (customImageCache.get(url) === "loading") pending += 1;
    }
    onProgress?.((total - pending) / total);
    if (pending === 0) break;
    await new Promise((r) => setTimeout(r, 60));
  }
  onProgress?.(1);
}
