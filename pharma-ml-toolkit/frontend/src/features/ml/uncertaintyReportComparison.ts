/**
 * Offline comparison for saved split-conformal uncertainty reports.
 *
 * The validation and comparison semantics mirror
 * pharmaml.ml.provenance.compare_uncertainty_reports. Files are parsed
 * locally in WebView2; report contents are never uploaded to the API.
 */
export type UncertaintyReportComparison = Readonly<{
  same_input_bytes_by_partition: Readonly<{
    train: boolean;
    calibration: boolean;
    test: boolean;
  }>;
  same_workflow: boolean;
  same_parameters: boolean;
  same_environment: boolean;
  metrics: Readonly<Record<string, Readonly<{ first: unknown; second: unknown }>>> | null;
  notice: string;
}>;

type JsonRecord = Record<string, unknown>;
type Partition = "train" | "calibration" | "test";

const PARTITIONS: readonly Partition[] = ["train", "calibration", "test"];
const METRICS = ["coverage", "mean_width", "mean_set_size", "n_empty_sets", "n_test"] as const;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function canonicalJson(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "string") return JSON.stringify(value) ?? '""';
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    return `[${value.map((entry) => canonicalJson(entry)).join(",")}]`;
  }
  if (isRecord(value)) {
    return `{${Object.keys(value).sort().map((key) =>
      `${JSON.stringify(key)}:${canonicalJson(value[key])}`,
    ).join(",")}}`;
  }
  throw new Error("Report contains a value that is not valid JSON.");
}

function requireReportRecord(value: unknown, label: string): JsonRecord {
  if (!isRecord(value)) {
    throw new Error(`${label} must be a JSON object.`);
  }
  const provenance = value["provenance"];
  if (!isRecord(provenance)) {
    throw new Error(`${label} lacks uncertainty-run provenance.`);
  }
  if (provenance["schema"] !== "pharmaml-uncertainty-run/1") {
    throw new Error(`${label} uses an unsupported uncertainty-report schema.`);
  }
  const inputs = provenance["inputs"];
  const parameters = provenance["parameters"];
  const environment = provenance["environment"];
  if (!isRecord(inputs) || !isRecord(parameters) ||
      typeof parameters["workflow"] !== "string" || !isRecord(environment)) {
    throw new Error(`${label} has invalid uncertainty-run provenance.`);
  }
  for (const partition of PARTITIONS) {
    const input = inputs[partition];
    if (!isRecord(input) || typeof input["sha256"] !== "string") {
      throw new Error(`${label} is missing a valid ${partition} input SHA-256.`);
    }
  }
  return value;
}

export function compareUncertaintyReports(
  firstValue: unknown,
  secondValue: unknown,
): UncertaintyReportComparison {
  const first = requireReportRecord(firstValue, "First report");
  const second = requireReportRecord(secondValue, "Second report");
  const firstProvenance = first["provenance"] as JsonRecord;
  const secondProvenance = second["provenance"] as JsonRecord;
  const firstInputs = firstProvenance["inputs"] as JsonRecord;
  const secondInputs = secondProvenance["inputs"] as JsonRecord;
  const firstParameters = firstProvenance["parameters"] as JsonRecord;
  const secondParameters = secondProvenance["parameters"] as JsonRecord;
  const firstEnvironment = firstProvenance["environment"];
  const secondEnvironment = secondProvenance["environment"];
  const sameWorkflow = firstParameters["workflow"] === secondParameters["workflow"];

  const sameInputs = {
    train: (firstInputs["train"] as JsonRecord)["sha256"] === (secondInputs["train"] as JsonRecord)["sha256"],
    calibration: (firstInputs["calibration"] as JsonRecord)["sha256"] === (secondInputs["calibration"] as JsonRecord)["sha256"],
    test: (firstInputs["test"] as JsonRecord)["sha256"] === (secondInputs["test"] as JsonRecord)["sha256"],
  };

  const metrics = sameWorkflow
    ? Object.fromEntries(METRICS.map((metric) => [
        metric,
        {
          first: first[metric] ?? null,
          second: second[metric] ?? null,
        },
      ]))
    : null;

  return {
    same_input_bytes_by_partition: sameInputs,
    same_workflow: sameWorkflow,
    same_parameters: canonicalJson(firstParameters) === canonicalJson(secondParameters),
    same_environment: canonicalJson(firstEnvironment) === canonicalJson(secondEnvironment),
    metrics,
    notice: "Unsigned records; matching metadata does not prove reproducibility, independence or validity.",
  };
}
