import express, { Request, Response } from "express";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
import {
  handleInspectMedia,
  handleStreamDownloadedFile,
} from "./server/mediaDownloader";
import {
  handleGeocodeBoundary,
  handleGeocodeReverse,
  handleGeocodeSearch,
} from "./server/geocodeProxy";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === "production";

const apiKey = process.env.GEMINI_API_KEY;

// Shared standard client for text/JSON formatting tasks
const ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Dedicated v1beta client for audio transcription (gemini-3.5-transcribe)
const audioAi = new GoogleGenAI({
  apiKey,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

// Dedicated v1beta client for Omni Flash video generation (gemini-omni-1.2-flash)
const mediaBetaAi = new GoogleGenAI({
  apiKey,
  apiVersion: "v1beta",
  httpOptions: {
    timeout: 300_000,
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

const ALLOWED_IMAGE_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);

const ALLOWED_AUDIO_MIMES = new Set([
  "audio/mp3",
  "audio/mpeg",
  "audio/wav",
  "audio/x-wav",
  "audio/wave",
  "audio/webm",
  "audio/ogg",
  "audio/mp4",
  "audio/m4a",
  "audio/x-m4a",
  "audio/aac",
  "audio/flac",
  "video/webm",
  "video/mp4",
]);

function normalizeAudioMime(mime: string): string {
  const cleaned = mime.toLowerCase().split(";")[0].trim();
  if (cleaned === "audio/x-m4a" || cleaned === "audio/m4a") return "audio/mp4";
  if (cleaned === "audio/x-wav" || cleaned === "audio/wave") return "audio/wav";
  if (cleaned === "audio/mp3") return "audio/mpeg";
  return cleaned;
}

function splitIntoTimedCaptions(
  text: string,
  totalDurationSec: number,
  maxWordsPerLine = 8
): Array<{ text: string; startTime: number; duration: number }> {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];

  // Prefer natural sentence boundaries first (Devanagari danda, ?, !, .)
  const sentenceParts = cleaned
    .split(/(?<=[।?!.])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  for (const sentence of sentenceParts) {
    const words = sentence.split(/\s+/);
    if (words.length <= maxWordsPerLine) {
      chunks.push(sentence);
    } else {
      for (let i = 0; i < words.length; i += maxWordsPerLine) {
        chunks.push(words.slice(i, i + maxWordsPerLine).join(" "));
      }
    }
  }

  if (chunks.length === 0) return [];

  const totalChars = chunks.reduce((acc, c) => acc + Math.max(4, c.length), 0);
  const safeDuration = Math.max(chunks.length * 1.8, Math.min(totalDurationSec || chunks.length * 2.5, 600));

  let cursor = 0;
  return chunks.map((chunk, idx) => {
    const weight = Math.max(4, chunk.length) / totalChars;
    const rawDur = weight * safeDuration;
    const duration =
      idx === chunks.length - 1
        ? Math.max(1.4, Number((safeDuration - cursor).toFixed(2)))
        : Math.max(1.4, Number(rawDur.toFixed(2)));
    const item = {
      text: chunk,
      startTime: Number(cursor.toFixed(2)),
      duration,
    };
    cursor += duration;
    return item;
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "30mb" }));

  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ status: "ok" });
  });

  // Fast multi-platform media downloader routes (SSRF-protected + tokenized proxy)
  app.post("/api/downloader/inspect", handleInspectMedia);
  app.get("/api/downloader/file", handleStreamDownloadedFile);

  // Location Studio geocoding proxy (OpenStreetMap Nominatim)
  app.get("/api/geocode/search", handleGeocodeSearch);
  app.get("/api/geocode/reverse", handleGeocodeReverse);
  app.get("/api/geocode/boundary", handleGeocodeBoundary);

  // Nepali audio-to-text transcription endpoint
  app.post("/api/transcribe", async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: "GEMINI_API_KEY सेट गरिएको छैन। कृपया Settings > Secrets मा API key जाँच गर्नुहोस्।",
      });
      return;
    }

    const { audioBase64, mimeType, durationSec, mode } = req.body ?? {};
    if (typeof audioBase64 !== "string" || !audioBase64.trim()) {
      res.status(400).json({ error: "अडिओ डेटा भेटिएन। कृपया फेरि रेकर्ड वा अपलोड गर्नुहोस्।" });
      return;
    }

    const rawMime = typeof mimeType === "string" ? mimeType.split(";")[0].trim().toLowerCase() : "audio/webm";
    if (!ALLOWED_AUDIO_MIMES.has(rawMime)) {
      res.status(400).json({
        error: `यो फाइल फर्म्याट समर्थित छैन (${rawMime})। कृपया MP3, WAV, M4A, OGG, वा WebM प्रयोग गर्नुहोस्।`,
      });
      return;
    }

    const cleanBase64 = audioBase64.includes(",")
      ? audioBase64.split(",")[1].trim()
      : audioBase64.trim();

    if (cleanBase64.length > 26 * 1024 * 1024) {
      res.status(413).json({
        error: "अडिओ फाइल धेरै ठूलो छ। कृपया २० MB भन्दा सानो अडिओ फाइल प्रयोग गर्नुहोस्।",
      });
      return;
    }

    const normalizedMime = normalizeAudioMime(rawMime);
    const languageInstruction =
      mode === "english"
        ? "Transcribe this audio accurately in English with natural punctuation. Output only the transcript text."
        : mode === "auto"
        ? "Transcribe this audio verbatim in its spoken language (use Devanagari script for Nepali speech). Preserve natural punctuation. Output only the transcript text."
        : "Transcribe this audio accurately in Nepali using Devanagari script (नेपाली देवनागरी लिपि). Preserve natural Nepali punctuation such as पूर्णविराम (।), प्रश्नचिह्न (?), र अल्पविराम (,). Output only the transcribed text with no extra commentary.";

    try {
      const interaction = await audioAi.interactions.create({
        model: "gemini-3.5-transcribe",
        input: [
          {
            type: "audio",
            data: cleanBase64,
            mime_type: normalizedMime as "audio/mp3" | "audio/wav" | "audio/webm" | "audio/ogg" | "audio/mp4" | "audio/mpeg",
          },
          {
            type: "text",
            text: languageInstruction,
          },
        ],
        store: false,
      });

      const transcript = (interaction.output_text ?? "").trim();
      if (!transcript) {
        res.status(422).json({
          error: "अडिओबाट कुनै स्पष्ट बोली पहिचान भएन। कृपया स्पष्ट र शान्त अडिओ प्रयास गर्नुहोस्।",
        });
        return;
      }

      const parsedDuration = typeof durationSec === "number" && durationSec > 0 ? durationSec : 0;
      const segments = splitIntoTimedCaptions(transcript, parsedDuration);

      res.json({
        transcript,
        segments,
      });
    } catch (err: unknown) {
      console.error("Transcription error:", err);
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED") || message.includes("403")) {
        res.status(403).json({
          error: "Gemini API key अमान्य वा अनुमति नभएको देखियो। कृपया Settings > Secrets जाँच गर्नुहोस्।",
        });
        return;
      }
      if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
        res.status(429).json({
          error: "अहिले धेरै अनुरोध भए। कृपया केही क्षण पछि फेरि प्रयास गर्नुहोस्।",
        });
        return;
      }
      res.status(502).json({
        error: "अडिओ रूपान्तरण गर्दा समस्या आयो। कृपया अलि सानो वा स्पष्ट अडिओ फाइल प्रयोग गरी फेरि प्रयास गर्नुहोस्।",
        details: message,
      });
    }
  });

  // Polish or re-segment Nepali captions cleanly with gemini-helium
  app.post("/api/captions/polish", async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY सेट गरिएको छैन।" });
      return;
    }

    const { transcript, durationSec } = req.body ?? {};
    if (typeof transcript !== "string" || !transcript.trim()) {
      res.status(400).json({ error: "पोलिश गर्नका लागि टेक्स्ट खाली छ।" });
      return;
    }

    const totalDur = typeof durationSec === "number" && durationSec > 0 ? durationSec : 12;

    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        system_instruction:
          "तपाईं नेपाली भिडिओ सबटाइटल सम्पादक हुनुहुन्छ। दिइएको नेपाली टेक्स्टलाई शुद्ध देवनागरी हिज्जे र विरामचिह्न सहित छोटा, पढ्न सजिला भिडिओ क्याप्सन लाइनहरूमा विभाजन गर्नुहोस्। अर्थ नबदल्नुहोस् र समय वितरण सन्तुलित राख्नुहोस्।",
        input: `कुल अवधि: ${totalDur.toFixed(1)} सेकेन्ड।\nटेक्स्ट: ${transcript.trim()}`,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "array",
            items: {
              type: "object",
              properties: {
                text: { type: "string", description: "Short readable Nepali caption line" },
                startTime: { type: "number", description: "Start time in seconds" },
                duration: { type: "number", description: "Duration in seconds (1.2 to 5.0)" },
              },
              required: ["text", "startTime", "duration"],
            },
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || "[]";
      const segments = JSON.parse(rawJson);
      res.json({ segments });
    } catch (err: unknown) {
      console.error("Caption polish error:", err);
      res.status(502).json({
        error: "क्याप्सन सुधार्न सकिएन।",
      });
    }
  });

  // AI Image / Character to Video Footage Generator (gemini-omni-1.2-flash)
  app.post("/api/generate-video", async (req: Request, res: Response) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: "GEMINI_API_KEY is not configured. Please check Settings > Secrets.",
      });
      return;
    }

    const { prompt, imageBase64, mimeType, aspectRatio, durationSec, resolution } = req.body ?? {};
    const cleanPrompt = typeof prompt === "string" ? prompt.trim() : "";
    if (!cleanPrompt) {
      res.status(400).json({ error: "Please enter a motion or scene prompt to generate video footage." });
      return;
    }

    const safeAspect: "16:9" | "9:16" = aspectRatio === "9:16" ? "9:16" : "16:9";
    const parsedDur = Math.max(3, Math.min(15, Math.round(Number(durationSec) || 5)));
    const safeDuration = `${parsedDur}s`;
    const safeRes: "360p" | "720p" | "1080p" =
      resolution === "360p" || resolution === "1080p" ? resolution : "720p";

    const hasImage = typeof imageBase64 === "string" && imageBase64.trim().length > 0;
    let normalizedImageMime = "image/jpeg";
    let cleanImageData = "";

    if (hasImage) {
      const rawMime = typeof mimeType === "string" ? mimeType.toLowerCase().split(";")[0].trim() : "image/jpeg";
      if (!ALLOWED_IMAGE_MIMES.has(rawMime)) {
        res.status(400).json({ error: `Unsupported image format (${rawMime}). Use JPG, PNG, or WebP.` });
        return;
      }
      normalizedImageMime = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
      cleanImageData = imageBase64.includes(",") ? imageBase64.split(",")[1].trim() : imageBase64.trim();
      if (cleanImageData.length > 20 * 1024 * 1024) {
        res.status(413).json({ error: "Reference image is too large. Please use an image smaller than 15 MB." });
        return;
      }
    }

    const inputPayload = hasImage
      ? [
          {
            type: "image" as const,
            mime_type: normalizedImageMime as "image/jpeg" | "image/png" | "image/webp",
            data: cleanImageData,
          },
          {
            type: "text" as const,
            text: cleanPrompt,
          },
        ]
      : cleanPrompt;

    try {
      const interaction = await mediaBetaAi.interactions.create(
        {
          model: "gemini-omni-1.2-flash",
          input: inputPayload,
          background: false,
          store: false,
          stream: false,
          response_format: {
            type: "video",
            aspect_ratio: safeAspect,
            duration: safeDuration,
            resolution: safeRes,
          },
        },
        { timeout: 300_000 }
      );

      const videoPart = interaction.output_video;
      let videoBuffer: Buffer;
      let outputMime = videoPart?.mime_type || "video/mp4";

      if (videoPart?.data) {
        videoBuffer = Buffer.from(videoPart.data, "base64");
      } else if (videoPart?.uri) {
        const parsedUri = new URL(videoPart.uri);
        if (
          parsedUri.protocol !== "https:" ||
          parsedUri.hostname !== "generativelanguage.googleapis.com"
        ) {
          res.status(502).json({ error: "Unexpected video output host returned by upstream service." });
          return;
        }
        const upstream = await fetch(parsedUri, {
          headers: { "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
        });
        if (!upstream.ok) {
          res.status(502).json({ error: `Failed to download generated video (HTTP ${upstream.status}).` });
          return;
        }
        const ct = upstream.headers.get("content-type");
        if (ct && ct.startsWith("video/")) outputMime = ct.split(";")[0];
        videoBuffer = Buffer.from(await upstream.arrayBuffer());
      } else {
        res.status(502).json({
          error: `No video was returned (status: ${interaction.status ?? "unknown"}). Please try a clearer image or prompt.`,
        });
        return;
      }

      res.setHeader("Content-Type", outputMime);
      res.setHeader("Content-Length", String(videoBuffer.length));
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Video-Duration", String(parsedDur));
      res.send(videoBuffer);
    } catch (err: unknown) {
      console.error("AI video generation error:", err);
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED") || message.includes("403")) {
        res.status(403).json({
          error: "A paid Gemini API key with access to video generation is required. Please check Settings > Secrets.",
        });
        return;
      }
      if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
        res.status(429).json({
          error: "Video generation quota exceeded or requires a billing-enabled API key in Settings > Secrets.",
        });
        return;
      }
      if (message.includes("404") || message.includes("NOT_FOUND")) {
        res.status(404).json({
          error: "Video generation model is unavailable for this API key. Please verify billing access in Settings > Secrets.",
        });
        return;
      }
      res.status(502).json({
        error: "Could not generate AI video footage. Please try again with a different prompt or image.",
        details: message,
      });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          if (filePath.endsWith(".webmanifest")) {
            res.setHeader("Content-Type", "application/manifest+json");
            res.setHeader("Cache-Control", "no-cache");
          } else if (filePath.endsWith("sw.js")) {
            res.setHeader("Content-Type", "application/javascript; charset=utf-8");
            res.setHeader("Service-Worker-Allowed", "/");
            res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
          }
        },
      })
    );
    app.get("*", (req: Request, res: Response) => {
      if (/\.(js|css|map|png|jpg|jpeg|svg|ico|webp|webmanifest|woff2?|mp4|wav|mp3)$/i.test(req.path)) {
        res.status(404).end();
        return;
      }
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`DrishyaCut server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
