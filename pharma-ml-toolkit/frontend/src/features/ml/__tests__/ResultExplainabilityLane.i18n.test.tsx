import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { en } from "@/services/i18n";

describe("SHAP explainability lane title", () => {
  it("centralizes the extended SHAP lane title and description in i18n", () => {
    expect(en.figureFamilyLane.lanes.shapExtended.title).toBe(
      "Extended SHAP & importance panels",
    );
    expect(en.figureFamilyLane.lanes.shapExtended.description).toBe(
      "POST /api/v1/ml/figure over this model's registered training dataset — waterfall/force use the same bounded max_rows sample; dependence uses the top-ranked feature.",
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
