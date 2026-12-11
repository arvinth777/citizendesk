import { GoogleGenAI, Type } from "@google/genai";
import fs from "fs";

export type CivicCategory =
  | "pothole"
  | "garbage"
  | "streetlight"
  | "water_leak"
  | "road_damage"
  | "other";

export interface ExistingReportRef {
  id: string;
  category: string;
  status: string;
  lat: number;
  lng: number;
  corroborationCount?: number;
}

export interface TriageResult {
  category: CivicCategory;
  severity: number;
  summary: string;
  priorityScore: number;
  escalationSummary: string;
  isDuplicate: boolean;
  duplicateId: string | null;
}

const VALID_CATEGORIES: CivicCategory[] = [
  "pothole",
  "garbage",
  "streetlight",
  "water_leak",
  "road_damage",
  "other",
];

// Haversine formula to calculate distance in meters
export function getDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371e3;
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const dPhi = ((lat2 - lat1) * Math.PI) / 180;
  const dLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
    Math.cos(phi1) *
      Math.cos(phi2) *
      Math.sin(dLambda / 2) *
      Math.sin(dLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

export function normalizeCategory(raw?: string): CivicCategory {
  if (!raw) return "other";
  const lower = raw.toLowerCase().trim();
  if (VALID_CATEGORIES.includes(lower as CivicCategory)) {
    return lower as CivicCategory;
  }
  if (lower.includes("pothole")) return "pothole";
  if (lower.includes("water") || lower.includes("leak") || lower.includes("pipe"))
    return "water_leak";
  if (lower.includes("light") || lower.includes("lamp") || lower.includes("pole"))
    return "streetlight";
  if (lower.includes("garbage") || lower.includes("waste") || lower.includes("sanitation") || lower.includes("trash"))
    return "garbage";
  if (lower.includes("road") || lower.includes("asphalt") || lower.includes("pavement") || lower.includes("infrastructure"))
    return "road_damage";
  return "other";
}

export function findNearbyDuplicate(
  lat: number,
  lng: number,
  category: CivicCategory,
  existingReports: ExistingReportRef[],
  radiusMeters = 150
): string | null {
  for (const report of existingReports) {
    if (!report || !report.id) continue;
    if (report.status !== "open" && report.status !== "verified") continue;
    if (normalizeCategory(report.category) !== category) continue;
    if (
      typeof report.lat !== "number" ||
      typeof report.lng !== "number" ||
      Number.isNaN(report.lat) ||
      Number.isNaN(report.lng)
    ) {
      continue;
    }
    const dist = getDistanceMeters(lat, lng, report.lat, report.lng);
    if (dist <= radiusMeters) {
      return report.id;
    }
  }
  return null;
}

export function calculatePriorityScore(
  severity: number,
  corroborationCount = 0,
  category: CivicCategory = "other"
): number {
  const clampedSeverity = Math.max(1, Math.min(5, Math.round(severity)));
  const categoryBoost =
    category === "water_leak" || category === "pothole"
      ? 12
      : category === "streetlight" || category === "garbage"
      ? 8
      : 4;
  return Math.min(
    100,
    clampedSeverity * 16 + categoryBoost + Math.min(20, corroborationCount * 3)
  );
}

export async function triageReportWithGemini(
  ai: GoogleGenAI,
  payload: {
    description: string;
    lat: number;
    lng: number;
    address?: string;
    preferredCategory?: string;
    localFilePath?: string | null;
    mimeType?: string | null;
    existingReports?: ExistingReportRef[];
  }
): Promise<TriageResult> {
  const {
    description,
    lat,
    lng,
    address,
    preferredCategory,
    localFilePath,
    mimeType,
    existingReports = [],
  } = payload;

  const parts: any[] = [
    {
      text: `You are a municipal civic infrastructure triage specialist.
Analyze this citizen report and return structured triage metadata.

Location: ${address || `${lat.toFixed(5)}, ${lng.toFixed(5)}`} (lat=${lat}, lng=${lng})
Citizen Description: "${description || "Civic issue reported via visual evidence."}"
User-suggested category (optional): "${preferredCategory || "auto"}"

Classify into exactly one category from: pothole, garbage, streetlight, water_leak, road_damage, other.
Rate severity from 1 (minor aesthetic issue) to 5 (immediate public safety or utility hazard).
Provide a crisp 1-sentence summary and a formal 2-sentence municipal escalation brief.`,
    },
  ];

  if (localFilePath && mimeType && fs.existsSync(localFilePath)) {
    const stat = fs.statSync(localFilePath);
    if (mimeType.startsWith("image/") && stat.size <= 8 * 1024 * 1024) {
      const base64Data = fs.readFileSync(localFilePath).toString("base64");
      parts.push({ inlineData: { data: base64Data, mimeType } });
    } else if (
      (mimeType.startsWith("video/") || mimeType.startsWith("image/")) &&
      stat.size <= 20 * 1024 * 1024
    ) {
      const uploadResult = await ai.files.upload({
        file: localFilePath,
        config: { mimeType },
      });
      parts.push({
        fileData: { fileUri: uploadResult.uri, mimeType: uploadResult.mimeType },
      });
    }
  }

  let parsed: {
    category?: string;
    severity?: number;
    summary?: string;
    escalationSummary?: string;
  } = {};

  const triageConfig = {
    responseMimeType: "application/json",
    responseSchema: {
      type: Type.OBJECT,
      properties: {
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
        severity: {
          type: Type.INTEGER,
          description: "Severity rating from 1 to 5",
        },
        summary: {
          type: Type.STRING,
          description: "Concise 1-sentence summary of the civic issue",
        },
        escalationSummary: {
          type: Type.STRING,
          description:
            "Formal 2-sentence brief suitable for routing to municipal engineers",
        },
      },
      required: ["category", "severity", "summary", "escalationSummary"],
    },
  };

  let response;
  try {
    response = await ai.models.generateContent({
      model: "gemini-4-hydrogen",
      contents: [{ role: "user", parts }],
      config: triageConfig,
    });
  } catch (err: any) {
    const status = Number(err?.status || err?.statusCode) || 0;
    if (status === 503 || status === 500) {
      response = await ai.models.generateContent({
        model: "gemini-3.5-flash-lite",
        contents: [{ role: "user", parts }],
        config: triageConfig,
      });
    } else {
      throw err;
    }
  }
  parsed = JSON.parse(response.text || "{}");

  const category = normalizeCategory(
    parsed.category || preferredCategory || description
  );
  const severity = Math.max(
    1,
    Math.min(5, Math.round(Number(parsed.severity) || 3))
  );
  const summary =
    parsed.summary?.trim() ||
    description.slice(0, 140) ||
    `Reported ${category.replace("_", " ")} issue`;
  const escalationSummary =
    parsed.escalationSummary?.trim() ||
    `Formal escalation for ${category.replace("_", " ")} at ${
      address || `${lat.toFixed(4)}, ${lng.toFixed(4)}`
    }. Field inspection and corrective maintenance requested at priority level ${severity}/5.`;

  const duplicateId = findNearbyDuplicate(lat, lng, category, existingReports);
  const priorityScore = calculatePriorityScore(severity, 0, category);

  return {
    category,
    severity,
    summary,
    priorityScore,
    escalationSummary,
    isDuplicate: Boolean(duplicateId),
    duplicateId,
  };
}
