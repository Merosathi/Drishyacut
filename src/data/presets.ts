import {
  AspectRatio,
  AudioEffectId,
  AudioFadeCurve,
  BackgroundRemovalConfig,
  BlendModeType,
  CanvasPresetId,
  ColorAdjustments,
  ColorFilterId,
  ExportResolution,
  MediaAsset,
  MotionPreset,
  PhotoTemplateId,
  ProjectState,
  TextTemplateId,
  TrackControls,
  TransitionType,
  VideoEffectId,
} from "../types/editor";

export const BUILT_IN_MEDIA: MediaAsset[] = [
  {
    id: "builtin-himalaya",
    name: "Annapurna Sunrise",
    type: "image",
    url: "/src/assets/images/himalaya_sunrise_hero_1798732879623.jpg",
    thumbnailUrl: "/src/assets/images/himalaya_sunrise_hero_1798732879623.jpg",
    duration: 4.5,
    isBuiltIn: true,
  },
  {
    id: "builtin-kathmandu",
    name: "Kathmandu Durbar",
    type: "image",
    url: "/src/assets/images/kathmandu_durbar_street_1798732879725.jpg",
    thumbnailUrl: "/src/assets/images/kathmandu_durbar_street_1798732879725.jpg",
    duration: 4.0,
    isBuiltIn: true,
  },
  {
    id: "builtin-pokhara",
    name: "Phewa Lake, Pokhara",
    type: "image",
    url: "/src/assets/images/phewa_lake_pokhara_1798732879430.jpg",
    thumbnailUrl: "/src/assets/images/phewa_lake_pokhara_1798732879430.jpg",
    duration: 4.5,
    isBuiltIn: true,
  },
  {
    id: "builtin-ilam",
    name: "Ilam Tea Gardens",
    type: "image",
    url: "/src/assets/images/nepali_tea_garden_1798732880994.jpg",
    thumbnailUrl: "/src/assets/images/nepali_tea_garden_1798732880994.jpg",
    duration: 4.0,
    isBuiltIn: true,
  },
  {
    id: "builtin-flags",
    name: "Prayer Flags",
    type: "image",
    url: "/src/assets/images/mountain_prayer_flags_1798732881006.jpg",
    thumbnailUrl: "/src/assets/images/mountain_prayer_flags_1798732881006.jpg",
    duration: 3.5,
    isBuiltIn: true,
  },
  {
    id: "builtin-artisan",
    name: "Bhaktapur Craft",
    type: "image",
    url: "/src/assets/images/kathmandu_artisan_studio_1798732881832.jpg",
    thumbnailUrl: "/src/assets/images/kathmandu_artisan_studio_1798732881832.jpg",
    duration: 4.0,
    isBuiltIn: true,
  },
];

export const DEFAULT_ADJUSTMENTS: ColorAdjustments = {
  brightness: 100,
  contrast: 100,
  saturation: 100,
  temperature: 0,
  fade: 0,
  blur: 0,
  sepia: 0,
  vignette: 0,
};

export const DEFAULT_BG_REMOVAL: BackgroundRemovalConfig = {
  enabled: false,
  mode: "chroma",
  keyColor: "#00c853",
  tolerance: 34,
  softness: 12,
  replaceType: "blur",
  bgColor: "#0b0c10",
  bgGradient: "studio-dark",
};

export const DEFAULT_TRACK_CONTROLS: TrackControls = {
  videoHidden: false,
  videoLocked: false,
  layersHidden: false,
  layersLocked: false,
  textHidden: false,
  textLocked: false,
  audioMuted: false,
  audioLocked: false,
};

export interface CanvasPreset {
  id: CanvasPresetId;
  label: string;
  platform: string;
  aspectRatio: AspectRatio;
  width: number;
  height: number;
  ratioLabel: string;
}

export const CANVAS_PRESETS: CanvasPreset[] = [
  { id: "youtube", label: "YouTube", platform: "YouTube / Landscape", aspectRatio: "16:9", width: 1920, height: 1080, ratioLabel: "16:9" },
  { id: "tiktok", label: "TikTok / Reels", platform: "TikTok / Shorts / Reels", aspectRatio: "9:16", width: 1080, height: 1920, ratioLabel: "9:16" },
  { id: "facebook-post", label: "Facebook Post", platform: "Facebook / IG Feed", aspectRatio: "4:5", width: 1080, height: 1350, ratioLabel: "4:5" },
  { id: "square", label: "Square", platform: "Instagram / Facebook", aspectRatio: "1:1", width: 1080, height: 1080, ratioLabel: "1:1" },
  { id: "facebook-cover", label: "FB Cover", platform: "Facebook Banner", aspectRatio: "custom", width: 1640, height: 624, ratioLabel: "Banner" },
  { id: "cinema", label: "Cinema Wide", platform: "Ultrawide Film", aspectRatio: "21:9", width: 2560, height: 1080, ratioLabel: "21:9" },
];

export const BLEND_MODES: Array<{ id: BlendModeType; label: string }> = [
  { id: "source-over", label: "Normal" },
  { id: "screen", label: "Screen" },
  { id: "multiply", label: "Multiply" },
  { id: "overlay", label: "Overlay" },
  { id: "lighten", label: "Lighten" },
  { id: "darken", label: "Darken" },
  { id: "hard-light", label: "Hard Light" },
];

export const BG_GRADIENT_PRESETS: Array<{ id: string; label: string; colors: [string, string] }> = [
  { id: "studio-dark", label: "Studio Dark", colors: ["#181c28", "#07080c"] },
  { id: "sunset", label: "Sunset Glow", colors: ["#e85d35", "#241226"] },
  { id: "ocean", label: "Deep Ocean", colors: ["#0e7490", "#081421"] },
  { id: "emerald", label: "Forest Mist", colors: ["#15803d", "#071a14"] },
];

export const AUDIO_EFFECTS: Array<{
  id: AudioEffectId;
  label: string;
  description: string;
  category: "clean" | "podcast" | "creative";
}> = [
  { id: "none", label: "Original", description: "Bypass all FX", category: "clean" },
  { id: "clean-all", label: "1-Click Clean", description: "Noise + Echo + Hum", category: "clean" },
  { id: "de-noise", label: "De-Noise", description: "Cut hiss & rumble", category: "clean" },
  { id: "de-echo", label: "De-Echo", description: "Tame room echo", category: "clean" },
  { id: "voice-isolate", label: "Voice Isolate", description: "Focus vocal band", category: "clean" },
  { id: "podcast-studio", label: "Podcast Pro", description: "Studio mic polish", category: "podcast" },
  { id: "podcast-warm", label: "FM Radio Warm", description: "Deep rich voice", category: "podcast" },
  { id: "podcast-crisp", label: "News Anchor", description: "Clear narration", category: "podcast" },
  { id: "vocal-clarity", label: "Voice Clear", description: "Presence lift", category: "podcast" },
  { id: "warm-radio", label: "Warm Broadcast", description: "Smooth leveled tone", category: "podcast" },
  { id: "bass-boost", label: "Bass Boost", description: "Deep low end", category: "creative" },
  { id: "bright-treble", label: "Crisp Air", description: "Bright high shelf", category: "creative" },
  { id: "telephone", label: "Phone Lo-Fi", description: "Vintage band-pass", category: "creative" },
  { id: "echo", label: "Studio Echo", description: "Soft rhythmic delay", category: "creative" },
  { id: "reverb", label: "Hall Reverb", description: "Spacious room tail", category: "creative" },
];

export const AUDIO_FADE_CURVES: Array<{ id: AudioFadeCurve; label: string }> = [
  { id: "linear", label: "Linear" },
  { id: "smooth", label: "Smooth S" },
  { id: "exponential", label: "Deep Curve" },
];

export interface VideoEffectPreset {
  id: VideoEffectId;
  label: string;
  category: "Light" | "Retro" | "Stylized" | "Motion";
  defaultIntensity: number;
  swatch: string;
}

export const VIDEO_EFFECTS: VideoEffectPreset[] = [
  { id: "cinema-bloom", label: "Cinema Bloom", category: "Light", defaultIntensity: 55, swatch: "radial-gradient(circle at 60% 35%, #ffe6b8, #4b3828 60%, #12100e)" },
  { id: "light-leak", label: "Light Leak", category: "Light", defaultIntensity: 60, swatch: "linear-gradient(125deg, #ff7e47 0%, #c94a3c 38%, #16141a 78%)" },
  { id: "warm-flare", label: "Sun Flare", category: "Light", defaultIntensity: 55, swatch: "radial-gradient(circle at 18% 20%, #ffd27d, #e87a3d 35%, #161822 75%)" },
  { id: "soft-glow", label: "Soft Glow", category: "Light", defaultIntensity: 50, swatch: "radial-gradient(circle, #dbeafe, #475569 58%, #0f172a)" },
  { id: "bokeh-lights", label: "Bokeh Orbs", category: "Light", defaultIntensity: 60, swatch: "radial-gradient(circle at 30% 30%, #fcd34d 0 18%, transparent 19%), radial-gradient(circle at 75% 65%, #fb923c 0 22%, transparent 23%), #14161f" },
  { id: "golden-dust", label: "Golden Dust", category: "Light", defaultIntensity: 55, swatch: "radial-gradient(circle at 40% 45%, #f5d08a 0 6%, transparent 7%), radial-gradient(circle at 70% 25%, #f5d08a 0 5%, transparent 6%), linear-gradient(135deg, #272017, #111015)" },
  { id: "film-grain", label: "Film Grain", category: "Retro", defaultIntensity: 48, swatch: "repeating-radial-gradient(circle at 20% 30%, #52525b 0 1px, #1f1f24 1px 4px)" },
  { id: "vhs-retro", label: "VHS Scanlines", category: "Retro", defaultIntensity: 55, swatch: "repeating-linear-gradient(0deg, #1b1d26 0px, #1b1d26 2px, #2d3140 2px, #2d3140 4px)" },
  { id: "matte-fade", label: "Matte Film Fade", category: "Retro", defaultIntensity: 55, swatch: "linear-gradient(135deg, #64748b, #3f3f46)" },
  { id: "sepia-classic", label: "Warm Archive", category: "Retro", defaultIntensity: 65, swatch: "linear-gradient(135deg, #8c6b48, #3d2c1e)" },
  { id: "duotone-sunset", label: "Duotone Sunset", category: "Stylized", defaultIntensity: 55, swatch: "linear-gradient(135deg, #f97316, #7c3aed)" },
  { id: "duotone-cool", label: "Duotone Teal", category: "Stylized", defaultIntensity: 55, swatch: "linear-gradient(135deg, #14b8a6, #1e3a8a)" },
  { id: "contrast-pop", label: "Contrast Pop", category: "Stylized", defaultIntensity: 60, swatch: "linear-gradient(135deg, #f8fafc, #0f172a)" },
  { id: "vignette-pulse", label: "Focus Vignette", category: "Stylized", defaultIntensity: 65, swatch: "radial-gradient(circle, #64748b 25%, #050608 85%)" },
  { id: "blur-edges", label: "Tilt-Shift Soft", category: "Stylized", defaultIntensity: 60, swatch: "linear-gradient(180deg, #0b0d14 0%, #64748b 45%, #64748b 55%, #0b0d14 100%)" },
  { id: "mirror-split", label: "Mirror Split", category: "Stylized", defaultIntensity: 100, swatch: "linear-gradient(90deg, #3b82f6, #1e293b 49%, #ffffff 50%, #1e293b 51%, #3b82f6)" },
  { id: "rgb-split", label: "RGB Shift", category: "Motion", defaultIntensity: 45, swatch: "linear-gradient(90deg, #ef4444, #22c55e 50%, #3b82f6)" },
  { id: "glitch-lite", label: "Glitch Pulse", category: "Motion", defaultIntensity: 50, swatch: "linear-gradient(180deg, #ec4899 0 25%, #111827 25% 50%, #06b6d4 50% 75%, #111827 75%)" },
  { id: "rain-streak", label: "Cinema Rain", category: "Motion", defaultIntensity: 55, swatch: "repeating-linear-gradient(110deg, #121826 0px, #121826 8px, #475569 8px, #475569 9px)" },
  { id: "speed-lines", label: "Speed Lines", category: "Motion", defaultIntensity: 50, swatch: "repeating-conic-gradient(from 0deg, #1e293b 0deg 10deg, #94a3b8 10deg 12deg)" },
];

export interface TransitionPreset {
  id: TransitionType;
  label: string;
  category: "Basic" | "Slide" | "Zoom" | "Cinema";
}

export const TRANSITION_PRESETS: TransitionPreset[] = [
  { id: "none", label: "Cut", category: "Basic" },
  { id: "dissolve", label: "Cross Dissolve", category: "Basic" },
  { id: "fade", label: "Fade Black", category: "Basic" },
  { id: "flash-white", label: "Flash White", category: "Cinema" },
  { id: "flash-black", label: "Dip Black", category: "Cinema" },
  { id: "blur-fade", label: "Blur Dissolve", category: "Cinema" },
  { id: "slide-left", label: "Slide Left", category: "Slide" },
  { id: "slide-right", label: "Slide Right", category: "Slide" },
  { id: "slide-up", label: "Slide Up", category: "Slide" },
  { id: "slide-down", label: "Slide Down", category: "Slide" },
  { id: "wipe-left", label: "Linear Wipe", category: "Slide" },
  { id: "zoom-in", label: "Zoom In", category: "Zoom" },
  { id: "zoom-out", label: "Zoom Out", category: "Zoom" },
  { id: "circle-open", label: "Circle Iris", category: "Cinema" },
  { id: "spin-zoom", label: "Spin Zoom", category: "Zoom" },
];

export interface PhotoTemplatePreset {
  id: PhotoTemplateId;
  label: string;
  description: string;
  defaultMotion: MotionPreset;
  defaultCaption?: string;
}

export const PHOTO_TEMPLATES: PhotoTemplatePreset[] = [
  { id: "full-bleed", label: "Full Bleed", description: "Edge-to-edge clean frame", defaultMotion: "zoom-in" },
  { id: "polaroid", label: "Polaroid Card", description: "Classic white frame & caption", defaultMotion: "zoom-in", defaultCaption: "Himalayan Memories" },
  { id: "cinema-letterbox", label: "Cinema Bars", description: "Anamorphic widescreen bars", defaultMotion: "pan-right" },
  { id: "magazine-cover", label: "Magazine Cover", description: "Editorial border & masthead", defaultMotion: "zoom-out", defaultCaption: "Travel Issue · 2026" },
  { id: "film-strip", label: "35mm Film Strip", description: "Sprocket holes & vintage label", defaultMotion: "pan-left" },
  { id: "split-duo", label: "Split Duo", description: "Two photos side by side", defaultMotion: "static" },
  { id: "collage-trio", label: "Collage Trio", description: "Balanced 3-photo layout", defaultMotion: "static" },
  { id: "gallery-matte", label: "Gallery Matte", description: "Minimal museum border", defaultMotion: "zoom-in" },
  { id: "rounded-card", label: "Rounded Card", description: "Soft card on blur backdrop", defaultMotion: "zoom-out" },
  { id: "shadow-float", label: "Floating Frame", description: "Elevated drop-shadow print", defaultMotion: "zoom-in" },
  { id: "editorial-split", label: "Editorial Split", description: "Bold graphic side stripe", defaultMotion: "pan-right", defaultCaption: "Visual Story" },
  { id: "vintage-border", label: "Vintage Print", description: "Warm double-lined border", defaultMotion: "zoom-in" },
  { id: "diagonal-frame", label: "Diagonal Accent", description: "Modern angled ribbon corners", defaultMotion: "pan-right", defaultCaption: "Featured" },
  { id: "warm-vignette", label: "Warm Vignette", description: "Dramatic golden falloff", defaultMotion: "tilt-up" },
];

export interface TextTemplatePreset {
  id: TextTemplateId;
  label: string;
  category: "Titles" | "Captions" | "Social" | "News" | "Styled";
  sampleText: string;
  sampleSubtitle?: string;
  fontSize: number;
  x: number;
  y: number;
  color: string;
  accentColor: string;
  bgColor: string;
  bgOpacity: number;
  align: "left" | "center" | "right";
  bold: boolean;
  shadow: boolean;
  animation: "none" | "fade" | "slide-up" | "slide-down" | "pop" | "typewriter";
}

export const TEXT_TEMPLATES: TextTemplatePreset[] = [
  { id: "cinematic-title", label: "Cinematic Title", category: "Titles", sampleText: "Journey Through Nepal", sampleSubtitle: "Mountains, culture, and timeless horizons", fontSize: 64, x: 0.5, y: 0.48, color: "#ffffff", accentColor: "#e85d35", bgColor: "#000000", bgOpacity: 0, align: "center", bold: true, shadow: true, animation: "fade" },
  { id: "editorial-header", label: "Editorial Chapter", category: "Titles", sampleText: "Chapter 01 · Dawn", sampleSubtitle: "Documentary Series", fontSize: 48, x: 0.5, y: 0.24, color: "#f5f5f4", accentColor: "#d4a24c", bgColor: "#000000", bgOpacity: 0, align: "center", bold: true, shadow: true, animation: "slide-down" },
  { id: "gold-luxury", label: "Gold Luxury", category: "Titles", sampleText: "GOLDEN HOUR", sampleSubtitle: "Signature Edition", fontSize: 58, x: 0.5, y: 0.5, color: "#f5d08a", accentColor: "#d4a24c", bgColor: "#0b0c10", bgOpacity: 60, align: "center", bold: true, shadow: true, animation: "fade" },
  { id: "split-bar", label: "Split Bar Title", category: "Titles", sampleText: "BEYOND THE PEAKS", sampleSubtitle: "4K Travel Film", fontSize: 52, x: 0.5, y: 0.5, color: "#ffffff", accentColor: "#e85d35", bgColor: "#0e1015", bgOpacity: 85, align: "center", bold: true, shadow: false, animation: "slide-up" },
  { id: "chapter-marker", label: "Chapter Marker", category: "Titles", sampleText: "PART TWO: THE VALLEY", sampleSubtitle: "Kathmandu · 06:30 AM", fontSize: 40, x: 0.34, y: 0.22, color: "#ffffff", accentColor: "#d4a24c", bgColor: "#11131a", bgOpacity: 80, align: "left", bold: true, shadow: false, animation: "slide-up" },

  { id: "minimal-subtitle", label: "Clean Subtitle", category: "Captions", sampleText: "नेपाली अडिओबाट सिधै बनेको क्याप्सन।", fontSize: 38, x: 0.5, y: 0.87, color: "#f8fafc", accentColor: "#e85d35", bgColor: "#000000", bgOpacity: 68, align: "center", bold: false, shadow: true, animation: "fade" },
  { id: "podcast-caption", label: "Podcast Caption", category: "Captions", sampleText: "Let's dive into today's story", fontSize: 42, x: 0.5, y: 0.82, color: "#ffffff", accentColor: "#f59e0b", bgColor: "#000000", bgOpacity: 74, align: "center", bold: true, shadow: true, animation: "pop" },
  { id: "karaoke-box", label: "Karaoke Highlight", category: "Captions", sampleText: "WATCH TILL THE END", fontSize: 46, x: 0.5, y: 0.8, color: "#0b0c10", accentColor: "#facc15", bgColor: "#facc15", bgOpacity: 96, align: "center", bold: true, shadow: false, animation: "pop" },
  { id: "glass-card", label: "Glass Card", category: "Captions", sampleText: "Peaceful mornings in Pokhara", sampleSubtitle: "Recorded on location", fontSize: 38, x: 0.5, y: 0.78, color: "#ffffff", accentColor: "#60a5fa", bgColor: "#1e293b", bgOpacity: 58, align: "center", bold: true, shadow: true, animation: "fade" },

  { id: "bold-reel", label: "Reels Pop", category: "Social", sampleText: "DON'T MISS THIS!", fontSize: 58, x: 0.5, y: 0.45, color: "#fef08a", accentColor: "#e85d35", bgColor: "#0f172a", bgOpacity: 0, align: "center", bold: true, shadow: true, animation: "pop" },
  { id: "outline-impact", label: "Bold Outline", category: "Social", sampleText: "EPIC VIEW", fontSize: 72, x: 0.5, y: 0.5, color: "#ffffff", accentColor: "#e85d35", bgColor: "#000000", bgOpacity: 0, align: "center", bold: true, shadow: false, animation: "pop" },
  { id: "subscribe-cta", label: "Subscribe CTA", category: "Social", sampleText: "SUBSCRIBE FOR MORE", sampleSubtitle: "Like · Share · Comment", fontSize: 34, x: 0.5, y: 0.84, color: "#ffffff", accentColor: "#dc2626", bgColor: "#dc2626", bgOpacity: 95, align: "center", bold: true, shadow: true, animation: "pop" },
  { id: "sticker-badge", label: "Story Tag", category: "Social", sampleText: "NEW EPISODE · 2026", fontSize: 30, x: 0.22, y: 0.14, color: "#0b0c10", accentColor: "#e85d35", bgColor: "#f5efe6", bgOpacity: 96, align: "center", bold: true, shadow: false, animation: "pop" },
  { id: "stat-callout", label: "Stat Callout", category: "Social", sampleText: "4,130m", sampleSubtitle: "Annapurna Base Camp", fontSize: 64, x: 0.24, y: 0.72, color: "#ffffff", accentColor: "#2d9b8f", bgColor: "#0f1117", bgOpacity: 82, align: "left", bold: true, shadow: false, animation: "slide-up" },

  { id: "lower-third-news", label: "Lower Third", category: "News", sampleText: "Main Report Special", sampleSubtitle: "Live Desk · Kathmandu", fontSize: 38, x: 0.34, y: 0.82, color: "#ffffff", accentColor: "#e85d35", bgColor: "#111318", bgOpacity: 90, align: "left", bold: true, shadow: false, animation: "slide-up" },
  { id: "breaking-banner", label: "Breaking Banner", category: "News", sampleText: "Latest Update: Top Headlines Today", sampleSubtitle: "BREAKING", fontSize: 36, x: 0.5, y: 0.86, color: "#ffffff", accentColor: "#dc2626", bgColor: "#18181b", bgOpacity: 94, align: "center", bold: true, shadow: true, animation: "slide-up" },
  { id: "ticker-scroll", label: "News Ticker", category: "News", sampleText: "LIVE UPDATE · Multi-layer desktop editing ready · Drag effects directly onto clips or layers!", fontSize: 30, x: 0.5, y: 0.93, color: "#ffffff", accentColor: "#e85d35", bgColor: "#14161f", bgOpacity: 94, align: "left", bold: false, shadow: false, animation: "none" },
  { id: "date-location", label: "Location Pin", category: "News", sampleText: "Pokhara, Nepal", sampleSubtitle: "06:15 AM Local Time", fontSize: 34, x: 0.24, y: 0.16, color: "#ffffff", accentColor: "#2d9b8f", bgColor: "#0f1117", bgOpacity: 78, align: "left", bold: true, shadow: true, animation: "typewriter" },

  { id: "quote-card", label: "Quote Card", category: "Styled", sampleText: "“Travel turns moments into lasting stories.”", sampleSubtitle: "— Field Notes", fontSize: 36, x: 0.5, y: 0.5, color: "#f8fafc", accentColor: "#d4a24c", bgColor: "#0b0c10", bgOpacity: 82, align: "center", bold: false, shadow: false, animation: "fade" },
  { id: "gradient-glow", label: "Accent Highlight", category: "Styled", sampleText: "BEST MOMENTS", fontSize: 54, x: 0.5, y: 0.5, color: "#ffffff", accentColor: "#e85d35", bgColor: "#e85d35", bgOpacity: 90, align: "center", bold: true, shadow: true, animation: "pop" },
  { id: "neon-cyber", label: "Neon Glow", category: "Styled", sampleText: "NIGHT VIBES", sampleSubtitle: "City Lights Edition", fontSize: 56, x: 0.5, y: 0.5, color: "#e0f2fe", accentColor: "#38bdf8", bgColor: "#082f49", bgOpacity: 0, align: "center", bold: true, shadow: true, animation: "fade" },
  { id: "retro-synth", label: "Retro Tape", category: "Styled", sampleText: "REWIND 1998", sampleSubtitle: "REC ● 00:12:04", fontSize: 52, x: 0.5, y: 0.5, color: "#fde047", accentColor: "#f43f5e", bgColor: "#1e1b4b", bgOpacity: 76, align: "center", bold: true, shadow: true, animation: "typewriter" },
  { id: "newspaper-cut", label: "Press Cutout", category: "Styled", sampleText: "SPECIAL FEATURE", sampleSubtitle: "Edition No. 14", fontSize: 44, x: 0.5, y: 0.45, color: "#18181b", accentColor: "#e85d35", bgColor: "#f4f0e8", bgOpacity: 98, align: "center", bold: true, shadow: true, animation: "slide-up" },
  { id: "handwritten-note", label: "Journal Note", category: "Styled", sampleText: "Saved in memory", sampleSubtitle: "October · Himalaya", fontSize: 42, x: 0.5, y: 0.72, color: "#fef3c7", accentColor: "#f59e0b", bgColor: "#292524", bgOpacity: 62, align: "center", bold: false, shadow: true, animation: "typewriter" },
];

export interface ColorFilterPreset {
  id: ColorFilterId;
  label: string;
  adjustments: ColorAdjustments;
}

export const COLOR_FILTERS: ColorFilterPreset[] = [
  { id: "original", label: "Original", adjustments: { ...DEFAULT_ADJUSTMENTS } },
  { id: "himalayan-crisp", label: "Crisp Air", adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 104, contrast: 112, saturation: 110, vignette: 18 } },
  { id: "golden-kathmandu", label: "Golden Warm", adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 103, contrast: 108, saturation: 118, temperature: 22, sepia: 18, vignette: 24 } },
  { id: "emerald-ilam", label: "Emerald Green", adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 100, contrast: 110, saturation: 128, temperature: -6, sepia: 4, vignette: 15 } },
  { id: "teal-orange", label: "Teal & Orange", adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 102, contrast: 118, saturation: 124, temperature: 12, sepia: 12, vignette: 26 } },
  { id: "crisp-hdr", label: "Sharp HDR", adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 106, contrast: 124, saturation: 116, vignette: 12 } },
  { id: "soft-pastel", label: "Soft Pastel", adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 108, contrast: 90, saturation: 85, fade: 18, sepia: 8, vignette: 8 } },
  { id: "vintage-film", label: "Vintage Film", adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 98, contrast: 96, saturation: 78, fade: 22, sepia: 38, vignette: 42 } },
  { id: "noir-mono", label: "Noir B&W", adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 102, contrast: 126, saturation: 0, vignette: 35 } },
  { id: "warm-sunset", label: "Sunset", adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 104, contrast: 106, saturation: 124, temperature: 30, sepia: 24, vignette: 20 } },
  { id: "moody-slate", label: "Moody Cinema", adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 92, contrast: 118, saturation: 82, temperature: -16, fade: 12, vignette: 45 } },
  { id: "cyber-cool", label: "Cool Slate", adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 98, contrast: 116, saturation: 94, temperature: -26, vignette: 30 } },
];

export const MOTION_PRESETS: Array<{ id: MotionPreset; label: string }> = [
  { id: "static", label: "Static" },
  { id: "zoom-in", label: "Zoom In" },
  { id: "zoom-out", label: "Zoom Out" },
  { id: "pan-left", label: "Pan Left" },
  { id: "pan-right", label: "Pan Right" },
  { id: "tilt-up", label: "Tilt Up" },
];

export function computeExportDimensions(
  canvasWidth: number,
  canvasHeight: number,
  resolution: ExportResolution,
  customWidth?: number,
  customHeight?: number
): { width: number; height: number } {
  const safeW = Math.max(160, canvasWidth || 1920);
  const safeH = Math.max(160, canvasHeight || 1080);

  if (resolution === "custom") {
    const cw = Math.max(160, Math.min(4096, customWidth || safeW));
    const ch = Math.max(160, Math.min(4096, customHeight || safeH));
    return {
      width: Math.max(2, Math.round(cw / 2) * 2),
      height: Math.max(2, Math.round(ch / 2) * 2),
    };
  }

  if (resolution === "source") {
    return {
      width: Math.max(2, Math.round(safeW / 2) * 2),
      height: Math.max(2, Math.round(safeH / 2) * 2),
    };
  }

  const maxTargetLongEdge: Record<Exclude<ExportResolution, "custom" | "source">, number> = {
    "480p": 854,
    "720p": 1280,
    "1080p": 1920,
    "2k": 2560,
    "4k": 3840,
  };

  const target = maxTargetLongEdge[resolution];
  const longEdge = Math.max(safeW, safeH);
  const scale = target / longEdge;

  return {
    width: Math.max(2, Math.round((safeW * scale) / 2) * 2),
    height: Math.max(2, Math.round((safeH * scale) / 2) * 2),
  };
}

export function createInitialProject(): ProjectState {
  const [himalaya, kathmandu, pokhara, ilam, flags] = BUILT_IN_MEDIA;

  return {
    title: "Himalaya Travel Film",
    canvasPreset: "youtube",
    aspectRatio: "16:9",
    canvasWidth: 1920,
    canvasHeight: 1080,
    bgColor: "#050608",
    mediaLibrary: [...BUILT_IN_MEDIA],
    clips: [
      {
        id: "clip-1",
        assetId: himalaya.id,
        type: "image",
        name: himalaya.name,
        url: himalaya.url,
        duration: 4.5,
        trimStart: 0,
        sourceDuration: 4.5,
        fit: "cover",
        motion: "zoom-in",
        photoTemplate: "cinema-letterbox",
        filter: "himalayan-crisp",
        adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 104, contrast: 112, saturation: 110, vignette: 18 },
        effects: [{ id: "light-leak", intensity: 35 }],
        bgRemoval: { ...DEFAULT_BG_REMOVAL },
        scale: 100,
        rotation: 0,
        flipH: false,
        flipV: false,
        opacity: 100,
        speed: 1,
        muted: false,
        volume: 100,
        transitionOut: { type: "dissolve", duration: 0.9 },
      },
      {
        id: "clip-2",
        assetId: kathmandu.id,
        type: "image",
        name: kathmandu.name,
        url: kathmandu.url,
        duration: 4.2,
        trimStart: 0,
        sourceDuration: 4.2,
        fit: "cover",
        motion: "pan-right",
        photoTemplate: "full-bleed",
        filter: "golden-kathmandu",
        adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 103, contrast: 108, saturation: 118, temperature: 22, sepia: 18, vignette: 24 },
        effects: [{ id: "golden-dust", intensity: 40 }],
        bgRemoval: { ...DEFAULT_BG_REMOVAL },
        scale: 100,
        rotation: 0,
        flipH: false,
        flipV: false,
        opacity: 100,
        speed: 1,
        muted: false,
        volume: 100,
        transitionOut: { type: "slide-left", duration: 0.8 },
      },
      {
        id: "clip-3",
        assetId: pokhara.id,
        type: "image",
        name: pokhara.name,
        url: pokhara.url,
        duration: 4.2,
        trimStart: 0,
        sourceDuration: 4.2,
        fit: "cover",
        motion: "zoom-out",
        photoTemplate: "polaroid",
        templateCaption: "Phewa Lake Sunrise",
        filter: "original",
        adjustments: { ...DEFAULT_ADJUSTMENTS },
        effects: [],
        bgRemoval: { ...DEFAULT_BG_REMOVAL },
        scale: 100,
        rotation: 0,
        flipH: false,
        flipV: false,
        opacity: 100,
        speed: 1,
        muted: false,
        volume: 100,
        transitionOut: { type: "circle-open", duration: 0.9 },
      },
      {
        id: "clip-4",
        assetId: ilam.id,
        type: "image",
        name: ilam.name,
        url: ilam.url,
        duration: 4.2,
        trimStart: 0,
        sourceDuration: 4.2,
        fit: "cover",
        motion: "pan-left",
        photoTemplate: "full-bleed",
        filter: "emerald-ilam",
        adjustments: { ...DEFAULT_ADJUSTMENTS, brightness: 100, contrast: 110, saturation: 128, temperature: -6, vignette: 15 },
        effects: [{ id: "cinema-bloom", intensity: 35 }],
        bgRemoval: { ...DEFAULT_BG_REMOVAL },
        scale: 100,
        rotation: 0,
        flipH: false,
        flipV: false,
        opacity: 100,
        speed: 1,
        muted: false,
        volume: 100,
        transitionOut: { type: "fade", duration: 0.7 },
      },
    ],
    layers: [
      {
        id: "layer-1",
        assetId: flags.id,
        type: "image",
        name: "Prayer Flags PiP",
        url: flags.url,
        startTime: 4.8,
        duration: 3.4,
        trimStart: 0,
        sourceDuration: 3.5,
        x: 0.8,
        y: 0.28,
        scale: 0.26,
        rotation: 0,
        opacity: 96,
        borderRadius: 14,
        shadow: true,
        flipH: false,
        flipV: false,
        blendMode: "source-over",
        filter: "himalayan-crisp",
        adjustments: { ...DEFAULT_ADJUSTMENTS, contrast: 112, saturation: 115 },
        bgRemoval: { ...DEFAULT_BG_REMOVAL },
        visible: true,
        locked: false,
      },
    ],
    texts: [
      {
        id: "text-1",
        templateId: "cinematic-title",
        text: "Journey Through Nepal",
        subtitle: "Mountains, heritage, and serene valleys",
        startTime: 0.4,
        duration: 3.6,
        x: 0.5,
        y: 0.48,
        fontSize: 64,
        color: "#ffffff",
        accentColor: "#e85d35",
        bgColor: "#000000",
        bgOpacity: 0,
        align: "center",
        bold: true,
        shadow: true,
        animation: "fade",
        opacity: 100,
      },
      {
        id: "text-2",
        templateId: "lower-third-news",
        text: "Kathmandu Durbar Square",
        subtitle: "Living architecture & craft",
        startTime: 4.1,
        duration: 3.4,
        x: 0.34,
        y: 0.82,
        fontSize: 38,
        color: "#ffffff",
        accentColor: "#e85d35",
        bgColor: "#111318",
        bgOpacity: 88,
        align: "left",
        bold: true,
        shadow: false,
        animation: "slide-up",
        opacity: 100,
      },
    ],
    audioTracks: [],
    markers: [
      { id: "marker-1", time: 4.1, label: "City Intro", color: "#d4a24c" },
    ],
    trackControls: { ...DEFAULT_TRACK_CONTROLS },
  };
}
