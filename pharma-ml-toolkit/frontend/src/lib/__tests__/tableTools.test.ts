import { describe, expect, it } from "vitest";

import {
  activityToPic50,
  appendActivityColumn,
  auditTable,
  campaignFilePlan,
  cleanTable,
  colormapColor,
  exactOverlapAudit,
  mergeTables,
  parseCsv,
  parseNumericGrid,
  reindexTableByNumber,
  splitTableByRows,
  tableToCsv,
} from "@/lib/tableTools";

describe("tableTools — CSV parse + serialize", () => {
  it("parses quoted cells, ragged rows and CRLF input", () => {
    const table = parseCsv('name,value\r\n"a, b",1\r\nc\r\n');
    expect(table.columns).toEqual(["name", "value"]);
    expect(table.rows).toEqual([
      ["a, b", "1"],
      ["c", ""],
    ]);
  });

  it("round-trips escaped CSV text", () => {
    const csv = tableToCsv({ columns: ["a", "b"], rows: [['x,"y"', "1"]] });
    expect(csv).toBe('a,b\n"x,""y""",1');
  });
});

describe("tableTools — data audit", () => {
  it("counts rows, columns, types, missing cells and duplicates", () => {
    const table = parseCsv(
      "compound,ic50\naspirin,120\ncaffeine,340\ncaffeine,340\nblank,\n",
    );
    const audit = auditTable(table);
    expect(audit.rows).toBe(4);
    expect(audit.columns).toBe(2);
    expect(audit.numericColumns).toBe(1);
    expect(audit.categoricalColumns).toBe(1);
    expect(audit.missingCells).toBe(1);
    expect(audit.duplicateRows).toBe(1);
    const ic50 = audit.columnAudits.find((c) => c.name === "ic50");
    expect(ic50?.kind).toBe("numeric");
    expect(ic50?.min).toBe(120);
    expect(ic50?.max).toBe(340);
    expect(ic50?.median).toBe(340);
  });
});

describe("tableTools — merge, split, clean", () => {
  const a = parseCsv("id,score\n1,0.5\n2,0.6\n");
  const b = parseCsv("id,note\n3,ok\n");

  it("merges row-wise and unions columns in first-seen order", () => {
    const merged = mergeTables([a, b]);
    expect(merged.table.columns).toEqual(["id", "score", "note"]);
    expect(merged.table.rows).toEqual([
      ["1", "0.5", ""],
      ["2", "0.6", ""],
      ["3", "", "ok"],
    ]);
    expect(merged.addedColumns).toEqual(["note"]);
  });

  it("merges more than two tables in order", () => {
    const c = parseCsv("id,extra\n4,new\n");
    const merged = mergeTables([a, b, c]);
    expect(merged.table.columns).toEqual(["id", "score", "note", "extra"]);
    expect(merged.table.rows).toHaveLength(4);
    expect(merged.table.rows[3]).toEqual(["4", "", "", "new"]);
    expect(merged.addedColumns).toEqual(["note", "extra"]);
  });

  it("splits into contiguous row chunks", () => {
    const parts = splitTableByRows(parseCsv("id\n1\n2\n3\n"), 2);
    expect(parts.map((p) => p.rowCount)).toEqual([2, 1]);
    expect(parts[1]?.table.rows).toEqual([["3"]]);
    expect(() => splitTableByRows(a, 0)).toThrow(/positive integer/);
  });

  it("cleans non-numeric columns, missing rows and duplicates", () => {
    const table = parseCsv("name,score\nx,1\nx,1\ny,\n");
    const cleaned = cleanTable(table, {
      dropNonNumeric: true,
      dropRowsWithMissing: true,
      dropDuplicateRows: true,
    });
    expect(cleaned.removedColumns).toEqual(["name"]);
    expect(cleaned.table.columns).toEqual(["score"]);
    expect(cleaned.table.rows).toEqual([["1"]]);
    expect(cleaned.droppedRows).toBe(2);
  });
});

describe("tableTools — activity conversion", () => {
  it("converts IC50 in nM to pIC50", () => {
    expect(activityToPic50("120", "nM")).toBeCloseTo(6.9208, 3);
    expect(activityToPic50("<10 nM", "nM")).toBeCloseTo(8.0, 3);
    expect(activityToPic50("", "nM")).toBeNull();
  });

  it("appends pIC50 without overwriting an existing column", () => {
    const table = parseCsv("compound,IC50_nM\naspirin,120\ncaffeine,bad\n");
    const result = appendActivityColumn(table, "IC50_nM", {
      outColumn: "pIC50",
      unit: "nM",
    });
    expect(result.table.columns).toEqual(["compound", "IC50_nM", "pIC50"]);
    expect(result.converted).toBe(1);
    expect(result.invalid).toBe(1);
    expect(result.table.rows[1]).toEqual(["caffeine", "bad", ""]);
    expect(() =>
      appendActivityColumn(result.table, "IC50_nM", { outColumn: "pIC50" }),
    ).toThrow(/already exists/);
  });
});

describe("tableTools — exact split-overlap audit", () => {
  it("reports shared keys and refuses blank keys", () => {
    const train = parseCsv("smiles,y\nCCO,1\nCCC,2\nCCO,3\n");
    const test = parseCsv("smiles,y\nCCO,1\nCCN,4\n");
    const audit = exactOverlapAudit(train, "smiles", test, "smiles");
    expect(audit.nSharedKeys).toBe(1);
    expect(audit.overlapRowsA).toBe(2);
    expect(audit.overlapRowsB).toBe(1);
    expect(audit.duplicateRowsA).toBe(1);
    expect(audit.sharedKeys[0]).toEqual({ key: "CCO", countA: 2, countB: 1 });

    const bad = parseCsv("smiles,y\n,1\n");
    expect(() => exactOverlapAudit(bad, "smiles", test, "smiles")).toThrow(
      /empty key/,
    );
  });
});

describe("tableTools — dry-run campaign file planner", () => {
  const files = [
    "ligA/r.dlg",
    "ligA/r.log",
    "ligB/r.dlg",
    "ligB/old.bak",
    "ligC/tmp.part",
  ];

  it("lists matching names without planning any change", () => {
    const plan = campaignFilePlan(files, "list", { extension: ".dlg" });
    expect(plan.dryRun).toBe(true);
    expect(plan.matched).toEqual(["ligA/r.dlg", "ligB/r.dlg"]);
    expect(plan.planned.every((entry) => entry.action === "keep")).toBe(true);
    expect(plan.notes[0]).toMatch(/Dry run only/);
  });

  it("plans collect and distribute copies", () => {
    const collect = campaignFilePlan(files, "collect", {
      extension: ".dlg",
      prefix: "collected",
    });
    expect(collect.planned).toHaveLength(2);
    expect(collect.planned[0]).toMatchObject({
      action: "copy",
      source: "ligA/r.dlg",
      target: "collected/r.dlg",
    });
    const distribute = campaignFilePlan(files, "distribute", {
      extension: ".dlg",
      subfolders: "batch_1\nbatch_2",
    });
    expect(distribute.planned).toHaveLength(4);
    expect(distribute.planned.map((entry) => entry.target)).toEqual([
      "batch_1/r.dlg",
      "batch_2/r.dlg",
      "batch_1/r.dlg",
      "batch_2/r.dlg",
    ]);
  });

  it("plans named delete, cleanup and emptied directories", () => {
    const remove = campaignFilePlan(files, "delete", {
      named: "old.bak",
    });
    expect(remove.matched).toEqual(["ligB/old.bak"]);
    expect(remove.planned[0]?.action).toBe("delete");

    const cleanup = campaignFilePlan(files, "cleanup");
    expect(cleanup.matched).toEqual([
      "ligA/r.log",
      "ligB/old.bak",
      "ligC/tmp.part",
    ]);
    expect(cleanup.planned.some((entry) => entry.source === "ligC/")).toBe(true);
  });

  it("refuses empty input and incomplete options", () => {
    expect(() => campaignFilePlan([], "list")).toThrow(/at least one file/i);
    expect(() => campaignFilePlan(files, "distribute", {})).toThrow(
      /subfolder/i,
    );
    expect(() => campaignFilePlan(files, "delete", {})).toThrow(/names/i);
  });
});


describe("tableTools — sparse docking result reindex", () => {
  it("fills numeric gaps, preserves source rows and reports discarded records", () => {
    const source = parseCsv(
      "ligand,score\n5_result.dlg,-8.1\n3_result.dlg,-7.3\n3_duplicate.dlg,-6.9\nno_number.dlg,-5.0\n9_result.dlg,-5.2\n",
    );
    const result = reindexTableByNumber(source, "ligand", 3, 5);

    expect(result.table.columns).toEqual([
      "reindexed_number",
      "ligand",
      "score",
    ]);
    expect(result.table.rows).toEqual([
      ["3", "3_result.dlg", "-7.3"],
      ["4", "", ""],
      ["5", "5_result.dlg", "-8.1"],
    ]);
    expect(result).toMatchObject({
      mappedRows: 2,
      missingRows: 1,
      unparsedRows: 1,
      outOfRangeRows: 1,
      duplicateRows: 1,
    });
    expect(source.rows[0]).toEqual(["5_result.dlg", "-8.1"]);
  });

  it("does not overwrite a source column with the generated number column", () => {
    const source = parseCsv("reindexed_number,ligand\n99,ligand_1.dlg\n");
    const result = reindexTableByNumber(source, "ligand", 1, 1);
    expect(result.table.columns[0]).toBe("reindexed_number_2");
  });

  it("validates the selected column, capture group and dense range", () => {
    const source = parseCsv("ligand,score\nligand_1.dlg,-7\n");
    expect(() => reindexTableByNumber(source, "missing", 0, 2)).toThrow(
      /column .* not found/i,
    );
    expect(() => reindexTableByNumber(source, "ligand", 0, 2, "[0-9]+")).toThrow(
      /capturing group/i,
    );
    expect(() => reindexTableByNumber(source, "ligand", 0, 2, "[0-9+")).toThrow(
      /invalid number pattern/i,
    );
    expect(() => reindexTableByNumber(source, "ligand", 0, 50_000)).toThrow(
      /safety limit/i,
    );
  });
});

describe("tableTools — numeric grid + colormaps", () => {
  it("parses a labelled numeric grid with header and row labels", () => {
    const grid = parseNumericGrid("name,A1,A2\naspirin,0.9,0.4\ncaffeine,0.3,0.8\n");
    expect(grid.nRows).toBe(2);
    expect(grid.nCols).toBe(2);
    expect(grid.rowLabels).toEqual(["aspirin", "caffeine"]);
    expect(grid.colLabels).toEqual(["A1", "A2"]);
    expect(grid.values[0]).toEqual([0.9, 0.4]);
  });

  it("refuses a non-numeric value with its position", () => {
    expect(() => parseNumericGrid("a,b\nx,y")).toThrow(/not a finite number/);
  });

  it("maps colormap positions to a CSS rgb string", () => {
    expect(colormapColor(0, "viridis")).toBe("rgb(68, 1, 84)");
    expect(colormapColor(1, "viridis")).toBe("rgb(253, 231, 37)");
    expect(colormapColor(2, "viridis")).toBe("rgb(253, 231, 37)");
  });
});
