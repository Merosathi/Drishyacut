import crypto from "crypto";
import dns from "dns/promises";
import net from "net";
import type { Request, Response } from "express";

export type SupportedPlatform =
  | "youtube"
  | "tiktok"
  | "facebook"
  | "instagram"
  | "twitter"
  | "reddit"
  | "direct"
  | "other";

export interface ResolvedFormat {
  id: string;
  label: string;
  quality: string;
  ext: string;
  mimeType: string;
  kind: "video" | "audio";
  hasAudio: boolean;
  sizeBytes?: number;
  note?: string;
  downloadPath: string;
}

export interface ResolvedMediaInfo {
  platform: SupportedPlatform;
  platformLabel: string;
  sourceUrl: string;
  title: string;
  author?: string;
  thumbnail?: string;
  durationSec?: number;
  formats: ResolvedFormat[];
  warning?: string;
}

interface InternalFormatCandidate {
  label: string;
  quality: string;
  ext: string;
  mimeType: string;
  kind: "video" | "audio";
  hasAudio: boolean;
  url: string;
  sizeBytes?: number;
  note?: string;
  headers?: Record<string, string>;
}

interface TokenEntry {
  url: string;
  filename: string;
  mimeType: string;
  headers?: Record<string, string>;
  createdAt: number;
}

const TOKEN_TTL_MS = 15 * 60 * 1000;
const MAX_TOKENS = 200;
const MAX_STREAM_BYTES = 300 * 1024 * 1024; // 300 MB safety cap
const BROWSER_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const tokenStore = new Map<string, TokenEntry>();

function pruneTokens() {
  const now = Date.now();
  for (const [k, v] of tokenStore.entries()) {
    if (now - v.createdAt > TOKEN_TTL_MS) tokenStore.delete(k);
  }
  while (tokenStore.size >= MAX_TOKENS) {
    const oldest = tokenStore.keys().next().value;
    if (!oldest) break;
    tokenStore.delete(oldest);
  }
}

function registerDownloadToken(
  url: string,
  title: string,
  quality: string,
  ext: string,
  mimeType: string,
  headers?: Record<string, string>
): string {
  pruneTokens();
  const token = crypto.randomBytes(18).toString("hex");
  const safeBase = sanitizeFilename(title || "video");
  const safeExt = ext.replace(/[^a-z0-9]/gi, "").toLowerCase() || "mp4";
  const safeQual = quality ? `_${quality.replace(/[^a-z0-9_-]/gi, "")}` : "";
  const filename = `${safeBase}${safeQual}.${safeExt}`;
  tokenStore.set(token, {
    url,
    filename,
    mimeType,
    headers,
    createdAt: Date.now(),
  });
  return token;
}

function sanitizeFilename(input: string): string {
  const cleaned = input
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 80);
  return cleaned || "drishyacut_media";
}

function asciiFallbackFilename(filename: string): string {
  const ascii = filename.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_").trim();
  return ascii && ascii !== "_" ? ascii : "drishyacut_media.mp4";
}

/** Check whether an IPv4 or IPv6 literal belongs to a private, loopback, link-local, or reserved range */
function isPrivateOrReservedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().trim();
  if (net.isIPv4(normalized)) {
    const parts = normalized.split(".").map((n) => parseInt(n, 10));
    if (parts.length !== 4 || parts.some((p) => Number.isNaN(p) || p < 0 || p > 255)) return true;
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 127) return true; // 127.0.0.0/8 loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local / cloud metadata
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a >= 224) return true; // multicast/reserved
    return false;
  }
  if (net.isIPv6(normalized)) {
    if (normalized === "::" || normalized === "::1") return true;
    if (normalized.startsWith("fc") || normalized.startsWith("fd")) return true; // unique local
    if (normalized.startsWith("fe8") || normalized.startsWith("fe9") || normalized.startsWith("fea") || normalized.startsWith("feb")) return true; // link-local
    if (normalized.startsWith("ff")) return true; // multicast
    const mapped = normalized.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateOrReservedIp(mapped[1]);
    return false;
  }
  return true;
}

/** Validate any user-supplied or redirected URL against scheme, credentials, and private/metadata IP ranges */
async function assertSafePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("Invalid URL format. Please paste a full http(s) video link.");
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    throw new Error("Only http and https links are allowed.");
  }
  if (parsed.username || parsed.password) {
    throw new Error("URLs containing credentials are not allowed.");
  }
  const host = parsed.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) {
    throw new Error("Local or private hostnames are not permitted.");
  }
  if (net.isIP(host)) {
    if (isPrivateOrReservedIp(host)) {
      throw new Error("Private or loopback IP addresses are not permitted.");
    }
    return parsed;
  }
  const addresses = await dns.lookup(host, { all: true }).catch(() => []);
  if (addresses.length === 0) {
    throw new Error("Could not resolve host address. Please check the link.");
  }
  for (const addr of addresses) {
    if (isPrivateOrReservedIp(addr.address)) {
      throw new Error("This link resolves to a restricted network address.");
    }
  }
  return parsed;
}

/** Perform an HTTP fetch while re-validating every redirect hop for SSRF safety */
async function safeFetch(
  rawUrl: string,
  init: RequestInit = {},
  timeoutMs = 15_000,
  maxRedirects = 5
): Promise<{ response: globalThis.Response; finalUrl: string }> {
  let currentUrl = rawUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    const safeUrl = await assertSafePublicUrl(currentUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let response: globalThis.Response;
    try {
      response = await fetch(safeUrl.toString(), {
        ...init,
        redirect: "manual",
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return { response, finalUrl: safeUrl.toString() };
      currentUrl = new URL(location, safeUrl).toString();
      continue;
    }
    return { response, finalUrl: safeUrl.toString() };
  }
  throw new Error("Too many redirects while fetching media.");
}

export function detectPlatform(rawUrl: string): { platform: SupportedPlatform; label: string } {
  let host = "";
  let pathname = "";
  try {
    const u = new URL(rawUrl);
    host = u.hostname.toLowerCase().replace(/^www\./, "");
    pathname = u.pathname.toLowerCase();
  } catch {
    return { platform: "other", label: "Web Link" };
  }
  if (host === "youtu.be" || host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
    return { platform: "youtube", label: "YouTube" };
  }
  if (host.endsWith("tiktok.com")) {
    return { platform: "tiktok", label: "TikTok" };
  }
  if (host === "fb.watch" || host === "fb.com" || host.endsWith("facebook.com")) {
    return { platform: "facebook", label: "Facebook" };
  }
  if (host === "instagr.am" || host.endsWith("instagram.com")) {
    return { platform: "instagram", label: "Instagram" };
  }
  if (host === "x.com" || host.endsWith("twitter.com") || host.endsWith("fxtwitter.com")) {
    return { platform: "twitter", label: "X / Twitter" };
  }
  if (host === "redd.it" || host.endsWith("reddit.com")) {
    return { platform: "reddit", label: "Reddit" };
  }
  if (/\.(mp4|webm|mov|m4v|m4a|mp3|wav|ogg)(\?.*)?$/i.test(pathname)) {
    return { platform: "direct", label: "Direct Media" };
  }
  return { platform: "other", label: "Web Link" };
}

function extractYouTubeId(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    const host = u.hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
    if (host === "youtu.be") {
      const id = u.pathname.slice(1).split("/")[0];
      return /^[a-zA-Z0-9_-]{11}$/.test(id) ? id : null;
    }
    if (host.endsWith("youtube.com") || host.endsWith("youtube-nocookie.com")) {
      const v = u.searchParams.get("v");
      if (v && /^[a-zA-Z0-9_-]{11}$/.test(v)) return v;
      const m = u.pathname.match(/\/(?:shorts|embed|live|v)\/([a-zA-Z0-9_-]{11})/);
      if (m) return m[1];
    }
  } catch {
    return null;
  }
  return null;
}

function unescapeJsonUrl(raw: string): string {
  return raw
    .replace(/\\u0026/g, "&")
    .replace(/\\u0025/g, "%")
    .replace(/\\u003d/gi, "=")
    .replace(/\\u002f/gi, "/")
    .replace(/\\\//g, "/")
    .replace(/&amp;/g, "&");
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#x27;/g, "'");
}

function extractMetaTag(html: string, name: string): string | undefined {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re1 = new RegExp(`<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`, "i");
  const re2 = new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`, "i");
  const m = html.match(re1) || html.match(re2);
  return m ? decodeHtmlEntities(m[1]) : undefined;
}

function finalizeInfo(
  platform: SupportedPlatform,
  platformLabel: string,
  sourceUrl: string,
  title: string,
  candidates: InternalFormatCandidate[],
  extra: { author?: string; thumbnail?: string; durationSec?: number; warning?: string } = {}
): ResolvedMediaInfo {
  const seenUrls = new Set<string>();
  const formats: ResolvedFormat[] = [];

  for (const c of candidates) {
    if (!c.url || seenUrls.has(c.url)) continue;
    try {
      const u = new URL(c.url);
      if (u.protocol !== "https:" && u.protocol !== "http:") continue;
    } catch {
      continue;
    }
    seenUrls.add(c.url);
    const token = registerDownloadToken(c.url, title, c.quality, c.ext, c.mimeType, c.headers);
    formats.push({
      id: token.slice(0, 12),
      label: c.label,
      quality: c.quality,
      ext: c.ext,
      mimeType: c.mimeType,
      kind: c.kind,
      hasAudio: c.hasAudio,
      sizeBytes: c.sizeBytes,
      note: c.note,
      downloadPath: `/api/downloader/file?token=${encodeURIComponent(token)}`,
    });
  }

  return {
    platform,
    platformLabel,
    sourceUrl,
    title: title || "Downloaded Media",
    author: extra.author,
    thumbnail: extra.thumbnail,
    durationSec: extra.durationSec,
    formats,
    warning: extra.warning,
  };
}

/** Optional self-hosted Cobalt instance resolver (configured only via server env vars) */
async function tryCobaltApi(sourceUrl: string): Promise<InternalFormatCandidate[] | null> {
  const baseUrl = process.env.COBALT_API_URL?.trim();
  if (!baseUrl) return null;
  const apiKey = process.env.COBALT_API_KEY?.trim();

  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
  };
  if (apiKey) {
    headers.Authorization = `Api-Key ${apiKey}`;
  }

  const out: InternalFormatCandidate[] = [];
  for (const mode of ["video", "audio"] as const) {
    try {
      const body =
        mode === "audio"
          ? { url: sourceUrl, downloadMode: "audio", audioFormat: "mp3" }
          : { url: sourceUrl, videoQuality: "1080", filenameStyle: "basic" };
      const { response } = await safeFetch(
        baseUrl,
        { method: "POST", headers, body: JSON.stringify(body) },
        14_000
      );
      if (!response.ok) continue;
      const data = (await response.json()) as { status?: string; url?: string; filename?: string };
      if (data?.url && (data.status === "tunnel" || data.status === "redirect" || data.status === "stream")) {
        out.push({
          label: mode === "audio" ? "MP3 Audio (High Quality)" : "HD MP4 Video (Best)",
          quality: mode === "audio" ? "mp3" : "1080p",
          ext: mode === "audio" ? "mp3" : "mp4",
          mimeType: mode === "audio" ? "audio/mpeg" : "video/mp4",
          kind: mode,
          hasAudio: true,
          url: data.url,
          note: "Fast server relay",
        });
      }
    } catch {
      // skip failed Cobalt attempt
    }
  }
  return out.length > 0 ? out : null;
}

async function resolveTikTok(sourceUrl: string): Promise<ResolvedMediaInfo> {
  const apiUrl = `https://www.tikwm.com/api/?url=${encodeURIComponent(sourceUrl)}&hd=1`;
  const { response } = await safeFetch(
    apiUrl,
    { headers: { "User-Agent": BROWSER_UA, Accept: "application/json" } },
    15_000
  );
  if (!response.ok) {
    throw new Error(`TikTok service responded with HTTP ${response.status}.`);
  }
  const json = (await response.json()) as {
    code: number;
    msg?: string;
    data?: {
      title?: string;
      cover?: string;
      duration?: number;
      play?: string;
      hdplay?: string;
      wmplay?: string;
      music?: string;
      size?: number;
      hd_size?: number;
      author?: { nickname?: string; unique_id?: string };
    };
  };

  if (json.code !== 0 || !json.data) {
    throw new Error(json.msg || "Could not extract this TikTok video. Make sure the link is public.");
  }

  const d = json.data;
  const candidates: InternalFormatCandidate[] = [];
  if (d.hdplay) {
    candidates.push({
      label: "HD MP4 (No Watermark)",
      quality: "hd",
      ext: "mp4",
      mimeType: "video/mp4",
      kind: "video",
      hasAudio: true,
      url: d.hdplay,
      sizeBytes: d.hd_size || undefined,
      note: "No watermark",
    });
  }
  if (d.play) {
    candidates.push({
      label: "Standard MP4 (No Watermark)",
      quality: "sd",
      ext: "mp4",
      mimeType: "video/mp4",
      kind: "video",
      hasAudio: true,
      url: d.play,
      sizeBytes: d.size || undefined,
      note: "Fast download",
    });
  }
  if (d.music) {
    candidates.push({
      label: "Audio Track (MP3)",
      quality: "audio",
      ext: "mp3",
      mimeType: "audio/mpeg",
      kind: "audio",
      hasAudio: true,
      url: d.music,
      note: "Original sound",
    });
  }

  return finalizeInfo("tiktok", "TikTok", sourceUrl, d.title || "TikTok Video", candidates, {
    author: d.author?.nickname || d.author?.unique_id,
    thumbnail: d.cover,
    durationSec: d.duration,
  });
}

async function resolveYouTube(sourceUrl: string): Promise<ResolvedMediaInfo> {
  const videoId = extractYouTubeId(sourceUrl);
  if (!videoId) {
    throw new Error("Could not find a valid YouTube video ID in that link.");
  }

  let title = "YouTube Video";
  let author: string | undefined;
  let thumbnail = `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
  let durationSec: number | undefined;
  const candidates: InternalFormatCandidate[] = [];

  // 1. Always fetch crisp metadata from official oEmbed endpoint
  try {
    const oembedRes = await safeFetch(
      `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}&format=json`,
      { headers: { "User-Agent": BROWSER_UA } },
      8_000
    );
    if (oembedRes.response.ok) {
      const meta = (await oembedRes.response.json()) as {
        title?: string;
        author_name?: string;
        thumbnail_url?: string;
      };
      if (meta.title) title = meta.title;
      if (meta.author_name) author = meta.author_name;
      if (meta.thumbnail_url) thumbnail = meta.thumbnail_url;
    }
  } catch {
    // metadata fallback remains
  }

  // 2. Check optional self-hosted Cobalt instance first if configured
  const cobaltCandidates = await tryCobaltApi(sourceUrl);
  if (cobaltCandidates) {
    candidates.push(...cobaltCandidates);
  }

  // 3. Try YouTube Innertube player API (Android / iOS public client formats with direct URLs)
  const playerClients = [
    {
      client: {
        clientName: "ANDROID",
        clientVersion: "19.29.37",
        androidSdkVersion: 34,
        hl: "en",
        gl: "US",
      },
      ua: "com.google.android.youtube/19.29.37 (Linux; U; Android 14) gzip",
    },
    {
      client: {
        clientName: "IOS",
        clientVersion: "19.29.1",
        deviceMake: "Apple",
        deviceModel: "iPhone16,2",
        osName: "iPhone",
        osVersion: "17.5.1.21F90",
        hl: "en",
        gl: "US",
      },
      ua: "com.google.ios.youtube/19.29.1 (iPhone16,2; U; CPU iOS 17_5_1 like Mac OS X;)",
    },
  ];

  type YtFormat = {
    itag?: number;
    url?: string;
    mimeType?: string;
    qualityLabel?: string;
    audioQuality?: string;
    contentLength?: string;
    approxDurationMs?: string;
  };

  for (const cfg of playerClients) {
    if (candidates.some((c) => c.kind === "video")) break;
    try {
      const { response } = await safeFetch(
        "https://www.youtube.com/youtubei/v1/player?prettyPrint=false",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "User-Agent": cfg.ua,
          },
          body: JSON.stringify({
            videoId,
            context: { client: cfg.client },
            contentCheckOk: true,
            racyCheckOk: true,
          }),
        },
        12_000
      );
      if (!response.ok) continue;
      const data = (await response.json()) as {
        videoDetails?: { title?: string; author?: string; lengthSeconds?: string };
        streamingData?: { formats?: YtFormat[]; adaptiveFormats?: YtFormat[] };
      };
      if (data.videoDetails?.title && title === "YouTube Video") title = data.videoDetails.title;
      if (data.videoDetails?.author && !author) author = data.videoDetails.author;
      if (data.videoDetails?.lengthSeconds && !durationSec) {
        durationSec = Number(data.videoDetails.lengthSeconds) || undefined;
      }

      const muxed = (data.streamingData?.formats || []).filter((f) => Boolean(f.url));
      for (const f of muxed) {
        const mime = (f.mimeType || "video/mp4").split(";")[0].trim();
        const ext = mime.includes("webm") ? "webm" : "mp4";
        const q = f.qualityLabel || "360p";
        candidates.push({
          label: `${q} ${ext.toUpperCase()} (Video + Audio)`,
          quality: q,
          ext,
          mimeType: mime,
          kind: "video",
          hasAudio: true,
          url: f.url!,
          sizeBytes: f.contentLength ? Number(f.contentLength) : undefined,
          headers: { "User-Agent": cfg.ua },
        });
      }

      const adaptive = (data.streamingData?.adaptiveFormats || []).filter((f) => Boolean(f.url));
      const bestAudio = adaptive
        .filter((f) => (f.mimeType || "").startsWith("audio/mp4"))
        .sort((a, b) => Number(b.contentLength || 0) - Number(a.contentLength || 0))[0];
      if (bestAudio?.url) {
        candidates.push({
          label: "High Quality Audio (M4A)",
          quality: "audio",
          ext: "m4a",
          mimeType: "audio/mp4",
          kind: "audio",
          hasAudio: true,
          url: bestAudio.url,
          sizeBytes: bestAudio.contentLength ? Number(bestAudio.contentLength) : undefined,
          note: "Audio only",
          headers: { "User-Agent": cfg.ua },
        });
      }
      // Include high-res video-only stream only as labeled option (useful for B-roll editing)
      const hdVideo = adaptive
        .filter(
          (f) =>
            (f.mimeType || "").startsWith("video/mp4") &&
            (f.qualityLabel === "1080p" || f.qualityLabel === "720p")
        )
        .sort((a, b) => parseInt(b.qualityLabel || "0", 10) - parseInt(a.qualityLabel || "0", 10))[0];
      if (hdVideo?.url && !candidates.some((c) => c.quality === hdVideo.qualityLabel && c.hasAudio)) {
        candidates.push({
          label: `${hdVideo.qualityLabel} MP4 (Video Only · B-Roll)`,
          quality: `${hdVideo.qualityLabel}-video`,
          ext: "mp4",
          mimeType: "video/mp4",
          kind: "video",
          hasAudio: false,
          url: hdVideo.url,
          sizeBytes: hdVideo.contentLength ? Number(hdVideo.contentLength) : undefined,
          note: "Mute / B-roll",
          headers: { "User-Agent": cfg.ua },
        });
      }
    } catch {
      // try next client
    }
  }

  // Sort muxed video streams first, descending resolution
  candidates.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === "video" ? -1 : 1;
    if (a.hasAudio !== b.hasAudio) return a.hasAudio ? -1 : 1;
    return parseInt(b.quality, 10) - parseInt(a.quality, 10);
  });

  const warning =
    candidates.length === 0
      ? "YouTube restricted direct anonymous streaming for this video. Try a different public video, or configure COBALT_API_URL in your server environment."
      : undefined;

  return finalizeInfo("youtube", "YouTube", sourceUrl, title, candidates, {
    author,
    thumbnail,
    durationSec,
    warning,
  });
}

async function resolveFacebook(sourceUrl: string): Promise<ResolvedMediaInfo> {
  const candidates: InternalFormatCandidate[] = [];
  const cobalt = await tryCobaltApi(sourceUrl);
  if (cobalt) candidates.push(...cobalt);

  const { response } = await safeFetch(
    sourceUrl,
    {
      headers: {
        "User-Agent": BROWSER_UA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
        "Sec-Fetch-Mode": "navigate",
      },
    },
    15_000
  );
  const html = await response.text();
  const title =
    extractMetaTag(html, "og:title") ||
    extractMetaTag(html, "twitter:title") ||
    "Facebook Video";
  const thumbnail = extractMetaTag(html, "og:image");

  const hdPatterns = [
    /"browser_native_hd_url"\s*:\s*"([^"]+)"/,
    /"playable_url_quality_hd"\s*:\s*"([^"]+)"/,
    /hd_src_no_ratelimit\s*:\s*"([^"]+)"/,
    /hd_src\s*:\s*"([^"]+)"/,
  ];
  const sdPatterns = [
    /"browser_native_sd_url"\s*:\s*"([^"]+)"/,
    /"playable_url"\s*:\s*"([^"]+)"/,
    /sd_src_no_ratelimit\s*:\s*"([^"]+)"/,
    /sd_src\s*:\s*"([^"]+)"/,
  ];

  for (const p of hdPatterns) {
    const m = html.match(p);
    if (m?.[1]) {
      const url = unescapeJsonUrl(m[1]);
      candidates.push({
        label: "HD MP4 Video",
        quality: "hd",
        ext: "mp4",
        mimeType: "video/mp4",
        kind: "video",
        hasAudio: true,
        url,
        note: "Best quality",
      });
      break;
    }
  }
  for (const p of sdPatterns) {
    const m = html.match(p);
    if (m?.[1]) {
      const url = unescapeJsonUrl(m[1]);
      candidates.push({
        label: "SD MP4 Video",
        quality: "sd",
        ext: "mp4",
        mimeType: "video/mp4",
        kind: "video",
        hasAudio: true,
        url,
        note: "Fast download",
      });
      break;
    }
  }

  const warning =
    candidates.length === 0
      ? "Could not extract a playable stream from this Facebook link. Make sure the post or Reel is set to Public."
      : undefined;

  return finalizeInfo("facebook", "Facebook", sourceUrl, title, candidates, {
    thumbnail,
    warning,
  });
}

async function resolveTwitter(sourceUrl: string): Promise<ResolvedMediaInfo> {
  const m = sourceUrl.match(/(?:x\.com|twitter\.com)\/([^/]+)\/status\/(\d+)/i);
  if (!m) {
    throw new Error("Please paste a valid X / Twitter post link containing /status/...");
  }
  const apiUrl = `https://api.fxtwitter.com/${encodeURIComponent(m[1])}/status/${encodeURIComponent(m[2])}`;
  const { response } = await safeFetch(apiUrl, { headers: { Accept: "application/json" } }, 12_000);
  if (!response.ok) {
    throw new Error(`X / Twitter lookup failed (HTTP ${response.status}).`);
  }
  const data = (await response.json()) as {
    tweet?: {
      text?: string;
      author?: { name?: string; screen_name?: string };
      media?: {
        videos?: Array<{
          url?: string;
          thumbnail_url?: string;
          duration?: number;
          width?: number;
          height?: number;
          variants?: Array<{ url?: string; content_type?: string; bitrate?: number }>;
        }>;
      };
    };
  };

  const videos = data.tweet?.media?.videos || [];
  const candidates: InternalFormatCandidate[] = [];
  let thumbnail: string | undefined;
  let durationSec: number | undefined;

  if (videos[0]) {
    thumbnail = videos[0].thumbnail_url;
    durationSec = videos[0].duration;
    const mp4Variants = (videos[0].variants || [])
      .filter((v) => v.url && v.content_type === "video/mp4")
      .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));

    if (mp4Variants.length > 0) {
      mp4Variants.forEach((v, idx) => {
        const label =
          idx === 0
            ? "HD MP4 (Best)"
            : idx === mp4Variants.length - 1
            ? "Compact MP4"
            : `Standard MP4 (${Math.round((v.bitrate || 0) / 1000)} kbps)`;
        candidates.push({
          label,
          quality: idx === 0 ? "hd" : `q${idx}`,
          ext: "mp4",
          mimeType: "video/mp4",
          kind: "video",
          hasAudio: true,
          url: v.url!,
        });
      });
    } else if (videos[0].url) {
      candidates.push({
        label: "MP4 Video",
        quality: "hd",
        ext: "mp4",
        mimeType: "video/mp4",
        kind: "video",
        hasAudio: true,
        url: videos[0].url,
      });
    }
  }

  return finalizeInfo(
    "twitter",
    "X / Twitter",
    sourceUrl,
    (data.tweet?.text || "X Video").slice(0, 90),
    candidates,
    {
      author: data.tweet?.author?.name || data.tweet?.author?.screen_name,
      thumbnail,
      durationSec,
      warning: candidates.length === 0 ? "No downloadable video found in this post." : undefined,
    }
  );
}

async function resolveInstagram(sourceUrl: string): Promise<ResolvedMediaInfo> {
  const candidates: InternalFormatCandidate[] = [];
  const cobalt = await tryCobaltApi(sourceUrl);
  if (cobalt) candidates.push(...cobalt);

  const { response } = await safeFetch(
    sourceUrl,
    {
      headers: {
        "User-Agent": BROWSER_UA,
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
      },
    },
    14_000
  );
  const html = await response.text();
  const title = extractMetaTag(html, "og:title") || "Instagram Reel";
  const thumbnail = extractMetaTag(html, "og:image");
  const ogVideo = extractMetaTag(html, "og:video");
  if (ogVideo) {
    candidates.push({
      label: "HD MP4 Video",
      quality: "hd",
      ext: "mp4",
      mimeType: "video/mp4",
      kind: "video",
      hasAudio: true,
      url: unescapeJsonUrl(ogVideo),
    });
  }
  const embedded = html.match(/"video_url"\s*:\s*"([^"]+)"/);
  if (embedded?.[1]) {
    candidates.push({
      label: "HD MP4 Reel",
      quality: "hd-reel",
      ext: "mp4",
      mimeType: "video/mp4",
      kind: "video",
      hasAudio: true,
      url: unescapeJsonUrl(embedded[1]),
    });
  }

  return finalizeInfo("instagram", "Instagram", sourceUrl, title, candidates, {
    thumbnail,
    warning:
      candidates.length === 0
        ? "Instagram restricted anonymous access to this Reel/post. Try a public link or configure COBALT_API_URL."
        : undefined,
  });
}

async function resolveReddit(sourceUrl: string): Promise<ResolvedMediaInfo> {
  const parsed = new URL(sourceUrl);
  const jsonUrl = `${parsed.origin}${parsed.pathname.replace(/\/$/, "")}.json`;
  const { response } = await safeFetch(
    jsonUrl,
    { headers: { "User-Agent": "DrishyaCutDownloader/1.0" } },
    12_000
  );
  if (!response.ok) {
    throw new Error(`Reddit lookup failed (HTTP ${response.status}).`);
  }
  const payload = (await response.json()) as Array<{
    data?: {
      children?: Array<{
        data?: {
          title?: string;
          author?: string;
          thumbnail?: string;
          secure_media?: {
            reddit_video?: { fallback_url?: string; duration?: number };
          };
        };
      }>;
    };
  }>;
  const post = payload?.[0]?.data?.children?.[0]?.data;
  const rv = post?.secure_media?.reddit_video;
  const candidates: InternalFormatCandidate[] = [];
  if (rv?.fallback_url) {
    candidates.push({
      label: "MP4 Video",
      quality: "hd",
      ext: "mp4",
      mimeType: "video/mp4",
      kind: "video",
      hasAudio: false,
      url: rv.fallback_url,
      note: "Reddit video stream",
    });
  }
  const thumb = post?.thumbnail?.startsWith("http") ? post.thumbnail : undefined;
  return finalizeInfo("reddit", "Reddit", sourceUrl, post?.title || "Reddit Video", candidates, {
    author: post?.author,
    thumbnail: thumb,
    durationSec: rv?.duration,
    warning: candidates.length === 0 ? "No video found on this Reddit post." : undefined,
  });
}

async function resolveDirectMedia(sourceUrl: string): Promise<ResolvedMediaInfo> {
  const parsed = await assertSafePublicUrl(sourceUrl);
  const { response } = await safeFetch(
    parsed.toString(),
    { method: "HEAD", headers: { "User-Agent": BROWSER_UA } },
    10_000
  );
  const ct = (response.headers.get("content-type") || "video/mp4").split(";")[0].trim().toLowerCase();
  const lenHeader = response.headers.get("content-length");
  const sizeBytes = lenHeader ? Number(lenHeader) || undefined : undefined;
  const isAudio = ct.startsWith("audio/");
  const urlPathName = parsed.pathname.split("/").pop() || "media";
  const extMatch = urlPathName.match(/\.([a-z0-9]{2,5})$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : isAudio ? "mp3" : "mp4";
  const title = urlPathName.replace(/\.[a-z0-9]{2,5}$/i, "") || "Direct Media";

  const isMedia = ct.startsWith("video/") || ct.startsWith("audio/") || ct === "application/octet-stream";
  const candidates: InternalFormatCandidate[] = isMedia
    ? [
        {
          label: isAudio ? `Direct Audio (${ext.toUpperCase()})` : `Direct Video (${ext.toUpperCase()})`,
          quality: "original",
          ext,
          mimeType: isAudio ? ct : ct.startsWith("video/") ? ct : "video/mp4",
          kind: isAudio ? "audio" : "video",
          hasAudio: true,
          url: parsed.toString(),
          sizeBytes,
          note: "Original source",
        },
      ]
    : [];

  return finalizeInfo("direct", "Direct Link", sourceUrl, title, candidates, {
    warning:
      candidates.length === 0
        ? "This URL does not point directly to a playable video or audio file."
        : undefined,
  });
}

export async function handleInspectMedia(req: Request, res: Response): Promise<void> {
  const rawUrl = typeof req.body?.url === "string" ? req.body.url.trim() : "";
  if (!rawUrl) {
    res.status(400).json({ error: "Please paste a video link first." });
    return;
  }

  try {
    const safeUrl = (await assertSafePublicUrl(rawUrl)).toString();
    const { platform, label } = detectPlatform(safeUrl);

    let info: ResolvedMediaInfo;
    if (platform === "tiktok") {
      info = await resolveTikTok(safeUrl);
    } else if (platform === "youtube") {
      info = await resolveYouTube(safeUrl);
    } else if (platform === "facebook") {
      info = await resolveFacebook(safeUrl);
    } else if (platform === "twitter") {
      info = await resolveTwitter(safeUrl);
    } else if (platform === "instagram") {
      info = await resolveInstagram(safeUrl);
    } else if (platform === "reddit") {
      info = await resolveReddit(safeUrl);
    } else if (platform === "direct") {
      info = await resolveDirectMedia(safeUrl);
    } else {
      // Try optional Cobalt instance, otherwise probe as direct media link
      const cobalt = await tryCobaltApi(safeUrl);
      if (cobalt) {
        info = finalizeInfo("other", label, safeUrl, "Downloaded Video", cobalt);
      } else {
        info = await resolveDirectMedia(safeUrl);
      }
    }

    res.json(info);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Could not read video link.";
    res.status(400).json({ error: msg });
  }
}

export async function handleStreamDownloadedFile(req: Request, res: Response): Promise<void> {
  const token = typeof req.query.token === "string" ? req.query.token.trim() : "";
  if (!token || !/^[a-f0-9]{24,64}$/i.test(token)) {
    res.status(400).json({ error: "Invalid download token." });
    return;
  }

  const entry = tokenStore.get(token);
  if (!entry || Date.now() - entry.createdAt > TOKEN_TTL_MS) {
    tokenStore.delete(token);
    res.status(404).json({ error: "Download link expired. Please fetch the video again." });
    return;
  }

  try {
    const upstreamHeaders: Record<string, string> = {
      "User-Agent": BROWSER_UA,
      ...(entry.headers || {}),
    };
    const { response } = await safeFetch(entry.url, { headers: upstreamHeaders }, 25_000);
    if (!response.ok || !response.body) {
      res.status(502).json({ error: `Upstream server returned HTTP ${response.status}.` });
      return;
    }

    const contentLengthHeader = response.headers.get("content-length");
    const contentLength = contentLengthHeader ? Number(contentLengthHeader) : 0;
    if (contentLength > MAX_STREAM_BYTES) {
      res.status(413).json({ error: "File exceeds the 300 MB direct download limit." });
      return;
    }

    const contentType = response.headers.get("content-type")?.split(";")[0].trim() || entry.mimeType;
    const isAttachment = req.query.inline !== "1";
    const asciiName = asciiFallbackFilename(entry.filename);
    const encodedUtf8 = encodeURIComponent(entry.filename);

    res.setHeader("Content-Type", contentType);
    if (contentLength > 0) res.setHeader("Content-Length", String(contentLength));
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "no-store");
    res.setHeader(
      "Content-Disposition",
      `${isAttachment ? "attachment" : "inline"}; filename="${asciiName}"; filename*=UTF-8''${encodedUtf8}`
    );

    const reader = response.body.getReader();
    let streamed = 0;

    req.on("close", () => {
      reader.cancel().catch(() => undefined);
    });

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      streamed += value.byteLength;
      if (streamed > MAX_STREAM_BYTES) {
        reader.cancel().catch(() => undefined);
        break;
      }
      if (!res.write(Buffer.from(value))) {
        await new Promise<void>((resolve) => res.once("drain", resolve));
      }
    }
    res.end();
  } catch (err: unknown) {
    if (!res.headersSent) {
      const msg = err instanceof Error ? err.message : "Failed to stream media file.";
      res.status(502).json({ error: msg });
    } else {
      res.end();
    }
  }
}
