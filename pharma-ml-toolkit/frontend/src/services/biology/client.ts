import { api } from "@/services/api/client";

export type CellLineAnalysisOperation =
  | "screen-audit"
  | "sensitivity-matrix"
  | "variable-genes"
  | "biomarkers";

export interface CellLineAnalysisRequest {
  readonly operation: CellLineAnalysisOperation;
  readonly screen_dataset_id?: string;
  readonly expression_dataset_id?: string;
  readonly cell_column?: string;
  readonly compound_column?: string;
  readonly tissue_column?: string | null;
  readonly metrics?: readonly string[];
  readonly metric?: string;
  readonly compound?: string;
  readonly sensitive_quantile?: number;
  readonly resistant_quantile?: number;
  readonly lower_is_sensitive?: boolean;
  readonly expression_cell_column?: string;
  readonly top_n?: number;
  readonly method?: "spearman" | "pearson";
  readonly log_transform?: boolean;
  readonly z_score?: boolean;
  readonly impute_strategy?: "none" | "median" | "mean";
  readonly fdr_alpha?: number;
  readonly min_cell_lines?: number;
}

export type CellLineAnalysisResponse = Readonly<Record<string, unknown>> & {
  readonly operation: CellLineAnalysisOperation;
};

/** Dataset-backed cell-line analysis; never uses the synthetic demo screen. */
export const biologyApi = {
  analyze: (request: CellLineAnalysisRequest) =>
    api.post<CellLineAnalysisResponse>("/api/v1/biology/analyze", request),
};
