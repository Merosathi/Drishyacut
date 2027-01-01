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

/**
 * Real 1-Click Audio Cleanup:
 * 1) DC offset removal
 * 2) 2-pole High-Pass filter (~88 Hz) to remove wind, AC hum & desk rumble
 * 3) Adaptive noise-floor downward expander (suppresses room hiss between words smoothly)
 * 4) Gentle room-echo tail damping (attenuates decaying boxy reflections right after loud peaks)
 * 5) Clean peak normalization to -1.2 dB
 */
export function cleanNoiseAndEchoBuffer(buffer: AudioBuffer, strength = 0.8): AudioBuffer {
  const amt = Math.max(0.2, Math.min(1, strength));
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const sr = buffer.sampleRate;
    const nCh = buffer.numberOfChannels;
    const len = buffer.length;
    const out = ctx.createBuffer(nCh, len, sr);

    // 1. Estimate global RMS noise floor from quietest 15% of 20ms frames
    const frameSize = Math.max(128, Math.floor(sr * 0.02));
    const numFrames = Math.max(1, Math.floor(len / frameSize));
    const monoFrameRms: number[] = new Array(numFrames);
    const ch0 = buffer.getChannelData(0);
    for (let f = 0; f < numFrames; f++) {
      let sum = 0;
      const base = f * frameSize;
      for (let i = 0; i < frameSize; i++) {
        const s = ch0[base + i];
        sum += s * s;
      }
      monoFrameRms[f] = Math.sqrt(sum / frameSize);
    }
    const sortedRms = [...monoFrameRms].sort((a, b) => a - b);
    const noiseFloor = sortedRms[Math.min(sortedRms.length - 1, Math.floor(sortedRms.length * 0.16))] || 0.002;
    const medianRms = sortedRms[Math.floor(sortedRms.length * 0.55)] || 0.04;
    const gateThreshold = Math.min(medianRms * 0.42, Math.max(0.004, noiseFloor * (1.7 + 1.8 * amt)));

    // 2. Compute smooth per-frame gain envelope (downward expander + gentle echo-tail damping)
    const frameGain = new Float32Array(numFrames);
    let peakEnv = 0;
    const decayPerFrame = Math.pow(0.42, 0.02); // ~180ms speech envelope memory
    for (let f = 0; f < numFrames; f++) {
      const rms = monoFrameRms[f];
      let g = 1.0;

      // Soft downward expansion below noise threshold
      if (rms < gateThreshold) {
        const ratio = Math.max(0, rms / Math.max(0.0001, gateThreshold));
        const floor = 0.08 + 0.25 * (1 - amt);
        g *= Math.max(floor, Math.pow(ratio, 1.5 + 1.1 * amt));
      }

      // Gentle echo-tail suppressor: dampens soft decaying tails right after loud transients
      if (rms > peakEnv) {
        peakEnv = rms;
      } else {
        peakEnv = Math.max(rms, peakEnv * decayPerFrame);
        if (rms < peakEnv * 0.34 && rms < gateThreshold * 2.1) {
          g *= 1 - 0.36 * amt;
        }
      }
      frameGain[f] = g;
    }

    // Smooth gain curve to prevent clicking/pumping
    const smoothedGain = new Float32Array(numFrames);
    let cur = frameGain[0] ?? 1;
    for (let f = 0; f < numFrames; f++) {
      const target = frameGain[f];
      const coeff = target > cur ? 0.55 : 0.22; // fast open, smooth close
      cur += (target - cur) * coeff;
      smoothedGain[f] = cur;
    }

    // High-pass coefficients (~88 Hz 1-pole cascade)
    const fc = 82 + 26 * amt;
    const rc = 1 / (2 * Math.PI * fc);
    const dt = 1 / sr;
    const hpAlpha = rc / (rc + dt);

    // Subtle de-hiss low-pass smoothing (~9.5 kHz)
    const lpFc = 11500 - 3000 * amt;
    const lpRc = 1 / (2 * Math.PI * lpFc);
    const lpAlpha = dt / (lpRc + dt);

    let maxPeak = 0;
    for (let c = 0; c < nCh; c++) {
      const src = buffer.getChannelData(c);
      const dst = out.getChannelData(c);

      // Compute DC offset
      let mean = 0;
      const step = Math.max(1, Math.floor(len / 50000));
      let count = 0;
      for (let i = 0; i < len; i += step) {
        mean += src[i];
        count++;
      }
      mean /= Math.max(1, count);

      let prevIn = 0;
      let prevHp = 0;
      let prevLp = 0;

      for (let i = 0; i < len; i++) {
        const x = src[i] - mean;
        // 1st-order HPF
        const hp = hpAlpha * (prevHp + x - prevIn);
        prevIn = x;
        prevHp = hp;
        // Gentle de-hiss LPF
        const lp = prevLp + lpAlpha * (hp - prevLp);
        prevLp = lp;

        // Interpolated frame gain
        const fPos = i / frameSize;
        const f0 = Math.min(numFrames - 1, Math.floor(fPos));
        const f1 = Math.min(numFrames - 1, f0 + 1);
        const frac = fPos - f0;
        const g = smoothedGain[f0] * (1 - frac) + smoothedGain[f1] * frac;

        const y = lp * g;
        dst[i] = y;
        const av = Math.abs(y);
        if (av > maxPeak) maxPeak = av;
      }
    }

    // Normalize cleanly to -1.2 dB so dialogue sounds balanced and broadcast-ready
    if (maxPeak > 0.0005) {
      const targetLin = Math.pow(10, -1.2 / 20);
      const norm = Math.min(4.0, targetLin / maxPeak);
      for (let c = 0; c < nCh; c++) {
        const d = out.getChannelData(c);
        for (let i = 0; i < len; i++) {
          const v = d[i] * norm;
          d[i] = v > 1 ? 1 : v < -1 ? -1 : v;
        }
      }
    }

    return out;
  } finally {
    ctx.close().catch(() => undefined);
  }
}

/**
 * Offline Podcast mastering using Web Audio OfflineAudioContext.
 */
export async function applyPodcastChainToBuffer(
  buffer: AudioBuffer,
  mode: "studio" | "warm" | "crisp" = "studio"
): Promise<AudioBuffer> {
  const offline = new OfflineAudioContext(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
  const src = offline.createBufferSource();
  src.buffer = buffer;

  const hp = offline.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.value = mode === "warm" ? 72 : mode === "crisp" ? 105 : 84;

  const chest = offline.createBiquadFilter();
  chest.type = mode === "warm" ? "lowshelf" : "peaking";
  chest.frequency.value = mode === "warm" ? 170 : 145;
  chest.Q.value = 0.9;
  chest.gain.value = mode === "warm" ? 5.2 : mode === "crisp" ? 1.5 : 3.8;

  const mudCut = offline.createBiquadFilter();
  mudCut.type = "peaking";
  mudCut.frequency.value = 360;
  mudCut.Q.value = 1.4;
  mudCut.gain.value = -3.8;

  const presence = offline.createBiquadFilter();
  presence.type = "peaking";
  presence.frequency.value = mode === "crisp" ? 2900 : 3250;
  presence.Q.value = 1.05;
  presence.gain.value = mode === "crisp" ? 4.8 : mode === "warm" ? 1.6 : 3.8;

  const air = offline.createBiquadFilter();
  air.type = mode === "warm" ? "lowpass" : "highshelf";
  air.frequency.value = mode === "warm" ? 8800 : 7800;
  air.gain.value = mode === "crisp" ? 3.2 : 2.2;

  const comp = offline.createDynamicsCompressor();
  comp.threshold.value = -23;
  comp.knee.value = 14;
  comp.ratio.value = mode === "crisp" ? 4.6 : 4.0;
  comp.attack.value = 0.005;
  comp.release.value = 0.11;

  const limiter = offline.createDynamicsCompressor();
  limiter.threshold.value = -1.8;
  limiter.knee.value = 2;
  limiter.ratio.value = 16;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.06;

  src.connect(hp);
  hp.connect(chest);
  chest.connect(mudCut);
  mudCut.connect(presence);
  presence.connect(air);
  air.connect(comp);
  comp.connect(limiter);
  limiter.connect(offline.destination);
  src.start(0);

  const rendered = await offline.startRendering();
  return normalizeBuffer(rendered, -1.0);
}

/** Fast in-place iterative Radix-2 Cooley-Tukey FFT */
function fftInPlace(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      const tr = re[i];
      re[i] = re[j];
      re[j] = tr;
      const ti = im[i];
      im[i] = im[j];
      im[j] = ti;
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wlenR = Math.cos(ang);
    const wlenI = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let wr = 1;
      let wi = 0;
      const half = len >> 1;
      for (let j = 0; j < half; j++) {
        const uR = re[i + j];
        const uI = im[i + j];
        const vR = re[i + j + half] * wr - im[i + j + half] * wi;
        const vI = re[i + j + half] * wi + im[i + j + half] * wr;
        re[i + j] = uR + vR;
        im[i + j] = uI + vI;
        re[i + j + half] = uR - vR;
        im[i + j + half] = uI - vI;
        const nextWr = wr * wlenR - wi * wlenI;
        wi = wr * wlenI + wi * wlenR;
        wr = nextWr;
      }
    }
  }
}

export interface SpectralData {
  columns: number;
  rows: number;
  /** Flattened magnitude array [col * rows + row], row 0 = lowest pitch (~60 Hz), row rows-1 = highest (~10 kHz), normalized 0..1 */
  bins: Float32Array;
  /** Dominant pitch contour per column (0..1 mapped logarithmically to 60 Hz..10 kHz, or -1 if silence) */
  pitchContour: Float32Array;
  sampleRate: number;
  duration: number;
}

/**
 * Computes an Adobe Audition 1.5 style log-frequency spectrogram and dominant pitch contour
 * directly from an AudioBuffer using a fast Hann-windowed Radix-2 FFT.
 */
export function extractSpectralData(
  buffer: AudioBuffer,
  columns = 180,
  rows = 40
): SpectralData {
  const sr = buffer.sampleRate;
  const ch0 = buffer.getChannelData(0);
  const ch1 = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : null;
  const len = ch0.length;

  const fftSize = 512;
  const halfFft = fftSize >> 1;
  const windowFn = new Float32Array(fftSize);
  for (let i = 0; i < fftSize; i++) {
    windowFn[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (fftSize - 1)));
  }

  const minFreq = 65;
  const maxFreq = Math.min(10500, sr * 0.45);
  const logMin = Math.log(minFreq);
  const logMax = Math.log(maxFreq);

  // Precompute FFT bin ranges for each log-spaced pitch row
  const rowBinStart = new Int32Array(rows);
  const rowBinEnd = new Int32Array(rows);
  for (let r = 0; r < rows; r++) {
    const f0 = Math.exp(logMin + (r / rows) * (logMax - logMin));
    const f1 = Math.exp(logMin + ((r + 1) / rows) * (logMax - logMin));
    const b0 = Math.max(1, Math.min(halfFft - 1, Math.floor((f0 * fftSize) / sr)));
    const b1 = Math.max(b0 + 1, Math.min(halfFft, Math.ceil((f1 * fftSize) / sr)));
    rowBinStart[r] = b0;
    rowBinEnd[r] = b1;
  }

  const bins = new Float32Array(columns * rows);
  const pitchContour = new Float32Array(columns);
  const re = new Float32Array(fftSize);
  const im = new Float32Array(fftSize);
  const mags = new Float32Array(halfFft);

  for (let c = 0; c < columns; c++) {
    const centerSample = Math.floor(((c + 0.5) / columns) * len);
    const startSample = Math.max(0, Math.min(Math.max(0, len - fftSize), centerSample - halfFft));

    let energy = 0;
    for (let i = 0; i < fftSize; i++) {
      const idx = startSample + i;
      const sample =
        idx < len ? (ch1 ? (ch0[idx] + ch1[idx]) * 0.5 : ch0[idx]) : 0;
      const w = sample * windowFn[i];
      re[i] = w;
      im[i] = 0;
      energy += w * w;
    }

    fftInPlace(re, im);

    for (let b = 1; b < halfFft; b++) {
      mags[b] = Math.hypot(re[b], im[b]) / (fftSize * 0.25);
    }

    let bestRow = -1;
    let bestMag = 0.04;
    const baseOffset = c * rows;
    for (let r = 0; r < rows; r++) {
      let peak = 0;
      const b0 = rowBinStart[r];
      const b1 = rowBinEnd[r];
      for (let b = b0; b < b1; b++) {
        if (mags[b] > peak) peak = mags[b];
      }
      // Convert to compressed dB heat value (0..1) like Audition 1.5 spectral scale
      const db = peak <= 0.00015 ? -76 : Math.max(-76, Math.min(0, 20 * Math.log10(peak)));
      const norm = Math.max(0, Math.min(1, (db + 66) / 60));
      bins[baseOffset + r] = norm;
      // Track dominant speech/instrument pitch row (focus ~85 Hz - 3.6 kHz)
      if (r >= 2 && r <= Math.floor(rows * 0.78) && peak > bestMag) {
        bestMag = peak;
        bestRow = r;
      }
    }

    pitchContour[c] = energy > 0.015 && bestRow >= 0 ? (bestRow + 0.5) / rows : -1;
  }

  return {
    columns,
    rows,
    bins,
    pitchContour,
    sampleRate: sr,
    duration: buffer.duration,
  };
}

const spectralCache = new Map<string, SpectralData>();
const spectralInflight = new Map<string, Promise<SpectralData | null>>();

export function getCachedSpectral(url: string): SpectralData | undefined {
  return spectralCache.get(url);
}

export function loadSpectralForUrl(url: string): Promise<SpectralData | null> {
  if (!url) return Promise.resolve(null);
  const existing = spectralCache.get(url);
  if (existing) return Promise.resolve(existing);
  const pending = spectralInflight.get(url);
  if (pending) return pending;

  const task = decodeUrlToAudioBuffer(url)
    .then((buf) => {
      const cols = Math.min(260, Math.max(120, Math.round(buf.duration * 14)));
      const data = extractSpectralData(buf, cols, 40);
      spectralCache.set(url, data);
      return data;
    })
    .catch(() => null)
    .finally(() => {
      spectralInflight.delete(url);
    });

  spectralInflight.set(url, task);
  return task;
}

export interface StereoWaveformPCM {
  left: Float32Array;
  right: Float32Array;
  sampleRate: number;
  duration: number;
}

const pcmCache = new Map<string, StereoWaveformPCM>();
const pcmInflight = new Map<string, Promise<StereoWaveformPCM | null>>();

export function getCachedStereoPCM(url: string): StereoWaveformPCM | undefined {
  return pcmCache.get(url);
}

export function loadStereoPCMForUrl(url: string): Promise<StereoWaveformPCM | null> {
  if (!url) return Promise.resolve(null);
  const existing = pcmCache.get(url);
  if (existing) return Promise.resolve(existing);
  const pending = pcmInflight.get(url);
  if (pending) return pending;

  const task = decodeUrlToAudioBuffer(url)
    .then((buf) => {
      const left = new Float32Array(buf.getChannelData(0));
      const right =
        buf.numberOfChannels > 1 ? new Float32Array(buf.getChannelData(1)) : left;
      const entry: StereoWaveformPCM = {
        left,
        right,
        sampleRate: buf.sampleRate,
        duration: buf.duration,
      };
      // Keep cache bounded so long sessions stay memory-safe
      if (pcmCache.size >= 12) {
        const oldestKey = pcmCache.keys().next().value;
        if (oldestKey) pcmCache.delete(oldestKey);
      }
      pcmCache.set(url, entry);
      return entry;
    })
    .catch(() => null)
    .finally(() => {
      pcmInflight.delete(url);
    });

  pcmInflight.set(url, task);
  return task;
}

