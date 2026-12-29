import { describe, expect, it } from "vitest";

import {
  MD_BATCH_METRICS,
  analyzeMdBatch,
  buildBatchFigureSvgs,
  buildBatchMetricSvgs,
  buildGlobalSummaryCsv,
  buildHeatmapPanelSvg,
  buildLinePlotSvg,
  buildMultiPanelSvg,
  correlationMatrix,
  parseNdxHbnumText,
  parseXvgText,
  sampleBatchFiles,
} from "@/features/md/mdBatch";

describe("mdBatch — GROMACS .xvg / .ndx parsers", () => {
  it("parses numeric rows and skips comments, directives and bad lines", () => {
    const parsed = parseXvgText(
      "# comment\n@ title \"rmsd\"\n0 1\n100 2\n200 not-a-number\n300 4\n",
    );
    expect(parsed.x).toEqual([0, 100, 300]);
    expect(parsed.y).toEqual([1, 2, 4]);
  });

  it("detects the time and integer H-bond columns in .ndx text and smooths", () => {
    const parsed = parseNdxHbnumText(
      "[ hb ]\n0 2\n100 4\n200 4\n300 6\n400 8\n500 10\n600 10\n",
    );
    expect(parsed.x).toEqual([0, 100, 200, 300, 400, 500, 600]);
    expect(parsed.y[0]).toBeCloseTo(2, 5);
    expect(parsed.y[1]).toBeCloseTo(10 / 3, 5);
    expect(parsed.y[6]).toBeCloseTo(20 / 3, 5);
  });
});

describe("mdBatch — multi-ligand grouping, conversions and statistics", () => {
  it("converts binding free energy kJ/mol to kcal/mol and time ps to ns", () => {
    const analysis = analyzeMdBatch([
      {
        path: "run/ligA/binding_free_energy.xvg",
        text: "0 -418.4\n200 -836.8\n",
      },
      {
        path: "run/ligA/ligand_rmsd.xvg",
        text: "0 1\n200 2\n400 3\n",
      },
    ]);
    expect(analysis.ligands).toHaveLength(1);
    const ligand = analysis.ligands[0]!;
    expect(ligand.name).toBe("ligA");
    expect(ligand.metrics["binding_free_energy"]?.y[0]).toBeCloseTo(-100, 6);
    expect(ligand.metrics["binding_free_energy"]?.y[1]).toBeCloseTo(-200, 6);
    expect(ligand.metrics["binding_free_energy"]?.mean).toBeCloseTo(-150, 5);
    expect(ligand.metrics["ligand_rmsd"]?.x).toEqual([0, 0.2, 0.4]);
  });

  it("groups sample files into two ligand folders with ten metrics each", () => {
    const files = sampleBatchFiles();
    const analysis = analyzeMdBatch(files);
    expect(analysis.nFiles).toBe(files.length);
    expect(analysis.skipped).toEqual([]);
    expect(analysis.ligands.map((l) => l.name)).toEqual([
      "ligand_A",
      "ligand_B",
    ]);
    for (const ligand of analysis.ligands) {
      expect(Object.keys(ligand.metrics)).toHaveLength(MD_BATCH_METRICS.length);
      expect(Object.keys(ligand.metrics)).toHaveLength(10);
      expect(ligand.metrics["ligand_rmsd"]?.sourceFile).toBe("ligand_rmsd.xvg");
      expect(ligand.metrics["hbnum_intermolecular"]?.sourceFile).toBe(
        "hbnum_intermolecular.ndx",
      );
    }
    expect(analysis.ligands[0]?.metrics["ligand_rmsd"]?.x.at(-1)).toBeCloseTo(
      1.1,
      5,
    );
  });

  it("skips unmatched files and reports them honestly", () => {
    const analysis = analyzeMdBatch([
      { path: "ligA/summary.log", text: "not a metric" },
      { path: "ligA/ligand_rmsd.xvg", text: "0 1\n" },
    ]);
    expect(analysis.nFiles).toBe(2);
    expect(analysis.skipped).toEqual(["ligA/summary.log"]);
    expect(analysis.ligands).toHaveLength(1);
    expect(analysis.ligands[0]?.metrics["ligand_rmsd"]?.y).toEqual([1]);
  });

  it("builds the global summary CSV with the legacy header", () => {
    const analysis = analyzeMdBatch(sampleBatchFiles());
    const csv = buildGlobalSummaryCsv(analysis);
    const lines = csv.split("\n");
    expect(lines[0]).toBe(
      "Folder,File,Mean,Stdev,Coefficient_of_Variation",
    );
    expect(lines).toHaveLength(1 + 2 * 10);
    expect(lines.some((line) => line.startsWith("ligand_A,ligand_rmsd.xvg,"))).toBe(
      true,
    );
    expect(
      lines.some((line) => line.startsWith("ligand_B,hbnum_intermolecular.ndx,")),
    ).toBe(true);
  });

  it("computes a symmetric correlation matrix with unit diagonal", () => {
    const analysis = analyzeMdBatch(sampleBatchFiles());
    const corr = correlationMatrix(analysis.ligands[0]!);
    expect(corr).not.toBeNull();
    expect(corr?.labels).toHaveLength(10);
    expect(corr?.labels).toContain("ligand_rmsd");
    expect(corr?.labels).toContain("hbnum_intermolecular");
    for (let i = 0; i < 10; i++) {
      expect(corr?.matrix[i]?.[i]).toBeCloseTo(1, 5);
      expect(corr?.matrix[i]?.[0]).toBeCloseTo(
        corr?.matrix[0]?.[i] ?? Number.NaN,
        5,
      );
    }
    expect(
      correlationMatrix({ folder: "x", name: "x", metrics: {} }),
    ).toBeNull();
  });
});

describe("mdBatch — SVG figure builders", () => {
  it("escapes labels and draws a global overlay line plot", () => {
    const svg = buildLinePlotSvg(
      [
        { label: "lig<A>", x: [0, 1], y: [0, 1], color: "#d62728" },
        { label: "lig B", x: [0, 1], y: [1, 0] },
      ],
      { title: "Ligand RMSD", xLabel: "Time (ns)", yLabel: "RMSD (Å)" },
    );
    expect(svg.startsWith("<svg")).toBe(true);
    expect(svg).toContain("lig&lt;A&gt;");
    expect(svg).toContain("Ligand RMSD");
    expect(svg).toContain("polyline");
    expect(svg).toContain("Time (ns)");
  });

  it("builds multi-panel, heatmap and per-ligand figure sets from the sample", () => {
    const analysis = analyzeMdBatch(sampleBatchFiles());
    const figures = buildBatchFigureSvgs(analysis);
    expect(figures.map((f) => f.fileName)).toEqual([
      "Figure_1_protein_rmsd_rmsf.svg",
      "Figure_2_protein_Rg_hbnum_sasa.svg",
      "Figure_3_ligand_rmsd_hbnum.svg",
    ]);
    for (const figure of figures) {
      expect(figure.svg.startsWith("<svg")).toBe(true);
    }
    const overlays = buildBatchMetricSvgs(analysis);
    expect(overlays).toHaveLength(10);
    expect(overlays[0]?.fileName).toBe("global_ligand_rmsd.svg");
    expect(overlays[0]?.svg).toContain("ligand_A");

    const corr = correlationMatrix(analysis.ligands[0]!);
    const heatmap = buildHeatmapPanelSvg([
      { title: "ligand_A", labels: corr!.labels, matrix: corr!.matrix },
    ]);
    expect(heatmap).toContain("ligand_A");
    expect(heatmap).toContain("rect");
    expect(buildHeatmapPanelSvg([])).toBeNull();

    const multi = buildMultiPanelSvg([
      {
        title: "One",
        xLabel: "t",
        yLabel: "v",
        series: [{ label: "A", x: [0, 1], y: [0, 1] }],
      },
      {
        title: "Two",
        xLabel: "t",
        yLabel: "v",
        series: [{ label: "B", x: [0, 1], y: [1, 0] }],
      },
    ]);
    expect(multi).toContain("One");
    expect(multi).toContain("Two");
  });
});
