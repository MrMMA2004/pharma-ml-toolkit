import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { en } from "@/services/i18n";

describe("SHAP explainability figure lane", () => {
  it("centralizes the extended SHAP lane title and description in i18n", () => {
    expect(en.figureFamilyLane.lanes.shapExtended.title).toBe(
      "Extended SHAP & importance panels",
    );
    const source = readFileSync(
      "src/features/ml/ResultExplainabilityLane.tsx",
      "utf8",
    );
    expect(source).toContain("t.figureFamilyLane.lanes.shapExtended.title");
    expect(source).toContain(
      "t.figureFamilyLane.lanes.shapExtended.description",
    );
  });
});
