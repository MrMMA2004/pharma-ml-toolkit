import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("MLPage algorithm hyperparameters lane split", () => {
  it("moves the select-algorithm and configure-hyperparameters stages into a focused module", () => {
    const page = readFileSync("src/features/ml/MLPage.tsx", "utf8");
    const source = readFileSync(
      "src/features/ml/AlgorithmHyperparametersLane.tsx",
      "utf8",
    );
    expect(source).toContain("export function SelectAlgorithmStage");
    expect(source).toContain("export function ConfigureHyperparametersStage");
    expect(page).toContain("SelectAlgorithmStage");
    expect(page).toContain("ConfigureHyperparametersStage");
    expect(page).toContain('} from "@/features/ml/AlgorithmHyperparametersLane";');
    expect(page).toContain('stage === "select-algorithm" && (');
    expect(page).toContain('stage === "configure-hyperparameters" && (');
  });
});
