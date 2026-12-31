import { KeyframePoint, KeyframeProperty, KeyframesMap } from "../types/editor";
import { uid } from "./time";

function smoothstep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Evaluate a keyframe track at `localTime` (seconds relative to clip/layer start).
 * Returns `fallback` when there are no keyframes for the property.
 */
export function evaluateKeyframes(
  points: KeyframePoint[] | undefined,
  localTime: number,
  fallback: number
): number {
  if (!points || points.length === 0) return fallback;
  const sorted = [...points].sort((a, b) => a.time - b.time);
  if (localTime <= sorted[0].time) return sorted[0].value;
  if (localTime >= sorted[sorted.length - 1].time) return sorted[sorted.length - 1].value;

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (localTime >= a.time && localTime <= b.time) {
      const span = b.time - a.time;
      if (span <= 0.0001) return b.value;
      const rawT = (localTime - a.time) / span;
      const t = a.easing === "linear" ? rawT : smoothstep(rawT);
      return a.value + (b.value - a.value) * t;
    }
  }
  return fallback;
}

export function getKeyframeAtTime(
  points: KeyframePoint[] | undefined,
  localTime: number,
  tolerance = 0.08
): KeyframePoint | undefined {
  if (!points || points.length === 0) return undefined;
  return points.find((p) => Math.abs(p.time - localTime) <= tolerance);
}

export function upsertKeyframe(
  keyframes: KeyframesMap | undefined,
  prop: KeyframeProperty,
  localTime: number,
  value: number,
  tolerance = 0.08
): KeyframesMap {
  const safeTime = Math.max(0, Number(localTime.toFixed(2)));
  const existing = keyframes?.[prop] ? [...keyframes[prop]!] : [];
  const matchIdx = existing.findIndex((p) => Math.abs(p.time - safeTime) <= tolerance);

  if (matchIdx >= 0) {
    existing[matchIdx] = { ...existing[matchIdx], value };
  } else {
    existing.push({
      id: uid("kf"),
      time: safeTime,
      value,
      easing: "ease-in-out",
    });
  }
  existing.sort((a, b) => a.time - b.time);
  return { ...(keyframes || {}), [prop]: existing };
}

export function removeKeyframeAtTime(
  keyframes: KeyframesMap | undefined,
  prop: KeyframeProperty,
  localTime: number,
  tolerance = 0.08
): KeyframesMap {
  const existing = keyframes?.[prop] || [];
  const filtered = existing.filter((p) => Math.abs(p.time - localTime) > tolerance);
  const next: KeyframesMap = { ...(keyframes || {}) };
  if (filtered.length > 0) next[prop] = filtered;
  else delete next[prop];
  return next;
}

export function clearPropertyKeyframes(
  keyframes: KeyframesMap | undefined,
  prop: KeyframeProperty
): KeyframesMap {
  const next: KeyframesMap = { ...(keyframes || {}) };
  delete next[prop];
  return next;
}

export function getAdjacentKeyframeTime(
  points: KeyframePoint[] | undefined,
  localTime: number,
  direction: "prev" | "next",
  tolerance = 0.05
): number | null {
  if (!points || points.length === 0) return null;
  const sorted = [...points].sort((a, b) => a.time - b.time);
  if (direction === "prev") {
    for (let i = sorted.length - 1; i >= 0; i--) {
      if (sorted[i].time < localTime - tolerance) return sorted[i].time;
    }
    return null;
  }
  for (let i = 0; i < sorted.length; i++) {
    if (sorted[i].time > localTime + tolerance) return sorted[i].time;
  }
  return null;
}
