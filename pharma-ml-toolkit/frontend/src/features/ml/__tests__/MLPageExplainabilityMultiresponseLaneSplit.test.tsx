import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("MLPage explainability multiresponse lane split", () => {
  it("moves the explainability and multiresponse-regression stages into a focused module", () => {
    const page = readFileSync("src/features/ml/MLPage.tsx", "utf8");
    const source = readFileSync(
      "src/features/ml/ExplainabilityMultiresponseLane.tsx",
      "utf8",
    );
    expect(source).toContain("export function ExplainabilityStage");
    expect(source).toContain("IntegratedGradientsLane");
    expect(source).toContain("onIntegratedGradientsResult");
    expect(source).toContain(
      "export function MultiresponseRegressionStage",
    );
    expect(page).toContain("ExplainabilityStage");
    expect(page).toContain("onIntegratedGradientsResult={setIntegratedGradientsStageResult}");
    expect(page).toContain("MultiresponseRegressionStage");
    expect(page).toContain(
      '} from "@/features/ml/ExplainabilityMultiresponseLane";',
    );
    expect(page).toContain('stage === "explainability" && (');
    expect(page).toContain('stage === "multiresponse-regression" && (');
  });
});
