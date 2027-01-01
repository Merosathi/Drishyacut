import {
  ExportFormat,
  ExportResolution,
  ExportSpeedPreset,
  ProjectState,
} from "../types/editor";
import { computeExportDimensions } from "../data/presets";
import { computeClipTimings, computeTotalDuration } from "../utils/time";
import { encodeAudioBufferToWav } from "../utils/audioBufferOps";
import {
  createMediaCache,
  getOrLoadImage,
  getOrLoadVideo,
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

async function seekVideoAndWait(vid: HTMLVideoElement, targetTime: number): Promise<void> {
  if (vid.readyState < 1) return;
  const clamped =
    Number.isFinite(vid.duration) && vid.duration > 0
      ? Math.max(0, Math.min(vid.duration - 0.01, targetTime))
      : Math.max(0, targetTime);
  if (Math.abs(vid.currentTime - clamped) < 0.03) return;
  await new Promise<void>((resolve) => {
    const done = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = window.setTimeout(done, 400);
    vid.addEventListener("seeked", done, { once: true });
    try {
      vid.currentTime = clamped;
    } catch {
      done();
    }
  });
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
  const offlineLen = Math.ceil(exportDuration * sampleRate);
  const offlineCtx = new OfflineAudioContext(channels, offlineLen, sampleRate);

  const activeTracks = project.audioTracks.filter(
    (a) =>
      !a.muted &&
      a.volume > 0 &&
      isAudioLaneAudible(a.trackIndex, project.audioLaneStates, Boolean(project.trackControls?.audioMuted)) &&
      a.startTime + a.duration > rangeStart &&
      a.startTime < rangeEnd
  );
  if (activeTracks.length === 0) {
    throw new Error("No audible audio tracks found in the selected range. Unmute a track or adjust range.");
  }

  options.onProgress(20, 0, exportDuration, 2);

  for (let i = 0; i < activeTracks.length; i++) {
    const track = activeTracks[i];
    try {
      const res = await fetch(track.url);
      const arr = await res.arrayBuffer();
      const decoded = await offlineCtx.decodeAudioData(arr.slice(0));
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
      const offsetInSource = Math.max(0, (track.trimStart || 0) + (clipStart - track.startTime) * speed);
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
    } catch {
      // skip invalid track gracefully
    }
    options.onProgress(20 + Math.round(((i + 1) / activeTracks.length) * 40), 0, exportDuration, 1);
  }

  const rendered = await offlineCtx.startRendering();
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

  // Ensure video elements at t are decoded to the right frame
  const timings = computeClipTimings(project.clips);
  await Promise.all(
    timings.map(async (timing) => {
      if (timing.clip.type !== "video") return;
      if (t >= timing.startTime - 0.1 && t <= timing.endTime + 0.1) {
        const vid = cache.videos.get(timing.clip.url);
        if (vid) {
          const target = timing.clip.trimStart + Math.max(0, t - timing.startTime) * (timing.clip.speed || 1);
          await seekVideoAndWait(vid, target);
        }
      }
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
  const { width, height } = dims;
  const baseDuration = computeTotalDuration(project.clips, project.texts, project.audioTracks);
  const maxLayerEnd = (project.layers || []).reduce((m, l) => Math.max(m, l.startTime + l.duration), 0);
  const fullDuration = Math.max(baseDuration, maxLayerEnd, 0.5);
  const rangeStart = Math.max(0, Math.min(fullDuration - 0.1, options.rangeStartSec ?? 0));
  const rangeEnd = Math.max(rangeStart + 0.1, Math.min(fullDuration, options.rangeEndSec ?? fullDuration));
  const exportDuration = rangeEnd - rangeStart;

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  // Do NOT set desynchronized: true on export canvas — it causes tearing/out-of-order frames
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

  const cache = await preloadProjectMedia(project);
  const timings = computeClipTimings(project.clips);

  // Pre-seek initial videos to their exact frames at rangeStart BEFORE recording starts
  await Promise.all(
    timings.map(async (timing) => {
      if (timing.clip.type !== "video") return;
      const vid = cache.videos.get(timing.clip.url);
      if (!vid) return;
      vid.muted = true;
      const localOffset =
        rangeStart >= timing.startTime && rangeStart <= timing.endTime
          ? (rangeStart - timing.startTime) * (timing.clip.speed || 1)
          : 0;
      await seekVideoAndWait(vid, (timing.clip.trimStart || 0) + localOffset);
    })
  );
  for (const layer of project.layers || []) {
    if (layer.type !== "video") continue;
    const vid = cache.videos.get(layer.url);
    if (vid) {
      vid.muted = true;
      const localOffset =
        rangeStart >= layer.startTime && rangeStart <= layer.startTime + layer.duration
          ? rangeStart - layer.startTime
          : 0;
      await seekVideoAndWait(vid, (layer.trimStart || 0) + localOffset);
    }
  }

  // Use manual frame pushing when available so every frame is crisp & constant-FPS
  const rawProbeStream = canvas.captureStream(0);
  const videoTrack = rawProbeStream.getVideoTracks()[0] as MediaStreamTrack & {
    requestFrame?: () => void;
  };
  const supportsManualFrame = typeof videoTrack?.requestFrame === "function";
  const canvasStream = supportsManualFrame ? rawProbeStream : canvas.captureStream(options.fps);

  let audioCtx: AudioContext | null = null;
  const audioSources: AudioBufferSourceNode[] = [];
  const shouldIncludeAudio = options.includeAudio !== false && !project.trackControls?.audioMuted;
  const activeAudioTracks = project.audioTracks.filter(
    (a) =>
      !a.muted &&
      a.volume > 0 &&
      isAudioLaneAudible(a.trackIndex, project.audioLaneStates, Boolean(project.trackControls?.audioMuted)) &&
      a.startTime + a.duration > rangeStart &&
      a.startTime < rangeEnd
  );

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
          meta.__trimStart = Math.max(0, (track.trimStart || 0) + (clipStart - track.startTime) * speed);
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
    (options.bitrateMbps ?? getDefaultBitrateMbps(options.resolution, options.speedPreset)) * 1_000_000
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
      if (audioCtx) audioCtx.close().catch(() => undefined);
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

  // Paint initial frame cleanly at rangeStart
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
  });
  if (supportsManualFrame) videoTrack.requestFrame?.();

  // Start MediaRecorder with regular flush intervals for smooth muxing
  recorder.start(options.speedPreset === "turbo" ? 400 : 200);

  let baseCtxTime = 0;
  if (audioCtx) {
    baseCtxTime = audioCtx.currentTime;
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

  // Track which video URLs were pre-seeked for upcoming clips
  const preseekedClipIds = new Set<string>();
  const syncActiveVideos = (t: number) => {
    const playingUrls = new Set<string>();

    for (const timing of timings) {
      const clip = timing.clip;
      if (clip.type !== "video") continue;
      const vid = cache.videos.get(clip.url);
      if (!vid || vid.readyState < 1) continue;

      const rate = Math.max(0.25, Math.min(4, clip.speed || 1));
      const active = t >= timing.startTime - 0.06 && t <= timing.endTime + 0.06;
      const approaching = t >= timing.startTime - 0.9 && t < timing.startTime - 0.06;

      if (active) {
        playingUrls.add(clip.url);
        const target =
          clip.trimStart +
          Math.max(0, Math.min(clip.duration, t - timing.startTime)) * rate;
        const clamped =
          Number.isFinite(vid.duration) && vid.duration > 0
            ? Math.max(0, Math.min(vid.duration - 0.01, target))
            : Math.max(0, target);

        // Only hard-seek on significant drift (never every frame!) so decoding stays fluid
        if (Math.abs(vid.currentTime - clamped) > 0.35 && !vid.seeking) {
          try {
            vid.currentTime = clamped;
          } catch {
            // ignore seek race
          }
        }
        tryPlayMuted(vid, rate);
      } else if (approaching && !preseekedClipIds.has(clip.id) && !playingUrls.has(clip.url)) {
        preseekedClipIds.add(clip.id);
        if (Math.abs(vid.currentTime - (clip.trimStart || 0)) > 0.12 && !vid.seeking) {
          try {
            vid.currentTime = Math.max(0, clip.trimStart || 0);
          } catch {
            // ignore
          }
        }
      }
    }

    // Sync video overlay / PiP layers smoothly during export too
    for (const layer of project.layers || []) {
      if (layer.type !== "video" || !layer.visible) continue;
      const vid = cache.videos.get(layer.url);
      if (!vid || vid.readyState < 1) continue;
      const active = t >= layer.startTime - 0.06 && t <= layer.startTime + layer.duration + 0.06;
      if (active) {
        playingUrls.add(layer.url);
        const target = layer.trimStart + Math.max(0, t - layer.startTime);
        if (Math.abs(vid.currentTime - target) > 0.35 && !vid.seeking) {
          try {
            vid.currentTime = Math.min(vid.duration || target, target);
          } catch {
            // ignore
          }
        }
        tryPlayMuted(vid, 1);
      }
    }

    // Pause idle videos to free hardware decoder bandwidth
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

  // Start initial active videos immediately at rangeStart
  syncActiveVideos(rangeStart);

  const startWallTime = performance.now();
  const frameIntervalSec = 1 / options.fps;
  let lastProgressReport = 0;
  let lastRenderedFrameIdx = -1;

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
      // Lock export clock to AudioContext when audio exists for rock-solid A/V sync
      const elapsedSec = audioCtx && audioCtx.state === "running"
        ? Math.max(0, audioCtx.currentTime - baseCtxTime)
        : (now - startWallTime) / 1000;
      const t = Math.min(rangeEnd, rangeStart + elapsedSec);
      const localElapsed = Math.min(exportDuration, elapsedSec);

      syncActiveVideos(t);

      const frameIdx = Math.floor(localElapsed / frameIntervalSec);
      if (frameIdx > lastRenderedFrameIdx || localElapsed >= exportDuration) {
        lastRenderedFrameIdx = frameIdx;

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
        });

        if (supportsManualFrame) {
          videoTrack.requestFrame?.();
        }
      }

      if (now - lastProgressReport > 110 || localElapsed >= exportDuration) {
        lastProgressReport = now;
        const pct = Math.min(99, Math.round((localElapsed / exportDuration) * 100));
        const etaSec = Math.max(0, Math.ceil(exportDuration - localElapsed));
        options.onProgress(pct, localElapsed, exportDuration, etaSec);
      }

      if (elapsedSec >= exportDuration + 0.06) {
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

  return finishedPromise;
}
