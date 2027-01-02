import { ArrayBufferTarget, Muxer } from "mp4-muxer";
import {
  ComputedClipTiming,
  ExportFormat,
  ExportResolution,
  ExportSpeedPreset,
  ProjectState,
  TimelineClip,
} from "../types/editor";
import { computeExportDimensions } from "../data/presets";
import { computeClipTimings, computeTotalDuration } from "../utils/time";
import { encodeAudioBufferToWav } from "../utils/audioBufferOps";
import {
  createMediaCache,
  getOrLoadImage,
  getOrLoadVideo,
  isNeutralAdjustments,
  MediaCache,
  renderFrame,
} from "./canvasRenderer";
import { buildAudioEffectChain, isAudioLaneAudible } from "./audioEngine";

export interface ExportOptions {
  format: ExportFormat;
  resolution: ExportResolution;
  customWidth?: number;
  customHeight?: number;
  fps: 24 | 25 | 30 | 60;
  speedPreset: ExportSpeedPreset;
  bitrateMbps?: number;
  includeAudio?: boolean;
  audioSampleRate?: 44100 | 48000;
  audioChannels?: 1 | 2;
  includeCaptions?: boolean;
  frameTimeSec?: number;
  rangeStartSec?: number;
  rangeEndSec?: number;
  onProgress: (percent: number, currentSec: number, totalSec: number, etaSec: number) => void;
  signal?: AbortSignal;
}

export interface ExportResult {
  blob: Blob;
  url: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  durationSec: number;
  width: number;
  height: number;
  renderSeconds: number;
  note?: string;
}

function getRecorderMimeForFormat(
  format: ExportFormat,
  speedPreset: ExportSpeedPreset
): { mimeType: string; extension: string; note?: string } {
  let candidates: Array<{ mimeType: string; extension: string }> = [];

  if (format === "h264") {
    candidates = [
      { mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", extension: "mp4" },
      { mimeType: "video/mp4;codecs=avc1.4d002a,mp4a.40.2", extension: "mp4" },
      { mimeType: "video/mp4", extension: "mp4" },
      { mimeType: "video/webm;codecs=h264,opus", extension: "webm" },
      { mimeType: "video/webm;codecs=vp9,opus", extension: "webm" },
      { mimeType: "video/webm;codecs=vp8,opus", extension: "webm" },
    ];
  } else if (format === "hevc") {
    candidates = [
      { mimeType: "video/mp4;codecs=hvc1,mp4a.40.2", extension: "mp4" },
      { mimeType: "video/mp4;codecs=hev1,mp4a.40.2", extension: "mp4" },
      { mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", extension: "mp4" },
      { mimeType: "video/webm;codecs=vp9,opus", extension: "webm" },
    ];
  } else if (format === "webm-vp9") {
    candidates = [
      { mimeType: "video/webm;codecs=vp9,opus", extension: "webm" },
      { mimeType: "video/webm;codecs=vp8,opus", extension: "webm" },
      { mimeType: "video/webm", extension: "webm" },
    ];
  } else {
    candidates =
      speedPreset === "turbo"
        ? [
            { mimeType: "video/webm;codecs=vp8,opus", extension: "webm" },
            { mimeType: "video/webm", extension: "webm" },
          ]
        : [
            { mimeType: "video/webm;codecs=vp9,opus", extension: "webm" },
            { mimeType: "video/webm;codecs=vp8,opus", extension: "webm" },
            { mimeType: "video/webm", extension: "webm" },
          ];
  }

  for (const c of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(c.mimeType)) {
      const requestedMp4 = format === "h264" || format === "hevc";
      const note =
        requestedMp4 && c.extension !== "mp4"
          ? "Browser does not support native MP4 encoding — exported as high-quality WebM instead."
          : undefined;
      return { ...c, note };
    }
  }
  return {
    mimeType: "video/webm",
    extension: "webm",
    note: format === "h264" || format === "hevc" ? "Exported as WebM (browser fallback)." : undefined,
  };
}

export function getDefaultBitrateMbps(
  resolution: ExportResolution,
  speedPreset: ExportSpeedPreset
): number {
  const baseMap: Record<ExportResolution, number> = {
    "480p": 3,
    "720p": 6,
    "1080p": 12,
    "2k": 18,
    "4k": 32,
    source: 12,
    custom: 12,
  };
  const mult = speedPreset === "turbo" ? 0.78 : speedPreset === "quality" ? 1.45 : 1.05;
  return Number((baseMap[resolution] * mult).toFixed(1));
}

function disposeMediaCache(cache: MediaCache): void {
  cache.videos.forEach((vid) => {
    try {
      vid.pause();
      vid.removeAttribute("src");
      vid.load();
      vid.remove();
    } catch {
      // ignore teardown errors
    }
  });
  cache.videos.clear();
  cache.images.clear();
  cache.grainCanvas = undefined;
  cache.bgScratchCanvas = undefined;
  cache.fxScratchCanvas = undefined;
}

function attachTempCanvasToDom(canvas: HTMLCanvasElement): () => void {
  const prevStyle = canvas.getAttribute("style");
  canvas.style.position = "fixed";
  canvas.style.left = "0";
  canvas.style.bottom = "0";
  canvas.style.width = "2px";
  canvas.style.height = "2px";
  canvas.style.opacity = "0.001";
  canvas.style.pointerEvents = "none";
  canvas.style.zIndex = "-1";
  document.body.appendChild(canvas);
  return () => {
    try {
      canvas.remove();
      if (prevStyle === null) canvas.removeAttribute("style");
      else canvas.setAttribute("style", prevStyle);
    } catch {
      // ignore
    }
  };
}

async function waitForDecodedFrame(
  vid: HTMLVideoElement,
  maxWaitMs = 42
): Promise<void> {
  const rvfc = (
    vid as HTMLVideoElement & {
      requestVideoFrameCallback?: (cb: () => void) => number;
      cancelVideoFrameCallback?: (id: number) => void;
    }
  ).requestVideoFrameCallback;

  if (typeof rvfc === "function") {
    await new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        resolve();
      };
      const timer = window.setTimeout(finish, maxWaitMs);
      try {
        rvfc.call(vid, finish);
      } catch {
        finish();
      }
    });
    return;
  }

  // Fallback: yield one compositor paint so GPU video texture updates before drawImage
  await new Promise<void>((resolve) => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(finish, maxWaitMs);
    requestAnimationFrame(finish);
  });
}

async function seekVideoAndWait(
  vid: HTMLVideoElement,
  targetTime: number,
  toleranceSec = 0.008,
  timeoutMs = 1100,
  ensureFrameUploaded = false
): Promise<void> {
  if (vid.readyState < 1) return;
  const clamped =
    Number.isFinite(vid.duration) && vid.duration > 0
      ? Math.max(0, Math.min(vid.duration - 0.008, targetTime))
      : Math.max(0, targetTime);
  if (Math.abs(vid.currentTime - clamped) <= toleranceSec && vid.readyState >= 2) return;
  await new Promise<void>((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      vid.removeEventListener("seeked", done);
      vid.removeEventListener("error", done);
      resolve();
    };
    const timer = window.setTimeout(done, timeoutMs);
    vid.addEventListener("seeked", done, { once: true });
    vid.addEventListener("error", done, { once: true });
    try {
      vid.currentTime = clamped;
    } catch {
      done();
    }
  });
  if (ensureFrameUploaded && vid.readyState < 2) {
    await waitForDecodedFrame(vid, 16);
  }
}

function getSeekTargetsAt(
  timings: ComputedClipTiming[],
  layers: ProjectState["layers"],
  t: number
): Map<string, number> {
  const seekTargets = new Map<string, number>();
  for (let i = 0; i < timings.length; i++) {
    const timing = timings[i];
    const clip = timing.clip;
    if (clip.type !== "video") continue;
    const inTransitionOut =
      clip.transitionOut.type !== "none" &&
      t >= timing.endTime - timing.transitionOutDuration &&
      t <= timing.endTime + 0.01;
    const inMainRange = t >= timing.startTime && t < timing.endTime;
    if (inMainRange || inTransitionOut) {
      const rate = Math.max(0.25, Math.min(4, clip.speed || 1));
      const target =
        (clip.trimStart || 0) +
        Math.max(0, Math.min(clip.duration, t - timing.startTime)) * rate;
      if (inMainRange || !seekTargets.has(clip.url)) {
        seekTargets.set(clip.url, target);
      }
    }
  }
  for (let i = 0; i < (layers?.length || 0); i++) {
    const layer = layers[i];
    if (layer.type !== "video" || !layer.visible) continue;
    if (t >= layer.startTime && t < layer.startTime + layer.duration) {
      const target =
        (layer.trimStart || 0) + Math.max(0, Math.min(layer.duration, t - layer.startTime));
      if (!seekTargets.has(layer.url)) {
        seekTargets.set(layer.url, target);
      }
    }
  }
  return seekTargets;
}

function isClipCleanForDirectVideoFrame(
  clip: TimelineClip,
  width: number,
  height: number,
  vid: HTMLVideoElement
): boolean {
  if (clip.type !== "video") return false;
  if (vid.readyState < 2 || vid.videoWidth !== width || vid.videoHeight !== height) return false;
  if ((clip.photoTemplate || "full-bleed") !== "full-bleed") return false;
  if (clip.motion !== "static") return false;
  if (clip.bgRemoval?.enabled) return false;
  if (clip.mask && clip.mask.shape !== "none") return false;
  if (clip.effects && clip.effects.length > 0) return false;
  if ((clip.opacity ?? 100) < 99.5) return false;
  if (clip.blendMode && clip.blendMode !== "source-over") return false;
  if ((clip.scale ?? 100) !== 100 || (clip.rotation ?? 0) !== 0) return false;
  if ((clip.posX ?? 0.5) !== 0.5 || (clip.posY ?? 0.5) !== 0.5) return false;
  if (clip.flipH || clip.flipV) return false;
  const kf = clip.keyframes;
  if (
    kf &&
    ((kf.scale && kf.scale.length > 0) ||
      (kf.rotation && kf.rotation.length > 0) ||
      (kf.x && kf.x.length > 0) ||
      (kf.y && kf.y.length > 0) ||
      (kf.opacity && kf.opacity.length > 0))
  ) {
    return false;
  }
  if ((clip.adjustments.vignette || 0) > 0 || (clip.adjustments.fade || 0) > 0) return false;
  return isNeutralAdjustments(clip.adjustments);
}

function isStaticImageClip(clip: TimelineClip): boolean {
  if (clip.type !== "image") return false;
  if (clip.motion !== "static") return false;
  if (clip.effects && clip.effects.length > 0) return false;
  const kf = clip.keyframes;
  if (
    kf &&
    ((kf.scale && kf.scale.length > 0) ||
      (kf.rotation && kf.rotation.length > 0) ||
      (kf.x && kf.x.length > 0) ||
      (kf.y && kf.y.length > 0) ||
      (kf.opacity && kf.opacity.length > 0))
  ) {
    return false;
  }
  return true;
}

function createSpareVideoElement(primary: HTMLVideoElement): HTMLVideoElement {
  const v = document.createElement("video");
  if (primary.crossOrigin) v.crossOrigin = primary.crossOrigin;
  v.playsInline = true;
  v.setAttribute("playsinline", "");
  v.setAttribute("webkit-playsinline", "");
  v.preload = "auto";
  v.muted = true;
  v.src = primary.currentSrc || primary.src;
  const pool = document.getElementById("drishyacut-media-pool");
  if (pool) pool.appendChild(v);
  try {
    v.load();
  } catch {
    // ignore
  }
  return v;
}

async function preloadProjectMedia(project: ProjectState) {
  const cache = createMediaCache();
  const preloadUrls: Array<{ url: string; type: "image" | "video" }> = [
    ...project.clips.map((c) => ({ url: c.url, type: c.type })),
    ...(project.layers || []).map((l) => ({ url: l.url, type: l.type })),
  ];

  // Deduplicate URLs so each element loads cleanly once
  const seen = new Set<string>();
  const uniqueItems = preloadUrls.filter((item) => {
    const key = `${item.type}:${item.url}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  await Promise.all(
    uniqueItems.map(async (item) => {
      if (item.type === "image") {
        await new Promise<void>((resolve) => {
          const img = getOrLoadImage(cache, item.url, () => resolve());
          if (img) resolve();
          else {
            const cached = cache.images.get(item.url);
            if (cached) {
              cached.addEventListener("error", () => resolve(), { once: true });
              setTimeout(resolve, 4000);
            } else resolve();
          }
        });
      } else {
        const vid = getOrLoadVideo(cache, item.url);
        vid.muted = true;
        vid.playsInline = true;
        vid.preload = "auto";
        if (vid.readyState < 2) {
          await new Promise<void>((resolve) => {
            vid.addEventListener("canplay", () => resolve(), { once: true });
            vid.addEventListener("loadeddata", () => resolve(), { once: true });
            vid.addEventListener("error", () => resolve(), { once: true });
            setTimeout(resolve, 4500);
          });
        }
      }
    })
  );

  for (const clip of project.clips) {
    if (clip.bgRemoval?.bgImageUrl) getOrLoadImage(cache, clip.bgRemoval.bgImageUrl);
    if (clip.secondaryUrl) getOrLoadImage(cache, clip.secondaryUrl);
    if (clip.tertiaryUrl) getOrLoadImage(cache, clip.tertiaryUrl);
  }
  return cache;
}

function getAudibleTracksInRange(
  project: ProjectState,
  rangeStart: number,
  rangeEnd: number
) {
  return project.audioTracks.filter(
    (a) =>
      !a.muted &&
      a.volume > 0 &&
      isAudioLaneAudible(
        a.trackIndex,
        project.audioLaneStates,
        Boolean(project.trackControls?.audioMuted)
      ) &&
      a.startTime + a.duration > rangeStart &&
      a.startTime < rangeEnd
  );
}

async function renderMixedAudioBuffer(
  project: ProjectState,
  rangeStart: number,
  rangeEnd: number,
  sampleRate: 44100 | 48000,
  channels: 1 | 2,
  onProgress?: (fraction: number) => void
): Promise<AudioBuffer | null> {
  const activeTracks = getAudibleTracksInRange(project, rangeStart, rangeEnd);
  if (activeTracks.length === 0) return null;

  const exportDuration = Math.max(0.1, rangeEnd - rangeStart);
  const offlineLen = Math.ceil(exportDuration * sampleRate);
  const offlineCtx = new OfflineAudioContext(channels, offlineLen, sampleRate);
  // Fetch & decode all audible tracks in parallel so startup stays fast on multi-layer edits
  const decodedEntries = await Promise.all(
    activeTracks.map(async (track) => {
      try {
        const res = await fetch(track.url);
        const arr = await res.arrayBuffer();
        const decoded = await offlineCtx.decodeAudioData(arr.slice(0));
        return { track, decoded };
      } catch {
        return null;
      }
    })
  );

  let scheduledCount = 0;
  for (let i = 0; i < decodedEntries.length; i++) {
    const entry = decodedEntries[i];
    if (!entry) continue;
    const { track, decoded } = entry;
    try {
      const srcNode = offlineCtx.createBufferSource();
      srcNode.buffer = decoded;
      const speed = track.speed || 1;
      srcNode.playbackRate.value = speed;

      const chain = buildAudioEffectChain(
        offlineCtx,
        track.effect || "none",
        track.effectIntensity ?? 65
      );
      const gain = offlineCtx.createGain();
      const vol = Math.max(0, Math.min(2.0, track.volume / 100));
      const clipStart = Math.max(track.startTime, rangeStart);
      const clipEnd = Math.min(track.startTime + Math.max(0.05, track.duration), rangeEnd);
      const destStart = Math.max(0, clipStart - rangeStart);
      const playDur = Math.max(0.05, clipEnd - clipStart);
      const offsetInSource = Math.max(
        0,
        (track.trimStart || 0) + (clipStart - track.startTime) * speed
      );
      const fi = Math.max(0, Math.min(track.fadeIn || 0, playDur * 0.8));
      const fo = Math.max(0, Math.min(track.fadeOut || 0, playDur * 0.8));

      gain.gain.setValueAtTime(fi > 0.02 ? 0.0001 : vol, destStart);
      if (fi > 0.02) gain.gain.linearRampToValueAtTime(vol, destStart + fi);
      if (fo > 0.02) {
        gain.gain.setValueAtTime(vol, Math.max(destStart + fi, destStart + playDur - fo));
        gain.gain.linearRampToValueAtTime(0.0001, destStart + playDur);
      }

      srcNode.connect(chain.input);
      chain.output.connect(gain);
      gain.connect(offlineCtx.destination);
      srcNode.start(destStart, offsetInSource, playDur * speed);
      scheduledCount++;
    } catch {
      // skip invalid track gracefully
    }
    onProgress?.((i + 1) / decodedEntries.length);
  }

  if (scheduledCount === 0) return null;
  return offlineCtx.startRendering();
}

/**
 * Lossless WAV Audio-only export using Web Audio OfflineAudioContext.
 */
async function exportProjectToWav(
  project: ProjectState,
  options: ExportOptions
): Promise<ExportResult> {
  const startWall = performance.now();
  const fullDuration = Math.max(
    1,
    computeTotalDuration(project.clips, project.texts, project.audioTracks)
  );
  const rangeStart = Math.max(0, Math.min(fullDuration - 0.1, options.rangeStartSec ?? 0));
  const rangeEnd = Math.max(rangeStart + 0.1, Math.min(fullDuration, options.rangeEndSec ?? fullDuration));
  const exportDuration = rangeEnd - rangeStart;
  const sampleRate = options.audioSampleRate ?? 48000;
  const channels = options.audioChannels ?? 2;

  options.onProgress(20, 0, exportDuration, 2);
  const rendered = await renderMixedAudioBuffer(
    project,
    rangeStart,
    rangeEnd,
    sampleRate,
    channels,
    (frac) => options.onProgress(20 + Math.round(frac * 45), 0, exportDuration, 1)
  );
  if (!rendered) {
    throw new Error("No audible audio tracks found in the selected range. Unmute a track or adjust range.");
  }

  options.onProgress(90, exportDuration, exportDuration, 0);
  const blob = encodeAudioBufferToWav(rendered, channels);
  options.onProgress(100, exportDuration, exportDuration, 0);

  return {
    blob,
    url: URL.createObjectURL(blob),
    mimeType: "audio/wav",
    extension: "wav",
    sizeBytes: blob.size,
    durationSec: exportDuration,
    width: 0,
    height: 0,
    renderSeconds: (performance.now() - startWall) / 1000,
  };
}

/**
 * Exact-resolution PNG or JPEG still frame export.
 */
async function exportStillFrame(
  project: ProjectState,
  options: ExportOptions
): Promise<ExportResult> {
  const startWall = performance.now();
  const dims = computeExportDimensions(
    project.canvasWidth || 1920,
    project.canvasHeight || 1080,
    options.resolution,
    options.customWidth,
    options.customHeight
  );
  const { width, height } = dims;
  const t = Math.max(0, options.frameTimeSec ?? 0);

  options.onProgress(35, t, t, 1);
  const cache = await preloadProjectMedia(project);
  try {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) throw new Error("Unable to initialize export canvas.");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const bufferA = document.createElement("canvas");
    bufferA.width = width;
    bufferA.height = height;
    const bufferB = document.createElement("canvas");
    bufferB.width = width;
    bufferB.height = height;

    // Ensure active video elements at t are decoded to the exact frame
    const timings = computeClipTimings(project.clips);
    const activeVideoTargets = new Map<string, number>();
    for (const timing of timings) {
      if (timing.clip.type !== "video") continue;
      if (t >= timing.startTime - 0.05 && t <= timing.endTime + 0.05) {
        const target =
          (timing.clip.trimStart || 0) +
          Math.max(0, Math.min(timing.clip.duration, t - timing.startTime)) *
            (timing.clip.speed || 1);
        activeVideoTargets.set(timing.clip.url, target);
      }
    }
    for (const layer of project.layers || []) {
      if (layer.type !== "video" || !layer.visible) continue;
      if (t >= layer.startTime - 0.05 && t <= layer.startTime + layer.duration + 0.05) {
        const target = (layer.trimStart || 0) + Math.max(0, t - layer.startTime);
        activeVideoTargets.set(layer.url, target);
      }
    }
    await Promise.all(
      Array.from(activeVideoTargets.entries()).map(async ([url, target]) => {
        const vid = cache.videos.get(url);
        if (vid) await seekVideoAndWait(vid, target, 0.015, 900);
      })
    );

    renderFrame({
      ctx,
      width,
      height,
      currentTime: t,
      clips: project.clips,
      layers: project.layers || [],
      texts: options.includeCaptions === false ? [] : project.texts,
      trackControls: project.trackControls,
      bgColor: project.bgColor,
      cache,
      bufferA,
      bufferB,
      isExporting: true,
    });

    const isJpeg = options.format === "jpeg";
    const mimeType = isJpeg ? "image/jpeg" : "image/png";
    const extension = isJpeg ? "jpg" : "png";
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Could not encode image frame."))),
        mimeType,
        isJpeg ? 0.94 : 1.0
      );
    });
    options.onProgress(100, t, t, 0);

    return {
      blob,
      url: URL.createObjectURL(blob),
      mimeType,
      extension,
      sizeBytes: blob.size,
      durationSec: 0,
      width,
      height,
      renderSeconds: (performance.now() - startWall) / 1000,
    };
  } finally {
    disposeMediaCache(cache);
  }
}

interface SupportedVideoEncoderChoice {
  config: VideoEncoderConfig;
  muxerCodec: "avc" | "hevc";
  note?: string;
}

async function findSupportedVideoEncoderConfig(
  format: ExportFormat,
  width: number,
  height: number,
  fps: number,
  bitrateBps: number
): Promise<SupportedVideoEncoderChoice | null> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") {
    return null;
  }

  const avcCandidates = [
    "avc1.4d0034", // Main L5.2 (4K60 — broad player compatibility)
    "avc1.4d0033", // Main L5.1 (4K30)
    "avc1.4d002a", // Main L4.2 (1080p60)
    "avc1.4d0028", // Main L4.0 (1080p30)
    "avc1.64002a", // High L4.2
    "avc1.640028", // High L4.0
    "avc1.42001f", // Baseline L3.1
  ];

  const hevcCandidates = ["hev1.1.6.L120.90", "hvc1.1.6.L120.90", "hev1.1.6.L150.90"];

  const tryList = async (
    codecs: string[],
    muxerCodec: "avc" | "hevc",
    note?: string
  ): Promise<SupportedVideoEncoderChoice | null> => {
    for (const codec of codecs) {
      const baseConfig: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate: bitrateBps,
        framerate: fps,
        bitrateMode: "variable",
        // "realtime" prevents B-frame reordering so mp4-muxer gets strictly monotonic PTS/DTS
        latencyMode: "realtime",
        ...(muxerCodec === "avc"
          ? { avc: { format: "avc" as const } }
          : { hevc: { format: "hevc" as const } }),
      };
      // Prefer GPU hardware acceleration (NVENC/QuickSync/VideoToolbox) for dramatically faster exports
      for (const hw of ["prefer-hardware", "no-preference"] as const) {
        try {
          const config: VideoEncoderConfig = { ...baseConfig, hardwareAcceleration: hw };
          const res = await VideoEncoder.isConfigSupported(config);
          if (res.supported && res.config) {
            return { config: res.config, muxerCodec, note };
          }
        } catch {
          // try next option
        }
      }
    }
    return null;
  };

  if (format === "hevc") {
    const hevc = await tryList(hevcCandidates, "hevc");
    if (hevc) return hevc;
    return tryList(
      avcCandidates,
      "avc",
      "HEVC encoder unavailable in this browser — exported as crisp H.264 MP4."
    );
  }

  return tryList(avcCandidates, "avc");
}

async function findSupportedAacAudioConfig(
  sampleRate: 44100 | 48000,
  channels: 1 | 2
): Promise<AudioEncoderConfig | null> {
  if (typeof AudioEncoder === "undefined" || typeof AudioData === "undefined") {
    return null;
  }
  const config: AudioEncoderConfig = {
    codec: "mp4a.40.2",
    sampleRate,
    numberOfChannels: channels,
    bitrate: 192_000,
  };
  try {
    const res = await AudioEncoder.isConfigSupported(config);
    if (res.supported && res.config) return res.config;
  } catch {
    // unsupported
  }
  return null;
}

/**
 * Deterministic frame-by-frame MP4 exporter using WebCodecs + mp4-muxer.
 * Eliminates Chromium MediaRecorder captureStream(0) frame-0 freeze and jitter.
 * Returns null if the browser lacks the required WebCodecs H.264/AAC encoders.
 */
async function exportProjectToWebCodecsMp4(
  project: ProjectState,
  options: ExportOptions,
  rawWidth: number,
  rawHeight: number,
  rangeStart: number,
  rangeEnd: number
): Promise<ExportResult | null> {
  // H.264/HEVC encoders strictly require even pixel dimensions
  const width = Math.max(2, rawWidth & ~1);
  const height = Math.max(2, rawHeight & ~1);
  const fps = options.fps;
  const exportDuration = Math.max(0.1, rangeEnd - rangeStart);
  const bitrateBps = Math.round(
    (options.bitrateMbps ?? getDefaultBitrateMbps(options.resolution, options.speedPreset)) *
      1_000_000
  );

  const videoChoice = await findSupportedVideoEncoderConfig(
    options.format,
    width,
    height,
    fps,
    bitrateBps
  );
  if (!videoChoice) return null;

  const sampleRate: 44100 | 48000 = options.audioSampleRate ?? 48000;
  const channels: 1 | 2 = options.audioChannels ?? 2;
  const wantsAudio =
    options.includeAudio !== false &&
    !project.trackControls?.audioMuted &&
    getAudibleTracksInRange(project, rangeStart, rangeEnd).length > 0;

  let audioConfig: AudioEncoderConfig | null = null;
  if (wantsAudio) {
    audioConfig = await findSupportedAacAudioConfig(sampleRate, channels);
    if (!audioConfig) {
      // Fall back to MediaRecorder when browser can't encode AAC via WebCodecs
      return null;
    }
  }

  const startWall = performance.now();
  // Preload video/image media AND mix offline audio simultaneously to cut startup wait time
  options.onProgress(3, 0, exportDuration, Math.ceil(exportDuration * 0.35));
  const [cache, mixedAudio] = await Promise.all([
    preloadProjectMedia(project),
    wantsAudio && audioConfig
      ? renderMixedAudioBuffer(project, rangeStart, rangeEnd, sampleRate, channels)
      : Promise.resolve(null),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const detachCanvas = attachTempCanvasToDom(canvas);
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) {
    detachCanvas();
    disposeMediaCache(cache);
    throw new Error("Unable to initialize export canvas.");
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality =
    options.speedPreset === "quality"
      ? "high"
      : options.speedPreset === "turbo"
      ? "low"
      : "medium";

  const bufferA = document.createElement("canvas");
  bufferA.width = width;
  bufferA.height = height;
  const bufferB = document.createElement("canvas");
  bufferB.width = width;
  bufferB.height = height;

  let videoEncoder: VideoEncoder | null = null;
  let audioEncoder: AudioEncoder | null = null;
  let encoderError: Error | null = null;
  const spareVideos = new Map<string, HTMLVideoElement>();
  const primaryVideos = new Map<string, HTMLVideoElement>();

  try {
    if (options.signal?.aborted) {
      throw new Error("Export canceled.");
    }

    const hasEncodedAudio = Boolean(mixedAudio && audioConfig);
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: videoChoice.muxerCodec,
        width,
        height,
        frameRate: fps,
      },
      ...(hasEncodedAudio
        ? {
            audio: {
              codec: "aac" as const,
              numberOfChannels: channels,
              sampleRate,
            },
          }
        : {}),
      fastStart: "in-memory",
      firstTimestampBehavior: "offset",
    });

    videoEncoder = new VideoEncoder({
      output: (chunk, meta) => {
        muxer.addVideoChunk(chunk, meta);
      },
      error: (err) => {
        encoderError = err instanceof Error ? err : new Error("Video encoder error.");
      },
    });
    videoEncoder.configure(videoChoice.config);

    if (hasEncodedAudio && audioConfig) {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => {
          muxer.addAudioChunk(chunk, meta);
        },
        error: (err) => {
          encoderError = err instanceof Error ? err : new Error("Audio encoder error.");
        },
      });
      audioEncoder.configure(audioConfig);
    }

    // Pause all cached videos so deterministic seeking never races with playback
    cache.videos.forEach((vid) => {
      try {
        vid.muted = true;
        vid.pause();
      } catch {
        // ignore
      }
    });

    // 2. Encode audio track in clean 1024-sample f32-planar AAC frames
    if (mixedAudio && audioEncoder) {
      const totalSamples = mixedAudio.length;
      const chunkFrames = 1024;
      const numChannels = mixedAudio.numberOfChannels;
      const channelData: Float32Array[] = [];
      for (let ch = 0; ch < numChannels; ch++) {
        channelData.push(mixedAudio.getChannelData(ch));
      }

      for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
        if (options.signal?.aborted) throw new Error("Export canceled.");
        if (encoderError) throw encoderError;

        const frames = Math.min(chunkFrames, totalSamples - offset);
        const planar = new Float32Array(frames * numChannels);
        for (let ch = 0; ch < numChannels; ch++) {
          planar.set(channelData[ch].subarray(offset, offset + frames), ch * frames);
        }

        const audioData = new AudioData({
          format: "f32-planar",
          sampleRate: mixedAudio.sampleRate,
          numberOfFrames: frames,
          numberOfChannels: numChannels,
          timestamp: Math.round((offset / mixedAudio.sampleRate) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();

        if (audioEncoder.encodeQueueSize > 48) {
          await new Promise<void>((r) => setTimeout(r, 2));
        }
      }
      // Flush all AAC audio packets cleanly before decoding video frames so encoders never contend
      await audioEncoder.flush();
    }

    // 3. Deterministically seek (with ping-pong pre-decoding), paint (or zero-copy VideoFrame), and encode
    const timings = computeClipTimings(project.clips);
    const exportLayers = project.layers || [];
    const exportTexts = options.includeCaptions === false ? [] : project.texts;
    const totalFrames = Math.max(1, Math.round(exportDuration * fps));
    const isTurbo = options.speedPreset === "turbo";
    const isQuality = options.speedPreset === "quality";
    const is4k = width * height >= 3840 * 2000;
    const keyframeEvery = isTurbo ? Math.max(60, fps * 4) : Math.max(30, fps * 2);
    const seekTolerance = Math.min(0.018, 0.46 / fps);
    const maxQueueSize = is4k ? (isTurbo ? 16 : isQuality ? 10 : 12) : isTurbo ? 40 : isQuality ? 24 : 28;
    const progressIntervalMs = isTurbo ? 280 : isQuality ? 160 : 190;
    const backpressureWaitMs = isTurbo ? 1 : isQuality ? 3 : 2;
    let lastProgressReport = 0;
    const loopStartWall = performance.now();

    // Ping-pong double-buffered hardware decoders for up to 2 unique video URLs (nearly 2x faster seek throughput)
    cache.videos.forEach((vid, url) => primaryVideos.set(url, vid));
    const usePingPong = primaryVideos.size >= 1 && primaryVideos.size <= 2;
    if (usePingPong) {
      await Promise.all(
        Array.from(primaryVideos.entries()).map(async ([url, primary]) => {
          const spare = createSpareVideoElement(primary);
          if (spare.readyState < 1) {
            await new Promise<void>((resolve) => {
              const finish = () => resolve();
              spare.addEventListener("loadeddata", finish, { once: true });
              spare.addEventListener("canplay", finish, { once: true });
              spare.addEventListener("error", finish, { once: true });
              setTimeout(finish, 2000);
            });
          }
          if (spare.readyState >= 1 && !spare.error) {
            spareVideos.set(url, spare);
          } else {
            try {
              spare.removeAttribute("src");
              spare.load();
              spare.remove();
            } catch {
              // ignore
            }
          }
        })
      );
    }

    const canPingPong = usePingPong && spareVideos.size === primaryVideos.size;
    const getSlotVideo = (url: string, slot: 0 | 1): HTMLVideoElement | undefined => {
      if (canPingPong && slot === 1) return spareVideos.get(url) ?? primaryVideos.get(url);
      return primaryVideos.get(url);
    };

    const kickSeekForFrame = (fIdx: number, slot: 0 | 1): Promise<void> | null => {
      if (fIdx >= totalFrames) return null;
      const t = Math.min(rangeEnd, rangeStart + fIdx / fps);
      const targets = getSeekTargetsAt(timings, exportLayers, t);
      if (targets.size === 0) return null;
      const tasks: Promise<void>[] = [];
      targets.forEach((target, url) => {
        const vid = getSlotVideo(url, slot);
        if (vid && !(Math.abs(vid.currentTime - target) <= seekTolerance && vid.readyState >= 2)) {
          tasks.push(seekVideoAndWait(vid, target, seekTolerance, 600, false));
        }
      });
      if (tasks.length === 0) return null;
      return tasks.length === 1 ? tasks[0] : Promise.all(tasks).then(() => undefined);
    };

    // Prime slot 0 (frame 0) and slot 1 (frame 1) concurrently
    let pendingSlotPromises: [Promise<void> | null, Promise<void> | null] = [
      kickSeekForFrame(0, 0),
      canPingPong ? kickSeekForFrame(1, 1) : null,
    ];

    let lastStaticClipId: string | null = null;
    const hasNoGlobalOverlays =
      (project.trackControls?.layersHidden || exportLayers.length === 0) &&
      (project.trackControls?.textHidden || exportTexts.length === 0);

    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      if (options.signal?.aborted) throw new Error("Export canceled.");
      if (encoderError) throw encoderError;

      const localSec = frameIdx / fps;
      const t = Math.min(rangeEnd, rangeStart + localSec);
      const slot: 0 | 1 = canPingPong ? ((frameIdx & 1) as 0 | 1) : 0;

      // Exact integer-microsecond PTS & duration prevent rounding drift across thousands of frames
      const timestampUs = Math.round((frameIdx * 1_000_000) / fps);
      const nextTimestampUs = Math.round(((frameIdx + 1) * 1_000_000) / fps);
      const exactFrameDurationUs = Math.max(1, nextTimestampUs - timestampUs);

      // Await the already-decoding seek promise for THIS slot
      const waitTask = pendingSlotPromises[slot];
      if (waitTask) {
        await waitTask;
        pendingSlotPromises[slot] = null;
      }

      // Immediately bind this slot's decoded video elements in cache for frameIdx
      if (canPingPong) {
        primaryVideos.forEach((_, url) => {
          const sv = getSlotVideo(url, slot);
          if (sv) cache.videos.set(url, sv);
        });
        // Kick off frameIdx + 1 on the OTHER slot so hardware decode overlaps render + encode!
        const nextSlot: 0 | 1 = (slot ^ 1) as 0 | 1;
        if (!pendingSlotPromises[nextSlot]) {
          pendingSlotPromises[nextSlot] = kickSeekForFrame(frameIdx + 1, nextSlot);
        }
      }

      // Check active transition & active clip once (reused for fast-path checks & static frame cache)
      let inTransition = false;
      for (let i = 0; i < timings.length - 1; i++) {
        const tA = timings[i];
        if (
          tA.transitionOutDuration > 0 &&
          t >= tA.transitionOutStart &&
          t <= tA.endTime
        ) {
          inTransition = true;
          break;
        }
      }
      const activeTiming = !inTransition
        ? timings.find((tm) => t >= tm.startTime - 0.001 && t <= tm.endTime + 0.001)
        : undefined;

      // Zero-Copy Fast Path: pass decoded HTMLVideoElement directly to VideoFrame when frame has no overlays/effects
      let directEncoded = false;
      if (
        !inTransition &&
        !project.trackControls?.videoHidden &&
        activeTiming &&
        activeTiming.clip.type === "video"
      ) {
        const hasVisibleLayerNow =
          !project.trackControls?.layersHidden &&
          exportLayers.some((l) => l.visible && t >= l.startTime && t <= l.startTime + l.duration);
        const hasVisibleTextNow =
          !project.trackControls?.textHidden &&
          exportTexts.some((tx) => t >= tx.startTime && t <= tx.startTime + tx.duration);
        if (!hasVisibleLayerNow && !hasVisibleTextNow) {
          const vid = cache.videos.get(activeTiming.clip.url);
          if (vid && isClipCleanForDirectVideoFrame(activeTiming.clip, width, height, vid)) {
            try {
              const directFrame = new VideoFrame(vid, {
                timestamp: timestampUs,
                duration: exactFrameDurationUs,
              });
              try {
                videoEncoder.encode(directFrame, { keyFrame: frameIdx % keyframeEvery === 0 });
                directEncoded = true;
                lastStaticClipId = null;
              } finally {
                directFrame.close();
              }
            } catch {
              directEncoded = false;
            }
          }
        }
      }

      if (!directEncoded) {
        // Static Image Reuse: skip redrawing identical static image frames when nothing moves on screen
        const canReuseStatic =
          hasNoGlobalOverlays &&
          !inTransition &&
          !project.trackControls?.videoHidden &&
          activeTiming &&
          isStaticImageClip(activeTiming.clip) &&
          lastStaticClipId === activeTiming.clip.id;

        if (!canReuseStatic) {
          renderFrame({
            ctx,
            width,
            height,
            currentTime: t,
            clips: project.clips,
            layers: exportLayers,
            texts: exportTexts,
            trackControls: project.trackControls,
            bgColor: project.bgColor,
            cache,
            bufferA,
            bufferB,
            isExporting: true,
            precomputedTimings: timings,
          });
          lastStaticClipId =
            hasNoGlobalOverlays &&
            !inTransition &&
            !project.trackControls?.videoHidden &&
            activeTiming &&
            isStaticImageClip(activeTiming.clip)
              ? activeTiming.clip.id
              : null;
        }

        const frame = new VideoFrame(canvas, {
          timestamp: timestampUs,
          duration: exactFrameDurationUs,
        });
        try {
          videoEncoder.encode(frame, { keyFrame: frameIdx % keyframeEvery === 0 });
        } finally {
          frame.close();
        }
      }

      // If ping-pong is disabled (3+ unique videos), immediately kick off seek for frameIdx + 1 after encoding
      if (!canPingPong) {
        pendingSlotPromises[0] = kickSeekForFrame(frameIdx + 1, 0);
      }

      // Backpressure guard keeps memory bounded without stalling GPU/hardware pipelines
      while (videoEncoder.encodeQueueSize > maxQueueSize && !encoderError && !options.signal?.aborted) {
        await new Promise<void>((r) => setTimeout(r, backpressureWaitMs));
      }

      const now = performance.now();
      if (now - lastProgressReport > progressIntervalMs || frameIdx === totalFrames - 1) {
        lastProgressReport = now;
        const frac = (frameIdx + 1) / totalFrames;
        const pct = Math.min(98, Math.max(5, Math.round(5 + frac * 92)));
        const elapsedWall = (now - loopStartWall) / 1000;
        const etaSec = frac > 0.02 ? Math.max(0, Math.ceil((elapsedWall / frac) * (1 - frac))) : 0;
        options.onProgress(pct, Math.min(exportDuration, localSec), exportDuration, etaSec);
        await new Promise<void>((r) => setTimeout(r, 0));
      }
    }

    if (options.signal?.aborted) throw new Error("Export canceled.");
    if (encoderError) throw encoderError;

    options.onProgress(98, exportDuration, exportDuration, 0);
    await videoEncoder.flush();
    muxer.finalize();

    const blob = new Blob([target.buffer], { type: "video/mp4" });
    options.onProgress(100, exportDuration, exportDuration, 0);

    return {
      blob,
      url: URL.createObjectURL(blob),
      mimeType: "video/mp4",
      extension: "mp4",
      sizeBytes: blob.size,
      durationSec: exportDuration,
      width,
      height,
      renderSeconds: (performance.now() - startWall) / 1000,
      note: videoChoice.note,
    };
  } finally {
    // Restore primary videos & dispose spare ping-pong decoder elements cleanly
    primaryVideos.forEach((vid, url) => cache.videos.set(url, vid));
    spareVideos.forEach((vid) => {
      try {
        vid.pause();
        vid.removeAttribute("src");
        vid.load();
        vid.remove();
      } catch {
        // ignore
      }
    });
    spareVideos.clear();
    try {
      if (videoEncoder && videoEncoder.state !== "closed") videoEncoder.close();
    } catch {
      // ignore
    }
    try {
      if (audioEncoder && audioEncoder.state !== "closed") audioEncoder.close();
    } catch {
      // ignore
    }
    detachCanvas();
    disposeMediaCache(cache);
  }
}

function tryPlayMuted(vid: HTMLVideoElement, rate: number) {
  vid.muted = true;
  if (Math.abs(vid.playbackRate - rate) > 0.01) {
    vid.playbackRate = rate;
  }
  if (vid.paused) {
    const p = vid.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => undefined);
    }
  }
}

/**
 * Reliable live MediaRecorder fallback (WebM or browsers without WebCodecs H.264/AAC).
 * Always uses canvas.captureStream(fps) on a DOM-attached canvas with a monotonic
 * performance.now() clock so frame 0 never freezes or stalls.
 */
async function exportProjectToMediaRecorder(
  project: ProjectState,
  options: ExportOptions,
  width: number,
  height: number,
  rangeStart: number,
  rangeEnd: number
): Promise<ExportResult> {
  const exportDuration = Math.max(0.1, rangeEnd - rangeStart);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Unable to initialize export canvas.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";

  const bufferA = document.createElement("canvas");
  bufferA.width = width;
  bufferA.height = height;
  const bufferB = document.createElement("canvas");
  bufferB.width = width;
  bufferB.height = height;

  const detachCanvas = attachTempCanvasToDom(canvas);
  const cache = await preloadProjectMedia(project);
  let audioCtx: AudioContext | null = null;
  const audioSources: AudioBufferSourceNode[] = [];

  try {
    const timings = computeClipTimings(project.clips);

    // Pre-seek initial videos to rangeStart (deduplicated by URL)
    const initialTargets = new Map<string, number>();
    for (const timing of timings) {
      if (timing.clip.type !== "video") continue;
      if (rangeStart >= timing.startTime - 0.05 && rangeStart <= timing.endTime + 0.05) {
        initialTargets.set(
          timing.clip.url,
          (timing.clip.trimStart || 0) +
            Math.max(0, rangeStart - timing.startTime) * (timing.clip.speed || 1)
        );
      } else if (!initialTargets.has(timing.clip.url)) {
        initialTargets.set(timing.clip.url, timing.clip.trimStart || 0);
      }
    }
    for (const layer of project.layers || []) {
      if (layer.type !== "video") continue;
      if (rangeStart >= layer.startTime - 0.05 && rangeStart <= layer.startTime + layer.duration + 0.05) {
        initialTargets.set(
          layer.url,
          (layer.trimStart || 0) + Math.max(0, rangeStart - layer.startTime)
        );
      } else if (!initialTargets.has(layer.url)) {
        initialTargets.set(layer.url, layer.trimStart || 0);
      }
    }
    await Promise.all(
      Array.from(initialTargets.entries()).map(async ([url, target]) => {
        const vid = cache.videos.get(url);
        if (vid) {
          vid.muted = true;
          await seekVideoAndWait(vid, target, 0.02, 850);
        }
      })
    );

    // Always use live FPS captureStream (never captureStream(0) + requestFrame which freezes frame 0 in Chromium MP4)
    const canvasStream = canvas.captureStream(options.fps);

    const shouldIncludeAudio = options.includeAudio !== false && !project.trackControls?.audioMuted;
    const activeAudioTracks = getAudibleTracksInRange(project, rangeStart, rangeEnd);

    if (shouldIncludeAudio && activeAudioTracks.length > 0) {
      try {
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new AudioCtor({ sampleRate: options.audioSampleRate ?? 48000 });
        if (audioCtx.state === "suspended") {
          await audioCtx.resume().catch(() => undefined);
        }
        const dest = audioCtx.createMediaStreamDestination();
        dest.channelCount = options.audioChannels ?? 2;

        for (const track of activeAudioTracks) {
          try {
            const res = await fetch(track.url);
            const arr = await res.arrayBuffer();
            const decoded = await audioCtx.decodeAudioData(arr.slice(0));
            const srcNode = audioCtx.createBufferSource();
            srcNode.buffer = decoded;
            srcNode.playbackRate.value = track.speed || 1;

            const chain = buildAudioEffectChain(
              audioCtx,
              track.effect || "none",
              track.effectIntensity ?? 65
            );
            const gain = audioCtx.createGain();
            const vol = Math.max(0, Math.min(2.0, track.volume / 100));
            gain.gain.setValueAtTime(vol, audioCtx.currentTime);

            srcNode.connect(chain.input);
            chain.output.connect(gain);
            gain.connect(dest);

            const meta = srcNode as unknown as {
              __startTime: number;
              __duration: number;
              __trimStart: number;
              __speed: number;
              __fadeIn: number;
              __fadeOut: number;
              __volume: number;
              __gainNode: GainNode;
            };
            const speed = track.speed || 1;
            const clipStart = Math.max(track.startTime, rangeStart);
            const clipEnd = Math.min(track.startTime + Math.max(0.05, track.duration), rangeEnd);
            meta.__startTime = Math.max(0, clipStart - rangeStart);
            meta.__duration = Math.max(0.05, clipEnd - clipStart);
            meta.__trimStart = Math.max(
              0,
              (track.trimStart || 0) + (clipStart - track.startTime) * speed
            );
            meta.__speed = speed;
            meta.__fadeIn = track.fadeIn || 0;
            meta.__fadeOut = track.fadeOut || 0;
            meta.__volume = vol;
            meta.__gainNode = gain;

            audioSources.push(srcNode);
          } catch {
            // skip invalid track gracefully
          }
        }

        if (dest.stream.getAudioTracks().length > 0) {
          canvasStream.addTrack(dest.stream.getAudioTracks()[0]);
        }
      } catch {
        audioCtx = null;
      }
    }

    const { mimeType, extension, note } = getRecorderMimeForFormat(options.format, options.speedPreset);
    const bitrateBps = Math.round(
      (options.bitrateMbps ?? getDefaultBitrateMbps(options.resolution, options.speedPreset)) *
        1_000_000
    );

    const chunks: BlobPart[] = [];
    const recorder = new MediaRecorder(canvasStream, {
      mimeType,
      videoBitsPerSecond: bitrateBps,
      audioBitsPerSecond: 192_000,
    });

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const pauseAllVideos = () => {
      cache.videos.forEach((vid) => {
        try {
          if (!vid.paused) vid.pause();
        } catch {
          // ignore
        }
      });
    };

    const renderStartWall = performance.now();
    const exportTexts = options.includeCaptions === false ? [] : project.texts;

    const finishedPromise = new Promise<ExportResult>((resolve, reject) => {
      recorder.onstop = () => {
        pauseAllVideos();
        audioSources.forEach((s) => {
          try {
            s.stop();
          } catch {
            // ignore
          }
        });
        if (options.signal?.aborted) {
          reject(new Error("Export canceled."));
          return;
        }
        const blob = new Blob(chunks, { type: mimeType });
        const renderSeconds = (performance.now() - renderStartWall) / 1000;
        resolve({
          blob,
          url: URL.createObjectURL(blob),
          mimeType,
          extension,
          sizeBytes: blob.size,
          durationSec: exportDuration,
          width,
          height,
          renderSeconds,
          note,
        });
      };
      recorder.onerror = () => {
        pauseAllVideos();
        reject(new Error("Video encoding error."));
      };
    });

    // Paint initial frame and let Chromium compositor register the canvas before starting recorder
    renderFrame({
      ctx,
      width,
      height,
      currentTime: rangeStart,
      clips: project.clips,
      layers: project.layers || [],
      texts: exportTexts,
      trackControls: project.trackControls,
      bgColor: project.bgColor,
      cache,
      bufferA,
      bufferB,
      isExporting: true,
      precomputedTimings: timings,
    });
    await new Promise<void>((r) => requestAnimationFrame(() => r()));

    recorder.start(options.speedPreset === "turbo" ? 400 : 200);

    if (audioCtx) {
      const baseCtxTime = audioCtx.currentTime;
      for (const srcNode of audioSources) {
        const meta = srcNode as unknown as {
          __startTime: number;
          __duration: number;
          __trimStart: number;
          __speed: number;
          __fadeIn: number;
          __fadeOut: number;
          __volume: number;
          __gainNode: GainNode;
        };
        const startAt = baseCtxTime + Math.max(0, meta.__startTime);
        const dur = Math.max(0.08, meta.__duration);
        const g = meta.__gainNode.gain;
        const fi = Math.max(0, Math.min(meta.__fadeIn, dur * 0.8));
        const fo = Math.max(0, Math.min(meta.__fadeOut, dur * 0.8));
        g.cancelScheduledValues(startAt);
        if (fi > 0.02) {
          g.setValueAtTime(0.0001, startAt);
          g.linearRampToValueAtTime(meta.__volume, startAt + fi);
        } else {
          g.setValueAtTime(meta.__volume, startAt);
        }
        if (fo > 0.02) {
          g.setValueAtTime(meta.__volume, Math.max(startAt + fi, startAt + dur - fo));
          g.linearRampToValueAtTime(0.0001, startAt + dur);
        }
        srcNode.start(startAt, Math.max(0, meta.__trimStart), dur * (meta.__speed || 1));
      }
    }

    const preseekedClipIds = new Set<string>();
    const syncActiveVideos = (t: number) => {
      const playingUrls = new Set<string>();

      for (const timing of timings) {
        const clip = timing.clip;
        if (clip.type !== "video") continue;
        const vid = cache.videos.get(clip.url);
        if (!vid || vid.readyState < 1) continue;

        const rate = Math.max(0.25, Math.min(4, clip.speed || 1));
        const active = t >= timing.startTime - 0.05 && t <= timing.endTime + 0.05;
        const approaching = t >= timing.startTime - 0.9 && t < timing.startTime - 0.05;

        if (active) {
          playingUrls.add(clip.url);
          const target =
            clip.trimStart +
            Math.max(0, Math.min(clip.duration, t - timing.startTime)) * rate;
          const clamped =
            Number.isFinite(vid.duration) && vid.duration > 0
              ? Math.max(0, Math.min(vid.duration - 0.01, target))
              : Math.max(0, target);

          if (Math.abs(vid.currentTime - clamped) > 1.2 && !vid.seeking) {
            try {
              vid.currentTime = clamped;
            } catch {
              // ignore seek race
            }
          }
          tryPlayMuted(vid, rate);
        } else if (approaching && !preseekedClipIds.has(clip.id) && !playingUrls.has(clip.url)) {
          preseekedClipIds.add(clip.id);
          if (Math.abs(vid.currentTime - (clip.trimStart || 0)) > 0.15 && !vid.seeking) {
            try {
              vid.currentTime = Math.max(0, clip.trimStart || 0);
            } catch {
              // ignore
            }
          }
        }
      }

      for (const layer of project.layers || []) {
        if (layer.type !== "video" || !layer.visible) continue;
        const vid = cache.videos.get(layer.url);
        if (!vid || vid.readyState < 1) continue;
        const active = t >= layer.startTime - 0.05 && t <= layer.startTime + layer.duration + 0.05;
        if (active) {
          playingUrls.add(layer.url);
          const target = layer.trimStart + Math.max(0, t - layer.startTime);
          if (Math.abs(vid.currentTime - target) > 1.2 && !vid.seeking) {
            try {
              vid.currentTime = Math.min(vid.duration || target, target);
            } catch {
              // ignore
            }
          }
          tryPlayMuted(vid, 1);
        }
      }

      cache.videos.forEach((vid, url) => {
        if (!playingUrls.has(url) && !vid.paused) {
          try {
            vid.pause();
          } catch {
            // ignore
          }
        }
      });
    };

    syncActiveVideos(rangeStart);

    // Monotonic wall clock prevents stalled AudioContext from stretching a 22s clip to 75s
    const startWallTime = performance.now();
    let lastProgressReport = 0;

    await new Promise<void>((resolve) => {
      let rafId = 0;
      let finished = false;

      const cleanupAndStop = () => {
        if (finished) return;
        finished = true;
        cancelAnimationFrame(rafId);
        pauseAllVideos();
        if (recorder.state !== "inactive") recorder.stop();
        resolve();
      };

      const tick = () => {
        if (finished) return;
        if (options.signal?.aborted) {
          cleanupAndStop();
          return;
        }

        const now = performance.now();
        const elapsedSec = Math.max(0, (now - startWallTime) / 1000);
        const t = Math.min(rangeEnd, rangeStart + elapsedSec);
        const localElapsed = Math.min(exportDuration, elapsedSec);

        syncActiveVideos(t);

        renderFrame({
          ctx,
          width,
          height,
          currentTime: t,
          clips: project.clips,
          layers: project.layers || [],
          texts: exportTexts,
          trackControls: project.trackControls,
          bgColor: project.bgColor,
          cache,
          bufferA,
          bufferB,
          isExporting: true,
          precomputedTimings: timings,
        });

        if (now - lastProgressReport > 100 || localElapsed >= exportDuration) {
          lastProgressReport = now;
          const pct = Math.min(99, Math.round((localElapsed / exportDuration) * 100));
          const etaSec = Math.max(0, Math.ceil(exportDuration - localElapsed));
          options.onProgress(pct, localElapsed, exportDuration, etaSec);
        }

        if (elapsedSec >= exportDuration + 0.08) {
          options.onProgress(100, exportDuration, exportDuration, 0);
          cleanupAndStop();
          return;
        }

        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);

      if (options.signal) {
        options.signal.addEventListener("abort", cleanupAndStop, { once: true });
      }
    });

    return await finishedPromise;
  } finally {
    if (audioCtx) {
      audioCtx.close().catch(() => undefined);
    }
    detachCanvas();
    disposeMediaCache(cache);
  }
}

export async function exportProjectToVideo(
  project: ProjectState,
  options: ExportOptions
): Promise<ExportResult> {
  if (options.format === "wav") {
    return exportProjectToWav(project, options);
  }
  if (options.format === "png" || options.format === "jpeg") {
    return exportStillFrame(project, options);
  }

  const dims = computeExportDimensions(
    project.canvasWidth || 1920,
    project.canvasHeight || 1080,
    options.resolution,
    options.customWidth,
    options.customHeight
  );
  const baseDuration = computeTotalDuration(project.clips, project.texts, project.audioTracks);
  const maxLayerEnd = (project.layers || []).reduce(
    (m, l) => Math.max(m, l.startTime + l.duration),
    0
  );
  const fullDuration = Math.max(baseDuration, maxLayerEnd, 0.5);
  const rangeStart = Math.max(0, Math.min(fullDuration - 0.1, options.rangeStartSec ?? 0));
  const rangeEnd = Math.max(
    rangeStart + 0.1,
    Math.min(fullDuration, options.rangeEndSec ?? fullDuration)
  );

  // Prefer deterministic WebCodecs + mp4-muxer for H.264 / HEVC MP4 exports
  if (options.format === "h264" || options.format === "hevc") {
    try {
      const webCodecsResult = await exportProjectToWebCodecsMp4(
        project,
        options,
        dims.width,
        dims.height,
        rangeStart,
        rangeEnd
      );
      if (webCodecsResult) return webCodecsResult;
    } catch (err) {
      if (options.signal?.aborted) {
        throw err instanceof Error ? err : new Error("Export canceled.");
      }
      // Fall back to fixed live MediaRecorder path if a hardware encoder fails at runtime
    }
  }

  return exportProjectToMediaRecorder(
    project,
    options,
    dims.width,
    dims.height,
    rangeStart,
    rangeEnd
  );
}
