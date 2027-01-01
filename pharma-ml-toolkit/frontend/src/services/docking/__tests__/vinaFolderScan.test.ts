import { describe, expect, it } from "vitest";

import {
  summarizeVinaFolderLogs,
  vinaFolderExportRows,
  type VinaFolderLogFile,
} from "@/services/docking/vinaFolderScan";

function file(relativePath: string, content: string): VinaFolderLogFile {
  return { relativePath, byteLength: new TextEncoder().encode(content).length, content };
}

describe("summarizeVinaFolderLogs", () => {
  it("ranks table-based logs by best affinity and keeps unscored runs last", () => {
    const rows = summarizeVinaFolderLogs([
      file("run-a/weak.log", [
        "mode | affinity | dist from best mode",
        "-----+------------+----------+----------",
        "    1       -7.2          0          0",
        "    2       -6.9       1.2        2.1",
      ].join("\n")),
      file("run-b/crashed.log", "Vina stopped before writing any pose rows."),
      file("run-c/best.log", [
        "mode | affinity | dist from best mode",
        "-----+------------+----------+----------",
        "    1       -8.35          0          0",
        "    2       -8.1        1.2        2.1",
      ].join("\n")),
    ]);

    expect(rows).toEqual([
      { ligand: "best", log: "run-c/best.log", bestAffinity: -8.35, nPoses: 2 },
      { ligand: "weak", log: "run-a/weak.log", bestAffinity: -7.2, nPoses: 2 },
      { ligand: "crashed", log: "run-b/crashed.log", bestAffinity: null, nPoses: 0 },
    ]);
  });

  it("parses PDBQT REMARK VINA RESULT lines like the backend", () => {
    const rows = summarizeVinaFolderLogs([
      file("result/ligand.pdbqt", [
        "REMARK VINA RESULT:    -7.3      0.000      0.000",
        "REMARK VINA RESULT:    -6.1      1.923      2.941",
        "REMARK VINA RESULT:    truncated",
      ].join("\n")),
    ]);
    expect(rows).toEqual([
      { ligand: "ligand", log: "result/ligand.pdbqt", bestAffinity: -7.3, nPoses: 2 },
    ]);
  });

  it("accepts scientific-notation table values and ignores pathological long lines", () => {
    const rows = summarizeVinaFolderLogs([
      file("ligand.log", [
        "x".repeat(513),
        "   1       -8.2e0      0.000      0.000",
        "   2       -7.8e0      1.100      2.000",
      ].join("\n")),
    ]);
    expect(rows[0]?.bestAffinity).toBe(-8.2);
    expect(rows[0]?.nPoses).toBe(2);
  });

  it("escapes spreadsheet-formula text in log names and paths before export", () => {
    const rows = vinaFolderExportRows([
      { ligand: "=HYPERLINK(\"https://x\")", log: " +cmd.log", bestAffinity: -8.2, nPoses: 1 },
    ]);
    expect(rows).toEqual([
      { ligand: "'=HYPERLINK(\"https://x\")", log: "' +cmd.log", best_affinity: -8.2, n_poses: 1 },
    ]);
  });
});
