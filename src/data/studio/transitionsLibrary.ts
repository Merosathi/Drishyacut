import { StudioTransitionDef, TransitionCategory, TransitionEngine } from "../../types/studio";

interface TransSeed {
  category: TransitionCategory;
  items: Array<[string, string, TransitionEngine, ("left" | "right" | "up" | "down")?, string?, number?]>;
}

const SEEDS: TransSeed[] = [
  {
    category: "Basic",
    items: [
      ["none", "Hard Cut", "dissolve", undefined, undefined, 0],
      ["dissolve", "Cross Dissolve", "dissolve", undefined, undefined, 0.7],
      ["fade", "Fade Black", "fade", undefined, "#000000", 0.7],
      ["fade-charcoal", "Fade Charcoal", "fade", undefined, "#111319", 0.8],
      ["fade-warm", "Fade Warm Dark", "fade", undefined, "#1c120c", 0.85],
      ["fade-navy", "Fade Deep Navy", "fade", undefined, "#081226", 0.85],
      ["fade-cream", "Fade Soft Cream", "fade", undefined, "#f5efe6", 0.75],
      ["fade-slate", "Fade Slate", "fade", undefined, "#1e293b", 0.75],
    ],
  },
  {
    category: "Dissolve",
    items: [
      ["dissolve-fast", "Quick Dissolve", "dissolve", undefined, undefined, 0.35],
      ["dissolve-slow", "Slow Cinema Melt", "dissolve", undefined, undefined, 1.4],
      ["dissolve-blur", "Dream Melt", "blur-fade", undefined, undefined, 0.9],
      ["dissolve-pixel", "Pixel Dissolve", "pixel-fade", undefined, undefined, 0.7],
      ["dissolve-pixel-fast", "Digital Dissolve", "pixel-fade", undefined, undefined, 0.45],
      ["dissolve-luma", "Luma Fade", "blur-fade", undefined, "#ffffff", 0.8],
      ["dissolve-film", "Film Crossfade", "fade", undefined, "#18181b", 1.1],
      ["dissolve-gold", "Golden Dissolve", "flash", undefined, "#f5d08a", 0.75],
    ],
  },
  {
    category: "Slide",
    items: [
      ["slide-left", "Slide Left", "slide", "left", undefined, 0.6],
      ["slide-right", "Slide Right", "slide", "right", undefined, 0.6],
      ["slide-up", "Slide Up", "slide", "up", undefined, 0.6],
      ["slide-down", "Slide Down", "slide", "down", undefined, 0.6],
      ["slide-left-fast", "Snap Left", "slide", "left", undefined, 0.35],
      ["slide-right-fast", "Snap Right", "slide", "right", undefined, 0.35],
      ["slide-up-slow", "Float Up", "slide", "up", undefined, 1.0],
      ["slide-down-slow", "Drop Down", "slide", "down", undefined, 1.0],
    ],
  },
  {
    category: "Push",
    items: [
      ["push-left", "Push Left", "push", "left", undefined, 0.55],
      ["push-right", "Push Right", "push", "right", undefined, 0.55],
      ["push-up", "Push Up", "push", "up", undefined, 0.55],
      ["push-down", "Push Down", "push", "down", undefined, 0.55],
      ["push-left-whip", "Whip Push Left", "push", "left", undefined, 0.3],
      ["push-right-whip", "Whip Push Right", "push", "right", undefined, 0.3],
      ["push-up-smooth", "Lift Push", "push", "up", undefined, 0.85],
      ["push-down-smooth", "Cascade Push", "push", "down", undefined, 0.85],
    ],
  },
  {
    category: "Wipe",
    items: [
      ["wipe-left", "Linear Wipe Left", "wipe", "left", undefined, 0.65],
      ["wipe-right", "Linear Wipe Right", "wipe", "right", undefined, 0.65],
      ["wipe-up", "Wipe Up", "wipe", "up", undefined, 0.65],
      ["wipe-down", "Wipe Down", "wipe", "down", undefined, 0.65],
      ["wipe-diag-tl", "Diagonal Sweep TL", "diagonal-wipe", "left", undefined, 0.7],
      ["wipe-diag-tr", "Diagonal Sweep TR", "diagonal-wipe", "right", undefined, 0.7],
      ["wipe-clock", "Clock Wipe", "clock-wipe", "right", undefined, 0.85],
      ["wipe-clock-fast", "Radar Sweep", "clock-wipe", "left", undefined, 0.5],
      ["wipe-blinds-h", "Venetian Blinds H", "blinds", "left", undefined, 0.75],
      ["wipe-blinds-v", "Venetian Blinds V", "blinds", "up", undefined, 0.75],
    ],
  },
  {
    category: "Iris",
    items: [
      ["circle-open", "Circle Iris Open", "circle-open", undefined, undefined, 0.75],
      ["circle-close-fast", "Iris Pop", "circle-open", undefined, undefined, 0.45],
      ["iris-diamond", "Diamond Iris", "diamond-open", undefined, undefined, 0.75],
      ["iris-diamond-fast", "Diamond Snap", "diamond-open", undefined, undefined, 0.45],
      ["iris-cinema-slow", "Slow Cinema Iris", "circle-open", undefined, undefined, 1.2],
      ["iris-spot-gold", "Spotlight Iris", "circle-open", undefined, "#d4a24c", 0.85],
    ],
  },
  {
    category: "Zoom",
    items: [
      ["zoom-in", "Zoom In", "zoom-in", undefined, undefined, 0.6],
      ["zoom-out", "Zoom Out", "zoom-out", undefined, undefined, 0.6],
      ["zoom-in-punch", "Punch Zoom In", "zoom-in", undefined, undefined, 0.35],
      ["zoom-out-punch", "Punch Zoom Out", "zoom-out", undefined, undefined, 0.35],
      ["zoom-in-cinema", "Slow Zoom Dive", "zoom-in", undefined, undefined, 1.15],
      ["zoom-out-reveal", "Wide Pull Reveal", "zoom-out", undefined, undefined, 1.15],
      ["zoom-blur-in", "Warp Zoom In", "blur-fade", undefined, undefined, 0.5],
      ["zoom-flash-in", "Flash Zoom", "flash", undefined, "#ffffff", 0.45],
    ],
  },
  {
    category: "Spin",
    items: [
      ["spin-zoom", "Spin Zoom CW", "spin-zoom", "right", undefined, 0.65],
      ["spin-zoom-ccw", "Spin Zoom CCW", "spin-zoom", "left", undefined, 0.65],
      ["spin-whip", "Whip Spin", "spin-zoom", "right", undefined, 0.4],
      ["spin-slow", "Orbital Drift", "spin-zoom", "left", undefined, 1.1],
      ["spin-tilt-up", "Tilt Spin", "spin-zoom", "up", undefined, 0.7],
      ["spin-tilt-down", "Drop Spin", "spin-zoom", "down", undefined, 0.7],
    ],
  },
  {
    category: "Glitch",
    items: [
      ["glitch-slice-h", "Glitch Slice H", "glitch-slice", "left", "#06b6d4", 0.5],
      ["glitch-slice-r", "RGB Glitch Tear", "glitch-slice", "right", "#ef4444", 0.45],
      ["glitch-cyber", "Cyber Cut", "glitch-slice", "left", "#ec4899", 0.4],
      ["glitch-signal", "Broadcast Glitch", "glitch-slice", "up", "#facc15", 0.55],
      ["glitch-pixel-cut", "Pixel Break", "pixel-fade", undefined, "#22d3ee", 0.5],
      ["glitch-tv-off", "VHS Jump Cut", "glitch-slice", "down", "#ffffff", 0.42],
    ],
  },
  {
    category: "Flash",
    items: [
      ["flash-white", "Flash White", "flash", undefined, "#ffffff", 0.5],
      ["flash-black", "Dip Black", "fade", undefined, "#000000", 0.5],
      ["flash-camera", "Camera Shutter", "flash", undefined, "#f8fafc", 0.3],
      ["flash-gold", "Golden Flash", "flash", undefined, "#fbbf24", 0.55],
      ["flash-red", "Breaking Red Flash", "flash", undefined, "#dc2626", 0.48],
      ["flash-cyan", "Neon Cyan Flash", "flash", undefined, "#22d3ee", 0.45],
      ["flash-amber", "Warm Burn Flash", "flash", undefined, "#f97316", 0.6],
      ["flash-blue", "Studio Blue Flash", "flash", undefined, "#3b82f6", 0.52],
    ],
  },
  {
    category: "Blur",
    items: [
      ["blur-fade", "Blur Dissolve", "blur-fade", undefined, undefined, 0.7],
      ["blur-fast", "Snap Blur", "blur-fade", undefined, undefined, 0.35],
      ["blur-dream", "Soft Dream Blur", "blur-fade", undefined, undefined, 1.2],
      ["blur-whip-left", "Whip Pan Left", "push", "left", undefined, 0.32],
      ["blur-whip-right", "Whip Pan Right", "push", "right", undefined, 0.32],
      ["blur-focus-pull", "Focus Pull", "blur-fade", undefined, "#0f172a", 0.85],
    ],
  },
  {
    category: "Cinema",
    items: [
      ["cinema-curtain-open", "Curtain Open", "split-door", "left", undefined, 0.9],
      ["cinema-curtain-v", "Aperture Open", "split-door", "up", undefined, 0.9],
      ["cinema-film-burn", "Film Burn Warm", "flash", undefined, "#ea580c", 0.65],
      ["cinema-reel-roll", "Film Reel Roll", "push", "up", undefined, 0.7],
      ["cinema-noir-dip", "Noir Slow Dip", "fade", undefined, "#09090b", 1.15],
      ["cinema-gold-wipe", "Gold Accent Wipe", "diagonal-wipe", "right", "#d4a24c", 0.8],
      ["cinema-matte-fade", "Matte Fade", "fade", undefined, "#27272a", 0.95],
      ["cinema-blinds", "Shutter Blinds", "blinds", "left", undefined, 0.75],
    ],
  },
  {
    category: "News",
    items: [
      ["news-swish-red", "News Swish Red", "news-swish", "left", "#dc2626", 0.55],
      ["news-swish-blue", "Broadcast Swish Blue", "news-swish", "right", "#2563eb", 0.55],
      ["news-swish-gold", "Special Report Swish", "news-swish", "left", "#d4a24c", 0.6],
      ["news-swish-teal", "Business Desk Swish", "news-swish", "right", "#0d9488", 0.55],
      ["news-bar-wipe", "Ticker Bar Wipe", "wipe", "right", "#e85d35", 0.5],
      ["news-breaking-cut", "Breaking Flash Cut", "flash", undefined, "#dc2626", 0.35],
      ["news-desk-flip", "Desk Flip", "flip-3d", "left", undefined, 0.6],
      ["news-report-door", "Report Reveal", "split-door", "left", undefined, 0.65],
    ],
  },
  {
    category: "3D Flip",
    items: [
      ["flip-3d-left", "3D Flip Left", "flip-3d", "left", undefined, 0.65],
      ["flip-3d-right", "3D Flip Right", "flip-3d", "right", undefined, 0.65],
      ["flip-3d-up", "3D Flip Up", "flip-3d", "up", undefined, 0.65],
      ["flip-3d-down", "3D Flip Down", "flip-3d", "down", undefined, 0.65],
      ["flip-3d-fast", "Quick Card Flip", "flip-3d", "left", undefined, 0.4],
      ["flip-3d-slow", "Dramatic Flip", "flip-3d", "right", undefined, 1.0],
    ],
  },
  {
    category: "Split",
    items: [
      ["split-door-h", "Split Doors H", "split-door", "left", undefined, 0.65],
      ["split-door-v", "Split Doors V", "split-door", "up", undefined, 0.65],
      ["split-door-fast", "Snap Doors", "split-door", "left", undefined, 0.38],
      ["split-blinds-6", "Panel Blinds", "blinds", "left", undefined, 0.65],
      ["split-blinds-v", "Vertical Shutters", "blinds", "up", undefined, 0.65],
      ["split-diagonal", "Diagonal Split", "diagonal-wipe", "left", undefined, 0.68],
      ["split-clock-bar", "Radial Reveal", "clock-wipe", "right", undefined, 0.72],
      ["split-pixel-grid", "Mosaic Split", "pixel-fade", undefined, undefined, 0.65],
    ],
  },
];

export const STUDIO_TRANSITIONS_LIBRARY: StudioTransitionDef[] = SEEDS.flatMap((seed) =>
  seed.items.map(([id, label, engine, direction, color, defaultDuration = 0.65]) => ({
    id,
    label,
    category: seed.category,
    engine,
    direction,
    color,
    defaultDuration,
  }))
);

export const TRANSITION_CATEGORIES: TransitionCategory[] = Array.from(
  new Set(STUDIO_TRANSITIONS_LIBRARY.map((t) => t.category))
);

export const STUDIO_TRANSITION_MAP: Record<string, StudioTransitionDef> = Object.fromEntries(
  STUDIO_TRANSITIONS_LIBRARY.map((t) => [t.id, t])
);
