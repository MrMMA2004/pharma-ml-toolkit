/**
 * part16 §15.2 — the Experiment log card (the Phase-12 frontend lane).
 *
 * The query surface over the run store, mounted in the Compare stage:
 * the lineage table (the `/api/v1/runs` summaries, newest first) with
 * the status badge, the model/dataset identity, the CV mean (the honest
 * dash when absent), the mode, the seed and the creation stamp. A row
 * click fetches the full §15.2 record on demand (`/api/v1/runs/{id}`)
 * and expands the definition-style lineage blocks — the dataset
 * lineage, the algorithm + toolkit version, the preprocessing
 * pipeline, the requested AND tuned hyperparameters, the
 * cross-validation configuration, the evaluation metrics, the model
 * artifact reference with its fetch hint, the environment snapshot and
 * the job reference — cached per run_id so a re-expand never
 * refetches. Failed runs carry their typed error verbatim; nothing is
 * ever fabricated (absent numbers render as the honest dash).
 *
 * Self-contained by design: it loads its own data through `runsApi`
 * with a refresh callback, no global state, no context, no settings
 * dependency — the host stage only positions it.
 */

import {
  Fragment,
  useCallback,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { Cpu, History, LoaderCircle, RotateCw, Scale } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BulkActionBar, type BulkResults } from "@/components/datasets/BulkActionBar";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { countedNoun, fmtN, useTranslation } from "@/services/i18n";
import { runsApi } from "@/services/runs/client";
import { downloadJson } from "@/services/downloadJson";
import type {
  RunComparisonView,
  RunEnvironmentCard,
} from "@/services/runs/client";
import type {
  ExperimentRun,
  RunStatus,
  RunSummary,
} from "@/services/runs/types";

/** The G-7 route's own bound (runs.py's MAX_COMPARE_RUNS) — mirrored
 *  once beside the card so the doomed request is never fired. */
const MAX_COMPARE_RUNS = 8;

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatBytes(size: number | null): string {
  if (size === null) {
    return "—";
  }
  if (size < 1024) {
    return `${size} B`;
  }
  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(1)} KiB`;
  }
  return `${(size / (1024 * 1024)).toFixed(2)} MiB`;
}

/** The status badge vocabulary — one chip per honest terminal state. */
const STATUS_BADGE: Record<RunStatus, string> = {
  completed:
    "border-[var(--color-primary)]/40 bg-[var(--color-primary)]/10 text-[var(--color-primary)]",
  failed:
    "border-[var(--color-destructive)]/40 bg-[var(--color-destructive)]/10 text-[var(--color-destructive)]",
  cancelled:
    "border-[var(--color-border)] bg-[var(--color-muted)] text-[var(--color-muted-foreground)]",
};

/** A dismissible-free error banner — MLPage's own markup, inline. */
function ErrorBanner({ message }: { message: string }) {
  // part27 Phase 6 (r579) — the banner's prefix rides the live locale;
  // the backend's own message stays machine verbatim.
  const { t } = useTranslation();
  const strings = t.runLineage;
  return (
    <div
      role="alert"
      className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm text-[var(--color-foreground)]"
    >
      <span className="font-medium">{strings.requestFailedPrefix}</span>{" "}
      <span className="text-[var(--color-muted-foreground)]">{message}</span>
    </div>
  );
}

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5">
      <span className="text-[11px] text-[var(--color-muted-foreground)]">
        {label}
      </span>
      <span className="text-right font-mono text-[11px] text-[var(--color-foreground)]">
        {value}
      </span>
    </div>
  );
}

/** One labeled lineage block of the §15.2 definition-style detail. */
function DetailSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section aria-label={title} className="min-w-0">
      <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
        {title}
      </div>
      {children}
    </section>
  );
}

/** The honest JSON view for the requested/tuned parameter sets. */
function JsonBlock({ value }: { value: Readonly<Record<string, unknown>> | null }) {
  return (
    <pre className="max-h-40 overflow-auto rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-2 font-mono text-[11px] leading-snug text-[var(--color-foreground)]">
      {value === null ? "—" : JSON.stringify(value, null, 2)}
    </pre>
  );
}

function packageLine(run: ExperimentRun): string {
  const entries = Object.entries(run.environment.packages);
  if (entries.length === 0) {
    return "—";
  }
  return entries
    .map(([name, version]) => `${name} ${version ?? "—"}`)
    .join(" · ");
}

/** The full §15.2 record as the expanded lineage blocks. */
function RunDetail({ run }: { run: ExperimentRun }) {
  // part27 Phase 6 (r579) — the §15.2 record's section titles, row
  // labels, boolean words, the n_jobs template and the honest
  // no-artifact state ride the live locale; the record's own VALUES
  // — the lowercase field-name labels (requested, best_params,
  // n_jobs, model_id), the sync-mode and unclamped fallback
  // vocabularies, the honest dashes — stay machine.
  const { t } = useTranslation();
  const strings = t.runLineage;
  return (
    <div className="grid gap-x-6 gap-y-3 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/30 p-3 md:grid-cols-2">
      <DetailSection title={strings.datasetLineageTitle}>
        <DetailRow label={strings.labelName} value={run.dataset.name} />
        <DetailRow
          label={strings.labelShape}
          value={`${run.dataset.shape[0]} × ${run.dataset.shape[1]}`}
        />
        <DetailRow label={strings.labelTarget} value={run.dataset.target ?? "—"} />
        <DetailRow label={strings.labelSourceFile} value={run.dataset.source_filename} />
        <DetailRow label={strings.labelSize} value={formatBytes(run.dataset.size_bytes)} />
        <DetailRow label={strings.labelFeatures} value={run.dataset.n_features} />
        <DetailRow label={strings.labelCreated} value={run.dataset.created_at} />
      </DetailSection>

      <DetailSection title={strings.algorithmTitle}>
        <DetailRow label={strings.labelName} value={run.algorithm.name} />
        <DetailRow label={strings.labelTask} value={run.algorithm.task} />
        <DetailRow label={strings.labelToolkit} value={run.algorithm.toolkit_version} />
      </DetailSection>

      <DetailSection title={strings.preprocessingTitle}>
        <DetailRow
          label={strings.labelEnabled}
          value={run.preprocessing.enabled ? strings.onWord : strings.offWord}
        />
        <p className="mt-1 break-words text-[11px] leading-snug text-[var(--color-foreground)]">
          {run.preprocessing.pipeline}
        </p>
      </DetailSection>

      <DetailSection title={strings.hyperparametersTitle}>
        <DetailRow
          label={strings.labelTuned}
          value={run.hyperparameters.tuned ? strings.yesWord : strings.noWord}
        />
        <p className="mt-1 text-[10px] text-[var(--color-muted-foreground)]">
          requested
        </p>
        <JsonBlock value={run.hyperparameters.requested} />
        <p className="mt-1 text-[10px] text-[var(--color-muted-foreground)]">
          best_params
        </p>
        <JsonBlock value={run.hyperparameters.best_params} />
      </DetailSection>

      {run.hyperparameters.hpo_report !== null ? (
        <DetailSection title={strings.hpoReportTitle}>
          <DetailRow label={strings.labelScoreRole} value={run.hyperparameters.hpo_report.score_role} />
          <DetailRow
            label={strings.labelEvaluationProtocol}
            value={`${run.hyperparameters.hpo_report.protocol.kind} · ${run.hyperparameters.hpo_report.protocol.strategy}`}
          />
          <DetailRow label={strings.labelSearchAlgorithm} value={run.hyperparameters.hpo_report.search_algorithm} />
          <DetailRow label={strings.labelBestSelectionScore} value={run.hyperparameters.hpo_report.best.score.toFixed(4)} />
          <DetailRow label={strings.labelMetricDirection} value={run.hyperparameters.hpo_report.metric_direction} />
          {run.hyperparameters.hpo_report.protocol.fold_count !== null ? (
            <DetailRow label={strings.labelFolds} value={run.hyperparameters.hpo_report.protocol.fold_count} />
          ) : null}
          <DetailRow
            label={strings.labelTrialsCompletedRequested}
            value={`${run.hyperparameters.hpo_report.trial_counts.completed} / ${run.hyperparameters.hpo_report.trial_counts.requested}`}
          />
          <DetailRow
            label={strings.labelExactCheckpointResume}
            value={run.hyperparameters.hpo_report.resume.exact_checkpoint_resume ? strings.checkpointResumeAvailable : strings.checkpointResumeUnavailable}
          />
          <DetailRow label={strings.labelTrialsResumed} value={run.hyperparameters.hpo_report.resume.resumed_trials} />
          <DetailRow
            label={strings.labelDatasetContentSha256}
            value={run.hyperparameters.hpo_report.provenance.dataset_content_sha256}
          />
          <DetailRow
            label={strings.labelSplitSha256}
            value={run.hyperparameters.hpo_report.provenance.split_sha256}
          />
          <DetailRow
            label={strings.labelConfigurationSha256}
            value={run.hyperparameters.hpo_report.provenance.configuration_sha256}
          />
          <p className="mt-1 text-[10px] text-[var(--color-muted-foreground)]">{strings.labelSearchSpace}</p>
          <JsonBlock value={run.hyperparameters.hpo_report.search_space} />
          {run.hyperparameters.hpo_report.limitations.map((limitation) => (
            <p key={limitation} className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
              {limitation}
            </p>
          ))}
        </DetailSection>
      ) : null}

      <DetailSection title={strings.crossValidationTitle}>
        <DetailRow label={strings.labelRandomSeed} value={run.random_seed} />
        <DetailRow label={strings.labelFolds} value={run.cross_validation.cv_folds ?? "—"} />
        <DetailRow
          label={strings.labelTuning}
          value={run.cross_validation.tuning ? strings.onWord : strings.offWord}
        />
        <DetailRow
          label="n_jobs"
          value={
            run.cross_validation.n_jobs_requested === null
              ? "—"
              : fmtN(strings.nJobsTemplate, [
                  String(run.cross_validation.n_jobs_requested),
                  String(run.cross_validation.n_jobs_effective ?? "—"),
                ])
          }
        />
        <DetailRow
          label={strings.labelParallelism}
          value={
            run.cross_validation.parallelism_advisory?.reason ?? "unclamped"
          }
        />
      </DetailSection>

      <DetailSection title={strings.evaluationTitle}>
        <DetailRow
          label={strings.labelCvMean}
          value={run.evaluation.cv_mean === null ? "—" : run.evaluation.cv_mean.toFixed(4)}
        />
        <DetailRow
          label={strings.labelCvStd}
          value={run.evaluation.cv_std === null ? "—" : run.evaluation.cv_std.toFixed(4)}
        />
        <DetailRow
          label={strings.labelCvScores}
          value={
            run.evaluation.cv_scores === null
              ? "—"
              : run.evaluation.cv_scores.map((score) => score.toFixed(3)).join(", ")
          }
        />
        <DetailRow label={strings.labelPrimaryMetric} value={run.evaluation.primary_metric ?? "—"} />
        <DetailRow
          label={strings.labelSelectionScore}
          value={
            run.evaluation.selection_score === null
              ? "—"
              : run.evaluation.selection_score.toFixed(4)
          }
        />
        <DetailRow label="Score role" value={run.evaluation.score_role ?? "—"} />
      </DetailSection>

      <DetailSection title={strings.modelArtifactTitle}>
        {run.model_artifact === null ? (
          <p className="text-[11px] leading-snug text-[var(--color-muted-foreground)]">
            {strings.noArtifactState}
          </p>
        ) : (
          <>
            <DetailRow label="model_id" value={run.model_artifact.model_id} />
            <DetailRow label={strings.labelName} value={run.model_artifact.name} />
            <DetailRow
              label={strings.labelTrainRows}
              value={run.model_artifact.n_train_rows ?? "—"}
            />
            <DetailRow
              label={strings.labelFitSeconds}
              value={
                run.model_artifact.fit_seconds === null
                  ? "—"
                  : run.model_artifact.fit_seconds.toFixed(2)
              }
            />
            <DetailRow label={strings.labelFetch} value={run.model_artifact.fetch} />
          </>
        )}
      </DetailSection>

      <DetailSection title={strings.environmentTitle}>
        <DetailRow label={strings.labelToolkit} value={run.environment.toolkit} />
        <DetailRow label={strings.labelPython} value={run.environment.python} />
        <DetailRow label={strings.labelPlatform} value={run.environment.platform} />
        <DetailRow label={strings.labelMachine} value={run.environment.machine} />
        <p className="mt-1 break-words text-[11px] leading-snug text-[var(--color-foreground)]">
          {packageLine(run)}
        </p>
      </DetailSection>

      <DetailSection title={strings.jobReferenceTitle}>
        <DetailRow label={strings.labelJob} value={run.job_id ?? "sync mode"} />
        <DetailRow label={strings.labelHistory} value={run.logs.history} />
      </DetailSection>

      {run.error !== null ? (
        <div
          role="alert"
          className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-xs text-[var(--color-destructive)] md:col-span-2"
        >
          {run.error}
        </div>
      ) : null}
    </div>
  );
}

/** The G-9 environment card — provenance FROM the stored record, with
 *  the honest nulls named (blocks the stored snapshot predates stay
 *  null; the card never re-samples the live machine). */
function RunEnvironmentCardView({ card }: { card: RunEnvironmentCard }) {
  const packages = card.packages
    ? Object.entries(card.packages)
        .map(([name, version]) => `${name} ${version ?? "—"}`)
        .join(" · ")
    : null;
  const numeric = card.numeric_environment
    ? Object.entries(card.numeric_environment)
        .filter(([, value]) => value !== null && value !== undefined)
        .map(([name, value]) => `${name}=${value}`)
        .join(" · ")
    : null;
  return (
    <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1.5 text-[11px] sm:grid-cols-2">
      <div>
        <dt className="text-[var(--color-muted-foreground)]">schema</dt>
        <dd className="font-mono">{card.schema || "—"}</dd>
      </div>
      <div>
        <dt className="text-[var(--color-muted-foreground)]">app version</dt>
        <dd className="font-mono">{card.app_version ?? "— (not captured)"}</dd>
      </div>
      <div>
        <dt className="text-[var(--color-muted-foreground)]">python</dt>
        <dd className="font-mono">{card.python_version ?? "— (not captured)"}</dd>
      </div>
      <div>
        <dt className="text-[var(--color-muted-foreground)]">platform</dt>
        <dd className="font-mono">
          {card.platform_string ?? "—"}
          {card.machine ? ` (${card.machine})` : ""}
        </dd>
      </div>
      <div>
        <dt className="text-[var(--color-muted-foreground)]">seed</dt>
        <dd className="font-mono">{card.seed ?? "—"}</dd>
      </div>
      <div>
        <dt className="text-[var(--color-muted-foreground)]">config hash</dt>
        <dd className="break-all font-mono">
          {card.config_hash ? `${card.config_hash.slice(0, 24)}…` : "—"}
        </dd>
      </div>
      <div className="sm:col-span-2">
        <dt className="text-[var(--color-muted-foreground)]">packages</dt>
        <dd className="break-all font-mono">{packages ?? "— (not captured)"}</dd>
      </div>
      {numeric !== null ? (
        <div className="sm:col-span-2">
          <dt className="text-[var(--color-muted-foreground)]">
            numeric environment
          </dt>
          <dd className="break-all font-mono">{numeric}</dd>
        </div>
      ) : null}
      <div className="sm:col-span-2">
        <dt className="text-[var(--color-muted-foreground)]">collected</dt>
        <dd className="font-mono">
          {card.collected_at?.slice(0, 19).replace("T", " ") ?? "—"}
        </dd>
      </div>
      {card.derived_nulls !== null ? (
        <div className="sm:col-span-2">
          <dt className="text-[var(--color-muted-foreground)]">null fields</dt>
          <dd className="text-[var(--color-muted-foreground)]">
            {card.derived_nulls}
          </dd>
        </div>
      ) : null}
    </dl>
  );
}

export interface RunLineageProps {
  /** Extra classes for the root card (the host stage positions it). */
  readonly className?: string;
}

export function RunLineage({ className }: RunLineageProps) {
  // part27 Phase 6 (r579 — the runs lineage's own lane): the card's
  // whole chrome rides the live locale through the ``runLineage``
  // branch; every VALUE stays machine — the run ids, states, modes,
  // timestamps and metric numbers, the backend's error payloads,
  // notices and comparison rows, the record's own lowercase
  // field-name labels, the sync-mode and unclamped fallback
  // vocabularies, the counts that fill the templates' slots, and
  // the whole G-9 environment card's own field vocabulary.
  const { locale, t } = useTranslation();
  const strings = t.runLineage;
  const [runs, setRuns] = useState<readonly RunSummary[] | null>(null);
  const [count, setCount] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [openRunId, setOpenRunId] = useState<string | null>(null);
  const [details, setDetails] = useState<Readonly<Record<string, ExperimentRun>>>({});
  const [detailBusyRunId, setDetailBusyRunId] = useState<string | null>(null);
  const [detailError, setDetailError] = useState<string | null>(null);
  // part25 Phase 9 — the analysis-result lifecycle (the checkbox
  // selection + the trash-first flow, the datasets' convention)
  const [bulkSelected, setBulkSelected] = useState<readonly string[]>([]);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [bulkError, setBulkError] = useState<string | null>(null);
  const [bulkResults, setBulkResults] = useState<BulkResults | null>(null);
  const [trash, setTrash] = useState<readonly RunSummary[]>([]);
  const [trashSelected, setTrashSelected] = useState<readonly string[]>([]);
  const [trashMode, setTrashMode] = useState<"restore" | "purge">("restore");
  // part24 G-7 (the r426 connect-up) — the cross-workflow comparison
  // over the SAME bulk selection the lifecycle bar uses
  const [comparison, setComparison] = useState<RunComparisonView | null>(null);
  const [compareBusy, setCompareBusy] = useState(false);
  const [compareError, setCompareError] = useState<string | null>(null);
  // part24 G-9 (the r426 connect-up) — the per-run environment card
  // (provenance read FROM the stored record, cached per run_id)
  const [envCards, setEnvCards] = useState<
    Readonly<Record<string, RunEnvironmentCard>>
  >({});
  const [envCardBusyRunId, setEnvCardBusyRunId] = useState<string | null>(null);
  const [envCardError, setEnvCardError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const listing = await runsApi.list();
      setRuns(listing.runs);
      setCount(listing.count);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setBusy(false);
    }
    try {
      setTrash(await runsApi.trash());
    } catch {
      setTrash([]);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // one fetch per run_id (the §15.2 record caches per run); a failed
  // fetch never caches, so a re-open retries the record
  const toggleRun = useCallback(
    async (runId: string) => {
      if (openRunId === runId) {
        setOpenRunId(null);
        return;
      }
      setOpenRunId(runId);
      if (details[runId] !== undefined) {
        return;
      }
      setDetailError(null);
      setDetailBusyRunId(runId);
      try {
        const detail = await runsApi.detail(runId);
        setDetails((prev) => ({ ...prev, [runId]: detail }));
        setDetailBusyRunId(null);
      } catch (err) {
        setDetailError(describeError(err));
        setDetailBusyRunId(null);
      }
    },
    [openRunId, details],
  );

  // part25 Phase 9 — the bulk lifecycle handlers
  const toggleBulkRow = useCallback((runId: string) => {
    setBulkSelected((prev) =>
      prev.includes(runId) ? prev.filter((id) => id !== runId) : [...prev, runId],
    );
  }, []);

  const toggleTrashRow = useCallback((runId: string) => {
    setTrashSelected((prev) =>
      prev.includes(runId) ? prev.filter((id) => id !== runId) : [...prev, runId],
    );
  }, []);

  // part24 G-7 — the compatibility-gated comparison over the selected
  // runs (the backend refuses heterogeneous schemas with the dimension
  // named; the honest 422 surfaces verbatim, never coerced)
  const runComparison = useCallback(async () => {
    if (bulkSelected.length < 2 || bulkSelected.length > MAX_COMPARE_RUNS) {
      return;
    }
    setCompareBusy(true);
    setCompareError(null);
    setComparison(null);
    try {
      setComparison(await runsApi.compare(bulkSelected));
    } catch (err) {
      setCompareError(describeError(err));
    } finally {
      setCompareBusy(false);
    }
  }, [bulkSelected]);

  // part24 G-9 — the environment card for one run (read FROM the
  // stored record; cached per run_id so a re-expand never refetches)
  const readEnvironmentCard = useCallback(async (runId: string) => {
    if (envCards[runId] !== undefined) {
      return;
    }
    setEnvCardError(null);
    setEnvCardBusyRunId(runId);
    try {
      const answer = await runsApi.environmentCard(runId);
      setEnvCards((prev) => ({ ...prev, [runId]: answer.card }));
      setEnvCardBusyRunId(null);
    } catch (err) {
      setEnvCardError(describeError(err));
      setEnvCardBusyRunId(null);
    }
  }, [envCards]);

  const confirmBulk = useCallback(
    async (action: "delete" | "restore" | "purge") => {
      setBulkBusy(true);
      setBulkError(null);
      setBulkResults(null);
      try {
        if (action === "delete") {
          const response = await runsApi.bulkDelete(bulkSelected, "soft");
          setBulkResults({
            action: "bulk-delete (trash)",
            mode: "soft",
            outcomes: response.outcomes.map((row) => ({
              id: row.run_id,
              outcome: row.outcome,
            })),
            duplicates: response.duplicates,
            summary: response.summary,
          });
          if (openRunId !== null && bulkSelected.includes(openRunId)) {
            setOpenRunId(null);
          }
          setBulkSelected([]);
        } else {
          const response =
            action === "restore"
              ? await runsApi.bulkRestore(trashSelected)
              : await runsApi.bulkDelete(trashSelected, "purge", true);
          setBulkResults({
            action: `bulk-${action}`,
            mode: action,
            outcomes: response.outcomes.map((row) => ({
              id: row.run_id,
              outcome: row.outcome,
            })),
            duplicates: response.duplicates,
            summary: response.summary,
          });
          setTrashSelected([]);
        }
        await refresh();
      } catch (err) {
        setBulkError(describeError(err));
      } finally {
        setBulkBusy(false);
      }
    },
    [bulkSelected, trashSelected, openRunId, refresh],
  );

  const detailCell = (runId: string): ReactNode => {
    const detail = details[runId];
    if (detailBusyRunId === runId && detail === undefined) {
      return (
        <p className="text-xs text-[var(--color-muted-foreground)]">
          <LoaderCircle aria-hidden className="mr-1 inline h-3.5 w-3.5 animate-spin" />
          {strings.loadingRecordState}
        </p>
      );
    }
    if (detail === undefined) {
      if (detailError !== null) {
        return <ErrorBanner message={detailError} />;
      }
      return null;
    }
    return (
      <div>
        <RunDetail run={detail} />
        {/* part24 G-9 (the r426 connect-up) — the environment card lane */}
        <div className="mt-3 rounded-lg border border-[var(--color-border)] p-3">
          <div className="flex flex-wrap items-center gap-2">
            <Cpu aria-hidden className="h-3.5 w-3.5 text-[var(--color-primary)]" />
            <p className="text-xs font-medium text-[var(--color-foreground)]">
              {strings.envCardTitle}
            </p>
            <Button
              size="sm"
              variant="outline"
              className="ml-auto h-6 px-2"
              disabled={envCardBusyRunId !== null || envCards[runId] !== undefined}
              aria-label={fmtN(strings.readEnvCardAriaTemplate, [runId])}
              onClick={() => void readEnvironmentCard(runId)}
            >
              {envCardBusyRunId === runId
                ? strings.readingEnvCardLabel
                : strings.readEnvCardButton}
            </Button>
          </div>
          <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
            {strings.envCardDescription}
          </p>
          {envCardError !== null ? (
            <div className="mt-2">
              <ErrorBanner message={envCardError} />
            </div>
          ) : null}
          {envCards[runId] !== undefined ? (
            <RunEnvironmentCardView card={envCards[runId]} />
          ) : null}
        </div>
      </div>
    );
  };

  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-base">
          <History aria-hidden className="h-4 w-4 text-[var(--color-primary)]" />
          {strings.cardTitle}
          <span
            className="rounded border border-[var(--color-border)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--color-muted-foreground)]"
            aria-label={strings.runCountAria}
          >
            {busy
              ? "…"
              : `${count} ${countedNoun(locale, strings.runsCountNoun, count)}`}
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void refresh()}
            disabled={busy}
            aria-label={strings.refreshAria}
            className="ml-auto"
          >
            <RotateCw aria-hidden className="h-3.5 w-3.5" />
          </Button>
        </CardTitle>
        <CardDescription>{strings.cardDescription}</CardDescription>
      </CardHeader>
      <CardContent>
        {error !== null ? <ErrorBanner message={error} /> : null}
        {/* part25 Phase 9 — the analysis-result bulk lifecycle bar */}
        <div className="mb-3">
          <BulkActionBar
            rowKind="analysisResult"
            filteredCount={runs === null ? 0 : runs.length}
            selectedIds={bulkSelected}
            onSelectAll={() =>
              setBulkSelected((runs ?? []).map((run) => run.run_id))
            }
            onClearSelection={() => setBulkSelected([])}
            action="delete"
            busy={bulkBusy}
            results={bulkResults}
            onConfirm={confirmBulk}
            onDismissResults={() => setBulkResults(null)}
          />
          {bulkError !== null ? (
            <div className="mt-2">
              <ErrorBanner message={bulkError} />
            </div>
          ) : null}
          {/* part24 G-7 (the r426 connect-up) — the comparison over the
              same selection: 2..8 completed ml.train runs over the same
              dataset/task/metric, else the backend names the dimension */}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Scale aria-hidden className="h-3.5 w-3.5 text-[var(--color-primary)]" />
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {fmtN(strings.compareSelectedNoteTemplate, [
                String(bulkSelected.length),
              ])}
            </p>
            <Button
              size="sm"
              variant="outline"
              className="h-6 px-2"
              disabled={
                compareBusy ||
                bulkSelected.length < 2 ||
                bulkSelected.length > MAX_COMPARE_RUNS
              }
              aria-label={strings.compareButtonAria}
              onClick={() => void runComparison()}
            >
              {compareBusy ? strings.comparingLabel : strings.compareButton}
            </Button>
          </div>
          {compareError !== null ? (
            <div className="mt-2">
              <ErrorBanner message={compareError} />
            </div>
          ) : null}
          {comparison !== null ? (
            <div className="mt-2 rounded-lg border border-[var(--color-border)] p-3">
              <p className="text-xs font-medium text-[var(--color-foreground)]">
                {fmtN(strings.comparisonSummaryTemplate, [
                  comparison.schema,
                  String(comparison.runs.length),
                  comparison.task ?? "—",
                  comparison.primary_metric ?? "—",
                ])}
              </p>
              <p className="mt-0.5 text-[11px] text-[var(--color-muted-foreground)]">
                {fmtN(strings.comparisonDatasetPrefixTemplate, [
                  comparison.dataset_id ?? "—",
                ])}
                {comparison.dataset_shape
                  ? ` (${comparison.dataset_shape.join("×")})`
                  : ""}
                {comparison.dataset_target
                  ? ` · ${fmtN(strings.comparisonDatasetTargetTemplate, [
                      comparison.dataset_target,
                    ])}`
                  : ""}{" "}
                · {comparison.metric_semantics}
              </p>
              <div className="mt-2 overflow-x-auto">
                <table
                  className="w-full text-left text-[11px]"
                  aria-label={strings.comparisonTableAria}
                >
                  <thead className="text-[var(--color-muted-foreground)]">
                    <tr>
                      <th scope="col" className="py-1 font-normal">{strings.comparisonHeaderRun}</th>
                      <th scope="col" className="font-normal">{strings.comparisonHeaderModel}</th>
                      <th scope="col" className="font-normal">{strings.comparisonHeaderCvMeanStd}</th>
                      <th scope="col" className="font-normal">{strings.comparisonHeaderSeed}</th>
                      <th scope="col" className="font-normal">{strings.comparisonHeaderTuned}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.runs.map((row) => (
                      <tr
                        key={row.run_id ?? "?"}
                        className="border-t border-[var(--color-border)]"
                      >
                        <td className="py-1 font-mono">
                          {row.run_id}
                          {comparison.best_run_id !== null &&
                          row.run_id === comparison.best_run_id ? (
                            <span className="ml-1 rounded-full bg-[var(--color-status-success-bg)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--color-status-success)]">
                              {strings.bestCvMeanChip}
                            </span>
                          ) : null}
                        </td>
                        <td className="font-mono">{row.model_name ?? "—"}</td>
                        <td className="font-mono">
                          {row.cv_mean === null
                            ? "—"
                            : `${row.cv_mean.toFixed(4)}${
                                row.cv_std === null ? "" : ` ± ${row.cv_std.toFixed(4)}`
                              }`}
                        </td>
                        <td className="font-mono">{row.random_seed ?? "—"}</td>
                        <td className="font-mono">
                          {row.tuned === null
                            ? "—"
                            : row.tuned
                              ? strings.yesWord
                              : strings.noWord}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-2 text-[11px] text-[var(--color-muted-foreground)]">
                {comparison.notice}
              </p>
              <div className="mt-2 flex items-center gap-2">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => downloadJson("cross-workflow-comparison.json", comparison)}
                >
                  Download JSON
                </Button>
              </div>
            </div>
          ) : null}
        </div>
        {runs === null ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            <LoaderCircle aria-hidden className="mr-1 inline h-3.5 w-3.5 animate-spin" />
            {strings.loadingLogState}
          </p>
        ) : runs.length === 0 ? (
          <p className="text-sm text-[var(--color-muted-foreground)]">
            {strings.emptyState}
          </p>
        ) : (
          <div className="overflow-hidden rounded-lg border border-[var(--color-border)]">
            <div className="max-h-96 overflow-auto">
              <table
                className="w-full border-collapse text-xs"
                aria-label={strings.tableAria}
              >
                <thead className="sticky top-0 bg-[var(--color-muted)]">
                  <tr>
                    <th
                      scope="col"
                      className="px-3 py-2 text-left font-semibold text-[var(--color-foreground)]"
                    >
                      <span className="sr-only">{strings.selectBulkColumnSr}</span>
                      <span aria-hidden="true">{strings.bulkColumn}</span>
                    </th>
                    {[
                      strings.headerStatus,
                      strings.headerModel,
                      strings.headerDataset,
                      strings.headerCvMean,
                      strings.headerMode,
                      strings.headerSeed,
                      strings.headerCreated,
                    ].map((header) => (
                      <th
                        key={header}
                        scope="col"
                        className="whitespace-nowrap px-3 py-2 text-left font-semibold text-[var(--color-foreground)]"
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {runs.map((run) => (
                    <Fragment key={run.run_id}>
                      <tr
                        onClick={() => void toggleRun(run.run_id)}
                        onKeyDown={(event) => {
                          if (event.key === "Enter" || event.key === " ") {
                            event.preventDefault();
                            void toggleRun(run.run_id);
                          }
                        }}
                        tabIndex={0}
                        aria-label={fmtN(strings.runRowAriaTemplate, [run.run_id])}
                        className={`cursor-pointer border-t border-[var(--color-border)] focus:outline-none focus-visible:bg-[var(--color-accent)] ${
                          openRunId === run.run_id
                            ? "bg-[var(--color-accent)]"
                            : "bg-[var(--color-card)] hover:bg-[var(--color-accent)]/50"
                        }`}
                      >
                        <td
                          className="px-3 py-1.5"
                          onClick={(event) => event.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={bulkSelected.includes(run.run_id)}
                            onChange={() => toggleBulkRow(run.run_id)}
                            aria-label={fmtN(strings.selectRunAriaTemplate, [
                              run.run_id,
                            ])}
                          />
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5">
                          <span
                            className={`rounded-full border px-1.5 py-0.5 text-[10px] font-semibold ${STATUS_BADGE[run.status]}`}
                          >
                            {run.status}
                          </span>
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 font-medium text-[var(--color-foreground)]">
                          {run.model_name}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          {run.dataset_name}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          {run.metric === null ? "—" : run.metric.toFixed(4)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          {run.mode}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          {run.random_seed}
                        </td>
                        <td className="whitespace-nowrap px-3 py-1.5 text-[var(--color-muted-foreground)]">
                          {run.created_at}
                        </td>
                      </tr>
                      {openRunId === run.run_id ? (
                        <tr className="border-t border-[var(--color-border)] bg-[var(--color-card)]">
                          <td colSpan={8} className="px-3 py-3">
                            {detailCell(run.run_id)}
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
        {runs !== null && runs.length > 0 ? (
          <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
            {strings.tableNote}
          </p>
        ) : null}
        {/* part25 Phase 9 — the analysis-result trash (restorable +
            the second-confirmed purge; never cascading) */}
        {trash.length > 0 ? (
          <div className="mt-4 rounded-lg border border-[var(--color-border)] p-3">
            <p className="text-sm font-medium">
              {fmtN(strings.trashHeadingTemplate, [
                String(trash.length),
                countedNoun(locale, strings.analysisResultNoun, trash.length),
              ])}
            </p>
            <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
              {strings.trashDescription}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={trashMode === "restore" ? "default" : "outline"}
                onClick={() => setTrashMode("restore")}
                aria-pressed={trashMode === "restore"}
              >
                {strings.restoreModeButton}
              </Button>
              <Button
                size="sm"
                variant={trashMode === "purge" ? "destructive" : "outline"}
                onClick={() => setTrashMode("purge")}
                aria-pressed={trashMode === "purge"}
              >
                {strings.purgeModeButton}
              </Button>
            </div>
            <div className="mt-3">
              <BulkActionBar
                rowKind="trashedAnalysisResult"
                filteredCount={trash.length}
                selectedIds={trashSelected}
                onSelectAll={() =>
                  setTrashSelected(trash.map((run) => run.run_id))
                }
                onClearSelection={() => setTrashSelected([])}
                action={trashMode}
                busy={bulkBusy}
                results={bulkResults}
                onConfirm={confirmBulk}
                onDismissResults={() => setBulkResults(null)}
              />
            </div>
            <ul className="mt-2 max-h-40 overflow-auto text-xs">
              {trash.map((run) => (
                <li
                  key={run.run_id}
                  className="flex items-center justify-between gap-2 border-b border-[var(--color-border)] py-1"
                >
                  <span className="font-mono">{run.run_id}</span>
                  <span className="text-[var(--color-muted-foreground)]">
                    {run.model_name} · {run.status}
                  </span>
                  <input
                    type="checkbox"
                    checked={trashSelected.includes(run.run_id)}
                    onChange={() => toggleTrashRow(run.run_id)}
                    aria-label={fmtN(strings.selectTrashRunAriaTemplate, [
                      run.run_id,
                    ])}
                  />
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
