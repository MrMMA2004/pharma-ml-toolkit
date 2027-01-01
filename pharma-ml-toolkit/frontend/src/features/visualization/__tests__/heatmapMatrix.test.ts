import { describe, expect, it } from "vitest";

import {
  MATRIX_MAX_CELLS,
  normalizeRegion,
  parseNumericMatrix,
  rowsForRegion,
  statisticsForRegion,
  histogramForMatrix,
} from "@/features/visualization/heatmapMatrix";

describe("free-form heatmap matrix parser", () => {
  it("parses CSV with both a column header and row-label column", () => {
    const matrix = parseNumericMatrix([
      "compound,A1,A2,A3",
      "aspirin,0.91,0.82,0.41",
      "ibuprofen,0.88,0.79,0.38",
    ].join("\n"));
    expect(matrix.rowLabels).toEqual(["aspirin", "ibuprofen"]);
    expect(matrix.columnLabels).toEqual(["A1", "A2", "A3"]);
    expect(matrix.values).toEqual([[0.91, 0.82, 0.41], [0.88, 0.79, 0.38]]);
    expect(matrix.nonMissing).toBe(6);
  });

  it("does not mistake the first labelled data row for a header when no header exists", () => {
    const matrix = parseNumericMatrix("aspirin,0.91,0.82\nibuprofen,0.88,0.79");
    expect(matrix.rowLabels).toEqual(["aspirin", "ibuprofen"]);
    expect(matrix.columnLabels).toEqual(["Column 1", "Column 2"]);
    expect(matrix.values[0]).toEqual([0.91, 0.82]);
  });

  it("parses TSV and whitespace matrices with missing cells preserved as null", () => {
    const tsv = parseNumericMatrix("A\tB\n1\tNA\n2\t3");
    expect(tsv.values).toEqual([[1, null], [2, 3]]);
    const whitespace = parseNumericMatrix("1 2 3\n4 . 6");
    expect(whitespace.values).toEqual([[1, 2, 3], [4, null, 6]]);
  });

  it("supports quoted CSV labels containing delimiters and escaped quotes", () => {
    const matrix = parseNumericMatrix(
      '"compound,name",A1,A2\n"aspirin, salt",0.9,0.8\n"quoted ""sample""",0.7,0.6',
    );
    expect(matrix.rowLabels).toEqual(["aspirin, salt", 'quoted "sample"']);
  });

  it("rejects malformed, non-rectangular and non-numeric matrices", () => {
    expect(() => parseNumericMatrix('"unclosed,A\n1,2')).toThrow(/not closed/i);
    expect(() => parseNumericMatrix("1,2\n3")).toThrow(/same number of columns/i);
    expect(() => parseNumericMatrix("1,2\n3,nope")).toThrow(/not a finite number/i);
  });

  it("enforces input, row, column and cell bounds", () => {
    expect(() => parseNumericMatrix("1".repeat(1_000_001))).toThrow(/character limit/i);
    const tooManyRows = Array.from({ length: 101 }, () => "1").join("\n");
    expect(() => parseNumericMatrix(tooManyRows)).toThrow(/row/i);
    const tooManyColumns = Array.from({ length: 101 }, () => "1").join(",");
    expect(() => parseNumericMatrix(tooManyColumns)).toThrow(/column/i);
    expect(MATRIX_MAX_CELLS).toBe(5000);
  });
});

describe("heatmap ROI analysis", () => {
  const matrix = parseNumericMatrix(
    "compound,A1,A2\naspirin,1,2\nibuprofen,3,NA",
  );

  it("normalizes reversed and out-of-range ROI coordinates", () => {
    expect(
      normalizeRegion(
        { rowStart: 10, rowEnd: 0, columnStart: 1, columnEnd: 0 },
        2,
        2,
      ),
    ).toEqual({ rowStart: 0, rowEnd: 1, columnStart: 0, columnEnd: 1 });
  });

  it("reports finite ROI statistics and missing counts without zero imputation", () => {
    const stats = statisticsForRegion(matrix, {
      rowStart: 0,
      rowEnd: 1,
      columnStart: 0,
      columnEnd: 1,
    });
    expect(stats).toEqual({
      count: 3,
      missing: 1,
      mean: 2,
      median: 2,
      minimum: 1,
      maximum: 3,
      standardDeviation: Math.sqrt(2 / 3),
    });
  });

  it("exports the exact ROI labels and values", () => {
    expect(
      rowsForRegion(matrix, {
        rowStart: 1,
        rowEnd: 1,
        columnStart: 0,
        columnEnd: 1,
      }),
    ).toEqual([
      {
        row_index: 2,
        row_label: "ibuprofen",
        column_index: 1,
        column_label: "A1",
        value: 3,
      },
      {
        row_index: 2,
        row_label: "ibuprofen",
        column_index: 2,
        column_label: "A2",
        value: null,
      },
    ]);
  });

  it("builds a fixed-bin histogram from non-missing values only", () => {
    const histogram = histogramForMatrix(matrix, 2);
    expect(histogram.counts.reduce((sum, value) => sum + value, 0)).toBe(3);
  });
});
