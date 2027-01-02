import { ComputedClipTiming, TimelineClip, TextOverlay } from "../types/editor";

export function formatTimecode(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const hundredths = Math.floor((safe % 1) * 100);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}.${String(hundredths).padStart(2, "0")}`;
}

export function formatShortTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.floor((safe % 1) * 1000);
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

/**
 * Computes exact timeline placement of every clip.
 * Transitions between clip i and clip i+1 overlap smoothly across transition.duration.
 */
export function computeClipTimings(clips: TimelineClip[]): ComputedClipTiming[] {
  const timings: ComputedClipTiming[] = [];
  let cursor = 0;

  for (let i = 0; i < clips.length; i++) {
    const clip = clips[i];
    const hasExplicitStart =
      typeof clip.startTime === "number" && Number.isFinite(clip.startTime);
    const startTime = hasExplicitStart ? Math.max(0, clip.startTime!) : cursor;
    const endTime = startTime + Math.max(0.5, clip.duration);

    const hasNext = i < clips.length - 1;
    const nextClip = hasNext ? clips[i + 1] : null;
    const nextHasGap =
      Boolean(
        nextClip &&
          typeof nextClip.startTime === "number" &&
          Number.isFinite(nextClip.startTime) &&
          nextClip.startTime > endTime + 0.05
      );
    const rawTransDur =
      hasNext && !nextHasGap && clip.transitionOut.type !== "none"
        ? Math.max(0, clip.transitionOut.duration)
        : 0;
    const maxAllowed =
      hasNext && !nextHasGap
        ? Math.min(clip.duration * 0.45, clips[i + 1].duration * 0.45)
        : 0;
    const transitionOutDuration = Math.min(rawTransDur, maxAllowed);
    const transitionOutStart = endTime - transitionOutDuration;

    timings.push({
      clip,
      index: i,
      startTime,
      endTime,
      transitionOutDuration,
      transitionOutStart,
    });

    cursor = endTime - transitionOutDuration;
  }

  return timings;
}

export function computeTotalDuration(
  clips: TimelineClip[],
  texts: TextOverlay[],
  audioDurations: Array<{ startTime: number; duration: number }> = []
): number {
  const clipTimings = computeClipTimings(clips);
  const lastClipEnd = clipTimings.length > 0 ? clipTimings[clipTimings.length - 1].endTime : 0;
  const lastTextEnd = texts.reduce((m, t) => Math.max(m, t.startTime + t.duration), 0);
  const lastAudioEnd = audioDurations.reduce((m, a) => Math.max(m, a.startTime + a.duration), 0);
  return Math.max(1, lastClipEnd, lastTextEnd, lastAudioEnd);
}

export function buildSrtContent(texts: TextOverlay[]): string {
  const sorted = [...texts].sort((a, b) => a.startTime - b.startTime);
  return sorted
    .map((t, idx) => {
      const start = formatSrtTime(t.startTime);
      const end = formatSrtTime(t.startTime + t.duration);
      const line = t.subtitle ? `${t.text}\n${t.subtitle}` : t.text;
      return `${idx + 1}\n${start} --> ${end}\n${line}\n`;
    })
    .join("\n");
}

export function generateDeterministicWaveform(seedText: string, bars = 64): number[] {
  let hash = 2166136261;
  for (let i = 0; i < seedText.length; i++) {
    hash ^= seedText.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const result: number[] = [];
  for (let i = 0; i < bars; i++) {
    hash ^= hash << 13;
    hash ^= hash >>> 17;
    hash ^= hash << 5;
    const rand = Math.abs(hash % 100) / 100;
    const envelope = Math.sin((i / bars) * Math.PI) * 0.45 + 0.55;
    result.push(Math.max(0.14, Math.min(1, (0.25 + rand * 0.75) * envelope)));
  }
  return result;
}

export async function extractAudioWaveform(blobOrUrl: string | Blob, bars = 240): Promise<number[]> {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return generateDeterministicWaveform(typeof blobOrUrl === "string" ? blobOrUrl : "audio", bars);

    const arrayBuffer =
      typeof blobOrUrl === "string"
        ? await (await fetch(blobOrUrl)).arrayBuffer()
        : await blobOrUrl.arrayBuffer();

    const ctx = new AudioCtx();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channelData = audioBuffer.getChannelData(0);
    const blockSize = Math.max(1, Math.floor(channelData.length / bars));
    const peaks: number[] = [];

    for (let i = 0; i < bars; i++) {
      let peak = 0;
      const start = i * blockSize;
      const stride = Math.max(1, Math.floor(blockSize / 160));
      for (let j = 0; j < blockSize && start + j < channelData.length; j += stride) {
        const v = Math.abs(channelData[start + j]);
        if (v > peak) peak = v;
      }
      peaks.push(peak);
    }

    const maxPeak = Math.max(...peaks, 0.001);
    await ctx.close().catch(() => undefined);
    return peaks.map((p) => Math.max(0.03, Math.min(1, p / maxPeak)));
  } catch {
    return generateDeterministicWaveform(typeof blobOrUrl === "string" ? blobOrUrl : "fallback", bars);
  }
}

export async function extractAudioMetaStereo(
  blobOrUrl: string | Blob,
  bars = 240
): Promise<{ waveform: number[]; waveformR: number[]; duration: number }> {
  let ctx: AudioContext | null = null;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) {
      const fallback = generateDeterministicWaveform(typeof blobOrUrl === "string" ? blobOrUrl : "audio", bars);
      return { waveform: fallback, waveformR: fallback.slice(), duration: 0 };
    }

    const arrayBuffer =
      typeof blobOrUrl === "string"
        ? await (await fetch(blobOrUrl)).arrayBuffer()
        : await blobOrUrl.arrayBuffer();

    ctx = new AudioCtx();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const computeChannelPeaks = (channelData: Float32Array): number[] => {
      const blockSize = Math.max(1, Math.floor(channelData.length / bars));
      const peaks: number[] = [];
      for (let i = 0; i < bars; i++) {
        let sumSq = 0;
        let peak = 0;
        let count = 0;
        const start = i * blockSize;
        const stride = Math.max(1, Math.floor(blockSize / 160));
        for (let j = 0; j < blockSize && start + j < channelData.length; j += stride) {
          const v = Math.abs(channelData[start + j]);
          if (v > peak) peak = v;
          sumSq += v * v;
          count++;
        }
        const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
        // Blend RMS and peak for a smooth, musical silhouette
        peaks.push(rms * 0.65 + peak * 0.35);
      }
      const maxPeak = Math.max(...peaks, 0.0001);
      // Light 3-tap smoothing so waveforms look silky rather than jagged
      const norm = peaks.map((p) => Math.max(0.04, Math.min(1, p / maxPeak)));
      return norm.map((v, i) => {
        const prev = norm[Math.max(0, i - 1)];
        const next = norm[Math.min(norm.length - 1, i + 1)];
        return prev * 0.2 + v * 0.6 + next * 0.2;
      });
    };

    const left = computeChannelPeaks(audioBuffer.getChannelData(0));
    const right =
      audioBuffer.numberOfChannels > 1
        ? computeChannelPeaks(audioBuffer.getChannelData(1))
        : left.slice();

    return {
      waveform: left,
      waveformR: right,
      duration: Number.isFinite(audioBuffer.duration) ? audioBuffer.duration : 0,
    };
  } catch {
    const fallback = generateDeterministicWaveform(typeof blobOrUrl === "string" ? blobOrUrl : "fallback", bars);
    return { waveform: fallback, waveformR: fallback.slice(), duration: 0 };
  } finally {
    if (ctx) ctx.close().catch(() => undefined);
  }
}

export async function extractVideoAudioInfo(
  blobOrUrl: string | Blob,
  bars = 240
): Promise<{ hasAudio: boolean; waveform: number[]; waveformR: number[] }> {
  let ctx: AudioContext | null = null;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return { hasAudio: false, waveform: [], waveformR: [] };

    const arrayBuffer =
      typeof blobOrUrl === "string"
        ? await (await fetch(blobOrUrl)).arrayBuffer()
        : await blobOrUrl.arrayBuffer();

    ctx = new AudioCtx();
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    if (!audioBuffer || audioBuffer.numberOfChannels === 0 || audioBuffer.duration < 0.05) {
      return { hasAudio: false, waveform: [], waveformR: [] };
    }

    const computeChannelPeaks = (channelData: Float32Array): number[] => {
      const blockSize = Math.max(1, Math.floor(channelData.length / bars));
      const peaks: number[] = [];
      for (let i = 0; i < bars; i++) {
        let sumSq = 0;
        let peak = 0;
        let count = 0;
        const start = i * blockSize;
        const stride = Math.max(1, Math.floor(blockSize / 160));
        for (let j = 0; j < blockSize && start + j < channelData.length; j += stride) {
          const v = Math.abs(channelData[start + j]);
          if (v > peak) peak = v;
          sumSq += v * v;
          count++;
        }
        const rms = count > 0 ? Math.sqrt(sumSq / count) : 0;
        peaks.push(rms * 0.65 + peak * 0.35);
      }
      const maxPeak = Math.max(...peaks, 0.0001);
      const norm = peaks.map((p) => Math.max(0.04, Math.min(1, p / maxPeak)));
      return norm.map((v, i) => {
        const prev = norm[Math.max(0, i - 1)];
        const next = norm[Math.min(norm.length - 1, i + 1)];
        return prev * 0.2 + v * 0.6 + next * 0.2;
      });
    };

    const left = computeChannelPeaks(audioBuffer.getChannelData(0));
    const right =
      audioBuffer.numberOfChannels > 1
        ? computeChannelPeaks(audioBuffer.getChannelData(1))
        : left.slice();

    return { hasAudio: true, waveform: left, waveformR: right };
  } catch {
    return { hasAudio: false, waveform: [], waveformR: [] };
  } finally {
    if (ctx) ctx.close().catch(() => undefined);
  }
}

export function computeAudioFadeMultiplier(
  localTime: number,
  duration: number,
  fadeIn: number,
  fadeOut: number,
  curve: "linear" | "smooth" | "exponential" = "smooth"
): number {
  let m = 1;
  const fi = Math.max(0, Math.min(fadeIn, duration));
  const fo = Math.max(0, Math.min(fadeOut, duration));
  const shape = (p: number) => {
    const c = Math.max(0, Math.min(1, p));
    if (curve === "linear") return c;
    if (curve === "exponential") return c * c;
    return Math.sin((c * Math.PI) / 2); // equal-power smooth fade
  };
  if (fi > 0.01 && localTime < fi) {
    m = Math.min(m, shape(localTime / fi));
  }
  if (fo > 0.01 && localTime > duration - fo) {
    m = Math.min(m, shape((duration - localTime) / fo));
  }
  return Math.max(0, Math.min(1, m));
}

export function uid(prefix = "id"): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}
