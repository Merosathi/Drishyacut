import { AudioLibraryCategory, AudioLibraryItem } from "../../types/studio";

type SynthPreset = AudioLibraryItem["synthPreset"];

interface AudioGroup {
  category: AudioLibraryCategory;
  kind: "music" | "sfx" | "ambience";
  preset: SynthPreset;
  items: Array<[string, number, string, number, number, number, number?]>;
  // [name, duration, mood, baseFreq, scaleOffset, filterCutoff, bpm]
}

const GROUPS: AudioGroup[] = [
  {
    category: "News",
    kind: "music",
    preset: "news-fanfare",
    items: [
      ["Prime Desk Intro", 8, "Authoritative", 220, 0, 2400, 124],
      ["Evening Bulletin Bed", 12, "Urgent Crisp", 196, 2, 2200, 118],
      ["Headline Sting", 5, "Sharp", 261.6, 0, 2800, 132],
      ["Global Wire Loop", 14, "Modern", 246.9, 1, 2100, 120],
      ["Parliament Live Cue", 10, "Formal", 185, 3, 1900, 112],
      ["Anchor Return Bumper", 6, "Clean", 293.7, 0, 2600, 126],
      ["Morning Desk Pulse", 12, "Bright", 329.6, 2, 2900, 122],
      ["Special Edition Theme", 15, "Grand", 164.8, 0, 2300, 116],
      ["Closing Credits Bed", 14, "Steady", 207.7, 1, 2000, 110],
    ],
  },
  {
    category: "Breaking",
    kind: "music",
    preset: "breaking-pulse",
    items: [
      ["Breaking Red Alert", 8, "High Alert", 146.8, 0, 2500, 138],
      ["Urgent Ticker Pulse", 12, "Driving", 130.8, 1, 2200, 142],
      ["Emergency Flash Cue", 6, "Intense", 155.6, 0, 2700, 148],
      ["Live Update Bed", 14, "Fast", 138.6, 2, 2400, 136],
      ["Developing Story Loop", 12, "Tense", 123.5, 0, 2100, 130],
      ["Election Flash Beat", 10, "Dynamic", 174.6, 1, 2600, 140],
      ["Breaking Transition", 4, "Immediate", 196, 0, 3000, 150],
      ["Nightline Alert", 12, "Urgent", 116.5, 2, 1900, 128],
    ],
  },
  {
    category: "Documentary",
    kind: "music",
    preset: "doc-ambient",
    items: [
      ["Himalayan Horizons", 16, "Reflective", 146.8, 0, 1400, 72],
      ["Silent Valley Bed", 18, "Spacious", 130.8, 2, 1200, 68],
      ["Archival Reflections", 16, "Thoughtful", 164.8, 1, 1350, 76],
      ["Chronicle Underscore", 14, "Neutral", 174.6, 0, 1500, 82],
      ["People & Culture", 16, "Warm", 196, 3, 1600, 84],
      ["Mountain Journey", 18, "Expansive", 110, 0, 1250, 70],
      ["Historical Account", 15, "Serious", 123.5, 2, 1100, 66],
      ["Field Notes Pad", 14, "Subtle", 185, 1, 1450, 74],
      ["Final Epilogue", 16, "Moving", 155.6, 0, 1300, 64],
    ],
  },
  {
    category: "Investigation",
    kind: "music",
    preset: "investigation-tick",
    items: [
      ["Paper Trail Clock", 12, "Methodical", 110, 0, 1700, 112],
      ["Evidence Room Tick", 14, "Focused", 116.5, 1, 1850, 116],
      ["Follow The Money", 12, "Driven", 130.8, 0, 2000, 122],
      ["Unsealed Dossier", 14, "Dark", 98, 2, 1500, 104],
      ["Midnight Audit", 15, "Suspenseful", 103.8, 0, 1600, 108],
      ["Source Contact", 12, "Quiet Tension", 123.5, 1, 1400, 96],
      ["Hidden Ledger", 14, "Serious", 92.5, 2, 1550, 102],
      ["Timeline Breakdown", 10, "Crisp", 138.6, 0, 2100, 120],
      ["Cross Examination", 12, "Pressing", 146.8, 1, 1950, 114],
    ],
  },
  {
    category: "Suspense",
    kind: "music",
    preset: "suspense-drone",
    items: [
      ["Low Dread Drone", 16, "Ominous", 55, 0, 900],
      ["Shadow Corridor", 15, "Eerie", 61.7, 1, 820],
      ["Held Breath Bed", 14, "Tight", 65.4, 0, 760],
      ["Before The Reveal", 12, "Anticipation", 73.4, 2, 1050],
      ["Watchful Eyes", 16, "Cold", 58.3, 1, 880],
      ["Rising Tension Pad", 14, "Building", 82.4, 0, 1150],
      ["Dark Horizon", 18, "Deep", 49, 0, 700],
      ["Interrogation Hum", 14, "Uneasy", 69.3, 2, 850],
    ],
  },
  {
    category: "Mystery",
    kind: "music",
    preset: "mystery-piano",
    items: [
      ["Missing File Keys", 14, "Enigmatic", 220, 0, 1900, 78],
      ["Midnight Question", 12, "Haunting", 196, 2, 1750, 74],
      ["Foggy Clue Piano", 15, "Quiet", 246.9, 1, 1650, 70],
      ["Unanswered Call", 13, "Pensive", 207.7, 0, 1800, 80],
      ["Secret Corridor", 14, "Curious", 261.6, 3, 2000, 82],
      ["Locked Drawer", 12, "Subtle", 185, 1, 1600, 72],
      ["Forgotten Note", 15, "Delicate", 233.1, 0, 1700, 68],
      ["Echoing Steps", 14, "Shadowy", 174.6, 2, 1550, 76],
    ],
  },
  {
    category: "Crime",
    kind: "music",
    preset: "investigation-tick",
    items: [
      ["Crime Scene Tape", 14, "Gritty", 87.3, 0, 1450, 98],
      ["Cold Case Pulse", 16, "Somber", 82.4, 1, 1300, 92],
      ["Alibi Check", 12, "Sharp", 98, 2, 1650, 108],
      ["Night Precinct", 14, "Noir", 77.8, 0, 1400, 94],
      ["Forensic Lab", 12, "Clinical", 110, 1, 1900, 110],
      ["Case Closed Theme", 15, "Solemn", 92.5, 0, 1350, 86],
      ["Wiretap Loop", 14, "Tense", 103.8, 2, 1500, 102],
      ["Suspect Profile", 12, "Dark", 73.4, 1, 1250, 90],
    ],
  },
  {
    category: "Political",
    kind: "music",
    preset: "corporate-warm",
    items: [
      ["Assembly Anthem", 14, "Stately", 164.8, 0, 1800, 104],
      ["Debate Stage Bed", 12, "Balanced", 196, 1, 2000, 112],
      ["Policy Deep Dive", 15, "Analytical", 174.6, 0, 1750, 100],
      ["Campaign Trail", 14, "Momentum", 220, 2, 2200, 118],
      ["Election Night Watch", 16, "Strategic", 146.8, 1, 1900, 114],
      ["Coalition Talks", 13, "Tense Calm", 155.6, 0, 1650, 96],
      ["State Address", 14, "Formal", 185, 2, 1850, 98],
      ["Civic Voices", 14, "Hopeful", 246.9, 0, 2100, 106],
    ],
  },
  {
    category: "Cinematic",
    kind: "music",
    preset: "cinematic-rise",
    items: [
      ["Trailer Rise Epic", 10, "Monumental", 73.4, 0, 2200],
      ["Summit Reveal Swell", 12, "Awe", 82.4, 2, 2400],
      ["Heroic Horizon", 14, "Uplifting", 98, 0, 2600],
      ["Slow Motion Build", 10, "Dramatic", 65.4, 1, 1900],
      ["Chapter Climax", 12, "Powerful", 87.3, 0, 2500],
      ["Wide Shot Wonder", 15, "Inspiring", 110, 2, 2300],
      ["Golden Hour Swell", 14, "Warm Epic", 123.5, 0, 2100],
      ["Final Frame Rise", 11, "Grand", 92.5, 1, 2700],
    ],
  },
  {
    category: "Emotional",
    kind: "music",
    preset: "emotional-pad",
    items: [
      ["Tender Memories", 16, "Nostalgic", 196, 0, 1500, 68],
      ["Quiet Grief", 15, "Somber", 164.8, 1, 1250, 62],
      ["Hopeful Dawn", 16, "Uplifting", 220, 2, 1800, 76],
      ["Homecoming Pad", 14, "Warm", 174.6, 0, 1650, 72],
      ["Unspoken Words", 15, "Intimate", 185, 1, 1400, 66],
      ["Healing Rain Pad", 16, "Gentle", 207.7, 2, 1550, 70],
      ["Stillness After", 14, "Peaceful", 233.1, 0, 1600, 64],
      ["Human Story", 16, "Empathetic", 146.8, 1, 1700, 74],
    ],
  },
  {
    category: "Dramatic",
    kind: "music",
    preset: "action-drum",
    items: [
      ["Heavy Verdict Drums", 12, "Commanding", 65.4, 0, 1900, 108],
      ["Confrontation Beat", 12, "Fierce", 73.4, 1, 2100, 120],
      ["Critical Decision", 10, "Bold", 82.4, 0, 2000, 114],
      ["Storm Warning Pulse", 14, "Driving", 61.7, 2, 1850, 118],
      ["Countdown March", 12, "Relentless", 77.8, 0, 2200, 126],
      ["High Stakes Drum", 12, "Intense", 69.3, 1, 2300, 124],
      ["Reveal Percussion", 10, "Punchy", 87.3, 0, 2400, 130],
      ["Turning Point", 14, "Weighty", 58.3, 2, 1750, 102],
    ],
  },
  {
    category: "Horror",
    kind: "music",
    preset: "horror-sting",
    items: [
      ["Dissonant Sting", 5, "Shock", 92.5, 0, 2200],
      ["Haunted Corridor", 14, "Creepy", 55, 1, 900],
      ["Sudden Reveal Hit", 4, "Startle", 103.8, 0, 2600],
      ["Abyss Whisper", 15, "Unsettling", 46.2, 2, 720],
      ["Broken Music Box", 12, "Uncanny", 261.6, 1, 1800],
      ["Night Terror Swell", 10, "Dread", 61.7, 0, 1400],
      ["Ghostly Scrape", 6, "Chilling", 138.6, 2, 2000],
      ["Shadows Closing", 14, "Dark", 51.9, 1, 820],
    ],
  },
  {
    category: "Tech",
    kind: "music",
    preset: "tech-arp",
    items: [
      ["Cyber Data Arp", 14, "Futuristic", 261.6, 0, 2800, 124],
      ["Digital Network", 12, "Smart", 293.7, 2, 2600, 128],
      ["Startup Launch", 14, "Innovative", 329.6, 0, 3000, 122],
      ["Code Stream Pulse", 12, "Minimal Tech", 220, 1, 2400, 118],
      ["Satellite Link", 14, "Clean", 246.9, 0, 2500, 116],
      ["Quantum Grid", 12, "Sleek", 277.2, 2, 2700, 130],
      ["Product Spec Tour", 15, "Crisp", 311.1, 0, 2900, 120],
      ["Signal Synth", 13, "Modern", 233.1, 1, 2300, 126],
    ],
  },
  {
    category: "Corporate",
    kind: "music",
    preset: "corporate-warm",
    items: [
      ["Clean Presentation", 15, "Confident", 261.6, 0, 2200, 112],
      ["Annual Report Bed", 16, "Professional", 220, 2, 2000, 108],
      ["Keynote Opener", 12, "Bright", 293.7, 0, 2500, 118],
      ["Brand Story Warm", 16, "Trustworthy", 196, 1, 1950, 104],
      ["Studio Explainer", 14, "Light", 329.6, 0, 2400, 116],
      ["Team Spotlight", 14, "Positive", 246.9, 2, 2300, 114],
      ["Financial Briefing", 15, "Steady", 207.7, 0, 2100, 106],
      ["Summit Recap", 16, "Upbeat", 277.2, 1, 2600, 120],
    ],
  },
  {
    category: "Ambient",
    kind: "ambience",
    preset: "doc-ambient",
    items: [
      ["Warm Room Tone", 16, "Calm", 98, 0, 900],
      ["Glass Studio Air", 16, "Clean", 130.8, 1, 1100],
      ["Late Night hum", 18, "Deep Calm", 82.4, 0, 750],
      ["Soft Drone Bed", 16, "Neutral", 110, 2, 950],
      ["Meditation Wash", 18, "Serene", 146.8, 0, 1050],
      ["Horizon Air", 16, "Open", 164.8, 1, 1200],
      ["Minimal Horizon", 15, "Quiet", 123.5, 0, 880],
      ["Velvet Background", 16, "Subtle", 116.5, 2, 920],
    ],
  },
  {
    category: "Nature",
    kind: "ambience",
    preset: "rain-noise",
    items: [
      ["Monsoon Rain Roof", 14, "Organic", 400, 0, 1800],
      ["Gentle Valley Rain", 16, "Soothing", 360, 0, 1300],
      ["Heavy Storm Wash", 14, "Intense", 260, 0, 2200],
      ["Himalayan Wind", 16, "Airy", 180, 0, 950],
      ["Pine Forest Breeze", 16, "Peaceful", 220, 0, 1200],
      ["River Rapids", 15, "Flowing", 310, 0, 1600],
      ["Distant Waterfall", 16, "Full", 280, 0, 1400],
      ["High Pass Gusts", 14, "Cold", 150, 0, 820],
    ],
  },
  {
    category: "Action",
    kind: "music",
    preset: "action-drum",
    items: [
      ["Chase Beat 140", 12, "Adrenaline", 82.4, 0, 2400, 140],
      ["Fast Cut Percussion", 10, "Kinetic", 92.5, 1, 2600, 148],
      ["Impact Rally", 12, "Explosive", 73.4, 0, 2500, 136],
      ["Momentum Loop", 14, "Energetic", 87.3, 2, 2300, 134],
      ["Street Sprint", 12, "Gritty Fast", 98, 0, 2700, 144],
      ["Peak Adrenaline", 10, "Urgent", 69.3, 1, 2550, 150],
      ["Tactical Ops", 12, "Sharp", 77.8, 0, 2100, 128],
      ["Breakout Hit", 11, "Bold", 103.8, 2, 2650, 138],
    ],
  },
  {
    category: "Thriller",
    kind: "music",
    preset: "heartbeat-pulse",
    items: [
      ["Slow Heartbeat 68", 12, "Claustrophobic", 58, 0, 420, 68],
      ["Panic Pulse 110", 10, "Racing", 62, 0, 520, 110],
      ["Final Seconds 126", 10, "Urgent", 66, 0, 600, 126],
      ["Deep Sub Pulse", 14, "Heavy", 52, 0, 380, 76],
      ["Silent Stalker", 14, "Tense", 55, 0, 400, 64],
      ["Countdown Beat", 12, "Sharp", 68, 0, 560, 100],
      ["Chase Heartbeat", 12, "Fast", 64, 0, 580, 120],
      ["Trapped Breath", 14, "Dark", 50, 0, 360, 72],
    ],
  },
  {
    category: "SFX",
    kind: "sfx",
    preset: "impact-boom",
    items: [
      ["Cinema Sub Boom", 3.5, "Heavy Hit", 58, 0, 800],
      ["Deep Trailer Thud", 3.0, "Punchy", 68, 0, 950],
      ["Logo Reveal Hit", 2.8, "Clean Hit", 92, 0, 1400],
      ["Title Slam", 2.5, "Crisp", 78, 0, 1200],
      ["Dramatic Drop", 4.0, "Massive", 48, 0, 700],
      ["Fast Air Whoosh", 1.2, "Sweep", 300, 0, 2600],
      ["Deep Transition Whoosh", 2.0, "Low Sweep", 180, 0, 1500],
      ["Glitch Stutter Hit", 1.5, "Digital", 240, 0, 3200],
      ["Camera Shutter Snap", 0.8, "Mechanical", 1200, 0, 4200],
      ["Typewriter Key Tap", 0.6, "Crisp Tap", 900, 0, 3800],
      ["News Alert Ping", 1.6, "Urgent Bell", 880, 0, 3400],
      ["Notification Chime", 1.2, "Clean", 1046.5, 0, 3600],
      ["Sonar Ping Evidence", 2.2, "Mystery", 740, 0, 2800],
      ["Court Gavel Strike", 1.5, "Authoritative", 110, 0, 1100],
      ["Riser Flash Sweep", 2.5, "Build", 140, 0, 2800],
      ["Electric Glitch Zap", 1.4, "Tech", 420, 0, 3400],
    ],
  },
];

function resolveSfxPreset(category: AudioLibraryCategory, name: string, fallback: SynthPreset): SynthPreset {
  if (category !== "SFX") return fallback;
  const lower = name.toLowerCase();
  if (lower.includes("fast air")) return "whoosh-fast";
  if (lower.includes("whoosh")) return "whoosh-deep";
  if (lower.includes("glitch") || lower.includes("electric")) return "glitch-hit";
  if (lower.includes("shutter")) return "camera-shutter";
  if (lower.includes("typewriter")) return "typewriter-tap";
  if (lower.includes("ping") || lower.includes("chime")) return "alert-ping";
  if (lower.includes("riser")) return "cinematic-rise";
  return "impact-boom";
}

export const AUDIO_LIBRARY_ITEMS: AudioLibraryItem[] = GROUPS.flatMap((g) =>
  g.items.map(([name, duration, mood, baseFreq, scaleOffset, filterCutoff, bpm], i) => ({
    id: `aud-${g.category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${i + 1}`,
    name,
    category: g.category,
    kind: g.kind,
    duration,
    bpm,
    mood,
    license: "Royalty-Free · Commercial Safe",
    synthPreset: resolveSfxPreset(g.category, name, g.preset),
    baseFreq,
    scaleOffset,
    filterCutoff,
  }))
);

export const AUDIO_LIBRARY_CATEGORIES: AudioLibraryCategory[] = Array.from(
  new Set(AUDIO_LIBRARY_ITEMS.map((a) => a.category))
);
