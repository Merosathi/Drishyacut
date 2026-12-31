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
import { buildAudioEffectChain } from "./audioEngine";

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
            { mimeType: "video/webm;codecs=vp8,opus", extension: "webm" },
            { mimeType: "video/webm;codecs=vp9,opus", extension: "webm" },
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
    "480p": 2.5,
    "720p": 5,
    "1080p": 10,
    "2k": 16,
    "4k": 28,
    source: 10,
    custom: 10,
  };
  const mult = speedPreset === "turbo" ? 0.72 : speedPreset === "quality" ? 1.4 : 1.0;
  return Number((baseMap[resolution] * mult).toFixed(1));
}

async function preloadProjectMedia(project: ProjectState) {
  const cache = createMediaCache();
  const preloadUrls: Array<{ url: string; type: "image" | "video" }> = [
    ...project.clips.map((c) => ({ url: c.url, type: c.type })),
    ...(project.layers || []).map((l) => ({ url: l.url, type: l.type })),
  ];

  await Promise.all(
    preloadUrls.map(async (item) => {
      if (item.type === "image") {
        await new Promise<void>((resolve) => {
          const img = getOrLoadImage(cache, item.url, () => resolve());
          if (img) resolve();
          else {
            const cached = cache.images.get(item.url);
            if (cached) {
              cached.addEventListener("error", () => resolve(), { once: true });
              setTimeout(resolve, 3500);
            } else resolve();
          }
        });
      } else {
        const vid = getOrLoadVideo(cache, item.url);
        if (vid.readyState < 2) {
          await new Promise<void>((resolve) => {
            vid.addEventListener("loadeddata", () => resolve(), { once: true });
            vid.addEventListener("error", () => resolve(), { once: true });
            setTimeout(resolve, 3500);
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
  const totalDuration = Math.max(
    1,
    computeTotalDuration(project.clips, project.texts, project.audioTracks)
  );
  const sampleRate = options.audioSampleRate ?? 48000;
  const channels = options.audioChannels ?? 2;
  const offlineLen = Math.ceil(totalDuration * sampleRate);
  const offlineCtx = new OfflineAudioContext(channels, offlineLen, sampleRate);

  const activeTracks = project.audioTracks.filter((a) => !a.muted && a.volume > 0);
  if (activeTracks.length === 0) {
    throw new Error("No active audio tracks found on timeline. Add or unmute audio before exporting WAV.");
  }

  options.onProgress(20, 0, totalDuration, 2);

  for (let i = 0; i < activeTracks.length; i++) {
    const track = activeTracks[i];
    try {
      const res = await fetch(track.url);
      const arr = await res.arrayBuffer();
      const decoded = await offlineCtx.decodeAudioData(arr.slice(0));
      const srcNode = offlineCtx.createBufferSource();
      srcNode.buffer = decoded;
      srcNode.playbackRate.value = track.speed || 1;

      const chain = buildAudioEffectChain(
        offlineCtx,
        track.effect || "none",
        track.effectIntensity ?? 65
      );
      const gain = offlineCtx.createGain();
      const vol = Math.max(0, Math.min(2.0, track.volume / 100));
      const startAt = Math.max(0, track.startTime);
      const dur = Math.max(0.05, track.duration);
      const fi = Math.max(0, Math.min(track.fadeIn || 0, dur * 0.8));
      const fo = Math.max(0, Math.min(track.fadeOut || 0, dur * 0.8));

      gain.gain.setValueAtTime(fi > 0.02 ? 0.0001 : vol, startAt);
      if (fi > 0.02) gain.gain.linearRampToValueAtTime(vol, startAt + fi);
      if (fo > 0.02) {
        gain.gain.setValueAtTime(vol, Math.max(startAt + fi, startAt + dur - fo));
        gain.gain.linearRampToValueAtTime(0.0001, startAt + dur);
      }

      srcNode.connect(chain.input);
      chain.output.connect(gain);
      gain.connect(offlineCtx.destination);
      srcNode.start(startAt, Math.max(0, track.trimStart || 0), dur);
    } catch {
      // skip invalid track gracefully
    }
    options.onProgress(20 + Math.round(((i + 1) / activeTracks.length) * 40), 0, totalDuration, 1);
  }

  const rendered = await offlineCtx.startRendering();
  options.onProgress(90, totalDuration, totalDuration, 0);
  const blob = encodeAudioBufferToWav(rendered, channels);
  options.onProgress(100, totalDuration, totalDuration, 0);

  return {
    blob,
    url: URL.createObjectURL(blob),
    mimeType: "audio/wav",
    extension: "wav",
    sizeBytes: blob.size,
    durationSec: totalDuration,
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
  const bufferA = document.createElement("canvas");
  bufferA.width = width;
  bufferA.height = height;
  const bufferB = document.createElement("canvas");
  bufferB.width = width;
  bufferB.height = height;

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
  const totalDuration = Math.max(baseDuration, maxLayerEnd);

  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
  if (!ctx) throw new Error("Unable to initialize export canvas.");

  const bufferA = document.createElement("canvas");
  bufferA.width = width;
  bufferA.height = height;
  const bufferB = document.createElement("canvas");
  bufferB.width = width;
  bufferB.height = height;

  const cache = await preloadProjectMedia(project);
  const canvasStream = canvas.captureStream(options.fps);

  let audioCtx: AudioContext | null = null;
  const audioSources: AudioBufferSourceNode[] = [];
  const shouldIncludeAudio = options.includeAudio !== false && !project.trackControls?.audioMuted;
  const activeAudioTracks = project.audioTracks.filter((a) => !a.muted && a.volume > 0);

  if (shouldIncludeAudio && activeAudioTracks.length > 0) {
    try {
      const AudioCtor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new AudioCtor({ sampleRate: options.audioSampleRate ?? 48000 });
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
            __fadeIn: number;
            __fadeOut: number;
            __volume: number;
            __gainNode: GainNode;
          };
          meta.__startTime = track.startTime;
          meta.__duration = track.duration;
          meta.__trimStart = track.trimStart || 0;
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
  });

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const renderStartWall = performance.now();
  const exportTexts = options.includeCaptions === false ? [] : project.texts;

  const finishedPromise = new Promise<ExportResult>((resolve, reject) => {
    recorder.onstop = () => {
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
        durationSec: totalDuration,
        width,
        height,
        renderSeconds,
        note,
      });
    };
    recorder.onerror = () => reject(new Error("Video encoding error."));
  });

  renderFrame({
    ctx,
    width,
    height,
    currentTime: 0,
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

  recorder.start(options.speedPreset === "turbo" ? 500 : 250);
  const timings = computeClipTimings(project.clips);
  const frameIntervalMs = 1000 / options.fps;
  let lastProgressReport = 0;

  if (audioCtx) {
    const baseCtxTime = audioCtx.currentTime;
    for (const srcNode of audioSources) {
      const meta = srcNode as unknown as {
        __startTime: number;
        __duration: number;
        __trimStart: number;
        __fadeIn: number;
        __fadeOut: number;
        __volume: number;
        __gainNode: GainNode;
      };
      const startAt = baseCtxTime + Math.max(0, meta.__startTime);
      const dur = Math.max(0.1, meta.__duration);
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
      srcNode.start(startAt, Math.max(0, meta.__trimStart), dur);
    }
  }

  const startWallTime = performance.now();

  await new Promise<void>((resolve) => {
    let nextFrameDeadline = startWallTime;
    let timerId = 0;

    const tick = () => {
      if (options.signal?.aborted) {
        if (recorder.state !== "inactive") recorder.stop();
        resolve();
        return;
      }

      const now = performance.now();
      const elapsedSec = (now - startWallTime) / 1000;
      const t = Math.min(totalDuration, elapsedSec);

      for (const timing of timings) {
        const clip = timing.clip;
        if (clip.type === "video") {
          const vid = cache.videos.get(clip.url);
          if (vid && vid.readyState >= 2 && t >= timing.startTime - 0.1 && t <= timing.endTime + 0.1) {
            const target =
              clip.trimStart +
              Math.max(0, Math.min(clip.duration, t - timing.startTime)) * clip.speed;
            if (Math.abs(vid.currentTime - target) > 0.22) {
              try {
                vid.currentTime = Math.min(vid.duration || target, target);
              } catch {
                // ignore seek error
              }
            }
          }
        }
      }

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

      if (now - lastProgressReport > 120 || t >= totalDuration) {
        lastProgressReport = now;
        const pct = Math.min(99, Math.round((t / totalDuration) * 100));
        const etaSec = Math.max(0, Math.ceil(totalDuration - t));
        options.onProgress(pct, t, totalDuration, etaSec);
      }

      if (elapsedSec >= totalDuration + 0.05) {
        options.onProgress(100, totalDuration, totalDuration, 0);
        if (recorder.state !== "inactive") recorder.stop();
        resolve();
        return;
      }

      nextFrameDeadline += frameIntervalMs;
      const delay = Math.max(4, nextFrameDeadline - performance.now());
      timerId = window.setTimeout(tick, delay);
    };

    timerId = window.setTimeout(tick, 0);

    if (options.signal) {
      options.signal.addEventListener(
        "abort",
        () => {
          clearTimeout(timerId);
          if (recorder.state !== "inactive") recorder.stop();
          resolve();
        },
        { once: true }
      );
    }
  });

  return finishedPromise;
}
