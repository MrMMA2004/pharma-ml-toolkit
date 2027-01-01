export interface NumericMatrix {
  readonly rowLabels: readonly string[];
  readonly columnLabels: readonly string[];
  readonly values: readonly (readonly (number | null)[])[];
  readonly nRows: number;
  readonly nColumns: number;
  readonly nonMissing: number;
}

export const MATRIX_MAX_TEXT_CHARS = 1_000_000;
export const MATRIX_MAX_ROWS = 100;
export const MATRIX_MAX_COLUMNS = 100;
export const MATRIX_MAX_CELLS = 5_000;

const MISSING = new Set(["", "na", "n/a", "nan", "null", "none", "."]);

function splitCsvRow(line: string, delimiter: string): string[] {
  const values: string[] = [];
  let value = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index] ?? "";
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        value += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === delimiter && !quoted) {
      values.push(value.trim());
      value = "";
    } else {
      value += char;
    }
  }
  if (quoted) {
    throw new Error("A quoted CSV field is not closed.");
  }
  values.push(value.trim());
  return values;
}

function delimiterFor(lines: readonly string[]): string | null {
  const first = lines.find((line) => line.trim() !== "") ?? "";
  const candidates = [",", "\t", ";"];
  for (const delimiter of candidates) {
    if (first.includes(delimiter)) return delimiter;
  }
  return null;
}

function isNumberOrMissing(value: string): boolean {
  const clean = value.trim().toLowerCase();
  if (MISSING.has(clean)) return true;
  return clean !== "" && Number.isFinite(Number(clean));
}

function numericValue(value: string, row: number, column: number): number | null {
  const clean = value.trim();
  if (MISSING.has(clean.toLowerCase())) return null;
  const number = Number(clean);
  if (!Number.isFinite(number)) {
    throw new Error(
      `Cell at data row ${row + 1}, column ${column + 1} is not a finite number or a supported missing value.`,
    );
  }
  return number;
}

/**
 * Parse a bounded numeric matrix from CSV, TSV, semicolon or whitespace text.
 * The first row may contain column labels and the first column may contain
 * row labels; label columns are only inferred when the remaining cells are
 * numeric/missing, so numeric IDs are never silently discarded.
 */
export function parseNumericMatrix(text: string): NumericMatrix {
  if (text.length === 0 || text.trim() === "") {
    throw new Error("Paste a numeric matrix before opening the heatmap.");
  }
  if (text.length > MATRIX_MAX_TEXT_CHARS) {
    throw new Error(`Matrix text exceeds the ${MATRIX_MAX_TEXT_CHARS.toLocaleString("en-US")} character limit.`);
  }
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((line) => line.trim() !== "");
  if (lines.length === 0) throw new Error("The matrix is empty.");
  const delimiter = delimiterFor(lines);
  const rows = lines.map((line) =>
    delimiter === null
      ? line.trim().split(/\s+/)
      : splitCsvRow(line, delimiter),
  );
  const width = rows[0]?.length ?? 0;
  if (width === 0 || rows.some((row) => row.length !== width)) {
    throw new Error("Matrix rows must all contain the same number of columns.");
  }

  const firstRow = rows[0] ?? [];
  const followingRowsAreNumeric = rows.length > 1 && rows.slice(1).every((row) => {
    const candidate = row.slice(1);
    const looksLikeLabelColumn =
      row.length > 1 &&
      row[0]?.trim() !== "" &&
      !isNumberOrMissing(row[0] ?? "") &&
      candidate.length > 0 &&
      candidate.every(isNumberOrMissing);
    return looksLikeLabelColumn || row.every(isNumberOrMissing);
  });
  const firstRowHasColumnLabels =
    firstRow.length >= 2 &&
    firstRow.slice(1).some(
      (cell) => cell.trim() !== "" && !isNumberOrMissing(cell),
    );
  // A non-numeric top-left cell plus textual column labels is a header.
  // A non-numeric first column with numeric values is instead a row-label
  // column, so the first data row is never discarded.
  const hasHeader =
    followingRowsAreNumeric &&
    firstRowHasColumnLabels &&
    (firstRow[0]?.trim() === "" || !isNumberOrMissing(firstRow[0] ?? ""));
  const dataRows = hasHeader ? rows.slice(1) : rows;
  const rowLabelsPresent =
    dataRows.length > 0 &&
    dataRows.every(
      (row) =>
        (row[0] ?? "").trim() !== "" &&
        !isNumberOrMissing(row[0] ?? "") &&
        row.slice(1).length > 0 &&
        row.slice(1).every(isNumberOrMissing),
    );
  const offset = rowLabelsPresent ? 1 : 0;
  const columnLabels = hasHeader
    ? firstRow.slice(offset).map((value, index) => value || `Column ${index + 1}`)
    : Array.from(
        { length: width - offset },
        (_, index) => `Column ${index + 1}`,
      );
  const valueRows = dataRows.map((row) => row.slice(offset));
  if (columnLabels.length === 0 || valueRows.some((row) => row.length !== columnLabels.length)) {
    throw new Error("The matrix must contain at least one numeric column.");
  }
  if (valueRows.length > MATRIX_MAX_ROWS) {
    throw new Error(`Matrix has ${valueRows.length} rows; the limit is ${MATRIX_MAX_ROWS}.`);
  }
  if (columnLabels.length > MATRIX_MAX_COLUMNS) {
    throw new Error(`Matrix has ${columnLabels.length} columns; the limit is ${MATRIX_MAX_COLUMNS}.`);
  }
  if (valueRows.length * columnLabels.length > MATRIX_MAX_CELLS) {
    throw new Error(`Matrix exceeds the ${MATRIX_MAX_CELLS.toLocaleString("en-US")} cell limit.`);
  }
  const values = valueRows.map((row, rowIndex) =>
    row.map((cell, columnIndex) =>
      numericValue(cell ?? "", rowIndex, columnIndex),
    ),
  );
  const rowLabels = rowLabelsPresent
    ? dataRows.map((row) => row[0] ?? "")
    : Array.from({ length: valueRows.length }, (_, index) => `Row ${index + 1}`);
  const nonMissing = values.reduce(
    (total, row) => total + row.filter((value) => value !== null).length,
    0,
  );
  return {
    rowLabels,
    columnLabels,
    values,
    nRows: values.length,
    nColumns: columnLabels.length,
    nonMissing,
  };
}

export interface MatrixRegion {
  readonly rowStart: number;
  readonly rowEnd: number;
  readonly columnStart: number;
  readonly columnEnd: number;
}

export interface RegionStatistics {
  readonly count: number;
  readonly missing: number;
  readonly mean: number | null;
  readonly median: number | null;
  readonly minimum: number | null;
  readonly maximum: number | null;
  readonly standardDeviation: number | null;
}

export function normalizeRegion(
  region: MatrixRegion,
  nRows: number,
  nColumns: number,
): MatrixRegion {
  const clamp = (value: number, size: number) =>
    Math.min(Math.max(0, Math.trunc(value)), Math.max(0, size - 1));
  const rowA = clamp(region.rowStart, nRows);
  const rowB = clamp(region.rowEnd, nRows);
  const columnA = clamp(region.columnStart, nColumns);
  const columnB = clamp(region.columnEnd, nColumns);
  return {
    rowStart: Math.min(rowA, rowB),
    rowEnd: Math.max(rowA, rowB),
    columnStart: Math.min(columnA, columnB),
    columnEnd: Math.max(columnA, columnB),
  };
}

export function statisticsForRegion(
  matrix: NumericMatrix,
  region: MatrixRegion,
): RegionStatistics {
  const normalized = normalizeRegion(region, matrix.nRows, matrix.nColumns);
  const values: number[] = [];
  let missing = 0;
  for (let row = normalized.rowStart; row <= normalized.rowEnd; row += 1) {
    for (
      let column = normalized.columnStart;
      column <= normalized.columnEnd;
      column += 1
    ) {
      const value = matrix.values[row]?.[column] ?? null;
      if (value === null) missing += 1;
      else values.push(value);
    }
  }
  if (values.length === 0) {
    return {
      count: 0,
      missing,
      mean: null,
      median: null,
      minimum: null,
      maximum: null,
      standardDeviation: null,
    };
  }
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const sorted = values.slice().sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 1
    ? sorted[middle] ?? null
    : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
  const variance =
    values.reduce((sum, value) => sum + (value - mean) ** 2, 0) /
    values.length;
  return {
    count: values.length,
    missing,
    mean,
    median,
    minimum: Math.min(...values),
    maximum: Math.max(...values),
    standardDeviation: Math.sqrt(variance),
  };
}

export function histogramForMatrix(
  matrix: NumericMatrix,
  bins = 10,
): { readonly labels: readonly string[]; readonly counts: readonly number[]; readonly minimum: number; readonly maximum: number } {
  const values = matrix.values.flatMap((row) =>
    row.filter((value): value is number => value !== null),
  );
  if (values.length === 0) {
    return {
      labels: Array.from({ length: bins }, (_, index) => `Bin ${index + 1}`),
      counts: Array.from({ length: bins }, () => 0),
      minimum: 0,
      maximum: 1,
    };
  }
  const minimum = Math.min(...values);
  const maximum = Math.max(...values);
  const span = maximum === minimum ? 1 : maximum - minimum;
  const counts = Array.from({ length: bins }, () => 0);
  for (const value of values) {
    const index = Math.min(
      bins - 1,
      Math.max(0, Math.floor(((value - minimum) / span) * bins)),
    );
    counts[index] = (counts[index] ?? 0) + 1;
  }
  return {
    labels: Array.from({ length: bins }, (_, index) => `Bin ${index + 1}`),
    counts,
    minimum,
    maximum,
  };
}

export function rowsForRegion(
  matrix: NumericMatrix,
  region: MatrixRegion,
): Array<Record<string, unknown>> {
  const normalized = normalizeRegion(region, matrix.nRows, matrix.nColumns);
  const rows: Array<Record<string, unknown>> = [];
  for (let row = normalized.rowStart; row <= normalized.rowEnd; row += 1) {
    for (
      let column = normalized.columnStart;
      column <= normalized.columnEnd;
      column += 1
    ) {
      rows.push({
        row_index: row + 1,
        row_label: matrix.rowLabels[row] ?? `Row ${row + 1}`,
        column_index: column + 1,
        column_label: matrix.columnLabels[column] ?? `Column ${column + 1}`,
        value: matrix.values[row]?.[column] ?? null,
      });
    }
  }
  return rows;
}
