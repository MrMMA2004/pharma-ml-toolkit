import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("MLPage preprocess split lane split", () => {
  it("moves the preprocess and configure-split-cv stages into a focused module", () => {
    const page = readFileSync("src/features/ml/MLPage.tsx", "utf8");
    const source = readFileSync(
      "src/features/ml/PreprocessSplitLane.tsx",
      "utf8",
    );
    expect(source).toContain("export function PreprocessStage");
    expect(source).toContain("export function SplitCvStage");
    expect(page).toContain("PreprocessStage");
    expect(page).toContain("SplitCvStage");
    expect(page).toContain('} from "@/features/ml/PreprocessSplitLane";');
    expect(page).toContain('stage === "preprocess" && (');
    expect(page).toContain('stage === "configure-split-cv" && (');
  });
});
