import { DesignLayer, ImageTemplate, ImageTemplateCategory } from "../../types/studio";

const IMGS = [
  "/src/assets/images/himalaya_sunrise_hero_1798732879623.jpg",
  "/src/assets/images/kathmandu_durbar_street_1798732879725.jpg",
  "/src/assets/images/phewa_lake_pokhara_1798732879430.jpg",
  "/src/assets/images/nepali_tea_garden_1798732880994.jpg",
  "/src/assets/images/mountain_prayer_flags_1798732881006.jpg",
  "/src/assets/images/kathmandu_artisan_studio_1798732881832.jpg",
];

type LayoutStyle = "news-left" | "yt-impact" | "poster-center" | "split-band" | "card-quote" | "infographic" | "event-frame" | "redact-doc";

interface CatSeed {
  category: ImageTemplateCategory;
  aspect: ImageTemplate["aspectRatio"];
  w: number;
  h: number;
  layout: LayoutStyle;
  items: Array<[string, string, string, string, string, string, string?]>;
  // [name, headline, subline, badge, bgColor, accentColor, gradientTo?]
}

const SEEDS: CatSeed[] = [
  {
    category: "News Thumbnail",
    aspect: "16:9",
    w: 1280,
    h: 720,
    layout: "news-left",
    items: [
      ["Breaking Red Desk", "BREAKING NEWS TODAY", "Live updates from Kathmandu", "BREAKING", "#0f1117", "#dc2626", "#2a090c"],
      ["Nepali Headline Punch", "आजको मुख्य समाचार", "संसद र अर्थतन्त्रको विशेष रिपोर्ट", "मुख्य खबर", "#111319", "#e85d35", "#27130e"],
      ["Parliament Live Cover", "PARLIAMENT VERDICT", "Full debate highlights & reactions", "LIVE DESK", "#0b1220", "#2563eb", "#172554"],
      ["Economic Crisis Alert", "अर्थतन्त्रमा नयाँ मोड", "विज्ञहरूको गम्भीर विश्लेषण", "ECONOMY", "#0b1416", "#f59e0b", "#1c1917"],
      ["Election Night Special", "ELECTION RESULTS 2026", "Real-time seat count across provinces", "ELECTION", "#0f172a", "#ef4444", "#1e3a8a"],
      ["Exclusive Field Report", "EXCLUSIVE REPORT", "Ground footage never seen before", "EXCLUSIVE", "#111318", "#dc2626", "#18181b"],
      ["Morning Bulletin Cover", "बिहानी बुलेटिन", "तपाईंको दिन सुरु गर्नुअघि थाहा पाउनुपर्ने", "BULLETIN", "#0f172a", "#0ea5e9", "#082f49"],
      ["Foreign Policy Brief", "DIPLOMATIC SHIFT", "Inside the regional summit agreement", "WORLD", "#0b1120", "#38bdf8", "#1e293b"],
      ["Tech Policy News", "DIGITAL NEPAL BILL", "What changes for creators & startups", "TECH NEWS", "#0b1220", "#2ee6a6", "#052e16"],
      ["Weather Emergency", "MONSOON RED ALERT", "Forecast map and safety advisories", "WEATHER", "#082f49", "#f59e0b", "#0f172a"],
      ["Court Decision Desk", "सर्वोच्चको ऐतिहासिक फैसला", "पूर्णपाठ र कानुनी व्याख्या", "VERDICT", "#1c1917", "#d4a24c", "#09090b"],
      ["Market Surge Cover", "NEPSE WEEKLY RALLY", "Top gainers, volume & outlook", "MARKETS", "#052e16", "#10b981", "#0b1215"],
      ["Energy & Hydropower", "POWER EXPORT DEAL", "Regional grid expansion explained", "ENERGY", "#0c4a6e", "#facc15", "#0f172a"],
      ["Health Briefing", "PUBLIC HEALTH UPDATE", "Ministry advisory & hospital data", "HEALTH", "#0f172a", "#14b8a6", "#064e3b"],
      ["Transport Reform", "NEW HIGHWAY PROJECT", "Timeline, budget & route details", "INFRA", "#18181b", "#e85d35", "#09090b"],
      ["Education Reform", "शिक्षा प्रणालीमा परिवर्तन", "विद्यार्थी र अभिभावकका लागि गाइड", "EDUCATION", "#1e1b4b", "#f59e0b", "#0f172a"],
      ["Tourism Record", "TOURISM HITS HIGH", "Mountain & heritage arrivals surge", "TRAVEL", "#0f172a", "#f97316", "#451a03"],
      ["Investigative Brief", "HIDDEN BUDGET GAP", "Where did the allocated funds go?", "INVESTIGATION", "#09090b", "#ef4444", "#270a0a"],
      ["Evening News Slate", "साँझको विशेष समाचार", "प्रमुख घटनाहरूको सटिक विश्लेषण", "PRIME TIME", "#111319", "#d4a24c", "#050608"],
      ["Youth Debate Cover", "YOUTH & FUTURE", "Voices shaping the next decade", "DEBATE", "#1e1b4b", "#ec4899", "#0f172a"],
      ["Fact Check Desk", "FACT CHECK: VIRAL CLAIM", "Verified evidence vs social rumors", "VERIFIED", "#0f172a", "#2563eb", "#082f49"],
      ["Nightline Wrap", "MIDNIGHT ROUNDUP", "All critical developments in 5 minutes", "WRAP", "#09090b", "#38bdf8", "#111827"],
    ],
  },
  {
    category: "YouTube Thumbnail",
    aspect: "16:9",
    w: 1280,
    h: 720,
    layout: "yt-impact",
    items: [
      ["Viral Yellow Shock", "WAIT FOR THIS!", "The truth nobody told you", "MUST WATCH", "#0b0c10", "#facc15", "#1c1917"],
      ["Coral Creator Hook", "I TRIED THIS!", "Full 7-day honest test", "NEW VIDEO", "#09090b", "#e85d35", "#3b0f0a"],
      ["Nepali Viral Thumb", "यस्तो होला सोचेकै थिइनँ!", "पूरा भिडिओ हेर्नुहोस्", "VIRAL", "#111318", "#facc15", "#422006"],
      ["Cinematic Vlog Cover", "HIMALAYA 4K", "7 days above 4,000 meters", "TRAVEL FILM", "#081421", "#38bdf8", "#0f172a"],
      ["Tech Review Bold", "IS IT WORTH IT?", "Pro editor comparison 2026", "REVIEW", "#0f172a", "#22d3ee", "#1e1b4b"],
      ["Before vs After", "10X BETTER!", "My complete editing workflow", "TUTORIAL", "#18181b", "#10b981", "#052e16"],
      ["Secret Exposed YT", "STOP DOING THIS", "5 mistakes ruining your videos", "PRO TIPS", "#14080a", "#ef4444", "#09090b"],
      ["Podcast Episode Cover", "REAL TALK #48", "Building from zero in Nepal", "PODCAST", "#14161f", "#f59e0b", "#271705"],
      ["Documentary YT", "THE UNTOLD STORY", "2 years of hidden research", "FULL DOC", "#09090b", "#d4a24c", "#1c1917"],
      ["Studio Tour Cover", "MY DESK SETUP", "Budget to pro creator gear", "STUDIO", "#0f172a", "#a855f7", "#1e1b4b"],
      ["Money Breakdown", "HOW I MADE $10K", "Step-by-step transparent math", "FINANCE", "#052e16", "#4ade80", "#0b1215"],
      ["Challenge Thumbnail", "24 HOURS SOLO", "No phone, no map, just mountains", "CHALLENGE", "#111827", "#f97316", "#431407"],
      ["Camera Comparison", "PHONE VS CINEMA", "Can you spot the difference?", "GEAR TEST", "#0b0c10", "#38bdf8", "#1e293b"],
      ["AI Editing Guide", "EDIT 5X FASTER", "Complete keyboard & timeline pack", "WORKFLOW", "#09090b", "#2ee6a6", "#052e16"],
      ["Nepali Podcast YT", "भित्री कुरा · EP 12", "स्पष्ट र निडर संवाद", "PODCAST", "#111319", "#e85d35", "#29100b"],
      ["Masterclass Cover", "COLOR GRADING", "From flat footage to cinema", "MASTERCLASS", "#09090b", "#fbbf24", "#1c1917"],
      ["Top 10 Countdown", "TOP 10 PLACES", "Hidden gems you must visit", "LIST", "#082f49", "#facc15", "#0f172a"],
      ["Reaction Frame", "MY HONEST REACT", "Watching viral clips together", "REACT", "#1f0917", "#ec4899", "#09090b"],
      ["Storytime Night", "WHAT HAPPENED?", "True story from Kathmandu", "STORYTIME", "#0f172a", "#f43f5e", "#09090b"],
      ["Audio Secrets YT", "CRISPER AUDIO", "Fix noisy recordings in seconds", "AUDIO LAB", "#052e16", "#2ee6a6", "#0b0c10"],
      ["Growth Blueprint", "0 TO 100K FAST", "Exact strategy that worked", "GROWTH", "#111318", "#f59e0b", "#3f1d0b"],
      ["Year Recap Film", "2026 SHOWREEL", "Best shots of the year", "4K HDR", "#0b0c10", "#d4a24c", "#1e293b"],
    ],
  },
  {
    category: "Documentary Poster",
    aspect: "4:5",
    w: 1080,
    h: 1350,
    layout: "poster-center",
    items: [
      ["Crown of Snow", "CROWN OF SNOW", "A Documentary About Sherpa Resilience", "OFFICIAL FILM", "#09090b", "#d4a24c", "#1c1917"],
      ["Valley of Craft", "VALLEY OF CRAFT", "Masters of Bhaktapur Heritage", "FEATURE DOC", "#12100e", "#e85d35", "#291810"],
      ["Monsoon Echoes", "MONSOON ECHOES", "Life along Nepal's wild rivers", "2026 RELEASE", "#081421", "#38bdf8", "#0f172a"],
      ["Silent Tea Hills", "MIST & LEAVES", "Stories from Ilam plantations", "SELECTION", "#052e16", "#4ade80", "#0b1412"],
      ["Nepali Heritage Doc", "हाम्रो धरोहर", "संस्कृति र इतिहासको यात्रा", "वृत्तचित्र", "#14100c", "#d4a24c", "#09090b"],
      ["Shadows of Power", "SHADOWS OF POWER", "Investigating three decades of policy", "SPECIAL DOC", "#09090b", "#dc2626", "#240709"],
      ["Last Glacier", "THE LAST GLACIER", "Climate change on the roof of the world", "CLIMATE", "#082f49", "#bae6fd", "#020617"],
      ["Night Train", "MIDNIGHT LINE", "Stories of workers after dark", "INDIE FILM", "#0b0c10", "#f59e0b", "#1e1b4b"],
      ["Prayer Wind", "WIND & PRAYERS", "High-altitude monasteries unveiled", "ARCHIVE", "#1c1917", "#f5d08a", "#09090b"],
      ["Unseen Trail", "UNSEEN TRAIL", "Mapping forgotten trade routes", "EXPLORE", "#0f172a", "#f97316", "#1e293b"],
      ["Broken Dam", "THE BROKEN DAM", "An engineering & human investigation", "EXHIBIT", "#111318", "#ef4444", "#09090b"],
      ["Voices of Valley", "VOICES OF VALLEY", "Oral histories preserved forever", "ORAL ARCHIVE", "#18181b", "#d4a24c", "#09090b"],
      ["Blue Hour Pokhara", "BLUE HOUR", "Stillness reflected in Phewa", "VISUAL POEM", "#0b192c", "#38bdf8", "#020617"],
      ["Border Lines", "BORDER LINES", "Trade, identity, and survival", "POLITICAL", "#111827", "#f59e0b", "#09090b"],
      ["Festival Award Poster", "SILENT SUMMIT", "Official Festival Winner · Best Editing", "WINNER", "#09090b", "#f5d08a", "#292524"],
      ["The Archive Tape", "TAPE #09", "Uncovered footage from 1994", "FOUND FILM", "#18181b", "#a1a1aa", "#09090b"],
    ],
  },
  {
    category: "Social Media Post",
    aspect: "1:1",
    w: 1080,
    h: 1080,
    layout: "split-band",
    items: [
      ["New Episode Square", "NEW EPISODE OUT", "Stream on all platforms now", "LISTEN NOW", "#111319", "#e85d35", "#1c1917"],
      ["Daily Insight Post", "3 EDITING RULES", "Save this carousel for later", "SWIPE →", "#0f172a", "#38bdf8", "#1e293b"],
      ["Nepali Post Card", "आजको विशेष जानकारी", "सेयर गर्न नभुल्नुहोस्", "NEW POST", "#18181b", "#f59e0b", "#09090b"],
      ["Minimal Announcement", "WE'RE LIVE SOON", "Join the premiere at 8:00 PM", "REMINDER", "#0b0c10", "#d4a24c", "#1e293b"],
      ["Product Launch Post", "DRISHYACUT PRO", "Faster offline timeline editing", "LAUNCH", "#052e16", "#2ee6a6", "#0b0c10"],
      ["Travel Reel Cover", "POKHARA DIARY", "Top 5 sunset spots", "GUIDE", "#082f49", "#f97316", "#0f172a"],
      ["Weekly Recap", "WEEK IN REVIEW", "Headlines that mattered most", "DIGEST", "#14161f", "#dc2626", "#09090b"],
      ["Behind The Scenes", "ON SET TODAY", "Camera rig & lighting breakdown", "BTS", "#18181b", "#facc15", "#09090b"],
      ["Hiring Creative", "WE ARE HIRING", "Video editors & motion designers", "CAREERS", "#1e1b4b", "#a855f7", "#0f172a"],
      ["Community Q&A", "ASK US ANYTHING", "Drop your editing questions below", "Q&A", "#0f172a", "#ec4899", "#1e1b4b"],
      ["Tip of the Day", "AUDIO TIP #14", "Normalize vocals to -14 LUFS", "PRO TIP", "#052e16", "#2ee6a6", "#09090b"],
      ["Stat Spotlight", "4.2M VIEWS", "Thank you for watching this season", "MILESTONE", "#111318", "#f5d08a", "#292524"],
      ["Fact Card IG", "DID YOU KNOW?", "Nepal hosts 8 of the 10 tallest peaks", "FACT CARD", "#0c4a6e", "#38bdf8", "#0f172a"],
      ["Countdown Square", "2 DAYS LEFT", "Big documentary premiere ahead", "PREMIERE", "#1f0917", "#ef4444", "#09090b"],
      ["Creator Feature", "SPOTLIGHT", "Independent filmmakers of the month", "FEATURE", "#1c1917", "#d4a24c", "#09090b"],
      ["Giveaway Card", "FREE LUT PACK", "Download cinematic presets today", "FREEBIE", "#0b1220", "#10b981", "#052e16"],
    ],
  },
  {
    category: "Breaking News",
    aspect: "16:9",
    w: 1280,
    h: 720,
    layout: "news-left",
    items: [
      ["Red Flash Breaking", "BREAKING NEWS", "Developing story — stay tuned", "LIVE", "#2a0608", "#dc2626", "#09090b"],
      ["Urgent Ticker Slate", "URGENT BULLETIN", "Official statement expected shortly", "URGENT", "#18181b", "#ef4444", "#450a0a"],
      ["Earthquake Advisory", "SEISMIC ALERT", "Safety checklist & helpline numbers", "ALERT", "#451a03", "#f59e0b", "#09090b"],
      ["Cabinet Briefing", "मंत्रिपरिषद् निर्णय", "प्रमुख घोषणाहरूको सारांश", "BREAKING", "#111318", "#dc2626", "#1e3a8a"],
      ["Election Flash Card", "MAJOR UPSET", "Early count shifts key race", "FLASH", "#0f172a", "#ef4444", "#1d4ed8"],
      ["Airport Alert", "TRAVEL ADVISORY", "Updated departure schedule active", "UPDATE", "#082f49", "#facc15", "#09090b"],
      ["Cyber Security Alert", "DATA BREACH ALERT", "Protect your accounts immediately", "CYBER", "#052e16", "#22c55e", "#09090b"],
      ["Currency Watch", "MARKET VOLATILITY", "Central bank response analyzed", "FINANCE", "#0f172a", "#f59e0b", "#052e16"],
      ["Live Press Desk", "LIVE PRESS MEET", "Question & answer in progress", "ON AIR", "#14161f", "#e85d35", "#09090b"],
      ["Emergency Notice", "PUBLIC NOTICE", "Immediate action advised for commuters", "NOTICE", "#1c1917", "#ef4444", "#09090b"],
    ],
  },
  {
    category: "Political News",
    aspect: "16:9",
    w: 1280,
    h: 720,
    layout: "split-band",
    items: [
      ["Election Showdown", "SEAT BY SEAT", "Complete national race overview", "ELECTION", "#0f172a", "#dc2626", "#1d4ed8"],
      ["Coalition Math", "POWER EQUATION", "All scenarios for the new cabinet", "ANALYSIS", "#111827", "#f59e0b", "#09090b"],
      ["Parliament Session", "HOUSE DEBATE", "Key bills passed this week", "ASSEMBLY", "#0b1220", "#2563eb", "#18181b"],
      ["Nepali Politics Card", "राजनीतिक समीकरण", "नयाँ गठबन्धन र सम्भावना", "विश्लेषण", "#14161f", "#dc2626", "#1e3a8a"],
      ["Manifesto Compare", "PROMISE VS REALITY", "Tracking 5-year policy pledges", "TRACKER", "#18181b", "#d4a24c", "#09090b"],
      ["Local Governance", "MUNICIPAL BUDGET", "How ward funds are spent", "CIVIC", "#0f172a", "#10b981", "#052e16"],
      ["Diplomatic Visit", "BILATERAL TALKS", "Trade, border & transit agenda", "DIPLOMACY", "#082f49", "#38bdf8", "#0f172a"],
      ["Public Poll Graphic", "OPINION POLL 2026", "Survey of 12,000 voters nationwide", "POLL DATA", "#1e1b4b", "#f59e0b", "#09090b"],
      ["Constitution Watch", "LAW & REFORM", "Legal experts weigh in live", "LEGAL", "#1c1917", "#d4a24c", "#09090b"],
      ["Debate Night Faceoff", "THE BIG DEBATE", "Two visions for the future", "LIVE 8PM", "#1f0917", "#dc2626", "#1e3a8a"],
    ],
  },
  {
    category: "Investigative Journalism",
    aspect: "16:9",
    w: 1280,
    h: 720,
    layout: "redact-doc",
    items: [
      ["Classified Dossier", "CLASSIFIED FILE", "Internal records obtained exclusively", "EXHIBIT A", "#09090b", "#dc2626", "#1c1917"],
      ["Money Flow Diagram", "FOLLOW THE MONEY", "Tracing funds across shell accounts", "AUDIT", "#0b1215", "#f59e0b", "#052e16"],
      ["Redacted Contract", "HIDDEN CLAUSE", "Key terms blacked out from public", "REDACTED", "#111318", "#ef4444", "#09090b"],
      ["Evidence Timeline", "48-HOUR TIMELINE", "Every call, email & meeting mapped", "TIMELINE", "#0f172a", "#38bdf8", "#020617"],
      ["Nepali Khoj Card", "कागजातले खोलेको सत्य", "विशेष खोजमूलक रिपोर्ट", "प्रमाण", "#09090b", "#dc2626", "#18181b"],
      ["Whistleblower Tape", "LEAKED AUDIO", "Transcript verified by 3 editors", "EXCLUSIVE", "#18181b", "#f59e0b", "#09090b"],
      ["Land Scam Report", "DISPUTED LAND", "Satellite map vs deed history", "MAP FILE", "#1c1917", "#e85d35", "#09090b"],
      ["Court Filing Brief", "SWORN AFFIDAVIT", "Key paragraphs highlighted", "CASE #409", "#111319", "#d4a24c", "#09090b"],
      ["Source Protection", "PROTECTED SOURCE", "Identity hidden for safety", "CONFIDENTIAL", "#09090b", "#ef4444", "#111827"],
      ["Procurement Audit", "BIDDING IRREGULARITY", "Single-bid contracts exposed", "REPORT", "#0f172a", "#2ee6a6", "#052e16"],
    ],
  },
  {
    category: "Business & Corporate",
    aspect: "16:9",
    w: 1280,
    h: 720,
    layout: "split-band",
    items: [
      ["Quarterly Report", "Q4 GROWTH BRIEF", "Revenue up 42% year over year", "REPORT", "#0b1220", "#2563eb", "#0f172a"],
      ["Executive Keynote", "ANNUAL SUMMIT", "Leadership vision for 2027", "KEYNOTE", "#0f172a", "#d4a24c", "#1c1917"],
      ["Startup Pitch Cover", "SERIES A DECK", "Scaling creative tools globally", "PITCH", "#09090b", "#2ee6a6", "#052e16"],
      ["Corporate Profile", "WHO WE ARE", "Building resilient digital infrastructure", "ABOUT US", "#111827", "#38bdf8", "#082f49"],
      ["Case Study Banner", "CLIENT SUCCESS", "How teams cut editing time by 60%", "CASE STUDY", "#052e16", "#10b981", "#0b0c10"],
      ["Webinar Invite", "EXECUTIVE WEBINAR", "Register free · Live Q&A session", "WEBINAR", "#1e1b4b", "#a855f7", "#0f172a"],
      ["Hiring Banner", "JOIN OUR TEAM", "Engineering, Design & Editorial roles", "CAREERS", "#0f172a", "#e85d35", "#1c1917"],
      ["ESG Impact Slide", "SUSTAINABILITY", "Our 2030 clean energy pledge", "IMPACT", "#052e16", "#4ade80", "#0b1412"],
      ["Product Roadmap", "2026 ROADMAP", "Major features shipping each quarter", "ROADMAP", "#0b1220", "#38bdf8", "#1e293b"],
      ["Press Release Header", "PRESS RELEASE", "Strategic partnership announced today", "OFFICIAL", "#18181b", "#d4a24c", "#09090b"],
    ],
  },
  {
    category: "Educational Infographic",
    aspect: "4:5",
    w: 1080,
    h: 1350,
    layout: "infographic",
    items: [
      ["Video Workflow Steps", "5-STEP EDIT GUIDE", "From raw footage to 4K master", "GUIDE", "#0f172a", "#38bdf8", "#082f49"],
      ["Audio Frequency Map", "EQ CHEAT SHEET", "Clean vocals in 4 simple bands", "AUDIO 101", "#052e16", "#2ee6a6", "#0b0c10"],
      ["Color Theory Card", "TEAL & ORANGE", "Why cinema loves complementary color", "COLOR LAB", "#111827", "#f97316", "#0c4a6e"],
      ["Lighting Triangle", "3-POINT LIGHTING", "Key, Fill & Back light explained", "LIGHTING", "#18181b", "#facc15", "#09090b"],
      ["Frame Rate Guide", "24 vs 30 vs 60 FPS", "Pick the right shutter speed", "CAMERA", "#0b1220", "#e85d35", "#1e293b"],
      ["Aspect Ratio Chart", "SOCIAL FORMATS", "16:9 · 9:16 · 1:1 · 4:5 cheat sheet", "SIZES", "#1e1b4b", "#a855f7", "#0f172a"],
      ["Fact Check Steps", "VERIFY IN 4 STEPS", "Source, Date, Context, Cross-check", "MEDIA LIT", "#0f172a", "#2563eb", "#082f49"],
      ["Budget Breakdown", "WHERE TAXES GO", "Visual guide to public spending", "DATA VIZ", "#1c1917", "#d4a24c", "#09090b"],
      ["Story Arc Diagram", "DOCUMENTARY ARC", "Hook, Tension, Evidence, Resolution", "WRITING", "#111318", "#f59e0b", "#291810"],
      ["Shortcut Cheat Sheet", "TOP 10 HOTKEYS", "Speed up your cut by 3x", "PRODUCTIVITY", "#09090b", "#38bdf8", "#111827"],
    ],
  },
  {
    category: "Promotional Poster",
    aspect: "4:5",
    w: 1080,
    h: 1350,
    layout: "poster-center",
    items: [
      ["Launch Promo Coral", "BIG LAUNCH", "Special introductory access today", "LIMITED", "#1a0a07", "#e85d35", "#09090b"],
      ["Masterclass Sale", "50% OFF COURSE", "Learn documentary editing hands-on", "SAVE 50%", "#0f172a", "#facc15", "#1e293b"],
      ["Holiday Discount", "FESTIVE OFFER", "Creative bundle for creators", "OFFER", "#2a0608", "#f59e0b", "#09090b"],
      ["App Download Promo", "EDIT ANYWHERE", "Works offline right in your browser", "INSTALL APP", "#082f49", "#38bdf8", "#020617"],
      ["Gear Rental Poster", "CINEMA RENTALS", "Cameras, lenses & studio lighting", "BOOK NOW", "#18181b", "#d4a24c", "#09090b"],
      ["Music Pack Promo", "SFX PACK VOL. 2", "160+ royalty-free cues & drones", "NEW PACK", "#052e16", "#2ee6a6", "#0b0c10"],
      ["Freelance Services", "VIDEO EDITING", "Fast turnaround · Broadcast quality", "HIRE ME", "#111319", "#e85d35", "#1e293b"],
      ["Creator Bundle", "TEMPLATE VAULT", "400+ editable designs & titles", "BUNDLE", "#1e1b4b", "#ec4899", "#09090b"],
      ["Workshop Promo", "WEEKEND LAB", "Hands-on color & sound training", "REGISTER", "#0f172a", "#10b981", "#052e16"],
      ["Membership Card", "JOIN PRO CLUB", "Early releases & private presets", "VIP", "#1c1917", "#f5d08a", "#09090b"],
    ],
  },
  {
    category: "Quote & Typography",
    aspect: "1:1",
    w: 1080,
    h: 1080,
    layout: "card-quote",
    items: [
      ["Editorial Serif Quote", "“Truth always leaves a trail.”", "— Investigative Desk", "#0b0c10", "#d4a24c", "#1c1917"],
      ["Nepali Wisdom Quote", "“सत्यको आवाज कहिल्यै रोकिँदैन।”", "— सम्पादकीय", "#111319", "#e85d35", "#27130e"],
      ["Minimal Black White", "“Less noise. More story.”", "— Visual Philosophy", "#09090b", "#f8fafc", "#18181b"],
      ["Golden Inspiration", "“Dream big, cut sharp.”", "— Studio Mantra", "#1c1917", "#f5d08a", "#09090b"],
      ["Deep Blue Thought", "“Every frame asks a question.”", "— Cinema Notes", "#082f49", "#38bdf8", "#020617"],
      ["Bold Impact Type", "STAY CURIOUS", "Ask better questions every day", "#0f172a", "#facc15", "#1e293b"],
      ["Emerald Calm Quote", "“Patience builds lasting art.”", "— Ilam Diary", "#052e16", "#2ee6a6", "#0b0c10"],
      ["Press Typewriter", "“Document what matters.”", "— Field Journal 2026", "#f4f0e8", "#18181b", "#e7e5e4"],
      ["Crimson Drama Quote", "“Silence speaks loudest.”", "— Documentary Note", "#2a0608", "#fb7185", "#09090b"],
      ["Modern Sans Mantra", "CREATE DAILY", "Progress beats perfection", "#111827", "#e85d35", "#09090b"],
    ],
  },
  {
    category: "Event Poster",
    aspect: "A4",
    w: 1240,
    h: 1754,
    layout: "event-frame",
    items: [
      ["Film Festival A4", "HIMALAYA FILM FEST", "18–20 October · Kathmandu", "OFFICIAL", "#09090b", "#d4a24c", "#1c1917"],
      ["Media Summit A4", "MEDIA SUMMIT 2026", "Journalism in the AI era", "REGISTER", "#0f172a", "#2563eb", "#082f49"],
      ["Live Concert Poster", "NIGHT IN POKHARA", "Acoustic live · Lakeside Stage", "TICKETS", "#1f0917", "#ec4899", "#09090b"],
      ["Photo Exhibition", "UNSEEN NEPAL", "Fine art gallery showcase", "FREE ENTRY", "#18181b", "#e85d35", "#09090b"],
      ["Workshop Flyer A4", "CREATOR BOOTCAMP", "3-day video & design intensive", "SEATS OPEN", "#052e16", "#2ee6a6", "#0b0c10"],
      ["Charity Screening", "SCREENING NIGHT", "Documentary fundraiser event", "COMMUNITY", "#1c1917", "#f59e0b", "#09090b"],
      ["Tech Conference", "BUILDCON 2026", "Developers, designers & founders", "KEYNOTE", "#0b1220", "#38bdf8", "#1e1b4b"],
      ["Book Launch Event", "THE HIDDEN VALLEY", "Author talk & signing session", "LAUNCH", "#14100c", "#f5d08a", "#09090b"],
      ["Debate Forum A4", "TOWN HALL LIVE", "Open public policy discussion", "LIVE FORUM", "#0f172a", "#dc2626", "#18181b"],
      ["Cultural Festival", "HERITAGE UTSAV", "Music, craft & traditional food", "FESTIVAL", "#27130e", "#f97316", "#09090b"],
    ],
  },
];

function buildLayersForLayout(
  layout: LayoutStyle,
  headline: string,
  subline: string,
  badge: string,
  accent: string,
  idx: number
): DesignLayer[] {
  const isLightPaper = idx % 7 === 6 && layout === "card-quote";
  const textMain = isLightPaper ? "#18181b" : "#ffffff";
  const textSub = isLightPaper ? "#52525b" : "#d4d8e4";
  const imgUrl = IMGS[idx % IMGS.length];

  const baseBadge = (x: number, y: number, w = 0.24): DesignLayer => ({
    id: `l-badge-${idx}`,
    name: "Badge",
    kind: "badge",
    x,
    y,
    w,
    h: 0.08,
    rotation: 0,
    opacity: 100,
    visible: true,
    locked: false,
    blendMode: "source-over",
    text: badge,
    fill: accent,
    color: accent === "#facc15" || accent === "#bae6fd" || accent === "#f5d08a" || accent === "#2ee6a6" ? "#0b0c10" : "#ffffff",
    fontSize: 22,
    fontFamily: `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`,
    fontWeight: 800,
    borderRadius: 6,
    align: "center",
  });

  if (layout === "news-left") {
    return [
      { id: `l-img-${idx}`, name: "Feature Image", kind: "image", x: 0.72, y: 0.5, w: 0.56, h: 1, rotation: 0, opacity: 100, visible: true, locked: false, blendMode: "source-over", src: imgUrl, fit: "cover" },
      { id: `l-scrim-${idx}`, name: "Left Panel", kind: "shape", shapeType: "rect", x: 0.34, y: 0.5, w: 0.68, h: 1, rotation: 0, opacity: 94, visible: true, locked: false, blendMode: "source-over", fill: "#0b0c10", gradientTo: "#0b0c1088", gradientAngle: 90 },
      { id: `l-bar-${idx}`, name: "Accent Bar", kind: "shape", shapeType: "rect", x: 0.014, y: 0.5, w: 0.028, h: 1, rotation: 0, opacity: 100, visible: true, locked: false, blendMode: "source-over", fill: accent },
      baseBadge(0.18, 0.25, 0.24),
      { id: `l-h1-${idx}`, name: "Headline", kind: "text", x: 0.35, y: 0.5, w: 0.58, h: 0.32, rotation: 0, opacity: 100, visible: true, locked: false, blendMode: "source-over", text: headline, fontSize: 66, fontFamily: `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`, fontWeight: 800, color: "#ffffff", align: "left", lineHeight: 1.12, shadow: true, shadowColor: "rgba(0,0,0,0.65)", shadowBlur: 16 },
      { id: `l-sub-${idx}`, name: "Subheadline", kind: "text", x: 0.35, y: 0.74, w: 0.56, h: 0.14, rotation: 0, opacity: 92, visible: true, locked: false, blendMode: "source-over", text: subline, fontSize: 28, fontFamily: `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`, fontWeight: 500, color: "#cbd5e1", align: "left" },
    ];
  }

  if (layout === "yt-impact") {
    return [
      { id: `l-img-${idx}`, name: "Background Shot", kind: "image", x: 0.5, y: 0.5, w: 1, h: 1, rotation: 0, opacity: 88, visible: true, locked: false, blendMode: "source-over", src: imgUrl, fit: "cover" },
      { id: `l-shade-${idx}`, name: "Contrast Shade", kind: "shape", shapeType: "rect", x: 0.5, y: 0.5, w: 1, h: 1, rotation: 0, opacity: 62, visible: true, locked: false, blendMode: "source-over", fill: "#050608" },
      { id: `l-frame-${idx}`, name: "Border Accent", kind: "shape", shapeType: "frame", x: 0.5, y: 0.5, w: 0.96, h: 0.92, rotation: 0, opacity: 85, visible: true, locked: false, blendMode: "source-over", borderColor: accent, borderWidth: 6, fill: "transparent" },
      baseBadge(0.2, 0.19, 0.25),
      { id: `l-h1-${idx}`, name: "Impact Title", kind: "text", x: 0.5, y: 0.52, w: 0.86, h: 0.3, rotation: -2, opacity: 100, visible: true, locked: false, blendMode: "source-over", text: headline, fontSize: 88, fontFamily: `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`, fontWeight: 900, color: accent, align: "center", strokeColor: "#000000", strokeWidth: 8, shadow: true, shadowColor: "rgba(0,0,0,0.9)", shadowBlur: 22 },
      { id: `l-sub-${idx}`, name: "Tagline", kind: "text", x: 0.5, y: 0.78, w: 0.76, h: 0.12, rotation: 0, opacity: 96, visible: true, locked: false, blendMode: "source-over", text: subline, fontSize: 32, fontFamily: `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`, fontWeight: 700, color: "#ffffff", align: "center", shadow: true },
    ];
  }

  if (layout === "poster-center" || layout === "event-frame") {
    return [
      { id: `l-img-${idx}`, name: "Poster Photo", kind: "image", x: 0.5, y: 0.42, w: 1, h: 0.84, rotation: 0, opacity: 92, visible: true, locked: false, blendMode: "source-over", src: imgUrl, fit: "cover" },
      { id: `l-shade-${idx}`, name: "Bottom Fade", kind: "shape", shapeType: "rect", x: 0.5, y: 0.74, w: 1, h: 0.52, rotation: 0, opacity: 94, visible: true, locked: false, blendMode: "source-over", fill: "#09090b" },
      { id: `l-border-${idx}`, name: "Poster Frame", kind: "shape", shapeType: "frame", x: 0.5, y: 0.5, w: 0.92, h: 0.93, rotation: 0, opacity: 75, visible: true, locked: false, blendMode: "source-over", borderColor: accent, borderWidth: 3, fill: "transparent" },
      baseBadge(0.5, 0.14, 0.34),
      { id: `l-h1-${idx}`, name: "Poster Title", kind: "text", x: 0.5, y: 0.7, w: 0.84, h: 0.2, rotation: 0, opacity: 100, visible: true, locked: false, blendMode: "source-over", text: headline, fontSize: 72, fontFamily: `Georgia, "Noto Sans Devanagari", serif`, fontWeight: 700, color: "#ffffff", align: "center", lineHeight: 1.1, shadow: true },
      { id: `l-rule-${idx}`, name: "Divider", kind: "line", x: 0.5, y: 0.81, w: 0.28, h: 0.008, rotation: 0, opacity: 100, visible: true, locked: false, blendMode: "source-over", fill: accent },
      { id: `l-sub-${idx}`, name: "Subtitle", kind: "text", x: 0.5, y: 0.87, w: 0.8, h: 0.1, rotation: 0, opacity: 90, visible: true, locked: false, blendMode: "source-over", text: subline, fontSize: 28, fontFamily: `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`, fontWeight: 500, color: "#e2e8f0", align: "center" },
    ];
  }

  if (layout === "redact-doc") {
    return [
      { id: `l-img-${idx}`, name: "Archive Photo", kind: "image", x: 0.74, y: 0.5, w: 0.52, h: 1, rotation: 0, opacity: 60, visible: true, locked: false, blendMode: "source-over", src: imgUrl, fit: "cover" },
      { id: `l-red1-${idx}`, name: "Redaction Bar 1", kind: "redaction", x: 0.28, y: 0.69, w: 0.34, h: 0.05, rotation: -1, opacity: 100, visible: true, locked: false, blendMode: "source-over", fill: "#050608" },
      { id: `l-red2-${idx}`, name: "Redaction Bar 2", kind: "redaction", x: 0.74, y: 0.24, w: 0.24, h: 0.06, rotation: 2, opacity: 95, visible: true, locked: false, blendMode: "source-over", fill: "#050608" },
      baseBadge(0.2, 0.2, 0.26),
      { id: `l-h1-${idx}`, name: "Dossier Title", kind: "text", x: 0.38, y: 0.44, w: 0.64, h: 0.26, rotation: 0, opacity: 100, visible: true, locked: false, blendMode: "source-over", text: headline, fontSize: 64, fontFamily: `"JetBrains Mono", "Noto Sans Devanagari", monospace`, fontWeight: 800, color: "#f8fafc", align: "left", shadow: true },
      { id: `l-sub-${idx}`, name: "Case Note", kind: "text", x: 0.38, y: 0.82, w: 0.62, h: 0.1, rotation: 0, opacity: 90, visible: true, locked: false, blendMode: "source-over", text: subline, fontSize: 26, fontFamily: `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`, fontWeight: 500, color: "#cbd5e1", align: "left" },
      { id: `l-stamp-${idx}`, name: "Stamp", kind: "badge", x: 0.78, y: 0.78, w: 0.28, h: 0.1, rotation: -10, opacity: 90, visible: true, locked: false, blendMode: "source-over", text: "CONFIDENTIAL", fill: "transparent", borderColor: "#dc2626", borderWidth: 4, color: "#ef4444", fontSize: 26, fontWeight: 800, borderRadius: 4, align: "center" },
    ];
  }

  if (layout === "infographic") {
    return [
      { id: `l-header-${idx}`, name: "Header Band", kind: "shape", shapeType: "rect", x: 0.5, y: 0.14, w: 1, h: 0.28, rotation: 0, opacity: 100, visible: true, locked: false, blendMode: "source-over", fill: accent },
      baseBadge(0.22, 0.08, 0.26),
      { id: `l-h1-${idx}`, name: "Info Title", kind: "text", x: 0.5, y: 0.19, w: 0.86, h: 0.16, rotation: 0, opacity: 100, visible: true, locked: false, blendMode: "source-over", text: headline, fontSize: 58, fontFamily: `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`, fontWeight: 800, color: "#0b0c10", align: "center" },
      { id: `l-c1-${idx}`, name: "Block 1", kind: "shape", shapeType: "rounded-rect", x: 0.5, y: 0.42, w: 0.86, h: 0.16, rotation: 0, opacity: 90, visible: true, locked: false, blendMode: "source-over", fill: "#181c26", borderColor: "#2d3345", borderWidth: 2, borderRadius: 12 },
      { id: `l-t1-${idx}`, name: "Point 1", kind: "text", x: 0.5, y: 0.42, w: 0.76, h: 0.1, rotation: 0, opacity: 100, visible: true, locked: false, blendMode: "source-over", text: "01 · " + subline, fontSize: 30, fontFamily: `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`, fontWeight: 600, color: "#f8fafc", align: "left" },
      { id: `l-c2-${idx}`, name: "Block 2", kind: "shape", shapeType: "rounded-rect", x: 0.5, y: 0.62, w: 0.86, h: 0.16, rotation: 0, opacity: 90, visible: true, locked: false, blendMode: "source-over", fill: "#181c26", borderColor: "#2d3345", borderWidth: 2, borderRadius: 12 },
      { id: `l-t2-${idx}`, name: "Point 2", kind: "text", x: 0.5, y: 0.62, w: 0.76, h: 0.1, rotation: 0, opacity: 100, visible: true, locked: false, blendMode: "source-over", text: "02 · Verified key takeaway & visual data", fontSize: 28, fontFamily: `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`, fontWeight: 600, color: "#f8fafc", align: "left" },
      { id: `l-c3-${idx}`, name: "Block 3", kind: "shape", shapeType: "rounded-rect", x: 0.5, y: 0.82, w: 0.86, h: 0.16, rotation: 0, opacity: 90, visible: true, locked: false, blendMode: "source-over", fill: "#181c26", borderColor: accent, borderWidth: 2, borderRadius: 12 },
      { id: `l-t3-${idx}`, name: "Point 3", kind: "text", x: 0.5, y: 0.82, w: 0.76, h: 0.1, rotation: 0, opacity: 100, visible: true, locked: false, blendMode: "source-over", text: "03 · Save & share this reference card", fontSize: 28, fontFamily: `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`, fontWeight: 600, color: accent, align: "left" },
    ];
  }

  if (layout === "card-quote") {
    return [
      { id: `l-frame-${idx}`, name: "Quote Frame", kind: "shape", shapeType: "frame", x: 0.5, y: 0.5, w: 0.88, h: 0.88, rotation: 0, opacity: 75, visible: true, locked: false, blendMode: "source-over", borderColor: accent, borderWidth: 3, fill: "transparent" },
      { id: `l-line-${idx}`, name: "Top Accent", kind: "line", x: 0.5, y: 0.25, w: 0.18, h: 0.01, rotation: 0, opacity: 100, visible: true, locked: false, blendMode: "source-over", fill: accent },
      { id: `l-h1-${idx}`, name: "Quote", kind: "text", x: 0.5, y: 0.5, w: 0.76, h: 0.36, rotation: 0, opacity: 100, visible: true, locked: false, blendMode: "source-over", text: headline, fontSize: 64, fontFamily: `Georgia, "Noto Sans Devanagari", serif`, fontWeight: 700, color: textMain, align: "center", lineHeight: 1.25 },
      { id: `l-sub-${idx}`, name: "Attribution", kind: "text", x: 0.5, y: 0.76, w: 0.68, h: 0.1, rotation: 0, opacity: 92, visible: true, locked: false, blendMode: "source-over", text: subline, fontSize: 30, fontFamily: `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`, fontWeight: 600, color: isLightPaper ? accent : textSub, align: "center" },
    ];
  }

  // split-band default
  return [
    { id: `l-img-${idx}`, name: "Visual", kind: "image", x: 0.5, y: 0.36, w: 1, h: 0.72, rotation: 0, opacity: 96, visible: true, locked: false, blendMode: "source-over", src: imgUrl, fit: "cover" },
    { id: `l-band-${idx}`, name: "Bottom Band", kind: "shape", shapeType: "rect", x: 0.5, y: 0.8, w: 1, h: 0.4, rotation: 0, opacity: 96, visible: true, locked: false, blendMode: "source-over", fill: "#0b0c10" },
    { id: `l-stripe-${idx}`, name: "Accent Line", kind: "shape", shapeType: "rect", x: 0.5, y: 0.6, w: 1, h: 0.015, rotation: 0, opacity: 100, visible: true, locked: false, blendMode: "source-over", fill: accent },
    baseBadge(0.18, 0.14, 0.28),
    { id: `l-h1-${idx}`, name: "Headline", kind: "text", x: 0.5, y: 0.76, w: 0.86, h: 0.18, rotation: 0, opacity: 100, visible: true, locked: false, blendMode: "source-over", text: headline, fontSize: 60, fontFamily: `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`, fontWeight: 800, color: "#ffffff", align: "center" },
    { id: `l-sub-${idx}`, name: "Subtext", kind: "text", x: 0.5, y: 0.89, w: 0.8, h: 0.1, rotation: 0, opacity: 88, visible: true, locked: false, blendMode: "source-over", text: subline, fontSize: 28, fontFamily: `"Plus Jakarta Sans", "Noto Sans Devanagari", sans-serif`, fontWeight: 500, color: "#cbd5e1", align: "center" },
  ];
}

let counter = 0;
export const IMAGE_TEMPLATES: ImageTemplate[] = SEEDS.flatMap((seed) =>
  seed.items.map(([name, headline, subline, badge, bgColor, accentColor, bgGradientTo]) => {
    const idx = counter++;
    return {
      id: `imgtpl-${seed.category.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${idx + 1}`,
      name,
      category: seed.category,
      aspectRatio: seed.aspect,
      width: seed.w,
      height: seed.h,
      bgColor,
      bgGradientTo,
      bgGradientAngle: 135,
      accentColor,
      tags: [seed.category.toLowerCase(), badge.toLowerCase(), headline.toLowerCase().slice(0, 18)],
      layers: buildLayersForLayout(seed.layout, headline, subline, badge, accentColor, idx),
    };
  })
);

export const IMAGE_TEMPLATE_CATEGORIES: ImageTemplateCategory[] = Array.from(
  new Set(IMAGE_TEMPLATES.map((t) => t.category))
);
