import {
  AspectRatio,
  BlendModeType,
  ColorAdjustments,
  ColorFilterId,
  LayerItem,
  TextOverlay,
  TimelineClip,
  TimelineMarker,
} from "./editor";

export type ImageTemplateCategory =
  | "News Thumbnail"
  | "YouTube Thumbnail"
  | "Documentary Poster"
  | "Social Media Post"
  | "Breaking News"
  | "Political News"
  | "Investigative Journalism"
  | "Business & Corporate"
  | "Educational Infographic"
  | "Promotional Poster"
  | "Quote & Typography"
  | "Event Poster";

export type DesignLayerKind = "text" | "shape" | "image" | "badge" | "line" | "redaction" | "icon";

export type DesignShapeType =
  | "rect"
  | "rounded-rect"
  | "circle"
  | "triangle"
  | "star"
  | "ribbon"
  | "arrow"
  | "frame"
  | "diagonal";

export interface DesignLayer {
  id: string;
  name: string;
  kind: DesignLayerKind;
  x: number; // 0..1 normalized center X
  y: number; // 0..1 normalized center Y
  w: number; // 0..1 normalized width
  h: number; // 0..1 normalized height
  rotation: number;
  opacity: number; // 0..100
  visible: boolean;
  locked: boolean;
  blendMode: BlendModeType;
  // Text properties
  text?: string;
  fontSize?: number; // px relative to 1280px reference
  fontFamily?: string;
  fontWeight?: number;
  color?: string;
  align?: "left" | "center" | "right";
  letterSpacing?: number;
  lineHeight?: number;
  strokeColor?: string;
  strokeWidth?: number;
  shadow?: boolean;
  shadowColor?: string;
  shadowBlur?: number;
  // Shape / badge / redaction properties
  fill?: string;
  gradientTo?: string;
  gradientAngle?: number;
  borderColor?: string;
  borderWidth?: number;
  borderRadius?: number;
  shapeType?: DesignShapeType;
  // Image properties
  src?: string;
  fit?: "cover" | "contain";
  filter?: string;
  adjustments?: Partial<ColorAdjustments>;
  blurBg?: number;
  iconName?: string;
}

export interface ImageTemplate {
  id: string;
  name: string;
  category: ImageTemplateCategory;
  aspectRatio: AspectRatio | "A4";
  width: number;
  height: number;
  bgColor: string;
  bgGradientTo?: string;
  bgGradientAngle?: number;
  bgImageUrl?: string;
  bgOverlayColor?: string;
  bgOverlayOpacity?: number;
  accentColor: string;
  tags: string[];
  layers: DesignLayer[];
  isCustom?: boolean;
}

export type TextLibraryCategory =
  | "Breaking News"
  | "Cinematic"
  | "Documentary"
  | "Investigative Headlines"
  | "Animated Styles"
  | "Modern Typography"
  | "Social Media"
  | "Lower Thirds"
  | "Glowing"
  | "3D Styles"
  | "Minimalist"
  | "Dramatic Headlines";

export type TextVisualEffect =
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

export type TextLayoutMode = "horizontal" | "vertical" | "curved";

export interface TextLibraryPreset {
  id: string;
  name: string;
  category: TextLibraryCategory;
  sampleText: string;
  sampleSubtitle?: string;
  fontSize: number;
  fontFamily: string;
  x: number;
  y: number;
  color: string;
  accentColor: string;
  gradientEndColor?: string;
  bgColor: string;
  bgOpacity: number;
  align: "left" | "center" | "right";
  bold: boolean;
  shadow: boolean;
  animation: "none" | "fade" | "slide-up" | "slide-down" | "pop" | "typewriter";
  textEffect: TextVisualEffect;
  layoutMode?: TextLayoutMode;
  letterSpacing?: number;
  strokeColor?: string;
  strokeWidth?: number;
  baseTemplateId: string;
}

export type VideoTemplateCategory =
  | "News Intro"
  | "Breaking News Intro"
  | "Investigative Doc"
  | "Cinematic Doc"
  | "YouTube Intro"
  | "YouTube Outro"
  | "Social Reels"
  | "Political Doc"
  | "Corporate"
  | "Promotional"
  | "Educational"
  | "News Report"
  | "Photo Slideshow"
  | "Logo Reveal";

export interface VideoTemplateDef {
  id: string;
  name: string;
  category: VideoTemplateCategory;
  aspectRatio: AspectRatio;
  width: number;
  height: number;
  duration: number;
  palette: [string, string, string];
  previewImageUrl: string;
  description: string;
  tags: string[];
  buildSequence: () => {
    title: string;
    clips: TimelineClip[];
    layers: LayerItem[];
    texts: TextOverlay[];
    markers: TimelineMarker[];
    bgColor: string;
  };
}

export type EffectCategory =
  | "Cinematic"
  | "Glitch"
  | "Light"
  | "Camera"
  | "Blur"
  | "Distortion"
  | "Retro"
  | "Film"
  | "VHS"
  | "Particle"
  | "Weather"
  | "Fire"
  | "Smoke"
  | "Energy"
  | "Digital"
  | "Horror"
  | "Documentary"
  | "News Broadcast"
  | "Lens"
  | "Color";

export type EffectOverlayEngine =
  | "grain"
  | "leak"
  | "flare"
  | "glow"
  | "bokeh"
  | "dust"
  | "scanlines"
  | "matte"
  | "sepia"
  | "duotone"
  | "contrast"
  | "vignette"
  | "tiltshift"
  | "mirror"
  | "rgb"
  | "glitch"
  | "rain"
  | "snow"
  | "fog"
  | "embers"
  | "smoke"
  | "energy"
  | "matrix"
  | "speedlines"
  | "rec-frame"
  | "letterbox"
  | "flash-pulse"
  | "color-wash"
  | "lens-ring"
  | "heartbeat"
  | "halftone";

export interface EffectRenderSpec {
  engine: EffectOverlayEngine;
  colorA: string;
  colorB: string;
  speed?: number;
  blend?: GlobalCompositeOperation;
  labelBadge?: string;
}

export interface StudioEffectDef {
  id: string;
  label: string;
  category: EffectCategory;
  defaultIntensity: number;
  swatch: string;
  spec: EffectRenderSpec;
}

export type TransitionCategory =
  | "Basic"
  | "Dissolve"
  | "Slide"
  | "Push"
  | "Wipe"
  | "Iris"
  | "Zoom"
  | "Spin"
  | "Glitch"
  | "Flash"
  | "Blur"
  | "Cinema"
  | "News"
  | "3D Flip"
  | "Split";

export type TransitionEngine =
  | "dissolve"
  | "fade"
  | "flash"
  | "blur-fade"
  | "slide"
  | "push"
  | "wipe"
  | "diagonal-wipe"
  | "circle-open"
  | "diamond-open"
  | "zoom-in"
  | "zoom-out"
  | "spin-zoom"
  | "glitch-slice"
  | "blinds"
  | "split-door"
  | "flip-3d"
  | "clock-wipe"
  | "pixel-fade"
  | "news-swish";

export interface StudioTransitionDef {
  id: string;
  label: string;
  category: TransitionCategory;
  engine: TransitionEngine;
  direction?: "left" | "right" | "up" | "down";
  color?: string;
  defaultDuration: number;
}

export type AudioLibraryCategory =
  | "News"
  | "Breaking"
  | "Documentary"
  | "Investigation"
  | "Suspense"
  | "Mystery"
  | "Crime"
  | "Political"
  | "Cinematic"
  | "Emotional"
  | "Dramatic"
  | "Horror"
  | "Tech"
  | "Corporate"
  | "Ambient"
  | "Nature"
  | "Action"
  | "Thriller"
  | "SFX";

export interface AudioLibraryItem {
  id: string;
  name: string;
  category: AudioLibraryCategory;
  kind: "music" | "sfx" | "ambience";
  duration: number;
  bpm?: number;
  mood: string;
  license: "Royalty-Free · Commercial Safe";
  synthPreset:
    | "news-fanfare"
    | "breaking-pulse"
    | "suspense-drone"
    | "mystery-piano"
    | "investigation-tick"
    | "doc-ambient"
    | "cinematic-rise"
    | "impact-boom"
    | "whoosh-fast"
    | "whoosh-deep"
    | "camera-shutter"
    | "typewriter-tap"
    | "alert-ping"
    | "heartbeat-pulse"
    | "glitch-hit"
    | "horror-sting"
    | "corporate-warm"
    | "rain-noise"
    | "wind-mountain"
    | "action-drum"
    | "emotional-pad"
    | "tech-arp";
  baseFreq: number;
  scaleOffset: number;
  filterCutoff: number;
}

export interface ColorWheelValues {
  x: number; // -1..1
  y: number; // -1..1
  luma: number; // -50..50
}

export interface ColorWheelsConfig {
  lift: ColorWheelValues;
  gamma: ColorWheelValues;
  gain: ColorWheelValues;
  highlights: number; // -50..50
  shadows: number; // -50..50
  tint: number; // -50..50
  sharpen: number; // 0..100
  denoise: number; // 0..100
}

export type MaskShapeType = "none" | "rect" | "circle" | "ellipse" | "redaction-blur" | "redaction-bar";

export interface MaskConfig {
  shape: MaskShapeType;
  x: number; // 0..1
  y: number; // 0..1
  w: number; // 0..1
  h: number; // 0..1
  feather: number; // 0..60
  inverted: boolean;
}

export interface ProjectSnapshot {
  id: string;
  label: string;
  timestamp: number;
  clipCount: number;
  duration: number;
  isAuto: boolean;
  data: string; // serialized ProjectState
}

export type NewsroomGraphicKind =
  | "breaking-banner"
  | "live-ticker"
  | "lower-third"
  | "presenter-id"
  | "countdown"
  | "weather-card"
  | "election-chart"
  | "data-comparison"
  | "news-map"
  | "evidence-timeline"
  | "chat-mockup"
  | "phone-screen"
  | "court-document"
  | "money-flow"
  | "confidential-stamp"
  | "source-credit";

export interface StudioLutPreset {
  id: string;
  name: string;
  category: "Film" | "Documentary" | "News" | "Mood" | "Vibrant";
  filter: ColorFilterId;
  adjustments: Partial<ColorAdjustments>;
  wheels: ColorWheelsConfig;
}
