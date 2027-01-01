import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("MLPage experimental-design export lane split", () => {
  it("moves the experimental-design and export stages into a focused module", () => {
    const page = readFileSync("src/features/ml/MLPage.tsx", "utf8");
    const source = readFileSync(
      "src/features/ml/ExperimentalDesignExportLane.tsx",
      "utf8",
    );
    expect(source).toContain("export function ExperimentalDesignStage");
    expect(source).toContain("export function ExportStage");
    expect(page).toContain("ExperimentalDesignStage");
    expect(page).toContain("ExportStage");
    expect(page).toContain(
      '} from "@/features/ml/ExperimentalDesignExportLane";',
    );
    expect(page).toContain('stage === "experimental-design" && (');
    expect(page).toContain('stage === "export" && (');
  });
});
