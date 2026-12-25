/**
 * part33 Phase 3.2 — the stat-lane field-error classifier's own lane.
 *
 * The page suites mock `vizApi.stat` at the module boundary, so the
 * pure classifier is pinned here: every message the stat route and
 * the statplots engines actually raise (the route's own 422 literals
 * in `routes/visualization.py` + the engines' own DataValidationError
 * vocabulary in `viz/statplots.py`) maps to the exact input lane it
 * indicts, the page's own paste-lane labels classify, and anything
 * else stays `general` — the banner lane, never a guessed field.
 * `describeStatError` preserves the raw structured detail (the
 * object-wrapped 422 body verbatim) and the HTTP status for the
 * expandable diagnostics.
 */

import { describe, expect, it } from "vitest";

import { ApiError } from "@/services/api/client";
import {
  assertStatMatrixBounds,
  classifyStatLane,
  describeStatError,
  STAT_MATRIX_MAX_COLUMNS,
  STAT_MATRIX_MAX_ROWS,
} from "@/services/visualization/client";

describe("classifyStatLane — the route's own 422 vocabulary", () => {
  it("routes the values contract to the values lane", () => {
    expect(classifyStatLane("histogram needs values=[...]")).toBe("values");
    expect(classifyStatLane("x has 5 points; y has 4")).toBe("x");
    expect(
      classifyStatLane("regression needs both x=[...] and y=[...]"),
    ).toBe("x");
  });

  it("routes the matrix contract to the matrix lane", () => {
    expect(
      classifyStatLane("clustermap needs matrix=[[...]] (at least 2 rows x 2 columns)"),
    ).toBe("matrix");
    expect(classifyStatLane("matrix rows must all have the same width")).toBe(
      "matrix",
    );
    expect(classifyStatLane("pairgrid needs at least 2 columns, got 1")).toBe(
      "matrix",
    );
    expect(
      classifyStatLane(
        "pairgrid needs at most 9 columns, got 10 — bounded pairwise work; select fewer columns",
      ),
    ).toBe("matrix");
  });

  it("routes the label-contract mismatches to their own lanes", () => {
    expect(
      classifyStatLane("col_labels has 2 name(s); the matrix has 3 column(s)"),
    ).toBe("colLabels");
    expect(
      classifyStatLane("plot_clustermap: row_labels needs 6 label(s), got 1"),
    ).toBe("rowLabels");
  });
});

describe("classifyStatLane — the engines' own DataValidationError vocabulary", () => {
  it("routes the 1-D engine refusals to the values / x lanes", () => {
    expect(
      classifyStatLane("histogram_stats: needs at least 4 value(s), got 2"),
    ).toBe("values");
    expect(
      classifyStatLane("box_stats: values contain NaN or infinite entries — drop or impute them"),
    ).toBe("values");
    expect(
      classifyStatLane("regression_stats: x (5) and y (2) must have the same length"),
    ).toBe("x");
    expect(
      classifyStatLane("histogram_stats: values must be numeric — conversion failed"),
    ).toBe("values");
  });

  it("routes the 2-D engine refusals to the matrix lane", () => {
    expect(
      classifyStatLane("clustermap: matrix must be at least 2x2, got (1, 3)"),
    ).toBe("matrix");
    expect(
      classifyStatLane("pairgrid: constant column(s) — Pearson r is undefined; drop or jitter the constant columns"),
    ).toBe("matrix");
    expect(
      classifyStatLane("pairgrid_stats: data contains NaN or infinite entries — drop or impute them"),
    ).toBe("matrix");
    expect(
      classifyStatLane("pairgrid_stats: data is empty — got (0, 2)"),
    ).toBe("matrix");
    expect(
      classifyStatLane("pairgrid_stats: data must be 2-dimensional, got 1 dimension(s)"),
    ).toBe("matrix");
  });

  it("routes the page's own paste-lane labels", () => {
    expect(
      classifyStatLane("the values lane entry 3: \"x\" is not a finite number"),
    ).toBe("values");
    expect(
      classifyStatLane("the x lane entry 2: \"a\" is not a finite number"),
    ).toBe("x");
    expect(
      classifyStatLane("the y lane entry 2: \"a\" is not a finite number"),
    ).toBe("y");
    expect(
      classifyStatLane("the matrix lane row 2: no values on the line"),
    ).toBe("matrix");
    expect(classifyStatLane("the row labels lane: no labels pasted")).toBe(
      "rowLabels",
    );
    expect(
      classifyStatLane("the column labels lane: no labels pasted"),
    ).toBe("colLabels");
  });

  it("keeps the kind-scalar refusals and unknown text on the general lane", () => {
    expect(
      classifyStatLane("bins must be a positive integer or one of auto, fd, sturges, sqrt — got 'rice'"),
    ).toBe("general");
    expect(classifyStatLane("whis must be a number >= 0, got -1")).toBe(
      "general",
    );
    expect(classifyStatLane("HTTP 500")).toBe("general");
    expect(classifyStatLane("the backend endpoint is not configured yet")).toBe(
      "general",
    );
  });
});

describe("describeStatError — the raw structured detail preserved", () => {
  it("narrows the string-detail 422 and classifies its lane", () => {
    const view = describeStatError(
      new ApiError(
        422,
        "pairgrid: constant column(s) — Pearson r is undefined; drop or jitter the constant columns",
      ),
    );
    expect(view.lane).toBe("matrix");
    expect(view.status).toBe(422);
    expect(view.message).toBe(
      "pairgrid: constant column(s) — Pearson r is undefined; drop or jitter the constant columns",
    );
    expect(view.rawDetail).toBe(
      "pairgrid: constant column(s) — Pearson r is undefined; drop or jitter the constant columns",
    );
  });

  it("unwraps the object-wrapped detail body the FastAPI 422 actually sends", () => {
    const wrapped = { detail: "x has 5 points; y has 4" };
    const view = describeStatError(new ApiError(422, wrapped));
    expect(view.lane).toBe("x");
    expect(view.message).toBe("x has 5 points; y has 4");
    expect(view.rawDetail).toBe(wrapped);
    expect(view.status).toBe(422);
  });

  it("carries the non-Api errors without a status", () => {
    const view = describeStatError(
      new Error("the values lane entry 3: \"x\" is not a finite number"),
    );
    expect(view.lane).toBe("values");
    expect(view.status).toBeNull();
    expect(view.rawDetail).toBeNull();
    expect(view.message).toContain("the values lane entry 3");
  });

  it("stringifies the non-Error throwables honestly", () => {
    const view = describeStatError("boom");
    expect(view.message).toBe("boom");
    expect(view.lane).toBe("general");
  });
});

describe("assertStatMatrixBounds — the route's own matrix caps", () => {
  it("accepts the 200 x 9 boundary and rejects wider matrices", () => {
    expect(STAT_MATRIX_MAX_ROWS).toBe(200);
    expect(STAT_MATRIX_MAX_COLUMNS).toBe(9);
    const nine = Array.from({ length: 4 }, (_, i) =>
      Array.from({ length: 9 }, (_, j) => i + j),
    );
    expect(() =>
      assertStatMatrixBounds("stat", "pairgrid", nine, null, null),
    ).not.toThrow();
    const ten = Array.from({ length: 4 }, (_, i) =>
      Array.from({ length: 10 }, (_, j) => i + j),
    );
    expect(() =>
      assertStatMatrixBounds("stat", "pairgrid", ten, null, null),
    ).toThrow(/at most 9 columns, got 10/);
    expect(() =>
      assertStatMatrixBounds("stat", "clustermap", ten, null, null),
    ).toThrow(/bounded pairwise work/);
  });
});
