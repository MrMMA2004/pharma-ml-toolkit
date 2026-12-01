/** §22.5's sample inspector — the clicked row's own metadata.
 *
 * Extracted from the ML workspace verbatim (part21 §3.1): the point's
 * own row identity, SMILES when the dataset carried structures,
 * actual, predicted, residual, and the model/dataset context — never
 * a plot position or an array index.
 *
 * part23 §5.3 — the complete available record: when the answer
 * carried a probability block, the selected row's own class
 * probabilities ride along (the response-level block is positionally
 * aligned with the evaluation rows — the backend builds both over
 * the same first-rows range). The field stays hidden when the block
 * or the row position is absent — never a fabricated score.
 */
import { Button } from "@/components/ui/button";
import type {
  EvaluationRow,
  ProbabilitiesBlock,
} from "@/services/ml/client";

import { formatEvalValue } from "./formatValue";

export interface EvalRowInspectorProps {
  readonly row: EvaluationRow | null;
  readonly target: string;
  readonly task: string;
  readonly modelId: string;
  readonly datasetId: string | null;
  /** part23 §5.3 — the answer's probability block (optional). */
  readonly probabilities?: ProbabilitiesBlock | null;
  /** part23 §5.3 — the selected row's position in the evaluation
   *  rows (the stable mapping into the probability block). */
  readonly rowIndex?: number | null;
  readonly onClear: () => void;
}

/** The row's own class-probability readout, or null when absent. */
function formatProbabilities(
  probabilities: ProbabilitiesBlock | null | undefined,
  rowIndex: number | null | undefined,
): string | null {
  if (probabilities === null || probabilities === undefined) return null;
  if (rowIndex === null || rowIndex === undefined || rowIndex < 0) {
    return null;
  }
  const vector = probabilities.rows[rowIndex];
  if (vector === undefined) return null;
  return probabilities.classes
    .map((cls, i) => {
      const p = vector[i];
      return `${formatEvalValue(cls)}=${typeof p === "number" ? p.toFixed(3) : "—"}`;
    })
    .join(" · ");
}

export function EvalRowInspector({
  row,
  target,
  task,
  modelId,
  datasetId,
  probabilities,
  rowIndex,
  onClear,
}: EvalRowInspectorProps) {
  if (row === null) {
    return (
      <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">
        Click a point in the parity chart to inspect that sample&apos;s own
        metadata (row identity, SMILES when the dataset carried them,
        actual, predicted, residual, class probabilities when the
        answer carried them).
      </p>
    );
  }
  // part23 §5.3 — hidden (not “—”) when this answer carried no
  // probability block: an absent field never reads as a zero score
  const probabilityLine = formatProbabilities(probabilities, rowIndex);
  const fields: [string, string][] = [
    ["row", formatEvalValue(row.name)],
    ["SMILES", row.smiles ?? "—"],
    [`actual ${target}`, formatEvalValue(row.actual)],
    ["predicted", formatEvalValue(row.predicted)],
    ["residual", row.residual === null ? "—" : row.residual.toFixed(4)],
  ];
  if (probabilityLine !== null) {
    fields.push(["class probabilities", probabilityLine]);
  }
  fields.push(
    ["task", task],
    ["model", modelId],
    ["dataset", datasetId ?? "—"],
  );
  return (
    <div className="mt-3 rounded-lg border border-[var(--color-border)] bg-[var(--color-muted)] p-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-medium text-[var(--color-foreground)]">
          Selected sample (the point&apos;s own metadata)
        </p>
        <Button size="sm" variant="outline" onClick={onClear}>
          Clear
        </Button>
      </div>
      <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-4">
        {fields.map(([label, value]) => (
          <div key={label} className="min-w-0">
            <dt className="text-[10px] uppercase tracking-wide text-[var(--color-muted-foreground)]">
              {label}
            </dt>
            <dd
              className="truncate text-[11px] font-medium text-[var(--color-foreground)]"
              title={value}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
