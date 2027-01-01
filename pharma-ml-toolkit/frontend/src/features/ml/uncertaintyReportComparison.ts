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
  nominal_coverage_targets: Readonly<{ first: number; second: number }>;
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

function requireNominalCoverageTarget(parameters: JsonRecord, label: string): number {
  const alpha = parameters["alpha"];
  if (typeof alpha !== "number" || !Number.isFinite(alpha) || alpha <= 0 || alpha >= 1) {
    throw new Error(`${label} has an invalid alpha; a finite value between 0 and 1 is required.`);
  }
  return 1 - alpha;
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
    nominal_coverage_targets: {
      first: requireNominalCoverageTarget(firstParameters, "First report"),
      second: requireNominalCoverageTarget(secondParameters, "Second report"),
    },
    same_parameters: canonicalJson(firstParameters) === canonicalJson(secondParameters),
    same_environment: canonicalJson(firstEnvironment) === canonicalJson(secondEnvironment),
    metrics,
    notice: "Unsigned records; matching metadata does not prove reproducibility, independence or validity.",
  };
}

/**
 * r782 — the cross-run metric deltas (brainstorm item 9).
 *
 * The comparison table already carries the first/second metric values;
 * these rows add the honest movement between the two saved runs:
 * the numeric delta (second minus first) and its direction under the
 * metric's own orientation. Coverage is better when it moves TOWARD the
 * nominal target; widths, set sizes and empty sets are better when
 * they shrink; n_test is a scale, not a quality, so it stays neutral.
 */
const LOWER_IS_BETTER = new Set(["mean_width", "mean_set_size", "n_empty_sets"]);
const NEUTRAL_METRICS = new Set(["n_test"]);

export type DeltaDirection = "improved" | "regressed" | "unchanged" | "unknown";

/** One metric delta row for the cross-run comparison table. */
export interface ComparisonMetricDelta {
  readonly metric: string;
  readonly first: number | null;
  readonly second: number | null;
  /** `second - first` when both sides are finite numbers, else null. */
  readonly delta: number | null;
  /** Each run's nominal coverage target (1 - alpha); null for other metrics. */
  readonly nominal_target: Readonly<{ first: number; second: number }> | null;
  readonly direction: DeltaDirection;
}

function finiteNumberOr(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function deltaDirection(
  metric: string,
  delta: number | null,
  first: number | null,
  second: number | null,
  nominalTarget: Readonly<{ first: number; second: number }> | null,
): DeltaDirection {
  if (metric === "coverage") {
    if (first === null || second === null || nominalTarget === null) return "unknown";
    // Coverage is a target-alignment diagnostic, not a monotonic reward.
    // Increasing past 1-alpha can be over-coverage, not improvement.
    const firstGap = Math.abs(first - nominalTarget.first);
    const secondGap = Math.abs(second - nominalTarget.second);
    const improvement = firstGap - secondGap;
    if (Math.abs(improvement) <= 1e-12) return "unchanged";
    return improvement > 0 ? "improved" : "regressed";
  }
  if (delta === null) return "unknown";
  if (delta === 0 || NEUTRAL_METRICS.has(metric)) return "unchanged";
  const better = LOWER_IS_BETTER.has(metric) ? delta < 0 : delta > 0;
  return better ? "improved" : "regressed";
}

/** Compute the per-metric movement between the two compared runs. */
export function comparisonDeltas(
  comparison: UncertaintyReportComparison,
): readonly ComparisonMetricDelta[] {
  if (comparison.metrics === null) return [];
  return Object.entries(comparison.metrics).map(([metric, values]) => {
    const first = finiteNumberOr(values.first);
    const second = finiteNumberOr(values.second);
    const delta =
      first !== null && second !== null ? second - first : null;
    const nominalTarget = metric === "coverage" ? comparison.nominal_coverage_targets : null;
    return {
      metric,
      first,
      second,
      delta,
      nominal_target: nominalTarget,
      direction: deltaDirection(metric, delta, first, second, nominalTarget),
    };
  });
}

/** The overall cross-run verdict for the comparison card. */
export type CrossRunVerdict = Readonly<{
  /** Every provenance lane matched (inputs, workflow, parameters, environment). */
  readonly same_provenance: boolean;
  /** How many metric rows moved in each direction (null when metrics are incomparable). */
  readonly improved: number | null;
  readonly regressed: number | null;
  readonly unchanged: number | null;
  /** One honest sentence for the card header. */
  readonly summary: string;
}>;

/** Summarize the comparison: provenance parity plus metric movement. */
export function crossRunVerdict(
  comparison: UncertaintyReportComparison,
): CrossRunVerdict {
  const sameProvenance =
    comparison.same_workflow &&
    comparison.same_parameters &&
    comparison.same_environment &&
    comparison.same_input_bytes_by_partition.train &&
    comparison.same_input_bytes_by_partition.calibration &&
    comparison.same_input_bytes_by_partition.test;
  const deltas = comparisonDeltas(comparison);
  if (deltas.length === 0) {
    return {
      same_provenance: sameProvenance,
      improved: null,
      regressed: null,
      unchanged: null,
      summary: sameProvenance
        ? "The two runs share identical provenance; no comparable metrics were reported."
        : "The two runs differ in provenance; metrics are not directly comparable.",
    };
  }
  const improved = deltas.filter((row) => row.direction === "improved").length;
  const regressed = deltas.filter((row) => row.direction === "regressed").length;
  const unchanged = deltas.filter((row) => row.direction === "unchanged").length;
  const prefix = sameProvenance
    ? "Same inputs, workflow, parameters and environment"
    : "Provenance differs between the runs";
  return {
    same_provenance: sameProvenance,
    improved,
    regressed,
    unchanged,
    summary: `${prefix}: ${improved} metric(s) improved, ${regressed} regressed, ${unchanged} unchanged.`,
  };
}
