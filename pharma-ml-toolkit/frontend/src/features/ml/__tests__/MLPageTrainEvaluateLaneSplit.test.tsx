import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("MLPage train evaluate lane split", () => {
  it("moves the train and evaluate-predictions stages into a focused module", () => {
    const page = readFileSync("src/features/ml/MLPage.tsx", "utf8");
    const source = readFileSync(
      "src/features/ml/TrainEvaluateLane.tsx",
      "utf8",
    );
    expect(source).toContain("export function TrainStage");
    expect(source).toContain("export function EvaluateStage");
    expect(page).toContain("TrainStage");
    expect(page).toContain("EvaluateStage");
    expect(page).toContain('} from "@/features/ml/TrainEvaluateLane";');
    expect(page).toContain('stage === "train" && (');
    expect(page).toContain('stage === "evaluate-predictions" && (');
  });
});
