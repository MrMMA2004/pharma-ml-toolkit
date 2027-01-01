/**
 * part35 Phase 4 queue item 8 — the offline-first external connector
 * client.
 *
 * `POST /api/v1/connectors/pubchem/import` and
 * `POST /api/v1/connectors/chembl/import` map a local compound CSV dump
 * through `pharmaml.connectors` (no network call happens on the server).
 * The mapped table is cached as a downloadable CSV artifact, and is
 * registered as a dataset only when the caller names a target column.
 * This module sends the multipart body and parses the answer into typed
 * fields; every scientific value comes from the backend.
 */

import { api } from "@/services/api/client";
import {
  parseDatasetView,
  type DatasetView,
} from "@/services/datasets/client";

/** The cached mapped-CSV artifact view (the subset the panel reads). */
export interface ConnectorArtifactView {
  readonly artifact_id: string;
  readonly filename: string;
  readonly content_type: string;
  readonly size_bytes: number;
  readonly sha256: string;
  readonly download_url: string;
}

/** Optional source-column mapping; blank strings disable a column. */
export interface ConnectorImportOptions {
  readonly smilesColumn?: string;
  readonly cidColumn?: string;
  readonly chemblIdColumn?: string;
  readonly nameColumn?: string;
  readonly molecularFormulaColumn?: string;
  readonly molecularWeightColumn?: string;
  readonly inchiColumn?: string;
  readonly inchiKeyColumn?: string;
  readonly target?: string;
  readonly task?: string;
}

/** The `POST .../import` answer (same shape for both dump families). */
export interface PubchemImportResult {
  readonly connector: string;
  readonly source_filename: string;
  readonly rows_in: number;
  readonly rows_out: number;
  readonly rows_dropped_missing_smiles: number;
  readonly columns: readonly string[];
  readonly mapping: Readonly<Record<string, string>>;
  readonly preview: readonly Readonly<Record<string, unknown>>[];
  readonly artifact: ConnectorArtifactView;
  readonly dataset: DatasetView | null;
  readonly target: string | null;
  readonly note: string;
  readonly engine: string;
}

function asText(value: unknown, label: string): string {
  if (typeof value !== "string") {
    throw new Error(`${label} is not a string`);
  }
  return value;
}

function asCount(value: unknown, label: string): number {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new Error(`${label} is not a number`);
  }
  return value;
}

function asRecord(value: unknown, label: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new Error(`${label} is not an object`);
  }
  return value as Record<string, unknown>;
}

function parseArtifact(raw: unknown): ConnectorArtifactView {
  const record = asRecord(raw, "connectors.importPubchemCsv artifact");
  return {
    artifact_id: asText(record["artifact_id"], "artifact_id"),
    filename: asText(record["filename"], "artifact filename"),
    content_type: asText(record["content_type"], "artifact content_type"),
    size_bytes: asCount(record["size_bytes"], "artifact size_bytes"),
    sha256: asText(record["sha256"], "artifact sha256"),
    download_url: asText(record["download_url"], "artifact download_url"),
  };
}

/** Parse the connector import answer; malformed fields throw. */
export function parsePubchemImportResult(raw: unknown): PubchemImportResult {
  const record = asRecord(raw, "connectors.importPubchemCsv answer");
  const columnsRaw = record["columns"];
  if (!Array.isArray(columnsRaw)) {
    throw new Error("connectors.importPubchemCsv columns is not a list");
  }
  const previewRaw = record["preview"];
  if (!Array.isArray(previewRaw)) {
    throw new Error("connectors.importPubchemCsv preview is not a list");
  }
  const mappingRaw = asRecord(record["mapping"], "connectors.mapping");
  const mapping: Record<string, string> = {};
  for (const [key, value] of Object.entries(mappingRaw)) {
    mapping[key] = asText(value, `mapping.${key}`);
  }
  const datasetRaw = record["dataset"];
  return {
    connector: asText(record["connector"], "connector"),
    source_filename: asText(record["source_filename"], "source_filename"),
    rows_in: asCount(record["rows_in"], "rows_in"),
    rows_out: asCount(record["rows_out"], "rows_out"),
    rows_dropped_missing_smiles: asCount(
      record["rows_dropped_missing_smiles"],
      "rows_dropped_missing_smiles",
    ),
    columns: columnsRaw.map((value) => asText(value, "columns[]")),
    mapping,
    preview: previewRaw.map((row, index) =>
      asRecord(row, `preview[${index}]`),
    ),
    artifact: parseArtifact(record["artifact"]),
    dataset:
      datasetRaw === null || datasetRaw === undefined
        ? null
        : parseDatasetView(datasetRaw, "connectors.importPubchemCsv dataset"),
    target:
      record["target"] === null || record["target"] === undefined
        ? null
        : asText(record["target"], "target"),
    note: asText(record["note"], "note"),
    engine: asText(record["engine"], "engine"),
  };
}

const SIGNAL_FIELDS: readonly (readonly [keyof ConnectorImportOptions, string])[] = [
  ["smilesColumn", "smiles_column"],
  ["cidColumn", "cid_column"],
  ["chemblIdColumn", "chembl_id_column"],
  ["nameColumn", "name_column"],
  ["molecularFormulaColumn", "molecular_formula_column"],
  ["molecularWeightColumn", "molecular_weight_column"],
  ["inchiColumn", "inchi_column"],
  ["inchiKeyColumn", "inchi_key_column"],
  ["target", "target"],
  ["task", "task"],
];

async function postImport(
  path: string,
  file: File,
  options?: ConnectorImportOptions,
): Promise<PubchemImportResult> {
  const form = new FormData();
  form.append("file", file, file.name);
  for (const [option, field] of SIGNAL_FIELDS) {
    const value = options?.[option];
    if (value !== undefined) {
      form.append(field, value);
    }
  }
  const raw = await api.postForm(path, form);
  return parsePubchemImportResult(raw);
}

export const connectorsApi = {
  /**
   * `POST /api/v1/connectors/pubchem/import` — multipart local file
   * import through the real offline connector mapper.
   */
  async importPubchemCsv(
    file: File,
    options?: ConnectorImportOptions,
  ): Promise<PubchemImportResult> {
    return postImport("/api/v1/connectors/pubchem/import", file, options);
  },

  /**
   * `POST /api/v1/connectors/chembl/import` — multipart local file
   * import through the real offline ChEMBL molecule mapper.
   */
  async importChemblCsv(
    file: File,
    options?: ConnectorImportOptions,
  ): Promise<PubchemImportResult> {
    return postImport("/api/v1/connectors/chembl/import", file, options);
  },
};
