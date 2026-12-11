import express from "express";
import http from "http";
import path from "path";
import { createServer as createViteServer } from "vite";
import dotenv from "dotenv";
import {
  GoogleGenAI,
  LiveServerMessage,
  Modality,
  Type,
} from "@google/genai";
import { WebSocketServer, WebSocket } from "ws";
import fs from "fs";
import multer from "multer";
import sharp from "sharp";
import compression from "compression";
import { triageReportWithGemini } from "./src/lib/reportProcessor.js";

dotenv.config();

const uploadsDir = path.resolve(process.cwd(), "uploads");
const publicImagesDir = path.resolve(process.cwd(), "public/images");
const showcaseImagesDir = path.resolve(process.cwd(), "src/assets/images");
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const allowedMediaMimes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "audio/webm",
  "audio/mp4",
  "audio/wav",
  "audio/mpeg",
  "audio/ogg",
]);

const storage = multer.diskStorage({
  destination: uploadsDir,
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname) || ".bin";
    const safeExt = ext.replace(/[^a-zA-Z0-9.]/g, "").slice(0, 10);
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    cb(null, `${file.fieldname}-${uniqueSuffix}${safeExt}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 20 * 1024 * 1024 }, // 20 MB max for video/photo/audio
  fileFilter: (_req, file, cb) => {
    if (
      allowedMediaMimes.has(file.mimetype) ||
      file.mimetype.startsWith("image/") ||
      file.mimetype.startsWith("video/") ||
      file.mimetype.startsWith("audio/")
    ) {
      cb(null, true);
    } else {
      cb(new Error("Unsupported media type"));
    }
  },
});

function hasGeminiKey(): boolean {
  return Boolean(
    (process.env.GEMINI_API_KEY || process.env.API_KEY || "").trim()
  );
}

let aiInstance: GoogleGenAI | null = null;
let v1betaAiInstance: GoogleGenAI | null = null;
let cachedAiKey: string | null = null;
let searchGroundingCooldownUntil = 0;

function getAI(): GoogleGenAI {
  const apiKey = (process.env.GEMINI_API_KEY || process.env.API_KEY || "").trim();
  if (!apiKey) {
    const err: any = new Error(
      "Gemini API key is not configured. Please select or add your GEMINI_API_KEY in Settings > Secrets."
    );
    err.status = 503;
    err.code = "MISSING_API_KEY";
    throw err;
  }
  if (!aiInstance || cachedAiKey !== apiKey) {
    cachedAiKey = apiKey;
    searchGroundingCooldownUntil = 0;
    aiInstance = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    v1betaAiInstance = new GoogleGenAI({
      apiKey,
      apiVersion: "v1beta",
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
  }
  return aiInstance;
}

function getV1BetaAI(): GoogleGenAI {
  getAI();
  return v1betaAiInstance!;
}

const reportEmbeddingCache = new Map<string, number[]>();

function cosineSimilarity(a: number[], b: number[]): number {
  if (!a.length || a.length !== b.length) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

function isQuotaError(error: any): boolean {
  const status = Number(error?.status || error?.statusCode) || 0;
  const rawMsg = String(error?.message || "");
  return status === 429 || rawMsg.includes("RESOURCE_EXHAUSTED");
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err: any = new Error(`Gemini request timed out after ${ms}ms`);
      err.status = 503;
      reject(err);
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function generateContentResilient(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI["models"]["generateContent"]>[0],
  timeoutMs = 25000
) {
  try {
    return await withTimeout(ai.models.generateContent(params), timeoutMs);
  } catch (err: any) {
    const status = Number(err?.status || err?.statusCode) || 0;
    const hasTools = Boolean((params as any)?.config?.tools?.length);
    const isTransient =
      err?.code !== "MISSING_API_KEY" && (status === 503 || status === 500);
    const isRpmQuotaOnNonTool =
      !hasTools &&
      params.model === "gemini-4-hydrogen" &&
      isQuotaError(err);

    if (!isTransient && !isRpmQuotaOnNonTool) {
      throw err;
    }
    // Fail over to gemini-3.5-flash-lite on transient 500/503 or per-minute RPM spikes
    const fallbackModel =
      params.model === "gemini-4-hydrogen"
        ? "gemini-3.5-flash-lite"
        : params.model;
    await new Promise((r) => setTimeout(r, 400));
    return await withTimeout(
      ai.models.generateContent({ ...params, model: fallbackModel }),
      timeoutMs
    );
  }
}

async function callWithRetry<T>(fn: () => Promise<T>, retries = 1): Promise<T> {
  let lastErr: any;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await withTimeout(fn(), 25000);
    } catch (err: any) {
      lastErr = err;
      const status = Number(err?.status || err?.statusCode) || 0;
      const isTransient =
        err?.code !== "MISSING_API_KEY" && (status === 503 || status === 500);
      if (!isTransient || attempt === retries) {
        throw err;
      }
      await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
    }
  }
  throw lastErr;
}

function decodeXmlEntities(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

async function fetchLiveCivicNewsRss(locationName: string): Promise<
  {
    title: string;
    link: string;
    source: string;
    pubDate: string;
  }[]
> {
  const query = `${locationName} (pothole OR "bad roads" OR "water leak" OR "waterlogging" OR streetlight OR garbage OR municipal OR civic repair)`;
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(
    query
  )}&hl=en&gl=IN&ceid=IN:en`;
  const rssRes = await fetch(url, {
    headers: { "User-Agent": "Mozilla/5.0 CitizenDesk/1.0" },
  });
  if (!rssRes.ok) return [];
  const xml = await rssRes.text();
  const items: { title: string; link: string; source: string; pubDate: string }[] = [];
  const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/g);
  for (const m of itemMatches) {
    const block = m[1];
    const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/);
    const linkMatch = block.match(/<link>([\s\S]*?)<\/link>/);
    const pubMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
    const srcMatch = block.match(/<source[^>]*>([\s\S]*?)<\/source>/);
    const title = titleMatch ? decodeXmlEntities(titleMatch[1]) : "";
    const link = linkMatch ? decodeXmlEntities(linkMatch[1]) : "";
    const source = srcMatch ? decodeXmlEntities(srcMatch[1]) : "Local News";
    const pubDate = pubMatch ? decodeXmlEntities(pubMatch[1]) : "";
    if (title && isSafeHttpUrl(link)) {
      items.push({ title, link, source, pubDate });
    }
    if (items.length >= 10) break;
  }
  return items;
}

function sendGeminiError(
  res: express.Response,
  error: any,
  fallbackMessage: string,
  contextLabel?: string
) {
  const status = Number(error?.status || error?.statusCode) || 500;
  const rawMsg = String(error?.message || "");
  if (
    error?.code === "MISSING_API_KEY" ||
    status === 403 ||
    rawMsg.includes("PERMISSION_DENIED") ||
    rawMsg.includes("API_KEY_INVALID") ||
    rawMsg.includes("Settings > Secrets")
  ) {
    if (error?.code !== "MISSING_API_KEY" && contextLabel) {
      console.warn(`[${contextLabel}] Gemini auth warning:`, rawMsg);
    }
    return res.status(error?.code === "MISSING_API_KEY" ? 503 : 403).json({
      error:
        "Gemini API key needs attention. Please select or check your GEMINI_API_KEY in Settings > Secrets.",
    });
  }
  if (status === 429 || rawMsg.includes("RESOURCE_EXHAUSTED")) {
    if (contextLabel) {
      console.warn(`[${contextLabel}] Gemini quota warning:`, rawMsg);
    }
    return res.status(429).json({
      error:
        "Gemini API quota limit reached. Please retry shortly or switch to a billing-enabled key in Settings > Secrets.",
    });
  }
  if (status === 503) {
    if (contextLabel) {
      console.warn(`[${contextLabel}] Gemini temporarily busy (503)`);
    }
    return res.status(503).json({
      error: "Gemini is temporarily busy. Please try again in a few seconds.",
    });
  }
  if (contextLabel) {
    console.error(`[${contextLabel}] Error:`, error);
  }
  return res.status(500).json({ error: fallbackMessage });
}

function getMapsApiKey(): string {
  return process.env.VITE_GOOGLE_MAPS_API_KEY || "";
}

// ── Security & Input Validation Helpers ─────────────────────────────────────
const EMAIL_REGEX = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function isValidEmail(val: unknown): val is string {
  return (
    typeof val === "string" &&
    val.length <= 254 &&
    EMAIL_REGEX.test(val.trim())
  );
}

function sanitizeHeaderValue(val: string): string {
  return val.replace(/[\r\n]+/g, " ").trim();
}

function isSafeHttpUrl(url: unknown): url is string {
  if (typeof url !== "string" || !url.trim()) return false;
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function isValidLatLng(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function resolveConfinedMediaPath(mediaUrl: string): {
  filePath: string;
  mimeType: string;
  filename: string;
} | null {
  if (typeof mediaUrl !== "string") return null;

  let baseDir: string | null = null;
  if (mediaUrl.startsWith("/uploads/")) {
    baseDir = uploadsDir;
  } else if (mediaUrl.startsWith("/images/")) {
    baseDir = publicImagesDir;
  } else if (mediaUrl.startsWith("/src/assets/images/")) {
    baseDir = showcaseImagesDir;
  } else {
    return null;
  }

  const baseName = path.basename(mediaUrl);
  const resolved = path.resolve(baseDir, baseName);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  if (!fs.existsSync(resolved)) return null;

  const ext = path.extname(resolved).toLowerCase();
  const mimeMap: Record<string, string> = {
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".png": "image/png",
    ".webp": "image/webp",
  };
  const mimeType = mimeMap[ext];
  if (!mimeType) return null; // Only attach verified image files

  return { filePath: resolved, mimeType, filename: `civic-evidence${ext}` };
}

// Sliding-window in-memory rate limiter for /api/* routes
const rateBucket = new Map<string, number[]>();
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 45;

function apiRateLimiter(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
) {
  const clientIp =
    (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
    req.socket.remoteAddress ||
    "unknown";
  const now = Date.now();
  const timestamps = (rateBucket.get(clientIp) || []).filter(
    (t) => now - t < RATE_WINDOW_MS
  );
  if (timestamps.length >= RATE_MAX_REQUESTS) {
    return res.status(429).json({
      error: "Too many requests. Please pause briefly and try again.",
    });
  }
  if (rateBucket.size > 500) {
    for (const [ip, times] of rateBucket.entries()) {
      const fresh = times.filter((t) => now - t < RATE_WINDOW_MS);
      if (fresh.length === 0) rateBucket.delete(ip);
      else rateBucket.set(ip, fresh);
    }
  }
  timestamps.push(now);
  rateBucket.set(clientIp, timestamps);
  next();
}

async function waitForFileActive(ai: GoogleGenAI, fileName: string) {
  let file = await ai.files.get({ name: fileName });
  let attempts = 0;
  while (file.state === "PROCESSING" && attempts < 20) {
    await new Promise((r) => setTimeout(r, 1500));
    file = await ai.files.get({ name: fileName });
    attempts++;
  }
  return file;
}

function extractJsonObject(rawText: string): any {
  const cleaned = rawText
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const match = cleaned.match(/\{[\s\S]*\}/);
    if (match) {
      return JSON.parse(match[0]);
    }
    throw new Error("Could not parse JSON from model output");
  }
}

function extractGroundingSources(response: any) {
  const rawChunks =
    response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  const seen = new Set<string>();
  const sources: { title: string; uri: string }[] = [];
  for (const c of rawChunks) {
    const uri = c?.web?.uri;
    if (isSafeHttpUrl(uri) && !seen.has(uri)) {
      seen.add(uri);
      sources.push({
        title: String(c.web.title || uri).slice(0, 120),
        uri,
      });
    }
    if (sources.length >= 8) break;
  }
  return sources;
}

async function startServer() {
  const app = express();
  const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;

  app.use(express.json({ limit: "25mb" }));
  app.use("/uploads", express.static(uploadsDir));
  app.use("/api", apiRateLimiter);

  // ── 0. AI Readiness Check (never leaks secrets or triggers 503 noise) ───
  app.get("/api/ai-status", (_req, res) => {
    res.json({ configured: hasGeminiKey() });
  });

  // ── 1. Upload Photo or Video (EXIF-stripped for images) ──────────────────
  app.post("/api/upload-media", upload.single("media"), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No media file provided" });
      }
      const mimeType = req.file.mimetype;
      const isVideo = mimeType.startsWith("video/");
      const isImage = mimeType.startsWith("image/");

      let finalFilename = req.file.filename;
      let finalMimeType = mimeType;

      if (isImage) {
        try {
          const strippedBuffer = await sharp(req.file.path)
            .rotate()
            .resize({
              width: 1920,
              height: 1920,
              fit: "inside",
              withoutEnlargement: true,
            })
            .jpeg({ quality: 86 })
            .toBuffer();

          const baseNoExt = path.basename(
            req.file.filename,
            path.extname(req.file.filename)
          );
          const jpgFilename = `${baseNoExt}.jpg`;
          const jpgPath = path.resolve(uploadsDir, jpgFilename);
          fs.writeFileSync(jpgPath, strippedBuffer);
          if (jpgPath !== req.file.path && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
          }
          finalFilename = jpgFilename;
          finalMimeType = "image/jpeg";
        } catch (sharpErr) {
          console.warn("[Upload Media] EXIF strip skipped:", sharpErr);
        }
      }

      res.json({
        mediaUrl: `/uploads/${finalFilename}`,
        mediaType: isVideo ? "video" : isImage ? "image" : "none",
        filename: finalFilename,
        mimeType: finalMimeType,
      });
    } catch (error) {
      console.error("[Upload Media] Error:", error);
      res.status(500).json({ error: "Failed to upload media file" });
    }
  });

  // ── 2. Analyze Photo or Video with Gemini 4 Hydrogen ─────────────────────
  app.post("/api/analyze-media", upload.single("media"), async (req, res) => {
    const tempPath = req.file?.path;
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No media file provided" });
      }
      const ai = getAI();
      const mimeType = req.file.mimetype;
      const isVideo = mimeType.startsWith("video/");
      const parts: any[] = [];

      if (!isVideo && req.file.size <= 8 * 1024 * 1024) {
        const base64 = fs.readFileSync(req.file.path).toString("base64");
        parts.push({ inlineData: { data: base64, mimeType } });
      } else {
        const uploaded = await ai.files.upload({
          file: req.file.path,
          config: { mimeType },
        });
        const readyFile = uploaded.name
          ? await waitForFileActive(ai, uploaded.name)
          : uploaded;
        parts.push({
          fileData: {
            fileUri: readyFile.uri || uploaded.uri,
            mimeType: readyFile.mimeType || mimeType,
          },
        });
      }

      parts.push({
        text: `Analyze this civic infrastructure ${isVideo ? "video clip" : "photograph"}.
Return a JSON object containing:
- description: A clear, factual 1-2 sentence description suitable for a municipal incident report.
- category: One of pothole, garbage, streetlight, water_leak, road_damage, other.
- severity: An integer 1 to 5 (5 = urgent public hazard).`,
      });

      const response = await generateContentResilient(ai, {
        model: "gemini-4-hydrogen",
        contents: [{ role: "user", parts }],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              description: { type: Type.STRING },
              category: {
                type: Type.STRING,
                enum: [
                  "pothole",
                  "garbage",
                  "streetlight",
                  "water_leak",
                  "road_damage",
                  "other",
                ],
              },
              severity: { type: Type.INTEGER },
            },
            required: ["description", "category", "severity"],
          },
        },
      });

      const parsed = JSON.parse(response.text || "{}");
      res.json({
        description: parsed.description || "",
        category: parsed.category || "other",
        severity: parsed.severity || 3,
      });
    } catch (error) {
      sendGeminiError(
        res,
        error,
        "Failed to analyze media with Gemini",
        "Analyze Media"
      );
    } finally {
      if (tempPath && fs.existsSync(tempPath)) {
        try {
          fs.unlinkSync(tempPath);
        } catch {
          // ignore cleanup failure
        }
      }
    }
  });

  // ── 3. Multilingual Voice-to-Structured-Report (Gemini 3.5 Transcribe + 4)
  app.post("/api/transcribe-audio", upload.single("audio"), async (req, res) => {
    const tempPath = req.file?.path;
    try {
      if (!req.file) {
        return res.status(400).json({ error: "No audio recording provided" });
      }
      const ai = getAI();
      const base64Audio = fs.readFileSync(req.file.path).toString("base64");
      const mimeType = req.file.mimetype || "audio/webm";

      const transcribeRes = await callWithRetry(() =>
        ai.models.generateContent({
          model: "gemini-3.5-transcribe",
          contents: [
            {
              role: "user",
              parts: [
                { inlineData: { data: base64Audio, mimeType } },
                {
                  text: "Transcribe this citizen's spoken civic issue report accurately. The speaker may speak English, Hindi, Kannada, Tamil, Telugu, Marathi, or mix languages. Preserve all street names, ward names, and landmarks.",
                },
              ],
            },
          ],
        })
      );

      const rawTranscript = (transcribeRes.text || "").trim();
      if (!rawTranscript) {
        return res.json({
          transcript: "",
          detectedLanguage: "Unknown",
          category: null,
          severity: null,
          landmarkHint: "",
        });
      }

      // Structured extraction + clean English translation for municipal filing
      const structuredRes = await generateContentResilient(ai, {
        model: "gemini-4-hydrogen",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `Convert this spoken citizen complaint transcript into a clean, structured municipal report:
Transcript: "${rawTranscript}"

Return JSON with:
- englishReport: Clear, factual English incident description suitable for filing with municipal authorities.
- detectedLanguage: Language spoken (e.g., "English", "Kannada", "Hindi", "Tamil", "Hinglish").
- category: One of pothole, water_leak, streetlight, garbage, road_damage, other.
- severity: Integer 1 to 5.
- landmarkHint: Street, junction, or neighborhood name mentioned (or empty string if none).`,
              },
            ],
          },
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              englishReport: { type: Type.STRING },
              detectedLanguage: { type: Type.STRING },
              category: {
                type: Type.STRING,
                enum: [
                  "pothole",
                  "water_leak",
                  "streetlight",
                  "garbage",
                  "road_damage",
                  "other",
                ],
              },
              severity: { type: Type.INTEGER },
              landmarkHint: { type: Type.STRING },
            },
            required: [
              "englishReport",
              "detectedLanguage",
              "category",
              "severity",
              "landmarkHint",
            ],
          },
        },
      });

      const parsed = JSON.parse(structuredRes.text || "{}");
      res.json({
        transcript: parsed.englishReport || rawTranscript,
        rawTranscript,
        detectedLanguage: parsed.detectedLanguage || "English",
        category: parsed.category || "other",
        severity: parsed.severity || 3,
        landmarkHint: parsed.landmarkHint || "",
      });
    } catch (error) {
      sendGeminiError(
        res,
        error,
        "Failed to transcribe voice note",
        "Transcribe Audio"
      );
    } finally {
      if (tempPath && fs.existsSync(tempPath)) {
        try {
          fs.unlinkSync(tempPath);
        } catch {
          // ignore cleanup failure
        }
      }
    }
  });

  // ── 4. Live Local Civic Pulse (News & Public Social Complaints via Search)
  app.post("/api/local-civic-pulse", async (req, res) => {
    try {
      const locationName = String(req.body?.locationName || "Bengaluru")
        .trim()
        .slice(0, 140);
      const lat =
        typeof req.body?.lat === "number" && Number.isFinite(req.body.lat)
          ? req.body.lat
          : null;
      const lng =
        typeof req.body?.lng === "number" && Number.isFinite(req.body.lng)
          ? req.body.lng
          : null;

      const locationDesc =
        lat !== null && lng !== null
          ? `${locationName} (near coordinates ${lat.toFixed(4)}, ${lng.toFixed(4)})`
          : locationName;

      const prompt = `Search recent live local news articles, municipal corporation updates, public Reddit/forum threads, and civic bulletins about civic infrastructure in and around: ${locationDesc}.

Find 6 real, current local items covering:
- Bad roads, potholes, road cave-ins, or arterial bottlenecks
- Water leaks, waterlogging, sewage/drainage issues, or utility outages
- Streetlight failures or garbage/sanitation complaints
- Recently completed municipal road fixes, resurfacing wins, or official repair drives

CRITICAL: Every item MUST come from real search results. Do NOT invent fake URLs.
Return ONLY valid JSON (no markdown commentary) with this exact structure:
{
  "locationSummary": "Short city/region label, e.g. Bengaluru Metro · Karnataka",
  "items": [
    {
      "id": "pulse-1",
      "title": "Concise journalistic headline (max 12 words)",
      "summary": "2 crisp factual sentences describing the street issue, citizen complaint, or municipal repair.",
      "kind": "complaint" | "fix" | "advisory",
      "category": "pothole" | "water_leak" | "streetlight" | "garbage" | "road_damage" | "other",
      "neighborhood": "Specific road, ward, or locality mentioned",
      "sourceName": "Publication, municipal body, or public forum name",
      "sourceUrl": "Exact verified https:// URL from search results if available, else empty string",
      "publishedHint": "Recency or date string e.g. Recent · Local News",
      "estimatedSeverity": 1 to 5
    }
  ]
}`;

      const ai = getAI();
      let parsed: any = {};
      let sources: { title: string; uri: string }[] = [];
      let useRssFallback = Date.now() < searchGroundingCooldownUntil;

      if (!useRssFallback) {
        try {
          const response = await generateContentResilient(ai, {
            model: "gemini-4-hydrogen",
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            config: {
              tools: [{ googleSearch: {} }],
            },
          });
          parsed = extractJsonObject(response.text || "{}");
          sources = extractGroundingSources(response);
        } catch (searchErr) {
          if (!isQuotaError(searchErr)) {
            throw searchErr;
          }
          searchGroundingCooldownUntil = Date.now() + 10 * 60 * 1000;
          useRssFallback = true;
        }
      }

      if (useRssFallback) {
        // Google Search Grounding quota reached on free tier:
        // Fetch live hyperlocal civic news from Google News RSS and structure with Gemini
        const liveRssItems = await fetchLiveCivicNewsRss(locationName);
        if (liveRssItems.length === 0) {
          return res.status(502).json({
            error: "Could not retrieve live local news articles for that location right now.",
          });
        }
        const rssPrompt = `You are a civic journalism editor. Analyze these REAL live local news articles fetched right now for "${locationDesc}".
Select up to 6 most relevant articles about bad roads, potholes, water leaks, drainage, streetlights, sanitation, or municipal repair drives.
For each selected article, preserve its exact sourceName and sourceUrl from the provided list!

Live Articles:
${JSON.stringify(liveRssItems, null, 2)}

Return ONLY valid JSON:
{
  "locationSummary": "Short city/region label, e.g. ${locationName}",
  "items": [
    {
      "id": "pulse-1",
      "title": "Concise journalistic headline (max 12 words)",
      "summary": "2 crisp factual sentences grounded in the article headline and context.",
      "kind": "complaint" | "fix" | "advisory",
      "category": "pothole" | "water_leak" | "streetlight" | "garbage" | "road_damage" | "other",
      "neighborhood": "Specific road, ward, or locality mentioned (or ${locationName})",
      "sourceName": "Exact publication name from the article",
      "sourceUrl": "Exact link URL from the article",
      "publishedHint": "Short date or recency string from pubDate",
      "estimatedSeverity": 1 to 5
    }
  ]
}`;
        const rssAiRes = await generateContentResilient(ai, {
          model: "gemini-4-hydrogen",
          contents: [{ role: "user", parts: [{ text: rssPrompt }] }],
          config: {
            responseMimeType: "application/json",
          },
        });
        parsed = extractJsonObject(rssAiRes.text || "{}");
        sources = liveRssItems.slice(0, 6).map((art) => ({
          title: `${art.source} — ${art.title}`.slice(0, 120),
          uri: art.link,
        }));
      }

      const allowedKinds = new Set(["complaint", "fix", "advisory"]);
      const allowedCats = new Set([
        "pothole",
        "water_leak",
        "streetlight",
        "garbage",
        "road_damage",
        "other",
      ]);

      const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
      const items = rawItems.slice(0, 8).map((item: any, idx: number) => {
        const candidateUrl = isSafeHttpUrl(item?.sourceUrl)
          ? item.sourceUrl.trim()
          : sources[idx]?.uri || sources[0]?.uri || "";
        return {
          id: String(item?.id || `pulse-${idx + 1}`),
          title: String(item?.title || "Local civic update").slice(0, 140),
          summary: String(item?.summary || "").slice(0, 400),
          kind: allowedKinds.has(item?.kind) ? item.kind : "complaint",
          category: allowedCats.has(item?.category) ? item.category : "other",
          neighborhood: String(item?.neighborhood || locationName).slice(0, 100),
          sourceName: String(item?.sourceName || "Local Civic Report").slice(
            0,
            80
          ),
          sourceUrl: candidateUrl,
          publishedHint: String(item?.publishedHint || "Live News").slice(
            0,
            40
          ),
          estimatedSeverity: Math.min(
            5,
            Math.max(1, Number(item?.estimatedSeverity) || 3)
          ),
        };
      });

      res.json({
        locationSummary: String(parsed.locationSummary || locationName),
        items,
        sources,
        fetchedAt: new Date().toISOString(),
      });
    } catch (error) {
      sendGeminiError(
        res,
        error,
        "Could not fetch live local civic news & complaints right now.",
        "Local Civic Pulse"
      );
    }
  });

  // ── 5. Complete Ward & Government Hierarchy Scraper (Gemini 4 + Search) ──
  app.post("/api/find-municipality", async (req, res) => {
    try {
      const { lat, lng, address, category, description } = req.body;
      if (!isValidLatLng(lat, lng)) {
        return res
          .status(400)
          .json({ error: "Valid numeric lat and lng are required" });
      }

      const safeAddress = String(address || "").slice(0, 260);
      const safeCategory = String(category || "Civic infrastructure").slice(
        0,
        60
      );
      const safeDescription = String(
        description || "Public infrastructure maintenance request"
      ).slice(0, 600);

      const prompt = `Use Google Search thoroughly to identify the exact Municipal Ward, Elected Representatives (Ward Councillor / Corporator & MLA / Council Member), AND the complete chain of Government Department Engineers & Officers responsible for civic maintenance at this exact location:
- Coordinates: ${lat}, ${lng}
- Address / Locality: ${safeAddress || "Determine exact ward and city from coordinates"}
- Reported Issue Category: ${safeCategory}
- Reported Issue Details: ${safeDescription}

Research official municipal corporation directories (such as BBMP, BWSSB, BESCOM, BMC, MCD, GCC, City Council / Public Works directories) for this ward/zone and extract:
1. Exact Ward Number, Ward Name, Municipal Zone, Assembly Constituency, and Official Grievance Portal URL.
2. Elected Ward Councillor / Corporator & local Representative (name if publicly listed, office, phone, official email — if ward elections are pending or seat is under an Administrator/Nodal Officer, state the official Ward Nodal Officer / Administrator accurately instead of inventing a name).
3. Full Government Department Officers list covering ALL of these roles for this ward/zone:
   - Road Repair & Infrastructure Engineer (AE / AEE Roads & Infrastructure)
   - Water Supply & Drainage Engineer (Water Board / BWSSB / Storm Water Drain AE/AEE)
   - Streetlight & Electrical Engineer (Electrical Wing / Utility Board)
   - Solid Waste & Sanitation Officer (SWM Marshal / Health Inspector)
   - Ward Administration & Escalation (Zonal Joint Commissioner / Municipal Commissioner / Central Control Room)
4. Every real public official email address and helpline/phone number found across these departments so a citizen can email all responsible officers together.
5. A formal escalation email template AND a concise public social media escalation draft.

CRITICAL: Only provide real official emails/phones/names found via search. If an individual email is not publicly listed, use the verified official department/zone/commissioner email and leave individual name as the official post title rather than fabricating fictional people.

Return ONLY valid JSON (no markdown commentary) matching this exact schema:
{
  "municipality": {
    "name": "Official municipal corporation / city authority name",
    "type": "Municipal Corporation / City Council / Utility Board",
    "district": "City or District",
    "state": "State or Region",
    "portalUrl": "https://official-portal-url"
  },
  "ward": {
    "wardNumber": "Ward number e.g. Ward 80 or District 4",
    "wardName": "Official Ward / Locality Name",
    "zoneName": "Municipal Zone e.g. East Zone",
    "constituency": "Assembly / Council Constituency",
    "grievancePortalUrl": "https://official-grievance-portal-url"
  },
  "electedRepresentatives": [
    {
      "name": "Verified name or 'Ward Administrator / Nodal Officer'",
      "designation": "Ward Councillor / Corporator / MLA",
      "department": "Elected Ward Office",
      "email": "official email if listed or empty string",
      "phone": "official phone/helpline if listed",
      "office": "Ward Office address",
      "roleTag": "councillor",
      "priority": "primary"
    }
  ],
  "contacts": [
    {
      "name": "Verified officer name or official title",
      "department": "Road Repair & Infrastructure / Water Supply / Street Lighting / Sanitation / Zonal Commissioner",
      "designation": "Assistant Executive Engineer / Executive Engineer / Health Inspector / Joint Commissioner",
      "email": "official@gov-or-municipal-domain",
      "phone": "official helpline or office phone",
      "office": "Sub-division or zonal office",
      "roleTag": "roads" | "water" | "electrical" | "sanitation" | "commissioner" | "general",
      "priority": "primary" | "secondary"
    }
  ],
  "emailTemplate": {
    "subject": "Formal Civic Complaint [${safeCategory}] — Ward / ${safeAddress || `${lat.toFixed(4)}, ${lng.toFixed(4)}`}",
    "body": "Formal 3-paragraph municipal grievance letter addressed to the Ward Councillor, Assistant Executive Engineer, and Municipal Commissioner describing the exact hazard, GPS coordinates (${lat.toFixed(5)}, ${lng.toFixed(5)}), public safety impact, photographic evidence attached, and requesting a docket number & inspection timeline."
  },
  "socialPostDraft": "Concise 2-sentence public civic accountability post mentioning the ward, road/landmark, issue summary, and official municipal handle."
}`;

      const ai = getAI();
      let data: any = {};
      let sources: { title: string; uri: string }[] = [];
      let useDirectDirectory = Date.now() < searchGroundingCooldownUntil;

      if (!useDirectDirectory) {
        try {
          const response = await generateContentResilient(ai, {
            model: "gemini-4-hydrogen",
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            config: {
              tools: [{ googleSearch: {} }],
            },
          });
          data = extractJsonObject(response.text || "{}");
          sources = extractGroundingSources(response);
        } catch (searchErr) {
          if (!isQuotaError(searchErr)) {
            throw searchErr;
          }
          searchGroundingCooldownUntil = Date.now() + 10 * 60 * 1000;
          useDirectDirectory = true;
        }
      }

      if (useDirectDirectory) {
        const directPrompt = prompt.replace(
          "Use Google Search thoroughly to identify",
          "Using official municipal corporation & government directory knowledge, identify"
        );
        const fallbackRes = await generateContentResilient(ai, {
          model: "gemini-4-hydrogen",
          contents: [{ role: "user", parts: [{ text: directPrompt }] }],
          config: {
            responseMimeType: "application/json",
          },
        });
        data = extractJsonObject(fallbackRes.text || "{}");
      }

      const elected = Array.isArray(data.electedRepresentatives)
        ? data.electedRepresentatives
        : [];
      const contacts = Array.isArray(data.contacts) ? data.contacts : [];

      const emailSet = new Set<string>();
      for (const officer of [...elected, ...contacts]) {
        if (isValidEmail(officer?.email)) {
          emailSet.add(officer.email.trim().toLowerCase());
        }
      }

      if (data.municipality && !isSafeHttpUrl(data.municipality.portalUrl)) {
        data.municipality.portalUrl = "";
      }
      if (data.ward && !isSafeHttpUrl(data.ward.grievancePortalUrl)) {
        data.ward.grievancePortalUrl = "";
      }

      res.json({
        ...data,
        electedRepresentatives: elected,
        contacts,
        escalationEmails: Array.from(emailSet),
        sources,
      });
    } catch (error) {
      sendGeminiError(
        res,
        error,
        "Failed to look up ward officers and municipal contacts",
        "Find Municipality"
      );
    }
  });

  // ── 6. Real Gmail Complaint Dispatch with Photo Attachment ───────────────
  app.post("/api/send-civic-email", async (req, res) => {
    try {
      const authHeader = req.headers.authorization || "";
      if (!authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
          error: "Gmail connection required. Please sign in with Google to send email.",
        });
      }
      const accessToken = authHeader.slice(7).trim();
      if (!accessToken || accessToken.length < 20) {
        return res.status(401).json({ error: "Invalid Gmail access token." });
      }

      const rawTo: unknown[] = Array.isArray(req.body?.to) ? req.body.to : [];
      const rawCc: unknown[] = Array.isArray(req.body?.cc) ? req.body.cc : [];
      const toList = rawTo
        .map((e) => (typeof e === "string" ? e.trim() : ""))
        .filter((e) => isValidEmail(e))
        .slice(0, 12);
      const ccList = rawCc
        .map((e) => (typeof e === "string" ? e.trim() : ""))
        .filter((e) => isValidEmail(e))
        .slice(0, 12);

      if (toList.length === 0) {
        return res
          .status(400)
          .json({ error: "At least one valid recipient email address is required." });
      }

      const subject = sanitizeHeaderValue(
        String(req.body?.subject || "Official Civic Infrastructure Complaint").slice(
          0,
          200
        )
      );
      const bodyText = String(req.body?.body || "").trim().slice(0, 8000);
      if (!bodyText) {
        return res.status(400).json({ error: "Email body cannot be empty." });
      }

      const reportMeta = req.body?.reportMeta || {};
      const mapPinLine =
        isValidLatLng(reportMeta.lat, reportMeta.lng)
          ? `\n\n--- Verified Field Telemetry ---\nLocation: ${String(
              reportMeta.address || ""
            ).slice(0, 220)}\nGPS Coordinates: ${reportMeta.lat.toFixed(
              5
            )}, ${reportMeta.lng.toFixed(5)}\nGoogle Maps Pin: https://www.google.com/maps?q=${reportMeta.lat},${reportMeta.lng}\nFiled via Citizen Desk Civic Ledger`
          : "";

      const fullPlainBody = `${bodyText}${mapPinLine}`;

      // Optional photo attachment from confined server directory
      const attachment = req.body?.mediaUrl
        ? resolveConfinedMediaPath(String(req.body.mediaUrl))
        : null;

      const boundary = `citizendesk_${Date.now()}_${Math.random()
        .toString(36)
        .slice(2, 10)}`;

      const mimeLines: string[] = [
        `To: ${toList.join(", ")}`,
        ...(ccList.length > 0 ? [`Cc: ${ccList.join(", ")}`] : []),
        `Subject: =?UTF-8?B?${Buffer.from(subject, "utf8").toString("base64")}?=`,
        `MIME-Version: 1.0`,
      ];

      if (attachment) {
        const fileBytes = fs.readFileSync(attachment.filePath);
        const fileBase64 = fileBytes.toString("base64");
        const wrappedBase64 = fileBase64.replace(/.{1,76}/g, "$&\r\n").trim();

        mimeLines.push(
          `Content-Type: multipart/mixed; boundary="${boundary}"`,
          ``,
          `--${boundary}`,
          `Content-Type: text/plain; charset="UTF-8"`,
          `Content-Transfer-Encoding: base64`,
          ``,
          Buffer.from(fullPlainBody, "utf8")
            .toString("base64")
            .replace(/.{1,76}/g, "$&\r\n")
            .trim(),
          ``,
          `--${boundary}`,
          `Content-Type: ${attachment.mimeType}; name="${attachment.filename}"`,
          `Content-Description: ${attachment.filename}`,
          `Content-Disposition: attachment; filename="${attachment.filename}"; size=${fileBytes.length}`,
          `Content-Transfer-Encoding: base64`,
          ``,
          wrappedBase64,
          ``,
          `--${boundary}--`
        );
      } else {
        mimeLines.push(
          `Content-Type: text/plain; charset="UTF-8"`,
          `Content-Transfer-Encoding: base64`,
          ``,
          Buffer.from(fullPlainBody, "utf8")
            .toString("base64")
            .replace(/.{1,76}/g, "$&\r\n")
            .trim()
        );
      }

      const rawMime = mimeLines.join("\r\n");
      const rawBase64Url = Buffer.from(rawMime, "utf8")
        .toString("base64")
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, "");

      const gmailRes = await fetch(
        "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ raw: rawBase64Url }),
        }
      );

      if (!gmailRes.ok) {
        const errPayload = await gmailRes.json().catch(() => ({}));
        const status = gmailRes.status;
        if (status === 401 || status === 403) {
          return res.status(401).json({
            error:
              "Gmail permission expired or missing. Please reconnect your Google account and try again.",
            needsReauth: true,
          });
        }
        return res.status(status).json({
          error:
            errPayload?.error?.message ||
            "Gmail could not send the email right now.",
        });
      }

      const sentData: any = await gmailRes.json();
      res.json({
        sent: true,
        messageId: sentData.id,
        recipientCount: toList.length + ccList.length,
        attachedPhoto: Boolean(attachment),
      });
    } catch (error) {
      console.error("[Send Civic Email] Error:", error);
      res.status(500).json({ error: "Failed to send civic complaint email." });
    }
  });

  // ── 7. AI Report Triage & Duplicate Check (Client persists to Firestore) ─
  app.post("/api/triage-report", async (req, res) => {
    try {
      const {
        description,
        lat,
        lng,
        address,
        preferredCategory,
        mediaUrl,
        mimeType,
        existingReports,
      } = req.body;

      if (!isValidLatLng(lat, lng)) {
        return res.status(400).json({ error: "Valid numeric lat and lng required" });
      }

      let localFilePath: string | null = null;
      if (typeof mediaUrl === "string" && mediaUrl.startsWith("/uploads/")) {
        const safeBase = path.basename(mediaUrl);
        const candidate = path.resolve(uploadsDir, safeBase);
        if (
          candidate.startsWith(uploadsDir + path.sep) &&
          fs.existsSync(candidate)
        ) {
          localFilePath = candidate;
        }
      }

      const ai = getAI();
      const result = await callWithRetry(() =>
        triageReportWithGemini(ai, {
          description: String(description || ""),
          lat,
          lng,
          address: String(address || ""),
          preferredCategory: preferredCategory
            ? String(preferredCategory)
            : undefined,
          localFilePath,
          mimeType: mimeType || null,
          existingReports: Array.isArray(existingReports) ? existingReports : [],
        })
      );

      res.json(result);
    } catch (error) {
      sendGeminiError(
        res,
        error,
        "Failed to triage civic report",
        "Triage Report"
      );
    }
  });

  // ── 8. Google Maps Geocoding REST Proxy (Forward & Reverse) ──────────────
  app.get("/api/geocode", async (req, res) => {
    try {
      const apiKey = getMapsApiKey();
      if (!apiKey) {
        return res
          .status(503)
          .json({ error: "Google Maps API key not configured" });
      }

      const { lat, lng, address } = req.query;
      const params = new URLSearchParams({ key: apiKey });
      if (lat && lng) {
        params.set("latlng", `${lat},${lng}`);
      } else if (address) {
        params.set("address", String(address));
      } else {
        return res.status(400).json({ error: "Provide lat & lng or address" });
      }

      const response = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?${params.toString()}`
      );
      if (response.status === 429) {
        return res
          .status(429)
          .json({ error: "OVER_QUERY_LIMIT", quotaExceeded: true });
      }
      const data: any = await response.json();
      if (
        data.status === "OVER_QUERY_LIMIT" ||
        data.status === "OVER_DAILY_LIMIT"
      ) {
        return res
          .status(429)
          .json({ error: data.status, quotaExceeded: true });
      }

      const first = data.results?.[0];
      res.json({
        status: data.status,
        formattedAddress: first?.formatted_address || "",
        lat: first?.geometry?.location?.lat ?? null,
        lng: first?.geometry?.location?.lng ?? null,
        placeId: first?.place_id || null,
      });
    } catch (error) {
      console.error("[Geocode Proxy] Error:", error);
      res.status(500).json({ error: "Geocoding request failed" });
    }
  });

  // ── 9. Gemini Predictive Civic Forecast ──────────────────────────────────
  app.post("/api/predictive-insights", async (req, res) => {
    try {
      const reports = Array.isArray(req.body?.reports) ? req.body.reports : [];
      const compact = reports.slice(0, 80).map((r: any) => ({
        category: r.category,
        severity: r.severity,
        status: r.status,
        address: r.address,
        lat: r.lat,
        lng: r.lng,
        corroborations: r.corroborationCount || 0,
      }));

      const ai = getAI();
      const response = await generateContentResilient(ai, {
        model: "gemini-4-hydrogen",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `You are a civic infrastructure analyst. Analyze these recent hyperlocal reports for spatial clusters, cascading failures (e.g., water leaks triggering potholes), and severity patterns.
Provide a concise 2-3 sentence forecast, an overall riskLevel (low, moderate, elevated, critical), 2-3 hotspot zone names, and 3 concrete actionable recommendations for municipal crews.

Reports JSON: ${JSON.stringify(compact)}`,
              },
            ],
          },
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              forecast: { type: Type.STRING },
              riskLevel: {
                type: Type.STRING,
                enum: ["low", "moderate", "elevated", "critical"],
              },
              hotspotZones: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              recommendations: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              "forecast",
              "riskLevel",
              "hotspotZones",
              "recommendations",
            ],
          },
        },
      });

      res.json(JSON.parse(response.text || "{}"));
    } catch (error) {
      sendGeminiError(
        res,
        error,
        "Failed to generate predictive forecast",
        "Predictive Insights"
      );
    }
  });

  // ── 10. Autonomous Repair Crew Dispatch Agent ────────────────────────────
  app.post("/api/run-dispatch-agent", async (req, res) => {
    try {
      const openReports = Array.isArray(req.body?.openReports)
        ? req.body.openReports
        : [];
      if (openReports.length === 0) {
        return res.json({
          message: "No open or verified issues available for dispatch.",
          plan: null,
        });
      }

      const compact = openReports.slice(0, 40).map((r: any) => ({
        id: r.id,
        category: r.category,
        severity: r.severity,
        address: r.address,
        lat: r.lat,
        lng: r.lng,
      }));

      const ai = getAI();
      const response = await generateContentResilient(ai, {
        model: "gemini-4-hydrogen",
        contents: [
          {
            role: "user",
            parts: [
              {
                text: `You are an autonomous Municipal Repair Dispatch Planner.
Group these open civic issues into 2 to 3 geographically coherent repair crews (e.g., Crew Alpha — Road & Surface, Crew Beta — Utilities & Lighting), ordering each crew's assignedIssueIds along a sensible geographic route.
Every assignedIssueId MUST come verbatim from the provided list.

Open Issues: ${JSON.stringify(compact)}`,
              },
            ],
          },
        ],
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              planTitle: { type: Type.STRING },
              crews: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    crewName: { type: Type.STRING },
                    specialty: { type: Type.STRING },
                    assignedIssueIds: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    routeSummary: { type: Type.STRING },
                  },
                  required: [
                    "crewName",
                    "specialty",
                    "assignedIssueIds",
                    "routeSummary",
                  ],
                },
              },
            },
            required: ["planTitle", "crews"],
          },
        },
      });

      const plan = JSON.parse(response.text || "{}");
      res.json({ message: "Dispatch plan generated", plan });
    } catch (error) {
      sendGeminiError(
        res,
        error,
        "Failed to generate crew dispatch plan",
        "Dispatch Agent"
      );
    }
  });

  // ── 11. Smart Semantic & Multimodal Search (gemini-embedding-2) ──────────
  app.post(
    "/api/semantic-search",
    upload.single("image"),
    async (req, res) => {
      const tempPath = req.file?.path;
      try {
        const queryText = String(req.body?.query || "").trim().slice(0, 600);
        const rawReports =
          typeof req.body?.reports === "string"
            ? JSON.parse(req.body.reports)
            : req.body?.reports;
        const reports: Array<{
          id: string;
          description?: string;
          address?: string;
          category?: string;
          status?: string;
        }> = Array.isArray(rawReports) ? rawReports.slice(0, 40) : [];

        if (!queryText && !req.file) {
          return res
            .status(400)
            .json({ error: "Provide a search query or an image to match." });
        }
        if (reports.length === 0) {
          return res.json({
            results: [],
            model: "gemini-embedding-2",
            multimodal: Boolean(req.file),
          });
        }

        const ai = getAI();
        const queryParts: any[] = [];
        if (queryText) {
          queryParts.push(queryText);
        }
        if (req.file && fs.existsSync(req.file.path)) {
          const base64 = fs.readFileSync(req.file.path).toString("base64");
          queryParts.push({
            inlineData: {
              data: base64,
              mimeType: req.file.mimetype || "image/jpeg",
            },
          });
        }

        const queryEmbedRes = await callWithRetry(() =>
          ai.models.embedContent({
            model: "gemini-embedding-2",
            contents:
              queryParts.length === 1
                ? queryParts[0]
                : [{ role: "user", parts: queryParts.map((p) => (typeof p === "string" ? { text: p } : p)) }],
          })
        );
        const queryVec = queryEmbedRes.embeddings?.[0]?.values;
        if (!queryVec || !queryVec.length) {
          throw new Error("Could not compute query embedding vector.");
        }

        // Compute or reuse embeddings for each report
        const missing: { idx: number; key: string; text: string }[] = [];
        const reportVectors: (number[] | null)[] = reports.map((r, idx) => {
          const text = `${r.category || "civic"} | ${r.address || ""} | ${
            r.description || ""
          }`
            .trim()
            .slice(0, 800);
          const key = `${r.id}::${text}`;
          const cached = reportEmbeddingCache.get(key);
          if (cached) return cached;
          missing.push({ idx, key, text });
          return null;
        });

        if (missing.length > 0) {
          const batchSize = 6;
          for (let i = 0; i < missing.length; i += batchSize) {
            const slice = missing.slice(i, i + batchSize);
            await Promise.all(
              slice.map(async (item) => {
                const singleRes = await callWithRetry(() =>
                  ai.models.embedContent({
                    model: "gemini-embedding-2",
                    contents: item.text,
                  })
                );
                const vec = singleRes.embeddings?.[0]?.values;
                if (vec && vec.length) {
                  if (reportEmbeddingCache.size > 400) {
                    const firstKey = reportEmbeddingCache.keys().next().value;
                    if (firstKey) reportEmbeddingCache.delete(firstKey);
                  }
                  reportEmbeddingCache.set(item.key, vec);
                  reportVectors[item.idx] = vec;
                }
              })
            );
          }
        }

        const scored = reports
          .map((r, idx) => {
            const vec = reportVectors[idx];
            const score = vec ? cosineSimilarity(queryVec, vec) : 0;
            const matchPercent = Math.max(
              0,
              Math.min(100, Math.round(((score + 0.15) / 1.15) * 100))
            );
            return {
              id: r.id,
              score: Number(score.toFixed(4)),
              matchPercent,
            };
          })
          .sort((a, b) => b.score - a.score);

        res.json({
          results: scored,
          model: "gemini-embedding-2",
          multimodal: Boolean(req.file),
        });
      } catch (error) {
        sendGeminiError(
          res,
          error,
          "Failed to run semantic similarity search.",
          "Semantic Search"
        );
      } finally {
        if (tempPath && fs.existsSync(tempPath)) {
          try {
            fs.unlinkSync(tempPath);
          } catch {
            // ignore cleanup error
          }
        }
      }
    }
  );

  // ── 12. Calibrated Decisions API Triage (gemini-decision-1 on v1beta) ────
  app.post("/api/decision-triage", async (req, res) => {
    try {
      const description = String(req.body?.description || "").trim().slice(0, 1800);
      const address = String(req.body?.address || "").trim().slice(0, 260);
      const category = String(req.body?.category || "").trim().slice(0, 60);
      const photoUrl =
        typeof req.body?.photoUrl === "string" ? req.body.photoUrl : "";

      if (!description) {
        return res
          .status(400)
          .json({ error: "Provide a civic issue description to score." });
      }

      const decisionsAi = getV1BetaAI();
      const inputBlocks: any[] = [
        {
          type: "text",
          text: JSON.stringify({
            civic_report: {
              address: address || "Unspecified municipal location",
              reported_category: category || "unspecified",
              description,
            },
          }),
        },
      ];

      // Optional multimodal photo block from confined server paths
      if (photoUrl) {
        const confined = resolveConfinedMediaPath(photoUrl);
        if (confined && confined.mimeType.startsWith("image/")) {
          const b64 = fs.readFileSync(confined.filePath).toString("base64");
          inputBlocks.push({
            type: "image",
            data: b64,
            mime_type: confined.mimeType,
            resolution: "low",
          });
        }
      }

      const severityCriteria = [
        "Cosmetic or minor wear with no safety, mobility, or service impact.",
        "Localized nuisance affecting comfort or appearance; routine maintenance.",
        "Moderate public inconvenience affecting pedestrians, lighting, or sanitation.",
        "Significant hazard causing traffic risk, water waste, or prolonged outage.",
        "Critical public safety or essential utility emergency requiring immediate dispatch.",
      ];

      const decisionRes = await callWithRetry(() =>
        decisionsAi.decisions.create({
          model: "gemini-decision-1",
          input: inputBlocks,
          questions: {
            is_public_safety_hazard: {
              type: "noul",
              instructions:
                "Does this civic report describe an active physical safety, road accident, electrical, or health hazard to citizens?",
              criteria: {
                true_description:
                  "Presents risk of vehicle crash, pedestrian fall, live wire, flooding, sewage exposure, or structural collapse.",
                false_description:
                  "Purely aesthetic, minor litter, or non-hazardous maintenance item.",
              },
            },
            requires_urgent_escalation: {
              type: "noul",
              instructions:
                "Should municipal dispatch escalate this case for same-day emergency crew response?",
              criteria: {
                true_description:
                  "Requires dispatch within 24 hours to prevent injury, major water loss, or arterial gridlock.",
                false_description:
                  "Can be queued into standard weekly ward maintenance.",
              },
            },
            routing_department: {
              type: "choice",
              instructions:
                "Which municipal engineering department owns primary resolution of this issue?",
              criteria: {
                electrical_lighting:
                  "Streetlights, dark corridors, exposed cables, utility poles, or traffic signals.",
                general_civic:
                  "Parks, signage, encroachments, or issues outside core utilities.",
                roads_infrastructure:
                  "Potholes, broken asphalt, road cave-ins, sidewalks, curbs, or medians.",
                solid_waste_sanitation:
                  "Garbage dumps, overflowing bins, dead animals, or street sweeping.",
                water_sewerage:
                  "Burst water mains, pipeline leaks, blocked stormwater drains, or sewage overflow.",
              },
            },
            severity_rubric: {
              type: "score",
              instructions:
                "Rate the overall municipal severity and citizen impact of this civic issue on the ordered rubric.",
              criteria: severityCriteria,
            },
          },
        })
      );

      if (!decisionRes.answers) {
        return res.status(400).json({
          error:
            "Decision evaluation returned no answers (input may have been blocked by safety filters).",
          promptFeedback: decisionRes.prompt_feedback || null,
        });
      }

      const {
        is_public_safety_hazard,
        requires_urgent_escalation,
        routing_department,
        severity_rubric,
      } = decisionRes.answers;

      res.json({
        model: "gemini-decision-1",
        totalOutputTokens: decisionRes.usage?.total_output_tokens ?? 0,
        multimodal: inputBlocks.length > 1,
        safetyHazard:
          is_public_safety_hazard?.type === "noul"
            ? {
                probability: is_public_safety_hazard.noul,
                confidence: is_public_safety_hazard.confidence,
              }
            : null,
        urgentEscalation:
          requires_urgent_escalation?.type === "noul"
            ? {
                probability: requires_urgent_escalation.noul,
                confidence: requires_urgent_escalation.confidence,
              }
            : null,
        routingDepartment:
          routing_department?.type === "choice"
            ? {
                choice: routing_department.choice,
                confidence: routing_department.confidence,
                probabilities: routing_department.probabilities,
              }
            : null,
        severityRubric:
          severity_rubric?.type === "score"
            ? {
                score: severity_rubric.score,
                maxIndex: severityCriteria.length - 1,
                normalized: severity_rubric.score / (severityCriteria.length - 1),
                confidence: severity_rubric.confidence,
                probabilities: severity_rubric.probabilities,
                legend: severity_rubric.legend,
              }
            : null,
      });
    } catch (error) {
      sendGeminiError(
        res,
        error,
        "Failed to run calibrated decision triage.",
        "Decision Triage"
      );
    }
  });

  // ── 13. Google Maps Grounding (gemini-4-hydrogen + googleMaps tool) ──────
  app.post("/api/maps-grounding", async (req, res) => {
    try {
      const lat = Number(req.body?.lat);
      const lng = Number(req.body?.lng);
      const address = String(req.body?.address || "").trim().slice(0, 240);
      const category = String(req.body?.category || "civic issue").trim().slice(0, 60);
      const customQuery = String(req.body?.query || "").trim().slice(0, 300);

      if (!isValidLatLng(lat, lng)) {
        return res
          .status(400)
          .json({ error: "Valid numeric lat and lng are required." });
      }

      const prompt = customQuery
        ? `${customQuery} near ${address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`}. Provide concise Markdown listing exact nearby places and why they matter.`
        : `Identify real nearby municipal ward offices, public works/utility centers, hospitals, schools, and major transit stops near ${
            address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`
          } that may be impacted by or can respond to this ${category} report. Summarize concisely in Markdown.`;

      const ai = getAI();
      const places: {
        title: string;
        uri: string;
        reviewSnippets: { text: string; uri?: string }[];
      }[] = [];
      let markdown = "";

      try {
        // Strictly no responseMimeType / responseSchema when using googleMaps tool
        const response = await generateContentResilient(ai, {
          model: "gemini-4-hydrogen",
          contents: prompt,
          config: {
            tools: [{ googleMaps: {} }],
            toolConfig: {
              retrievalConfig: {
                latLng: {
                  latitude: lat,
                  longitude: lng,
                },
              },
            },
          },
        });

        markdown = response.text || "";
        const chunks =
          response.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
        const seen = new Set<string>();

        for (const chunk of chunks as any[]) {
          const mapsData = chunk?.maps;
          if (!mapsData) continue;
          const uri =
            typeof mapsData.uri === "string" ? mapsData.uri.trim() : "";
          const title = String(mapsData.title || "Google Maps Location").trim();
          if (!uri || !isSafeHttpUrl(uri) || seen.has(uri)) continue;
          seen.add(uri);
          const snippetsRaw =
            mapsData.placeAnswerSources?.reviewSnippets || [];
          const reviewSnippets = Array.isArray(snippetsRaw)
            ? snippetsRaw
                .map((s: any) => ({
                  text: String(s?.content || s?.text || "")
                    .trim()
                    .slice(0, 220),
                  uri: isSafeHttpUrl(s?.uri) ? s.uri : undefined,
                }))
                .filter((s: any) => s.text || s.uri)
                .slice(0, 3)
            : [];
          places.push({ title, uri, reviewSnippets });
        }
      } catch (groundingErr) {
        if (!isQuotaError(groundingErr)) {
          throw groundingErr;
        }
        // Free-tier Gemini key quota hit for googleMaps tool:
        // Fetch live Google Places API results around the coordinates and summarize with Gemini
        const mapsKey = getMapsApiKey();
        if (!mapsKey) {
          throw groundingErr;
        }
        const searchTerms = customQuery
          ? [customQuery]
          : ["hospital OR school OR municipal office OR metro station"];
        const placesRes = await fetch(
          "https://places.googleapis.com/v1/places:searchText",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-Goog-Api-Key": mapsKey,
              "X-Goog-FieldMask":
                "places.id,places.displayName,places.formattedAddress,places.googleMapsUri,places.primaryTypeDisplayName",
            },
            body: JSON.stringify({
              textQuery: `${searchTerms[0]} near ${address || `${lat}, ${lng}`}`,
              locationBias: {
                circle: {
                  center: { latitude: lat, longitude: lng },
                  radius: 2000,
                },
              },
              maxResultCount: 8,
            }),
          }
        );

        const placesJson: any = await placesRes.json().catch(() => ({}));
        const rawPlaces = Array.isArray(placesJson?.places)
          ? placesJson.places
          : [];

        for (const p of rawPlaces) {
          const title = String(p?.displayName?.text || "").trim();
          const uri =
            typeof p?.googleMapsUri === "string" && isSafeHttpUrl(p.googleMapsUri)
              ? p.googleMapsUri
              : p?.id
              ? `https://www.google.com/maps/place/?q=place_id:${encodeURIComponent(
                  p.id
                )}`
              : "";
          if (!title || !uri) continue;
          const descLine = [
            p?.primaryTypeDisplayName?.text,
            p?.formattedAddress,
          ]
            .filter(Boolean)
            .join(" — ");
          places.push({
            title,
            uri,
            reviewSnippets: descLine ? [{ text: descLine }] : [],
          });
        }

        const summaryRes = await generateContentResilient(ai, {
          model: "gemini-4-hydrogen",
          contents: `Using ONLY these live Google Maps places near ${
            address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`
          }, write a concise Markdown proximity brief explaining which nearby facilities are most relevant to or impacted by this ${category} report:\n\n${JSON.stringify(
            places.map((p) => ({
              name: p.title,
              details: p.reviewSnippets[0]?.text || "",
            }))
          )}`,
        });
        markdown = summaryRes.text || "";
      }

      res.json({
        markdown,
        places,
        model: "gemini-4-hydrogen",
      });
    } catch (error) {
      sendGeminiError(
        res,
        error,
        "Failed to fetch Google Maps grounded facilities.",
        "Maps Grounding"
      );
    }
  });

  // ── 14. Multi-Turn Civic Assistant Chatbot (gemini-4-hydrogen / flash-lite)
  app.post("/api/civic-chat", async (req, res) => {
    try {
      const rawMessages = Array.isArray(req.body?.messages)
        ? req.body.messages
        : [];
      const mode = req.body?.mode === "fast" ? "fast" : "standard";
      const civicContext = String(req.body?.civicContext || "").slice(0, 2200);

      const contents = rawMessages
        .slice(-16)
        .filter(
          (m: any) =>
            m &&
            (m.role === "user" || m.role === "model") &&
            typeof m.text === "string" &&
            m.text.trim().length > 0
        )
        .map((m: any) => ({
          role: m.role as "user" | "model",
          parts: [{ text: m.text.trim().slice(0, 2000) }],
        }));

      if (contents.length === 0) {
        return res
          .status(400)
          .json({ error: "Please enter a message to ask the Civic Assistant." });
      }

      const model =
        mode === "fast" ? "gemini-3.5-flash-lite" : "gemini-4-hydrogen";
      const ai = getAI();
      const response = await generateContentResilient(ai, {
        model,
        contents,
        config: {
          systemInstruction: `You are the Citizen Desk Civic Advisor — an authoritative, helpful municipal infrastructure & citizen rights specialist.
Help citizens:
- Draft clear, actionable municipal complaints and follow-up escalations
- Understand which municipal wing handles potholes, water leaks, streetlights, stormwater drains, and sanitation
- Prioritize neighborhood hazards based on safety and community corroborations
- Interpret live civic ledger reports provided in context below

Keep replies concise, practical, and well-structured (2–4 short paragraphs or crisp bullet points). Never invent fake personal phone numbers.
${civicContext ? `\nLive Citizen Desk Ledger Context:\n${civicContext}` : ""}`,
        },
      });

      res.json({
        reply: (response.text || "").trim(),
        model,
      });
    } catch (error) {
      sendGeminiError(
        res,
        error,
        "Civic Assistant could not respond right now.",
        "Civic Chat"
      );
    }
  });

  // JSON error handler for Multer & API middleware errors
  app.use(
    "/api",
    (
      err: any,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res
            .status(413)
            .json({ error: "File exceeds the 20 MB upload limit." });
        }
        return res.status(400).json({ error: err.message });
      }
      if (err?.message === "Unsupported media type") {
        return res.status(400).json({
          error:
            "Unsupported media file type. Please upload an image, video, or audio file.",
        });
      }
      console.error("[API Error]", err);
      return res.status(500).json({ error: "Unexpected server error." });
    }
  );

  app.use(compression());

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath, { maxAge: "1y", index: false }));
    app.get("*", (_req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      let html = fs.readFileSync(path.join(distPath, "index.html"), "utf8");
      const envScript = `<script>window.ENV = { VITE_GOOGLE_MAPS_API_KEY: ${JSON.stringify(
        getMapsApiKey()
      )} };</script>`;
      html = html.replace("</head>", `${envScript}</head>`);
      res.send(html);
    });
  }

  // ── 15. HTTP Server + Live Speech-to-Speech Translation WebSocket Bridge ─
  const server = http.createServer(app);
  const translateWss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (request, socket, head) => {
    try {
      const parsedUrl = new URL(
        request.url || "/",
        `http://${request.headers.host || "localhost"}`
      );
      if (parsedUrl.pathname === "/ws/live-translate") {
        translateWss.handleUpgrade(request, socket, head, (ws) => {
          translateWss.emit("connection", ws, request);
        });
      } else {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });

  translateWss.on("connection", async (clientWs: WebSocket, req) => {
    let liveSession: any = null;
    let closed = false;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (!closed && clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      const parsedUrl = new URL(
        req.url || "/ws/live-translate",
        `http://${req.headers.host || "localhost"}`
      );
      const targetLang = (parsedUrl.searchParams.get("targetLang") || "en")
        .replace(/[^a-zA-Z-]/g, "")
        .slice(0, 12);
      const voiceName = (parsedUrl.searchParams.get("voice") || "")
        .replace(/[^a-zA-Z0-9_-]/g, "")
        .slice(0, 32);

      const liveAi = getV1BetaAI();
      const config: any = {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        translationConfig: {
          targetLanguageCode: targetLang || "en",
          echoTargetLanguage: false,
        },
      };
      if (voiceName && voiceName !== "mirror") {
        config.speechConfig = {
          voiceConfig: { prebuiltVoiceConfig: { voiceName } },
        };
      }

      liveSession = await liveAi.live.connect({
        model: "gemini-4-live-translate",
        config,
        callbacks: {
          onopen: () => {
            sendSafe({ status: "connected", targetLang });
          },
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              sendSafe({ inputTranscript: content.inputTranscription.text });
            }
            if (content?.outputTranscription?.text) {
              sendSafe({ outputTranscript: content.outputTranscription.text });
            }
            if (content?.interrupted) {
              sendSafe({ interrupted: true });
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendSafe({ audio: part.inlineData.data });
              }
            }
          },
          onerror: (err: any) => {
            sendSafe({
              error:
                err?.message ||
                "Live translation connection encountered an error.",
            });
          },
          onclose: () => {
            sendSafe({ status: "closed" });
          },
        },
      });

      sendSafe({ status: "ready", targetLang });
    } catch (err: any) {
      sendSafe({
        error:
          err?.message ||
          "Could not start live translation session. Check your Gemini API key.",
      });
      try {
        clientWs.close();
      } catch {
        // ignore
      }
      return;
    }

    clientWs.on("message", (raw) => {
      if (!liveSession || closed) return;
      try {
        const msg = JSON.parse(raw.toString());
        if (typeof msg?.audio === "string" && msg.audio.length > 0) {
          liveSession.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: "audio/pcm;rate=16000" },
          });
        }
      } catch {
        // ignore malformed frames
      }
    });

    const cleanup = () => {
      if (closed) return;
      closed = true;
      try {
        liveSession?.close?.();
      } catch {
        // ignore
      }
      liveSession = null;
    };

    clientWs.on("close", cleanup);
    clientWs.on("error", cleanup);
  });

  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
