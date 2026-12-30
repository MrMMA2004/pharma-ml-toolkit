/**
 * Image Lab matrix projection — bounded, read-only view over a registered dataset.
 * The source dataset remains the authority; the client never creates a second copy.
 */

import { api } from "@/services/api/client";

export interface ImageLabMatrixRequest {
  readonly dataset_id: string;
  readonly columns: readonly string[];
  readonly row_label?: string | null;
  readonly row_limit?: number;
  readonly standardize?: boolean;
}



export interface ImageLabAssayRequest {
  readonly dataset_id: string;
  readonly plate_id_column: string;
  readonly well_column: string;
  readonly cell_line_column: string;
  readonly treatment_column: string;
  readonly concentration_column: string;
  readonly replicate_column: string;
  readonly readout_column: string;
  readonly control_type_column: string;
  readonly plate_format: "96" | "384" | "1536";
  readonly normalization_method: "percent_of_vehicle" | "z_score_vehicle";
  readonly positive_control_direction: "lower" | "higher";
  readonly sample_label: string;
  readonly vehicle_label: string;
  readonly positive_label: string;
  readonly blank_label: string | null;
  readonly readout_unit: string;
  readonly concentration_unit: string;
}

export interface ImageLabAssayResponse {
  readonly dataset_id: string;
  readonly dataset_name: string;
  readonly plate_format: string;
  readonly normalization_method: string;
  readonly normalization_formula: string;
  readonly positive_control_direction: string;
  readonly readout_unit: string;
  readonly concentration_unit: string;
  readonly n_wells: number;
  readonly n_samples: number;
  readonly grouping: readonly string[];
  readonly qc: readonly Record<string, unknown>[];
  readonly wells: readonly Record<string, unknown>[];
  readonly limitations: readonly string[];
  readonly source_immutable: true;
}

export interface ImageLabMatrixResponse {
  readonly dataset_id: string;
  readonly dataset_name: string;
  readonly columns: readonly string[];
  readonly row_labels: readonly string[];
  readonly matrix: readonly (readonly (number | null)[])[];
  readonly source_rows: number;
  readonly n_rows: number;
  readonly n_columns: number;
  readonly missing_cells: number;
  readonly truncated: boolean;
  readonly standardization: "none" | "z-score per selected column";
  readonly notes: readonly string[];
  readonly source_immutable: true;
}

function object(raw: unknown, what: string): Record<string, unknown> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(`${what}: expected object`);
  }
  return raw as Record<string, unknown>;
}

function integer(raw: unknown, what: string): number {
  if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 0) {
    throw new Error(`${what}: expected a non-negative integer`);
  }
  return raw;
}

export const imageLabApi = {
  async normalizeAssay(request: ImageLabAssayRequest): Promise<ImageLabAssayResponse> {
    const raw = object(
      await api.post<unknown>("/api/v1/visualization/image-lab/normalize", request),
      "Image Lab plate assay normalization",
    );
    if (
      !Array.isArray(raw["wells"]) ||
      !Array.isArray(raw["qc"]) ||
      raw["source_immutable"] !== true ||
      typeof raw["normalization_formula"] !== "string"
    ) {
      throw new Error("Image Lab assay response is missing well, QC or source-immutability data.");
    }
    return raw as unknown as ImageLabAssayResponse;
  },
  async matrix(request: ImageLabMatrixRequest): Promise<ImageLabMatrixResponse> {
    if (request.columns.length < 2 || request.columns.length > 40) {
      throw new Error("Image Lab requires 2–40 numeric columns.");
    }
    const raw = object(
      await api.post<unknown>("/api/v1/visualization/matrix", request),
      "Image Lab matrix",
    );
    const columns = raw["columns"];
    const rowLabels = raw["row_labels"];
    const matrix = raw["matrix"];
    if (
      !Array.isArray(columns) ||
      !columns.every((item) => typeof item === "string") ||
      !Array.isArray(rowLabels) ||
      !rowLabels.every((item) => typeof item === "string") ||
      !Array.isArray(matrix) ||
      !matrix.every(
        (row) =>
          Array.isArray(row) &&
          row.length === columns.length &&
          row.every((cell) => cell === null || (typeof cell === "number" && Number.isFinite(cell))),
      )
    ) {
      throw new Error("Image Lab matrix: invalid row/column/value alignment.");
    }
    if (matrix.length !== rowLabels.length || raw["source_immutable"] !== true) {
      throw new Error("Image Lab matrix: invalid row identity or source-mutation contract.");
    }
    const standardization = raw["standardization"];
    if (standardization !== "none" && standardization !== "z-score per selected column") {
      throw new Error("Image Lab matrix: unsupported standardization label.");
    }
    return {
      dataset_id: String(raw["dataset_id"] ?? ""),
      dataset_name: String(raw["dataset_name"] ?? ""),
      columns,
      row_labels: rowLabels,
      matrix,
      source_rows: integer(raw["source_rows"], "source_rows"),
      n_rows: integer(raw["n_rows"], "n_rows"),
      n_columns: integer(raw["n_columns"], "n_columns"),
      missing_cells: integer(raw["missing_cells"], "missing_cells"),
      truncated: raw["truncated"] === true,
      standardization,
      notes: Array.isArray(raw["notes"])
        ? raw["notes"].filter((item): item is string => typeof item === "string")
        : [],
      source_immutable: true,
    };
  },
};
