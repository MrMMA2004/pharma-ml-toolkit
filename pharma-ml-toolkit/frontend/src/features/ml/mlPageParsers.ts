import { ApiError } from "@/services/api/client";
import type { AdSpaceRequestSpec } from "@/services/ml/client";

/**
 * MLPage's pure input parsers, validation helpers, and editable samples.
 * Moved verbatim out of MLPage.tsx; behavior is unchanged.
 */
/**
 * ML-2 — the distance-only lane's own matrix parser: one row per
 * line, whitespace/comma-separated finite numbers, every malformed
 * cell a labeled error (the paste lanes' own convention).
 */
export function parseMatrixLines(text: string, label: string): number[][] {
  const rows: number[][] = [];
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  lines.forEach((line, i) => {
    const cells = line.split(/[\s,]+/).filter((cell) => cell !== "");
    const row: number[] = [];
    cells.forEach((cell, j) => {
      const value = Number(cell);
      if (!Number.isFinite(value)) {
        throw new Error(
          `${label} row ${i + 1}, cell ${j + 1}: "${cell}" is not a finite number`,
        );
      }
      row.push(value);
    });
    if (row.length < 2) {
      throw new Error(
        `${label} row ${i + 1}: a matrix row needs at least 2 feature columns`,
      );
    }
    rows.push(row);
  });
  return rows;
}

/**
 * part30 Phase 4 — the AD-space request builder: `auto` rides null
 * (the fit-time resolver at the backend: the full space within the
 * method cap, else a leakage-safe PCA projection); `subset` parses
 * the comma-separated ordered selection (trimmed, empty and duplicate
 * selections refused up front — the honest pre-flight that mirrors
 * the engine's own guards); `pca` takes the explicit component count;
 * `full` rides the identity within the cap.
 */
export function adSpaceRequest(
  kind: "auto" | "full" | "subset" | "pca",
  featuresText: string,
  nComponents: number,
): AdSpaceRequestSpec | null {
  if (kind === "auto") {
    return null;
  }
  if (kind === "subset") {
    const features = featuresText
      .split(",")
      .map((name) => name.trim())
      .filter((name) => name.length > 0);
    if (features.length === 0) {
      throw new Error(
        "the subset AD space needs a non-empty ordered feature selection",
      );
    }
    const seen = new Set<string>();
    for (const name of features) {
      if (seen.has(name)) {
        throw new Error(
          `the subset selection carries a duplicate feature name: ${name}`,
        );
      }
      seen.add(name);
    }
    return { kind, features, nComponents: null };
  }
  if (kind === "pca") {
    if (!Number.isFinite(nComponents) || nComponents < 1) {
      throw new Error("n_components must be a positive integer");
    }
    return { kind, features: null, nComponents: Math.floor(nComponents) };
  }
  return { kind, features: null, nComponents: null };
}

/**
 * ML-2 — the box lane's own JSON parsers: the metadata block is one
 * JSON object (the persisted bundle's sidecar), the rows are one JSON
 * object per line; every malformed line is a labeled error.
 */
export function parseJsonObject(text: string, label: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    throw new Error(`${label}: ${(error as Error).message}`);
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new Error(`${label}: expected a single JSON object`);
  }
  return parsed as Record<string, unknown>;
}

export function parseJsonRowLines(text: string): Record<string, unknown>[] {
  const rows: Record<string, unknown>[] = [];
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  lines.forEach((line, i) => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch (error) {
      throw new Error(`rows line ${i + 1}: ${(error as Error).message}`);
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw new Error(`rows line ${i + 1}: expected a JSON object row`);
    }
    rows.push(parsed as Record<string, unknown>);
  });
  return rows;
}

/**
 * ML-2 — the distance-only lane's own editable samples (twelve
 * train rows + three query rows over three descriptor columns, the
 * honest 10-row minimum the route itself enforces).
 */
export const KNN_TRAIN_SAMPLE = [
  "1.2 0.4 38.5", "1.6 0.7 41.2", "2.1 1.1 44.9", "2.8 1.4 47.0",
  "3.3 1.9 49.8", "3.9 2.2 52.6", "4.4 2.6 55.1", "5.0 3.0 57.4",
  "5.7 3.4 59.9", "6.2 3.7 62.3", "6.9 4.1 64.8", "7.5 4.5 67.2",
].join("\n");

export const KNN_TEST_SAMPLE = [
  "1.4 0.5 39.1", "6.8 4.0 64.2", "12.9 9.5 118.6",
].join("\n");

/**
 * ML-2 — the box lane's own editable samples: a persisted bundle's
 * metadata block (the sidecar `save_model` writes, `feature_ranges`
 * inside) + three query rows (one below the box, one above it, one
 * inside).
 */
export const BOX_METADATA_SAMPLE = JSON.stringify(
  {
    name: "rf-solubility",
    task: "regression",
    features: ["molwt", "logp", "tpsa"],
    feature_ranges: {
      molwt: { min: 130.2, max: 614.6 },
      logp: { min: -2.1, max: 7.4 },
      tpsa: { min: 0.0, max: 155.9 },
    },
  },
  null,
  2,
);

export const BOX_ROWS_SAMPLE = [
  { molwt: 250.3, logp: 2.4, tpsa: 46.5 },
  { molwt: 720.9, logp: 1.1, tpsa: 88.0 },
  { molwt: 180.2, logp: -3.5, tpsa: 21.6 },
]
  .map((row) => JSON.stringify(row))
  .join("\n");

export function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const detail =
      typeof error.detail === "object" && error.detail !== null
        ? JSON.stringify(error.detail)
        : String(error.detail);
    return `API ${error.status}: ${detail}`;
  }
  return error instanceof Error ? error.message : String(error);
}

/**
 * Validate the hyperparameter overrides BEFORE any request fires
 * (§8.1): empty → null (the registry's own defaults); a JSON object
 * → the overrides; anything else → the thrown reason the inline
 * error renders verbatim.
 */
export function validateModelParams(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === "") {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (error) {
    throw new Error(
      `invalid JSON — ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    Array.isArray(parsed)
  ) {
    throw new Error(
      "model_params must be a JSON object of estimator parameter overrides, or empty for the registry's own defaults",
    );
  }
  return parsed as Record<string, unknown>;
}
