import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("MLPage stage-result builder split", () => {
  it("moves the stage-result builder into a focused module", () => {
    const page = readFileSync("src/features/ml/MLPage.tsx", "utf8");
    const source = readFileSync("src/features/ml/mlPageStageResult.ts", "utf8");
    expect(source).toContain("export function buildMlStageResult");
    expect(source).toContain("export type MlStageResultInput");
    expect(source).toContain("function mlPredictRows");
    expect(source).toContain("function mlEvaluationFigures");
    expect(source).toContain("integratedGradientsStageResult");
    expect(source).toContain("nestedValidationStageResult");
    expect(page).toContain("MLNestedValidationLane");
    expect(page).toContain("onResult={setNestedValidationStageResult}");
    expect(page).toContain(
      'import { buildMlStageResult } from "@/features/ml/mlPageStageResult";',
    );
    expect(page).toContain("buildMlStageResult({");
    expect(page).toContain("stageResult={mlStageResult ?? undefined}");
  });
});
