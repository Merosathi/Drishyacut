/**
 * Pure Web Audio buffer utilities used by both the Audition-style Audio Waveform Studio
 * and lossless WAV project export.
 */

export function encodeAudioBufferToWav(buffer: AudioBuffer, channelsOverride?: 1 | 2): Blob {
  const numChannels = Math.min(channelsOverride ?? buffer.numberOfChannels, 2);
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2; // 16-bit PCM
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  const chData: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    const srcCh = c < buffer.numberOfChannels ? c : 0;
    chData.push(buffer.getChannelData(srcCh));
  }

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      let s = chData[c][i];
      if (s > 1) s = 1;
      else if (s < -1) s = -1;
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: "audio/wav" });
}

export async function decodeUrlToAudioBuffer(url: string): Promise<AudioBuffer> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) throw new Error("Web Audio API not supported in this browser.");

  const res = await fetch(url);
  if (!res.ok) throw new Error("Failed to read audio source.");
  const arr = await res.arrayBuffer();
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arr.slice(0));
    return decoded;
  } finally {
    ctx.close().catch(() => undefined);
  }
}

export function extractStereoPeaks(
  buffer: AudioBuffer,
  bins = 280
): { left: number[]; right: number[] } {
  const length = buffer.length;
  const safeBins = Math.max(16, bins);
  const blockSize = Math.max(1, Math.floor(length / safeBins));
  const leftData = buffer.getChannelData(0);
  const rightData = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : leftData;

  const sampleChannel = (data: Float32Array): number[] => {
    const out: number[] = [];
    for (let i = 0; i < safeBins; i++) {
      const start = i * blockSize;
      const end = Math.min(length, start + blockSize);
      const stride = Math.max(1, Math.floor((end - start) / 140));
      let peak = 0;
      for (let j = start; j < end; j += stride) {
        const v = Math.abs(data[j]);
        if (v > peak) peak = v;
      }
      out.push(Math.max(0.015, Math.min(1, peak)));
    }
    return out;
  };

  return {
    left: sampleChannel(leftData),
    right: sampleChannel(rightData),
  };
}

function cloneAudioBuffer(ctx: AudioContext, src: AudioBuffer): AudioBuffer {
  const copy = ctx.createBuffer(src.numberOfChannels, src.length, src.sampleRate);
  for (let c = 0; c < src.numberOfChannels; c++) {
    copy.getChannelData(c).set(src.getChannelData(c));
  }
  return copy;
}

export function applyGainDbToRange(
  buffer: AudioBuffer,
  db: number,
  startSec: number,
  endSec: number
): AudioBuffer {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const out = cloneAudioBuffer(ctx, buffer);
    const mult = Math.pow(10, db / 20);
    const sIdx = Math.max(0, Math.floor(startSec * out.sampleRate));
    const eIdx = Math.min(out.length, Math.ceil(endSec * out.sampleRate));
    for (let c = 0; c < out.numberOfChannels; c++) {
      const d = out.getChannelData(c);
      for (let i = sIdx; i < eIdx; i++) {
        const v = d[i] * mult;
        d[i] = v > 1 ? 1 : v < -1 ? -1 : v;
      }
    }
    return out;
  } finally {
    ctx.close().catch(() => undefined);
  }
}

export function silenceRangeInBuffer(
  buffer: AudioBuffer,
  startSec: number,
  endSec: number
): AudioBuffer {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const out = cloneAudioBuffer(ctx, buffer);
    const sIdx = Math.max(0, Math.floor(startSec * out.sampleRate));
    const eIdx = Math.min(out.length, Math.ceil(endSec * out.sampleRate));
    for (let c = 0; c < out.numberOfChannels; c++) {
      const d = out.getChannelData(c);
      for (let i = sIdx; i < eIdx; i++) {
        d[i] = 0;
      }
    }
    return out;
  } finally {
    ctx.close().catch(() => undefined);
  }
}

export function deleteRangeFromBuffer(
  buffer: AudioBuffer,
  startSec: number,
  endSec: number
): AudioBuffer {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const sIdx = Math.max(0, Math.floor(startSec * buffer.sampleRate));
    const eIdx = Math.min(buffer.length, Math.ceil(endSec * buffer.sampleRate));
    const removed = Math.max(0, eIdx - sIdx);
    const newLen = Math.max(Math.floor(buffer.sampleRate * 0.2), buffer.length - removed);
    const out = ctx.createBuffer(buffer.numberOfChannels, newLen, buffer.sampleRate);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const src = buffer.getChannelData(c);
      const dst = out.getChannelData(c);
      dst.set(src.subarray(0, Math.min(sIdx, newLen)), 0);
      const tailLen = Math.min(buffer.length - eIdx, newLen - sIdx);
      if (tailLen > 0) {
        dst.set(src.subarray(eIdx, eIdx + tailLen), sIdx);
      }
    }
    return out;
  } finally {
    ctx.close().catch(() => undefined);
  }
}

export function cropBufferToRange(
  buffer: AudioBuffer,
  startSec: number,
  endSec: number
): AudioBuffer {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const sIdx = Math.max(0, Math.floor(startSec * buffer.sampleRate));
    const eIdx = Math.min(buffer.length, Math.ceil(endSec * buffer.sampleRate));
    const len = Math.max(Math.floor(buffer.sampleRate * 0.2), eIdx - sIdx);
    const out = ctx.createBuffer(buffer.numberOfChannels, len, buffer.sampleRate);
    for (let c = 0; c < buffer.numberOfChannels; c++) {
      const src = buffer.getChannelData(c);
      out.getChannelData(c).set(src.subarray(sIdx, Math.min(buffer.length, sIdx + len)));
    }
    return out;
  } finally {
    ctx.close().catch(() => undefined);
  }
}

export function fadeRangeInBuffer(
  buffer: AudioBuffer,
  startSec: number,
  endSec: number,
  direction: "in" | "out"
): AudioBuffer {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const out = cloneAudioBuffer(ctx, buffer);
    const sIdx = Math.max(0, Math.floor(startSec * out.sampleRate));
    const eIdx = Math.min(out.length, Math.ceil(endSec * out.sampleRate));
    const span = Math.max(1, eIdx - sIdx);
    for (let c = 0; c < out.numberOfChannels; c++) {
      const d = out.getChannelData(c);
      for (let i = 0; i < span; i++) {
        const p = i / span;
        const gain = direction === "in" ? Math.sin((p * Math.PI) / 2) : Math.cos((p * Math.PI) / 2);
        d[sIdx + i] *= gain;
      }
    }
    return out;
  } finally {
    ctx.close().catch(() => undefined);
  }
}

export function normalizeBuffer(buffer: AudioBuffer, targetDb = -1): AudioBuffer {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const out = cloneAudioBuffer(ctx, buffer);
    let maxPeak = 0;
    for (let c = 0; c < out.numberOfChannels; c++) {
      const d = out.getChannelData(c);
      for (let i = 0; i < d.length; i++) {
        const v = Math.abs(d[i]);
        if (v > maxPeak) maxPeak = v;
      }
    }
    if (maxPeak < 0.0001) return out;
    const targetLinear = Math.pow(10, targetDb / 20);
    const mult = targetLinear / maxPeak;
    for (let c = 0; c < out.numberOfChannels; c++) {
      const d = out.getChannelData(c);
      for (let i = 0; i < d.length; i++) {
        const v = d[i] * mult;
        d[i] = v > 1 ? 1 : v < -1 ? -1 : v;
      }
    }
    return out;
  } finally {
    ctx.close().catch(() => undefined);
  }
}

export function formatPreciseTime(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.floor((safe % 1) * 1000);
  return `${mins}:${String(secs).padStart(2, "0")}.${String(ms).padStart(3, "0")}`;
}
