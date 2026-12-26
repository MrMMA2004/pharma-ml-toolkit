import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("MLPage workflow semi-supervised lane split", () => {
  it("moves the workflow-builder and semi-supervised-learning stages into a focused module", () => {
    const page = readFileSync("src/features/ml/MLPage.tsx", "utf8");
    const source = readFileSync(
      "src/features/ml/WorkflowSemiSupervisedLane.tsx",
      "utf8",
    );
    expect(source).toContain("export function WorkflowBuilderStage");
    expect(source).toContain("export function SemiSupervisedLearningStage");
    expect(page).toContain("WorkflowBuilderStage");
    expect(page).toContain("SemiSupervisedLearningStage");
    expect(page).toContain('} from "@/features/ml/WorkflowSemiSupervisedLane";');
    expect(page).toContain('stage === "workflow-builder" && (');
    expect(page).toContain('stage === "semi-supervised-learning" && (');
  });
});