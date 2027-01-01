import { AudioLibraryItem } from "../types/studio";

const WAV_CACHE = new Map<string, { url: string; waveform: number[]; waveformR: number[] }>();

function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrayBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) channels.push(buffer.getChannelData(c));

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let c = 0; c < numChannels; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      offset += 2;
    }
  }
  return new Blob([arrayBuffer], { type: "audio/wav" });
}

function extractStereoBins(buffer: AudioBuffer, bins = 240): { l: number[]; r: number[] } {
  const chL = buffer.getChannelData(0);
  const chR = buffer.numberOfChannels > 1 ? buffer.getChannelData(1) : chL;
  const blockSize = Math.max(1, Math.floor(chL.length / bins));
  const l: number[] = [];
  const r: number[] = [];
  let maxPeak = 0.01;

  for (let i = 0; i < bins; i++) {
    const start = i * blockSize;
    const end = Math.min(chL.length, start + blockSize);
    let pL = 0;
    let pR = 0;
    const step = Math.max(1, Math.floor((end - start) / 180));
    for (let j = start; j < end; j += step) {
      const aL = Math.abs(chL[j]);
      const aR = Math.abs(chR[j]);
      if (aL > pL) pL = aL;
      if (aR > pR) pR = aR;
    }
    l.push(pL);
    r.push(pR);
    if (pL > maxPeak) maxPeak = pL;
    if (pR > maxPeak) maxPeak = pR;
  }

  return {
    l: l.map((v) => Math.max(0.03, Math.min(1, v / maxPeak))),
    r: r.map((v) => Math.max(0.03, Math.min(1, v / maxPeak))),
  };
}

/**
 * Generates a real playable stereo WAV blob and 240-bin waveform offline
 * using Web Audio API synthesis (100% royalty-free, zero broken URLs).
 */
export async function synthesizeAudioLibraryItem(
  item: AudioLibraryItem
): Promise<{ url: string; waveform: number[]; waveformR: number[] }> {
  const cached = WAV_CACHE.get(item.id);
  if (cached) return cached;

  const sampleRate = 22050;
  const duration = Math.max(0.6, Math.min(20, item.duration));
  const totalSamples = Math.floor(sampleRate * duration);
  const ctx = new OfflineAudioContext(2, totalSamples, sampleRate);

  const master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);

  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = item.filterCutoff || 2200;
  filter.Q.value = 1.2;
  filter.connect(master);

  const f = item.baseFreq || 180;
  const bpm = item.bpm || 110;
  const beat = 60 / bpm;

  // Deterministic pseudo-random noise buffer
  const noiseBuf = ctx.createBuffer(2, totalSamples, sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = noiseBuf.getChannelData(c);
    let seed = 1337 + c * 97 + Math.round(f * 13);
    for (let i = 0; i < totalSamples; i++) {
      seed = (seed * 16807) % 2147483647;
      data[i] = (seed / 2147483647) * 2 - 1;
    }
  }

  const addTone = (
    freq: number,
    start: number,
    dur: number,
    vol: number,
    type: OscillatorType = "sine",
    panVal = 0,
    freqEnd?: number
  ) => {
    if (start >= duration) return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    const pan = ctx.createStereoPanner();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(25, freq), start);
    if (freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(25, freqEnd), start + Math.max(0.03, dur));
    }
    const end = Math.min(duration, start + dur);
    const atk = Math.min(0.025, (end - start) * 0.2);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.linearRampToValueAtTime(vol, start + atk);
    g.gain.exponentialRampToValueAtTime(0.0001, end);
    pan.pan.value = panVal;
    osc.connect(g);
    g.connect(pan);
    pan.connect(filter);
    osc.start(start);
    osc.stop(end + 0.02);
  };

  switch (item.synthPreset) {
    case "news-fanfare":
    case "breaking-pulse": {
      const notes = [1, 1.25, 1.5, 1.25, 1.125, 1.5, 2, 1.5];
      for (let t = 0, idx = 0; t < duration; t += beat / 2, idx++) {
        const mult = notes[idx % notes.length];
        addTone(f * mult, t, beat * 0.45, idx % 4 === 0 ? 0.34 : 0.18, "sawtooth", idx % 2 === 0 ? -0.35 : 0.35);
        if (idx % 2 === 0) addTone(f * 0.5, t, beat * 0.35, 0.35, "triangle", 0, f * 0.32);
      }
      break;
    }
    case "investigation-tick": {
      const scale = [1, 1.189, 1.335, 1.498];
      addTone(f * 0.5, 0, duration, 0.24, "triangle", -0.2);
      addTone(f * 0.75, 0, duration, 0.14, "sine", 0.2);
      for (let t = 0, i = 0; t < duration; t += beat / 2, i++) {
        addTone(1200 + (i % 2) * 380, t, 0.04, i % 2 === 0 ? 0.18 : 0.1, "square", i % 2 === 0 ? -0.45 : 0.45);
        if (i % 4 === 0) addTone(f * scale[(i / 4) % scale.length], t, beat * 1.4, 0.24, "sine", 0);
      }
      break;
    }
    case "suspense-drone":
    case "horror-sting": {
      addTone(f, 0, duration, 0.35, "sawtooth", -0.4, f * 1.04);
      addTone(f * 1.06, 0, duration, 0.3, "sawtooth", 0.4, f * 0.98);
      addTone(f * 0.5, 0, duration, 0.42, "sine", 0);
      if (item.synthPreset === "horror-sting") {
        addTone(f * 3.12, 0.02, Math.min(duration, 2.2), 0.28, "sawtooth", 0.3, f * 2.2);
      }
      break;
    }
    case "mystery-piano": {
      const melody = [1, 1.189, 1.498, 1.335, 1.122, 1.498, 1.782, 1.498];
      for (let t = 0, i = 0; t < duration; t += beat * 1.1, i++) {
        const n = melody[i % melody.length];
        addTone(f * n, t, beat * 1.9, 0.28, "triangle", (i % 2 === 0 ? -1 : 1) * 0.35);
        if (i % 2 === 0) addTone(f * 0.5, t, beat * 2.4, 0.22, "sine", 0);
      }
      break;
    }
    case "cinematic-rise": {
      addTone(f, 0, duration, 0.32, "sawtooth", -0.35, f * 3.2);
      addTone(f * 1.5, 0, duration, 0.25, "sawtooth", 0.35, f * 4.5);
      const ns = ctx.createBufferSource();
      ns.buffer = noiseBuf;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, 0);
      ng.gain.exponentialRampToValueAtTime(0.28, duration * 0.9);
      ng.gain.exponentialRampToValueAtTime(0.001, duration);
      ns.connect(ng);
      ng.connect(filter);
      ns.start(0);
      break;
    }
    case "heartbeat-pulse": {
      for (let t = 0; t < duration; t += beat) {
        addTone(f, t, 0.19, 0.65, "sine", 0, 32);
        addTone(f * 0.9, t + 0.22, 0.16, 0.42, "sine", 0, 28);
      }
      break;
    }
    case "action-drum": {
      for (let t = 0, i = 0; t < duration; t += beat / 2, i++) {
        if (i % 4 === 0 || i % 4 === 3) addTone(f * 1.8, t, 0.22, 0.58, "sine", 0, f * 0.45);
        if (i % 2 === 1) {
          addTone(f * 3.1, t, 0.08, 0.2, "triangle", i % 4 === 1 ? -0.3 : 0.3, f * 1.2);
        }
      }
      break;
    }
    case "tech-arp": {
      const arp = [1, 1.25, 1.5, 1.875, 2, 1.5];
      for (let t = 0, i = 0; t < duration; t += beat / 4, i++) {
        addTone(f * arp[i % arp.length], t, beat * 0.22, 0.2, "square", Math.sin(i * 0.7) * 0.5);
      }
      addTone(f * 0.5, 0, duration, 0.24, "triangle", 0);
      break;
    }
    case "rain-noise":
    case "wind-mountain": {
      const ns = ctx.createBufferSource();
      ns.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = item.synthPreset === "rain-noise" ? "bandpass" : "lowpass";
      bp.frequency.setValueAtTime(item.filterCutoff, 0);
      bp.Q.value = item.synthPreset === "rain-noise" ? 0.5 : 1.4;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.01, 0);
      ng.gain.linearRampToValueAtTime(0.38, Math.min(0.8, duration * 0.2));
      ng.gain.setValueAtTime(0.36, Math.max(0.2, duration - 0.8));
      ng.gain.linearRampToValueAtTime(0.001, duration);
      ns.connect(bp);
      bp.connect(ng);
      ng.connect(master);
      ns.start(0);
      break;
    }
    case "impact-boom": {
      addTone(f * 2.4, 0, duration, 0.8, "sine", 0, 28);
      addTone(f, 0, duration * 0.8, 0.35, "triangle", -0.2, 24);
      const ns = ctx.createBufferSource();
      ns.buffer = noiseBuf;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.32, 0);
      ng.gain.exponentialRampToValueAtTime(0.001, Math.min(duration, 0.7));
      ns.connect(ng);
      ng.connect(filter);
      ns.start(0);
      break;
    }
    case "whoosh-fast":
    case "whoosh-deep": {
      const ns = ctx.createBufferSource();
      ns.buffer = noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = 1.8;
      bp.frequency.setValueAtTime(160, 0);
      bp.frequency.exponentialRampToValueAtTime(item.filterCutoff, duration * 0.45);
      bp.frequency.exponentialRampToValueAtTime(140, duration);
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.001, 0);
      ng.gain.linearRampToValueAtTime(0.65, duration * 0.42);
      ng.gain.exponentialRampToValueAtTime(0.001, duration);
      ns.connect(bp);
      bp.connect(ng);
      ng.connect(master);
      ns.start(0);
      break;
    }
    case "camera-shutter":
    case "typewriter-tap": {
      const ns = ctx.createBufferSource();
      ns.buffer = noiseBuf;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.75, 0);
      ng.gain.exponentialRampToValueAtTime(0.001, 0.08);
      if (item.synthPreset === "camera-shutter") {
        ng.gain.setValueAtTime(0.55, 0.12);
        ng.gain.exponentialRampToValueAtTime(0.001, 0.22);
      }
      ns.connect(ng);
      ng.connect(filter);
      ns.start(0);
      break;
    }
    case "alert-ping": {
      addTone(f, 0, duration * 0.85, 0.42, "sine", 0);
      addTone(f * 1.5, 0.08, duration * 0.75, 0.28, "triangle", 0.25);
      break;
    }
    case "glitch-hit": {
      for (let t = 0, i = 0; t < duration; t += 0.08, i++) {
        addTone(f * (1 + ((i * 7) % 5) * 0.45), t, 0.06, 0.35, "sawtooth", i % 2 ? -0.6 : 0.6);
      }
      break;
    }
    default: {
      // doc-ambient, emotional-pad, corporate-warm
      const chord = [1, 1.25, 1.5, 1.875];
      chord.forEach((mult, idx) => {
        addTone(f * mult, 0, duration, 0.16, idx % 2 === 0 ? "sine" : "triangle", (idx - 1.5) * 0.35);
      });
      if (item.synthPreset === "corporate-warm") {
        for (let t = 0, i = 0; t < duration; t += beat, i++) {
          addTone(f * chord[i % chord.length] * 2, t, beat * 0.5, 0.16, "triangle", i % 2 ? 0.3 : -0.3);
        }
      }
      break;
    }
  }

  const rendered = await ctx.startRendering();
  const blob = audioBufferToWavBlob(rendered);
  const url = URL.createObjectURL(blob);
  const bins = extractStereoBins(rendered, 240);
  const entry = { url, waveform: bins.l, waveformR: bins.r };
  WAV_CACHE.set(item.id, entry);
  return entry;
}
