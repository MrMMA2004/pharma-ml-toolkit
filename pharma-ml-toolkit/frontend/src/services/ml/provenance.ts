/**
 * Local Studio reproducibility/provenance client.
 *
 * The four routes are read-only metadata, an unsigned user declaration,
 * and two JSON-only comparators. No model artifact is unpickled and no
 * manifest is executed. Request DTOs come from the generated OpenAPI contract.
 */
import { api } from "@/services/api/client";
import { parseArtifactView, type ArtifactView } from "@/services/artifacts/client";
import type { components } from "@/types/api.d";

type DeclaredManifestRequest =
  components["schemas"]["DeclaredExperimentManifestRequest"];
type CompareManifestRequest = components["schemas"]["CompareManifestRecordsRequest"];
type CompareTrainingRecordsRequest = components["schemas"]["CompareTrainingRecordsRequest"];

export type JsonRecord = Record<string, unknown>;

export interface EnvironmentCard extends JsonRecord {
  readonly schema: "pharmaml-environment-card/1";
}

export interface DeclaredManifestResponse {
  readonly manifest: JsonRecord;
  readonly artifact: ArtifactView;
  readonly scientificNote: string;
}

export type ManifestComparison = Readonly<Record<string, unknown>>;
export type TrainingRecordComparison = Readonly<Record<string, unknown>>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireRecord(value: unknown, label: string): JsonRecord {
  if (!isRecord(value)) {
    throw new Error(label + " must be a JSON object.");
  }
  return value;
}

function requireString(value: unknown, label: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error(label + " is missing or invalid.");
  }
  return value;
}

function parseComparison(
  value: unknown,
  label: string,
  booleanFields: readonly string[],
): Readonly<Record<string, unknown>> {
  const result = requireRecord(value, label);
  for (const field of booleanFields) {
    if (typeof result[field] !== "boolean") {
      throw new Error(label + " returned an invalid " + field + " flag.");
    }
  }
  requireString(result["notice"], label + " notice");
  return result;
}

const MANIFEST_COMPARISON_FLAGS = [
  "same_dataset_sha256",
  "same_parameters",
  "same_split_strategy",
  "same_environment",
] as const;

const TRAINING_COMPARISON_FLAGS = [
  "same_dataset_sha256",
  "same_input_processing",
  "same_split",
  "same_training",
  "same_model_artifact_sha256",
  "same_environment",
] as const;

export const mlProvenanceApi = {
  async environmentCard(): Promise<EnvironmentCard> {
    const raw = requireRecord(
      await api.get<unknown>("/api/v1/ml/provenance/environment"),
      "environment card",
    );
    if (raw["schema"] !== "pharmaml-environment-card/1") {
      throw new Error("The backend returned an unsupported environment-card schema.");
    }
    requireRecord(raw["python"], "environment python block");
    requireRecord(raw["platform"], "environment platform block");
    requireRecord(raw["packages"], "environment package block");
    return raw as EnvironmentCard;
  },

  async declaredManifest(
    request: DeclaredManifestRequest,
  ): Promise<DeclaredManifestResponse> {
    const raw = requireRecord(
      await api.post<unknown>(
        "/api/v1/ml/provenance/declared-manifest",
        request,
      ),
      "declared manifest response",
    );
    const manifest = requireRecord(raw["manifest"], "declared manifest");
    if (manifest["schema"] !== "pharmaml-experiment-manifest/1") {
      throw new Error("The backend returned an unsupported experiment-manifest schema.");
    }
    const artifact = parseArtifactView(
      raw["artifact"],
      "declared experiment manifest artifact",
    );
    const scientificNote = requireString(
      raw["scientific_note"],
      "declared manifest scientific note",
    );
    return { manifest, artifact, scientificNote };
  },

  async compareManifests(
    first: JsonRecord,
    second: JsonRecord,
  ): Promise<ManifestComparison> {
    const request: CompareManifestRequest = { first, second };
    const raw = await api.post<unknown>(
      "/api/v1/ml/provenance/compare-manifests",
      request,
    );
    return parseComparison(
      raw,
      "manifest comparison",
      MANIFEST_COMPARISON_FLAGS,
    );
  },

  async compareTrainingRecords(
    first: JsonRecord,
    second: JsonRecord,
  ): Promise<TrainingRecordComparison> {
    const request: CompareTrainingRecordsRequest = { first, second };
    const raw = await api.post<unknown>(
      "/api/v1/ml/provenance/compare-training-records",
      request,
    );
    return parseComparison(
      raw,
      "training-record comparison",
      TRAINING_COMPARISON_FLAGS,
    );
  },
};
