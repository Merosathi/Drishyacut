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
  private tracks = new Map<string, TrackNodeEntry>();

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtor) return null;
    try {
      this.ctx = new AudioCtor();
      return this.ctx;
    } catch {
      return null;
    }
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
        gain.connect(ctx.destination);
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
    if (this.ctx) {
      this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}
