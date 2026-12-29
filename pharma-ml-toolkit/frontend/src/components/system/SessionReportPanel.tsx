import { useMemo, useState } from "react";
import { Download, FileText, RefreshCw, ShieldCheck } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  artifactsApi,
  type ArtifactView,
} from "@/services/artifacts/client";
import { saveArtifact, type SavedArtifact } from "@/services/artifacts/download";
import { jobsApi } from "@/services/jobs/client";
import type { JobView } from "@/services/jobs/types";
import { runsApi } from "@/services/runs/client";
import type { ExperimentRun, RunSummary } from "@/services/runs/types";
import { vizApi } from "@/services/visualization/client";

type ReportTable = Readonly<Record<string, unknown>>;

interface SessionSnapshot {
  readonly runs: readonly RunSummary[];
  readonly jobs: readonly JobView[];
  readonly artifacts: readonly ArtifactView[];
  readonly runDetails: readonly ExperimentRun[];
  readonly detailErrors: readonly string[];
  readonly createdAt: string;
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? new Date(parsed).toISOString() : value;
}

function countStatus<T extends { readonly status: string }>(
  rows: readonly T[],
  wanted: string,
): number {
  return rows.filter((row) => row.status.toLowerCase() === wanted).length;
}

function display(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
    return String(value);
  }
  try {
    return JSON.stringify(value);
  } catch {
    return "[unserializable]";
  }
}

function buildTables(
  snapshot: SessionSnapshot,
  includeRuns: boolean,
  includeJobs: boolean,
  includeArtifacts: boolean,
  includeDetails: boolean,
): readonly { readonly heading: string; readonly rows: readonly ReportTable[] }[] {
  const tables: { heading: string; rows: ReportTable[] }[] = [];
  if (includeRuns) {
    tables.push({
      heading: "Persisted experiment runs",
      rows: snapshot.runs.slice(0, 100).map((run) => ({
        run_id: run.run_id,
        family: run.family,
        mode: run.mode,
        status: run.status,
        dataset: run.dataset_name,
        dataset_id: run.dataset_id,
        model: run.model_name,
        task: run.task,
        primary_metric: run.metric,
        cv_folds: run.cv_folds,
        random_seed: run.random_seed,
        created_at: run.created_at,
        started_at: run.started_at,
        completed_at: run.completed_at,
        error: run.error,
      })),
    });
  }
  if (includeJobs) {
    tables.push({
      heading: "Recent jobs",
      rows: snapshot.jobs.slice(0, 100).map((job) => ({
        job_id: job.job_id,
        operation: job.operation,
        workspace: job.workspace,
        state: job.state,
        progress: job.progress,
        stage: job.stage,
        created_at: job.created_at,
        started_at: job.started_at,
        completed_at: job.completed_at,
        cancellation: job.cancellation,
        error: job.error,
      })),
    });
  }
  if (includeArtifacts) {
    tables.push({
      heading: "Managed artifacts",
      rows: snapshot.artifacts.slice(0, 200).map((artifact) => ({
        artifact_id: artifact.artifact_id,
        kind: artifact.kind,
        filename: artifact.filename,
        content_type: artifact.content_type,
        size_bytes: artifact.size_bytes,
        sha256: artifact.sha256,
        created_at: artifact.created_at,
        workflow: artifact.provenance["workflow"] ?? null,
        run_id: artifact.provenance["run_id"] ?? null,
        job_id: artifact.provenance["job_id"] ?? null,
        dataset_id: artifact.provenance["dataset_id"] ?? null,
      })),
    });
  }
  if (includeDetails) {
    const rows = snapshot.runDetails.map((run) => ({
      run_id: run.run_id,
      algorithm: run.algorithm,
      dataset: run.dataset,
      feature_configuration: run.feature_configuration,
      preprocessing: run.preprocessing,
      hyperparameters: run.hyperparameters,
      cross_validation: run.cross_validation,
      evaluation: run.evaluation,
      model_artifact: run.model_artifact,
      environment: run.environment,
      logs: run.logs,
    }));
    snapshot.detailErrors.forEach((error) => rows.push({ detail_error: error }));
    if (rows.length > 0) {
      tables.push({ heading: "Run configuration and environment snapshots", rows });
    }
  }
  return tables;
}

/**
 * Desktop-native session report. It reads the session's persistent run,
 * job and artifact registries, then delegates HTML composition to the
 * installed Visualization report engine. No Next.js/Zustand state is read.
 */
export function SessionReportPanel() {
  const [snapshot, setSnapshot] = useState<SessionSnapshot | null>(null);
  const [includeRuns, setIncludeRuns] = useState(true);
  const [includeJobs, setIncludeJobs] = useState(true);
  const [includeArtifacts, setIncludeArtifacts] = useState(true);
  const [includeDetails, setIncludeDetails] = useState(true);
  const [theme, setTheme] = useState<"auto" | "light" | "dark">("auto");
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [reportArtifact, setReportArtifact] = useState<ArtifactView | null>(null);
  const [saved, setSaved] = useState<SavedArtifact | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const tables = useMemo(
    () =>
      snapshot === null
        ? []
        : buildTables(snapshot, includeRuns, includeJobs, includeArtifacts, includeDetails),
    [snapshot, includeRuns, includeJobs, includeArtifacts, includeDetails],
  );

  const loadSnapshot = async (): Promise<SessionSnapshot> => {
    const [runResponse, jobResponse, artifactRows] = await Promise.all([
      runsApi.list({ limit: 100 }),
      jobsApi.list(),
      artifactsApi.list({ limit: 200 }),
    ]);
    const selectedRuns = runResponse.runs.slice(0, 100);
    const details = await Promise.allSettled(
      selectedRuns
        .filter((run) => run.status.toLowerCase() === "completed")
        .slice(0, 10)
        .map((run) => runsApi.detail(run.run_id)),
    );
    const runDetails: ExperimentRun[] = [];
    const detailErrors: string[] = [];
    for (let index = 0; index < details.length; index += 1) {
      const entry = details[index];
      if (entry === undefined) continue;
      if (entry.status === "fulfilled") {
        runDetails.push(entry.value);
      } else {
        const run = selectedRuns.filter((item) => item.status.toLowerCase() === "completed")[index];
        detailErrors.push(
          `${run?.run_id ?? "unknown run"}: ${entry.reason instanceof Error ? entry.reason.message : String(entry.reason)}`,
        );
      }
    }
    return {
      runs: selectedRuns,
      jobs: jobResponse.jobs.slice(0, 100),
      artifacts: artifactRows.slice(0, 200),
      runDetails,
      detailErrors,
      createdAt: new Date().toISOString(),
    };
  };

  const handleRefresh = async () => {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      setSnapshot(await loadSnapshot());
      setReportArtifact(null);
      setSaved(null);
      setNotice("Session registries refreshed from the local API.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setLoading(false);
    }
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    setNotice(null);
    try {
      const current = await loadSnapshot();
      setSnapshot(current);
      const selectedTables = buildTables(
        current,
        includeRuns,
        includeJobs,
        includeArtifacts,
        includeDetails,
      );
      if (selectedTables.length === 0) {
        throw new Error("Select at least one report section.");
      }
      const runs = current.runs;
      const jobs = current.jobs;
      const artifactBytes = current.artifacts.reduce(
        (sum, artifact) => sum + artifact.size_bytes,
        0,
      );
      const uniqueDatasets = new Set(runs.map((run) => run.dataset_id));
      const metrics: Record<string, number | string> = {
        report_generated_at: current.createdAt,
        runs_total: runs.length,
        runs_completed: countStatus(runs, "completed"),
        runs_failed: countStatus(runs, "failed"),
        runs_cancelled: countStatus(runs, "cancelled"),
        jobs_total: jobs.length,
        jobs_completed: countStatus(jobs, "completed"),
        jobs_failed: countStatus(jobs, "failed"),
        jobs_cancelled: countStatus(jobs, "cancelled"),
        artifacts_total: current.artifacts.length,
        artifact_bytes: artifactBytes,
        distinct_run_datasets: uniqueDatasets.size,
      };
      const response = await vizApi.report({
        title: "PharmaML Studio — Session Report",
        subtitle: `Local session snapshot generated ${current.createdAt}; up to 100 runs, 100 jobs, 200 artifacts and 10 run environment snapshots.`,
        theme,
        metrics,
        tables: selectedTables.map((table) => ({
          heading: table.heading,
          rows: [...table.rows],
        })),
        concentrationProfile: null,
        doseAccumulation: null,
        stat: null,
        mode: "sync",
      });
      if (response.mode !== "sync") {
        throw new Error("The report engine returned an unexpected asynchronous response.");
      }
      setReportArtifact(response.artifact);
      setSaved(null);
      setNotice(
        `HTML report created: ${response.artifact.filename} · ${response.artifact.size_bytes.toLocaleString()} bytes.`,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setGenerating(false);
    }
  };

  const handleDownload = async () => {
    if (reportArtifact === null) return;
    setDownloading(true);
    setError(null);
    setNotice(null);
    try {
      const outcome = await saveArtifact({
        artifact_id: reportArtifact.artifact_id,
        filename: reportArtifact.filename,
        sha256: reportArtifact.sha256,
      });
      setSaved(outcome);
      setNotice(
        outcome.saved
          ? `Saved ${outcome.filename}${outcome.path === null ? "" : ` to ${outcome.path}`}.`
          : "The save dialog was cancelled; no file was written.",
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setDownloading(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText aria-hidden className="h-4 w-4" />
          Session report
        </CardTitle>
        <CardDescription>
          Create a self-contained HTML report from the local persisted run, job and artifact registries. The report is stored as a managed artifact and downloaded through the SHA-256 verified save lane.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={includeRuns} onChange={(event) => setIncludeRuns(event.target.checked)} />
              Include persisted experiment runs (latest 100)
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={includeJobs} onChange={(event) => setIncludeJobs(event.target.checked)} />
              Include recent jobs (latest 100)
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={includeArtifacts} onChange={(event) => setIncludeArtifacts(event.target.checked)} />
              Include managed artifacts (latest 200)
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={includeDetails} onChange={(event) => setIncludeDetails(event.target.checked)} />
              Include configuration and environment details for up to 10 completed runs
            </label>
          </div>
          <label className="block text-xs font-medium text-[var(--color-muted-foreground)]">
            HTML theme
            <select
              className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]"
              value={theme}
              onChange={(event) => setTheme(event.target.value as typeof theme)}
            >
              <option value="auto">Follow operating system</option>
              <option value="light">Light</option>
              <option value="dark">Dark</option>
            </select>
          </label>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={() => void handleRefresh()} disabled={loading || generating}>
            <RefreshCw aria-hidden className="h-3.5 w-3.5" />
            {loading ? "Refreshing…" : "Refresh session data"}
          </Button>
          <Button size="sm" onClick={() => void handleGenerate()} disabled={generating || loading}>
            <ShieldCheck aria-hidden className="h-3.5 w-3.5" />
            {generating ? "Creating report…" : "Generate HTML report"}
          </Button>
          {reportArtifact !== null ? (
            <Button size="sm" variant="outline" onClick={() => void handleDownload()} disabled={downloading}>
              <Download aria-hidden className="h-3.5 w-3.5" />
              {downloading ? "Saving…" : "Download verified report"}
            </Button>
          ) : null}
        </div>
        {snapshot !== null ? (
          <div className="grid gap-2 sm:grid-cols-4">
            {([
              ["Runs", String(snapshot.runs.length)],
              ["Jobs", String(snapshot.jobs.length)],
              ["Artifacts", String(snapshot.artifacts.length)],
              ["Stored bytes", snapshot.artifacts.reduce((sum, item) => sum + item.size_bytes, 0).toLocaleString()],
            ] as const).map(([label, value]) => (
              <div key={label} className="rounded-md border border-[var(--color-border)] p-3">
                <p className="text-[11px] text-[var(--color-muted-foreground)]">{label}</p>
                <p className="mt-1 font-mono text-lg">{value}</p>
              </div>
            ))}
          </div>
        ) : null}
        {tables.length > 0 ? (
          <p className="text-xs text-[var(--color-muted-foreground)]">
            Selected sections: {tables.map((table) => table.heading).join(" · ")}. Run details are read from at most ten completed experiment records.
          </p>
        ) : null}
        {reportArtifact !== null ? (
          <div className="rounded-md border border-[var(--color-border)] p-3 text-xs">
            <p className="font-semibold">{reportArtifact.filename}</p>
            <p className="mt-1 text-[var(--color-muted-foreground)]">
              {reportArtifact.size_bytes.toLocaleString()} bytes · SHA-256 {reportArtifact.sha256.slice(0, 20)}…
            </p>
            {saved?.saved ? (
              <p className="mt-1 text-[var(--color-status-success)]">
                Digest verified: {saved.digest_verified === true ? "local SHA-256 matches" : "transport SHA-256 only"}.
              </p>
            ) : null}
          </div>
        ) : null}
        {error !== null ? (
          <div role="alert" className="rounded-md border border-[var(--color-destructive)]/40 bg-[var(--color-destructive)]/5 px-3 py-2 text-sm text-[var(--color-destructive)]">
            {error}
          </div>
        ) : null}
        {notice !== null ? (
          <p role="status" className="text-xs text-[var(--color-muted-foreground)]">{notice}</p>
        ) : null}
      </CardContent>
    </Card>
  );
}
