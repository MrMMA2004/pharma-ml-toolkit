import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("MLPage stages split", () => {
  it("moves the ML_STAGES registry into a focused module", () => {
    const page = readFileSync("src/features/ml/MLPage.tsx", "utf8");
    const source = readFileSync("src/features/ml/mlStages.ts", "utf8");
    expect(source).toContain("export const ML_STAGES");
    expect(source).toContain('export type MLStageId = "overview"');
    expect(page).toContain(
      'import { ML_STAGES, type MLStageId } from "@/features/ml/mlStages";',
    );
    expect(page).not.toContain("const ML_STAGES");
    expect(page).toContain("stages={ML_STAGES}");
  });
});
