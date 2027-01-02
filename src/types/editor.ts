export type AspectRatio = "16:9" | "9:16" | "1:1" | "4:5" | "21:9" | "custom";

export type CanvasPresetId =
  | "youtube"
  | "tiktok"
  | "facebook-post"
  | "facebook-cover"
  | "square"
  | "cinema"
  | "custom";

export type MediaType = "image" | "video" | "audio";

export type PreviewQuality = "smooth" | "balanced" | "sharp";

export type ExportResolution = "480p" | "720p" | "1080p" | "2k" | "4k" | "source" | "custom";

export type ExportFormat =
  | "h264"
  | "hevc"
  | "webm-vp9"
  | "webm-vp8"
  | "wav"
  | "png"
  | "jpeg";

export type ExportSpeedPreset = "turbo" | "balanced" | "quality";

export type BlendModeType =
  | "source-over"
  | "screen"
  | "multiply"
  | "overlay"
  | "lighten"
  | "darken"
  | "hard-light";

export type MotionPreset =
  | "static"
  | "zoom-in"
  | "zoom-out"
  | "pan-left"
  | "pan-right"
  | "tilt-up";

export type TransitionType =
  | "none"
  | "fade"
  | "dissolve"
  | "slide-left"
  | "slide-right"
  | "slide-up"
  | "slide-down"
  | "zoom-in"
  | "zoom-out"
  | "wipe-left"
  | "circle-open"
  | "flash-white"
  | "flash-black"
  | "blur-fade"
  | "spin-zoom"
  | (string & {});

export type VideoEffectId =
  | "film-grain"
  | "light-leak"
  | "golden-dust"
  | "bokeh-lights"
  | "cinema-bloom"
  | "soft-glow"
  | "vhs-retro"
  | "rgb-split"
  | "glitch-lite"
  | "duotone-sunset"
  | "duotone-cool"
  | "matte-fade"
  | "rain-streak"
  | "warm-flare"
  | "blur-edges"
  | "mirror-split"
  | "vignette-pulse"
  | "contrast-pop"
  | "sepia-classic"
  | "speed-lines"
  | (string & {});

export interface AppliedEffect {
  id: VideoEffectId;
  intensity: number; // 10 - 100
}

export type BgRemovalMode = "chroma" | "corner-auto" | "luma-light" | "luma-dark";
export type BgReplaceType = "transparent" | "solid" | "blur" | "gradient" | "image";

export interface BackgroundRemovalConfig {
  enabled: boolean;
  mode: BgRemovalMode;
  keyColor: string;
  tolerance: number;
  softness: number;
  replaceType: BgReplaceType;
  bgColor: string;
  bgGradient: string;
  bgImageUrl?: string;
}

export type PhotoTemplateId =
  | "full-bleed"
  | "polaroid"
  | "film-strip"
  | "magazine-cover"
  | "cinema-letterbox"
  | "gallery-matte"
  | "rounded-card"
  | "split-duo"
  | "collage-trio"
  | "vintage-border"
  | "diagonal-frame"
  | "warm-vignette"
  | "shadow-float"
  | "editorial-split";

export type TextTemplateId =
  | "cinematic-title"
  | "lower-third-news"
  | "breaking-banner"
  | "minimal-subtitle"
  | "quote-card"
  | "bold-reel"
  | "gradient-glow"
  | "editorial-header"
  | "podcast-caption"
  | "sticker-badge"
  | "date-location"
  | "ticker-scroll"
  | "neon-cyber"
  | "glass-card"
  | "karaoke-box"
  | "retro-synth"
  | "gold-luxury"
  | "newspaper-cut"
  | "outline-impact"
  | "split-bar"
  | "chapter-marker"
  | "subscribe-cta"
  | "stat-callout"
  | "handwritten-note"
  | (string & {});

export type TextAnimation = "none" | "fade" | "slide-up" | "slide-down" | "pop" | "typewriter";

export type ColorFilterId =
  | "original"
  | "himalayan-crisp"
  | "golden-kathmandu"
  | "vintage-film"
  | "noir-mono"
  | "emerald-ilam"
  | "warm-sunset"
  | "moody-slate"
  | "teal-orange"
  | "soft-pastel"
  | "crisp-hdr"
  | "cyber-cool";

export interface MediaAsset {
  id: string;
  name: string;
  type: MediaType;
  url: string;
  thumbnailUrl?: string;
  duration: number;
  isBuiltIn?: boolean;
  mimeType?: string;
  waveform?: number[];
  waveformR?: number[];
}

export interface ColorAdjustments {
  brightness: number; // 50 - 150
  contrast: number; // 50 - 150
  saturation: number; // 0 - 200
  temperature: number; // -50 to 50 (cool to warm hue/sepia balance)
  fade: number; // 0 - 60 (lifted shadow matte)
  blur: number; // 0 - 20 px
  sepia: number; // 0 - 100
  vignette: number; // 0 - 100
  tint?: number; // -50 to 50 (green/magenta)
  highlights?: number; // -50 to 50
  shadows?: number; // -50 to 50
  sharpen?: number; // 0 to 100
  liftHex?: string;
  gammaHex?: string;
  gainHex?: string;
  wheelStrength?: number; // 0 to 100
}

export interface TransitionConfig {
  type: TransitionType;
  duration: number;
  intensity?: number; // 0 - 100
  direction?: "left" | "right" | "up" | "down";
  speed?: number; // 0.5 - 2.0
}

export type KeyframeProperty = "x" | "y" | "scale" | "rotation" | "opacity";

export interface KeyframePoint {
  id: string;
  time: number; // local seconds inside clip/layer
  value: number;
  easing?: "linear" | "ease-in-out";
}

export type KeyframesMap = Partial<Record<KeyframeProperty, KeyframePoint[]>>;

export interface TimelineClip {
  id: string;
  assetId: string;
  type: "image" | "video";
  name: string;
  url: string;
  startTime?: number;
  duration: number;
  trimStart: number;
  sourceDuration: number;
  fit: "cover" | "contain";
  motion: MotionPreset;
  photoTemplate: PhotoTemplateId;
  templateCaption?: string;
  secondaryUrl?: string;
  tertiaryUrl?: string;
  filter: ColorFilterId;
  adjustments: ColorAdjustments;
  effects: AppliedEffect[];
  bgRemoval: BackgroundRemovalConfig;
  scale?: number; // 20 - 400%
  posX?: number; // 0 - 1 normalized center X (default 0.5)
  posY?: number; // 0 - 1 normalized center Y (default 0.5)
  rotation?: number; // -360 to 360 deg
  flipH?: boolean;
  flipV?: boolean;
  blendMode?: BlendModeType;
  opacity: number;
  speed: number; // 0.25 - 4.0
  muted: boolean;
  volume: number;
  keyframes?: KeyframesMap;
  mask?: {
    shape: "none" | "rect" | "circle" | "ellipse" | "redaction-blur" | "redaction-bar";
    x: number;
    y: number;
    w: number;
    h: number;
    feather: number;
    inverted: boolean;
  };
  transitionOut: TransitionConfig;
}

export interface LayerItem {
  id: string;
  assetId: string;
  type: "image" | "video";
  name: string;
  url: string;
  startTime: number;
  duration: number;
  trimStart: number;
  sourceDuration: number;
  x: number; // 0 - 1 normalized center X
  y: number; // 0 - 1 normalized center Y
  scale: number; // 0.1 - 3.0 (fraction of canvas width)
  rotation: number; // -180 to 180 deg
  opacity: number; // 0 - 100
  borderRadius: number; // 0 - 50 px
  shadow: boolean;
  flipH: boolean;
  flipV: boolean;
  blendMode: BlendModeType;
  filter: ColorFilterId;
  adjustments: ColorAdjustments;
  bgRemoval: BackgroundRemovalConfig;
  keyframes?: KeyframesMap;
  visible: boolean;
  locked: boolean;
}

export interface TextOverlay {
  id: string;
  templateId: TextTemplateId;
  text: string;
  subtitle?: string;
  startTime: number;
  duration: number;
  x: number;
  y: number;
  fontSize: number;
  color: string;
  accentColor: string;
  bgColor: string;
  bgOpacity: number;
  align: "left" | "center" | "right";
  bold: boolean;
  shadow: boolean;
  animation: TextAnimation;
  opacity: number;
  fontFamily?: string;
  letterSpacing?: number;
  rotation?: number;
  strokeColor?: string;
  strokeWidth?: number;
  gradientEndColor?: string;
  textEffect?:
    | "none"
    | "3d"
    | "metallic"
    | "gold"
    | "silver"
    | "chrome"
    | "neon"
    | "glow"
    | "fire"
    | "smoke"
    | "liquid"
    | "glass"
    | "gradient"
    | "emboss"
    | "bevel"
    | "outline"
    | "glitch"
    | "reflection"
    | "shadow-heavy";
  layoutMode?: "horizontal" | "vertical" | "curved";
}

export type AudioEffectId =
  | "none"
  | "clean-all"
  | "de-noise"
  | "de-echo"
  | "voice-isolate"
  | "podcast-studio"
  | "podcast-warm"
  | "podcast-crisp"
  | "vocal-clarity"
  | "bass-boost"
  | "bright-treble"
  | "warm-radio"
  | "telephone"
  | "echo"
  | "reverb";

export type AudioFadeCurve = "linear" | "smooth" | "exponential";

export interface AudioLaneState {
  muted: boolean;
  solo: boolean;
  locked: boolean;
}

export interface AudioTrackItem {
  id: string;
  assetId: string;
  name: string;
  url: string;
  startTime: number;
  duration: number;
  trimStart?: number;
  sourceDuration: number;
  volume: number; // 0 - 200 (with Web Audio Gain boost)
  muted: boolean;
  trackIndex?: number; // 0 = A1, 1 = A2, 2 = A3, ...
  speed?: number; // 0.5 - 2.0
  fadeIn: number; // seconds
  fadeOut: number; // seconds
  fadeCurve?: AudioFadeCurve;
  effect?: AudioEffectId;
  effectIntensity?: number; // 0 - 100
  linkedClipId?: string;
  waveform: number[];
  waveformR?: number[];
}

export interface TimelineMarker {
  id: string;
  time: number;
  label: string;
  color: string;
}

export interface TrackControls {
  videoHidden: boolean;
  videoLocked: boolean;
  layersHidden: boolean;
  layersLocked: boolean;
  textHidden: boolean;
  textLocked: boolean;
  audioMuted: boolean;
  audioLocked: boolean;
}

export interface ProjectState {
  title: string;
  canvasPreset: CanvasPresetId;
  aspectRatio: AspectRatio;
  canvasWidth: number;
  canvasHeight: number;
  bgColor: string;
  clips: TimelineClip[];
  layers: LayerItem[];
  texts: TextOverlay[];
  audioTracks: AudioTrackItem[];
  audioLaneCount?: number;
  audioLaneStates?: AudioLaneState[];
  markers: TimelineMarker[];
  trackControls: TrackControls;
  mediaLibrary: MediaAsset[];
}

export type SelectedItem =
  | { kind: "clip"; id: string }
  | { kind: "layer"; id: string }
  | { kind: "transition"; clipId: string }
  | { kind: "text"; id: string }
  | { kind: "audio"; id: string }
  | null;

export type SidebarTab =
  | "media"
  | "ai-video"
  | "effects"
  | "text"
  | "photo-templates"
  | "transitions"
  | "transcribe"
  | "audio";

export interface DragPayload {
  kind: "effect" | "transition" | "photo-template" | "text-template" | "filter" | "media";
  id: string;
  duration?: number;
}

export interface ComputedClipTiming {
  clip: TimelineClip;
  index: number;
  startTime: number;
  endTime: number;
  transitionOutDuration: number;
  transitionOutStart: number;
}
