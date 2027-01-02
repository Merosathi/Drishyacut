import { ChimeStyle, LocationStudioScene } from "../types/locationStudio";

export const CHIME_STYLES: Array<{ id: ChimeStyle; label: string }> = [
  { id: "bell", label: "Soft Bell" },
  { id: "pop", label: "Warm Pop" },
  { id: "sonar", label: "Subtle Sonar" },
  { id: "off", label: "Muted" },
];

// Gentle pentatonic frequencies for multi-stop lift (pleasant, never harsh)
const PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

let sharedCtx: AudioContext | null = null;

export function getPreviewAudioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedCtx) {
    sharedCtx = new AudioCtx();
  }
  if (sharedCtx.state === "suspended") {
    sharedCtx.resume().catch(() => {});
  }
  return sharedCtx;
}

/**
 * Play a soft, broadcast-friendly arrival chime on the provided AudioContext.
 * Works both for live preview (destination = ctx.destination) and for recording
 * straight into an exported video stream (destination = MediaStreamAudioDestinationNode).
 */
export function playArrivalChime(
  ctx: AudioContext,
  destination: AudioNode,
  style: ChimeStyle,
  volume = 0.55,
  stopIndex = 0,
  startAt?: number
) {
  if (style === "off" || volume <= 0.01) return;
  const now = startAt ?? ctx.currentTime;
  const gainScale = Math.max(0, Math.min(1, volume));
  const baseHz = PENTATONIC_HZ[stopIndex % PENTATONIC_HZ.length];

  if (style === "bell") {
    // Warm soft marimba/chime with gentle fifth harmonic
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(0.24 * gainScale, now + 0.018);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
    master.connect(destination);

    const osc1 = ctx.createOscillator();
    osc1.type = "sine";
    osc1.frequency.setValueAtTime(baseHz, now);
    osc1.connect(master);
    osc1.start(now);
    osc1.stop(now + 0.75);

    const osc2 = ctx.createOscillator();
    const g2 = ctx.createGain();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(baseHz * 2, now);
    g2.gain.setValueAtTime(0.22, now);
    g2.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc2.connect(g2);
    g2.connect(master);
    osc2.start(now);
    osc2.stop(now + 0.38);
  } else if (style === "pop") {
    // Soft rounded droplet pop
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(baseHz * 0.62, now);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 1.15, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(baseHz * 0.85, now + 0.22);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.28 * gainScale, now + 0.014);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);
    osc.connect(gain);
    gain.connect(destination);
    osc.start(now);
    osc.stop(now + 0.3);
  } else if (style === "sonar") {
    // Subtle radar ping for documentary/newsroom maps
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(740 + (stopIndex % 4) * 55, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.18 * gainScale, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.95);
    osc.connect(gain);
    gain.connect(destination);
    osc.start(now);
    osc.stop(now + 1.0);
  }
}

/**
 * Returns normalized animation progress fractions [0..1] when each pin/stop
 * is reached by the traveling route marker or staggered pin reveal.
 */
export function computeStopArrivalFractions(scene: LocationStudioScene): number[] {
  const count = scene.pins.length;
  if (count === 0) return [];

  // Route-based templates: chime precisely when traveling marker reaches each pin/waypoint
  const route = scene.routes[0];
  if (route && route.points.length >= 2) {
    const pts = route.points;
    const totalPts = pts.length;
    const segLens: number[] = [];
    let totalLen = 0;
    for (let i = 0; i < totalPts - 1; i += 1) {
      const len = Math.hypot(pts[i + 1].lat - pts[i].lat, pts[i + 1].lng - pts[i].lng) || 0.0001;
      segLens.push(len);
      totalLen += len;
    }
    const routeFracs: number[] = [0.06];
    let acc = 0;
    for (let i = 0; i < segLens.length; i += 1) {
      acc += segLens[i];
      routeFracs.push(Math.min(0.92, (acc / totalLen) * 0.86));
    }
    // If route points match pin count, use exact geometric distance fractions
    if (routeFracs.length === count) return routeFracs;
    return scene.pins.map((_, i) => {
      if (count === 1) return 0.25;
      return 0.06 + (i / (count - 1)) * 0.8;
    });
  }

  // Multi-location staggered reveal
  if (scene.templateId === "multi-location-tracking") {
    return scene.pins.map((_, idx) => Math.min(0.92, idx * (0.45 / Math.max(1, count)) + 0.14));
  }

  // Single or multiple pins with stagger
  return scene.pins.map((_, idx) => Math.min(0.92, idx * 0.12 + 0.2));
}
