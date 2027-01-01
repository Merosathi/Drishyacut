import {
  TextLayoutMode,
  TextLibraryCategory,
  TextLibraryPreset,
  TextVisualEffect,
} from "../../types/studio";

type TextTuple = [
  string, // name
  string, // sampleText
  string | undefined, // sampleSubtitle
  string, // color
  string, // accent
  string, // bgColor
  number, // bgOpacity
  TextVisualEffect,
  "none" | "fade" | "slide-up" | "slide-down" | "pop" | "typewriter",
  string?, // fontFamily
  number?, // fontSize
  string?, // gradientEnd
  TextLayoutMode?, // layoutMode
  number? // letterSpacing
];

const DEVANAGARI = `"Noto Sans Devanagari", "Plus Jakarta Sans", sans-serif`;
const DISPLAY = `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
const SERIF = `Georgia, "Noto Sans Devanagari", serif`;
const MONO = `"JetBrains Mono", monospace`;

const GROUPS: Array<{
  cat: TextLibraryCategory;
  base: string;
  x: number;
  y: number;
  align: "left" | "center" | "right";
  items: TextTuple[];
}> = [
  {
    cat: "Breaking News",
    base: "breaking-banner",
    x: 0.5,
    y: 0.84,
    align: "center",
    items: [
      ["Red Alert Breaking", "BREAKING NEWS · मुख्य समाचार", "LIVE", "#ffffff", "#dc2626", "#111318", 94, "shadow-heavy", "slide-up", DEVANAGARI, 38],
      ["Urgent Desk Flash", "ताजा अपडेट: महत्वपूर्ण निर्णय", "URGENT", "#ffffff", "#b91c1c", "#09090b", 96, "bevel", "pop", DEVANAGARI, 36],
      ["Flash Amber Alert", "DEVELOPING STORY RIGHT NOW", "FLASH", "#0b0c10", "#f59e0b", "#fbbf24", 96, "emboss", "slide-up", DISPLAY, 36],
      ["Prime Bulletin", "विशेष बुलेटिन · साँझ ७ बजे", "BULLETIN", "#ffffff", "#ef4444", "#18181b", 94, "none", "fade", DEVANAGARI, 36],
      ["Election Flash", "मतगणनाको ताजा नतिजा", "ELECTION", "#ffffff", "#2563eb", "#0f172a", 94, "metallic", "slide-up", DEVANAGARI, 38],
      ["Parliament Live", "संसद बैठक प्रत्यक्ष प्रसारण", "LIVE DESK", "#ffffff", "#dc2626", "#14161f", 92, "shadow-heavy", "slide-up", DEVANAGARI, 34],
      ["Weather Emergency", "मौसम पूर्वानुमान चेतावनी", "ALERT", "#0f172a", "#0ea5e9", "#e0f2fe", 95, "none", "slide-down", DEVANAGARI, 35],
      ["Global Wire", "WORLD HEADLINE UPDATE", "WORLD", "#f8fafc", "#e85d35", "#0b0c10", 92, "chrome", "slide-up", DISPLAY, 36],
      ["Market Alert", "NEPSE INDEX BREAKING MOVE", "FINANCE", "#d1fae5", "#10b981", "#052e16", 94, "glow", "pop", DISPLAY, 34],
      ["Court Verdict", "सर्वोच्च अदालतको फैसला", "VERDICT", "#fef3c7", "#d4a24c", "#1c1917", 95, "gold", "fade", DEVANAGARI, 36],
      ["Live Reporter Banner", "मैदानबाट प्रत्यक्ष रिपोर्ट", "LIVE", "#ffffff", "#dc2626", "#111827", 94, "none", "slide-up", DEVANAGARI, 34],
      ["Special Edition", "SPECIAL BROADCAST REPORT", "EXCLUSIVE", "#ffffff", "#e11d48", "#0f172a", 94, "outline", "pop", DISPLAY, 36],
      ["Security Alert", "सुरक्षा निकायको विशेष विज्ञप्ति", "ALERT", "#fee2e2", "#ef4444", "#450a0a", 94, "neon", "fade", DEVANAGARI, 34],
      ["Press Conference", "पत्रकार सम्मेलन प्रत्यक्ष", "PRESS", "#ffffff", "#38bdf8", "#082f49", 94, "none", "slide-up", DEVANAGARI, 34],
      ["Top Story Gold", "आजको प्रमुख खबर", "TOP STORY", "#fef08a", "#d4a24c", "#111318", 95, "gold", "slide-up", DEVANAGARI, 38],
      ["Nightline Ticker", "रातको विशेष समाचार सारसंक्षेप", "NIGHTLINE", "#f1f5f9", "#e85d35", "#0b0c10", 94, "none", "typewriter", DEVANAGARI, 32],
    ],
  },
  {
    cat: "Cinematic",
    base: "cinematic-title",
    x: 0.5,
    y: 0.48,
    align: "center",
    items: [
      ["Epic Feature Title", "THE HIMALAYAN ODYSSEY", "A Film by DrishyaCut", "#ffffff", "#e85d35", "#000000", 0, "shadow-heavy", "fade", DISPLAY, 62, "#f5d08a", "horizontal", 6],
      ["Golden Epic Serif", "CROWN OF SNOW", "Official Documentary", "#f5d08a", "#d4a24c", "#000000", 0, "gold", "fade", SERIF, 64, "#b45309", "horizontal", 5],
      ["Silver Screen Credit", "SILENT PEAKS", "Directed in Nepal", "#e2e8f0", "#94a3b8", "#000000", 0, "silver", "fade", SERIF, 58, "#64748b", "horizontal", 7],
      ["Chrome Trailer Title", "BEYOND HORIZON", "Coming This Winter", "#f8fafc", "#38bdf8", "#000000", 0, "chrome", "pop", DISPLAY, 64, "#94a3b8", "horizontal", 4],
      ["Wide Anamorphic", "VALLEY OF ECHOES", "4K Master Edition", "#ffffff", "#d4a24c", "#000000", 0, "metallic", "fade", DISPLAY, 56, "#cbd5e1", "horizontal", 10],
      ["Sunset Drama", "LAST MONSOON", "Original Score", "#fed7aa", "#f97316", "#000000", 0, "gradient", "fade", SERIF, 60, "#be185d", "horizontal", 4],
      ["Noir Detective", "SHADOWS AT DUSK", "Act One", "#e4e4e7", "#71717a", "#000000", 0, "reflection", "fade", SERIF, 58, "#52525b", "horizontal", 6],
      ["Nepali Feature Film", "हिमालको कथा", "डकुमेन्ट्री चलचित्र", "#fef3c7", "#d4a24c", "#000000", 0, "gold", "fade", DEVANAGARI, 62, "#f59e0b", "horizontal", 2],
      ["Arctic Whisper", "FROZEN PASS", "Altitude 5,416m", "#e0f2fe", "#38bdf8", "#000000", 0, "glass", "fade", DISPLAY, 58, "#bae6fd", "horizontal", 8],
      ["Ember Trailer", "RISE FROM ASH", "True Account", "#fde68a", "#ef4444", "#000000", 0, "fire", "pop", DISPLAY, 64, "#b91c1c", "horizontal", 3],
      ["Smoke Prologue", "UNTOLD JOURNEY", "Prologue · 2026", "#d4d4d8", "#71717a", "#000000", 0, "smoke", "fade", SERIF, 54, "#3f3f46", "horizontal", 7],
      ["Director Cut", "DIRECTOR'S CUT", "Extended Edition", "#f8fafc", "#e85d35", "#000000", 0, "bevel", "slide-down", DISPLAY, 56, "#94a3b8", "horizontal", 5],
      ["3D Trailer Impact", "SUMMIT", "One Chance. No Retreat.", "#ffffff", "#e85d35", "#000000", 0, "3d", "pop", DISPLAY, 72, "#e85d35", "horizontal", 4],
      ["Emerald Tale", "TEA & MIST", "Ilam Chronicles", "#d1fae5", "#10b981", "#000000", 0, "gradient", "fade", SERIF, 60, "#059669", "horizontal", 5],
      ["Vertical Film Title", "NEPAL", "A Visual Poem", "#f8fafc", "#d4a24c", "#000000", 0, "shadow-heavy", "fade", DISPLAY, 46, undefined, "vertical", 6],
      ["Curved Festival Seal", "FESTIVAL OFFICIAL SELECTION", "2026", "#f5d08a", "#d4a24c", "#000000", 0, "gold", "fade", DISPLAY, 34, "#b45309", "curved", 3],
    ],
  },
  {
    cat: "Documentary",
    base: "chapter-marker",
    x: 0.34,
    y: 0.24,
    align: "left",
    items: [
      ["Doc Chapter Marker", "CHAPTER 01 · THE ORIGIN", "Field Archive · 2026", "#ffffff", "#d4a24c", "#111319", 84, "none", "slide-up", DISPLAY, 38],
      ["Archive Timestamp", "14 OCT 2024 · 06:42 AM", "Kathmandu Valley", "#fde68a", "#d4a24c", "#0b0c10", 88, "none", "typewriter", MONO, 30],
      ["Field Evidence Header", "EXHIBIT A · ORIGINAL RECORD", "Verified Document", "#f8fafc", "#ef4444", "#18181b", 90, "none", "slide-up", MONO, 30],
      ["Nepali Doc Chapter", "अध्याय १ · पृष्ठभूमि", "खोजमूलक वृत्तचित्र", "#ffffff", "#e85d35", "#0f1117", 86, "none", "slide-up", DEVANAGARI, 38],
      ["Case File Title", "CASE #409 · UNRESOLVED", "Public Records Division", "#e2e8f0", "#f59e0b", "#0b0c10", 90, "emboss", "typewriter", MONO, 32],
      ["Source Citation", "Source: Public Audit Report", "Page 42 · Section 3", "#cbd5e1", "#38bdf8", "#0f172a", 82, "none", "fade", DISPLAY, 28],
      ["Historical Date", "1990 · THE TURNING POINT", "Archival Footage", "#fef3c7", "#a16207", "#1c1917", 88, "silver", "fade", SERIF, 36],
      ["Location Stamp", "POKHARA, NEPAL", "28.2096° N, 83.9856° E", "#ffffff", "#2ee6a6", "#0b0c10", 84, "none", "typewriter", MONO, 30],
      ["Interview Tag", "SENIOR ANALYST", "Recorded in Kathmandu", "#ffffff", "#d4a24c", "#111318", 88, "none", "slide-up", DISPLAY, 34],
      ["Part Two Slate", "PART II · THE EVIDENCE", "Investigative Series", "#f8fafc", "#e85d35", "#0b0c10", 88, "bevel", "fade", DISPLAY, 40],
      ["Witness Account", "“Nobody expected that night.”", "— Anonymous Witness", "#f1f5f9", "#94a3b8", "#0b0c10", 78, "none", "fade", SERIF, 34],
      ["Map Coordinate Tag", "BORDER CHECKPOINT 04", "Elevation 1,240m", "#d1fae5", "#10b981", "#052e16", 88, "none", "typewriter", MONO, 30],
      ["Timeline Milestone", "STEP 03 · FOLLOW THE MONEY", "2022–2025 Flow", "#ffffff", "#f59e0b", "#18181b", 90, "none", "slide-up", DISPLAY, 34],
      ["Nepali Quote Note", "सत्य कहिल्यै लुक्दैन", "— अनुसन्धान टिपोट", "#fef3c7", "#d4a24c", "#14161f", 84, "gold", "fade", DEVANAGARI, 36],
      ["Confidential Stamp", "CONFIDENTIAL", "Restricted Review", "#fecaca", "#dc2626", "#450a0a", 86, "outline", "pop", MONO, 42],
      ["Summary Verdict", "KEY FINDING", "3 Critical Discrepancies", "#ffffff", "#e85d35", "#0f172a", 92, "shadow-heavy", "slide-up", DISPLAY, 36],
    ],
  },
  {
    cat: "Investigative Headlines",
    base: "newspaper-cut",
    x: 0.5,
    y: 0.45,
    align: "center",
    items: [
      ["Press Cutout Alert", "LEAKED REPORT EXPOSED", "Investigation File", "#18181b", "#dc2626", "#f4f0e8", 98, "none", "slide-up", DISPLAY, 46],
      ["Nepali Exposed Banner", "भित्री रहस्य बाहिरियो", "खोज रिपोर्ट", "#18181b", "#dc2626", "#f5efe6", 98, "none", "pop", DEVANAGARI, 46],
      ["Money Trail Headline", "WHERE DID IT GO?", "Financial Deep Dive", "#fef08a", "#ef4444", "#09090b", 92, "shadow-heavy", "pop", DISPLAY, 52],
      ["Redacted Truth", "THE HIDDEN CONTRACT", "Declassified 2026", "#ffffff", "#dc2626", "#09090b", 96, "glitch", "fade", MONO, 42],
      ["Who Is Responsible", "को हो जिम्मेवार ?", "विशेष खोज", "#ffffff", "#f59e0b", "#18181b", 94, "3d", "pop", DEVANAGARI, 50],
      ["Timeline Breakdown", "48 HOURS THAT CHANGED ALL", "Reconstruction", "#e2e8f0", "#38bdf8", "#0f172a", 92, "metallic", "slide-up", DISPLAY, 44],
      ["Inside Sources", "INSIDE THE MEETING", "Exclusive Audio", "#f8fafc", "#e85d35", "#111318", 90, "bevel", "fade", DISPLAY, 48],
      ["Paper Headline Serif", "THE PUBLIC RECORD", "Special Sunday Edition", "#18181b", "#b91c1c", "#fafaf9", 98, "none", "fade", SERIF, 46],
      ["Forensic Label", "VERIFIED SCREENSHOT", "Timestamp Confirmed", "#d1fae5", "#10b981", "#052e16", 92, "glow", "typewriter", MONO, 38],
      ["Dark Dossier", "CLASSIFIED DOSSIER", "Do Not Distribute", "#fca5a5", "#dc2626", "#1c1917", 94, "emboss", "slide-down", MONO, 40],
      ["Audit Gap", "ARABON KO GHOTALA", "Special Episode", "#fef08a", "#dc2626", "#09090b", 94, "fire", "pop", DISPLAY, 48],
      ["Deep Dive Tag", "FACT CHECKED", "Independent Desk", "#ffffff", "#2563eb", "#0f172a", 92, "none", "slide-up", DISPLAY, 42],
      ["Silent Evidence", "THE MISSING MINUTES", "CCTV Review", "#cbd5e1", "#e85d35", "#09090b", 92, "smoke", "fade", DISPLAY, 46],
      ["Shocking Proof", "प्रमाण भेटियो !", "कागजात सहित", "#ffffff", "#dc2626", "#09090b", 92, "shadow-heavy", "pop", DEVANAGARI, 50],
      ["System Failure", "SYSTEMIC FAILURE", "Full Report", "#f8fafc", "#ef4444", "#18181b", 94, "outline", "slide-up", DISPLAY, 48],
    ],
  },
  {
    cat: "Animated Styles",
    base: "bold-reel",
    x: 0.5,
    y: 0.5,
    align: "center",
    items: [
      ["Typewriter Terminal", "DECODING SIGNAL...", "Stand by", "#2ee6a6", "#2ee6a6", "#050608", 80, "glow", "typewriter", MONO, 42],
      ["Pop Reel Hook", "WAIT FOR THIS!", undefined, "#fef08a", "#e85d35", "#000000", 0, "3d", "pop", DISPLAY, 62],
      ["Slide Up Reveal", "STEP INTO THE STORY", "Watch full film", "#ffffff", "#38bdf8", "#0f172a", 72, "gradient", "slide-up", DISPLAY, 48, "#38bdf8"],
      ["Glitch Flash Intro", "SYSTEM ONLINE", "v2.0", "#e0f2fe", "#ec4899", "#09090b", 70, "glitch", "pop", MONO, 50],
      ["Bounce Headline", "MUST WATCH 2026", undefined, "#ffffff", "#f59e0b", "#e85d35", 92, "bevel", "pop", DISPLAY, 48],
      ["Drop Down Banner", "NEW CHAPTER", "Starting now", "#f8fafc", "#d4a24c", "#111318", 82, "gold", "slide-down", DISPLAY, 46],
      ["Nepali Typewriter", "सत्यको खोजीमा...", "नयाँ श्रृंखला", "#fef3c7", "#e85d35", "#0b0c10", 78, "shadow-heavy", "typewriter", DEVANAGARI, 46],
      ["Kinetic Fire", "UNSTOPPABLE", undefined, "#fde047", "#ef4444", "#000000", 0, "fire", "pop", DISPLAY, 66, "#dc2626"],
      ["Neon Pulse", "ELECTRIC NIGHT", "Live Session", "#e0f2fe", "#22d3ee", "#000000", 0, "neon", "fade", DISPLAY, 56],
      ["Fade Glass Slide", "CLEAN & MODERN", "Minimal Title", "#ffffff", "#94a3b8", "#1e293b", 60, "glass", "slide-up", DISPLAY, 44],
      ["Chrome Slam", "NEXT LEVEL", "Studio Quality", "#f8fafc", "#38bdf8", "#000000", 0, "chrome", "pop", DISPLAY, 64, "#64748b"],
      ["Liquid Flow", "SMOOTH MOTION", undefined, "#a5f3fc", "#818cf8", "#000000", 0, "liquid", "fade", DISPLAY, 58, "#c084fc"],
      ["Smoke Entry", "OUT OF SHADOWS", undefined, "#e4e4e7", "#71717a", "#000000", 0, "smoke", "fade", SERIF, 54],
      ["Gold Fade In", "SIGNATURE SERIES", "Edition 01", "#f5d08a", "#d4a24c", "#000000", 0, "gold", "fade", SERIF, 52],
      ["Outline Pop", "BIG NEWS!", undefined, "#ffffff", "#e85d35", "#000000", 0, "outline", "pop", DISPLAY, 70],
    ],
  },
  {
    cat: "Modern Typography",
    base: "split-bar",
    x: 0.5,
    y: 0.5,
    align: "center",
    items: [
      ["Swiss Grid Bold", "DESIGN FORWARD", "Editorial 2026", "#ffffff", "#e85d35", "#0b0c10", 88, "none", "slide-up", DISPLAY, 50, undefined, "horizontal", 4],
      ["Wide Minimal Caps", "STUDIO ARCHIVE", undefined, "#f1f5f9", "#d4a24c", "#000000", 0, "metallic", "fade", DISPLAY, 44, "#94a3b8", "horizontal", 12],
      ["Duotone Split", "FUTURE VISION", "Creative Tech", "#fde047", "#38bdf8", "#0f172a", 86, "gradient", "slide-up", DISPLAY, 48, "#38bdf8"],
      ["Monospace Spec", "FRAME_RATE: 60FPS", "4K MASTER", "#2ee6a6", "#2ee6a6", "#050608", 85, "none", "typewriter", MONO, 36],
      ["Magazine Serif", "The Art of Visuals", "Issue No. 08", "#fafaf9", "#d4a24c", "#18181b", 76, "none", "fade", SERIF, 50],
      ["Clean White Slab", "PURE CONTRAST", undefined, "#0b0c10", "#e85d35", "#f8fafc", 96, "none", "pop", DISPLAY, 48],
      ["Geometric Stack", "FORM & LIGHT", "Architecture", "#e2e8f0", "#38bdf8", "#09090b", 82, "bevel", "slide-down", DISPLAY, 46, undefined, "horizontal", 6],
      ["Vertical Accent", "KATHMANDU", "2026", "#f8fafc", "#e85d35", "#000000", 0, "shadow-heavy", "fade", DISPLAY, 42, undefined, "vertical", 5],
      ["Curved Brand Arc", "CREATIVE PRODUCTION STUDIO", undefined, "#f8fafc", "#d4a24c", "#000000", 0, "gold", "fade", DISPLAY, 34, undefined, "curved", 4],
      ["Modern Devanagari", "आधुनिक डिजाइन स्टुडियो", "नेपाली टाइपोग्राफी", "#ffffff", "#38bdf8", "#0f172a", 80, "gradient", "slide-up", DEVANAGARI, 44, "#38bdf8"],
    ],
  },
  {
    cat: "Social Media",
    base: "karaoke-box",
    x: 0.5,
    y: 0.78,
    align: "center",
    items: [
      ["Viral Yellow Hook", "WAIT FOR THE ENDING!", undefined, "#0b0c10", "#facc15", "#facc15", 98, "none", "pop", DISPLAY, 44],
      ["Reels Coral Punch", "STOP SCROLLING", undefined, "#ffffff", "#e85d35", "#e85d35", 96, "shadow-heavy", "pop", DISPLAY, 46],
      ["TikTok Neon Captions", "THIS CHANGES EVERYTHING", undefined, "#e0f2fe", "#22d3ee", "#082f49", 80, "neon", "pop", DISPLAY, 42],
      ["Subscribe Button", "SUBSCRIBE & HIT BELL", "New videos weekly", "#ffffff", "#dc2626", "#dc2626", 96, "bevel", "pop", DISPLAY, 36],
      ["Follow CTA", "FOLLOW FOR PART 2", undefined, "#0b0c10", "#2ee6a6", "#2ee6a6", 96, "none", "slide-up", DISPLAY, 38],
      ["Comment Prompt", "WHAT DO YOU THINK?", "Drop a comment", "#ffffff", "#8b5cf6", "#4c1d95", 90, "glass", "pop", DISPLAY, 38],
      ["Nepali Viral Hook", "यो भिडिओ अन्तिमसम्म हेर्नुहोस्", undefined, "#0b0c10", "#facc15", "#facc15", 98, "none", "pop", DEVANAGARI, 40],
      ["Podcast Bold Quote", "Here's the truth...", undefined, "#ffffff", "#f59e0b", "#09090b", 82, "shadow-heavy", "pop", DISPLAY, 44],
      ["Story Tag Chip", "NEW REEL · WATCH NOW", undefined, "#0b0c10", "#e85d35", "#f5efe6", 98, "none", "slide-down", DISPLAY, 32],
      ["Share Callout", "SAVE & SHARE THIS", undefined, "#fef3c7", "#f97316", "#7c2d12", 92, "gradient", "pop", DISPLAY, 38, "#ef4444"],
    ],
  },
  {
    cat: "Lower Thirds",
    base: "lower-third-news",
    x: 0.34,
    y: 0.82,
    align: "left",
    items: [
      ["Broadcast Anchor Bar", "Rajesh Sharma", "Senior Correspondent · Kathmandu", "#ffffff", "#e85d35", "#111318", 92, "none", "slide-up", DISPLAY, 36],
      ["Nepali Reporter ID", "सुनिता थापा", "प्रमुख संवाददाता · प्रत्यक्ष", "#ffffff", "#dc2626", "#0b0c10", 92, "none", "slide-up", DEVANAGARI, 36],
      ["Gold Executive Bar", "Dr. Maya Gurung", "Chief Economist", "#fef3c7", "#d4a24c", "#1c1917", 92, "gold", "slide-up", SERIF, 36],
      ["Teal Tech Guest", "Aarav Basnet", "Product Architect", "#ffffff", "#2ee6a6", "#0b141a", 90, "none", "slide-up", DISPLAY, 36],
      ["Glass Lower Third", "Sita Adhikari", "Documentary Director", "#f8fafc", "#38bdf8", "#1e293b", 68, "glass", "fade", DISPLAY, 36],
      ["Minimal Line Name", "Bikram Rai", "Cinematographer", "#ffffff", "#d4a24c", "#000000", 40, "none", "slide-up", DISPLAY, 36],
      ["Corporate Blue Desk", "Kiran Shrestha", "Managing Director", "#ffffff", "#2563eb", "#0f172a", 92, "none", "slide-up", DISPLAY, 36],
      ["Podcast Speaker ID", "Host · Episode 42", "Recorded Live", "#fef08a", "#f59e0b", "#18181b", 88, "none", "slide-up", DISPLAY, 34],
      ["Investigative Witness", "SOURCE PROTECTED", "Identity Verified by Desk", "#fca5a5", "#dc2626", "#09090b", 94, "emboss", "typewriter", MONO, 32],
      ["Event Speaker Tag", "Keynote Speaker", "Main Auditorium · 10:00 AM", "#ffffff", "#a855f7", "#1e1b4b", 90, "none", "slide-up", DISPLAY, 34],
    ],
  },
  {
    cat: "Glowing",
    base: "neon-cyber",
    x: 0.5,
    y: 0.5,
    align: "center",
    items: [
      ["Cyan Neon Sign", "NIGHT CITY", "Neon Edition", "#e0f2fe", "#22d3ee", "#000000", 0, "neon", "fade", DISPLAY, 60],
      ["Hot Pink Glow", "AFTER DARK", "Live Mix", "#fce7f3", "#ec4899", "#000000", 0, "neon", "pop", DISPLAY, 58],
      ["Electric Lime", "ENERGY ON", undefined, "#ecfccb", "#84cc16", "#000000", 0, "glow", "pop", DISPLAY, 60],
      ["Violet Dream Glow", "AURA STUDIO", "Vol. 04", "#f3e8ff", "#a855f7", "#000000", 0, "neon", "fade", DISPLAY, 58],
      ["Solar Amber Glow", "GOLDEN GLOW", undefined, "#fef3c7", "#f59e0b", "#000000", 0, "glow", "fade", DISPLAY, 58],
      ["Crimson Laser", "RED ALERT", undefined, "#ffe4e6", "#f43f5e", "#000000", 0, "neon", "pop", DISPLAY, 62],
      ["Mint Matrix Glow", "ACCESS GRANTED", undefined, "#d1fae5", "#2ee6a6", "#000000", 0, "neon", "typewriter", MONO, 48],
      ["Ice Blue Halo", "FROST BITE", undefined, "#e0f2fe", "#38bdf8", "#000000", 0, "glow", "fade", DISPLAY, 60],
      ["Fire Halo Text", "BLAZE 2026", undefined, "#fef08a", "#f97316", "#000000", 0, "fire", "pop", DISPLAY, 62, "#dc2626"],
      ["Nepali Neon Glow", "नेपाल विशेष", "रात्रि प्रसारण", "#e0f2fe", "#38bdf8", "#000000", 0, "neon", "fade", DEVANAGARI, 56],
    ],
  },
  {
    cat: "3D Styles",
    base: "outline-impact",
    x: 0.5,
    y: 0.5,
    align: "center",
    items: [
      ["3D Extrude Coral", "IMPACT 3D", undefined, "#ffffff", "#e85d35", "#000000", 0, "3d", "pop", DISPLAY, 70],
      ["3D Gold Monument", "ROYAL GOLD", undefined, "#f5d08a", "#92400e", "#000000", 0, "gold", "fade", DISPLAY, 66, "#b45309"],
      ["3D Silver Steel", "STEEL EDGE", undefined, "#e2e8f0", "#475569", "#000000", 0, "silver", "pop", DISPLAY, 66, "#64748b"],
      ["3D Chrome Mirror", "CHROME", undefined, "#f8fafc", "#38bdf8", "#000000", 0, "chrome", "pop", DISPLAY, 72, "#64748b"],
      ["3D Cobalt Depth", "BROADCAST", undefined, "#ffffff", "#2563eb", "#000000", 0, "3d", "slide-up", DISPLAY, 64],
      ["3D Fire Extrude", "EXPLOSIVE", undefined, "#fef08a", "#dc2626", "#000000", 0, "fire", "pop", DISPLAY, 66, "#b91c1c"],
      ["3D Emboss Slate", "ENGRAVED", undefined, "#cbd5e1", "#334155", "#000000", 0, "emboss", "fade", SERIF, 62],
      ["3D Bevel Cinema", "PREMIERE", undefined, "#f8fafc", "#d4a24c", "#000000", 0, "bevel", "fade", DISPLAY, 64],
      ["3D Glitch Block", "ERROR 404", undefined, "#ffffff", "#06b6d4", "#000000", 0, "glitch", "pop", MONO, 64],
      ["3D Devanagari", "महासंग्राम", undefined, "#fef08a", "#dc2626", "#000000", 0, "3d", "pop", DEVANAGARI, 64],
    ],
  },
  {
    cat: "Minimalist",
    base: "minimal-subtitle",
    x: 0.5,
    y: 0.85,
    align: "center",
    items: [
      ["Clean White Sub", "Clear, readable captions for every screen.", undefined, "#f8fafc", "#e85d35", "#000000", 62, "none", "fade", DISPLAY, 34],
      ["Nepali Clean Sub", "नेपाली भाषामा स्पष्ट र सुन्दर क्याप्सन।", undefined, "#ffffff", "#e85d35", "#000000", 66, "none", "fade", DEVANAGARI, 34],
      ["Whisper Thin", "A quiet moment in the valley.", undefined, "#f1f5f9", "#94a3b8", "#000000", 0, "shadow-heavy", "fade", SERIF, 36],
      ["Boxed Hairline", "MINIMAL NOTE", "Section 01", "#f8fafc", "#64748b", "#0b0c10", 56, "none", "fade", DISPLAY, 32],
      ["Muted Gold Caption", "Recorded on location in Mustang", undefined, "#fef3c7", "#d4a24c", "#0b0c10", 52, "none", "fade", DISPLAY, 30],
      ["Soft Frost Caption", "Ambient soundscape preview", undefined, "#ffffff", "#38bdf8", "#1e293b", 48, "glass", "fade", DISPLAY, 32],
      ["Editorial Footnote", "Fig. 02 — Morning light over Phewa", undefined, "#e2e8f0", "#cbd5e1", "#000000", 0, "none", "fade", SERIF, 28],
      ["Timecode Minimal", "TC 00:04:12:08", undefined, "#cbd5e1", "#e85d35", "#0b0c10", 60, "none", "typewriter", MONO, 28],
      ["Simple Credit", "Music · Original Studio Score", undefined, "#e2e8f0", "#94a3b8", "#000000", 40, "none", "fade", DISPLAY, 28],
      ["Clean Lower Note", "Kathmandu · Nepal", undefined, "#f8fafc", "#2ee6a6", "#000000", 50, "none", "slide-up", DISPLAY, 32],
    ],
  },
  {
    cat: "Dramatic Headlines",
    base: "quote-card",
    x: 0.5,
    y: 0.5,
    align: "center",
    items: [
      ["Stark Truth", "THE FINAL HOUR", "No Turning Back", "#ffffff", "#dc2626", "#09090b", 82, "shadow-heavy", "fade", DISPLAY, 58],
      ["Fire Storm Title", "BURN THE SCRIPT", undefined, "#fde047", "#ef4444", "#09090b", 70, "fire", "pop", DISPLAY, 58, "#991b1b"],
      ["Blood & Ink", "CONFESSION", "Tape 03 of 07", "#fee2e2", "#b91c1c", "#09090b", 86, "smoke", "fade", SERIF, 60],
      ["Liquid Tension", "POINT OF BREAK", undefined, "#e0f2fe", "#38bdf8", "#020617", 76, "liquid", "fade", DISPLAY, 58, "#6366f1"],
      ["Dramatic Quote", "“Every frame holds a secret.”", "— Director's Note", "#f8fafc", "#d4a24c", "#0b0c10", 84, "reflection", "fade", SERIF, 42],
      ["Nepali Dramatic", "अन्तिम सत्यको खुलासा", "विशेष रिपोर्ट", "#fef3c7", "#dc2626", "#09090b", 88, "gold", "slide-up", DEVANAGARI, 52],
      ["Shattered Glass", "BROKEN PROMISE", undefined, "#f1f5f9", "#94a3b8", "#0f172a", 74, "glass", "pop", DISPLAY, 56],
      ["Chrome Threat", "ZERO TRUST", "Investigation Series", "#f8fafc", "#ef4444", "#09090b", 80, "chrome", "fade", DISPLAY, 62, "#94a3b8"],
      ["Heavy Outline Drama", "EXPOSED", "Watch Full Story", "#ffffff", "#dc2626", "#000000", 0, "outline", "pop", DISPLAY, 72],
      ["Monumental Gold", "LEGACY", "1950 — 2026", "#f5d08a", "#d4a24c", "#0b0c10", 78, "gold", "fade", SERIF, 66, "#b45309"],
    ],
  },
];

export const TEXT_LIBRARY_PRESETS: TextLibraryPreset[] = GROUPS.flatMap((g) =>
  g.items.map((item, idx) => {
    const [
      name,
      sampleText,
      sampleSubtitle,
      color,
      accentColor,
      bgColor,
      bgOpacity,
      textEffect,
      animation,
      fontFamily = DISPLAY,
      fontSize = 46,
      gradientEndColor,
      layoutMode = "horizontal",
      letterSpacing = 0,
    ] = item;
    return {
      id: `txtlib-${g.cat.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${idx + 1}`,
      name,
      category: g.cat,
      sampleText,
      sampleSubtitle,
      fontSize,
      fontFamily,
      x: g.x,
      y: g.y,
      color,
      accentColor,
      gradientEndColor,
      bgColor,
      bgOpacity,
      align: g.align,
      bold: true,
      shadow: textEffect !== "none" || bgOpacity < 50,
      animation,
      textEffect,
      layoutMode,
      letterSpacing,
      strokeColor: textEffect === "outline" ? accentColor : undefined,
      strokeWidth: textEffect === "outline" ? 6 : undefined,
      baseTemplateId: g.base,
    };
  })
);

export const TEXT_LIBRARY_CATEGORIES: TextLibraryCategory[] = Array.from(
  new Set(TEXT_LIBRARY_PRESETS.map((t) => t.category))
);
