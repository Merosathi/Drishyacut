// server.ts
import express from "express";
import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";
dotenv.config();
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT) || 3e3;
var isProduction = process.env.NODE_ENV === "production";
var apiKey = process.env.GEMINI_API_KEY;
var ai = new GoogleGenAI({
  apiKey,
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build"
    }
  }
});
var audioAi = new GoogleGenAI({
  apiKey,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build"
    }
  }
});
var mediaBetaAi = new GoogleGenAI({
  apiKey,
  apiVersion: "v1beta",
  httpOptions: {
    timeout: 3e5,
    headers: {
      "User-Agent": "aistudio-build"
    }
  }
});
var ALLOWED_IMAGE_MIMES = /* @__PURE__ */ new Set(["image/jpeg", "image/jpg", "image/png", "image/webp"]);
var ALLOWED_AUDIO_MIMES = /* @__PURE__ */ new Set([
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
  "video/mp4"
]);
function normalizeAudioMime(mime) {
  const cleaned = mime.toLowerCase().split(";")[0].trim();
  if (cleaned === "audio/x-m4a" || cleaned === "audio/m4a") return "audio/mp4";
  if (cleaned === "audio/x-wav" || cleaned === "audio/wave") return "audio/wav";
  if (cleaned === "audio/mp3") return "audio/mpeg";
  return cleaned;
}
function splitIntoTimedCaptions(text, totalDurationSec, maxWordsPerLine = 8) {
  const cleaned = text.replace(/\s+/g, " ").trim();
  if (!cleaned) return [];
  const sentenceParts = cleaned.split(/(?<=[।?!.])\s+/).map((s) => s.trim()).filter(Boolean);
  const chunks = [];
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
    const duration = idx === chunks.length - 1 ? Math.max(1.4, Number((safeDuration - cursor).toFixed(2))) : Math.max(1.4, Number(rawDur.toFixed(2)));
    const item = {
      text: chunk,
      startTime: Number(cursor.toFixed(2)),
      duration
    };
    cursor += duration;
    return item;
  });
}
async function startServer() {
  const app = express();
  app.use(express.json({ limit: "30mb" }));
  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });
  app.post("/api/transcribe", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: "GEMINI_API_KEY \u0938\u0947\u091F \u0917\u0930\u093F\u090F\u0915\u094B \u091B\u0948\u0928\u0964 \u0915\u0943\u092A\u092F\u093E Settings > Secrets \u092E\u093E API key \u091C\u093E\u0901\u091A \u0917\u0930\u094D\u0928\u0941\u0939\u094B\u0938\u094D\u0964"
      });
      return;
    }
    const { audioBase64, mimeType, durationSec, mode } = req.body ?? {};
    if (typeof audioBase64 !== "string" || !audioBase64.trim()) {
      res.status(400).json({ error: "\u0905\u0921\u093F\u0913 \u0921\u0947\u091F\u093E \u092D\u0947\u091F\u093F\u090F\u0928\u0964 \u0915\u0943\u092A\u092F\u093E \u092B\u0947\u0930\u093F \u0930\u0947\u0915\u0930\u094D\u0921 \u0935\u093E \u0905\u092A\u0932\u094B\u0921 \u0917\u0930\u094D\u0928\u0941\u0939\u094B\u0938\u094D\u0964" });
      return;
    }
    const rawMime = typeof mimeType === "string" ? mimeType.split(";")[0].trim().toLowerCase() : "audio/webm";
    if (!ALLOWED_AUDIO_MIMES.has(rawMime)) {
      res.status(400).json({
        error: `\u092F\u094B \u092B\u093E\u0907\u0932 \u092B\u0930\u094D\u092E\u094D\u092F\u093E\u091F \u0938\u092E\u0930\u094D\u0925\u093F\u0924 \u091B\u0948\u0928 (${rawMime})\u0964 \u0915\u0943\u092A\u092F\u093E MP3, WAV, M4A, OGG, \u0935\u093E WebM \u092A\u094D\u0930\u092F\u094B\u0917 \u0917\u0930\u094D\u0928\u0941\u0939\u094B\u0938\u094D\u0964`
      });
      return;
    }
    const cleanBase64 = audioBase64.includes(",") ? audioBase64.split(",")[1].trim() : audioBase64.trim();
    if (cleanBase64.length > 26 * 1024 * 1024) {
      res.status(413).json({
        error: "\u0905\u0921\u093F\u0913 \u092B\u093E\u0907\u0932 \u0927\u0947\u0930\u0948 \u0920\u0942\u0932\u094B \u091B\u0964 \u0915\u0943\u092A\u092F\u093E \u0968\u0966 MB \u092D\u0928\u094D\u0926\u093E \u0938\u093E\u0928\u094B \u0905\u0921\u093F\u0913 \u092B\u093E\u0907\u0932 \u092A\u094D\u0930\u092F\u094B\u0917 \u0917\u0930\u094D\u0928\u0941\u0939\u094B\u0938\u094D\u0964"
      });
      return;
    }
    const normalizedMime = normalizeAudioMime(rawMime);
    const languageInstruction = mode === "english" ? "Transcribe this audio accurately in English with natural punctuation. Output only the transcript text." : mode === "auto" ? "Transcribe this audio verbatim in its spoken language (use Devanagari script for Nepali speech). Preserve natural punctuation. Output only the transcript text." : "Transcribe this audio accurately in Nepali using Devanagari script (\u0928\u0947\u092A\u093E\u0932\u0940 \u0926\u0947\u0935\u0928\u093E\u0917\u0930\u0940 \u0932\u093F\u092A\u093F). Preserve natural Nepali punctuation such as \u092A\u0942\u0930\u094D\u0923\u0935\u093F\u0930\u093E\u092E (\u0964), \u092A\u094D\u0930\u0936\u094D\u0928\u091A\u093F\u0939\u094D\u0928 (?), \u0930 \u0905\u0932\u094D\u092A\u0935\u093F\u0930\u093E\u092E (,). Output only the transcribed text with no extra commentary.";
    try {
      const interaction = await audioAi.interactions.create({
        model: "gemini-3.5-transcribe",
        input: [
          {
            type: "audio",
            data: cleanBase64,
            mime_type: normalizedMime
          },
          {
            type: "text",
            text: languageInstruction
          }
        ],
        store: false
      });
      const transcript = (interaction.output_text ?? "").trim();
      if (!transcript) {
        res.status(422).json({
          error: "\u0905\u0921\u093F\u0913\u092C\u093E\u091F \u0915\u0941\u0928\u0948 \u0938\u094D\u092A\u0937\u094D\u091F \u092C\u094B\u0932\u0940 \u092A\u0939\u093F\u091A\u093E\u0928 \u092D\u090F\u0928\u0964 \u0915\u0943\u092A\u092F\u093E \u0938\u094D\u092A\u0937\u094D\u091F \u0930 \u0936\u093E\u0928\u094D\u0924 \u0905\u0921\u093F\u0913 \u092A\u094D\u0930\u092F\u093E\u0938 \u0917\u0930\u094D\u0928\u0941\u0939\u094B\u0938\u094D\u0964"
        });
        return;
      }
      const parsedDuration = typeof durationSec === "number" && durationSec > 0 ? durationSec : 0;
      const segments = splitIntoTimedCaptions(transcript, parsedDuration);
      res.json({
        transcript,
        segments
      });
    } catch (err) {
      console.error("Transcription error:", err);
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED") || message.includes("403")) {
        res.status(403).json({
          error: "Gemini API key \u0905\u092E\u093E\u0928\u094D\u092F \u0935\u093E \u0905\u0928\u0941\u092E\u0924\u093F \u0928\u092D\u090F\u0915\u094B \u0926\u0947\u0916\u093F\u092F\u094B\u0964 \u0915\u0943\u092A\u092F\u093E Settings > Secrets \u091C\u093E\u0901\u091A \u0917\u0930\u094D\u0928\u0941\u0939\u094B\u0938\u094D\u0964"
        });
        return;
      }
      if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
        res.status(429).json({
          error: "\u0905\u0939\u093F\u0932\u0947 \u0927\u0947\u0930\u0948 \u0905\u0928\u0941\u0930\u094B\u0927 \u092D\u090F\u0964 \u0915\u0943\u092A\u092F\u093E \u0915\u0947\u0939\u0940 \u0915\u094D\u0937\u0923 \u092A\u091B\u093F \u092B\u0947\u0930\u093F \u092A\u094D\u0930\u092F\u093E\u0938 \u0917\u0930\u094D\u0928\u0941\u0939\u094B\u0938\u094D\u0964"
        });
        return;
      }
      res.status(502).json({
        error: "\u0905\u0921\u093F\u0913 \u0930\u0942\u092A\u093E\u0928\u094D\u0924\u0930\u0923 \u0917\u0930\u094D\u0926\u093E \u0938\u092E\u0938\u094D\u092F\u093E \u0906\u092F\u094B\u0964 \u0915\u0943\u092A\u092F\u093E \u0905\u0932\u093F \u0938\u093E\u0928\u094B \u0935\u093E \u0938\u094D\u092A\u0937\u094D\u091F \u0905\u0921\u093F\u0913 \u092B\u093E\u0907\u0932 \u092A\u094D\u0930\u092F\u094B\u0917 \u0917\u0930\u0940 \u092B\u0947\u0930\u093F \u092A\u094D\u0930\u092F\u093E\u0938 \u0917\u0930\u094D\u0928\u0941\u0939\u094B\u0938\u094D\u0964",
        details: message
      });
    }
  });
  app.post("/api/captions/polish", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({ error: "GEMINI_API_KEY \u0938\u0947\u091F \u0917\u0930\u093F\u090F\u0915\u094B \u091B\u0948\u0928\u0964" });
      return;
    }
    const { transcript, durationSec } = req.body ?? {};
    if (typeof transcript !== "string" || !transcript.trim()) {
      res.status(400).json({ error: "\u092A\u094B\u0932\u093F\u0936 \u0917\u0930\u094D\u0928\u0915\u093E \u0932\u093E\u0917\u093F \u091F\u0947\u0915\u094D\u0938\u094D\u091F \u0916\u093E\u0932\u0940 \u091B\u0964" });
      return;
    }
    const totalDur = typeof durationSec === "number" && durationSec > 0 ? durationSec : 12;
    try {
      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        system_instruction: "\u0924\u092A\u093E\u0908\u0902 \u0928\u0947\u092A\u093E\u0932\u0940 \u092D\u093F\u0921\u093F\u0913 \u0938\u092C\u091F\u093E\u0907\u091F\u0932 \u0938\u092E\u094D\u092A\u093E\u0926\u0915 \u0939\u0941\u0928\u0941\u0939\u0941\u0928\u094D\u091B\u0964 \u0926\u093F\u0907\u090F\u0915\u094B \u0928\u0947\u092A\u093E\u0932\u0940 \u091F\u0947\u0915\u094D\u0938\u094D\u091F\u0932\u093E\u0908 \u0936\u0941\u0926\u094D\u0927 \u0926\u0947\u0935\u0928\u093E\u0917\u0930\u0940 \u0939\u093F\u091C\u094D\u091C\u0947 \u0930 \u0935\u093F\u0930\u093E\u092E\u091A\u093F\u0939\u094D\u0928 \u0938\u0939\u093F\u0924 \u091B\u094B\u091F\u093E, \u092A\u0922\u094D\u0928 \u0938\u091C\u093F\u0932\u093E \u092D\u093F\u0921\u093F\u0913 \u0915\u094D\u092F\u093E\u092A\u094D\u0938\u0928 \u0932\u093E\u0907\u0928\u0939\u0930\u0942\u092E\u093E \u0935\u093F\u092D\u093E\u091C\u0928 \u0917\u0930\u094D\u0928\u0941\u0939\u094B\u0938\u094D\u0964 \u0905\u0930\u094D\u0925 \u0928\u092C\u0926\u0932\u094D\u0928\u0941\u0939\u094B\u0938\u094D \u0930 \u0938\u092E\u092F \u0935\u093F\u0924\u0930\u0923 \u0938\u0928\u094D\u0924\u0941\u0932\u093F\u0924 \u0930\u093E\u0916\u094D\u0928\u0941\u0939\u094B\u0938\u094D\u0964",
        input: `\u0915\u0941\u0932 \u0905\u0935\u0927\u093F: ${totalDur.toFixed(1)} \u0938\u0947\u0915\u0947\u0928\u094D\u0921\u0964
\u091F\u0947\u0915\u094D\u0938\u094D\u091F: ${transcript.trim()}`,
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
                duration: { type: "number", description: "Duration in seconds (1.2 to 5.0)" }
              },
              required: ["text", "startTime", "duration"]
            }
          }
        }
      });
      const rawJson = interaction.output_text?.trim() || "[]";
      const segments = JSON.parse(rawJson);
      res.json({ segments });
    } catch (err) {
      console.error("Caption polish error:", err);
      res.status(502).json({
        error: "\u0915\u094D\u092F\u093E\u092A\u094D\u0938\u0928 \u0938\u0941\u0927\u093E\u0930\u094D\u0928 \u0938\u0915\u093F\u090F\u0928\u0964"
      });
    }
  });
  app.post("/api/generate-video", async (req, res) => {
    if (!process.env.GEMINI_API_KEY) {
      res.status(500).json({
        error: "GEMINI_API_KEY is not configured. Please check Settings > Secrets."
      });
      return;
    }
    const { prompt, imageBase64, mimeType, aspectRatio, durationSec, resolution } = req.body ?? {};
    const cleanPrompt = typeof prompt === "string" ? prompt.trim() : "";
    if (!cleanPrompt) {
      res.status(400).json({ error: "Please enter a motion or scene prompt to generate video footage." });
      return;
    }
    const safeAspect = aspectRatio === "9:16" ? "9:16" : "16:9";
    const parsedDur = Math.max(3, Math.min(15, Math.round(Number(durationSec) || 5)));
    const safeDuration = `${parsedDur}s`;
    const safeRes = resolution === "360p" || resolution === "1080p" ? resolution : "720p";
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
    const inputPayload = hasImage ? [
      {
        type: "image",
        mime_type: normalizedImageMime,
        data: cleanImageData
      },
      {
        type: "text",
        text: cleanPrompt
      }
    ] : cleanPrompt;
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
            resolution: safeRes
          }
        },
        { timeout: 3e5 }
      );
      const videoPart = interaction.output_video;
      let videoBuffer;
      let outputMime = videoPart?.mime_type || "video/mp4";
      if (videoPart?.data) {
        videoBuffer = Buffer.from(videoPart.data, "base64");
      } else if (videoPart?.uri) {
        const parsedUri = new URL(videoPart.uri);
        if (parsedUri.protocol !== "https:" || parsedUri.hostname !== "generativelanguage.googleapis.com") {
          res.status(502).json({ error: "Unexpected video output host returned by upstream service." });
          return;
        }
        const upstream = await fetch(parsedUri, {
          headers: { "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" }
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
          error: `No video was returned (status: ${interaction.status ?? "unknown"}). Please try a clearer image or prompt.`
        });
        return;
      }
      res.setHeader("Content-Type", outputMime);
      res.setHeader("Content-Length", String(videoBuffer.length));
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("X-Video-Duration", String(parsedDur));
      res.send(videoBuffer);
    } catch (err) {
      console.error("AI video generation error:", err);
      const message = err instanceof Error ? err.message : String(err);
      if (message.includes("API_KEY_INVALID") || message.includes("PERMISSION_DENIED") || message.includes("403")) {
        res.status(403).json({
          error: "A paid Gemini API key with access to video generation is required. Please check Settings > Secrets."
        });
        return;
      }
      if (message.includes("RESOURCE_EXHAUSTED") || message.includes("429")) {
        res.status(429).json({
          error: "Video generation quota exceeded or requires a billing-enabled API key in Settings > Secrets."
        });
        return;
      }
      if (message.includes("404") || message.includes("NOT_FOUND")) {
        res.status(404).json({
          error: "Video generation model is unavailable for this API key. Please verify billing access in Settings > Secrets."
        });
        return;
      }
      res.status(502).json({
        error: "Could not generate AI video footage. Please try again with a different prompt or image.",
        details: message
      });
    }
  });
  if (!isProduction) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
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
