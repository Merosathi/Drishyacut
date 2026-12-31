import { ExportResolution, ExportSpeedPreset, ProjectState } from "../types/editor";
import { computeExportDimensions } from "../data/presets";
import { computeClipTimings, computeTotalDuration } from "../utils/time";
import {
  createMediaCache,
  getOrLoadImage,
  getOrLoadVideo,
  renderFrame,
} from "./canvasRenderer";
import { buildAudioEffectChain } from "./audioEngine";

export interface ExportOptions {
  resolution: ExportResolution;
  fps: 24 | 30 | 60;
  speedPreset: ExportSpeedPreset;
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
}

function getSupportedRecorderMime(speedPreset: ExportSpeedPreset): { mimeType: string; extension: string } {
  // VP8 encodes 2-3x faster than VP9 in Chromium browsers for Turbo mode
  const candidates: Array<{ mimeType: string; extension: string }> =
    speedPreset === "turbo"
      ? [
          { mimeType: "video/webm;codecs=vp8,opus", extension: "webm" },
          { mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", extension: "mp4" },
          { mimeType: "video/webm", extension: "webm" },
        ]
      : speedPreset === "quality"
      ? [
          { mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", extension: "mp4" },
          { mimeType: "video/webm;codecs=vp9,opus", extension: "webm" },
          { mimeType: "video/webm;codecs=vp8,opus", extension: "webm" },
          { mimeType: "video/webm", extension: "webm" },
        ]
      : [
          { mimeType: "video/mp4;codecs=avc1.42E01E,mp4a.40.2", extension: "mp4" },
          { mimeType: "video/webm;codecs=vp8,opus", extension: "webm" },
          { mimeType: "video/webm;codecs=vp9,opus", extension: "webm" },
          { mimeType: "video/webm", extension: "webm" },
        ];

  for (const c of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(c.mimeType)) {
      return c;
    }
  }
  return { mimeType: "video/webm", extension: "webm" };
}

function getVideoBitrate(resolution: ExportResolution, speedPreset: ExportSpeedPreset): number {
  const baseMap: Record<ExportResolution, number> = {
    "720p": 4_000_000,
    "1080p": 8_000_000,
    "2k": 14_000_000,
    "4k": 24_000_000,
    custom: 12_000_000,
  };
  const mult = speedPreset === "turbo" ? 0.72 : speedPreset === "quality" ? 1.35 : 1.0;
  return Math.round(baseMap[resolution] * mult);
}

export async function exportProjectToVideo(
  project: ProjectState,
  options: ExportOptions
): Promise<ExportResult> {
  const dims = computeExportDimensions(
    project.canvasWidth || 1920,
    project.canvasHeight || 1080,
    options.resolution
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

  const cache = createMediaCache();

  // Preload clip & overlay layer assets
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

  const canvasStream = canvas.captureStream(options.fps);
  let audioCtx: AudioContext | null = null;
  const audioSources: AudioBufferSourceNode[] = [];
  const activeAudioTracks = project.audioTracks.filter((a) => !a.muted && a.volume > 0);
  const hasLiveAudio = activeAudioTracks.length > 0;

  if (hasLiveAudio && !project.trackControls?.audioMuted) {
    try {
      const AudioCtor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioCtx = new AudioCtor();
      const dest = audioCtx.createMediaStreamDestination();

      for (const track of activeAudioTracks) {
        try {
          const res = await fetch(track.url);
          const arr = await res.arrayBuffer();
          const decoded = await audioCtx.decodeAudioData(arr);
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

  const { mimeType, extension } = getSupportedRecorderMime(options.speedPreset);
  const chunks: BlobPart[] = [];
  const recorder = new MediaRecorder(canvasStream, {
    mimeType,
    videoBitsPerSecond: getVideoBitrate(options.resolution, options.speedPreset),
  });

  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const renderStartWall = performance.now();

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
      });
    };
    recorder.onerror = () => reject(new Error("Video encoding error."));
  });

  // Render frame 0 before recording begins
  renderFrame({
    ctx,
    width,
    height,
    currentTime: 0,
    clips: project.clips,
    layers: project.layers || [],
    texts: project.texts,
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

  // Turbo fast capture uses optimized high-efficiency timer pacing without frame-by-frame audio drift
  const startWallTime = performance.now();

  await new Promise<void>((resolve) => {
    let nextFrameDeadline = startWallTime;
    let timerId = 0;

    const tick = () => {
      if (options.signal?.aborted) {
        recorder.stop();
        resolve();
        return;
      }

      const now = performance.now();
      const elapsedSec = (now - startWallTime) / 1000;
      const t = Math.min(totalDuration, elapsedSec);

      // Sync video elements only when needed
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
        texts: project.texts,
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
        recorder.stop();
        resolve();
        return;
      }

      nextFrameDeadline += frameIntervalMs;
      const delay = Math.max(4, nextFrameDeadline - performance.now());
      timerId = window.setTimeout(tick, delay);
    };

    timerId = window.setTimeout(tick, 0);

    if (options.signal) {
      options.signal.addEventListener("abort", () => {
        clearTimeout(timerId);
        if (recorder.state !== "inactive") recorder.stop();
        resolve();
      }, { once: true });
    }
  });

  return finishedPromise;
}
