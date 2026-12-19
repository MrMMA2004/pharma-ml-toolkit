import { describe, test } from "node:test";
import assert from "node:assert/strict";
import {
  activityToPic50,
  appendActivityColumn,
  auditTable,
  campaignFilePlan,
  cleanTable,
  exactOverlapAudit,
  mergeTables,
  parseNumericGrid,
  pic50ToActivity,
  requireTable,
  splitTableByRows,
  tableToCsv,
} from "../src/lib/table-tools";

const SAMPLE = [
  "ligand,ic50_nM,logp,site",
  "A,100,1.2,lab",
  "B,10,2.5,lab",
  "C,<1000,3.1,field",
  "D,bad,4.0,field",
].join("\n");

describe("table-tools", () => {
  test("audit reports rows, numeric/categorical columns, missing and duplicates", () => {
    const table = requireTable(`${SAMPLE}\nA,100,1.2,lab`);
    const audit = auditTable(table);
    assert.equal(audit.rows, 5);
    assert.equal(audit.columns, 4);
    assert.equal(audit.numericColumns, 1);
    assert.equal(audit.categoricalColumns, 3);
    assert.equal(audit.duplicateRows, 1);
    const ic50 = audit.columnAudits.find((c) => c.name === "ic50_nM");
    assert.equal(ic50?.kind, "categorical"); // "bad" keeps the column non-numeric
  });

  test("csv round-trip quotes cells with commas and quotes", () => {
    const table = { columns: ["a", "b"], rows: [["x,y", 'say "hi"']] };
    const csv = tableToCsv(table);
    assert.equal(csv, 'a,b\n"x,y","say ""hi"""');
    assert.deepEqual(requireTable(csv), table);
  });

  test("merge unions columns in first-seen order and pads missing cells", () => {
    const a = requireTable("id,score\n1,0.5");
    const b = requireTable("id,note\n2,ok");
    const merged = mergeTables([a, b]);
    assert.deepEqual(merged.table.columns, ["id", "score", "note"]);
    assert.deepEqual(merged.table.rows, [
      ["1", "0.5", ""],
      ["2", "", "ok"],
    ]);
    assert.deepEqual(merged.addedColumns, ["note"]);
  });

  test("split creates contiguous chunks with exact row counts", () => {
    const table = requireTable("x\n1\n2\n3\n4\n5");
    const parts = splitTableByRows(table, 2);
    assert.deepEqual(parts.map((p) => p.rowCount), [2, 2, 1]);
    assert.deepEqual(parts.map((p) => tableToCsv(p.table)), [
      "x\n1\n2",
      "x\n3\n4",
      "x\n5",
    ]);
    assert.throws(() => splitTableByRows(table, 0), /positive integer/);
  });

  test("clean drops non-numeric columns, missing rows and duplicate rows", () => {
    const table = requireTable(SAMPLE);
    const result = cleanTable(table, {
      dropNonNumeric: true,
      dropRowsWithMissing: true,
      dropDuplicateRows: true,
    });
    assert.deepEqual(result.removedColumns, ["ligand", "ic50_nM", "site"]);
    assert.deepEqual(result.table.columns, ["logp"]);
    assert.equal(result.table.rows.length, 4);
  });

  test("activity conversion matches the toolkit contract and keeps censored magnitudes", () => {
    assert.ok(Math.abs((activityToPic50("100", "nM") ?? NaN) - 7) < 1e-12);
    assert.ok(Math.abs((activityToPic50("<10", "nM") ?? NaN) - 8) < 1e-12);
    assert.ok(Math.abs((activityToPic50("1,000", "nM") ?? NaN) - 6) < 1e-12);
    assert.ok(Math.abs((activityToPic50("1000nM", "nM") ?? NaN) - 6) < 1e-12);
    assert.equal(activityToPic50("bad", "nM"), null);
    assert.ok(Math.abs((pic50ToActivity("6", "nM") ?? NaN) - 1000) < 1e-9);
    assert.ok(Math.abs((pic50ToActivity("9", "nM") ?? NaN) - 1) < 1e-12);
  });

  test("appendActivityColumn appends without overwriting and counts invalid rows", () => {
    const table = requireTable(SAMPLE);
    assert.throws(
      () => appendActivityColumn(table, "ic50_nM", { outColumn: "logp" }),
      /never overwrites/,
    );
    const result = appendActivityColumn(table, "ic50_nM", {
      outColumn: "pIC50",
      unit: "nM",
    });
    assert.equal(result.converted, 3);
    assert.equal(result.invalid, 1);
    assert.deepEqual(result.table.columns, ["ligand", "ic50_nM", "logp", "site", "pIC50"]);
    assert.equal(result.table.rows[0]?.[4], "7");
    assert.equal(result.table.rows[2]?.[4], "6");
    assert.equal(result.table.rows[3]?.[4], "");
    const dropped = appendActivityColumn(table, "ic50_nM", { dropInvalid: true });
    assert.equal(dropped.table.rows.length, 3);
    assert.equal(dropped.droppedRows, 1);
  });

  test("exactOverlapAudit reports exact shared keys and refuses blank keys", () => {
    const a = requireTable("key,val\na,1\nb,2\na,3");
    const b = requireTable("id,x\nb,9\nc,8");
    const audit = exactOverlapAudit(a, "key", b, "id");
    assert.equal(audit.nSharedKeys, 1);
    assert.deepEqual(audit.sharedKeys, [{ key: "b", countA: 1, countB: 1 }]);
    assert.deepEqual(audit.onlyAKeys, ["a"]);
    assert.deepEqual(audit.onlyBKeys, ["c"]);
    assert.equal(audit.duplicateRowsA, 1);
    const blank = requireTable("key,val\n,1\nb,2");
    assert.throws(() => exactOverlapAudit(blank, "key", b, "id"), /empty key/);
  });

  test("parseNumericGrid reads optional header and row labels and refuses bad cells", () => {
    const grid = parseNumericGrid("id,A,B\nrow1,1,2.5\nrow2,,4");
    assert.deepEqual(grid.colLabels, ["A", "B"]);
    assert.deepEqual(grid.rowLabels, ["row1", "row2"]);
    assert.deepEqual(grid.values, [[1, 2.5], [null, 4]]);
    assert.equal(grid.nRows, 2);
    assert.equal(grid.nCols, 2);
    const plain = parseNumericGrid("1 2\n3 4");
    assert.deepEqual(plain.colLabels, ["c1", "c2"]);
    assert.deepEqual(plain.rowLabels, ["r1", "r2"]);
    assert.throws(() => parseNumericGrid("1,2\n3,bad"), /not a finite number/);
    assert.throws(() => parseNumericGrid("   "), /no rows/);
  });

  test("campaignFilePlan produces dry-run plans for every operation", () => {
    const files = [
      "ligands/a.pdbqt",
      "ligands/b.pdbqt",
      "output/a.log",
      "tmp/run.tmp",
      "ligands/a.pdbqt",
    ];
    const collect = campaignFilePlan(files, "collect", { extension: ".pdbqt", prefix: "lib" });
    assert.equal(collect.dryRun, true);
    assert.deepEqual(collect.matched, ["ligands/a.pdbqt", "ligands/b.pdbqt"]);
    assert.deepEqual(collect.planned.map((p) => p.target), ["lib/a.pdbqt", "lib/b.pdbqt"]);
    const distribute = campaignFilePlan(files, "distribute", {
      extension: "pdbqt",
      subfolders: "batch_1, batch_2",
    });
    assert.equal(distribute.planned.length, 4);
    assert.ok(distribute.planned.some((p) => p.target === "batch_2/b.pdbqt"));
    const del = campaignFilePlan(files, "delete", { named: "a.log" });
    assert.deepEqual(del.matched, ["output/a.log"]);
    assert.equal(del.planned[0]?.action, "delete");
    const cleanup = campaignFilePlan(files, "cleanup", {});
    assert.deepEqual(cleanup.matched.sort(), ["output/a.log", "tmp/run.tmp"]);
    assert.ok(cleanup.planned.some((p) => p.action === "remove" && p.source === "tmp/"));
    assert.throws(() => campaignFilePlan([], "list"), /at least one file/);
    assert.throws(() => campaignFilePlan(files, "delete", {}), /names to remove/);
  });
});
