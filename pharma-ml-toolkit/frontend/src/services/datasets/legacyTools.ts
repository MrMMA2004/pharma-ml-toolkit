import { api } from "@/services/api/client";
import {
  parseArtifactView,
  type ArtifactView,
} from "@/services/artifacts/client";

export interface TableCompareOptions {
  readonly secondDatasetId: string;
  readonly column: string;
  readonly secondColumn?: string;
  readonly normalize: boolean;
  readonly stripExtension: boolean;
  readonly lowercase: boolean;
}

export interface TableCompareResult {
  readonly summary: {
    readonly common: number;
    readonly only_in_a: number;
    readonly only_in_b: number;
  };
  readonly rows: {
    readonly common: readonly string[];
    readonly only_in_first: readonly string[];
    readonly only_in_second: readonly string[];
  };
  readonly truncated: {
    readonly common: boolean;
    readonly only_in_first: boolean;
    readonly only_in_second: boolean;
  };
  readonly identity_semantics: string;
  readonly artifact: ArtifactView;
}

export interface AnnotateSmilesOptions {
  readonly referenceDatasetId: string;
  readonly nameColumns: readonly string[];
  readonly referenceNameColumn: string;
  readonly referenceSmilesColumn: string;
  readonly suffix?: string;
}

export interface AnnotateSmilesResult {
  readonly rows: number;
  readonly added_columns: readonly string[];
  readonly mapped_cells: number;
  readonly unmatched_cells: number;
  readonly source_dataset_id: string;
  readonly reference_dataset_id: string;
  readonly artifact: ArtifactView;
}

export interface ApprovedDrugsOptions {
  readonly drugColumn: string;
  readonly approvalColumn: string;
  readonly approvalStatus: string;
}

export interface ApprovedDrugsResult {
  readonly count: number;
  readonly drug_names: readonly string[];
  readonly truncated: boolean;
  readonly csv_artifact: ArtifactView;
  readonly docx_artifact: ArtifactView;
}

function object(raw: unknown, label: string): Record<string, unknown> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(label + " is not an object");
  }
  return raw as Record<string, unknown>;
}

function number(raw: unknown, label: string): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    throw new Error(label + " is not a finite number");
  }
  return raw;
}

function strings(raw: unknown, label: string): readonly string[] {
  if (!Array.isArray(raw) || !raw.every((item) => typeof item === "string")) {
    throw new Error(label + " is not a string array");
  }
  return raw;
}

function artifact(raw: unknown, label: string): ArtifactView {
  return parseArtifactView(raw, label);
}

export const legacyDatasetToolsApi = {
  async compare(datasetId: string, options: TableCompareOptions): Promise<TableCompareResult> {
    const raw = object(
      await api.post(
        `/api/v1/datasets/${encodeURIComponent(datasetId)}/compare`,
        {
          second_dataset_id: options.secondDatasetId,
          column: options.column,
          second_column: options.secondColumn || options.column,
          normalize: options.normalize,
          strip_extension: options.stripExtension,
          lowercase: options.lowercase,
        },
      ),
      "table comparison",
    );
    const summaryRaw = object(raw["summary"], "table comparison summary");
    const rowsRaw = object(raw["rows"], "table comparison rows");
    const truncatedRaw = object(raw["truncated"], "table comparison truncation");
    const summary = {
      common: number(summaryRaw["common"], "common count"),
      only_in_a: number(summaryRaw["only_in_a"], "only_in_a count"),
      only_in_b: number(summaryRaw["only_in_b"], "only_in_b count"),
    };
    const rows = {
      common: strings(rowsRaw["common"], "common rows"),
      only_in_first: strings(rowsRaw["only_in_first"], "first-only rows"),
      only_in_second: strings(rowsRaw["only_in_second"], "second-only rows"),
    };
    const truncated = {
      common: Boolean(truncatedRaw["common"]),
      only_in_first: Boolean(truncatedRaw["only_in_first"]),
      only_in_second: Boolean(truncatedRaw["only_in_second"]),
    };
    const identitySemantics = raw["identity_semantics"];
    if (typeof identitySemantics !== "string") {
      throw new Error("table comparison identity semantics are missing");
    }
    return {
      summary,
      rows,
      truncated,
      identity_semantics: identitySemantics,
      artifact: artifact(raw["artifact"], "table comparison artifact"),
    };
  },

  async annotate(datasetId: string, options: AnnotateSmilesOptions): Promise<AnnotateSmilesResult> {
    const raw = object(
      await api.post(
        `/api/v1/datasets/${encodeURIComponent(datasetId)}/annotate-smiles`,
        {
          reference_dataset_id: options.referenceDatasetId,
          name_columns: [...options.nameColumns],
          reference_name_column: options.referenceNameColumn,
          reference_smiles_column: options.referenceSmilesColumn,
          suffix: options.suffix ?? "_SMILES",
        },
      ),
      "SMILES annotation",
    );
    return {
      rows: number(raw["rows"], "annotation row count"),
      added_columns: strings(raw["added_columns"], "annotation columns"),
      mapped_cells: number(raw["mapped_cells"], "mapped cell count"),
      unmatched_cells: number(raw["unmatched_cells"], "unmatched cell count"),
      source_dataset_id: String(raw["source_dataset_id"] ?? ""),
      reference_dataset_id: String(raw["reference_dataset_id"] ?? ""),
      artifact: artifact(raw["artifact"], "annotation artifact"),
    };
  },

  async approvedDrugs(datasetId: string, options: ApprovedDrugsOptions): Promise<ApprovedDrugsResult> {
    const raw = object(
      await api.post(
        `/api/v1/datasets/${encodeURIComponent(datasetId)}/approved-drugs`,
        {
          drug_column: options.drugColumn,
          approval_column: options.approvalColumn,
          approval_status: options.approvalStatus,
        },
      ),
      "approved drugs report",
    );
    return {
      count: number(raw["count"], "approved drug count"),
      drug_names: strings(raw["drug_names"], "approved drug names"),
      truncated: Boolean(raw["truncated"]),
      csv_artifact: artifact(raw["csv_artifact"], "approved drugs CSV artifact"),
      docx_artifact: artifact(raw["docx_artifact"], "approved drugs DOCX artifact"),
    };
  },
};
