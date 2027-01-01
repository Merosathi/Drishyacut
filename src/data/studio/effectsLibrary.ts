import { EffectCategory, EffectOverlayEngine, StudioEffectDef } from "../../types/studio";

interface EffectSeed {
  cat: EffectCategory;
  engine: EffectOverlayEngine;
  items: Array<[string, string, string, string, number?, GlobalCompositeOperation?, string?]>;
  // [id, label, colorA, colorB, defaultIntensity, blend, labelBadge]
}

const SEEDS: EffectSeed[] = [
  {
    cat: "Cinematic",
    engine: "letterbox",
    items: [
      ["cinema-scope-239", "Anamorphic 2.39:1", "#050608", "#e85d35", 85],
      ["cinema-gold-bars", "Gold Trim Bars", "#0a0908", "#d4a24c", 80],
      ["cinema-noir-frame", "Noir Cinema Frame", "#000000", "#64748b", 90],
      ["cinema-soft-bloom", "Cinema Bloom", "#ffe6b8", "#4b3828", 55],
      ["cinema-teal-shadow", "Teal Shadow Grade", "#0f766e", "#f97316", 45],
      ["cinema-warm-amber", "Amber Dusk", "#f59e0b", "#451a03", 50],
      ["cinema-slate-blue", "Slate Night", "#1e3a8a", "#0f172a", 50],
      ["cinema-muted-film", "Muted Feature", "#475569", "#1e293b", 48],
      ["cinema-drama-fade", "Drama Matte", "#18181b", "#3f3f46", 55],
      ["cinema-epic-glow", "Epic Horizon Glow", "#fbbf24", "#7c2d12", 52],
      ["cinema-silver-screen", "Silver Screen", "#cbd5e1", "#1e293b", 58],
    ],
  },
  {
    cat: "Glitch",
    engine: "glitch",
    items: [
      ["glitch-lite", "Glitch Pulse", "#ec4899", "#06b6d4", 50],
      ["glitch-digital-tear", "Digital Tear", "#ef4444", "#3b82f6", 65],
      ["glitch-cyber-drift", "Cyber Drift", "#22d3ee", "#a855f7", 60],
      ["glitch-signal-drop", "Signal Drop", "#f43f5e", "#10b981", 70],
      ["glitch-pixel-snap", "Pixel Snap", "#eab308", "#6366f1", 55],
      ["glitch-static-cut", "Static Cut", "#ffffff", "#0ea5e9", 62],
      ["glitch-neon-jitter", "Neon Jitter", "#f472b6", "#2dd4bf", 58],
      ["glitch-broadcast-err", "Broadcast Error", "#dc2626", "#facc15", 72],
      ["glitch-warp-slice", "Warp Slice", "#818cf8", "#fb7185", 52],
      ["glitch-corrupt-vhs", "Corrupt Tape", "#fb923c", "#0891b2", 68],
      ["glitch-split-sync", "Sync Break", "#34d399", "#e11d48", 55],
    ],
  },
  {
    cat: "Light",
    engine: "leak",
    items: [
      ["light-leak", "Classic Light Leak", "#ff7e47", "#c94a3c", 60],
      ["warm-flare", "Golden Sun Flare", "#ffd27d", "#e87a3d", 55],
      ["soft-glow", "Soft Glow", "#dbeafe", "#475569", 50],
      ["light-magenta-burn", "Magenta Burn", "#f472b6", "#7e22ce", 55],
      ["light-cyan-wash", "Cyan Beam", "#67e8f9", "#1d4ed8", 48],
      ["light-prism-arc", "Prism Sweep", "#fde047", "#38bdf8", 50],
      ["light-orange-edge", "Orange Edge Leak", "#fb923c", "#9a3412", 62],
      ["light-sunset-spill", "Sunset Spill", "#f97316", "#be185d", 56],
      ["light-studio-flash", "Studio Softbox", "#f8fafc", "#cbd5e1", 40],
      ["light-emerald-ray", "Emerald Ray", "#6ee7b7", "#065f46", 45],
      ["light-crimson-glow", "Crimson Wash", "#fb7185", "#881337", 52],
    ],
  },
  {
    cat: "Camera",
    engine: "rec-frame",
    items: [
      ["cam-dslr-hud", "DSLR Viewfinder", "#e2e8f0", "#e85d35", 70, "source-over", "REC"],
      ["cam-news-live", "Live Camera HUD", "#ffffff", "#ef4444", 78, "source-over", "LIVE"],
      ["cam-drone-grid", "Drone Telemetry", "#38bdf8", "#0f172a", 65, "source-over", "ALT"],
      ["cam-bodycam", "Field Bodycam", "#d1fae5", "#22c55e", 72, "source-over", "CAM"],
      ["cam-cctv-mono", "CCTV Security", "#94a3b8", "#ef4444", 75, "source-over", "CH-01"],
      ["cam-handycam", "Handycam 2004", "#fef08a", "#ef4444", 68, "source-over", "SP"],
      ["cam-focus-cross", "Focus Crosshair", "#e2e8f0", "#f59e0b", 60, "source-over", "AF-C"],
      ["cam-archive-cam", "Archive Roll", "#f5d08a", "#92400e", 70, "source-over", "16MM"],
      ["cam-surveillance", "Investigative Cam", "#cbd5e1", "#dc2626", 80, "source-over", "SRC"],
      ["cam-cinema-gate", "Cinema Gate", "#f8fafc", "#d4a24c", 65, "source-over", "24FPS"],
    ],
  },
  {
    cat: "Blur",
    engine: "tiltshift",
    items: [
      ["blur-edges", "Tilt-Shift Soft", "#0b0d14", "#64748b", 60],
      ["blur-dreamy-top", "Dream Horizon", "#f1f5f9", "#475569", 50],
      ["blur-portrait-soft", "Portrait Depth", "#1e293b", "#0f172a", 58],
      ["blur-vignette-soft", "Soft Focus Edge", "#050608", "#334155", 64],
      ["blur-misty-veil", "Misty Veil", "#e2e8f0", "#94a3b8", 45],
      ["blur-warm-haze", "Warm Haze", "#fef3c7", "#78350f", 48],
      ["blur-cool-focus", "Cool Focus Band", "#bae6fd", "#0c4a6e", 52],
      ["blur-noir-band", "Noir Band Focus", "#000000", "#18181b", 66],
      ["blur-ghost-soft", "Ghost Soften", "#d4d4d8", "#27272a", 54],
      ["blur-cinema-focus", "Cinema Depth", "#0b0c10", "#3b82f6", 55],
    ],
  },
  {
    cat: "Distortion",
    engine: "mirror",
    items: [
      ["mirror-split", "Mirror Split", "#3b82f6", "#1e293b", 100],
      ["distort-prism-twin", "Prism Double", "#38bdf8", "#a855f7", 55],
      ["distort-kaleido-edge", "Split Horizon", "#f43f5e", "#0ea5e9", 75],
      ["distort-wave-rgb", "RGB Offset Wave", "#ef4444", "#22c55e", 55],
      ["distort-echo-shift", "Ghost Echo", "#cbd5e1", "#0f172a", 50],
      ["distort-heat-shimmer", "Heat Shimmer", "#fb923c", "#fde047", 45],
      ["distort-lens-edge", "Edge Pull", "#1e293b", "#475569", 60],
      ["distort-shock-frame", "Shock Frame", "#f8fafc", "#e85d35", 65],
      ["distort-double-exp", "Double Exposure", "#94a3b8", "#f59e0b", 58],
      ["distort-vertical-cut", "Split Panel", "#e2e8f0", "#334155", 85],
    ],
  },
  {
    cat: "Retro",
    engine: "sepia",
    items: [
      ["sepia-classic", "Warm Archive", "#8c6b48", "#3d2c1e", 65],
      ["retro-1970s", "1970s Kodachrome", "#d97706", "#451a03", 58],
      ["retro-1980s", "1980s Sunset Tape", "#ec4899", "#312e81", 52],
      ["retro-polaroid-fade", "Polaroid Aged", "#fef3c7", "#57534e", 50],
      ["retro-dusty-gold", "Dusty Gold", "#d4a24c", "#292524", 56],
      ["retro-faded-teal", "Faded Cyan Print", "#14b8a6", "#1e293b", 48],
      ["retro-old-news", "Old Newspaper", "#a8a29e", "#292524", 72],
      ["retro-amber-mono", "Amber Monochrome", "#f59e0b", "#1c1917", 75],
      ["retro-vintage-rose", "Vintage Rose", "#fda4af", "#4c0519", 46],
      ["retro-sepia-heavy", "Deep Sepia 1940", "#78350f", "#1c1917", 82],
    ],
  },
  {
    cat: "Film",
    engine: "grain",
    items: [
      ["film-grain", "35mm Film Grain", "#71717a", "#18181b", 48],
      ["film-16mm-heavy", "16mm Heavy Grain", "#a1a1aa", "#09090b", 72],
      ["film-super8", "Super 8 Texture", "#d6d3d1", "#292524", 66],
      ["film-fine-cinema", "Fine Cinema Grain", "#52525b", "#09090b", 32],
      ["film-iso-3200", "ISO 3200 Night", "#94a3b8", "#020617", 76],
      ["film-doc-stock", "Documentary Stock", "#cbd5e1", "#1e293b", 45],
      ["film-kodak-warm", "Warm Film Stock", "#fde68a", "#451a03", 50],
      ["film-ilford-bw", "B&W Silver Grain", "#e4e4e7", "#18181b", 60],
      ["film-projector-dust", "Projector Flicker", "#f5f5f4", "#27272a", 58],
      ["film-anamorphic-tex", "Anamorphic Texture", "#9ca3af", "#111827", 40],
    ],
  },
  {
    cat: "VHS",
    engine: "scanlines",
    items: [
      ["vhs-retro", "VHS Scanlines", "#1b1d26", "#64748b", 55],
      ["vhs-crt-tv", "CRT Television", "#0f172a", "#38bdf8", 62],
      ["vhs-tracking-bar", "VHS Tracking", "#18181b", "#e2e8f0", 70],
      ["vhs-green-monitor", "Green Phosphor", "#052e16", "#22c55e", 65],
      ["vhs-amber-terminal", "Amber CRT", "#451a03", "#f59e0b", 65],
      ["vhs-analog-news", "90s News Tape", "#1e293b", "#ef4444", 58],
      ["vhs-late-night", "Late Night Cable", "#1e1b4b", "#f472b6", 60],
      ["vhs-interlace", "Interlace Lines", "#0b0c10", "#94a3b8", 52],
      ["vhs-camcorder", "Camcorder Line", "#27272a", "#facc15", 50],
      ["vhs-worn-head", "Worn Tape Head", "#111827", "#f43f5e", 72],
    ],
  },
  {
    cat: "Particle",
    engine: "dust",
    items: [
      ["golden-dust", "Golden Dust", "#f5d08a", "#272017", 55],
      ["particle-silver-motes", "Silver Motes", "#e2e8f0", "#1e293b", 52],
      ["particle-spark-gold", "Gold Sparks", "#fbbf24", "#78350f", 60],
      ["particle-cosmic-star", "Starlight Dust", "#bae6fd", "#0f172a", 58],
      ["particle-ash-float", "Floating Ash", "#9ca3af", "#18181b", 64],
      ["particle-rose-petal", "Rose Glow Motes", "#fda4af", "#4c0519", 48],
      ["particle-cyan-bits", "Digital Dust", "#22d3ee", "#083344", 54],
      ["particle-pollen-warm", "Warm Pollen", "#fef08a", "#365314", 46],
      ["particle-dream-orbs", "Dream Particles", "#e9d5ff", "#3b0764", 52],
      ["particle-ember-drift", "Ember Drift", "#fb923c", "#431407", 62],
    ],
  },
  {
    cat: "Weather",
    engine: "rain",
    items: [
      ["rain-streak", "Cinema Rain", "#94a3b8", "#121826", 55],
      ["weather-monsoon", "Heavy Monsoon", "#cbd5e1", "#0f172a", 78],
      ["weather-drizzle", "Soft Drizzle", "#e2e8f0", "#1e293b", 38],
      ["weather-storm-blue", "Storm Surge", "#60a5fa", "#020617", 68],
      ["weather-snow-gentle", "Himalayan Snow", "#ffffff", "#334155", 58],
      ["weather-blizzard", "Mountain Blizzard", "#f1f5f9", "#1e293b", 76],
      ["weather-morning-fog", "Valley Fog", "#e2e8f0", "#64748b", 50],
      ["weather-mist-blue", "Cold Mist", "#bae6fd", "#1e3a8a", 46],
      ["weather-dust-storm", "Desert Haze", "#fde68a", "#78350f", 54],
      ["weather-rain-night", "Neon Night Rain", "#38bdf8", "#0f172a", 65],
    ],
  },
  {
    cat: "Fire",
    engine: "embers",
    items: [
      ["fire-embers-rise", "Rising Embers", "#fb923c", "#dc2626", 65],
      ["fire-inferno-glow", "Inferno Glow", "#f97316", "#7f1d1d", 72],
      ["fire-lava-wash", "Molten Heat", "#facc15", "#991b1b", 60],
      ["fire-sparks-storm", "Spark Storm", "#fde047", "#ea580c", 74],
      ["fire-torch-flicker", "Torch Flicker", "#fbbf24", "#451a03", 55],
      ["fire-blue-flame", "Blue Plasma Fire", "#38bdf8", "#1d4ed8", 62],
      ["fire-burn-edge", "Edge Burn", "#ef4444", "#431407", 58],
      ["fire-wildfire", "Wildfire Smoke", "#fb923c", "#1c1917", 68],
      ["fire-gold-cinder", "Golden Cinders", "#fcd34d", "#92400e", 52],
      ["fire-dramatic-blaze", "Dramatic Blaze", "#f97316", "#18181b", 64],
    ],
  },
  {
    cat: "Smoke",
    engine: "smoke",
    items: [
      ["smoke-low-fog", "Low Ground Smoke", "#d4d4d8", "#18181b", 54],
      ["smoke-incense", "Incense Drift", "#e4e4e7", "#27272a", 42],
      ["smoke-dark-billow", "Dark Cloud", "#52525b", "#09090b", 65],
      ["smoke-crimson", "Crimson Mist", "#fb7185", "#4c0519", 50],
      ["smoke-cyan-haze", "Cyan Studio Haze", "#67e8f9", "#164e63", 48],
      ["smoke-violet-cloud", "Violet Stage Smoke", "#c084fc", "#3b0764", 52],
      ["smoke-gold-mist", "Golden Stage Mist", "#fde68a", "#78350f", 45],
      ["smoke-emerald-fog", "Emerald Haze", "#6ee7b7", "#064e3b", 46],
      ["smoke-battle-haze", "Warzone Haze", "#a8a29e", "#1c1917", 60],
      ["smoke-steam-soft", "Soft Steam", "#f8fafc", "#64748b", 38],
    ],
  },
  {
    cat: "Energy",
    engine: "energy",
    items: [
      ["energy-arc-cyan", "Electric Arc", "#22d3ee", "#2563eb", 60],
      ["energy-aura-gold", "Golden Aura", "#facc15", "#ea580c", 54],
      ["energy-neon-pulse", "Neon Energy", "#f472b6", "#8b5cf6", 62],
      ["energy-green-surge", "Bio Surge", "#4ade80", "#065f46", 56],
      ["energy-shock-ring", "Shockwave Pulse", "#f8fafc", "#38bdf8", 58],
      ["energy-speed-lines", "Speed Lines", "#e2e8f0", "#1e293b", 55],
      ["speed-lines", "Action Speed Lines", "#f1f5f9", "#e85d35", 50],
      ["energy-plasma-red", "Crimson Plasma", "#fb7185", "#be123c", 60],
      ["energy-cyber-grid", "Cyber Grid Glow", "#2dd4bf", "#0f172a", 52],
      ["energy-lightning", "Storm Flash", "#e0f2fe", "#1d4ed8", 66],
    ],
  },
  {
    cat: "Digital",
    engine: "matrix",
    items: [
      ["digital-matrix", "Code Rain", "#22c55e", "#052e16", 55],
      ["digital-cyber-blue", "Data Stream", "#38bdf8", "#082f49", 54],
      ["digital-hud-amber", "Intel Stream", "#f59e0b", "#451a03", 50],
      ["digital-halftone", "Print Halftone", "#f8fafc", "#0f172a", 45],
      ["digital-binary-veil", "Binary Veil", "#a5f3fc", "#0f172a", 48],
      ["digital-forensic", "Forensic Scan", "#2ee6a6", "#052e16", 56],
      ["digital-signal-grid", "Signal Grid", "#818cf8", "#1e1b4b", 52],
      ["digital-crypto-flow", "Money Flow Grid", "#34d399", "#064e3b", 50],
      ["digital-alert-scan", "Alert Scanner", "#ef4444", "#450a0a", 58],
      ["digital-pixel-grid", "LCD Pixel Grid", "#cbd5e1", "#0f172a", 42],
    ],
  },
  {
    cat: "Horror",
    engine: "heartbeat",
    items: [
      ["horror-heartbeat", "Heartbeat Vignette", "#dc2626", "#000000", 65],
      ["horror-cold-asylum", "Cold Asylum", "#334155", "#020617", 72],
      ["horror-blood-edge", "Blood Edge", "#991b1b", "#09090b", 68],
      ["horror-flicker-dark", "Power Flicker", "#000000", "#3f3f46", 60],
      ["horror-toxic-green", "Toxic Night", "#166534", "#052e16", 62],
      ["horror-abyss", "Deep Abyss", "#09090b", "#1e1b4b", 76],
      ["horror-static-fear", "Signal Terror", "#71717a", "#000000", 66],
      ["horror-crimson-flash", "Crimson Pulse", "#be123c", "#000000", 58],
      ["horror-sepia-crypt", "Forgotten Crypt", "#57534e", "#0c0a09", 74],
      ["horror-shadow-creep", "Shadow Creep", "#000000", "#18181b", 78],
    ],
  },
  {
    cat: "Documentary",
    engine: "matte",
    items: [
      ["matte-fade", "Matte Film Fade", "#64748b", "#3f3f46", 55],
      ["doc-neutral-grade", "Doc Neutral", "#475569", "#0f172a", 38],
      ["doc-investigation", "Investigation Dark", "#1e293b", "#020617", 52],
      ["doc-archive-tone", "Archive Evidence", "#78716c", "#1c1917", 48],
      ["doc-history-fade", "History Channel", "#a8a29e", "#292524", 46],
      ["doc-crime-slate", "Crime File Slate", "#334155", "#0b0c10", 56],
      ["doc-courtroom", "Courtroom Tone", "#64748b", "#1f2937", 44],
      ["doc-war-report", "Field Report", "#71717a", "#18181b", 54],
      ["doc-nature-crisp", "Nature Crisp", "#15803d", "#052e16", 35],
      ["doc-spotlight", "Interview Focus", "#0f172a", "#d4a24c", 48],
    ],
  },
  {
    cat: "News Broadcast",
    engine: "flash-pulse",
    items: [
      ["news-breaking-edge", "Breaking Red Edge", "#dc2626", "#7f1d1d", 62],
      ["news-urgent-amber", "Urgent Alert Edge", "#f59e0b", "#78350f", 56],
      ["news-studio-blue", "Studio Desk Blue", "#2563eb", "#0f172a", 45],
      ["news-election-glow", "Election Night", "#3b82f6", "#ef4444", 54],
      ["news-live-vignette", "Live Broadcast", "#ef4444", "#09090b", 48],
      ["news-headline-wash", "Headline Tone", "#1e3a8a", "#020617", 42],
      ["news-weather-cool", "Weather Map Cool", "#0ea5e9", "#0c4a6e", 46],
      ["news-finance-green", "Market Desk Green", "#10b981", "#064e3b", 44],
      ["news-debate-split", "Debate Contrast", "#dc2626", "#1d4ed8", 50],
      ["news-special-gold", "Special Report Gold", "#d4a24c", "#1c1917", 52],
    ],
  },
  {
    cat: "Lens",
    engine: "bokeh",
    items: [
      ["bokeh-lights", "Bokeh Orbs", "#fcd34d", "#fb923c", 60],
      ["lens-blue-orb", "Cool Bokeh", "#7dd3fc", "#38bdf8", 55],
      ["lens-pink-bokeh", "City Neon Bokeh", "#f9a8d4", "#a855f7", 58],
      ["lens-champagne", "Champagne Orbs", "#fef3c7", "#d4a24c", 52],
      ["lens-anamorphic-streak", "Anamorphic Streak", "#38bdf8", "#0ea5e9", 56],
      ["lens-halo-ring", "Lens Halo Ring", "#fde68a", "#fb923c", 50],
      ["lens-rain-bokeh", "Wet Glass Bokeh", "#bae6fd", "#64748b", 54],
      ["lens-festive", "Festival Lights", "#fbbf24", "#f43f5e", 62],
      ["lens-soft-prism", "Soft Lens Prism", "#e0e7ff", "#f9a8d4", 44],
      ["lens-night-traffic", "Traffic Trails", "#ef4444", "#f59e0b", 58],
    ],
  },
  {
    cat: "Color",
    engine: "duotone",
    items: [
      ["duotone-sunset", "Duotone Sunset", "#f97316", "#7c3aed", 55],
      ["duotone-cool", "Duotone Teal", "#14b8a6", "#1e3a8a", 55],
      ["contrast-pop", "Contrast Pop", "#f8fafc", "#0f172a", 60],
      ["vignette-pulse", "Focus Vignette", "#64748b", "#050608", 65],
      ["rgb-split", "RGB Shift", "#ef4444", "#3b82f6", 45],
      ["color-gold-noir", "Gold & Noir", "#d4a24c", "#09090b", 58],
      ["color-cyber-pink", "Cyber Pink", "#ec4899", "#0891b2", 52],
      ["color-emerald-fade", "Emerald Shadows", "#10b981", "#0f172a", 46],
      ["color-crimson-noir", "Crimson Noir", "#e11d48", "#09090b", 56],
      ["color-royal-blue", "Royal Indigo", "#6366f1", "#1e1b4b", 50],
      ["color-peach-cream", "Peach Film", "#fdba74", "#7c2d12", 42],
      ["color-arctic-ice", "Arctic Ice", "#bae6fd", "#0369a1", 48],
    ],
  },
];

function makeSwatch(engine: EffectOverlayEngine, a: string, b: string): string {
  switch (engine) {
    case "grain":
      return `repeating-radial-gradient(circle at 22% 30%, ${a} 0 1px, ${b} 1px 4px)`;
    case "scanlines":
      return `repeating-linear-gradient(0deg, ${b} 0px, ${b} 2px, ${a} 2px, ${a} 4px)`;
    case "rain":
      return `repeating-linear-gradient(110deg, ${b} 0px, ${b} 7px, ${a} 7px, ${a} 8px)`;
    case "speedlines":
      return `repeating-conic-gradient(from 0deg, ${b} 0deg 10deg, ${a} 10deg 13deg)`;
    case "bokeh":
    case "dust":
      return `radial-gradient(circle at 28% 35%, ${a} 0 14%, transparent 15%), radial-gradient(circle at 72% 64%, ${b} 0 18%, transparent 19%), #14161f`;
    case "glitch":
    case "rgb":
      return `linear-gradient(180deg, ${a} 0 26%, #111827 26% 52%, ${b} 52% 78%, #111827 78%)`;
    case "letterbox":
      return `linear-gradient(180deg, ${a} 0 18%, ${b} 50%, ${a} 82% 100%)`;
    case "tiltshift":
      return `linear-gradient(180deg, ${a} 0%, ${b} 46%, ${b} 54%, ${a} 100%)`;
    case "mirror":
      return `linear-gradient(90deg, ${a}, ${b} 48%, #ffffff 50%, ${b} 52%, ${a})`;
    case "heartbeat":
    case "vignette":
      return `radial-gradient(circle, #475569 22%, ${a} 66%, ${b} 100%)`;
    default:
      return `linear-gradient(135deg, ${a}, ${b})`;
  }
}

export const STUDIO_EFFECTS_LIBRARY: StudioEffectDef[] = SEEDS.flatMap((seed) =>
  seed.items.map(([id, label, colorA, colorB, defaultIntensity = 55, blend, labelBadge]) => ({
    id,
    label,
    category: seed.cat,
    defaultIntensity,
    swatch: makeSwatch(seed.engine, colorA, colorB),
    spec: {
      engine: seed.engine,
      colorA,
      colorB,
      blend,
      labelBadge,
    },
  }))
);

export const EFFECT_CATEGORIES: EffectCategory[] = Array.from(
  new Set(STUDIO_EFFECTS_LIBRARY.map((e) => e.category))
);

export const STUDIO_EFFECT_MAP: Record<string, StudioEffectDef> = Object.fromEntries(
  STUDIO_EFFECTS_LIBRARY.map((e) => [e.id, e])
);
