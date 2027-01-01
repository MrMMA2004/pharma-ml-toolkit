/**
 * Browser-side table utilities for the desktop Studio (Datasets
 * workspace's Table tools panel and Datasets workspace's matrix
 * explorer).
 *
 * These pure functions carry the table/data operations that exist in
 * the retired Playground.py / Studio.py GUIs (and the next-gen web
 * console's "Data & Tables" surface) but were absent from the
 * installable Windows GUI: data audit, row-wise CSV merge, row-chunk
 * split, column/row cleaning, activity-to-pIC50 append, exact
 * split-overlap audit, and numeric-matrix parsing for the heatmap
 * explorer.  They run entirely in the webview; no backend request is
 * made and the source tables stay untouched.
 */

export type ActivityDirection = "to_pic50" | "from_pic50";
export type ActivityUnit = "M" | "mM" | "uM" | "nM" | "pM";

export interface CsvTable {
  /** Header names (deduplicated, blank cells named `col1`, `col2`, …). */
  columns: string[];
  /** Data rows (raw string cells, trimmed, padded to header width). */
  rows: string[][];
}

const ACTIVITY_SCALE: Record<ActivityUnit, number> = {
  M: 1,
  mM: 1e-3,
  uM: 1e-6,
  nM: 1e-9,
  pM: 1e-12,
};

const ACTIVITY_EXPONENT: Record<ActivityUnit, number> = {
  M: 0,
  mM: 3,
  uM: 6,
  nM: 9,
  pM: 12,
};

const MISSING_TOKENS = new Set(["", "na", "n/a", "nan", "null", "none", "-"]);

/* ------------------------------------------------------------------ */
/* CSV parsing + serialization                                         */
/* ------------------------------------------------------------------ */

/** Split one CSV record into fields, honoring double-quoted cells. */
function splitLine(line: string, delim: string): string[] {
  const fields: string[] = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i] ?? "";
    if (inQuotes) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      fields.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  fields.push(cur);
  return fields;
}

/** Sniff the delimiter (`,`, `;` or tab) from the first non-empty line. */
function sniffDelimiter(text: string): string {
  const firstLine = text.split(/\r\n|\r|\n/, 1)[0] ?? "";
  const counts: Array<[string, number]> = [
    [",", (firstLine.match(/,/g) ?? []).length],
    [";", (firstLine.match(/;/g) ?? []).length],
    ["\t", (firstLine.match(/\t/g) ?? []).length],
  ];
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0]?.[1] ? (counts[0][0] ?? ",") : ",";
}

/** Unique, non-blank column names; unnamed columns become `colN`. */
function normalizeHeader(raw: string[]): string[] {
  const seen = new Set<string>();
  return raw.map((cell, i) => {
    let name = cell.trim();
    if (!name) name = `col${i + 1}`;
    let unique = name;
    let n = 2;
    while (seen.has(unique)) unique = `${name}_${n++}`;
    seen.add(unique);
    return unique;
  });
}

/** Parse CSV/TSV text into a table (quoted cells, BOM, ragged rows). */
export function parseCsv(text: string): CsvTable {
  const clean = text.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const delim = sniffDelimiter(clean);
  const records = clean
    .split("\n")
    .map((line) => splitLine(line, delim))
    .filter((fields) => !(fields.length === 1 && (fields[0] ?? "").trim() === ""));
  if (records.length === 0) return { columns: [], rows: [] };

  let width = 0;
  for (const r of records) if (r.length > width) width = r.length;
  const firstRecord = records[0];
  const header = normalizeHeader(
    firstRecord !== undefined && firstRecord.some((c) => c.trim() !== "")
      ? firstRecord
      : Array.from({ length: width }, (_, i) => `col${i + 1}`),
  );
  const rows = records.slice(1).map((r) => {
    const padded = r.map((c) => c.trim());
    while (padded.length < header.length) padded.push("");
    return padded.slice(0, header.length);
  });
  return { columns: header, rows };
}

/** Parse CSV text and reject empty tables with a readable error. */
export function requireTable(text: string, label = "CSV"): CsvTable {
  const table = parseCsv(text);
  if (table.columns.length === 0 || table.rows.length === 0) {
    throw new Error(`${label} has no header/data rows to use.`);
  }
  return table;
}

/** Escape one cell for RFC-4180-style CSV output. */
export function csvEscape(cell: string): string {
  if (/[",\r\n]/.test(cell)) return `"${cell.replace(/"/g, '""')}"`;
  return cell;
}

/** Serialize a table back to comma-separated CSV text. */
export function tableToCsv(table: CsvTable): string {
  const lines = [table.columns.map(csvEscape).join(",")];
  for (const row of table.rows) {
    lines.push(table.columns.map((_, i) => csvEscape(row[i] ?? "")).join(","));
  }
  return lines.join("\n");
}

/* ------------------------------------------------------------------ */
/* Cell + column classification                                        */
/* ------------------------------------------------------------------ */

/** True for a blank or common missing-value sentinel. */
export function isMissingCell(raw: string): boolean {
  return MISSING_TOKENS.has(raw.trim().toLowerCase());
}

/** Parse a finite numeric cell; blank and non-numeric values return null. */
export function parseNumericCell(raw: string): number | null {
  if (isMissingCell(raw)) return null;
  const text = raw.trim().replace(/,/g, "");
  const value = Number(text);
  return Number.isFinite(value) ? value : null;
}

/** True when a column has at least one value and every non-missing value is numeric. */
export function isNumericColumn(table: CsvTable, index: number): boolean {
  let seen = 0;
  for (const row of table.rows) {
    const cell = row[index] ?? "";
    if (isMissingCell(cell)) continue;
    if (parseNumericCell(cell) === null) return false;
    seen += 1;
  }
  return seen > 0;
}

/* ------------------------------------------------------------------ */
/* Data audit                                                          */
/* ------------------------------------------------------------------ */

export interface ColumnAudit {
  name: string;
  kind: "numeric" | "categorical";
  missing: number;
  unique: number;
  min: number | null;
  max: number | null;
  mean: number | null;
  median: number | null;
}

export interface TableAudit {
  rows: number;
  columns: number;
  numericColumns: number;
  categoricalColumns: number;
  missingCells: number;
  duplicateRows: number;
  columnAudits: ColumnAudit[];
}

function median(sorted: number[]): number | null {
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid] ?? null;
  return ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
}

/** Summarize rows, columns, missing cells, duplicate rows and column types. */
export function auditTable(table: CsvTable): TableAudit {
  const columnAudits: ColumnAudit[] = table.columns.map((name, col) => {
    const values = table.rows.map((row) => row[col] ?? "");
    const missing = values.filter(isMissingCell).length;
    const nonMissing = values.filter((v) => !isMissingCell(v));
    const unique = new Set(nonMissing).size;
    const numeric = isNumericColumn(table, col);
    if (!numeric) {
      return {
        name,
        kind: "categorical",
        missing,
        unique,
        min: null,
        max: null,
        mean: null,
        median: null,
      };
    }
    const nums = nonMissing
      .map(parseNumericCell)
      .filter((v): v is number => v !== null)
      .sort((a, b) => a - b);
    const sum = nums.reduce((acc, v) => acc + v, 0);
    return {
      name,
      kind: "numeric",
      missing,
      unique,
      min: nums[0] ?? null,
      max: nums[nums.length - 1] ?? null,
      mean: nums.length ? sum / nums.length : null,
      median: median(nums),
    };
  });

  const rowKeys = new Set<string>();
  let duplicateRows = 0;
  for (const row of table.rows) {
    const key = JSON.stringify(table.columns.map((_, i) => row[i] ?? ""));
    if (rowKeys.has(key)) duplicateRows += 1;
    else rowKeys.add(key);
  }

  const missingCells = columnAudits.reduce((acc, c) => acc + c.missing, 0);
  const numericColumns = columnAudits.filter((c) => c.kind === "numeric").length;
  return {
    rows: table.rows.length,
    columns: table.columns.length,
    numericColumns,
    categoricalColumns: columnAudits.length - numericColumns,
    missingCells,
    duplicateRows,
    columnAudits,
  };
}

/* ------------------------------------------------------------------ */
/* Merge / split / clean                                               */
/* ------------------------------------------------------------------ */

/** Row-wise merge (vertical concat) of tables, unioning columns in first-seen order. */
export function mergeTables(tables: CsvTable[]): {
  table: CsvTable;
  sourceRows: number[];
  addedColumns: string[];
} {
  if (tables.length === 0) throw new Error("Merge needs at least one table.");
  const columns: string[] = [];
  const seen = new Set<string>();
  for (const table of tables) {
    for (const col of table.columns) {
      if (!seen.has(col)) {
        seen.add(col);
        columns.push(col);
      }
    }
  }
  const rows: string[][] = [];
  for (const table of tables) {
    const index = new Map(table.columns.map((c, i) => [c, i] as const));
    for (const row of table.rows) {
      rows.push(columns.map((col) => row[index.get(col) ?? -1] ?? ""));
    }
  }
  const firstColumns = new Set(tables[0]?.columns ?? []);
  return {
    table: { columns, rows },
    sourceRows: tables.map((t) => t.rows.length),
    addedColumns: columns.filter((c) => !firstColumns.has(c)),
  };
}

export interface SplitPart {
  index: number;
  rowCount: number;
  table: CsvTable;
}

/** Split a table into contiguous chunks of at most chunkRows data rows. */
export function splitTableByRows(table: CsvTable, chunkRows: number): SplitPart[] {
  if (!Number.isInteger(chunkRows) || chunkRows < 1) {
    throw new Error("Rows per part must be a positive integer.");
  }
  const parts: SplitPart[] = [];
  for (let start = 0; start < table.rows.length; start += chunkRows) {
    const rows = table.rows.slice(start, start + chunkRows);
    parts.push({
      index: parts.length + 1,
      rowCount: rows.length,
      table: { columns: table.columns, rows },
    });
  }
  return parts;
}

export interface CleanOptions {
  dropNonNumeric?: boolean;
  dropRowsWithMissing?: boolean;
  dropDuplicateRows?: boolean;
}

export interface CleanResult {
  table: CsvTable;
  removedColumns: string[];
  droppedRows: number;
}

/** Drop non-numeric columns and/or missing/duplicate rows from a table. */
export function cleanTable(table: CsvTable, options: CleanOptions): CleanResult {
  let columns = table.columns.slice();
  let rows = table.rows.map((r) => r.slice());
  const removedColumns: string[] = [];

  if (options.dropNonNumeric) {
    const keepIdx: number[] = [];
    table.columns.forEach((name, i) => {
      if (isNumericColumn(table, i)) keepIdx.push(i);
      else removedColumns.push(name);
    });
    columns = keepIdx.map((i) => table.columns[i] ?? "");
    rows = rows.map((row) => keepIdx.map((i) => row[i] ?? ""));
  }

  let droppedRows = 0;
  if (options.dropRowsWithMissing) {
    const kept = rows.filter((row) => !row.some(isMissingCell));
    droppedRows += rows.length - kept.length;
    rows = kept;
  }
  if (options.dropDuplicateRows) {
    const seen = new Set<string>();
    const kept: string[][] = [];
    for (const row of rows) {
      const key = JSON.stringify(row);
      if (seen.has(key)) {
        droppedRows += 1;
        continue;
      }
      seen.add(key);
      kept.push(row);
    }
    rows = kept;
  }
  return { table: { columns, rows }, removedColumns, droppedRows };
}

/* ------------------------------------------------------------------ */
/* Activity ↔ pIC50                                                    */
/* ------------------------------------------------------------------ */

export interface ParsedActivity {
  value: number;
  qualifier: "" | "<" | ">";
}

/**
 * Parse one activity cell like pharmaml.chem.converters.parse_endpoint:
 * positive number, optional leading `<`/`>`, optional trailing unit token,
 * thousands separators allowed.  Blank/invalid values return null.
 */
export function parseActivityCell(raw: string): ParsedActivity | null {
  let text = raw.trim();
  if (!text || MISSING_TOKENS.has(text.toLowerCase())) return null;
  let qualifier: "" | "<" | ">" = "";
  if (text.startsWith("<") || text.startsWith(">")) {
    qualifier = text[0] as "<" | ">";
    text = text.slice(1).trim();
  }
  const lowered = text.toLowerCase();
  for (const unit of ["nm", "um", "µm", "pm", "mm", "m"]) {
    if (lowered.endsWith(unit)) {
      text = text.slice(0, text.length - unit.length).trim();
      break;
    }
  }
  const value = Number(text.replace(/,/g, ""));
  if (!Number.isFinite(value) || value <= 0) return null;
  return { value, qualifier };
}

/** Convert IC50 -> pIC50 = -log10(IC50 [M]); returns null on invalid input. */
export function activityToPic50(raw: string, unit: ActivityUnit): number | null {
  const parsed = parseActivityCell(raw);
  if (!parsed) return null;
  const molar = parsed.value * ACTIVITY_SCALE[unit];
  const result = -Math.log10(molar);
  return result === 0 ? 0 : result;
}

/** Convert pIC50 -> IC50 in the requested unit; returns null on invalid input. */
export function pic50ToActivity(raw: string, unit: ActivityUnit): number | null {
  const text = raw.trim();
  if (!text) return null;
  const value = Number(text);
  if (!Number.isFinite(value)) return null;
  const result = 10 ** (ACTIVITY_EXPONENT[unit] - value);
  return Number.isFinite(result) ? result : null;
}

export interface ActivityConversionResult {
  table: CsvTable;
  converted: number;
  invalid: number;
  droppedRows: number;
  outColumn: string;
}

function formatConverted(value: number): string {
  return Number(value.toPrecision(10)).toString();
}

/**
 * Append a converted activity column (default pIC50) without overwriting an
 * existing column.  Invalid rows get a blank output cell unless dropInvalid is
 * set, matching the Playground.py "append pIC50" mode.
 */
export function appendActivityColumn(
  table: CsvTable,
  sourceColumn: string,
  options: {
    outColumn?: string;
    direction?: ActivityDirection;
    unit?: ActivityUnit;
    dropInvalid?: boolean;
  } = {},
): ActivityConversionResult {
  const outColumn = (options.outColumn ?? "pIC50").trim();
  const direction = options.direction ?? "to_pic50";
  const unit = options.unit ?? "nM";
  if (!outColumn) throw new Error("Output column name must be non-empty.");
  if (!(unit in ACTIVITY_SCALE)) throw new Error(`Unknown concentration unit "${unit}".`);
  const srcIdx = table.columns.indexOf(sourceColumn);
  if (srcIdx < 0) throw new Error(`Column "${sourceColumn}" was not found.`);
  if (outColumn === sourceColumn || table.columns.includes(outColumn)) {
    throw new Error(
      `Output column "${outColumn}" already exists — the converter appends, never overwrites.`,
    );
  }
  let converted = 0;
  let invalid = 0;
  const outRows: string[][] = [];
  for (const row of table.rows) {
    const raw = row[srcIdx] ?? "";
    const value =
      direction === "to_pic50"
        ? activityToPic50(raw, unit)
        : pic50ToActivity(raw, unit);
    if (value === null) {
      invalid += 1;
      if (options.dropInvalid) continue;
      outRows.push([...row, ""]);
    } else {
      converted += 1;
      outRows.push([...row, formatConverted(value)]);
    }
  }
  return {
    table: { columns: [...table.columns, outColumn], rows: outRows },
    converted,
    invalid,
    droppedRows: options.dropInvalid ? invalid : 0,
    outColumn,
  };
}

/* ------------------------------------------------------------------ */
/* Dry-run campaign file planner                                       */
/* ------------------------------------------------------------------ */

export type CampaignFileOperation =
  | "list"
  | "collect"
  | "distribute"
  | "delete"
  | "cleanup";

export interface CampaignFilePlanEntry {
  action: "keep" | "copy" | "delete" | "remove";
  source?: string;
  target?: string;
  reason: string;
}

export interface CampaignFilePlan {
  operation: CampaignFileOperation;
  dryRun: true;
  totalInput: number;
  matched: string[];
  planned: CampaignFilePlanEntry[];
  notes: string[];
}

export interface CampaignFileOptions {
  extension?: string;
  pattern?: string;
  prefix?: string;
  named?: string;
  subfolders?: string;
}

/**
 * Dry-run campaign file planner (browser twin of the retired Studio Campaign
 * tools).  It never touches the local filesystem: it filters a pasted file
 * list and returns the copy/delete/cleanup plan the user can review or save.
 */
export function campaignFilePlan(
  rawFiles: string[],
  operation: CampaignFileOperation,
  options: CampaignFileOptions = {},
): CampaignFilePlan {
  const files = Array.from(
    new Set(
      rawFiles
        .map((f) => f.trim().replace(/^\.\//, ""))
        .filter((f) => f.length > 0),
    ),
  );
  if (files.length === 0) throw new Error("Paste at least one file path.");
  let ext = (options.extension ?? "").trim().toLowerCase();
  if (ext && !ext.startsWith(".")) ext = `.${ext}`;
  const pattern = (options.pattern ?? "").trim().toLowerCase();
  const match = (file: string): boolean => {
    if (ext && !file.toLowerCase().endsWith(ext)) return false;
    if (pattern && !file.toLowerCase().includes(pattern)) return false;
    return true;
  };
  const selected = files.filter(match);
  const base = (file: string): string => file.split("/").pop() ?? file;
  const folder = (file: string): string => {
    const idx = file.lastIndexOf("/");
    return idx < 0 ? "" : file.slice(0, idx);
  };
  const notes: string[] = [
    "Dry run only — the browser cannot read, copy, rename or delete local folders. Apply this plan with the toolkit CLI or your file manager.",
  ];
  if (operation === "list") {
    return {
      operation,
      dryRun: true,
      totalInput: files.length,
      matched: selected,
      planned: selected.map((file) => ({
        action: "keep",
        source: file,
        reason: "listed file",
      })),
      notes: [
        notes[0]!,
        ...selected.map((file) => base(file).replace(/\.[^.]+$/, "")),
      ],
    };
  }
  if (operation === "collect") {
    const prefix =
      (options.prefix ?? "collected").trim().replace(/^\/+|\/+$/g, "") ||
      "collected";
    const planned = selected.map((file) => ({
      action: "copy" as const,
      source: file,
      target: `${prefix}/${base(file)}`,
      reason: "collect into one folder",
    }));
    return {
      operation,
      dryRun: true,
      totalInput: files.length,
      matched: selected,
      planned,
      notes,
    };
  }
  if (operation === "distribute") {
    const subfolders = (options.subfolders ?? "")
      .split(/[\n,]+/)
      .map((s) => s.trim().replace(/^\/+|\/+$/g, ""))
      .filter((s) => s.length > 0);
    if (subfolders.length === 0) {
      throw new Error("Distribute needs at least one target subfolder.");
    }
    const planned = selected.flatMap((file) =>
      subfolders.map((sub) => ({
        action: "copy" as const,
        source: file,
        target: `${sub}/${base(file)}`,
        reason: `distribute into ${sub}/`,
      })),
    );
    return {
      operation,
      dryRun: true,
      totalInput: files.length,
      matched: selected,
      planned,
      notes,
    };
  }
  if (operation === "delete") {
    const named = new Set(
      (options.named ?? "")
        .split(/[\n,]+/)
        .map((s) => s.trim().toLowerCase())
        .filter((s) => s.length > 0),
    );
    if (named.size === 0 && !pattern) {
      throw new Error("Delete needs names to remove or a path substring pattern.");
    }
    const doomed = files.filter((file) => {
      const lower = base(file).toLowerCase();
      const stem = lower.replace(/\.[^.]+$/, "");
      if (named.size > 0 && !named.has(lower) && !named.has(stem)) return false;
      if (pattern && !file.toLowerCase().includes(pattern)) return false;
      if (ext && !lower.endsWith(ext)) return false;
      return true;
    });
    return {
      operation,
      dryRun: true,
      totalInput: files.length,
      matched: doomed,
      planned: doomed.map((file) => ({
        action: "delete" as const,
        source: file,
        reason: named.size > 0 ? "named match" : "path pattern match",
      })),
      notes: [notes[0]!, "Review the matched list before any real deletion."],
    };
  }
  if (operation === "cleanup") {
    const doomed = files.filter((file) => {
      const lower = file.toLowerCase();
      if (pattern) return lower.includes(pattern);
      return /\.(tmp|bak|part)$/.test(lower) || lower.endsWith(".log");
    });
    const remaining = new Set(
      files.filter((f) => !doomed.includes(f)).map(folder).filter(Boolean),
    );
    const emptied = new Set<string>();
    for (const file of doomed) {
      const dir = folder(file);
      if (dir && !remaining.has(dir)) emptied.add(dir);
    }
    const planned: CampaignFilePlanEntry[] = [
      ...doomed.map((file) => ({
        action: "remove" as const,
        source: file,
        reason: pattern ? "pattern match" : "temporary/log artifact",
      })),
      ...[...emptied].map((dir) => ({
        action: "remove" as const,
        source: dir.endsWith("/") ? dir : `${dir}/`,
        reason: "directory appears empty after cleanup",
      })),
    ];
    return {
      operation,
      dryRun: true,
      totalInput: files.length,
      matched: doomed,
      planned,
      notes,
    };
  }
  throw new Error(`Unsupported campaign operation: ${String(operation)}`);
}

/* ------------------------------------------------------------------ */
/* Exact split-overlap audit                                           */
/* ------------------------------------------------------------------ */

export interface SharedKeyRow {
  key: string;
  countA: number;
  countB: number;
}

export interface OverlapAudit {
  rowsA: number;
  rowsB: number;
  uniqueA: number;
  uniqueB: number;
  duplicateRowsA: number;
  duplicateRowsB: number;
  nSharedKeys: number;
  overlapRowsA: number;
  overlapRowsB: number;
  sharedKeys: SharedKeyRow[];
  onlyAKeys: string[];
  onlyBKeys: string[];
}

/**
 * Exact-key overlap audit between two tables (trimmed strings, case-sensitive).
 * A clean result rules out exact overlap only — it never establishes
 * independence.  Blank keys are refused rather than silently matched.
 */
export function exactOverlapAudit(
  tableA: CsvTable,
  columnA: string,
  tableB: CsvTable,
  columnB: string,
): OverlapAudit {
  const aIdx = tableA.columns.indexOf(columnA);
  const bIdx = tableB.columns.indexOf(columnB);
  if (aIdx < 0) throw new Error(`Column "${columnA}" was not found in the first table.`);
  if (bIdx < 0) throw new Error(`Column "${columnB}" was not found in the second table.`);
  if (tableA.rows.length === 0 || tableB.rows.length === 0) {
    throw new Error("Both tables must have at least one row.");
  }
  const collect = (rows: string[][], idx: number, label: string) => {
    const counts = new Map<string, number>();
    rows.forEach((row, i) => {
      const key = (row[idx] ?? "").trim();
      if (!key) throw new Error(`${label} row ${i + 1} has an empty key.`);
      counts.set(key, (counts.get(key) ?? 0) + 1);
    });
    return counts;
  };
  const countsA = collect(tableA.rows, aIdx, "First table");
  const countsB = collect(tableB.rows, bIdx, "Second table");
  const sharedKeys: SharedKeyRow[] = [];
  const onlyAKeys: string[] = [];
  const onlyBKeys: string[] = [];
  let overlapRowsA = 0;
  let overlapRowsB = 0;
  for (const [key, countA] of countsA) {
    const countB = countsB.get(key) ?? 0;
    if (countB > 0) {
      sharedKeys.push({ key, countA, countB });
      overlapRowsA += countA;
      overlapRowsB += countB;
    } else {
      onlyAKeys.push(key);
    }
  }
  for (const key of countsB.keys()) {
    if (!countsA.has(key)) onlyBKeys.push(key);
  }
  return {
    rowsA: tableA.rows.length,
    rowsB: tableB.rows.length,
    uniqueA: countsA.size,
    uniqueB: countsB.size,
    duplicateRowsA: tableA.rows.length - countsA.size,
    duplicateRowsB: tableB.rows.length - countsB.size,
    nSharedKeys: sharedKeys.length,
    overlapRowsA,
    overlapRowsB,
    sharedKeys,
    onlyAKeys,
    onlyBKeys,
  };
}

/* ------------------------------------------------------------------ */
/* Numeric matrix parser for the heatmap explorer                      */
/* ------------------------------------------------------------------ */

export interface NumericGrid {
  rowLabels: string[];
  colLabels: string[];
  values: (number | null)[][];
  nRows: number;
  nCols: number;
}

/**
 * Parse a numeric grid (CSV, tab or whitespace separated) for the heatmap
 * explorer.  An optional first row of labels and an optional first column of
 * row labels are detected; empty cells become null (missing), non-empty
 * non-numeric cells are refused with the cell position.
 */
export function parseNumericGrid(text: string): NumericGrid {
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) throw new Error("Matrix has no rows.");
  const split = (line: string): string[] => {
    const cells = /[,\t;]/.test(line) ? line.split(/[,\t;]/) : line.trim().split(/\s+/);
    return cells.map((cell) => cell.trim().replace(/^"|"$/g, ""));
  };
  let rows = lines.map(split);
  const parse = (cell: string): number | null => {
    if (cell === "" || isMissingCell(cell)) return null;
    const value = Number(cell);
    return Number.isFinite(value) ? value : null;
  };
  let colLabels: string[];
  const firstCells = rows[0] ?? [];
  const headerIsLabels = firstCells.some((cell) => parse(cell) === null);
  if (headerIsLabels) {
    colLabels = firstCells.map((cell, i) => cell || `c${i + 1}`);
    rows = rows.slice(1);
  } else {
    colLabels = firstCells.map((_, i) => `c${i + 1}`);
  }
  if (rows.length === 0) throw new Error("Matrix needs at least one data row.");
  const hasRowLabels = rows.every((row) => row.length > 1 && parse(row[0] ?? "") === null);
  let rowLabels: string[];
  let dataRows: string[][];
  const firstData = rows[0];
  if (hasRowLabels) {
    rowLabels = rows.map((row, i) => row[0] || `r${i + 1}`);
    dataRows = rows.map((row) => row.slice(1));
    const width = firstData !== undefined ? firstData.length - 1 : 0;
    if (colLabels.length === width + 1) {
      colLabels = colLabels.slice(1);
    } else if (colLabels.length < width) {
      colLabels = Array.from(
        { length: width },
        (_, i) => colLabels[i] ?? `c${i + 1}`,
      );
    }
  } else {
    rowLabels = rows.map((_, i) => `r${i + 1}`);
    dataRows = rows;
  }
  const nCols = dataRows.reduce((max, row) => Math.max(max, row.length), 0);
  while (colLabels.length < nCols) colLabels.push(`c${colLabels.length + 1}`);
  if (nCols === 0) throw new Error("Matrix has no numeric columns.");
  let numericSeen = 0;
  const values = dataRows.map((row, r) => {
    const out: (number | null)[] = [];
    for (let c = 0; c < nCols; c++) {
      const cell = row[c] ?? "";
      if (cell !== "" && parse(cell) === null) {
        throw new Error(
          `Row ${r + 1}, column ${c + 1}: ${JSON.stringify(cell)} is not a finite number.`,
        );
      }
      const value = parse(cell);
      if (value !== null) numericSeen += 1;
      out.push(value);
    }
    return out;
  });
  if (numericSeen === 0) throw new Error("Matrix has no numeric values.");
  return { rowLabels, colLabels, values, nRows: values.length, nCols };
}


/* ------------------------------------------------------------------ */
/* Sparse docking result reindex                                      */
/* ------------------------------------------------------------------ */

export interface ReindexTableResult {
  readonly table: CsvTable;
  readonly mappedRows: number;
  readonly missingRows: number;
  readonly unparsedRows: number;
  readonly outOfRangeRows: number;
  readonly duplicateRows: number;
}

const MAX_DENSE_REINDEX_ROWS = 50_000;

function countCaptureGroups(pattern: string): number {
  let count = 0;
  let escaped = false;
  let inCharacterClass = false;

  for (let index = 0; index < pattern.length; index++) {
    const char = pattern[index] ?? "";
    if (escaped) {
      escaped = false;
      continue;
    }
    if (char === "\\") {
      escaped = true;
      continue;
    }
    if (char === "[" && !inCharacterClass) {
      inCharacterClass = true;
      continue;
    }
    if (char === "]" && inCharacterClass) {
      inCharacterClass = false;
      continue;
    }
    if (inCharacterClass || char !== "(") continue;

    const next = pattern[index + 1] ?? "";
    if (next !== "?") {
      count += 1;
      continue;
    }
    // JavaScript named capture groups are capturing; lookbehind is not.
    if (
      pattern[index + 2] === "<" &&
      pattern[index + 3] !== "=" &&
      pattern[index + 3] !== "!"
    ) {
      count += 1;
    }
  }

  return count;
}

/**
 * Expand sparse docking rows onto an inclusive numeric ligand range.
 * The extracted number is preserved as a dedicated first column so gap
 * rows retain their identity after CSV export. For duplicate numbers,
 * the first input row wins and all discarded rows are counted.
 */
export function reindexTableByNumber(
  table: CsvTable,
  column: string,
  start: number,
  stop: number,
  pattern = "([0-9]+)",
): ReindexTableResult {
  const columnIndex = table.columns.indexOf(column);
  if (!column.trim() || columnIndex < 0) {
    throw new Error(
      "column " + JSON.stringify(column) + " not found; available columns: " +
        table.columns.join(", "),
    );
  }
  if (!Number.isSafeInteger(start) || start < 0) {
    throw new Error("Start must be a non-negative safe integer.");
  }
  if (!Number.isSafeInteger(stop) || stop < start) {
    throw new Error("Stop must be a safe integer greater than or equal to start.");
  }
  const rangeLength = stop - start + 1;
  if (rangeLength > MAX_DENSE_REINDEX_ROWS) {
    throw new Error(
      "Dense range exceeds the " +
        MAX_DENSE_REINDEX_ROWS.toLocaleString("en") +
        " row safety limit.",
    );
  }

  const sourcePattern = pattern.trim();
  if (!sourcePattern) throw new Error("Number pattern is required.");
  let matcher: RegExp;
  try {
    matcher = new RegExp(sourcePattern);
  } catch (caught: unknown) {
    throw new Error(
      "Invalid number pattern: " +
        (caught instanceof Error ? caught.message : String(caught)),
    );
  }
  if (countCaptureGroups(sourcePattern) < 1) {
    throw new Error("Number pattern must contain a capturing group.");
  }

  const byNumber = new Map<number, string[]>();
  let unparsedRows = 0;
  let outOfRangeRows = 0;
  let duplicateRows = 0;

  for (const row of table.rows) {
    const match = matcher.exec(row[columnIndex] ?? "");
    const captured = match?.[1]?.trim() ?? "";
    if (!captured) {
      unparsedRows += 1;
      continue;
    }

    const number = Number(captured);
    if (!Number.isSafeInteger(number)) {
      unparsedRows += 1;
      continue;
    }
    if (number < start || number > stop) {
      outOfRangeRows += 1;
      continue;
    }
    if (byNumber.has(number)) {
      duplicateRows += 1;
      continue;
    }
    byNumber.set(number, [...row]);
  }

  let numberColumn = "reindexed_number";
  let suffix = 2;
  while (table.columns.includes(numberColumn)) {
    numberColumn = "reindexed_number_" + suffix;
    suffix += 1;
  }

  const rows = Array.from({ length: rangeLength }, (_, offset) => {
    const number = start + offset;
    const source = byNumber.get(number);
    return [
      String(number),
      ...(source ?? Array.from({ length: table.columns.length }, () => "")),
    ];
  });

  return {
    table: { columns: [numberColumn, ...table.columns], rows },
    mappedRows: byNumber.size,
    missingRows: rangeLength - byNumber.size,
    unparsedRows,
    outOfRangeRows,
    duplicateRows,
  };
}

/* ------------------------------------------------------------------ */
/* Heatmap colormaps                                                   */
/* ------------------------------------------------------------------ */

export type HeatmapColormap =
  | "viridis"
  | "plasma"
  | "magma"
  | "inferno"
  | "grayscale";

export const HEATMAP_COLORMAPS: readonly HeatmapColormap[] = [
  "viridis",
  "plasma",
  "magma",
  "inferno",
  "grayscale",
];

const COLORMAP_STOPS: Record<HeatmapColormap, Array<[number, number, number]>> = {
  viridis: [
    [68, 1, 84],
    [59, 82, 139],
    [33, 145, 140],
    [94, 201, 98],
    [253, 231, 37],
  ],
  plasma: [
    [13, 8, 135],
    [126, 3, 168],
    [204, 71, 120],
    [248, 149, 64],
    [240, 249, 33],
  ],
  magma: [
    [0, 0, 4],
    [81, 18, 124],
    [183, 55, 121],
    [252, 137, 97],
    [252, 253, 191],
  ],
  inferno: [
    [0, 0, 4],
    [87, 16, 110],
    [188, 55, 84],
    [249, 142, 9],
    [252, 255, 164],
  ],
  grayscale: [
    [24, 24, 27],
    [80, 80, 86],
    [140, 140, 146],
    [200, 200, 205],
    [250, 250, 252],
  ],
};

/** Map a 0..1 value to a CSS rgb() color for the chosen colormap. */
export function colormapColor(t: number, name: HeatmapColormap): string {
  const stops = COLORMAP_STOPS[name];
  const clamped = Math.max(0, Math.min(1, Number.isFinite(t) ? t : 0));
  const scaled = clamped * (stops.length - 1);
  const idx = Math.min(stops.length - 2, Math.floor(scaled));
  const frac = scaled - idx;
  const a = stops[idx] ?? [0, 0, 0];
  const b = stops[idx + 1] ?? a;
  const r = Math.round(a[0] + (b[0] - a[0]) * frac);
  const g = Math.round(a[1] + (b[1] - a[1]) * frac);
  const bl = Math.round(a[2] + (b[2] - a[2]) * frac);
  return `rgb(${r}, ${g}, ${bl})`;
}
