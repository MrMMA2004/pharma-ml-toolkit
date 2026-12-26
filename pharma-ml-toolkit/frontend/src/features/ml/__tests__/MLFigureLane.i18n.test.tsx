import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { en } from "@/services/i18n";

describe("ML figure lane title", () => {
  it("centralizes the extended evaluation lane title and description in i18n", () => {
    expect(en.figureFamilyLane.lanes.mlExtendedEvaluation.title).toBe(
      "Extended evaluation figures",
    );
    const source =
      readFileSync("src/features/ml/MLPage.tsx", "utf8") +
      "\n" +
      readFileSync("src/features/ml/TrainEvaluateLane.tsx", "utf8");
    expect(source).toContain("t.figureFamilyLane.lanes.mlExtendedEvaluation.title");
    expect(source).toContain(
      "t.figureFamilyLane.lanes.mlExtendedEvaluation.description",
    );
  });
});