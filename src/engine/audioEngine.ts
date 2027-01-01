import { AudioEffectId, AudioLaneState, AudioTrackItem } from "../types/editor";
import { computeAudioFadeMultiplier } from "../utils/time";

export function isAudioLaneAudible(
  trackIndex: number | undefined,
  laneStates: AudioLaneState[] | undefined,
  globalMuted: boolean
): boolean {
  if (globalMuted) return false;
  if (!laneStates || laneStates.length === 0) return true;
  const idx = Math.max(0, trackIndex ?? 0);
  const anySolo = laneStates.some((l) => Boolean(l?.solo));
  const lane = laneStates[idx];
  if (lane?.muted) return false;
  if (anySolo && !lane?.solo) return false;
  return true;
}

function createImpulseBuffer(ctx: BaseAudioContext, seconds = 1.6, decay = 2.6): AudioBuffer {
  const rate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(rate * seconds));
  const buffer = ctx.createBuffer(2, length, rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return buffer;
}

/**
 * Shared DSP effect chain builder used by BOTH live preview and video export.
 * Returns `{ input, output }` audio nodes to insert between source and track gain.
 */
export function buildAudioEffectChain(
  ctx: BaseAudioContext,
  effect: AudioEffectId = "none",
  intensity = 65
): { input: AudioNode; output: AudioNode } {
  const amt = Math.max(0, Math.min(1, intensity / 100));
  const input = ctx.createGain();
  const output = ctx.createGain();

  if (!effect || effect === "none" || amt === 0) {
    input.connect(output);
    return { input, output };
  }

  switch (effect) {
    case "clean-all": {
      // 1-Click Clean: Rumble/hum HPF -> room-echo mud scoop -> hiss tamer -> vocal presence -> gentle leveling
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 85 + 35 * amt;
      hp.Q.value = 0.72;

      const humNotch = ctx.createBiquadFilter();
      humNotch.type = "notch";
      humNotch.frequency.value = 60;
      humNotch.Q.value = 6;

      const echoScoop1 = ctx.createBiquadFilter();
      echoScoop1.type = "peaking";
      echoScoop1.frequency.value = 310;
      echoScoop1.Q.value = 1.4;
      echoScoop1.gain.value = -4.5 * amt;

      const echoScoop2 = ctx.createBiquadFilter();
      echoScoop2.type = "peaking";
      echoScoop2.frequency.value = 680;
      echoScoop2.Q.value = 1.8;
      echoScoop2.gain.value = -2.8 * amt;

      const presence = ctx.createBiquadFilter();
      presence.type = "peaking";
      presence.frequency.value = 3100;
      presence.Q.value = 1.05;
      presence.gain.value = 3.8 * amt;

      const deHiss = ctx.createBiquadFilter();
      deHiss.type = "lowpass";
      deHiss.frequency.value = 10500 - 3200 * amt;
      deHiss.Q.value = 0.5;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -22 - 4 * amt;
      comp.knee.value = 18;
      comp.ratio.value = 3.2;
      comp.attack.value = 0.008;
      comp.release.value = 0.12;

      const makeup = ctx.createGain();
      makeup.gain.value = 1 + 0.18 * amt;

      input.connect(hp);
      hp.connect(humNotch);
      humNotch.connect(echoScoop1);
      echoScoop1.connect(echoScoop2);
      echoScoop2.connect(presence);
      presence.connect(deHiss);
      deHiss.connect(comp);
      comp.connect(makeup);
      makeup.connect(output);
      break;
    }

    case "de-noise": {
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 80 + 45 * amt;
      hp.Q.value = 0.7;

      const humNotch = ctx.createBiquadFilter();
      humNotch.type = "notch";
      humNotch.frequency.value = 50;
      humNotch.Q.value = 7;

      const hissShelf = ctx.createBiquadFilter();
      hissShelf.type = "highshelf";
      hissShelf.frequency.value = 6200;
      hissShelf.gain.value = -7.5 * amt;

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 11000 - 4200 * amt;

      input.connect(hp);
      hp.connect(humNotch);
      humNotch.connect(hissShelf);
      hissShelf.connect(lp);
      lp.connect(output);
      break;
    }

    case "de-echo": {
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 90;

      const box1 = ctx.createBiquadFilter();
      box1.type = "peaking";
      box1.frequency.value = 260;
      box1.Q.value = 1.6;
      box1.gain.value = -5.5 * amt;

      const box2 = ctx.createBiquadFilter();
      box2.type = "peaking";
      box2.frequency.value = 560;
      box2.Q.value = 2.0;
      box2.gain.value = -4.2 * amt;

      const box3 = ctx.createBiquadFilter();
      box3.type = "peaking";
      box3.frequency.value = 1050;
      box3.Q.value = 2.2;
      box3.gain.value = -2.6 * amt;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -24;
      comp.knee.value = 12;
      comp.ratio.value = 2.8 + 1.8 * amt;
      comp.attack.value = 0.004;
      comp.release.value = 0.075;

      const makeup = ctx.createGain();
      makeup.gain.value = 1 + 0.14 * amt;

      input.connect(hp);
      hp.connect(box1);
      box1.connect(box2);
      box2.connect(box3);
      box3.connect(comp);
      comp.connect(makeup);
      makeup.connect(output);
      break;
    }

    case "voice-isolate": {
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 140 + 50 * amt;
      hp.Q.value = 0.85;

      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 5800 - 1400 * amt;
      lp.Q.value = 0.75;

      const formant = ctx.createBiquadFilter();
      formant.type = "peaking";
      formant.frequency.value = 2400;
      formant.Q.value = 1.0;
      formant.gain.value = 5.0 * amt;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -24;
      comp.ratio.value = 4.0;
      comp.attack.value = 0.006;
      comp.release.value = 0.1;

      const makeup = ctx.createGain();
      makeup.gain.value = 1 + 0.2 * amt;

      input.connect(hp);
      hp.connect(lp);
      lp.connect(formant);
      formant.connect(comp);
      comp.connect(makeup);
      makeup.connect(output);
      break;
    }

    case "podcast-studio": {
      // Broadcast radio podcast chain (like Shure SM7B / Audition Podcast preset)
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 82;
      hp.Q.value = 0.75;

      const warmth = ctx.createBiquadFilter();
      warmth.type = "peaking";
      warmth.frequency.value = 145;
      warmth.Q.value = 0.9;
      warmth.gain.value = 4.2 * amt;

      const mudCut = ctx.createBiquadFilter();
      mudCut.type = "peaking";
      mudCut.frequency.value = 370;
      mudCut.Q.value = 1.4;
      mudCut.gain.value = -4.0 * amt;

      const presence = ctx.createBiquadFilter();
      presence.type = "peaking";
      presence.frequency.value = 3300;
      presence.Q.value = 1.0;
      presence.gain.value = 4.2 * amt;

      const air = ctx.createBiquadFilter();
      air.type = "highshelf";
      air.frequency.value = 8200;
      air.gain.value = 2.8 * amt;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -23;
      comp.knee.value = 14;
      comp.ratio.value = 4.2;
      comp.attack.value = 0.005;
      comp.release.value = 0.11;

      const limiter = ctx.createDynamicsCompressor();
      limiter.threshold.value = -2.5;
      limiter.knee.value = 3;
      limiter.ratio.value = 16;
      limiter.attack.value = 0.001;
      limiter.release.value = 0.06;

      const makeup = ctx.createGain();
      makeup.gain.value = 1 + 0.28 * amt;

      input.connect(hp);
      hp.connect(warmth);
      warmth.connect(mudCut);
      mudCut.connect(presence);
      presence.connect(air);
      air.connect(comp);
      comp.connect(makeup);
      makeup.connect(limiter);
      limiter.connect(output);
      break;
    }

    case "podcast-warm": {
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 70;

      const lowChest = ctx.createBiquadFilter();
      lowChest.type = "lowshelf";
      lowChest.frequency.value = 175;
      lowChest.gain.value = 6.2 * amt;

      const mud = ctx.createBiquadFilter();
      mud.type = "peaking";
      mud.frequency.value = 420;
      mud.Q.value = 1.3;
      mud.gain.value = -3.2 * amt;

      const silk = ctx.createBiquadFilter();
      silk.type = "lowpass";
      silk.frequency.value = 9200 - 2400 * amt;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -22;
      comp.knee.value = 16;
      comp.ratio.value = 3.8;
      comp.attack.value = 0.008;
      comp.release.value = 0.14;

      const makeup = ctx.createGain();
      makeup.gain.value = 1 + 0.22 * amt;

      input.connect(hp);
      hp.connect(lowChest);
      lowChest.connect(mud);
      mud.connect(silk);
      silk.connect(comp);
      comp.connect(makeup);
      makeup.connect(output);
      break;
    }

    case "podcast-crisp": {
      // News anchor / documentary voice clarity
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 105;

      const mud = ctx.createBiquadFilter();
      mud.type = "peaking";
      mud.frequency.value = 310;
      mud.Q.value = 1.5;
      mud.gain.value = -3.8 * amt;

      const clarity = ctx.createBiquadFilter();
      clarity.type = "peaking";
      clarity.frequency.value = 2850;
      clarity.Q.value = 1.1;
      clarity.gain.value = 5.4 * amt;

      const air = ctx.createBiquadFilter();
      air.type = "highshelf";
      air.frequency.value = 6800;
      air.gain.value = 3.8 * amt;

      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -21;
      comp.ratio.value = 4.5;
      comp.attack.value = 0.004;
      comp.release.value = 0.095;

      const makeup = ctx.createGain();
      makeup.gain.value = 1 + 0.24 * amt;

      input.connect(hp);
      hp.connect(mud);
      mud.connect(clarity);
      clarity.connect(air);
      air.connect(comp);
      comp.connect(makeup);
      makeup.connect(output);
      break;
    }

    case "bass-boost": {
      const shelf = ctx.createBiquadFilter();
      shelf.type = "lowshelf";
      shelf.frequency.value = 180;
      shelf.gain.value = 12 * amt;
      input.connect(shelf);
      shelf.connect(output);
      break;
    }

    case "vocal-clarity": {
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 95;
      const mid = ctx.createBiquadFilter();
      mid.type = "peaking";
      mid.frequency.value = 2600;
      mid.Q.value = 1.1;
      mid.gain.value = 8 * amt;
      const air = ctx.createBiquadFilter();
      air.type = "highshelf";
      air.frequency.value = 6500;
      air.gain.value = 3.5 * amt;
      input.connect(hp);
      hp.connect(mid);
      mid.connect(air);
      air.connect(output);
      break;
    }

    case "bright-treble": {
      const shelf = ctx.createBiquadFilter();
      shelf.type = "highshelf";
      shelf.frequency.value = 3800;
      shelf.gain.value = 11 * amt;
      input.connect(shelf);
      shelf.connect(output);
      break;
    }

    case "warm-radio": {
      const low = ctx.createBiquadFilter();
      low.type = "lowshelf";
      low.frequency.value = 220;
      low.gain.value = 5.5 * amt;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 8500 - 3000 * amt;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -20;
      comp.ratio.value = 3.5;
      input.connect(low);
      low.connect(lp);
      lp.connect(comp);
      comp.connect(output);
      break;
    }

    case "telephone": {
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1400;
      bp.Q.value = 1.2 + amt * 1.4;
      const dry = ctx.createGain();
      dry.gain.value = 1 - amt * 0.85;
      const wet = ctx.createGain();
      wet.gain.value = amt * 1.4;
      input.connect(dry);
      dry.connect(output);
      input.connect(bp);
      bp.connect(wet);
      wet.connect(output);
      break;
    }

    case "echo": {
      const dry = ctx.createGain();
      dry.gain.value = 1.0;
      const delay = ctx.createDelay(1.0);
      delay.delayTime.value = 0.24;
      const feedback = ctx.createGain();
      feedback.gain.value = 0.22 + amt * 0.34;
      const wet = ctx.createGain();
      wet.gain.value = amt * 0.55;
      const tone = ctx.createBiquadFilter();
      tone.type = "lowpass";
      tone.frequency.value = 3600;

      input.connect(dry);
      dry.connect(output);

      input.connect(delay);
      delay.connect(tone);
      tone.connect(wet);
      wet.connect(output);
      tone.connect(feedback);
      feedback.connect(delay);
      break;
    }

    case "reverb": {
      const dry = ctx.createGain();
      dry.gain.value = 1.0 - amt * 0.22;
      const convolver = ctx.createConvolver();
      convolver.buffer = createImpulseBuffer(ctx, 1.5, 2.5);
      const wet = ctx.createGain();
      wet.gain.value = amt * 0.52;

      input.connect(dry);
      dry.connect(output);
      input.connect(convolver);
      convolver.connect(wet);
      wet.connect(output);
      break;
    }

    default:
      input.connect(output);
      break;
  }

  return { input, output };
}

interface TrackNodeEntry {
  url: string;
  el: HTMLAudioElement;
  source: MediaElementAudioSourceNode | null;
  effectKey: string;
  effectIn: AudioNode | null;
  effectOut: AudioNode | null;
  gain: GainNode | null;
}

/**
 * Reliable Web Audio playback controller for timeline audio tracks.
 * Supports 0-200% gain boost, real-time fade in/out transitions, and live DSP effects.
 */
export class LiveAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private analyserL: AnalyserNode | null = null;
  private analyserR: AnalyserNode | null = null;
  private meterBufL: Uint8Array<ArrayBuffer> | null = null;
  private meterBufR: Uint8Array<ArrayBuffer> | null = null;
  private tracks = new Map<string, TrackNodeEntry>();

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      const ctx = new AudioCtor();
      const masterGain = ctx.createGain();
      masterGain.gain.value = 1;
      const splitter = ctx.createChannelSplitter(2);
      const aL = ctx.createAnalyser();
      const aR = ctx.createAnalyser();
      aL.fftSize = 512;
      aR.fftSize = 512;
      aL.smoothingTimeConstant = 0.65;
      aR.smoothingTimeConstant = 0.65;
      masterGain.connect(ctx.destination);
      masterGain.connect(splitter);
      splitter.connect(aL, 0);
      splitter.connect(aR, 1);

      this.ctx = ctx;
      this.masterGain = masterGain;
      this.analyserL = aL;
      this.analyserR = aR;
      this.meterBufL = new Uint8Array(new ArrayBuffer(aL.frequencyBinCount));
      this.meterBufR = new Uint8Array(new ArrayBuffer(aR.frequencyBinCount));
      return this.ctx;
    } catch {
      return null;
    }
  }

  public getMasterLevels(): { lDb: number; rDb: number } {
    const aL = this.analyserL;
    const aR = this.analyserR;
    const bL = this.meterBufL;
    const bR = this.meterBufR;
    if (!this.ctx || this.ctx.state !== "running" || !aL || !aR || !bL || !bR) {
      return { lDb: -60, rDb: -60 };
    }
    aL.getByteTimeDomainData(bL);
    aR.getByteTimeDomainData(bR);
    let peakL = 0;
    let peakR = 0;
    for (let i = 0; i < bL.length; i++) {
      const vl = Math.abs((bL[i] - 128) / 128);
      const vr = Math.abs((bR[i] - 128) / 128);
      if (vl > peakL) peakL = vl;
      if (vr > peakR) peakR = vr;
    }
    const toDb = (v: number) => (v <= 0.0008 ? -60 : Math.max(-60, Math.min(0, 20 * Math.log10(v))));
    return { lDb: toDb(peakL), rDb: toDb(peakR) };
  }

  public unlock() {
    const ctx = this.ensureContext();
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => undefined);
    }
  }

  private getOrCreateEntry(track: AudioTrackItem): TrackNodeEntry {
    const existing = this.tracks.get(track.id);
    if (existing && existing.url === track.url) {
      return existing;
    }

    if (existing) {
      this.disposeEntry(existing);
    }

    const el = new Audio();
    el.preload = "auto";
    el.crossOrigin = "anonymous";
    el.src = track.url;
    el.load();

    let source: MediaElementAudioSourceNode | null = null;
    let gain: GainNode | null = null;
    const ctx = this.ensureContext();

    if (ctx) {
      try {
        source = ctx.createMediaElementSource(el);
        gain = ctx.createGain();
        gain.gain.value = 1;
        source.connect(gain);
        gain.connect(this.masterGain ?? ctx.destination);
      } catch {
        source = null;
        gain = null;
      }
    }

    const entry: TrackNodeEntry = {
      url: track.url,
      el,
      source,
      effectKey: "none:0",
      effectIn: null,
      effectOut: null,
      gain,
    };
    this.tracks.set(track.id, entry);
    return entry;
  }

  private updateEffectChain(entry: TrackNodeEntry, effect: AudioEffectId, intensity: number) {
    if (!this.ctx || !entry.source || !entry.gain) return;
    const nextKey = `${effect}:${Math.round(intensity / 5) * 5}`;
    if (entry.effectKey === nextKey) return;

    try {
      entry.source.disconnect();
      if (entry.effectOut) entry.effectOut.disconnect();
    } catch {
      // ignore disconnect errors
    }

    const chain = buildAudioEffectChain(this.ctx, effect, intensity);
    entry.source.connect(chain.input);
    chain.output.connect(entry.gain);
    entry.effectIn = chain.input;
    entry.effectOut = chain.output;
    entry.effectKey = nextKey;
  }

  private disposeEntry(entry: TrackNodeEntry) {
    try {
      entry.el.pause();
      entry.el.src = "";
      if (entry.source) entry.source.disconnect();
      if (entry.effectOut) entry.effectOut.disconnect();
      if (entry.gain) entry.gain.disconnect();
    } catch {
      // ignore
    }
  }

  public sync(
    tracks: AudioTrackItem[],
    timelineTime: number,
    playing: boolean,
    globalMuted: boolean,
    laneStates?: AudioLaneState[]
  ) {
    if (playing) {
      this.unlock();
    }

    const activeIds = new Set(tracks.map((t) => t.id));
    for (const [id, entry] of this.tracks.entries()) {
      if (!activeIds.has(id)) {
        this.disposeEntry(entry);
        this.tracks.delete(id);
      }
    }

    for (const track of tracks) {
      const entry = this.getOrCreateEntry(track);
      const effect: AudioEffectId = track.effect || "none";
      const effectIntensity = track.effectIntensity ?? 65;

      this.updateEffectChain(entry, effect, effectIntensity);

      const inside =
        timelineTime >= track.startTime &&
        timelineTime < track.startTime + Math.max(0.05, track.duration);

      const localTime = Math.max(0, timelineTime - track.startTime);
      const speed = track.speed || 1;
      const fadeMult = computeAudioFadeMultiplier(
        localTime,
        track.duration,
        track.fadeIn || 0,
        track.fadeOut || 0,
        track.fadeCurve || "smooth"
      );

      const laneAudible = isAudioLaneAudible(track.trackIndex, laneStates, globalMuted);
      const effectiveGain =
        !laneAudible || track.muted || !inside
          ? 0
          : Math.max(0, Math.min(2.0, (track.volume / 100) * fadeMult));

      if (entry.gain && this.ctx) {
        entry.gain.gain.setTargetAtTime(effectiveGain, this.ctx.currentTime, 0.015);
        entry.el.muted = false;
        entry.el.volume = 1;
      } else {
        entry.el.muted = !laneAudible || track.muted || !inside;
        entry.el.volume = Math.max(0, Math.min(1, effectiveGain));
      }

      if (entry.el.playbackRate !== speed) {
        entry.el.playbackRate = speed;
      }

      if (inside) {
        const trimStart = track.trimStart || 0;
        const targetTime = trimStart + localTime * speed;
        const maxDur = Number.isFinite(entry.el.duration) && entry.el.duration > 0 ? entry.el.duration : targetTime + 1;
        const clampedTarget = Math.max(0, Math.min(maxDur - 0.02, targetTime));

        if (Math.abs(entry.el.currentTime - clampedTarget) > (playing ? 0.3 : 0.08)) {
          try {
            entry.el.currentTime = clampedTarget;
          } catch {
            // ignore seek race before metadata load
          }
        }

        if (playing && entry.el.paused && laneAudible && !track.muted) {
          entry.el.play().catch(() => undefined);
        } else if (!playing && !entry.el.paused) {
          entry.el.pause();
        }
      } else if (!entry.el.paused) {
        entry.el.pause();
      }
    }
  }

  public disposeAll() {
    for (const entry of this.tracks.values()) {
      this.disposeEntry(entry);
    }
    this.tracks.clear();
    this.masterGain = null;
    this.analyserL = null;
    this.analyserR = null;
    this.meterBufL = null;
    this.meterBufR = null;
    if (this.ctx) {
      this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}
