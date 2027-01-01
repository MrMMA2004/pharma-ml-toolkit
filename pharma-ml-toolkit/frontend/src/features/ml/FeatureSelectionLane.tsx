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

import { useCallback, useEffect, useRef, useState } from "react";
import { ListFilter } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useJob } from "@/hooks/useJobTracking";
import { jobsApi } from "@/services/jobs/client";
import {
  datasetsApi,
  type DatasetView,
} from "@/services/datasets/client";
import {
  mlApi,
  parseTopKReport,
  type TopKReportView,
} from "@/services/ml/client";
import { fmt, fmtN, useTranslation } from "@/services/i18n";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";

const SELECT_CLASS =
  "rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm";
const INPUT_CLASS =
  "w-20 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm";

// the route's own method vocabulary (the request tokens ride the request
// verbatim); the prose halves of the option labels ride the branch at the
// render site below (the mlReinforcement option-label precedent)
const METHODS = [
  "f_classif",
  "mutual_info",
  "variance",
  "redundancy",
] as const;

type MethodValue = (typeof METHODS)[number];

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export function FeatureSelectionLane({
  selected,
  onResult,
  onDerivedDataset,
}: {
  readonly selected: DatasetView | null;
  readonly onResult?: (payload: StageResultPayload | null) => void;
  readonly onDerivedDataset?: (dataset: DatasetView) => void;
}) {
  const [method, setMethod] = useState<MethodValue>(
    selected?.task === "regression" ? "mutual_info" : "f_classif",
  );
  const [runMode, setRunMode] = useState<"job" | "sync">("job");
  const [kText, setKText] = useState(() =>
    String(Math.min(5, selected?.feature_names.length ?? 5)),
  );
  const [kTouched, setKTouched] = useState(false);
  const [cvText, setCvText] = useState("5");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<TopKReportView | null>(null);
  const [reportSourceSha256, setReportSourceSha256] = useState<string | null>(null);
  const [applyBusy, setApplyBusy] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [appliedDataset, setAppliedDataset] = useState<DatasetView | null>(null);

  // (r778 heal — the 6f434334 TDZ discipline) the locale binding sits ABOVE
  // the effects that read it; the part36 seat's original placement below the
  // job effect read the binding before initialization in isolated tests.
  const { t } = useTranslation();
  const featureSelectionStrings = t.mlFeatureSelection;
  const supervised = method === "f_classif" || method === "mutual_info";

  useEffect(() => {
    if (selected === null || selected.target === null || selected.task === null) {
      if (supervised) setMethod("variance");
    } else if (selected.task === "regression" && method === "f_classif") {
      setMethod("mutual_info");
    }
    // Only adjust the untouched default when a dataset is first selected or
    // replaced. A user-entered k is never silently clamped.
    if (selected !== null && !kTouched) {
      setKText(String(Math.min(5, selected.feature_names.length)));
    }
  }, [
    selected?.dataset_id,
    selected?.feature_names.length,
    selected?.task,
    selected?.target,
    method,
    supervised,
    kTouched,
  ]);

  // (r778 heal — the part36 lane lifecycle restored onto the topk apply base,
  // the r777 union resolution) the job lane: the run may return a job ticket
  // instead of the sync report; the useJob tracker relays it, cancellation
  // rides the authoritative REST cancel, and the apply lane keeps the sync
  // provenance-bound base whole.
  const [jobId, setJobId] = useState<string | null>(null);
  const relayed = useRef(false);
  const jobSourceSha256 = useRef<string | null>(null);
  const { snapshot, cancel } = useJob(jobId);
  const jobView = snapshot?.view ?? null;
  const jobActive = jobView !== null && (
    jobView.state === "QUEUED" ||
    jobView.state === "RUNNING" ||
    jobView.state === "CANCELLATION_REQUESTED"
  );
  const jobCancellable = jobView !== null && (
    jobView.state === "QUEUED" || jobView.state === "RUNNING"
  );
  const jobPending =
    jobId !== null &&
    (jobView === null ||
      (jobView.state === "COMPLETED" &&
        jobView.result_ready &&
        report === null &&
        error === null));

  useEffect(() => {
    if (onResult === undefined) return;
    if (report === null) {
      onResult(null);
      return;
    }
    const rows: Record<string, unknown>[] = [
      {
        section: "top-k summary",
        dataset_id: report.datasetId,
        source_dataset_sha256: report.sourceDatasetSha256,
        target: report.target,
        task: report.task,
        n_rows: report.nRows,
        method: report.method,
        k: report.k,
        cv: report.cv,
        random_state: report.randomState,
        split_strategy: report.splitStrategy,
        split_fingerprint: report.splitFingerprint,
        selected_columns: [...report.selectedColumns],
        scores: report.scores,
        score_spread: report.scoreSpread,
        selection_note: report.selectionNote,
        claims_predictive_relevance: report.claimsPredictiveRelevance,
      },
      ...report.perFold.map((fold) => ({
        section: "top-k fold",
        fold: fold.fold,
        train_rows: fold.trainRows,
        validation_rows: fold.validationRows,
        train_indices_sha256: fold.trainIndicesSha256,
        validation_indices_sha256: fold.validationIndicesSha256,
        split_sha256: fold.splitSha256,
        selected: [...fold.selected],
        scores: fold.scores,
      })),
      ...report.frequency.map((entry) => ({
        feature: entry.feature,
        folds_selected: entry.foldsSelected,
        score: report.scores?.[entry.feature] ?? null,
        method: report.method,
        k: report.k,
        cv: report.cv,
        selected: report.selectedColumns.includes(entry.feature),
        claims_predictive_relevance: report.claimsPredictiveRelevance,
        selection_note: report.selectionNote,
        fewer_than_k_reason: report.fewerThanKReason,
      })),
    ];
    if (appliedDataset !== null) {
      rows.push({
        section: "applied feature selection",
        dataset_id: appliedDataset.dataset_id,
        dataset_name: appliedDataset.name,
        dataset_sha256: appliedDataset.sha256 ?? null,
        target: appliedDataset.target,
        task: appliedDataset.task,
        selected_columns: [...report.selectedColumns],
        source_dataset_id: report.datasetId,
      });
    }
    onResult({
      title: appliedDataset === null
        ? "Feature selection report"
        : "Feature selection and derived dataset",
      rows,
    });
  }, [report, appliedDataset, selected?.dataset_id, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  useEffect(() => {
    if (jobId === null || jobView === null) return;
    if (jobView.state === "FAILED") {
      setError(jobView.error ?? featureSelectionStrings.jobFailed);
      return;
    }
    if (jobView.state === "CANCELLED") {
      setError(featureSelectionStrings.jobCancelled);
      return;
    }
    if (jobView.state !== "COMPLETED" || !jobView.result_ready || relayed.current) {
      return;
    }
    relayed.current = true;
    void jobsApi
      .result(jobId)
      .then((response) => {
        setReport(parseTopKReport(response.result, "feature-selection job result"));
        setReportSourceSha256(jobSourceSha256.current);
        setError(null);
      })
      .catch((caught) => {
        setError(describeError(caught));
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- jobSourceSha256 rides the ref below
  }, [jobId, jobView, featureSelectionStrings]);

  // (part27 Phase 6, r535 — the thirty-rounds firing continuing) the ML
  // page's Feature Selection annex lane rides the live locale through the
  // ``mlFeatureSelection`` branch (the mlUnsupervised precedent — the
  // component itself binds the dictionary, so the MLPage mount at the
  // ``feature-selection`` stage needs no change): the card title with its
  // policy note, the method options' prose halves, the cv control's prose
  // half, the run button with its busy label, the client-side gating
  // pointers, the report lead's template with its two scope phrases, the
  // frequency table's headers, the never-fallback, and the
  // no-predictive-relevance honesty claim localize; the feature family
  // names, the request vocabulary (k, cv, the — method · k · cv · engine
  // echo tail), the aria-labels, and every backend VALUE (the selected
  // column names, the per-fold sets, the scores, the host's own
  // selection note and fewer-than-k reason) stay machine verbatim.

  const run = useCallback(async () => {
    if (selected === null) {
      setError(featureSelectionStrings.needDataset);
      return;
    }
    const k = Number(kText.trim());
    if (!Number.isInteger(k) || k < 1) {
      setError(featureSelectionStrings.kInvalid);
      return;
    }
    if (k > selected.feature_names.length) {
      setError(featureSelectionStrings.kExceedsFeatureCount);
      return;
    }
    if (supervised && (selected.target === null || selected.task === null)) {
      setError(featureSelectionStrings.needSupervisedTarget);
      return;
    }
    const cv = supervised ? Number(cvText.trim()) : null;
    if (supervised && (cv === null || !Number.isInteger(cv) || cv < 2 || cv > 10)) {
      setError(featureSelectionStrings.cvInvalid);
      return;
    }
    setBusy(true);
    setError(null);
    setReport(null);
    setReportSourceSha256(null);
    setAppliedDataset(null);
    setApplyError(null);
    setJobId(null);
    relayed.current = false;
    const sourceSha256 = selected.sha256 ?? null;
    jobSourceSha256.current = sourceSha256;
    try {
      const response = await mlApi.featureSelection({
        datasetId: selected.dataset_id,
        k,
        method,
        cv,
        mode: runMode,
      });
      if (response.mode === "sync") {
        setReport(response.report);
        setReportSourceSha256(sourceSha256);
      } else {
        setJobId(response.job.job_id);
      }
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
  }, [selected, kText, cvText, method, supervised, runMode, featureSelectionStrings]);

  const applySelection = useCallback(async () => {
    if (selected === null || report === null) {
      setApplyError("Run feature selection on a dataset before applying a selection.");
      return;
    }
    if (selected.target === null || selected.task === null) {
      setApplyError(
        "Applying a Top-K projection requires a registered target and task. Unsupervised selection without a target remains available for inspection only.",
      );
      return;
    }
    if (
      !reportSourceSha256 ||
      !selected.sha256 ||
      selected.sha256 !== reportSourceSha256
    ) {
      setApplyError(
        "The dataset content changed after this Top-K report was produced, or its source SHA-256 is unavailable. Re-run feature selection before applying.",
      );
      return;
    }
    if (report.selectedColumns.length === 0) {
      setApplyError("No stable feature columns survived selection; no derived dataset was created.");
      return;
    }
    setApplyBusy(true);
    setApplyError(null);
    try {
      const result = await datasetsApi.projectFeatures({
        datasetId: selected.dataset_id,
        sourceSha256: reportSourceSha256,
        selectedColumns: report.selectedColumns,
        method: report.method as MethodValue,
        k: report.k,
        cv: report.cv,
        randomState: report.randomState,
        selectionReport: report.wireReport,
      });
      setAppliedDataset(result.dataset);
      onDerivedDataset?.(result.dataset);
    } catch (caught) {
      setApplyError(describeError(caught));
    } finally {
      setApplyBusy(false);
    }
  }, [selected, report, reportSourceSha256, onDerivedDataset]);

  return (
    <Card>
      <CardHeader>
        <ListFilter aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
        <CardTitle className="text-base">
          {featureSelectionStrings.title}
        </CardTitle>
        <CardDescription>
          {featureSelectionStrings.headerNote}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {featureSelectionStrings.runModeLabel}
            <select
              value={runMode}
              onChange={(event) => setRunMode(event.target.value as "job" | "sync")}
              className={`ml-2 ${SELECT_CLASS}`}
              aria-label={featureSelectionStrings.runModeLabel}
            >
              <option value="job">{featureSelectionStrings.runModeJob}</option>
              <option value="sync">{featureSelectionStrings.runModeSync}</option>
            </select>
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {featureSelectionStrings.methodLabel}
            <select
              value={method}
              onChange={(event) => setMethod(event.target.value as MethodValue)}
              className={`ml-2 ${SELECT_CLASS}`}
              aria-label={featureSelectionStrings.selectionMethodAria}
            >
              <option value="f_classif" disabled={selected?.task !== "classification" || selected?.target === null}>
                {featureSelectionStrings.methodOptionFClassif}
              </option>
              <option value="mutual_info" disabled={selected?.task == null || selected?.target === null}>
                {featureSelectionStrings.methodOptionMutualInfo}
              </option>
              <option value="variance">
                {featureSelectionStrings.methodOptionVariance}
              </option>
              <option value="redundancy">
                {featureSelectionStrings.methodOptionRedundancy}
              </option>
            </select>
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            k
            <input
              value={kText}
              onChange={(event) => {
                  setKTouched(true);
                  setKText(event.target.value);
                }}
              className={`ml-2 ${INPUT_CLASS}`}
              aria-label={featureSelectionStrings.topKAria}
            />
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {featureSelectionStrings.cvLabel}
            <input
              value={cvText}
              onChange={(event) => setCvText(event.target.value)}
              disabled={!supervised}
              className={`ml-2 ${INPUT_CLASS} disabled:opacity-50`}
              aria-label={featureSelectionStrings.cvFoldsAria}
            />
          </label>
          <Button
            size="sm"
            onClick={() => void run()}
            disabled={busy || jobActive || jobPending || selected === null}
          >
            {busy
              ? featureSelectionStrings.selectingLabel
              : featureSelectionStrings.runButton}
          </Button>
        </div>
        {selected === null ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            {featureSelectionStrings.emptyState}
          </p>
        ) : null}
        {jobId !== null ? (
          jobView === null ? (
            <p role="status" className="text-sm text-[var(--color-muted-foreground)]">
              {featureSelectionStrings.jobTracking}
            </p>
          ) : (
            <div data-testid="feature-selection-job" className="grid gap-2 rounded-lg border border-[var(--color-border)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold">{jobView.state}</span>
                <span className="text-[var(--color-muted-foreground)]">
                  {jobView.stage || featureSelectionStrings.jobTracking}
                </span>
              </div>
              <div role="progressbar"
                aria-label={featureSelectionStrings.jobProgressAria}
                aria-valuemin={0} aria-valuemax={100}
                aria-valuenow={Math.max(0, Math.min(100, jobView.progress))}
                className="h-2 overflow-hidden rounded-full bg-[var(--color-muted)]">
                <div className="h-full rounded-full bg-[var(--color-primary)]"
                  style={{ width: `${Math.max(0, Math.min(100, jobView.progress))}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-[var(--color-muted-foreground)]">
                  {fmt(featureSelectionStrings.jobProgressTemplate, String(Math.round(Math.max(0, Math.min(100, jobView.progress)))))}
                </span>
                {jobCancellable ? (
                  <Button size="sm" variant="outline"
                    aria-label={featureSelectionStrings.jobCancelButton}
                    onClick={() => void cancel().catch((caught) => setError(describeError(caught)))}
                  >
                    {featureSelectionStrings.jobCancelButton}
                  </Button>
                ) : null}
              </div>
            </div>
          )
        ) : null}
        {error !== null ? (
          <div
            role="alert"
            className="rounded-lg border border-[var(--color-status-error)] bg-[var(--color-status-error-bg)] px-4 py-3 text-sm text-[var(--color-status-error)]"
          >
            {error}
          </div>
        ) : null}
        {report !== null ? (
          <div className="grid gap-3">
            <p className="text-sm text-[var(--color-foreground)]">
              <span className="font-semibold">
                {fmtN(featureSelectionStrings.selectedCountTemplate, [
                  String(report.selectedColumns.length),
                  supervised
                    ? featureSelectionStrings.selectedInEveryFold
                    : featureSelectionStrings.selectedInFullFrame,
                ])}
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
                {featureSelectionStrings.noColumnSurvived}
              </p>
            )}
            <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
              <div className="max-h-64 overflow-auto">
                <table
                  className="w-full text-left text-xs"
                  aria-label={featureSelectionStrings.frequencyTableAria}
                >
                  <thead className="sticky top-0 bg-[var(--color-muted)] text-[var(--color-muted-foreground)]">
                    <tr>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {featureSelectionStrings.headerFeature}
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {featureSelectionStrings.headerMeanScore}
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {featureSelectionStrings.headerScoreSpread}
                      </th>
                      <th scope="col" className="px-3 py-2 font-medium">
                        {featureSelectionStrings.headerFoldsSelected}
                      </th>
                      {supervised ? (
                        <th scope="col" className="px-3 py-2 font-medium">
                          {featureSelectionStrings.headerPerFoldSets}
                        </th>
                      ) : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--color-border)]">
                    {report.frequency.map((row) => (
                      <tr key={row.feature}>
                        <td className="px-3 py-1.5 font-mono">{row.feature}</td>
                        <td className="px-3 py-1.5 tabular-nums">
                          {report.scores?.[row.feature]?.toFixed(4) ?? "—"}
                        </td>
                        <td className="px-3 py-1.5 tabular-nums">
                          {report.scoreSpread?.[row.feature]?.toFixed(4) ?? "—"}
                        </td>
                        <td className="px-3 py-1.5 tabular-nums">
                          {supervised ? `${row.foldsSelected}/${report.cv ?? "cv"}` : row.foldsSelected}
                        </td>
                        {supervised ? (
                          <td className="px-3 py-1.5 font-mono text-[11px] text-[var(--color-muted-foreground)]">
                            {report.perFold
                              .filter((fold) => fold.selected.includes(row.feature))
                              .map((fold) => fold.fold)
                              .join(", ") || featureSelectionStrings.neverSelected}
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
                <span className="mt-1 block text-[var(--color-status-warning)]">
                  {report.fewerThanKReason}
                </span>
              ) : null}
              {report.claimsPredictiveRelevance ? null : (
                <span className="mt-1 block">
                  {featureSelectionStrings.noPredictiveRelevance}
                </span>
              )}
            </p>
          </div>
        ) : null}
        {applyError !== null ? (
          <div
            role="alert"
            className="rounded-lg border border-[var(--color-status-error)] bg-[var(--color-status-error-bg)] px-4 py-3 text-sm text-[var(--color-status-error)]"
          >
            {applyError}
          </div>
        ) : null}
        {report !== null && report.selectedColumns.length > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[var(--color-border)] p-3">
            <div className="min-w-0">
              <div className="text-sm font-semibold">Apply selected features</div>
              <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
                Create a new immutable dataset containing only the selected features and the original target. The source dataset remains unchanged. Missing cells and row order are retained.
              </p>
              {selected?.target === null || selected?.task === null ? (
                <p className="mt-1 text-xs text-[var(--color-status-warning)]">
                  A registered target and task are required to create a model-ready projection.
                </p>
              ) : null}
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void applySelection()}
              disabled={
                applyBusy ||
                busy ||
                appliedDataset !== null ||
                selected === null ||
                selected.dataset_id !== report.datasetId ||
                selected.target === null ||
                selected.task === null ||
                !selected.sha256 ||
                selected.sha256 !== reportSourceSha256 ||
                report.selectedColumns.length === 0
              }
            >
              {applyBusy
                ? "Creating derived dataset…"
                : appliedDataset !== null
                  ? "Derived dataset created"
                  : "Create derived dataset"}
            </Button>
          </div>
        ) : null}
        {appliedDataset !== null ? (
          <div className="rounded-lg border border-[var(--color-status-success)] bg-[var(--color-status-success-bg)] p-3 text-sm" data-testid="feature-selection-derived-dataset">
            <div className="font-semibold">Derived dataset registered</div>
            <div className="mt-1">{appliedDataset.name}</div>
            <div className="font-mono text-xs text-[var(--color-muted-foreground)]">
              {appliedDataset.dataset_id}
            </div>
            <div className="mt-2 text-xs text-[var(--color-muted-foreground)]">
              {appliedDataset.shape[0].toLocaleString("en-US")} rows · {appliedDataset.feature_names.length} selected features · target: {appliedDataset.target}
            </div>
            <p className="mt-1 text-xs">
              The new dataset is selected in the ML Workflow and available to the next preprocessing/training stages.
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
