import {
  AppliedEffect,
  BackgroundRemovalConfig,
  ColorAdjustments,
  ComputedClipTiming,
  LayerItem,
  TextOverlay,
  TimelineClip,
  TrackControls,
  TransitionType,
} from "../types/editor";
import { BG_GRADIENT_PRESETS } from "../data/presets";
import { STUDIO_EFFECT_MAP } from "../data/studio/effectsLibrary";
import { STUDIO_TRANSITION_MAP } from "../data/studio/transitionsLibrary";
import { computeClipTimings } from "../utils/time";
import { evaluateKeyframes } from "../utils/keyframes";

export interface MediaCache {
  images: Map<string, HTMLImageElement>;
  videos: Map<string, HTMLVideoElement>;
  grainCanvas?: HTMLCanvasElement;
  bgScratchCanvas?: HTMLCanvasElement;
  fxScratchCanvas?: HTMLCanvasElement;
}

export function createMediaCache(): MediaCache {
  return {
    images: new Map(),
    videos: new Map(),
  };
}

function isExternalCrossOrigin(url: string): boolean {
  if (!url || url.startsWith("blob:") || url.startsWith("data:") || url.startsWith("/")) {
    return false;
  }
  try {
    const parsed = new URL(url, window.location.href);
    return parsed.origin !== window.location.origin;
  } catch {
    return false;
  }
}

function getHiddenMediaPool(): HTMLElement | null {
  if (typeof document === "undefined") return null;
  let pool = document.getElementById("drishyacut-media-pool");
  if (!pool) {
    pool = document.createElement("div");
    pool.id = "drishyacut-media-pool";
    pool.setAttribute("aria-hidden", "true");
    pool.style.position = "fixed";
    pool.style.left = "0";
    pool.style.bottom = "0";
    pool.style.width = "2px";
    pool.style.height = "2px";
    pool.style.overflow = "hidden";
    pool.style.opacity = "0.001";
    pool.style.pointerEvents = "none";
    pool.style.zIndex = "-1";
    document.body.appendChild(pool);
  }
  return pool;
}

const videoReadyCallbacks = new WeakMap<HTMLVideoElement, () => void>();

export function getOrLoadImage(
  cache: MediaCache,
  url: string,
  onLoaded?: () => void
): HTMLImageElement | null {
  const existing = cache.images.get(url);
  if (existing) {
    return existing.complete && existing.naturalWidth > 0 ? existing : null;
  }
  const img = new Image();
  if (isExternalCrossOrigin(url)) {
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
  }
  img.onload = () => onLoaded?.();
  img.src = url;
  cache.images.set(url, img);
  return null;
}

export function getOrLoadVideo(
  cache: MediaCache,
  url: string,
  onLoaded?: () => void
): HTMLVideoElement {
  const existing = cache.videos.get(url);
  if (existing) {
    if (onLoaded) videoReadyCallbacks.set(existing, onLoaded);
    return existing;
  }
  const video = document.createElement("video");
  if (isExternalCrossOrigin(url)) {
    video.crossOrigin = "anonymous";
  }
  video.playsInline = true;
  video.setAttribute("playsinline", "");
  video.setAttribute("webkit-playsinline", "");
  video.preload = "auto";
  video.muted = true;
  video.src = url;

  if (onLoaded) videoReadyCallbacks.set(video, onLoaded);
  let errorNotified = false;
  const notify = () => {
    const cb = videoReadyCallbacks.get(video);
    cb?.();
  };
  const notifyError = () => {
    if (errorNotified) return;
    errorNotified = true;
    notify();
  };

  video.addEventListener("loadedmetadata", notify);
  video.addEventListener("loadeddata", notify);
  video.addEventListener("canplay", notify);
  video.addEventListener("seeked", notify);
  video.addEventListener("error", notifyError);

  // Attach to an offscreen DOM container so Chrome/Safari/Edge actively decode video frames
  const pool = getHiddenMediaPool();
  if (pool) pool.appendChild(video);

  try {
    video.load();
  } catch {
    // ignore load race
  }

  cache.videos.set(url, video);
  return video;
}

function getGrainCanvas(cache: MediaCache): HTMLCanvasElement {
  if (cache.grainCanvas) return cache.grainCanvas;
  const c = document.createElement("canvas");
  c.width = 180;
  c.height = 180;
  const gctx = c.getContext("2d");
  if (gctx) {
    const img = gctx.createImageData(180, 180);
    const data = img.data;
    for (let i = 0; i < data.length; i += 4) {
      const v = Math.floor(Math.random() * 255);
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 52;
    }
    gctx.putImageData(img, 0, 0);
  }
  cache.grainCanvas = c;
  return c;
}

function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function easeOutBack(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const r = parseInt(clean.slice(0, 2) || "0", 16) || 0;
  const g = parseInt(clean.slice(2, 4) || "0", 16) || 0;
  const b = parseInt(clean.slice(4, 6) || "0", 16) || 0;
  return [r, g, b];
}

function hexToRgba(hex: string, opacityPercent: number): string {
  const [r, g, b] = hexToRgb(hex);
  const a = Math.max(0, Math.min(1, opacityPercent / 100));
  return `rgba(${r},${g},${b},${a.toFixed(3)})`;
}

export function isNeutralAdjustments(adj: ColorAdjustments): boolean {
  const brightness = adj.brightness ?? 100;
  const contrast = adj.contrast ?? 100;
  const saturation = adj.saturation ?? 100;
  return (
    Math.abs(brightness - 100) < 0.1 &&
    Math.abs(contrast - 100) < 0.1 &&
    Math.abs(saturation - 100) < 0.1 &&
    Math.abs(adj.shadows || 0) < 0.1 &&
    Math.abs(adj.highlights || 0) < 0.1 &&
    Math.abs(adj.sharpen || 0) < 0.1 &&
    Math.abs(adj.temperature || 0) < 0.1 &&
    Math.abs(adj.sepia || 0) < 0.1 &&
    Math.abs(adj.tint || 0) < 0.1 &&
    Math.abs(adj.blur || 0) < 0.05
  );
}

function buildFilterString(adj: ColorAdjustments, extraBlur = 0): string {
  // Returning "none" when neutral lets Chromium use a direct GPU texture blit (3-6x faster export!)
  if (extraBlur <= 0.05 && isNeutralAdjustments(adj)) {
    return "none";
  }
  const shadowBoost = adj.shadows ? adj.shadows * 0.22 : 0;
  const hiBoost = adj.highlights ? adj.highlights * 0.16 : 0;
  const sharpContrast = adj.sharpen ? adj.sharpen * 0.18 : 0;
  const brightness = Math.max(40, Math.min(180, adj.brightness + shadowBoost + hiBoost));
  const contrast = Math.max(40, Math.min(200, adj.contrast + sharpContrast));
  const parts: string[] = [];
  if (Math.abs(brightness - 100) >= 0.1) parts.push(`brightness(${brightness.toFixed(1)}%)`);
  if (Math.abs(contrast - 100) >= 0.1) parts.push(`contrast(${contrast.toFixed(1)}%)`);
  if (Math.abs(adj.saturation - 100) >= 0.1) parts.push(`saturate(${adj.saturation}%)`);
  const temp = adj.temperature || 0;
  if (temp !== 0) {
    if (temp > 0) {
      parts.push(`sepia(${Math.min(100, (adj.sepia || 0) + temp * 0.9).toFixed(1)}%)`);
    } else {
      parts.push(`hue-rotate(${(temp * 0.55).toFixed(1)}deg)`);
      if (adj.sepia > 0) parts.push(`sepia(${adj.sepia}%)`);
    }
  } else if (adj.sepia > 0) {
    parts.push(`sepia(${adj.sepia}%)`);
  }
  if (adj.tint && Math.abs(adj.tint) > 0.5) {
    parts.push(`hue-rotate(${(adj.tint * 0.8).toFixed(1)}deg)`);
  }
  const totalBlur = (adj.blur || 0) + extraBlur;
  if (totalBlur > 0.05) parts.push(`blur(${totalBlur.toFixed(1)}px)`);
  return parts.length > 0 ? parts.join(" ") : "none";
}

function drawColorWheelsAndTint(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  adj: ColorAdjustments
) {
  const strength = Math.max(0, Math.min(100, adj.wheelStrength ?? 0)) / 100;
  if (strength > 0.01) {
    if (adj.liftHex) {
      ctx.save();
      ctx.globalCompositeOperation = "soft-light";
      ctx.globalAlpha = strength * 0.42;
      const g = ctx.createRadialGradient(w * 0.5, h * 0.5, Math.min(w, h) * 0.15, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, adj.liftHex);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    if (adj.gammaHex) {
      ctx.save();
      ctx.globalCompositeOperation = "overlay";
      ctx.globalAlpha = strength * 0.25;
      ctx.fillStyle = adj.gammaHex;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
    if (adj.gainHex) {
      ctx.save();
      ctx.globalCompositeOperation = "screen";
      ctx.globalAlpha = strength * 0.24;
      const g = ctx.createLinearGradient(0, 0, w, h);
      g.addColorStop(0, adj.gainHex);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      ctx.restore();
    }
  }
  if (adj.tint && Math.abs(adj.tint) > 4) {
    ctx.save();
    ctx.globalCompositeOperation = "soft-light";
    ctx.globalAlpha = Math.min(0.28, Math.abs(adj.tint) / 140);
    ctx.fillStyle = adj.tint > 0 ? "#ec4899" : "#22c55e";
    ctx.fillRect(0, 0, w, h);
    ctx.restore();
  }
}

function drawClipMaskOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  mask: TimelineClip["mask"]
) {
  if (!mask || mask.shape === "none") return;
  const mx = mask.x * w;
  const my = mask.y * h;
  const mw = Math.max(20, mask.w * w);
  const mh = Math.max(20, mask.h * h);

  ctx.save();
  if (mask.shape === "redaction-bar") {
    ctx.fillStyle = "#050608";
    ctx.fillRect(mx - mw / 2, my - mh / 2, mw, mh);
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.lineWidth = 2;
    ctx.strokeRect(mx - mw / 2, my - mh / 2, mw, mh);
  } else if (mask.shape === "redaction-blur") {
    ctx.beginPath();
    ctx.rect(mx - mw / 2, my - mh / 2, mw, mh);
    ctx.clip();
    ctx.fillStyle = "rgba(22, 26, 36, 0.72)";
    ctx.fillRect(mx - mw / 2, my - mh / 2, mw, mh);
    const cell = Math.max(14, Math.round(Math.min(mw, mh) / 8));
    for (let px = mx - mw / 2; px < mx + mw / 2; px += cell) {
      for (let py = my - mh / 2; py < my + mh / 2; py += cell) {
        const shade = ((Math.round(px * 0.13 + py * 0.07) * 37) % 60) + 40;
        ctx.fillStyle = `rgba(${shade}, ${shade + 4}, ${shade + 10}, 0.72)`;
        ctx.fillRect(px, py, cell - 1, cell - 1);
      }
    }
  } else {
    // rect / circle / ellipse matte frame or inverted cutout
    const drawShape = () => {
      ctx.beginPath();
      if (mask.shape === "circle") {
        ctx.arc(mx, my, Math.min(mw, mh) / 2, 0, Math.PI * 2);
      } else if (mask.shape === "ellipse") {
        ctx.ellipse(mx, my, mw / 2, mh / 2, 0, 0, Math.PI * 2);
      } else {
        ctx.rect(mx - mw / 2, my - mh / 2, mw, mh);
      }
    };
    if (!mask.inverted) {
      ctx.fillStyle = "rgba(5,6,8,0.92)";
      ctx.beginPath();
      ctx.rect(0, 0, w, h);
      if (mask.shape === "circle") {
        ctx.arc(mx, my, Math.min(mw, mh) / 2, 0, Math.PI * 2, true);
      } else if (mask.shape === "ellipse") {
        ctx.ellipse(mx, my, mw / 2, mh / 2, 0, 0, Math.PI * 2, true);
      } else {
        ctx.rect(mx + mw / 2, my - mh / 2, -mw, mh);
      }
      ctx.fill("evenodd");
    } else {
      ctx.fillStyle = "rgba(5,6,8,0.94)";
      drawShape();
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawFadeOverlay(ctx: CanvasRenderingContext2D, w: number, h: number, fade: number) {
  if (!fade || fade <= 0) return;
  const alpha = Math.min(0.55, (fade / 100) * 0.65);
  ctx.fillStyle = `rgba(34, 38, 48, ${alpha.toFixed(3)})`;
  ctx.fillRect(0, 0, w, h);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Fast, low-CPU client-side Background Remover using a downscaled scratch canvas.
 * Supports Chroma Key (green/blue/custom), Corner Auto-Sample, Light Luma, and Dark Luma removal.
 */
function buildCutoutSource(
  source: HTMLImageElement | HTMLVideoElement,
  cfg: BackgroundRemovalConfig,
  cache: MediaCache,
  isExporting: boolean
): HTMLCanvasElement {
  const sw = source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
  const sh = source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;
  const maxW = isExporting ? 640 : 320;
  const scale = sw > maxW ? maxW / sw : 1;
  const tw = Math.max(16, Math.round(sw * scale));
  const th = Math.max(16, Math.round(sh * scale));

  if (!cache.bgScratchCanvas) {
    cache.bgScratchCanvas = document.createElement("canvas");
  }
  const sc = cache.bgScratchCanvas;
  if (sc.width !== tw || sc.height !== th) {
    sc.width = tw;
    sc.height = th;
  }
  const sctx = sc.getContext("2d", { willReadFrequently: true });
  if (!sctx) return sc;

  sctx.clearRect(0, 0, tw, th);
  sctx.drawImage(source, 0, 0, tw, th);

  const imgData = sctx.getImageData(0, 0, tw, th);
  const d = imgData.data;

  let keyR = 0;
  let keyG = 200;
  let keyB = 83;

  if (cfg.mode === "chroma") {
    [keyR, keyG, keyB] = hexToRgb(cfg.keyColor || "#00c853");
  } else if (cfg.mode === "corner-auto") {
    // Average the four corners for instant studio/wall background sampling
    const sampleCoords = [
      [2, 2],
      [tw - 3, 2],
      [2, th - 3],
      [tw - 3, th - 3],
      [Math.floor(tw * 0.5), 2],
    ];
    let sr = 0;
    let sg = 0;
    let sb = 0;
    for (const [x, y] of sampleCoords) {
      const idx = (Math.max(0, y) * tw + Math.max(0, x)) * 4;
      sr += d[idx];
      sg += d[idx + 1];
      sb += d[idx + 2];
    }
    keyR = sr / sampleCoords.length;
    keyG = sg / sampleCoords.length;
    keyB = sb / sampleCoords.length;
  }

  const tolDist = Math.max(10, (cfg.tolerance / 100) * 280);
  const softRange = Math.max(1, (cfg.softness / 100) * 140);
  const lumaLightThresh = Math.max(80, 255 - (cfg.tolerance / 100) * 175);
  const lumaDarkThresh = Math.min(180, (cfg.tolerance / 100) * 175);

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];

    if (cfg.mode === "chroma" || cfg.mode === "corner-auto") {
      const dr = r - keyR;
      const dg = g - keyG;
      const db = b - keyB;
      const dist = Math.sqrt(dr * dr + dg * dg + db * db);
      if (dist <= tolDist) {
        d[i + 3] = 0;
      } else if (dist < tolDist + softRange) {
        const factor = (dist - tolDist) / softRange;
        d[i + 3] = Math.round(d[i + 3] * factor);
        // Subtle green spill reduction when keying green screen
        if (cfg.mode === "chroma" && keyG > keyR * 1.25 && keyG > keyB * 1.25) {
          d[i + 1] = Math.min(g, Math.round((r + b) * 0.55));
        }
      }
    } else if (cfg.mode === "luma-light") {
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      if (luma >= lumaLightThresh) {
        d[i + 3] = 0;
      } else if (luma > lumaLightThresh - softRange) {
        d[i + 3] = Math.round(((lumaLightThresh - luma) / softRange) * 255);
      }
    } else if (cfg.mode === "luma-dark") {
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      if (luma <= lumaDarkThresh) {
        d[i + 3] = 0;
      } else if (luma < lumaDarkThresh + softRange) {
        d[i + 3] = Math.round(((luma - lumaDarkThresh) / softRange) * 255);
      }
    }
  }

  sctx.putImageData(imgData, 0, 0);
  return sc;
}

function drawBackgroundLayer(
  ctx: CanvasRenderingContext2D,
  originalSource: HTMLImageElement | HTMLVideoElement,
  cfg: BackgroundRemovalConfig,
  dw: number,
  dh: number,
  cache: MediaCache,
  onMediaReady?: () => void
) {
  if (cfg.replaceType === "transparent") {
    // Subtle checkerboard in editor; solid dark during video encoding
    ctx.fillStyle = "#0b0c10";
    ctx.fillRect(0, 0, dw, dh);
    return;
  }
  if (cfg.replaceType === "solid") {
    ctx.fillStyle = cfg.bgColor || "#0b0c10";
    ctx.fillRect(0, 0, dw, dh);
    return;
  }
  if (cfg.replaceType === "gradient") {
    const preset = BG_GRADIENT_PRESETS.find((g) => g.id === cfg.bgGradient) || BG_GRADIENT_PRESETS[0];
    const grad = ctx.createLinearGradient(0, 0, dw, dh);
    grad.addColorStop(0, preset.colors[0]);
    grad.addColorStop(1, preset.colors[1]);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, dw, dh);
    return;
  }
  if (cfg.replaceType === "image" && cfg.bgImageUrl) {
    const bgImg = getOrLoadImage(cache, cfg.bgImageUrl, onMediaReady);
    if (bgImg) {
      drawMediaIntoRect(ctx, bgImg, 0, 0, dw, dh, "cover", "static", 0);
      return;
    }
  }
  // Default: Soft blurred original background (portrait bokeh mode)
  ctx.save();
  ctx.filter = "blur(18px) brightness(72%) saturate(110%)";
  drawMediaIntoRect(ctx, originalSource, -24, -24, dw + 48, dh + 48, "cover", "static", 0);
  ctx.restore();
}

function drawMediaIntoRect(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  fit: "cover" | "contain",
  motion: TimelineClip["motion"],
  progress: number
) {
  const sw =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
      ? source.naturalWidth
      : source.width;
  const sh =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
      ? source.naturalHeight
      : source.height;
  if (!sw || !sh) return;

  const p = Math.max(0, Math.min(1, progress));
  let scale = 1;
  let offsetX = 0;
  let offsetY = 0;

  if (motion === "zoom-in") {
    scale = 1 + p * 0.11;
  } else if (motion === "zoom-out") {
    scale = 1.11 - p * 0.11;
  } else if (motion === "pan-left") {
    scale = 1.1;
    offsetX = (0.5 - p) * dw * 0.07;
  } else if (motion === "pan-right") {
    scale = 1.1;
    offsetX = (p - 0.5) * dw * 0.07;
  } else if (motion === "tilt-up") {
    scale = 1.1;
    offsetY = (0.5 - p) * dh * 0.06;
  }

  ctx.save();
  ctx.beginPath();
  ctx.rect(dx, dy, dw, dh);
  ctx.clip();

  const srcRatio = sw / sh;
  const dstRatio = dw / dh;
  let drawW = dw;
  let drawH = dh;

  if (fit === "cover") {
    if (srcRatio > dstRatio) {
      drawH = dh;
      drawW = dh * srcRatio;
    } else {
      drawW = dw;
      drawH = dw / srcRatio;
    }
  } else {
    if (srcRatio > dstRatio) {
      drawW = dw;
      drawH = dw / srcRatio;
    } else {
      drawH = dh;
      drawW = dh * srcRatio;
    }
  }

  const cx = dx + dw / 2 + offsetX;
  const cy = dy + dh / 2 + offsetY;
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

function drawVignette(ctx: CanvasRenderingContext2D, w: number, h: number, strength: number) {
  if (strength <= 0) return;
  const alpha = Math.min(0.88, (strength / 100) * 0.88);
  const grad = ctx.createRadialGradient(
    w / 2,
    h / 2,
    Math.min(w, h) * 0.25,
    w / 2,
    h / 2,
    Math.max(w, h) * 0.72
  );
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(1, `rgba(0,0,0,${alpha.toFixed(3)})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
}

/**
 * Lightweight, GPU-friendly Canvas Video & Photo Effects.
 * Designed to keep preview smooth without CPU spikes.
 */
function applyVideoEffects(
  ctx: CanvasRenderingContext2D,
  effects: AppliedEffect[],
  clipTime: number,
  w: number,
  h: number,
  cache: MediaCache
) {
  if (!effects || effects.length === 0) return;
  const minDim = Math.min(w, h);

  for (const fx of effects) {
    const amt = Math.max(0.05, Math.min(1, fx.intensity / 100));
    ctx.save();

    switch (fx.id) {
      case "film-grain": {
        const grain = getGrainCanvas(cache);
        const shiftX = Math.floor((clipTime * 97) % 180);
        const shiftY = Math.floor((clipTime * 53) % 180);
        ctx.globalAlpha = amt * 0.52;
        ctx.globalCompositeOperation = "overlay";
        for (let x = -shiftX; x < w; x += 180) {
          for (let y = -shiftY; y < h; y += 180) {
            ctx.drawImage(grain, x, y);
          }
        }
        break;
      }

      case "light-leak": {
        const sweep = (Math.sin(clipTime * 0.9) * 0.5 + 0.5) * w * 0.65;
        const grad = ctx.createRadialGradient(sweep, h * 0.25, 10, sweep, h * 0.35, w * 0.62);
        grad.addColorStop(0, `rgba(255, 128, 64, ${(0.55 * amt).toFixed(2)})`);
        grad.addColorStop(0.45, `rgba(232, 74, 62, ${(0.25 * amt).toFixed(2)})`);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        break;
      }

      case "warm-flare": {
        const fxX = w * (0.15 + Math.sin(clipTime * 0.4) * 0.08);
        const fxY = h * 0.18;
        const grad = ctx.createRadialGradient(fxX, fxY, 4, fxX, fxY, w * 0.52);
        grad.addColorStop(0, `rgba(255, 244, 210, ${(0.75 * amt).toFixed(2)})`);
        grad.addColorStop(0.28, `rgba(255, 174, 72, ${(0.35 * amt).toFixed(2)})`);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        break;
      }

      case "cinema-bloom": {
        const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, minDim * 0.05, w * 0.5, h * 0.5, Math.max(w, h) * 0.65);
        grad.addColorStop(0, `rgba(255, 232, 196, ${(0.24 * amt).toFixed(2)})`);
        grad.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        break;
      }

      case "soft-glow": {
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = `rgba(219, 234, 254, ${(0.18 * amt).toFixed(2)})`;
        ctx.fillRect(0, 0, w, h);
        break;
      }

      case "bokeh-lights": {
        ctx.globalCompositeOperation = "screen";
        const count = 9;
        for (let i = 0; i < count; i++) {
          const seed = i * 2.39996;
          const bx = ((Math.sin(seed * 3.1 + clipTime * 0.25) * 0.5 + 0.5) * 0.92 + 0.04) * w;
          const by = ((Math.cos(seed * 2.2 + clipTime * 0.18) * 0.5 + 0.5) * 0.85 + 0.08) * h;
          const r = minDim * (0.045 + (i % 3) * 0.028);
          const g = ctx.createRadialGradient(bx, by, 1, bx, by, r);
          const hue = i % 2 === 0 ? "255,212,112" : "251,146,60";
          g.addColorStop(0, `rgba(${hue},${(0.28 * amt).toFixed(2)})`);
          g.addColorStop(1, `rgba(${hue},0)`);
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(bx, by, r, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case "golden-dust": {
        ctx.globalCompositeOperation = "screen";
        for (let i = 0; i < 24; i++) {
          const px = ((i * 73.1 + clipTime * (12 + (i % 5) * 4)) % (w + 40)) - 20;
          const py = ((i * 41.7 - clipTime * (18 + (i % 4) * 6)) % h + h) % h;
          const r = Math.max(1.2, (1.5 + (i % 3)) * (minDim / 720));
          ctx.fillStyle = `rgba(255, 224, 150, ${(0.55 * amt * (0.4 + 0.6 * Math.abs(Math.sin(clipTime * 2 + i)))).toFixed(2)})`;
          ctx.beginPath();
          ctx.arc(px, py, r, 0, Math.PI * 2);
          ctx.fill();
        }
        break;
      }

      case "vhs-retro": {
        // Light horizontal scanlines
        ctx.fillStyle = `rgba(0,0,0,${(0.24 * amt).toFixed(2)})`;
        const step = Math.max(3, Math.round(minDim / 180));
        for (let y = 0; y < h; y += step * 2) {
          ctx.fillRect(0, y, w, step * 0.8);
        }
        // Subtle moving tracking bar
        const barY = ((clipTime * 90) % (h + 60)) - 30;
        ctx.fillStyle = `rgba(255,255,255,${(0.08 * amt).toFixed(2)})`;
        ctx.fillRect(0, barY, w, Math.max(6, h * 0.025));
        break;
      }

      case "matte-fade": {
        ctx.fillStyle = `rgba(38, 42, 54, ${(0.32 * amt).toFixed(2)})`;
        ctx.fillRect(0, 0, w, h);
        break;
      }

      case "sepia-classic": {
        ctx.globalCompositeOperation = "color";
        ctx.fillStyle = `rgba(148, 106, 62, ${(0.65 * amt).toFixed(2)})`;
        ctx.fillRect(0, 0, w, h);
        break;
      }

      case "duotone-sunset": {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, `rgba(249, 115, 22, ${(0.45 * amt).toFixed(2)})`);
        grad.addColorStop(1, `rgba(124, 58, 237, ${(0.48 * amt).toFixed(2)})`);
        ctx.globalCompositeOperation = "soft-light";
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        break;
      }

      case "duotone-cool": {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, `rgba(20, 184, 166, ${(0.45 * amt).toFixed(2)})`);
        grad.addColorStop(1, `rgba(30, 58, 138, ${(0.52 * amt).toFixed(2)})`);
        ctx.globalCompositeOperation = "soft-light";
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        break;
      }

      case "contrast-pop": {
        ctx.globalCompositeOperation = "overlay";
        ctx.fillStyle = `rgba(128,128,128,${(0.08 * amt).toFixed(2)})`;
        ctx.fillRect(0, 0, w, h);
        drawVignette(ctx, w, h, amt * 35);
        break;
      }

      case "vignette-pulse": {
        const pulse = 0.8 + Math.sin(clipTime * 2.2) * 0.2;
        drawVignette(ctx, w, h, Math.min(100, amt * 88 * pulse));
        break;
      }

      case "blur-edges": {
        const topG = ctx.createLinearGradient(0, 0, 0, h * 0.28);
        topG.addColorStop(0, `rgba(6,8,12,${(0.55 * amt).toFixed(2)})`);
        topG.addColorStop(1, "rgba(6,8,12,0)");
        ctx.fillStyle = topG;
        ctx.fillRect(0, 0, w, h * 0.28);

        const botG = ctx.createLinearGradient(0, h, 0, h * 0.72);
        botG.addColorStop(0, `rgba(6,8,12,${(0.55 * amt).toFixed(2)})`);
        botG.addColorStop(1, "rgba(6,8,12,0)");
        ctx.fillStyle = botG;
        ctx.fillRect(0, h * 0.72, w, h * 0.28);
        break;
      }

      case "mirror-split": {
        // Flip left half onto right half cleanly
        if (!cache.fxScratchCanvas) cache.fxScratchCanvas = document.createElement("canvas");
        const fc = cache.fxScratchCanvas;
        const hw = Math.floor(w / 2);
        if (fc.width !== hw || fc.height !== h) {
          fc.width = hw;
          fc.height = h;
        }
        const fctx = fc.getContext("2d");
        if (fctx) {
          fctx.drawImage(ctx.canvas, 0, 0, hw, h, 0, 0, hw, h);
          ctx.translate(w, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(fc, 0, 0, hw, h, 0, 0, hw, h);
        }
        break;
      }

      case "rgb-split": {
        const shift = Math.round(amt * minDim * 0.014);
        ctx.globalCompositeOperation = "screen";
        ctx.fillStyle = "rgba(255, 45, 85, 0.16)";
        ctx.fillRect(-shift, 0, w, h);
        ctx.fillStyle = "rgba(45, 200, 255, 0.16)";
        ctx.fillRect(shift, 0, w, h);
        break;
      }

      case "glitch-lite": {
        const tick = Math.floor(clipTime * 10);
        if (tick % 3 === 0) {
          for (let i = 0; i < 4; i++) {
            const gy = ((tick * 73 + i * 197) % h);
            const gh = Math.max(4, (i % 2 + 1) * (minDim * 0.025));
            const color = i % 2 === 0 ? "rgba(6,182,212,0.22)" : "rgba(236,72,153,0.2)";
            ctx.fillStyle = color;
            ctx.fillRect(0, gy, w, gh);
          }
        }
        break;
      }

      case "rain-streak": {
        ctx.strokeStyle = `rgba(215, 232, 255, ${(0.36 * amt).toFixed(2)})`;
        ctx.lineWidth = Math.max(1, minDim / 640);
        ctx.beginPath();
        for (let i = 0; i < 45; i++) {
          const rx = ((i * 97 + clipTime * 140) % (w + 100)) - 50;
          const ry = ((i * 63 + clipTime * 760) % (h + 120)) - 60;
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 10, ry + 34);
        }
        ctx.stroke();
        break;
      }

      case "speed-lines": {
        ctx.strokeStyle = `rgba(255,255,255,${(0.28 * amt).toFixed(2)})`;
        ctx.lineWidth = Math.max(1.5, minDim / 480);
        const cx = w / 2;
        const cy = h / 2;
        const outerR = Math.hypot(cx, cy);
        ctx.beginPath();
        for (let i = 0; i < 20; i++) {
          const angle = (i / 20) * Math.PI * 2 + Math.sin(clipTime * 12 + i) * 0.05;
          const innerR = minDim * (0.42 + ((i * 7 + Math.floor(clipTime * 8)) % 5) * 0.04);
          ctx.moveTo(cx + Math.cos(angle) * innerR, cy + Math.sin(angle) * innerR);
          ctx.lineTo(cx + Math.cos(angle) * outerR, cy + Math.sin(angle) * outerR);
        }
        ctx.stroke();
        break;
      }

      default: {
        // Parameterized engine for all 208+ Studio Video Effects
        const def = STUDIO_EFFECT_MAP[fx.id];
        if (!def) break;
        const { engine, colorA, colorB, labelBadge } = def.spec;
        if (engine === "grain") {
          const grain = getGrainCanvas(cache);
          const sx = Math.floor((clipTime * 110) % 180);
          const sy = Math.floor((clipTime * 61) % 180);
          ctx.globalAlpha = amt * 0.55;
          ctx.globalCompositeOperation = "overlay";
          for (let x = -sx; x < w; x += 180) {
            for (let y = -sy; y < h; y += 180) ctx.drawImage(grain, x, y);
          }
        } else if (engine === "leak" || engine === "flare" || engine === "glow") {
          const sweep = (Math.sin(clipTime * 0.85) * 0.5 + 0.5) * w * 0.72 + w * 0.14;
          const grad = ctx.createRadialGradient(sweep, h * 0.28, 12, sweep, h * 0.35, w * 0.65);
          grad.addColorStop(0, hexToRgba(colorA, amt * 56));
          grad.addColorStop(0.5, hexToRgba(colorB, amt * 26));
          grad.addColorStop(1, "rgba(0,0,0,0)");
          ctx.globalCompositeOperation = "screen";
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, w, h);
        } else if (engine === "scanlines") {
          ctx.globalAlpha = amt * 0.42;
          ctx.fillStyle = colorB;
          const gap = Math.max(3, Math.round(minDim / 180));
          for (let y = 0; y < h; y += gap * 2) ctx.fillRect(0, y, w, gap);
          const bandY = (clipTime * 90) % h;
          ctx.fillStyle = hexToRgba(colorA, amt * 28);
          ctx.fillRect(0, bandY, w, Math.max(8, h * 0.025));
        } else if (engine === "glitch" || engine === "rgb") {
          const pulse = Math.sin(clipTime * 19) > 0.25 ? 1 : 0.35;
          ctx.globalCompositeOperation = "screen";
          ctx.fillStyle = hexToRgba(colorA, amt * 34 * pulse);
          ctx.fillRect(Math.sin(clipTime * 27) * 18, h * ((clipTime * 0.7) % 0.85), w, h * 0.06);
          ctx.fillStyle = hexToRgba(colorB, amt * 32 * pulse);
          ctx.fillRect(-Math.cos(clipTime * 23) * 18, h * (((clipTime * 0.9) + 0.4) % 0.85), w, h * 0.05);
        } else if (engine === "rain") {
          const isSnow = def.id.includes("snow") || def.id.includes("blizzard");
          const isFog = def.id.includes("fog") || def.id.includes("mist") || def.id.includes("haze");
          if (isFog) {
            const fg = ctx.createLinearGradient(0, h * 0.2, 0, h);
            fg.addColorStop(0, "rgba(0,0,0,0)");
            fg.addColorStop(1, hexToRgba(colorA, amt * 46));
            ctx.fillStyle = fg;
            ctx.fillRect(0, 0, w, h);
          } else if (isSnow) {
            ctx.fillStyle = hexToRgba(colorA, amt * 80);
            for (let i = 0; i < 42; i++) {
              const x = ((i * 97 + clipTime * (30 + (i % 5) * 12)) % (w + 40)) - 20;
              const y = ((i * 67 + clipTime * (85 + (i % 7) * 18)) % (h + 40)) - 20;
              ctx.beginPath();
              ctx.arc(x, y, Math.max(1.5, minDim * (0.002 + (i % 3) * 0.0018)), 0, Math.PI * 2);
              ctx.fill();
            }
          } else {
            ctx.strokeStyle = hexToRgba(colorA, amt * 48);
            ctx.lineWidth = Math.max(1, minDim / 640);
            ctx.beginPath();
            for (let i = 0; i < 54; i++) {
              const rx = ((i * 73 + clipTime * 190) % (w + 60)) - 30;
              const ry = ((i * 49 + clipTime * 720) % (h + 80)) - 40;
              ctx.moveTo(rx, ry);
              ctx.lineTo(rx - 10, ry + 36);
            }
            ctx.stroke();
          }
        } else if (engine === "embers" || engine === "dust" || engine === "bokeh") {
          ctx.globalCompositeOperation = "screen";
          const count = engine === "bokeh" ? 14 : 32;
          for (let i = 0; i < count; i++) {
            const x = ((i * 113 + Math.sin(clipTime * 1.1 + i) * 42) % w + w) % w;
            const rise = engine === "embers" ? -clipTime * (45 + (i % 5) * 18) : clipTime * 22;
            const y = ((i * 79 + rise) % h + h) % h;
            const r = engine === "bokeh" ? minDim * (0.03 + (i % 4) * 0.018) : Math.max(2, minDim * (0.003 + (i % 3) * 0.002));
            ctx.fillStyle = hexToRgba(i % 2 === 0 ? colorA : colorB, engine === "bokeh" ? amt * 22 : amt * 65);
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
          }
        } else if (engine === "smoke") {
          const sg = ctx.createRadialGradient(
            w * (0.35 + Math.sin(clipTime * 0.4) * 0.15),
            h * 0.85,
            minDim * 0.08,
            w * 0.5,
            h * 0.72,
            w * 0.75
          );
          sg.addColorStop(0, hexToRgba(colorA, amt * 42));
          sg.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = sg;
          ctx.fillRect(0, 0, w, h);
        } else if (engine === "letterbox") {
          const barH = Math.round(h * 0.11 * amt);
          ctx.fillStyle = colorA;
          ctx.fillRect(0, 0, w, barH);
          ctx.fillRect(0, h - barH, w, barH);
          ctx.fillStyle = hexToRgba(colorB, 45);
          ctx.fillRect(0, barH, w, 2);
          ctx.fillRect(0, h - barH - 2, w, 2);
        } else if (engine === "rec-frame") {
          const pad = Math.round(minDim * 0.045);
          const arm = Math.round(minDim * 0.06);
          ctx.strokeStyle = hexToRgba(colorA, amt * 80);
          ctx.lineWidth = Math.max(2, Math.round(minDim * 0.004));
          ctx.beginPath();
          // 4 corners
          ctx.moveTo(pad, pad + arm); ctx.lineTo(pad, pad); ctx.lineTo(pad + arm, pad);
          ctx.moveTo(w - pad - arm, pad); ctx.lineTo(w - pad, pad); ctx.lineTo(w - pad, pad + arm);
          ctx.moveTo(pad, h - pad - arm); ctx.lineTo(pad, h - pad); ctx.lineTo(pad + arm, h - pad);
          ctx.moveTo(w - pad - arm, h - pad); ctx.lineTo(w - pad, h - pad); ctx.lineTo(w - pad, h - pad - arm);
          ctx.stroke();
          // Badge
          ctx.fillStyle = colorB;
          ctx.beginPath();
          ctx.arc(pad + arm * 0.5, pad + arm * 0.5, Math.max(5, minDim * 0.011), 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = colorA;
          ctx.font = `700 ${Math.round(minDim * 0.028)}px "JetBrains Mono", monospace`;
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(labelBadge || "REC", pad + arm * 0.85, pad + arm * 0.5);
        } else if (engine === "matrix") {
          ctx.font = `600 ${Math.max(12, Math.round(minDim * 0.022))}px "JetBrains Mono", monospace`;
          ctx.fillStyle = hexToRgba(colorA, amt * 36);
          for (let col = 0; col < 18; col++) {
            const x = (col / 18) * w + 8;
            const y = ((clipTime * (90 + (col % 5) * 32) + col * 73) % (h + 120)) - 60;
            ctx.fillText(col % 2 === 0 ? "10110" : "01001", x, y);
            ctx.fillText(col % 3 === 0 ? "AF-9" : "0x4C", x, y - 24);
          }
        } else if (engine === "heartbeat" || engine === "flash-pulse") {
          const pulse = (Math.sin(clipTime * (engine === "heartbeat" ? 5.2 : 4.0)) * 0.5 + 0.5) * amt;
          const vg = ctx.createRadialGradient(w / 2, h / 2, minDim * 0.28, w / 2, h / 2, Math.max(w, h) * 0.72);
          vg.addColorStop(0, "rgba(0,0,0,0)");
          vg.addColorStop(1, hexToRgba(colorA, pulse * 68));
          ctx.fillStyle = vg;
          ctx.fillRect(0, 0, w, h);
        } else if (engine === "tiltshift") {
          const tg = ctx.createLinearGradient(0, 0, 0, h);
          tg.addColorStop(0, hexToRgba(colorA, amt * 52));
          tg.addColorStop(0.28, "rgba(0,0,0,0)");
          tg.addColorStop(0.72, "rgba(0,0,0,0)");
          tg.addColorStop(1, hexToRgba(colorA, amt * 52));
          ctx.fillStyle = tg;
          ctx.fillRect(0, 0, w, h);
        } else if (engine === "energy") {
          ctx.globalCompositeOperation = "screen";
          ctx.strokeStyle = hexToRgba(colorA, amt * 45);
          ctx.lineWidth = Math.max(2, minDim / 320);
          ctx.beginPath();
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2 + clipTime * 0.7;
            ctx.moveTo(w / 2 + Math.cos(a) * minDim * 0.36, h / 2 + Math.sin(a) * minDim * 0.36);
            ctx.lineTo(w / 2 + Math.cos(a) * Math.max(w, h) * 0.65, h / 2 + Math.sin(a) * Math.max(w, h) * 0.65);
          }
          ctx.stroke();
        } else {
          // duotone / matte / sepia / color wash
          const cg = ctx.createLinearGradient(0, 0, w, h);
          cg.addColorStop(0, hexToRgba(colorA, amt * 38));
          cg.addColorStop(1, hexToRgba(colorB, amt * 34));
          ctx.globalCompositeOperation = engine === "matte" ? "source-over" : "soft-light";
          ctx.fillStyle = cg;
          ctx.fillRect(0, 0, w, h);
        }
        break;
      }
    }

    ctx.restore();
  }
}

function drawFallbackPlaceholder(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  label: string
) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, "#171a24");
  grad.addColorStop(1, "#0d0f15");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#64748b";
  ctx.font = `600 ${Math.round(Math.min(w, h) * 0.04)}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, w / 2, h / 2);
}

export function renderClipToContext(
  ctx: CanvasRenderingContext2D,
  clip: TimelineClip,
  clipTime: number,
  w: number,
  h: number,
  cache: MediaCache,
  onMediaReady?: () => void,
  fallbackSecondaryUrls?: string[],
  isExporting = false
) {
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#08090d";
  ctx.fillRect(0, 0, w, h);

  const animOpacity = evaluateKeyframes(clip.keyframes?.opacity, clipTime, clip.opacity);
  ctx.globalAlpha = Math.max(0, Math.min(1, animOpacity / 100));
  if (clip.blendMode && clip.blendMode !== "source-over") {
    ctx.globalCompositeOperation = clip.blendMode;
  }

  const progress = clip.duration > 0 ? Math.max(0, Math.min(1, clipTime / clip.duration)) : 0;
  let originalSource: HTMLImageElement | HTMLVideoElement | null = null;

  let fallbackLabel = clip.name;
  if (clip.type === "video") {
    const vid = getOrLoadVideo(cache, clip.url, onMediaReady);
    if (vid.readyState >= 2 && vid.videoWidth > 0) {
      originalSource = vid;
    } else if (vid.readyState >= 1 && vid.videoWidth > 0 && vid.seeking) {
      originalSource = vid;
    } else if (vid.error) {
      fallbackLabel = "Video format unsupported — please use MP4 (H.264) or WebM";
    } else {
      fallbackLabel = `Loading video: ${clip.name}`;
    }
  } else {
    originalSource = getOrLoadImage(cache, clip.url, onMediaReady);
  }

  if (!originalSource) {
    drawFallbackPlaceholder(ctx, w, h, fallbackLabel);
    ctx.restore();
    return;
  }

  // Optional Background Removal Layer
  let foregroundSource: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement = originalSource;
  const bgRem = clip.bgRemoval;
  if (bgRem?.enabled) {
    drawBackgroundLayer(ctx, originalSource, bgRem, w, h, cache, onMediaReady);
    foregroundSource = buildCutoutSource(originalSource, bgRem, cache, isExporting);
  }

  const filterStr = buildFilterString(clip.adjustments);
  const template = clip.photoTemplate || "full-bleed";
  const minDim = Math.min(w, h);

  // Evaluate Premiere-style Motion keyframes (Position X/Y, Scale, Rotation)
  const animScale = evaluateKeyframes(clip.keyframes?.scale, clipTime, clip.scale ?? 100);
  const animRotation = evaluateKeyframes(clip.keyframes?.rotation, clipTime, clip.rotation ?? 0);
  const animPosX = evaluateKeyframes(clip.keyframes?.x, clipTime, clip.posX ?? 0.5);
  const animPosY = evaluateKeyframes(clip.keyframes?.y, clipTime, clip.posY ?? 0.5);
  const offsetX = (animPosX - 0.5) * w;
  const offsetY = (animPosY - 0.5) * h;

  const hasTransform =
    animScale !== 100 ||
    animRotation !== 0 ||
    offsetX !== 0 ||
    offsetY !== 0 ||
    clip.flipH ||
    clip.flipV;

  ctx.save();
  if (hasTransform) {
    ctx.translate(w / 2 + offsetX, h / 2 + offsetY);
    if (animRotation) ctx.rotate((animRotation * Math.PI) / 180);
    const s = animScale / 100;
    ctx.scale(s * (clip.flipH ? -1 : 1), s * (clip.flipV ? -1 : 1));
    ctx.translate(-w / 2, -h / 2);
  }

  if (template === "full-bleed") {
    if (filterStr !== "none") ctx.filter = filterStr;
    drawMediaIntoRect(ctx, foregroundSource, 0, 0, w, h, clip.fit, clip.motion, progress);
    if (filterStr !== "none") ctx.filter = "none";
    if (clip.adjustments.vignette > 0) drawVignette(ctx, w, h, clip.adjustments.vignette);
  } else if (template === "cinema-letterbox") {
    if (filterStr !== "none") ctx.filter = filterStr;
    drawMediaIntoRect(ctx, foregroundSource, 0, 0, w, h, "cover", clip.motion, progress);
    if (filterStr !== "none") ctx.filter = "none";
    drawVignette(ctx, w, h, Math.max(20, clip.adjustments.vignette));
    const barH = Math.round(h * 0.11);
    ctx.fillStyle = "#050507";
    ctx.fillRect(0, 0, w, barH);
    ctx.fillRect(0, h - barH, w, barH);
  } else if (template === "polaroid") {
    if (!bgRem?.enabled) {
      ctx.filter = "blur(24px) brightness(48%) saturate(85%)";
      drawMediaIntoRect(ctx, originalSource, -30, -30, w + 60, h + 60, "cover", "static", 0);
      ctx.filter = "none";
    }

    const cardW = minDim * (w > h ? 0.92 : 0.78);
    const cardH = minDim * (w > h ? 0.84 : 0.96);
    const pad = Math.round(minDim * 0.032);
    const bottomPad = Math.round(minDim * 0.11);
    const cx = (w - cardW) / 2;
    const cy = (h - cardH) / 2;

    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.rotate(-0.025 + progress * 0.015);
    ctx.translate(-w / 2, -h / 2);

    ctx.shadowColor = "rgba(0,0,0,0.48)";
    ctx.shadowBlur = minDim * 0.05;
    ctx.shadowOffsetY = minDim * 0.02;
    ctx.fillStyle = "#f7f4ee";
    drawRoundedRectPath(ctx, cx, cy, cardW, cardH, 6);
    ctx.fill();
    ctx.shadowColor = "transparent";

    ctx.filter = filterStr;
    drawMediaIntoRect(
      ctx,
      foregroundSource,
      cx + pad,
      cy + pad,
      cardW - pad * 2,
      cardH - pad - bottomPad,
      "cover",
      clip.motion,
      progress
    );
    ctx.filter = "none";

    const caption = clip.templateCaption || clip.name;
    ctx.fillStyle = "#262320";
    ctx.font = `600 ${Math.round(minDim * 0.04)}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(caption, w / 2, cy + cardH - bottomPad * 0.5);
    ctx.restore();
  } else if (template === "film-strip") {
    ctx.fillStyle = "#101114";
    ctx.fillRect(0, 0, w, h);
    const framePadX = w * 0.08;
    const framePadY = h * 0.11;
    ctx.filter = filterStr;
    drawMediaIntoRect(ctx, foregroundSource, framePadX, framePadY, w - framePadX * 2, h - framePadY * 2, "cover", clip.motion, progress);
    ctx.filter = "none";
    drawVignette(ctx, w, h, 35);

    ctx.fillStyle = "#2a2d36";
    const holeW = Math.round(minDim * 0.032);
    const holeH = Math.round(minDim * 0.045);
    const gap = Math.round(holeW * 2.1);
    const topY = Math.round((framePadY - holeH) / 2);
    const botY = Math.round(h - framePadY + (framePadY - holeH) / 2);
    for (let x = Math.round(framePadX * 0.5); x < w - framePadX * 0.4; x += gap) {
      drawRoundedRectPath(ctx, x, topY, holeW, holeH, 4);
      ctx.fill();
      drawRoundedRectPath(ctx, x, botY, holeW, holeH, 4);
      ctx.fill();
    }

    ctx.fillStyle = "rgba(212,162,76,0.75)";
    ctx.font = `500 ${Math.round(minDim * 0.02)}px "JetBrains Mono", monospace`;
    ctx.textAlign = "left";
    ctx.fillText("35MM FILM · DRISHYACUT", framePadX, h - framePadY * 0.16);
  } else if (template === "magazine-cover") {
    ctx.filter = filterStr;
    drawMediaIntoRect(ctx, foregroundSource, 0, 0, w, h, "cover", clip.motion, progress);
    ctx.filter = "none";

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "rgba(0,0,0,0.48)");
    grad.addColorStop(0.28, "rgba(0,0,0,0)");
    grad.addColorStop(0.7, "rgba(0,0,0,0)");
    grad.addColorStop(1, "rgba(0,0,0,0.68)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    const inset = Math.round(minDim * 0.042);
    ctx.strokeStyle = "rgba(245, 232, 200, 0.72)";
    ctx.lineWidth = Math.max(2, Math.round(minDim * 0.004));
    ctx.strokeRect(inset, inset, w - inset * 2, h - inset * 2);

    ctx.fillStyle = "#faf3e3";
    ctx.font = `800 ${Math.round(minDim * 0.09)}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText("HORIZON", w / 2, inset * 1.45);

    ctx.fillStyle = "#d4a24c";
    ctx.font = `600 ${Math.round(minDim * 0.028)}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
    ctx.textBaseline = "bottom";
    ctx.fillText(clip.templateCaption || "Travel Issue · 2026", w / 2, h - inset * 1.4);
  } else if (template === "gallery-matte") {
    ctx.fillStyle = "#ece9e2";
    ctx.fillRect(0, 0, w, h);
    const padX = Math.round(w * 0.085);
    const padY = Math.round(h * 0.095);
    ctx.strokeStyle = "rgba(0,0,0,0.14)";
    ctx.lineWidth = 2;
    ctx.strokeRect(padX - 6, padY - 6, w - padX * 2 + 12, h - padY * 2 + 12);

    ctx.filter = filterStr;
    drawMediaIntoRect(ctx, foregroundSource, padX, padY, w - padX * 2, h - padY * 2, "cover", clip.motion, progress);
    ctx.filter = "none";
  } else if (template === "rounded-card") {
    if (!bgRem?.enabled) {
      ctx.filter = "blur(28px) brightness(50%) saturate(90%)";
      drawMediaIntoRect(ctx, originalSource, -40, -40, w + 80, h + 80, "cover", "static", 0);
      ctx.filter = "none";
    }
    const padX = Math.round(w * 0.075);
    const padY = Math.round(h * 0.085);
    const cw = w - padX * 2;
    const ch = h - padY * 2;

    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.55)";
    ctx.shadowBlur = minDim * 0.06;
    ctx.shadowOffsetY = minDim * 0.02;
    drawRoundedRectPath(ctx, padX, padY, cw, ch, Math.round(minDim * 0.036));
    ctx.fillStyle = "#111";
    ctx.fill();
    ctx.shadowColor = "transparent";

    drawRoundedRectPath(ctx, padX, padY, cw, ch, Math.round(minDim * 0.036));
    ctx.clip();
    ctx.filter = filterStr;
    drawMediaIntoRect(ctx, foregroundSource, padX, padY, cw, ch, "cover", clip.motion, progress);
    ctx.filter = "none";
    ctx.restore();

    ctx.strokeStyle = "rgba(255,255,255,0.22)";
    ctx.lineWidth = 2;
    drawRoundedRectPath(ctx, padX, padY, cw, ch, Math.round(minDim * 0.036));
    ctx.stroke();
  } else if (template === "shadow-float") {
    ctx.fillStyle = "#14161e";
    ctx.fillRect(0, 0, w, h);
    const padX = Math.round(w * 0.1);
    const padY = Math.round(h * 0.11);
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.72)";
    ctx.shadowBlur = minDim * 0.08;
    ctx.shadowOffsetY = minDim * 0.03;
    ctx.fillStyle = "#fff";
    ctx.fillRect(padX - 6, padY - 6, w - padX * 2 + 12, h - padY * 2 + 12);
    ctx.shadowColor = "transparent";
    ctx.filter = filterStr;
    drawMediaIntoRect(ctx, foregroundSource, padX, padY, w - padX * 2, h - padY * 2, "cover", clip.motion, progress);
    ctx.filter = "none";
    ctx.restore();
  } else if (template === "editorial-split") {
    ctx.fillStyle = "#11131a";
    ctx.fillRect(0, 0, w, h);
    const sideW = Math.round(w * 0.24);
    ctx.filter = filterStr;
    drawMediaIntoRect(ctx, foregroundSource, sideW, 0, w - sideW, h, "cover", clip.motion, progress);
    ctx.filter = "none";
    ctx.fillStyle = "#e85d35";
    ctx.fillRect(sideW - 4, 0, 4, h);
    ctx.fillStyle = "#f2f3f7";
    ctx.font = `700 ${Math.round(minDim * 0.038)}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(clip.templateCaption || "Visual Story", Math.round(sideW * 0.16), h * 0.5);
  } else if (template === "split-duo") {
    const gap = Math.round(minDim * 0.015);
    const secUrl = clip.secondaryUrl || fallbackSecondaryUrls?.[0] || clip.url;
    const secImg = getOrLoadImage(cache, secUrl, onMediaReady);

    ctx.fillStyle = "#0a0b0f";
    ctx.fillRect(0, 0, w, h);
    ctx.filter = filterStr;
    const halfW = (w - gap) / 2;
    drawMediaIntoRect(ctx, foregroundSource, 0, 0, halfW, h, "cover", "zoom-in", progress);
    drawMediaIntoRect(ctx, secImg || foregroundSource, halfW + gap, 0, halfW, h, "cover", "zoom-out", progress);
    ctx.filter = "none";
  } else if (template === "collage-trio") {
    const gap = Math.round(minDim * 0.016);
    const pad = Math.round(minDim * 0.024);
    const secUrl = clip.secondaryUrl || fallbackSecondaryUrls?.[0] || clip.url;
    const terUrl = clip.tertiaryUrl || fallbackSecondaryUrls?.[1] || secUrl;
    const secImg = getOrLoadImage(cache, secUrl, onMediaReady);
    const terImg = getOrLoadImage(cache, terUrl, onMediaReady);

    ctx.fillStyle = "#101218";
    ctx.fillRect(0, 0, w, h);
    const innerW = w - pad * 2;
    const innerH = h - pad * 2;
    const leftW = Math.round(innerW * 0.58 - gap / 2);
    const rightW = innerW - leftW - gap;
    const rightH = (innerH - gap) / 2;

    ctx.filter = filterStr;
    drawMediaIntoRect(ctx, foregroundSource, pad, pad, leftW, innerH, "cover", clip.motion, progress);
    drawMediaIntoRect(ctx, secImg || foregroundSource, pad + leftW + gap, pad, rightW, rightH, "cover", "zoom-out", progress);
    drawMediaIntoRect(ctx, terImg || foregroundSource, pad + leftW + gap, pad + rightH + gap, rightW, rightH, "cover", "pan-left", progress);
    ctx.filter = "none";
  } else if (template === "vintage-border") {
    ctx.fillStyle = "#221c16";
    ctx.fillRect(0, 0, w, h);
    const pad = Math.round(minDim * 0.055);
    ctx.filter = `sepia(34%) contrast(96%) brightness(98%) ${filterStr}`;
    drawMediaIntoRect(ctx, foregroundSource, pad, pad, w - pad * 2, h - pad * 2, "cover", clip.motion, progress);
    ctx.filter = "none";
    drawVignette(ctx, w, h, 48);

    ctx.strokeStyle = "rgba(218, 188, 134, 0.65)";
    ctx.lineWidth = Math.max(2, Math.round(minDim * 0.004));
    ctx.strokeRect(pad * 0.65, pad * 0.65, w - pad * 1.3, h - pad * 1.3);
    ctx.strokeRect(pad * 0.85, pad * 0.85, w - pad * 1.7, h - pad * 1.7);
  } else if (template === "diagonal-frame") {
    ctx.filter = filterStr;
    drawMediaIntoRect(ctx, foregroundSource, 0, 0, w, h, "cover", clip.motion, progress);
    ctx.filter = "none";

    ctx.fillStyle = "rgba(232, 93, 53, 0.92)";
    ctx.beginPath();
    ctx.moveTo(0, h - minDim * 0.24);
    ctx.lineTo(minDim * 0.24, h);
    ctx.lineTo(0, h);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "rgba(11, 12, 16, 0.84)";
    ctx.beginPath();
    ctx.moveTo(w - minDim * 0.34, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, minDim * 0.14);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#fff";
    ctx.font = `700 ${Math.round(minDim * 0.03)}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
    ctx.textAlign = "right";
    ctx.textBaseline = "top";
    ctx.fillText(clip.templateCaption || "Featured", w - minDim * 0.03, minDim * 0.025);
  } else if (template === "warm-vignette") {
    ctx.filter = filterStr;
    drawMediaIntoRect(ctx, foregroundSource, 0, 0, w, h, "cover", clip.motion, progress);
    ctx.filter = "none";
    const warmGrad = ctx.createRadialGradient(w * 0.5, h * 0.45, minDim * 0.2, w * 0.5, h * 0.5, Math.max(w, h) * 0.72);
    warmGrad.addColorStop(0, "rgba(232, 145, 70, 0.08)");
    warmGrad.addColorStop(1, "rgba(18, 10, 6, 0.74)");
    ctx.fillStyle = warmGrad;
    ctx.fillRect(0, 0, w, h);
  }

  ctx.restore();

  // Apply Matte Fade (Lumetri faded film)
  if (clip.adjustments.fade > 0) {
    drawFadeOverlay(ctx, w, h, clip.adjustments.fade);
  }

  // Apply Color Wheels (Lift / Gamma / Gain) & Tint
  drawColorWheelsAndTint(ctx, w, h, clip.adjustments);

  // Apply stacked smooth Video & Photo Effects
  if (clip.effects && clip.effects.length > 0) {
    applyVideoEffects(ctx, clip.effects, clipTime, w, h, cache);
  }

  // Apply Mask / Identity Redaction (Blur or Bar)
  if (clip.mask && clip.mask.shape !== "none") {
    drawClipMaskOverlay(ctx, w, h, clip.mask);
  }

  ctx.restore();
}

function renderTransition(
  ctx: CanvasRenderingContext2D,
  bufA: HTMLCanvasElement,
  bufB: HTMLCanvasElement,
  type: TransitionType,
  rawProgress: number,
  w: number,
  h: number
) {
  const p = easeInOutCubic(rawProgress);
  ctx.save();
  ctx.clearRect(0, 0, w, h);

  switch (type) {
    case "dissolve":
      ctx.drawImage(bufA, 0, 0);
      ctx.globalAlpha = p;
      ctx.drawImage(bufB, 0, 0);
      break;
    case "fade":
    case "flash-black":
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, w, h);
      if (p < 0.5) {
        ctx.globalAlpha = 1 - p * 2;
        ctx.drawImage(bufA, 0, 0);
      } else {
        ctx.globalAlpha = (p - 0.5) * 2;
        ctx.drawImage(bufB, 0, 0);
      }
      break;
    case "flash-white":
      if (p < 0.5) {
        ctx.drawImage(bufA, 0, 0);
        ctx.fillStyle = `rgba(255,255,255,${(p * 2).toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      } else {
        ctx.drawImage(bufB, 0, 0);
        ctx.fillStyle = `rgba(255,255,255,${((1 - p) * 2).toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
      }
      break;
    case "blur-fade": {
      const blurOut = Math.sin(p * Math.PI) * 14;
      ctx.filter = `blur(${blurOut.toFixed(1)}px)`;
      ctx.globalAlpha = 1 - p;
      ctx.drawImage(bufA, 0, 0);
      ctx.globalAlpha = p;
      ctx.drawImage(bufB, 0, 0);
      ctx.filter = "none";
      break;
    }
    case "slide-left":
      ctx.drawImage(bufA, -p * w, 0);
      ctx.drawImage(bufB, (1 - p) * w, 0);
      break;
    case "slide-right":
      ctx.drawImage(bufA, p * w, 0);
      ctx.drawImage(bufB, -(1 - p) * w, 0);
      break;
    case "slide-up":
      ctx.drawImage(bufA, 0, -p * h);
      ctx.drawImage(bufB, 0, (1 - p) * h);
      break;
    case "slide-down":
      ctx.drawImage(bufA, 0, p * h);
      ctx.drawImage(bufB, 0, -(1 - p) * h);
      break;
    case "wipe-left":
      ctx.drawImage(bufA, 0, 0);
      ctx.beginPath();
      ctx.rect(w * (1 - p), 0, w * p, h);
      ctx.clip();
      ctx.drawImage(bufB, 0, 0);
      break;
    case "zoom-in": {
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.translate(w / 2, h / 2);
      ctx.scale(1 + p * 0.45, 1 + p * 0.45);
      ctx.drawImage(bufA, -w / 2, -h / 2);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = p;
      ctx.translate(w / 2, h / 2);
      ctx.scale(0.72 + p * 0.28, 0.72 + p * 0.28);
      ctx.drawImage(bufB, -w / 2, -h / 2);
      ctx.restore();
      break;
    }
    case "zoom-out": {
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.translate(w / 2, h / 2);
      ctx.scale(1 - p * 0.28, 1 - p * 0.28);
      ctx.drawImage(bufA, -w / 2, -h / 2);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = p;
      ctx.translate(w / 2, h / 2);
      ctx.scale(1.38 - p * 0.38, 1.38 - p * 0.38);
      ctx.drawImage(bufB, -w / 2, -h / 2);
      ctx.restore();
      break;
    }
    case "circle-open": {
      ctx.drawImage(bufA, 0, 0);
      const maxR = Math.hypot(w / 2, h / 2);
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, maxR * p, 0, Math.PI * 2);
      ctx.clip();
      ctx.drawImage(bufB, 0, 0);
      break;
    }
    case "spin-zoom": {
      ctx.save();
      ctx.globalAlpha = 1 - p;
      ctx.translate(w / 2, h / 2);
      ctx.rotate(p * 0.55);
      ctx.scale(1 + p * 0.35, 1 + p * 0.35);
      ctx.drawImage(bufA, -w / 2, -h / 2);
      ctx.restore();
      ctx.save();
      ctx.globalAlpha = p;
      ctx.translate(w / 2, h / 2);
      ctx.rotate(-(1 - p) * 0.55);
      ctx.scale(0.75 + p * 0.25, 0.75 + p * 0.25);
      ctx.drawImage(bufB, -w / 2, -h / 2);
      ctx.restore();
      break;
    }
    default: {
      // Parameterized engine for all 110+ Studio Transitions
      const def = STUDIO_TRANSITION_MAP[type];
      if (!def || type === "none") {
        ctx.drawImage(p < 0.5 ? bufA : bufB, 0, 0);
        break;
      }
      const dir = def.direction || "left";
      const tint = def.color || "#000000";
      switch (def.engine) {
        case "dissolve":
          ctx.drawImage(bufA, 0, 0);
          ctx.globalAlpha = p;
          ctx.drawImage(bufB, 0, 0);
          break;
        case "fade":
          ctx.fillStyle = tint;
          ctx.fillRect(0, 0, w, h);
          if (p < 0.5) {
            ctx.globalAlpha = 1 - p * 2;
            ctx.drawImage(bufA, 0, 0);
          } else {
            ctx.globalAlpha = (p - 0.5) * 2;
            ctx.drawImage(bufB, 0, 0);
          }
          break;
        case "flash":
          ctx.drawImage(p < 0.5 ? bufA : bufB, 0, 0);
          ctx.fillStyle = hexToRgba(tint, (1 - Math.abs(p - 0.5) * 2) * 100);
          ctx.fillRect(0, 0, w, h);
          break;
        case "blur-fade": {
          const b = Math.sin(p * Math.PI) * 16;
          ctx.filter = `blur(${b.toFixed(1)}px)`;
          ctx.globalAlpha = 1 - p;
          ctx.drawImage(bufA, 0, 0);
          ctx.globalAlpha = p;
          ctx.drawImage(bufB, 0, 0);
          ctx.filter = "none";
          break;
        }
        case "slide":
        case "push": {
          const ox = dir === "left" ? -w : dir === "right" ? w : 0;
          const oy = dir === "up" ? -h : dir === "down" ? h : 0;
          if (def.engine === "push") ctx.drawImage(bufA, ox * p, oy * p);
          else ctx.drawImage(bufA, ox * p * 0.35, oy * p * 0.35);
          ctx.drawImage(bufB, -ox * (1 - p), -oy * (1 - p));
          break;
        }
        case "wipe":
          ctx.drawImage(bufA, 0, 0);
          ctx.beginPath();
          if (dir === "right") ctx.rect(0, 0, w * p, h);
          else if (dir === "up") ctx.rect(0, h * (1 - p), w, h * p);
          else if (dir === "down") ctx.rect(0, 0, w, h * p);
          else ctx.rect(w * (1 - p), 0, w * p, h);
          ctx.clip();
          ctx.drawImage(bufB, 0, 0);
          break;
        case "diagonal-wipe":
          ctx.drawImage(bufA, 0, 0);
          ctx.beginPath();
          const diag = (w + h) * p;
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.min(w + h, diag), 0);
          ctx.lineTo(0, Math.min(w + h, diag));
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(bufB, 0, 0);
          break;
        case "diamond-open": {
          ctx.drawImage(bufA, 0, 0);
          const rx = w * p;
          const ry = h * p;
          ctx.beginPath();
          ctx.moveTo(w / 2, h / 2 - ry);
          ctx.lineTo(w / 2 + rx, h / 2);
          ctx.lineTo(w / 2, h / 2 + ry);
          ctx.lineTo(w / 2 - rx, h / 2);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(bufB, 0, 0);
          break;
        }
        case "clock-wipe":
          ctx.drawImage(bufA, 0, 0);
          ctx.beginPath();
          ctx.moveTo(w / 2, h / 2);
          ctx.arc(w / 2, h / 2, Math.hypot(w, h), -Math.PI / 2, -Math.PI / 2 + p * Math.PI * 2);
          ctx.closePath();
          ctx.clip();
          ctx.drawImage(bufB, 0, 0);
          break;
        case "blinds": {
          ctx.drawImage(bufA, 0, 0);
          ctx.beginPath();
          const count = 8;
          if (dir === "up") {
            const bw = w / count;
            for (let i = 0; i < count; i++) ctx.rect(i * bw, 0, bw * p, h);
          } else {
            const bh = h / count;
            for (let i = 0; i < count; i++) ctx.rect(0, i * bh, w, bh * p);
          }
          ctx.clip();
          ctx.drawImage(bufB, 0, 0);
          break;
        }
        case "split-door":
          ctx.drawImage(bufB, 0, 0);
          if (dir === "up") {
            ctx.drawImage(bufA, 0, 0, w, h / 2, 0, -p * (h / 2), w, h / 2);
            ctx.drawImage(bufA, 0, h / 2, w, h / 2, 0, h / 2 + p * (h / 2), w, h / 2);
          } else {
            ctx.drawImage(bufA, 0, 0, w / 2, h, -p * (w / 2), 0, w / 2, h);
            ctx.drawImage(bufA, w / 2, 0, w / 2, h, w / 2 + p * (w / 2), 0, w / 2, h);
          }
          break;
        case "flip-3d": {
          ctx.fillStyle = "#050608";
          ctx.fillRect(0, 0, w, h);
          const scaleAxis = Math.abs(Math.cos(p * Math.PI));
          ctx.translate(w / 2, h / 2);
          if (dir === "up" || dir === "down") ctx.scale(1, Math.max(0.02, scaleAxis));
          else ctx.scale(Math.max(0.02, scaleAxis), 1);
          ctx.drawImage(p < 0.5 ? bufA : bufB, -w / 2, -h / 2);
          break;
        }
        case "glitch-slice": {
          ctx.drawImage(p < 0.5 ? bufA : bufB, 0, 0);
          const bands = 10;
          const bh = h / bands;
          for (let i = 0; i < bands; i++) {
            const shift = Math.sin(p * 18 + i * 2.1) * (1 - Math.abs(p - 0.5) * 2) * 60;
            ctx.drawImage(i % 2 === 0 ? bufB : bufA, 0, i * bh, w, bh, shift, i * bh, w, bh);
          }
          ctx.fillStyle = hexToRgba(tint, (1 - Math.abs(p - 0.5) * 2) * 22);
          ctx.fillRect(0, 0, w, h);
          break;
        }
        case "news-swish": {
          ctx.drawImage(p < 0.5 ? bufA : bufB, 0, 0);
          const barX = dir === "right" ? -w * 0.4 + p * w * 1.8 : w * 1.4 - p * w * 1.8;
          ctx.fillStyle = tint;
          ctx.beginPath();
          ctx.moveTo(barX - 80, 0);
          ctx.lineTo(barX + 120, 0);
          ctx.lineTo(barX + 20, h);
          ctx.lineTo(barX - 180, h);
          ctx.closePath();
          ctx.fill();
          break;
        }
        case "circle-open": {
          ctx.drawImage(bufA, 0, 0);
          const maxR = Math.hypot(w / 2, h / 2);
          ctx.beginPath();
          ctx.arc(w / 2, h / 2, maxR * p, 0, Math.PI * 2);
          ctx.clip();
          ctx.drawImage(bufB, 0, 0);
          break;
        }
        case "zoom-in": {
          ctx.globalAlpha = 1 - p;
          ctx.translate(w / 2, h / 2);
          ctx.scale(1 + p * 0.5, 1 + p * 0.5);
          ctx.drawImage(bufA, -w / 2, -h / 2);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalAlpha = p;
          ctx.translate(w / 2, h / 2);
          ctx.scale(0.68 + p * 0.32, 0.68 + p * 0.32);
          ctx.drawImage(bufB, -w / 2, -h / 2);
          break;
        }
        case "zoom-out": {
          ctx.globalAlpha = 1 - p;
          ctx.translate(w / 2, h / 2);
          ctx.scale(1 - p * 0.3, 1 - p * 0.3);
          ctx.drawImage(bufA, -w / 2, -h / 2);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalAlpha = p;
          ctx.translate(w / 2, h / 2);
          ctx.scale(1.4 - p * 0.4, 1.4 - p * 0.4);
          ctx.drawImage(bufB, -w / 2, -h / 2);
          break;
        }
        case "spin-zoom": {
          const sign = dir === "left" ? -1 : 1;
          ctx.globalAlpha = 1 - p;
          ctx.translate(w / 2, h / 2);
          ctx.rotate(sign * p * 0.7);
          ctx.scale(1 + p * 0.35, 1 + p * 0.35);
          ctx.drawImage(bufA, -w / 2, -h / 2);
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalAlpha = p;
          ctx.translate(w / 2, h / 2);
          ctx.rotate(-sign * (1 - p) * 0.7);
          ctx.scale(0.75 + p * 0.25, 0.75 + p * 0.25);
          ctx.drawImage(bufB, -w / 2, -h / 2);
          break;
        }
        default: {
          // pixel-fade fallback
          ctx.drawImage(bufA, 0, 0);
          ctx.globalAlpha = p;
          ctx.drawImage(bufB, 0, 0);
          break;
        }
      }
      break;
    }
  }

  ctx.restore();
}

function wrapTextLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = text.split("\n");
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/);
    if (words.length === 0 || (words.length === 1 && words[0] === "")) continue;
    let currentLine = words[0];
    for (let i = 1; i < words.length; i++) {
      const testLine = `${currentLine} ${words[i]}`;
      if (ctx.measureText(testLine).width <= maxWidth) {
        currentLine = testLine;
      } else {
        lines.push(currentLine);
        currentLine = words[i];
      }
    }
    lines.push(currentLine);
  }
  return lines.length > 0 ? lines : [text];
}

export interface TextBounds {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function renderTextOverlay(
  ctx: CanvasRenderingContext2D,
  overlay: TextOverlay,
  localTime: number,
  w: number,
  h: number,
  isSelected: boolean
): TextBounds | null {
  if (localTime < 0 || localTime > overlay.duration) return null;

  const scaleFactor = Math.min(w, h) / 720;
  const fontSize = Math.max(16, Math.round(overlay.fontSize * scaleFactor));
  const subFontSize = Math.max(12, Math.round(fontSize * 0.42));

  const animDur = Math.min(0.45, overlay.duration * 0.28);
  let animAlpha = 1;
  let animOffsetY = 0;
  let animScale = 1;
  let displayText = overlay.text;

  if (overlay.animation === "fade") {
    if (localTime < animDur) animAlpha = localTime / animDur;
    else if (localTime > overlay.duration - animDur) animAlpha = (overlay.duration - localTime) / animDur;
  } else if (overlay.animation === "slide-up") {
    if (localTime < animDur) {
      const e = easeInOutCubic(localTime / animDur);
      animAlpha = e;
      animOffsetY = (1 - e) * fontSize * 0.9;
    } else if (localTime > overlay.duration - animDur * 0.7) {
      animAlpha = Math.max(0, (overlay.duration - localTime) / (animDur * 0.7));
    }
  } else if (overlay.animation === "slide-down") {
    if (localTime < animDur) {
      const e = easeInOutCubic(localTime / animDur);
      animAlpha = e;
      animOffsetY = -(1 - e) * fontSize * 0.9;
    } else if (localTime > overlay.duration - animDur * 0.7) {
      animAlpha = Math.max(0, (overlay.duration - localTime) / (animDur * 0.7));
    }
  } else if (overlay.animation === "pop") {
    if (localTime < animDur) {
      const e = easeOutBack(localTime / animDur);
      animAlpha = Math.min(1, localTime / (animDur * 0.4));
      animScale = 0.6 + e * 0.4;
    } else if (localTime > overlay.duration - animDur * 0.6) {
      animAlpha = Math.max(0, (overlay.duration - localTime) / (animDur * 0.6));
    }
  } else if (overlay.animation === "typewriter") {
    const chars = Array.from(overlay.text);
    const typeSpan = Math.min(1.6, overlay.duration * 0.65);
    if (localTime < typeSpan) {
      const count = Math.max(1, Math.ceil((localTime / typeSpan) * chars.length));
      displayText = chars.slice(0, count).join("");
    }
  }

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, (overlay.opacity / 100) * animAlpha));

  // Scrolling News Ticker
  if (overlay.templateId === "ticker-scroll") {
    const barH = Math.round(fontSize * 1.9);
    const barY = overlay.y * h - barH / 2;
    ctx.fillStyle = hexToRgba(overlay.bgColor, Math.max(82, overlay.bgOpacity));
    ctx.fillRect(0, barY, w, barH);
    ctx.fillStyle = overlay.accentColor;
    ctx.fillRect(0, barY, w, Math.max(3, Math.round(3 * scaleFactor)));

    const badgeW = Math.round(fontSize * 4.2);
    ctx.fillRect(0, barY, badgeW, barH);
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 ${Math.round(fontSize * 0.76)}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LIVE NEWS", badgeW / 2, barY + barH / 2);

    ctx.save();
    ctx.beginPath();
    ctx.rect(badgeW + 12, barY, w - badgeW - 12, barH);
    ctx.clip();

    ctx.font = `500 ${fontSize}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
    const textW = ctx.measureText(overlay.text).width;
    const speed = 115 * scaleFactor;
    const totalScroll = w - badgeW + textW + 80;
    const scrollX = w - ((localTime * speed) % totalScroll);
    ctx.fillStyle = overlay.color;
    ctx.textAlign = "left";
    ctx.fillText(overlay.text, scrollX, barY + barH / 2);
    ctx.restore();

    ctx.restore();
    return { id: overlay.id, x: 0, y: barY, w, h: barH };
  }

  const cx = overlay.x * w;
  const cy = overlay.y * h + animOffsetY;

  ctx.translate(cx, cy);
  ctx.scale(animScale, animScale);

  const fontWeight = overlay.bold ? "700" : "500";
  ctx.font = `${fontWeight} ${fontSize}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;

  const maxLineW = w * 0.84;
  const lines = wrapTextLines(ctx, displayText, maxLineW);
  const lineHeight = fontSize * 1.28;

  let maxMeasuredW = 0;
  for (const line of lines) {
    maxMeasuredW = Math.max(maxMeasuredW, ctx.measureText(line).width);
  }

  if (overlay.subtitle && overlay.templateId !== "breaking-banner") {
    ctx.font = `500 ${subFontSize}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
    maxMeasuredW = Math.max(maxMeasuredW, ctx.measureText(overlay.subtitle).width);
  }

  const padX = Math.round(fontSize * 0.65);
  const padY = Math.round(fontSize * 0.42);
  const subGap = overlay.subtitle && overlay.templateId !== "breaking-banner" ? Math.round(subFontSize * 0.55) : 0;
  const subHeight = overlay.subtitle && overlay.templateId !== "breaking-banner" ? Math.round(subFontSize * 1.32) : 0;

  const contentH = lines.length * lineHeight + subGap + subHeight;
  const boxW = maxMeasuredW + padX * 2;
  const boxH = contentH + padY * 2;
  const left = -boxW / 2;
  const top = -boxH / 2;

  // Template-specific visual backgrounds & chrome
  if (overlay.templateId === "lower-third-news" || overlay.templateId === "chapter-marker" || overlay.templateId === "stat-callout") {
    ctx.fillStyle = hexToRgba(overlay.bgColor, overlay.bgOpacity);
    drawRoundedRectPath(ctx, left, top, boxW, boxH, Math.round(8 * scaleFactor));
    ctx.fill();
    ctx.fillStyle = overlay.accentColor;
    ctx.fillRect(left, top, Math.max(6, Math.round(8 * scaleFactor)), boxH);
  } else if (overlay.templateId === "breaking-banner") {
    ctx.fillStyle = hexToRgba(overlay.bgColor, overlay.bgOpacity);
    drawRoundedRectPath(ctx, left, top, boxW, boxH, Math.round(6 * scaleFactor));
    ctx.fill();
    ctx.fillStyle = overlay.accentColor;
    drawRoundedRectPath(ctx, left + padX * 0.25, top - Math.round(fontSize * 0.62), Math.round(fontSize * 3.1), Math.round(fontSize * 0.72), 4);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `700 ${Math.round(fontSize * 0.42)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(overlay.subtitle || "BREAKING", left + padX * 0.25 + fontSize * 1.55, top - fontSize * 0.26);
  } else if (overlay.templateId === "gold-luxury") {
    ctx.fillStyle = hexToRgba(overlay.bgColor, overlay.bgOpacity);
    ctx.fillRect(left, top, boxW, boxH);
    ctx.strokeStyle = overlay.accentColor;
    ctx.lineWidth = Math.max(2, Math.round(2.5 * scaleFactor));
    ctx.strokeRect(left, top, boxW, boxH);
    ctx.strokeRect(left + 6 * scaleFactor, top + 6 * scaleFactor, boxW - 12 * scaleFactor, boxH - 12 * scaleFactor);
  } else if (overlay.templateId === "split-bar") {
    ctx.fillStyle = hexToRgba(overlay.bgColor, overlay.bgOpacity);
    ctx.fillRect(left, top, boxW, boxH);
    ctx.fillStyle = overlay.accentColor;
    ctx.fillRect(left, top, boxW, Math.max(4, Math.round(5 * scaleFactor)));
    ctx.fillRect(left, top + boxH - Math.max(4, Math.round(5 * scaleFactor)), boxW, Math.max(4, Math.round(5 * scaleFactor)));
  } else if (overlay.templateId === "glass-card") {
    ctx.fillStyle = hexToRgba(overlay.bgColor, Math.max(48, overlay.bgOpacity));
    drawRoundedRectPath(ctx, left, top, boxW, boxH, Math.round(14 * scaleFactor));
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = Math.max(1.5, Math.round(2 * scaleFactor));
    drawRoundedRectPath(ctx, left, top, boxW, boxH, Math.round(14 * scaleFactor));
    ctx.stroke();
  } else if (overlay.templateId === "newspaper-cut") {
    ctx.save();
    ctx.rotate(-0.025);
    ctx.fillStyle = hexToRgba(overlay.bgColor, Math.max(92, overlay.bgOpacity));
    ctx.fillRect(left, top, boxW, boxH);
    ctx.fillStyle = overlay.accentColor;
    ctx.fillRect(left, top + boxH - Math.max(5, Math.round(6 * scaleFactor)), boxW, Math.max(5, Math.round(6 * scaleFactor)));
    ctx.restore();
  } else if (overlay.templateId === "subscribe-cta") {
    ctx.fillStyle = hexToRgba(overlay.bgColor, Math.max(90, overlay.bgOpacity));
    drawRoundedRectPath(ctx, left, top, boxW, boxH, Math.round(10 * scaleFactor));
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.45)";
    ctx.lineWidth = 2;
    drawRoundedRectPath(ctx, left, top, boxW, boxH, Math.round(10 * scaleFactor));
    ctx.stroke();
  } else if (overlay.templateId === "quote-card") {
    ctx.fillStyle = hexToRgba(overlay.bgColor, overlay.bgOpacity);
    drawRoundedRectPath(ctx, left - padX * 0.25, top - padY * 0.25, boxW + padX * 0.5, boxH + padY * 0.5, Math.round(12 * scaleFactor));
    ctx.fill();
    ctx.strokeStyle = overlay.accentColor;
    ctx.lineWidth = Math.max(2, Math.round(2 * scaleFactor));
    ctx.beginPath();
    ctx.moveTo(-boxW * 0.22, top + padY * 0.15);
    ctx.lineTo(boxW * 0.22, top + padY * 0.15);
    ctx.stroke();
  } else if (overlay.templateId === "sticker-badge" || overlay.templateId === "karaoke-box") {
    ctx.fillStyle = hexToRgba(overlay.bgColor, overlay.bgOpacity);
    drawRoundedRectPath(ctx, left, top, boxW, boxH, overlay.templateId === "sticker-badge" ? boxH / 2 : Math.round(10 * scaleFactor));
    ctx.fill();
    if (overlay.templateId === "sticker-badge") {
      ctx.strokeStyle = overlay.accentColor;
      ctx.lineWidth = Math.max(2, Math.round(2.5 * scaleFactor));
      drawRoundedRectPath(ctx, left, top, boxW, boxH, boxH / 2);
      ctx.stroke();
    }
  } else if (overlay.templateId === "date-location") {
    ctx.fillStyle = hexToRgba(overlay.bgColor, overlay.bgOpacity);
    drawRoundedRectPath(ctx, left, top, boxW, boxH, Math.round(8 * scaleFactor));
    ctx.fill();
    ctx.fillStyle = overlay.accentColor;
    ctx.beginPath();
    ctx.arc(left + padX * 0.5, 0, Math.max(4, Math.round(5 * scaleFactor)), 0, Math.PI * 2);
    ctx.fill();
  } else if (overlay.templateId === "retro-synth") {
    ctx.fillStyle = hexToRgba(overlay.bgColor, Math.max(70, overlay.bgOpacity));
    drawRoundedRectPath(ctx, left, top, boxW, boxH, 6);
    ctx.fill();
    ctx.strokeStyle = overlay.accentColor;
    ctx.lineWidth = Math.max(2, Math.round(3 * scaleFactor));
    drawRoundedRectPath(ctx, left, top, boxW, boxH, 6);
    ctx.stroke();
  } else if (overlay.bgOpacity > 0) {
    ctx.fillStyle = hexToRgba(overlay.bgColor, overlay.bgOpacity);
    drawRoundedRectPath(ctx, left, top, boxW, boxH, Math.round(10 * scaleFactor));
    ctx.fill();
  }

  if (overlay.templateId === "cinematic-title" || overlay.templateId === "editorial-header") {
    ctx.fillStyle = overlay.accentColor;
    ctx.fillRect(-Math.min(110, boxW * 0.28), top + lines.length * lineHeight + padY * 0.85, Math.min(220, boxW * 0.56), Math.max(3, Math.round(3 * scaleFactor)));
  }

  // Render main text with Studio Text Visual Effects
  const activeFontFamily = overlay.fontFamily || `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
  ctx.font = `${fontWeight} ${fontSize}px ${activeFontFamily}`;
  ctx.textBaseline = "top";
  const fxMode = overlay.textEffect || "none";
  if (fxMode === "neon" || overlay.templateId === "neon-cyber") {
    ctx.shadowColor = overlay.accentColor;
    ctx.shadowBlur = Math.round(28 * scaleFactor);
  } else if (fxMode === "glow") {
    ctx.shadowColor = overlay.accentColor;
    ctx.shadowBlur = Math.round(18 * scaleFactor);
  } else if (fxMode === "shadow-heavy") {
    ctx.shadowColor = "rgba(0, 0, 0, 0.92)";
    ctx.shadowBlur = Math.round(22 * scaleFactor);
    ctx.shadowOffsetY = Math.round(6 * scaleFactor);
  } else if (fxMode === "fire") {
    ctx.shadowColor = "#ea580c";
    ctx.shadowBlur = Math.round(20 * scaleFactor);
  } else if (overlay.shadow) {
    ctx.shadowColor = "rgba(0, 0, 0, 0.78)";
    ctx.shadowBlur = Math.round(14 * scaleFactor);
    ctx.shadowOffsetY = Math.round(3 * scaleFactor);
  } else {
    ctx.shadowColor = "transparent";
  }

  if (overlay.rotation) {
    ctx.rotate((overlay.rotation * Math.PI) / 180);
  }

  let textX = 0;
  if (overlay.align === "left") {
    ctx.textAlign = "left";
    textX = left + padX + (overlay.templateId === "date-location" ? fontSize * 0.3 : 0);
  } else if (overlay.align === "right") {
    ctx.textAlign = "right";
    textX = -left - padX;
  } else {
    ctx.textAlign = "center";
    textX = 0;
  }

  // Optional 3D extrusion stack
  if (fxMode === "3d" || fxMode === "bevel") {
    const depth = Math.max(4, Math.round(8 * scaleFactor));
    ctx.fillStyle = overlay.accentColor;
    for (let d = depth; d >= 1; d--) {
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], textX + d * 0.85, top + padY + i * lineHeight + d * 0.85);
      }
    }
  }

  // Glitch offset echo
  if (fxMode === "glitch") {
    ctx.save();
    ctx.globalAlpha = 0.72;
    ctx.fillStyle = "#ef4444";
    for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], textX - 4 * scaleFactor, top + padY + i * lineHeight);
    ctx.fillStyle = "#22d3ee";
    for (let i = 0; i < lines.length; i++) ctx.fillText(lines[i], textX + 4 * scaleFactor, top + padY + i * lineHeight);
    ctx.restore();
  }

  // Optional Stroke / Outline
  if (overlay.templateId === "outline-impact" || fxMode === "outline" || (overlay.strokeWidth ?? 0) > 0) {
    ctx.strokeStyle = overlay.strokeColor || overlay.accentColor;
    ctx.lineWidth = Math.max(3, Math.round((overlay.strokeWidth || 6) * scaleFactor));
    ctx.lineJoin = "round";
    for (let i = 0; i < lines.length; i++) {
      ctx.strokeText(lines[i], textX, top + padY + i * lineHeight);
    }
  }

  // Build fill (solid or rich metallic/gold/chrome/fire/gradient)
  let textFill: string | CanvasGradient = overlay.color;
  if (fxMode === "gold") {
    const g = ctx.createLinearGradient(0, top, 0, top + boxH);
    g.addColorStop(0, "#fff3c4");
    g.addColorStop(0.45, "#d4a24c");
    g.addColorStop(0.65, "#92400e");
    g.addColorStop(1, "#f5d08a");
    textFill = g;
  } else if (fxMode === "silver" || fxMode === "metallic") {
    const g = ctx.createLinearGradient(0, top, 0, top + boxH);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.45, "#94a3b8");
    g.addColorStop(0.58, "#e2e8f0");
    g.addColorStop(1, "#475569");
    textFill = g;
  } else if (fxMode === "chrome") {
    const g = ctx.createLinearGradient(0, top, 0, top + boxH);
    g.addColorStop(0, "#f8fafc");
    g.addColorStop(0.48, "#38bdf8");
    g.addColorStop(0.52, "#0f172a");
    g.addColorStop(1, "#e2e8f0");
    textFill = g;
  } else if (fxMode === "fire") {
    const g = ctx.createLinearGradient(0, top, 0, top + boxH);
    g.addColorStop(0, "#fef08a");
    g.addColorStop(0.55, "#f97316");
    g.addColorStop(1, "#b91c1c");
    textFill = g;
  } else if (fxMode === "gradient" || fxMode === "liquid") {
    const g = ctx.createLinearGradient(left, top, -left, top + boxH);
    g.addColorStop(0, overlay.color);
    g.addColorStop(1, overlay.gradientEndColor || overlay.accentColor);
    textFill = g;
  }

  ctx.fillStyle = textFill;

  if (overlay.layoutMode === "vertical") {
    const chars = Array.from(displayText);
    const step = fontSize * 1.05;
    const startY = -((chars.length - 1) * step) / 2;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    chars.forEach((ch, idx) => ctx.fillText(ch, 0, startY + idx * step));
  } else if (overlay.layoutMode === "curved") {
    const chars = Array.from(displayText);
    const radius = Math.max(fontSize * 3.2, boxW * 0.65);
    const totalAngle = Math.min(Math.PI * 0.9, chars.length * 0.11);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    chars.forEach((ch, idx) => {
      const ratio = chars.length > 1 ? idx / (chars.length - 1) - 0.5 : 0;
      const angle = ratio * totalAngle;
      ctx.save();
      ctx.rotate(angle);
      ctx.translate(0, -radius * 0.5 + fontSize * 1.2);
      ctx.fillText(ch, 0, 0);
      ctx.restore();
    });
  } else {
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], textX, top + padY + i * lineHeight);
    }
    if (fxMode === "reflection") {
      ctx.save();
      ctx.globalAlpha = 0.25;
      ctx.translate(0, (top + padY + lines.length * lineHeight) * 2 + 4);
      ctx.scale(1, -0.55);
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], textX, top + padY + i * lineHeight);
      }
      ctx.restore();
    }
  }

  if (overlay.subtitle && overlay.templateId !== "breaking-banner") {
    ctx.font = `500 ${subFontSize}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
    ctx.fillStyle =
      overlay.templateId === "quote-card" || overlay.templateId === "gold-luxury"
        ? overlay.accentColor
        : overlay.templateId === "newspaper-cut"
        ? "#52525b"
        : "rgba(241, 245, 249, 0.88)";
    ctx.fillText(overlay.subtitle, textX, top + padY + lines.length * lineHeight + subGap);
  }

  ctx.shadowColor = "transparent";

  if (isSelected) {
    ctx.strokeStyle = "#e85d35";
    ctx.lineWidth = Math.max(2, Math.round(2 * scaleFactor));
    ctx.setLineDash([8, 5]);
    ctx.strokeRect(left - 6, top - 6, boxW + 12, boxH + 12);
    ctx.setLineDash([]);
  }

  ctx.restore();

  return {
    id: overlay.id,
    x: cx - (boxW * animScale) / 2,
    y: cy - (boxH * animScale) / 2,
    w: boxW * animScale,
    h: boxH * animScale,
  };
}

export interface LayerBounds {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function renderLayerOverlay(
  ctx: CanvasRenderingContext2D,
  layer: LayerItem,
  localTime: number,
  w: number,
  h: number,
  cache: MediaCache,
  isSelected: boolean,
  onMediaReady?: () => void,
  isExporting = false
): LayerBounds | null {
  if (!layer.visible) return null;

  let mediaSource: HTMLImageElement | HTMLVideoElement | null = null;
  if (layer.type === "video") {
    const vid = getOrLoadVideo(cache, layer.url, onMediaReady);
    if (vid.videoWidth > 0 && (vid.readyState >= 2 || (vid.readyState >= 1 && vid.seeking))) {
      mediaSource = vid;
    }
  } else {
    mediaSource = getOrLoadImage(cache, layer.url, onMediaReady);
  }
  if (!mediaSource) return null;

  const sw = mediaSource instanceof HTMLVideoElement ? mediaSource.videoWidth : mediaSource.naturalWidth;
  const sh = mediaSource instanceof HTMLVideoElement ? mediaSource.videoHeight : mediaSource.naturalHeight;
  if (!sw || !sh) return null;

  const source: HTMLImageElement | HTMLVideoElement | HTMLCanvasElement = layer.bgRemoval?.enabled
    ? buildCutoutSource(mediaSource, layer.bgRemoval, cache, isExporting)
    : mediaSource;

  const animScale = evaluateKeyframes(layer.keyframes?.scale, localTime, layer.scale);
  const animX = evaluateKeyframes(layer.keyframes?.x, localTime, layer.x);
  const animY = evaluateKeyframes(layer.keyframes?.y, localTime, layer.y);
  const animRot = evaluateKeyframes(layer.keyframes?.rotation, localTime, layer.rotation);
  const animOpacity = evaluateKeyframes(layer.keyframes?.opacity, localTime, layer.opacity);

  const drawW = Math.max(24, w * Math.max(0.06, Math.min(3.0, animScale)));
  const drawH = Math.max(24, drawW * (sh / sw));
  const cx = animX * w;
  const cy = animY * h;
  const radius = Math.round(layer.borderRadius * (Math.min(w, h) / 720));

  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, animOpacity / 100));
  ctx.globalCompositeOperation = layer.blendMode || "source-over";
  ctx.translate(cx, cy);
  if (animRot) ctx.rotate((animRot * Math.PI) / 180);
  ctx.scale(layer.flipH ? -1 : 1, layer.flipV ? -1 : 1);

  if (layer.shadow) {
    ctx.shadowColor = "rgba(0,0,0,0.58)";
    ctx.shadowBlur = Math.round(24 * (Math.min(w, h) / 720));
    ctx.shadowOffsetY = Math.round(8 * (Math.min(w, h) / 720));
  }

  if (radius > 0) {
    drawRoundedRectPath(ctx, -drawW / 2, -drawH / 2, drawW, drawH, radius);
    ctx.fillStyle = "rgba(0,0,0,0.01)";
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.clip();
  }

  const layerFilter = buildFilterString(layer.adjustments);
  if (layerFilter !== "none") ctx.filter = layerFilter;
  ctx.drawImage(source, -drawW / 2, -drawH / 2, drawW, drawH);
  if (layerFilter !== "none") ctx.filter = "none";

  if (layer.adjustments.fade > 0) {
    ctx.save();
    ctx.translate(-drawW / 2, -drawH / 2);
    drawFadeOverlay(ctx, drawW, drawH, layer.adjustments.fade);
    ctx.restore();
  }

  ctx.restore();

  if (isSelected && !isExporting) {
    ctx.save();
    ctx.translate(cx, cy);
    if (animRot) ctx.rotate((animRot * Math.PI) / 180);
    ctx.strokeStyle = "#38bdf8";
    ctx.lineWidth = Math.max(2, Math.round(2 * (Math.min(w, h) / 720)));
    ctx.setLineDash([7, 4]);
    ctx.strokeRect(-drawW / 2 - 3, -drawH / 2 - 3, drawW + 6, drawH + 6);
    ctx.setLineDash([]);
    ctx.restore();
  }

  return {
    id: layer.id,
    x: cx - drawW / 2,
    y: cy - drawH / 2,
    w: drawW,
    h: drawH,
  };
}

export interface ActiveClipBounds {
  id: string;
  cx: number;
  cy: number;
  w: number;
  h: number;
  scale: number;
  rotation: number;
}

export interface RenderFrameResult {
  textBounds: TextBounds[];
  layerBounds: LayerBounds[];
  activeClipBounds: ActiveClipBounds | null;
}

export interface RenderFrameOptions {
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
  currentTime: number;
  clips: TimelineClip[];
  layers?: LayerItem[];
  texts: TextOverlay[];
  trackControls?: TrackControls;
  bgColor: string;
  cache: MediaCache;
  selectedTextId?: string | null;
  selectedLayerId?: string | null;
  onMediaReady?: () => void;
  bufferA?: HTMLCanvasElement;
  bufferB?: HTMLCanvasElement;
  isExporting?: boolean;
  precomputedTimings?: ComputedClipTiming[];
}

export function renderFrame({
  ctx,
  width,
  height,
  currentTime,
  clips,
  layers = [],
  texts,
  trackControls,
  bgColor,
  cache,
  selectedTextId,
  selectedLayerId,
  onMediaReady,
  bufferA,
  bufferB,
  isExporting = false,
  precomputedTimings,
}: RenderFrameOptions): RenderFrameResult {
  ctx.save();
  ctx.fillStyle = bgColor || "#050608";
  ctx.fillRect(0, 0, width, height);

  const timings = precomputedTimings ?? computeClipTimings(clips);
  let activeClipBounds: ActiveClipBounds | null = null;

  if (!trackControls?.videoHidden) {
    if (timings.length === 0) {
      ctx.fillStyle = "#6b7280";
      ctx.font = `600 ${Math.round(Math.min(width, height) * 0.04)}px "Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText("Add or drag media clips from the left panel", width / 2, height / 2);
    } else {
      const allUrls = clips.map((c) => c.url);
      let renderedTransition = false;

      for (let i = 0; i < timings.length - 1; i++) {
        const tA = timings[i];
        const tB = timings[i + 1];
        if (
          tA.transitionOutDuration > 0 &&
          currentTime >= tA.transitionOutStart &&
          currentTime <= tA.endTime
        ) {
          const localA = currentTime - tA.startTime;
          const localB = currentTime - tB.startTime;
          const transProgress = (currentTime - tA.transitionOutStart) / tA.transitionOutDuration;

          const offA = bufferA || document.createElement("canvas");
          const offB = bufferB || document.createElement("canvas");
          if (offA.width !== width || offA.height !== height) {
            offA.width = width;
            offA.height = height;
          }
          if (offB.width !== width || offB.height !== height) {
            offB.width = width;
            offB.height = height;
          }
          const ctxA = offA.getContext("2d");
          const ctxB = offB.getContext("2d");
          if (ctxA && ctxB) {
            const fbA = allUrls.filter((u) => u !== tA.clip.url);
            const fbB = allUrls.filter((u) => u !== tB.clip.url);
            renderClipToContext(ctxA, tA.clip, localA, width, height, cache, onMediaReady, fbA, isExporting);
            renderClipToContext(ctxB, tB.clip, localB, width, height, cache, onMediaReady, fbB, isExporting);
            renderTransition(ctx, offA, offB, tA.clip.transitionOut.type, transProgress, width, height);
            renderedTransition = true;
          }
          break;
        }
      }

      if (!renderedTransition) {
        const active = timings.find((t) => currentTime >= t.startTime - 0.001 && currentTime <= t.endTime + 0.001);

        if (active) {
          const localTime = Math.max(0, Math.min(active.clip.duration, currentTime - active.startTime));
          const fb = isExporting ? undefined : allUrls.filter((u) => u !== active.clip.url);
          renderClipToContext(ctx, active.clip, localTime, width, height, cache, onMediaReady, fb, isExporting);

          if (!isExporting) {
            const animScale = evaluateKeyframes(active.clip.keyframes?.scale, localTime, active.clip.scale ?? 100);
            const animRotation = evaluateKeyframes(active.clip.keyframes?.rotation, localTime, active.clip.rotation ?? 0);
            const animPosX = evaluateKeyframes(active.clip.keyframes?.x, localTime, active.clip.posX ?? 0.5);
            const animPosY = evaluateKeyframes(active.clip.keyframes?.y, localTime, active.clip.posY ?? 0.5);
            const s = animScale / 100;
            activeClipBounds = {
              id: active.clip.id,
              cx: animPosX * width,
              cy: animPosY * height,
              w: width * s,
              h: height * s,
              scale: animScale,
              rotation: animRotation,
            };
          }
        }
      }
    }
  }

  // Render Overlay / PiP Layers in Z-order
  const layerBounds: LayerBounds[] = [];
  if (!trackControls?.layersHidden) {
    for (const layer of layers) {
      if (currentTime >= layer.startTime && currentTime <= layer.startTime + layer.duration) {
        const localTime = Math.max(0, currentTime - layer.startTime);
        const b = renderLayerOverlay(
          ctx,
          layer,
          localTime,
          width,
          height,
          cache,
          !isExporting && layer.id === selectedLayerId,
          onMediaReady,
          isExporting
        );
        if (b) layerBounds.push(b);
      }
    }
  }

  // Render Text / Subtitle Overlays
  const textBounds: TextBounds[] = [];
  if (!trackControls?.textHidden) {
    for (const overlay of texts) {
      const localTime = currentTime - overlay.startTime;
      if (localTime >= 0 && localTime <= overlay.duration) {
        const b = renderTextOverlay(
          ctx,
          overlay,
          localTime,
          width,
          height,
          !isExporting && overlay.id === selectedTextId
        );
        if (b) textBounds.push(b);
      }
    }
  }

  ctx.restore();
  return { textBounds, layerBounds, activeClipBounds };
}
