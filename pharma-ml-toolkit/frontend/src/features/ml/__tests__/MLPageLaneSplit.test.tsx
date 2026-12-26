/**
 * Part 35 Phase 3 — MLPage specialist lane split source contract.
 *
 * Six self-contained specialist lanes (ADMET/MPO, DTA, repurposing,
 * drug response, pharmacogenomics, multi-objective) live in focused
 * feature modules instead of inline in MLPage.tsx. The page keeps the
 * stage gating and mounts each lane with the registry vocabulary line
 * and the shared stage-result callback; behavior is covered by the
 * existing lane Vitest suites rendered through MLPage.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const LANES = [
  { stage: "admet-profile", file: "AdmetProfileLane" },
  { stage: "drug-target-interaction", file: "DtaLane" },
  { stage: "drug-repurposing", file: "RepurposingLane" },
  { stage: "drug-response", file: "DrugResponseLane" },
  { stage: "pharmacogenomics", file: "PharmacogenomicsLane" },
  { stage: "multiobjective-optimization", file: "MultiobjectiveLane" },
] as const;

describe("MLPage specialist lane components", () => {
  it("mounts each specialist stage from a focused lane module", () => {
    const page = readFileSync("src/features/ml/MLPage.tsx", "utf8");
    for (const lane of LANES) {
      const source = readFileSync(`src/features/ml/${lane.file}.tsx`, "utf8");
      expect(source, lane.file).toMatch(
        new RegExp(`export function ${lane.file}\\(`),
      );
      expect(source, lane.file).toContain("onResult({ title, rows })");
      expect(source, lane.file).toContain("useEffect(() => () => onResult?.(null), [onResult])");
      expect(page, lane.stage).toContain(
        `import { ${lane.file} } from "@/features/ml/${lane.file}"`,
      );
      expect(page, lane.stage).toContain(`<${lane.file}`);
      expect(page, lane.stage).toContain(`stage === "${lane.stage}" && (`);
      expect(page, lane.stage).not.toMatch(
        new RegExp(`stage === "${lane.stage}" && \\(\\s*<>`),
      );
    }
  });

  it("shares the numeric parameter-spec type from mlLaneParams", () => {
    const shared = readFileSync("src/features/ml/mlLaneParams.ts", "utf8");
    expect(shared).toContain("export type ParamSpec<");
    for (const file of [
      "RepurposingLane.tsx",
      "DrugResponseLane.tsx",
      "PharmacogenomicsLane.tsx",
      "MultiobjectiveLane.tsx",
    ]) {
      const source = readFileSync(`src/features/ml/${file}`, "utf8");
      expect(source, file).toContain(
        'import type { ParamSpec } from "@/features/ml/mlLaneParams"',
      );
      expect(source, file).not.toMatch(/^type ParamSpec</m);
    }
  });
});
