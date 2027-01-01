import { NewsroomGraphicKind, StudioLutPreset } from "../../types/studio";

export const DEFAULT_COLOR_WHEELS = {
  lift: { x: 0, y: 0, luma: 0 },
  gamma: { x: 0, y: 0, luma: 0 },
  gain: { x: 0, y: 0, luma: 0 },
  highlights: 0,
  shadows: 0,
  tint: 0,
  sharpen: 0,
  denoise: 0,
};

export const STUDIO_LUT_PRESETS: StudioLutPreset[] = [
  {
    id: "lut-kodak-2383",
    name: "Kodak 2383 Film",
    category: "Film",
    filter: "golden-kathmandu",
    adjustments: { brightness: 102, contrast: 118, saturation: 114, temperature: 16, vignette: 26, fade: 8, liftHex: "#1b2838", gammaHex: "#8c7a62", gainHex: "#f5d7a1", wheelStrength: 35 },
    wheels: { ...DEFAULT_COLOR_WHEELS, lift: { x: -0.15, y: 0.1, luma: -4 }, gain: { x: 0.18, y: -0.05, luma: 6 } },
  },
  {
    id: "lut-fuji-eterna",
    name: "Fuji Eterna Soft",
    category: "Film",
    filter: "soft-pastel",
    adjustments: { brightness: 104, contrast: 96, saturation: 90, temperature: -4, fade: 18, vignette: 14, liftHex: "#1d2a2a", gammaHex: "#7b8c85", gainHex: "#e6ebe1", wheelStrength: 28 },
    wheels: { ...DEFAULT_COLOR_WHEELS, lift: { x: -0.08, y: 0.05, luma: 4 }, gamma: { x: -0.05, y: 0.02, luma: 2 } },
  },
  {
    id: "lut-newsroom-crisp",
    name: "Broadcast Crisp",
    category: "News",
    filter: "crisp-hdr",
    adjustments: { brightness: 105, contrast: 116, saturation: 112, temperature: -4, vignette: 10, sharpen: 35, wheelStrength: 18, gainHex: "#e6f2ff" },
    wheels: { ...DEFAULT_COLOR_WHEELS, gain: { x: -0.04, y: 0.04, luma: 4 }, sharpen: 35 },
  },
  {
    id: "lut-investigative-noir",
    name: "Investigative Cold",
    category: "Documentary",
    filter: "moody-slate",
    adjustments: { brightness: 94, contrast: 122, saturation: 72, temperature: -18, fade: 10, vignette: 42, liftHex: "#0e1a28", gammaHex: "#4d5d6e", gainHex: "#c2d4e6", wheelStrength: 45 },
    wheels: { ...DEFAULT_COLOR_WHEELS, lift: { x: -0.22, y: 0.15, luma: -6 }, gain: { x: -0.1, y: 0.05, luma: -2 } },
  },
  {
    id: "lut-doc-archive",
    name: "Archive 1990s",
    category: "Documentary",
    filter: "vintage-film",
    adjustments: { brightness: 99, contrast: 100, saturation: 74, temperature: 18, sepia: 32, fade: 22, vignette: 38, liftHex: "#261f18", gainHex: "#ebdec2", wheelStrength: 35 },
    wheels: { ...DEFAULT_COLOR_WHEELS, lift: { x: 0.12, y: -0.06, luma: 2 }, gain: { x: 0.14, y: -0.08, luma: 0 } },
  },
  {
    id: "lut-teal-cinema",
    name: "Blockbuster Teal/Orange",
    category: "Vibrant",
    filter: "teal-orange",
    adjustments: { brightness: 101, contrast: 120, saturation: 126, temperature: 10, vignette: 28, liftHex: "#0b2e36", gammaHex: "#6f807d", gainHex: "#ffb570", wheelStrength: 48 },
    wheels: { ...DEFAULT_COLOR_WHEELS, lift: { x: -0.25, y: 0.1, luma: -4 }, gain: { x: 0.3, y: -0.12, luma: 6 } },
  },
  {
    id: "lut-election-night",
    name: "Election Night Contrast",
    category: "News",
    filter: "cyber-cool",
    adjustments: { brightness: 98, contrast: 124, saturation: 118, temperature: -12, vignette: 30, liftHex: "#101836", gainHex: "#ffd6d6", wheelStrength: 36 },
    wheels: { ...DEFAULT_COLOR_WHEELS, lift: { x: -0.18, y: 0.12, luma: -4 }, gain: { x: 0.15, y: 0.04, luma: 4 } },
  },
  {
    id: "lut-silver-mono",
    name: "Crime Noir B&W",
    category: "Mood",
    filter: "noir-mono",
    adjustments: { brightness: 100, contrast: 132, saturation: 0, vignette: 45, fade: 8, wheelStrength: 0 },
    wheels: { ...DEFAULT_COLOR_WHEELS },
  },
  {
    id: "lut-himalayan-gold",
    name: "Himalayan Golden",
    category: "Vibrant",
    filter: "warm-sunset",
    adjustments: { brightness: 105, contrast: 110, saturation: 122, temperature: 24, sepia: 12, vignette: 18, gainHex: "#ffd799", wheelStrength: 32 },
    wheels: { ...DEFAULT_COLOR_WHEELS, gain: { x: 0.22, y: -0.1, luma: 5 } },
  },
  {
    id: "lut-horror-green",
    name: "Thriller Toxic Green",
    category: "Mood",
    filter: "moody-slate",
    adjustments: { brightness: 90, contrast: 126, saturation: 68, temperature: -14, vignette: 52, liftHex: "#0b2416", gammaHex: "#425949", gainHex: "#b8d4be", wheelStrength: 50 },
    wheels: { ...DEFAULT_COLOR_WHEELS, lift: { x: -0.2, y: -0.18, luma: -8 } },
  },
];

export interface NewsroomPresetMeta {
  kind: NewsroomGraphicKind;
  group: "Newsroom" | "Investigative Documentary";
  title: string;
  description: string;
  defaultHeading: string;
  defaultSubheading: string;
  defaultDetail: string;
  accentColor: string;
}

export const NEWSROOM_DOC_PRESETS: NewsroomPresetMeta[] = [
  { kind: "breaking-banner", group: "Newsroom", title: "Breaking News Banner", description: "High-impact red lower news graphic with live badge", defaultHeading: "BREAKING NEWS · ताजा अपडेट", defaultSubheading: "Official statement released from Kathmandu", defaultDetail: "LIVE", accentColor: "#dc2626" },
  { kind: "live-ticker", group: "Newsroom", title: "Scrolling News Ticker", description: "Full-width bottom broadcast ticker strip", defaultHeading: "HEADLINES", defaultSubheading: "Parliament session resumes · New transit bill tabled · Weather alert issued for hilly districts", defaultDetail: "LIVE", accentColor: "#e85d35" },
  { kind: "lower-third", group: "Newsroom", title: "Broadcast Lower Third", description: "Clean desk graphic for names and topics", defaultHeading: "Rajesh Sharma", defaultSubheading: "Chief Investigative Correspondent", defaultDetail: "KATHMANDU", accentColor: "#2563eb" },
  { kind: "presenter-id", group: "Newsroom", title: "Reporter / Presenter ID", description: "On-location reporter identity badge with live dot", defaultHeading: "Sunita Thapa", defaultSubheading: "Reporting Live · Singha Durbar", defaultDetail: "REPORTER", accentColor: "#dc2626" },
  { kind: "countdown", group: "Newsroom", title: "Live Countdown Slate", description: "Broadcast countdown timer graphic", defaultHeading: "LIVE IN 05:00", defaultSubheading: "Special Evening News Edition", defaultDetail: "UP NEXT", accentColor: "#f59e0b" },
  { kind: "weather-card", group: "Newsroom", title: "Weather Forecast Card", description: "Multi-city temperature & condition panel", defaultHeading: "WEATHER DESK", defaultSubheading: "KTM 24°C Clear · PKR 26°C Sunny · BRT 31°C Humid", defaultDetail: "TODAY", accentColor: "#0ea5e9" },
  { kind: "election-chart", group: "Newsroom", title: "Election Results Bar Chart", description: "Horizontal seat count & vote share bars", defaultHeading: "ELECTION COUNT 2026", defaultSubheading: "Alliance A: 84 · Party B: 61 · Others: 30", defaultDetail: "LIVE COUNT", accentColor: "#2563eb" },
  { kind: "data-comparison", group: "Newsroom", title: "Data Comparison Bars", description: "Side-by-side metric comparison chart", defaultHeading: "BUDGET COMPARISON", defaultSubheading: "FY 2024: Rs 14.2B | FY 2025: Rs 18.9B | FY 2026: Rs 23.4B", defaultDetail: "DATA", accentColor: "#2ee6a6" },
  { kind: "news-map", group: "Newsroom", title: "News Map Pin Graphic", description: "Stylized broadcast radar map pin callout", defaultHeading: "LOCATION: POKHARA", defaultSubheading: "28.2096° N, 83.9856° E · Field Dispatch", defaultDetail: "MAP", accentColor: "#e85d35" },
  { kind: "evidence-timeline", group: "Investigative Documentary", title: "Evidence Timeline", description: "Chronological 4-node investigation timeline", defaultHeading: "TIMELINE RECONSTRUCTION", defaultSubheading: "10:15 Meeting | 11:40 Transfer | 14:20 Email | 19:00 Audit", defaultDetail: "EXHIBIT", accentColor: "#d4a24c" },
  { kind: "chat-mockup", group: "Investigative Documentary", title: "Animated Chat Conversation", description: "Verified message exchange mockup overlay", defaultHeading: "LEAKED MESSAGE LOG", defaultSubheading: "A: Did the file clear? | B: Hold it until Monday morning.", defaultDetail: "14:22", accentColor: "#2ee6a6" },
  { kind: "phone-screen", group: "Investigative Documentary", title: "Phone Screen Mockup", description: "Framed smartphone notification & call evidence", defaultHeading: "Incoming Call · Unknown", defaultSubheading: "Call Duration 04:18 · Recorded 11 Oct", defaultDetail: "PHONE LOG", accentColor: "#38bdf8" },
  { kind: "court-document", group: "Investigative Documentary", title: "Court Document + Redaction", description: "Highlighted legal filing with identity redaction bars", defaultHeading: "SUPREME COURT FILING #409", defaultSubheading: "Paragraph 12 confirms funds were routed through an unapproved account prior to review.", defaultDetail: "VERIFIED", accentColor: "#dc2626" },
  { kind: "money-flow", group: "Investigative Documentary", title: "Financial Money Flow", description: "Connected node diagram tracing transaction paths", defaultHeading: "MONEY TRAIL ANALYSIS", defaultSubheading: "Public Treasury → Vendor A → Offshore → Private Account", defaultDetail: "AUDIT", accentColor: "#f59e0b" },
  { kind: "confidential-stamp", group: "Investigative Documentary", title: "Confidential Red Stamp", description: "Angled rubber-stamp overlay for dossiers", defaultHeading: "CONFIDENTIAL", defaultSubheading: "SOURCE PROTECTED · RESTRICTED COPY", defaultDetail: "DOC-09", accentColor: "#dc2626" },
  { kind: "source-credit", group: "Investigative Documentary", title: "Source Attribution Card", description: "Clean bottom-left citation & verification slate", defaultHeading: "SOURCE: PUBLIC AUDIT REPORT", defaultSubheading: "Page 42, Section 3 · Verified by Independent Desk", defaultDetail: "CITATION", accentColor: "#d4a24c" },
];

/**
 * Renders any Newsroom or Investigative Documentary graphic directly to a crisp PNG data URL
 * so it can be inserted immediately as a transparent/styled PiP layer or downloaded.
 */
export function renderNewsroomGraphicToDataUrl(
  kind: NewsroomGraphicKind,
  heading: string,
  subheading: string,
  detail: string,
  accent: string
): string {
  const canvas = document.createElement("canvas");
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const font = `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`;
  const mono = `"JetBrains Mono", monospace`;

  const roundRect = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };

  ctx.clearRect(0, 0, 1280, 720);

  if (kind === "confidential-stamp") {
    ctx.save();
    ctx.translate(640, 360);
    ctx.rotate(-0.18);
    ctx.strokeStyle = accent;
    ctx.lineWidth = 14;
    roundRect(-340, -110, 680, 220, 18);
    ctx.stroke();
    ctx.lineWidth = 4;
    roundRect(-320, -90, 640, 180, 12);
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = `900 78px ${mono}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(heading.toUpperCase(), 0, -14);
    ctx.font = `700 24px ${font}`;
    ctx.fillText(subheading, 0, 56);
    ctx.restore();
    return canvas.toDataURL("image/png");
  }

  if (kind === "live-ticker") {
    ctx.fillStyle = "rgba(11,12,16,0.94)";
    ctx.fillRect(0, 596, 1280, 92);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 596, 220, 92);
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 32px ${font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(detail || "LIVE", 110, 642);
    ctx.textAlign = "left";
    ctx.font = `600 28px ${font}`;
    ctx.fillText(subheading || heading, 250, 642);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 592, 1280, 4);
    return canvas.toDataURL("image/png");
  }

  if (kind === "breaking-banner" || kind === "lower-third" || kind === "presenter-id" || kind === "source-credit") {
    const x = 64;
    const y = 470;
    const w = 1040;
    const h = 180;
    ctx.fillStyle = "rgba(11,12,16,0.92)";
    roundRect(x, y, w, h, 14);
    ctx.fill();
    ctx.fillStyle = accent;
    roundRect(x, y, 16, h, 4);
    ctx.fill();
    ctx.fillStyle = accent;
    roundRect(x + 42, y - 24, 190, 44, 6);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 20px ${font}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(detail || "LIVE", x + 137, y - 2);
    ctx.textAlign = "left";
    ctx.fillStyle = "#ffffff";
    ctx.font = `800 44px ${font}`;
    ctx.fillText(heading, x + 44, y + 72);
    ctx.fillStyle = "#cbd5e1";
    ctx.font = `500 26px ${font}`;
    ctx.fillText(subheading, x + 44, y + 126);
    return canvas.toDataURL("image/png");
  }

  // Centered card-based newsroom & investigative doc graphics
  ctx.fillStyle = "rgba(11,13,19,0.95)";
  roundRect(100, 90, 1080, 540, 20);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,255,255,0.12)";
  ctx.lineWidth = 2;
  ctx.stroke();

  // Header stripe
  ctx.fillStyle = accent;
  ctx.fillRect(100, 90, 1080, 10);
  ctx.font = `800 20px ${mono}`;
  ctx.fillStyle = accent;
  ctx.textAlign = "left";
  ctx.fillText(detail.toUpperCase(), 148, 152);
  ctx.font = `800 44px ${font}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(heading, 148, 208);

  if (kind === "election-chart" || kind === "data-comparison") {
    const parts = subheading.split(/[|·]/).map((s) => s.trim()).filter(Boolean);
    const maxRows = Math.min(4, parts.length || 3);
    const barColors = [accent, "#38bdf8", "#f59e0b", "#2ee6a6"];
    const pcts = [0.84, 0.62, 0.38, 0.25];
    for (let i = 0; i < maxRows; i++) {
      const ry = 285 + i * 78;
      ctx.fillStyle = "#e2e8f0";
      ctx.font = `600 24px ${font}`;
      ctx.fillText(parts[i] || `Item ${i + 1}`, 148, ry);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      roundRect(148, ry + 14, 960, 28, 6);
      ctx.fill();
      ctx.fillStyle = barColors[i % barColors.length];
      roundRect(148, ry + 14, 960 * (pcts[i] ?? 0.4), 28, 6);
      ctx.fill();
    }
  } else if (kind === "evidence-timeline") {
    const nodes = subheading.split("|").map((s) => s.trim()).filter(Boolean);
    const count = Math.max(2, Math.min(4, nodes.length));
    ctx.strokeStyle = accent;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(190, 390);
    ctx.lineTo(1090, 390);
    ctx.stroke();
    for (let i = 0; i < count; i++) {
      const nx = 190 + (i / (count - 1)) * 900;
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(nx, 390, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#0b0c10";
      ctx.beginPath();
      ctx.arc(nx, 390, 8, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f8fafc";
      ctx.font = `700 22px ${font}`;
      ctx.textAlign = "center";
      ctx.fillText(nodes[i] || `Step ${i + 1}`, nx, 455);
    }
  } else if (kind === "money-flow") {
    const nodes = subheading.split(/→|->/).map((s) => s.trim()).filter(Boolean);
    const count = Math.max(2, Math.min(4, nodes.length));
    const boxW = 200;
    const gap = (960 - boxW * count) / Math.max(1, count - 1);
    for (let i = 0; i < count; i++) {
      const bx = 160 + i * (boxW + gap);
      ctx.fillStyle = "#181c26";
      roundRect(bx, 330, boxW, 110, 12);
      ctx.fill();
      ctx.strokeStyle = i === count - 1 ? "#ef4444" : accent;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.font = `700 22px ${font}`;
      ctx.textAlign = "center";
      ctx.fillText(nodes[i] || `Node ${i + 1}`, bx + boxW / 2, 392);
      if (i < count - 1) {
        ctx.fillStyle = accent;
        ctx.font = `800 32px ${font}`;
        ctx.fillText("→", bx + boxW + gap / 2, 392);
      }
    }
  } else if (kind === "chat-mockup") {
    const msgs = subheading.split("|").map((s) => s.trim()).filter(Boolean);
    msgs.slice(0, 4).forEach((m, i) => {
      const right = i % 2 === 1;
      const bx = right ? 480 : 148;
      ctx.fillStyle = right ? accent : "#1f2430";
      roundRect(bx, 280 + i * 82, 620, 62, 16);
      ctx.fill();
      ctx.fillStyle = right && accent === "#2ee6a6" ? "#0b0c10" : "#ffffff";
      ctx.font = `600 24px ${font}`;
      ctx.textAlign = "left";
      ctx.fillText(m, bx + 24, 319 + i * 82);
    });
  } else if (kind === "court-document") {
    ctx.fillStyle = "#f4f0e8";
    roundRect(148, 250, 984, 320, 8);
    ctx.fill();
    ctx.fillStyle = "#18181b";
    ctx.font = `700 24px ${mono}`;
    ctx.fillText("OFFICIAL RECORD · EXCERPT", 184, 300);
    ctx.fillStyle = "rgba(250,204,21,0.45)";
    ctx.fillRect(184, 336, 780, 40);
    ctx.fillStyle = "#18181b";
    ctx.font = `500 24px Georgia, serif`;
    ctx.fillText(subheading.slice(0, 64), 192, 364);
    if (subheading.length > 64) {
      ctx.fillText(subheading.slice(64, 128), 192, 412);
    }
    // Redaction bars
    ctx.fillStyle = "#09090b";
    ctx.fillRect(184, 448, 320, 32);
    ctx.fillRect(540, 448, 210, 32);
    ctx.fillRect(184, 498, 420, 32);
  } else if (kind === "news-map") {
    // Stylized radar grid
    ctx.strokeStyle = "rgba(56,189,248,0.16)";
    ctx.lineWidth = 1.5;
    for (let gx = 150; gx <= 1130; gx += 70) {
      ctx.beginPath(); ctx.moveTo(gx, 250); ctx.lineTo(gx, 580); ctx.stroke();
    }
    for (let gy = 250; gy <= 580; gy += 66) {
      ctx.beginPath(); ctx.moveTo(150, gy); ctx.lineTo(1130, gy); ctx.stroke();
    }
    ctx.strokeStyle = accent;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(640, 410, 62, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(640, 410, 118, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.arc(640, 410, 16, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#f8fafc";
    ctx.font = `700 26px ${font}`;
    ctx.textAlign = "center";
    ctx.fillText(subheading, 640, 540);
  } else {
    // countdown, weather, phone-screen
    ctx.fillStyle = "#181c26";
    roundRect(148, 275, 984, 240, 16);
    ctx.fill();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = accent;
    ctx.font = `900 72px ${mono}`;
    ctx.textAlign = "center";
    ctx.fillText(kind === "countdown" ? heading : detail, 640, 385);
    ctx.fillStyle = "#e2e8f0";
    ctx.font = `600 28px ${font}`;
    ctx.fillText(subheading, 640, 460);
  }

  return canvas.toDataURL("image/png");
}
