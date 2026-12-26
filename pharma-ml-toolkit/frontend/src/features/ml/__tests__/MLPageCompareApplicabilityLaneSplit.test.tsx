import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("MLPage compare applicability lane split", () => {
  it("moves the compare and applicability-domain stages into a focused module", () => {
    const page = readFileSync("src/features/ml/MLPage.tsx", "utf8");
    const source = readFileSync(
      "src/features/ml/CompareApplicabilityLane.tsx",
      "utf8",
    );
    expect(source).toContain("export function CompareStage");
    expect(source).toContain("export function ApplicabilityDomainStage");
    expect(page).toContain("CompareStage");
    expect(page).toContain("ApplicabilityDomainStage");
    expect(page).toContain('} from "@/features/ml/CompareApplicabilityLane";');
    expect(page).toContain('stage === "compare" && (');
    expect(page).toContain('stage === "applicability-domain" && (');
  });
});