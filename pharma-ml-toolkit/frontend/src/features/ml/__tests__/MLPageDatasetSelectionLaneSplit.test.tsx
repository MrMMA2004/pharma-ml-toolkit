import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("MLPage dataset selection split", () => {
  it("moves the select-dataset and target-features stages into a focused module", () => {
    const page = readFileSync("src/features/ml/MLPage.tsx", "utf8");
    const source = readFileSync(
      "src/features/ml/DatasetSelectionLane.tsx",
      "utf8",
    );
    expect(source).toContain("export function DatasetSelectionStage");
    expect(source).toContain("export function TargetFeaturesStage");
    expect(page).toContain("DatasetSelectionStage");
    expect(page).toContain("TargetFeaturesStage");
    expect(page).toContain('} from "@/features/ml/DatasetSelectionLane";');
    expect(page).toContain('stage === "select-dataset" && (');
    expect(page).toContain('stage === "target-features" && (');
  });
});
