import {
  ColorFilterId,
  LayerItem,
  PhotoTemplateId,
  TextOverlay,
  TimelineClip,
  TimelineMarker,
} from "../../types/editor";
import { VideoTemplateCategory, VideoTemplateDef } from "../../types/studio";
import { DEFAULT_ADJUSTMENTS, DEFAULT_BG_REMOVAL } from "../presets";

const IMGS = [
  { url: "/src/assets/images/himalaya_sunrise_hero_1798732879623.jpg", name: "Annapurna Sunrise" },
  { url: "/src/assets/images/kathmandu_durbar_street_1798732879725.jpg", name: "Kathmandu Durbar" },
  { url: "/src/assets/images/phewa_lake_pokhara_1798732879430.jpg", name: "Phewa Lake" },
  { url: "/src/assets/images/nepali_tea_garden_1798732880994.jpg", name: "Ilam Tea Gardens" },
  { url: "/src/assets/images/mountain_prayer_flags_1798732881006.jpg", name: "Prayer Flags" },
  { url: "/src/assets/images/kathmandu_artisan_studio_1798732881832.jpg", name: "Bhaktapur Craft" },
];

interface VidGroup {
  category: VideoTemplateCategory;
  aspect: "16:9" | "9:16" | "1:1";
  w: number;
  h: number;
  filter: ColorFilterId;
  photoTemplate: PhotoTemplateId;
  effectId: string;
  transition: string;
  palette: [string, string, string];
  titles: string[];
}

const GROUPS: VidGroup[] = [
  {
    category: "News Intro",
    aspect: "16:9",
    w: 1920,
    h: 1080,
    filter: "crisp-hdr",
    photoTemplate: "full-bleed",
    effectId: "news-studio-blue",
    transition: "news-swish-blue",
    palette: ["#0f172a", "#2563eb", "#ffffff"],
    titles: [
      "Prime News Opener", "Evening Bulletin Intro", "Morning Desk Start", "World Wire Open",
      "Capital Report Intro", "Finance Desk Opener", "Sports Night Intro", "Weather Desk Open",
      "Weekend Edition", "Tech Briefing Intro", "Global Focus Open", "Town Hall Opener",
      "Midday Headlines", "Special Broadcast", "Anchor Desk Reveal",
    ],
  },
  {
    category: "Breaking News Intro",
    aspect: "16:9",
    w: 1920,
    h: 1080,
    filter: "crisp-hdr",
    photoTemplate: "editorial-split",
    effectId: "news-breaking-edge",
    transition: "flash-red",
    palette: ["#1f0507", "#dc2626", "#ffffff"],
    titles: [
      "Red Flash Breaking", "Urgent Alert Intro", "Live Developing Story", "Emergency Notice Open",
      "Election Flash Intro", "Court Verdict Alert", "Market Alert Opener", "Weather Warning Intro",
      "Global Crisis Flash", "Nightline Urgent",
    ],
  },
  {
    category: "Investigative Doc",
    aspect: "16:9",
    w: 1920,
    h: 1080,
    filter: "moody-slate",
    photoTemplate: "cinema-letterbox",
    effectId: "doc-investigation",
    transition: "dissolve-blur",
    palette: ["#09090b", "#dc2626", "#d4a24c"],
    titles: [
      "Classified Dossier Open", "Paper Trail Opener", "Evidence Room Intro", "Hidden Contract Story",
      "Money Flow Doc", "Missing Minutes Open", "Witness Account Intro", "Audit Breakdown",
      "Court File Deep Dive", "Redacted Truth Open", "Whistleblower Tape", "Case #409 Opener",
      "Shadow Network Doc", "Public Record Exposed", "The Final Proof",
    ],
  },
  {
    category: "Cinematic Doc",
    aspect: "16:9",
    w: 1920,
    h: 1080,
    filter: "himalayan-crisp",
    photoTemplate: "cinema-letterbox",
    effectId: "cinema-soft-bloom",
    transition: "dissolve-slow",
    palette: ["#0b0c10", "#d4a24c", "#e85d35"],
    titles: [
      "Himalayan Odyssey", "Silent Peaks Film", "Valley of Craft", "Monsoon Chronicles",
      "Golden Hour Essay", "Heritage Archive", "Portrait of a City", "Mountain Horizon",
      "Tea Hills Story", "Sacred Winds Film", "Highland Passages", "Echoes of Dawn",
      "Living Architecture", "River to Summit", "Timeless Nepal",
    ],
  },
  {
    category: "YouTube Intro",
    aspect: "16:9",
    w: 1920,
    h: 1080,
    filter: "teal-orange",
    photoTemplate: "full-bleed",
    effectId: "light-leak",
    transition: "zoom-in-punch",
    palette: ["#0f172a", "#e85d35", "#facc15"],
    titles: [
      "Fast Creator Hook", "Travel Vlog Opener", "Tech Channel Intro", "Podcast Cold Open",
      "Tutorial Opener", "Storytime Hook", "Review Channel Open", "Cinematic Showreel",
      "Studio Daily Intro", "Weekly Roundup Open",
    ],
  },
  {
    category: "YouTube Outro",
    aspect: "16:9",
    w: 1920,
    h: 1080,
    filter: "moody-slate",
    photoTemplate: "rounded-card",
    effectId: "soft-glow",
    transition: "fade",
    palette: ["#0b0c10", "#dc2626", "#f8fafc"],
    titles: [
      "Subscribe End Screen", "Next Video Split", "Podcast Closing Card", "Doc Credits Outro",
      "Minimal Thanks Slate", "Neon Creator Outro", "Gold Channel Wrap", "Watch More Grid",
      "Social Handles Outro", "Clean Fade Ending",
    ],
  },
  {
    category: "Social Reels",
    aspect: "9:16",
    w: 1080,
    h: 1920,
    filter: "warm-sunset",
    photoTemplate: "full-bleed",
    effectId: "golden-dust",
    transition: "push-up",
    palette: ["#0b0c10", "#facc15", "#e85d35"],
    titles: [
      "Viral Hook 9:16", "Quick News Reel", "Travel Moments Short", "Quote Story Vertical",
      "3 Tips Rapid Reel", "Behind Scenes Short", "Before After Vertical", "Nepali Headline Reel",
      "Daily Recap Short", "Promo Countdown Reel",
    ],
  },
  {
    category: "Political Doc",
    aspect: "16:9",
    w: 1920,
    h: 1080,
    filter: "noir-mono",
    photoTemplate: "cinema-letterbox",
    effectId: "doc-archive-tone",
    transition: "wipe-left",
    palette: ["#09090b", "#2563eb", "#dc2626"],
    titles: [
      "Assembly Chronicle", "Election Race Doc", "Coalition Turning Point", "Policy History Film",
      "Civic Voices Series", "Power & People", "Decade in Parliament", "Referendum Account",
      "Diplomatic Crossroads", "Leadership Profile",
    ],
  },
  {
    category: "Corporate",
    aspect: "16:9",
    w: 1920,
    h: 1080,
    filter: "himalayan-crisp",
    photoTemplate: "gallery-matte",
    effectId: "doc-neutral-grade",
    transition: "slide-left",
    palette: ["#0b1220", "#38bdf8", "#f8fafc"],
    titles: [
      "Annual Report Video", "Brand Story Deck", "Keynote Stage Open", "Startup Launch Film",
      "Team Spotlight Intro", "Investor Brief", "Product Tour Slate", "Company Milestone",
      "Conference Promo", "Quarterly Highlights",
    ],
  },
  {
    category: "Promotional",
    aspect: "16:9",
    w: 1920,
    h: 1080,
    filter: "teal-orange",
    photoTemplate: "diagonal-frame",
    effectId: "warm-flare",
    transition: "flash-white",
    palette: ["#18181b", "#e85d35", "#fbbf24"],
    titles: [
      "Product Launch Teaser", "Flash Sale Promo", "Course Trailer", "App Feature Showcase",
      "Event Hype Trailer", "Workshop Promo", "Service Spotlight", "Holiday Campaign",
      "Membership Pitch", "Grand Opening Film",
    ],
  },
  {
    category: "Educational",
    aspect: "16:9",
    w: 1920,
    h: 1080,
    filter: "original",
    photoTemplate: "split-duo",
    effectId: "doc-neutral-grade",
    transition: "wipe-right",
    palette: ["#0f172a", "#2ee6a6", "#f8fafc"],
    titles: [
      "Explainer Chapter Pack", "History Timeline Lesson", "Data Literacy Guide", "Science Visual Brief",
      "Editing 101 Module", "News Fact-Check Lesson", "Audio Basics Course", "Map Geography Brief",
      "Step-by-Step How To", "Key Takeaways Recap",
    ],
  },
  {
    category: "News Report",
    aspect: "16:9",
    w: 1920,
    h: 1080,
    filter: "crisp-hdr",
    photoTemplate: "full-bleed",
    effectId: "cam-news-live",
    transition: "news-swish-red",
    palette: ["#111318", "#dc2626", "#38bdf8"],
    titles: [
      "Field Reporter Package", "Two-Source Report", "Interview Segment", "Live Standby Frame",
      "Economic Beat Package", "Weather Desk Package", "Sports Wrap Package", "Tech Beat Segment",
      "Election Field Wrap", "Special Correspondent",
    ],
  },
  {
    category: "Photo Slideshow",
    aspect: "16:9",
    w: 1920,
    h: 1080,
    filter: "golden-kathmandu",
    photoTemplate: "polaroid",
    effectId: "film-grain",
    transition: "circle-open",
    palette: ["#14100c", "#d4a24c", "#f5efe6"],
    titles: [
      "Polaroid Memories", "Vintage Album Film", "Wedding Highlight", "Travel Diary Pack",
      "Heritage Photo Essay", "Minimal Gallery Roll", "35mm Contact Strip", "Family Chronicle",
      "Year in Photos", "Tribute Slideshow",
    ],
  },
  {
    category: "Logo Reveal",
    aspect: "16:9",
    w: 1920,
    h: 1080,
    filter: "moody-slate",
    photoTemplate: "warm-vignette",
    effectId: "lens-halo-ring",
    transition: "spin-zoom",
    palette: ["#050608", "#d4a24c", "#ffffff"],
    titles: [
      "Golden Shine Reveal", "Dark Smoke Reveal", "Neon Cyber Reveal", "Minimal Clean Stamp",
      "News Network Sting", "Glitch Tech Reveal", "Ember Fire Reveal", "Cinema Gold Crest",
      "Glass Reflection Reveal", "Fast Flash Reveal",
    ],
  },
];

let vidIdx = 0;

export const VIDEO_TEMPLATES: VideoTemplateDef[] = GROUPS.flatMap((g) =>
  g.titles.map((name, i) => {
    const seed = vidIdx++;
    const imgA = IMGS[seed % IMGS.length];
    const imgB = IMGS[(seed + 1) % IMGS.length];
    const imgC = IMGS[(seed + 2) % IMGS.length];
    const clipDur = g.category === "Logo Reveal" ? 3.2 : g.category === "Social Reels" ? 3.0 : 4.2;
    const totalDur = Number((clipDur * 3).toFixed(1));

    return {
      id: `vtpl-${g.category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${i + 1}`,
      name,
      category: g.category,
      aspectRatio: g.aspect,
      width: g.w,
      height: g.h,
      duration: totalDur,
      palette: g.palette,
      previewImageUrl: imgA.url,
      description: `3-scene editable ${g.category.toLowerCase()} sequence with titles, transitions & grading.`,
      tags: [g.category.toLowerCase(), g.aspect, name.toLowerCase()],
      buildSequence: () => {
        const makeClip = (img: { url: string; name: string }, cNum: number): TimelineClip => ({
          id: `vtpl-c-${seed}-${cNum}-${Date.now().toString(36)}`,
          assetId: `builtin-seq-${cNum}`,
          type: "image",
          name: `${name} · Scene ${cNum}`,
          url: img.url,
          duration: clipDur,
          trimStart: 0,
          sourceDuration: clipDur,
          fit: "cover",
          motion: cNum === 1 ? "zoom-in" : cNum === 2 ? "pan-right" : "zoom-out",
          photoTemplate: g.photoTemplate,
          templateCaption: cNum === 2 ? name : undefined,
          secondaryUrl: imgB.url,
          tertiaryUrl: imgC.url,
          filter: g.filter,
          adjustments: { ...DEFAULT_ADJUSTMENTS, contrast: 112, vignette: 24 },
          effects: [{ id: g.effectId, intensity: 48 }],
          bgRemoval: { ...DEFAULT_BG_REMOVAL },
          scale: 100,
          posX: 0.5,
          posY: 0.5,
          rotation: 0,
          flipH: false,
          flipV: false,
          opacity: 100,
          speed: 1,
          muted: false,
          volume: 100,
          transitionOut: {
            type: cNum < 3 ? g.transition : "fade",
            duration: 0.65,
            intensity: 80,
          },
        });

        const clips = [makeClip(imgA, 1), makeClip(imgB, 2), makeClip(imgC, 3)];
        const texts: TextOverlay[] = [
          {
            id: `vtpl-t1-${seed}-${Date.now().toString(36)}`,
            templateId: g.category.includes("News") ? "breaking-banner" : "cinematic-title",
            text: name.toUpperCase(),
            subtitle: g.category,
            startTime: 0.25,
            duration: clipDur * 0.85,
            x: 0.5,
            y: g.category.includes("News") ? 0.82 : 0.48,
            fontSize: g.aspect === "9:16" ? 54 : 58,
            color: g.palette[2],
            accentColor: g.palette[1],
            bgColor: g.palette[0],
            bgOpacity: g.category.includes("News") ? 90 : 0,
            align: "center",
            bold: true,
            shadow: true,
            animation: g.category.includes("News") ? "slide-up" : "fade",
            opacity: 100,
            textEffect: g.category === "Logo Reveal" ? "gold" : "shadow-heavy",
          },
          {
            id: `vtpl-t2-${seed}-${Date.now().toString(36)}`,
            templateId: "lower-third-news",
            text: "Replace text, clips & logo on timeline",
            subtitle: `${g.aspect} · Editable Template`,
            startTime: clipDur + 0.3,
            duration: clipDur * 0.8,
            x: g.aspect === "9:16" ? 0.5 : 0.36,
            y: 0.82,
            fontSize: g.aspect === "9:16" ? 36 : 34,
            color: "#ffffff",
            accentColor: g.palette[1],
            bgColor: g.palette[0],
            bgOpacity: 88,
            align: g.aspect === "9:16" ? "center" : "left",
            bold: true,
            shadow: false,
            animation: "slide-up",
            opacity: 100,
          },
        ];

        const layers: LayerItem[] = [
          {
            id: `vtpl-l1-${seed}-${Date.now().toString(36)}`,
            assetId: "builtin-pip",
            type: "image",
            name: "Insert B-Roll PiP",
            url: imgC.url,
            startTime: clipDur * 1.15,
            duration: clipDur * 0.72,
            trimStart: 0,
            sourceDuration: clipDur,
            x: g.aspect === "9:16" ? 0.5 : 0.8,
            y: g.aspect === "9:16" ? 0.25 : 0.28,
            scale: g.aspect === "9:16" ? 0.48 : 0.24,
            rotation: 0,
            opacity: 96,
            borderRadius: 12,
            shadow: true,
            flipH: false,
            flipV: false,
            blendMode: "source-over",
            filter: g.filter,
            adjustments: { ...DEFAULT_ADJUSTMENTS, contrast: 110 },
            bgRemoval: { ...DEFAULT_BG_REMOVAL },
            visible: true,
            locked: false,
          },
        ];

        const markers: TimelineMarker[] = [
          { id: `vtpl-m1-${seed}`, time: 0.2, label: "Intro", color: g.palette[1] },
          { id: `vtpl-m2-${seed}`, time: clipDur, label: "Scene 2", color: "#38bdf8" },
          { id: `vtpl-m3-${seed}`, time: clipDur * 2, label: "Outro", color: "#d4a24c" },
        ];

        return {
          title: name,
          clips,
          layers,
          texts,
          markers,
          bgColor: g.palette[0],
        };
      },
    };
  })
);

export const VIDEO_TEMPLATE_CATEGORIES: VideoTemplateCategory[] = Array.from(
  new Set(VIDEO_TEMPLATES.map((t) => t.category))
);
