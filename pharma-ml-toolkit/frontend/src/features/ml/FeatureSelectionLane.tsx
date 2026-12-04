/**
 * The part25 Phase-3 lane — the leakage-safe Top-K feature selection
 * over the REAL backend (`POST /api/v1/ml/feature-selection`, the
 * r426 connect-up: the lane's first SPA consumer).
 *
 * The phase's own honesty rules are the lane's visual language:
 * supervised methods (f_classif / mutual_info) select INSIDE each CV
 * fold — never on the full dataset — and the report says so;
 * unsupervised methods (variance / redundancy) paint their
 * NO-predictive-relevance claim plainly, with the redundancy lane's
 * honest fewer-than-k reason when correlated copies are pruned. `k`
 * is validated (never clamped) exactly like the backend's own bound;
 * a 422 surfaces verbatim in the banner.
 */

import { useCallback, useState } from "react";
import { ListFilter } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { DatasetView } from "@/services/datasets/client";
import {
  mlApi,
  type TopKReportView,
} from "@/services/ml/client";

const SELECT_CLASS =
  "rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm";
const INPUT_CLASS =
  "w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm";

const METHODS = [
  { value: "f_classif", label: "f_classif (supervised, fold-aware)" },
  { value: "mutual_info", label: "mutual_info (supervised, fold-aware)" },
  { value: "variance", label: "variance (unsupervised)" },
  { value: "redundancy", label: "redundancy (unsupervised, |r| pruning)" },
] as const;

type MethodValue = (typeof METHODS)[number]["value"];

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function FeatureSelectionLane({
  selected,
}: {
  readonly selected: DatasetView | null;
}) {
  const [method, setMethod] = useState<MethodValue>("f_classif");
  const [kText, setKText] = useState("5");
  const [cvText, setCvText] = useState("5");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<TopKReportView | null>(null);

  const run = useCallback(async () => {
    if (selected === null) {
      setError("select a dataset first — the selection runs over the registered frame");
      return;
    }
    const k = Number(kText.trim());
    if (!Number.isInteger(k) || k < 1) {
      setError("k must be a positive integer (the backend validates, never clamps)");
      return;
    }
    const cv = Number(cvText.trim());
    if (!Number.isInteger(cv) || cv < 2 || cv > 10) {
      setError("cv must be an integer in [2, 10] (the route's own bound)");
      return;
    }
    setBusy(true);
    setError(null);
    setReport(null);
    try {
      const response = await mlApi.featureSelection({
        datasetId: selected.dataset_id,
        k,
        method,
        cv,
        mode: "sync",
      });
      if (response.mode === "sync") {
        setReport(response.report);
      }
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }, [selected, kText, cvText, method]);

  const supervised = method === "f_classif" || method === "mutual_info";

  return (
    <Card>
      <CardHeader>
        <ListFilter aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
        <CardTitle className="text-base">
          Feature selection — the leakage-safe Top-K lane
        </CardTitle>
        <CardDescription>
          part25 Phase 3 over the registered dataset: supervised
          methods select INSIDE each CV fold (the held-out rows never
          influence the selection); unsupervised methods never claim
          predictive relevance. The report carries the per-fold
          selections, the frequency table and the engine version.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-[var(--color-muted-foreground)]">
            Method
            <select
              value={method}
              onChange={(event) => setMethod(event.target.value as MethodValue)}
              className={`ml-2 ${SELECT_CLASS}`}
              aria-label="The selection method"
            >
              {METHODS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            k
            <input
              value={kText}
              onChange={(event) => setKText(event.target.value)}
              className={`ml-2 ${INPUT_CLASS}`}
              aria-label="The top-k bound"
            />
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            cv (supervised only)
            <input
              value={cvText}
              onChange={(event) => setCvText(event.target.value)}
              disabled={!supervised}
              className={`ml-2 ${INPUT_CLASS} disabled:opacity-50`}
              aria-label="The cross-validation fold count"
            />
          </label>
          <Button
            size="sm"
            onClick={() => void run()}
            disabled={busy || selected === null}
          >
            {busy ? "Selecting…" : "Run the selection (sync)"}
          </Button>
        </div>
        {selected === null ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            Select a dataset first — the selection runs over the
            registered frame&rsquo;s numeric feature matrix.
          </p>
        ) : null}
        {error !== null ? (
          <div
            role="alert"
            className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-300"
          >
            {error}
          </div>
        ) : null}
        {report !== null ? (
          <div className="grid gap-3">
            <p className="text-sm text-[var(--color-foreground)]">
              <span className="font-semibold">
                {report.selectedColumns.length} column(s) selected in{" "}
                {supervised ? "every fold" : "the full-frame pass"}
              </span>{" "}
              — method <span className="font-mono">{report.method}</span> · k{" "}
              {report.k}
              {report.cv !== null ? ` · cv ${report.cv}` : ""} · engine{" "}
              {report.engineVersion}
            </p>
            {report.selectedColumns.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {report.selectedColumns.map((name) => (
                  <span
                    key={name}
                    className="rounded-full bg-[var(--color-muted)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--color-foreground)]"
                  >
                    {name}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-sm text-[var(--color-muted-foreground)]">
                No column survived every fold — the frequency table below
                shows each column&rsquo;s own count.
              </p>
            )}
            <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
              <div className="max-h-64 overflow-auto">
                <table
                  className="w-full text-left text-xs"
                  aria-label="The selection frequency table"
                >
                  <thead className="sticky top-0 bg-[var(--color-muted)] text-[var(--color-muted-foreground)]">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        Feature
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {supervised ? "Folds selected" : "Variance score"}
                      </th>
                      {supervised ? (
                        <th scope="col" className="px-3 py-2 font-medium">
                          Per-fold sets
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {report.frequency.map((row) => (
                      <tr key={row.feature}>
                        <td className="px-3 py-1.5 font-mono">{row.feature}</td>
                        <td className="px-3 py-1.5 tabular-nums">
                          {supervised
                            ? `${row.foldsSelected}/${report.cv ?? "cv"}`
                            : report.scores?.[row.feature]?.toFixed(4) ?? "—"}
                        </td>
                        {supervised ? (
                          <td className="px-3 py-1.5 font-mono text-[11px] text-[var(--color-muted-foreground)]">
                            {report.perFold
                              .filter((fold) => fold.selected.includes(row.feature))
                              .map((fold) => fold.fold)
                              .join(", ") || "never"}
                          </td>
                        ) : null}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {report.selectionNote}
              {report.fewerThanKReason !== null ? (
                <span className="mt-1 block text-amber-600 dark:text-amber-400">
                  {report.fewerThanKReason}
                </span>
              ) : null}
              {report.claimsPredictiveRelevance ? null : (
                <span className="mt-1 block">
                  No predictive relevance is claimed for this method — a
                  high-variance or non-redundant feature is not an
                  informative one.
                </span>
              )}
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
