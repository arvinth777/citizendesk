import { describe, it, expect, vi } from "vitest";
import {
  triageReportWithGemini,
  findNearbyDuplicate,
  calculatePriorityScore,
} from "./reportProcessor";

describe("reportProcessor", () => {
  it("detects a duplicate open report within 150m in the same category", () => {
    const dupId = findNearbyDuplicate(12.9716, 77.5946, "pothole", [
      {
        id: "rep-1",
        category: "pothole",
        status: "open",
        lat: 12.9718,
        lng: 77.5947,
      },
    ]);
    expect(dupId).toBe("rep-1");
  });

  it("triages a new standalone report with Gemini structured output", async () => {
    const mockAi: any = {
      models: {
        generateContent: vi.fn().mockResolvedValue({
          text: JSON.stringify({
            category: "water_leak",
            severity: 5,
            summary: "Burst water main flooding the junction.",
            escalationSummary:
              "Immediate BWSSB valve crew dispatch required at Indiranagar 100ft Road.",
          }),
        }),
      },
    };

    const result = await triageReportWithGemini(mockAi, {
      description: "Water gushing out of broken main pipe",
      lat: 12.9784,
      lng: 77.6408,
      address: "Indiranagar 100ft Road",
      existingReports: [],
    });

    expect(result.category).toBe("water_leak");
    expect(result.severity).toBe(5);
    expect(result.isDuplicate).toBe(false);
    expect(result.priorityScore).toBe(calculatePriorityScore(5, 0, "water_leak"));
  });
});
