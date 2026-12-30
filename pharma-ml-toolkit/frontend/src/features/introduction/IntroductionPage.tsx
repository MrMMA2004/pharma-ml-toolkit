import { useCallback, useEffect, useState } from "react";
import {
  ArchiveRestore,
  Database,
  Download,
  FlaskConical,
  HardDrive,
  LoaderCircle,
  RefreshCw,
  WifiOff,
  Workflow,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useTranslation } from "@/services/i18n";
import { AuditTrailCard } from "@/components/system/AuditTrailCard";
import { CapabilityCensusCard } from "@/components/system/CapabilityCensusCard";
import { DemoDataSection } from "@/components/demo/DemoDataSection";
import { DatabasePreferences } from "@/components/system/DatabasePreferences";
import { DesignDirectionsCard } from "@/features/introduction/DesignDirectionsCard";
import { DiagnosticsCard } from "@/components/system/DiagnosticsCard";
import { SessionReportPanel } from "@/components/system/SessionReportPanel";
import { JobCenterCard } from "@/components/system/JobCenterCard";
import { StartupRecoveryNotice } from "@/components/system/StartupRecoveryNotice";
import {
  WorkflowShell,
  type WorkflowStageDef,
} from "@/components/workflow/WorkflowShell";
import { WORKSPACES, type WorkspaceId } from "@/app/workspaces";
import { ApiError } from "@/services/api/client";
import { artifactsApi } from "@/services/artifacts/client";
import type { ArtifactView } from "@/services/artifacts/client";
import { saveDownloadedBlob } from "@/services/artifacts/download";
import {
  databaseApi,
  type DatabaseStatus,
  type JobHistoryRow,
} from "@/services/database/client";

/**
 * The Introduction page — part11 §10.2.
 *
 * Professional and informative; explains what PharmaML Studio is, its
 * computational pharmaceutical purpose, the supported scientific
 * areas, the general workflow, the offline nature and the local
 * backend architecture. It must NOT become a second dashboard of nine
 * large duplicate workspace cards — the workspace list below is a
 * concise directory (label + one line), not a card grid. (part23
 * Stage D §6.2: the directory is laid out on a responsive 1/2/3-column
 * grid so wide canvases are used — the entries stay compact directory
 * rows, never large cards.)
 *
 * (part12 Phase 3) The page now also carries the ONE live surface it
 * always claimed: the studio database card below fetches the real
 * `/api/v1/database` status and the persisted job history, and drives
 * the backup/restore routes — before this, "backup and restore built
 * in" was a description with no GUI consumer anywhere in the app.
 *
 * (part27 Phase 5, r457 — the ninth per-workspace shell migration)
 * The page rides the shared WorkflowShell: the page-local INTRO_STAGES
 * registry carries the four navigable sections (the Ten Workspaces
 * directory, the live capability census, the design-directions
 * evidence, the studio database + the system surfaces), while the
 * shell's own Overview is this page's "What PharmaML Studio Is" — the
 * registry grid plus the caller-owned overviewExtra (the offline
 * badge, the lead paragraph, the three architecture cards, the
 * global demo-data entry point). The r442 draft registry's standalone
 * "overview" stage folded into the shell's Overview (the r456 fold
 * precedent: the registry trues to the shipped rail, and every
 * shell-mounted workspace opens with the shell's own Overview).
 */

/**
 * part23 Stage D §6.4 — the workspaces' one-line scientific
 * purposes: what each workspace computes and what its main output
 * means (the directory's arrow-sequence summary states the lane
 * order; this line states the science). One sentence each, no
 * filler, aligned with the backend's own module docstrings.
 */
const WORKSPACE_PURPOSE: Record<WorkspaceId, string> = {
  introduction:
    "This page — the studio's purpose, its architecture and its live system surfaces (database, jobs, diagnostics).",
  datasets:
    "Curates the molecular table every model reads: validation, cleaning, RDKit descriptors and fingerprints, feature selection and leakage-audited splits.",
  "machine-learning":
    "Classical QSAR — scikit-learn regression/classification over molecular descriptors, with cross-validated hyperparameter search, applicability-domain checks and per-feature attributions.",
  "deep-learning":
    "Neural-network QSAR over the same featurized tables — configurable architecture, live train/validation loss curves and checkpointed models.",
  "generative-ai":
    "De novo molecular design: seeded generative methods propose structures under property constraints, then every proposal is revalidated computationally before ranking.",
  "molecular-docking":
    "Pose prediction — prepared ligands are docked into a receptor binding site and engine-scored, then binding poses and residue interactions are inspected.",
  pkpd:
    "Pharmacokinetic/pharmacodynamic modeling: compartment models fit to concentration–time data, with diagnostics and exposure metrics such as AUC and Cmax.",
  "molecular-dynamics":
    "Post-simulation trajectory analysis — RMSD, RMSF, radius of gyration, hydrogen bonds — over an existing topology/trajectory (analysis, not simulation).",
  visualization:
    "General-purpose figures over pasted data or the session's registered artifacts: descriptive statistics, interactive HTML figures, table exports and HTML reports.",
  "bacteriology-amr":
    "Bacteriology & antimicrobial resistance: organism taxonomy and isolate registries, AST/MIC with versioned EUCAST/CLSI/FDA breakpoint interpretation, resistance phenotypes with MDR/XDR/PDR coverage, genomics adapters, antibiograms with Wilson 95% CIs, and manifest exports — research analysis, never clinical diagnosis.",
};

/**
 * part27 Phase 5 (r457) — the page-local stage registry, mirroring
 * the trued definitions.ts registry verbatim (ids AND labels): the
 * four navigable sections in the shipped order. The r442 draft
 * registry carried FIVE stages with a standalone "overview" stage
 * ("What PharmaML Studio Is") the shell itself now provides (its own
 * Overview is the first stage of every shell-mounted workspace, this
 * page's included — the architecture cards and the lead prose ride
 * the caller-owned overviewExtra under it); the fold follows the r456
 * fold precedent (the registry trues to the shipped rail).
 */
const INTRO_STAGES: readonly WorkflowStageDef[] = [
  {
    id: "workspaces",
    label: "The Ten Workspaces",
    description:
      "The fixed left-to-right workspace directory — the data-to-insight order every workflow hangs on.",
  },
  {
    id: "census",
    label: "Live Capability Census",
    description:
      "The live backend capability census — what is integrated, queued, or reference-only, straight from the registry (never a static list).",
  },
  {
    id: "design-directions",
    label: "Design Directions Evidence",
    description:
      "The design-canvas extraction evidence: why Mineral won, the three numbered principles, and the documented alternatives (documentation only — never selectable themes).",
  },
  {
    id: "database",
    label: "The Studio Database",
    description:
      "The studio database section: registered datasets, saved artifacts, and the restore lane — the durable local store.",
  },
];

type IntroStageId = "overview" | (typeof INTRO_STAGES)[number]["id"];

/** The global search's exact-section request (part27 Phase 5,
 *  r443; extended to this workspace at r457): { stageId, nonce }
 *  or null — the App forwards the routing pair for the
 *  shell-migrated workflows and the page consumes it once. */
export interface IntroStageRequest {
  readonly stageId: string | null;
  readonly nonce: number;
}

export interface IntroductionPageProps {
  /** The pending search request (null when none is pending). */
  readonly stageRequest?: IntroStageRequest | null;
  /** Called exactly once per consumed request, so App can clear it. */
  readonly onStageRequestConsumed?: () => void;
}

export function IntroductionPage({
  stageRequest = null,
  onStageRequestConsumed,
}: IntroductionPageProps) {
  // part27 Phase 5 (r457) — the shell stage state: "overview" is the
  // shell's own first stage (this page's "What PharmaML Studio Is");
  // the four navigable sections follow in rail order.
  const [stage, setStage] = useState<IntroStageId>("overview");

  // part27 Phase 5 (r457) — the global subsection search's
  // exact-section routing: consume the pending request once (the
  // nonce lets repeated requests to the same stage re-fire), and
  // only honor stage ids the shipped registry actually contains —
  // an unknown id degrades to the Overview, never a silent
  // wrong-section jump.
  useEffect(() => {
    if (stageRequest === null) {
      return;
    }
    const requested = stageRequest.stageId;
    const known =
      requested !== null && INTRO_STAGES.some((s) => s.id === requested);
    setStage(known ? (requested as IntroStageId) : "overview");
    onStageRequestConsumed?.();
  }, [stageRequest]);

  return (
    <WorkflowShell
      workflowId="introduction"
      title="Introduction"
      purpose="What PharmaML Studio is, the scientific areas it covers, and the offline local-backend architecture."
      boundaryNotice="Limitation: the scientific engines are research tools, not clinical or regulatory software — every result must be interpreted by a domain scientist before it informs any decision."
      stages={INTRO_STAGES}
      activeStage={stage}
      onStageChange={(id) => setStage(id as IntroStageId)}
      overviewExtra={
        <div className="space-y-4">
          {/* the page's own orientation prose, verbatim from the
              pre-migration header (the shell owns the h1 + purpose;
              this statement stays caller-owned) */}
          <div className="max-w-3xl">
            <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[var(--color-border)] bg-[var(--color-muted)] px-3 py-1 text-xs font-medium text-[var(--color-muted-foreground)]">
              <WifiOff aria-hidden className="h-3.5 w-3.5" />
              Fully offline — your data never leaves this machine
            </div>
            <p className="text-lg leading-relaxed text-[var(--color-muted-foreground)]">
              An offline desktop workbench for computational pharmacy: QSAR
              machine learning over molecular descriptors and fingerprints,
              deep learning, semi-supervised and generative molecular design,
              docking, PK/PD, molecular-dynamics analysis, and a
              visualization workspace — over one Python backend, driven
              through a typed local REST + WebSocket API.
            </p>
          </div>

          {/* the three architecture cards — the "What PharmaML Studio
              Is" orientation, riding the Overview under the registry
              grid (part11 §10.2's three architecture statements) */}
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader>
                <FlaskConical aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
                <CardTitle className="text-base">The scientific backend stays Python</CardTitle>
                <CardDescription>
                  Chemistry, ML, DL, generative, docking, PK/PD, MD analysis
                  and applicability-domain logic run in the packaged Python
                  backend — the UI never reimplements science.
                </CardDescription>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <Workflow aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
                <CardTitle className="text-base">Sequential workflows, real jobs</CardTitle>
                <CardDescription>
                  Every workspace follows its end-to-end workflow; long
                  computations run as managed background jobs with live
                  progress over WebSocket and honest cancellation.
                </CardDescription>
              </CardHeader>
            </Card>
            <Card>
              <CardHeader>
                <HardDrive aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
                <CardTitle className="text-base">Local, durable, yours</CardTitle>
                <CardDescription>
                  Datasets, models, artifacts and job history persist in a
                  local SQLite database plus a backend-managed file vault —
                  with backup and restore built in (the live status, history
                  and backup controls live in the database card below).
                </CardDescription>
              </CardHeader>
            </Card>
          </div>

          {/* part16 §8 (Phase 5): the global demonstration entry point —
              every shipped sample, loadable per its target workflow */}
          <div className="mt-12">
            <DemoDataSection
              heading="Demo data — every workspace"
            />
          </div>
        </div>
      }
    >

      {stage === "workspaces" && (
        <>
          <h2 className="text-xl font-semibold text-[var(--color-foreground)]">
            The ten workspaces
          </h2>
          <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--color-muted-foreground)]">
            Navigation runs left-to-right in a fixed order — the workflow
            from data to insight. Each workspace exposes its complete
            backend configuration; work continues in later campaign rows.
          </p>
          {/* part23 Stage D §6.2 — the directory grid: 1 column at
              phone widths, 2 at ≥768 px, 3 at ≥1280 px, separated by 1 px
              rules (the gap-px + border-colored container) so the ten
              compact rows stay a directory, never large duplicate cards.
              §6.4 — each entry carries its one-line scientific purpose
              under the lane-sequence summary. */}
          <ol className="mt-6 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-border)] md:grid-cols-2 xl:grid-cols-3">
            {WORKSPACES.map((workspace, index) => (
              <li key={workspace.id} className="bg-[var(--color-card)] px-5 py-4">
                <div className="flex gap-3">
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--color-muted)] text-xs font-semibold text-[var(--color-muted-foreground)]">
                    {index + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[var(--color-foreground)]">
                        {workspace.label}
                      </span>
                      {workspace.state === "shell" ? (
                        <span className="rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-muted-foreground)]">
                          workflow row queued
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--color-muted-foreground)]">
                      {workspace.summary}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--color-muted-foreground)]">
                      {WORKSPACE_PURPOSE[workspace.id]}
                    </p>
                  </div>
                </div>
              </li>
            ))}
          </ol>
        </>
      )}

      {stage === "census" && (
        <>
          {/* INT-1 (the roadmap's row 25): the live capability census —
              what `GET /api/v1/capabilities` actually ships, read from the
              registry (read-only, no second registry), so the curated
              directory in the Ten Workspaces stage and the backend's own
              count can be compared honestly — the not-integrated rows name
              their tests and optional deps instead of the page claiming
              them */}
          <CapabilityCensusCard />
        </>
      )}

      {stage === "design-directions" && (
        <>
          {/* part26 R07 — the design-directions evidence card: the canvas's
              three documented variants (Mineral selected; Spectral and
              Catalyst as documentation), the rationale, and the extracted
              data palettes + status roles + plot contract. */}
          <DesignDirectionsCard />
        </>
      )}

      {stage === "database" && (
        <>
          <StudioDatabaseSection />
          {/* part17 §3.2 (the G1 lane): the durable user-preference
              manager — the /database/preferences quartet's first consumer
              (the backend surface that had no client lane at all) */}
          <DatabasePreferences />

          {/* part17 §3.2 (the G1 lane): the global Job Center — the live
              cross-workspace session ledger over GET /api/v1/jobs with the
              authoritative result + cancellation routes (the JobRunCard
              per-workflow lane was never this surface) */}
          <JobCenterCard />

          {/* part25 Phase 8/9 + the r426 connect-up: the audit-trail
              browser — the append-only ledger's own read lane (GET
              /api/v1/audit), filterable by subject and event type,
              newest first, bounded; read-only by construction */}
          <AuditTrailCard />

          {/* part16 §15.5 (Phase 12): the diagnostics/recovery surface —
              dependency + scientific-tool availability, storage health,
              crash diagnostics, logs, recoverable job state, and the safe
              cache cleanup, beside the database/backup half it completes */}
          <div className="mt-12">
            <DiagnosticsCard />
          </div>
          <div className="mt-8">
            <SessionReportPanel />
          </div>
        </>
      )}
    </WorkflowShell>
  );
}

/** The persisted job-state chip (the history view of JobRunCard's states). */
function JobStateChip({ state }: { state: string }) {
  const tone =
    state === "COMPLETED"
      ? "text-[var(--color-status-success)]"
      : state === "FAILED"
        ? "text-[var(--color-status-error)]"
        : "text-[var(--color-muted-foreground)]";
  return (
    <span
      className={`inline-flex items-center rounded-full bg-[var(--color-muted)] px-2 py-0.5 text-[11px] font-medium ${tone}`}
    >
      {state}
    </span>
  );
}

function _errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    // part23 Stage D §6.1 — surface the backend's own detail (the
    // FastAPI {"detail": …} envelope), never a bare "API 503"; the
    // visualization workspace's describeError rides the same rule
    const detail = err.detail;
    if (
      typeof detail === "object" &&
      detail !== null &&
      "detail" in detail &&
      typeof (detail as Record<string, unknown>)["detail"] === "string"
    ) {
      return `The backend answered ${err.status}: ${
        (detail as Record<string, string>)["detail"]
      }`;
    }
    if (typeof detail === "string") {
      return `The backend answered ${err.status}: ${detail}`;
    }
    return `The backend answered ${err.status}: ${err.message}`;
  }
  return err instanceof Error ? err.message : String(err);
}

/**
 * The studio database card — the live persistence surface.
 *
 * Fetches `GET /api/v1/database` (status + row counts) and
 * `GET /api/v1/database/jobs?limit=6` (the persisted history), and
 * drives the backup (`POST /database/backup` → a `database`-kind
 * artifact, downloadable through the digest-verified artifact lane)
 * and restore (`POST /database/restore`) routes. Restore replaces
 * the live registry with the backup's registry — the confirm step
 * states that plainly instead of hiding it.
 */
function StudioDatabaseSection() {
  const { t } = useTranslation();
  const studioDatabase = t.systemLedger.studioDatabase;
  const [status, setStatus] = useState<DatabaseStatus | null>(null);
  const [ephemeralReason, setEphemeralReason] = useState<string | null>(null);
  const [jobs, setJobs] = useState<readonly JobHistoryRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<"backup" | "restore" | null>(null);
  const [backupArtifact, setBackupArtifact] = useState<ArtifactView | null>(null);
  const [restoreId, setRestoreId] = useState("");
  const [confirmingRestore, setConfirmingRestore] = useState(false);
  const [restoreNote, setRestoreNote] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const next = await databaseApi.status();
      if (next.persistent) {
        setStatus(next);
        setEphemeralReason(null);
        try {
          setJobs(await databaseApi.jobHistory(6));
        } catch (err) {
          // a durable instance should answer the history lane; a
          // non-409 failure here is a real error worth showing
          if (err instanceof ApiError && err.status === 409) {
            setJobs(null);
          } else {
            throw err;
          }
        }
      } else {
        setStatus(null);
        setJobs(null);
        setEphemeralReason(next.reason);
      }
    } catch (err) {
      setError(_errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleBackup() {
    setBusy("backup");
    setError(null);
    setRestoreNote(null);
    try {
      const result = await databaseApi.backup();
      setBackupArtifact(result.artifact);
      setRestoreId((current) => current || result.artifact.artifact_id);
      await refresh();
    } catch (err) {
      setError(_errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function handleRestore() {
    if (!restoreId.trim()) return;
    setBusy("restore");
    setError(null);
    setRestoreNote(null);
    try {
      await databaseApi.restore(restoreId.trim());
      setRestoreNote(
        "Database restored — the live registry was rebuilt from the backup.",
      );
      setBackupArtifact(null);
      setConfirmingRestore(false);
      await refresh();
    } catch (err) {
      setError(_errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  async function handleDownloadBackup() {
    if (!backupArtifact) return;
    setBusy("backup");
    setError(null);
    try {
      const download = await artifactsApi.download(backupArtifact.artifact_id);
      // part30 Phase 5 — the view-first trusted name + the format
      // signature verification ride saveDownloadedBlob itself
      await saveDownloadedBlob(download, download.filename, backupArtifact);
    } catch (err) {
      setError(_errorMessage(err));
    } finally {
      setBusy(null);
    }
  }

  return (
    <section className="mt-12" aria-label={studioDatabase.sectionAria}>
      <div className="flex items-center gap-2">
        <Database aria-hidden className="h-5 w-5 text-[var(--color-primary)]" />
        <h2 className="text-xl font-semibold text-[var(--color-foreground)]">
          The studio database
        </h2>
      </div>
      <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[var(--color-muted-foreground)]">
        Live status, the persisted job history and the backup/restore
        controls — the same SQLite database and file vault the
        workspaces write into, read back over the local REST API.
      </p>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-[var(--color-status-error)] bg-[var(--color-status-error-bg)] px-4 py-3 text-sm text-[var(--color-status-error)]"
        >
          {error}
        </div>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="text-base font-semibold text-[var(--color-foreground)]">
                Status
              </h3>
              <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
                {loading
                  ? "Reading the local database…"
                  : status
                    ? `Durable — ${status.database} in ${status.data_dir} (schema v${status.schema_version}, ${status.journal_mode} journal, integrity: ${status.integrity}).`
                    : ephemeralReason
                      ? `Non-durable instance — ${ephemeralReason}`
                      : "Status unavailable."}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void refresh()}
              disabled={loading}
            >
              {loading ? (
                <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw aria-hidden className="h-4 w-4" />
              )}
              Refresh
            </Button>
          </div>
          {status ? (
            <dl className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              {(
                [
                  ["datasets", "Datasets"],
                  ["trained_models", "Trained models"],
                  ["generative_priors", "Generative priors"],
                  ["jobs", "Job records"],
                  ["artifacts", "Artifacts"],
                  ["user_preferences", "Preferences"],
                ] as const
              ).map(([key, label]) => (
                <div
                  key={key}
                  className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] px-3 py-2"
                >
                  <dt className="text-xs text-[var(--color-muted-foreground)]">
                    {label}
                  </dt>
                  <dd className="font-semibold text-[var(--color-foreground)]">
                    {status.tables[key] ?? 0}
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}

          {/* INT-2 (the roadmap's row 26): the startup-recovery verdict
              the database status has always carried, never rendered —
              presence shows the per-table re-registration counts and the
              full report behind the bounded-JSON reveal; a clean startup
              stays silent */}
          <StartupRecoveryNotice report={status?.startup_recovery} />
        </Card>

        <Card className="p-5">
          <h3 className="text-base font-semibold text-[var(--color-foreground)]">
            Backup &amp; restore
          </h3>
          <p className="mt-1 text-sm text-[var(--color-muted-foreground)]">
            A backup snapshots the SQLite database plus the vault
            payloads into one registered artifact. Restoring replaces
            the live registry with the backup&rsquo;s registry.
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              onClick={() => void handleBackup()}
              disabled={busy !== null || !status}
            >
              {busy === "backup" ? (
                <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />
              ) : (
                <ArchiveRestore aria-hidden className="h-4 w-4" />
              )}
              Create backup
            </Button>
            {backupArtifact ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void handleDownloadBackup()}
                disabled={busy !== null}
              >
                <Download aria-hidden className="h-4 w-4" />
                Download {backupArtifact.size_bytes.toLocaleString()} B
              </Button>
            ) : null}
          </div>
          {backupArtifact ? (
            <p className="mt-2 font-mono text-xs text-[var(--color-muted-foreground)]">
              {backupArtifact.artifact_id} · sha256 {backupArtifact.sha256.slice(0, 16)}…
            </p>
          ) : null}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <label className="sr-only" htmlFor="restore-artifact-id">
              Artifact id to restore
            </label>
            <input
              id="restore-artifact-id"
              value={restoreId}
              onChange={(event) => setRestoreId(event.target.value)}
              placeholder={studioDatabase.restoreIdPlaceholder}
              className="min-w-0 flex-1 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-1.5 font-mono text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)]"
            />
            {confirmingRestore ? (
              <Button
                size="sm"
                onClick={() => void handleRestore()}
                disabled={busy !== null || !restoreId.trim()}
              >
                {busy === "restore" ? (
                  <LoaderCircle aria-hidden className="h-4 w-4 animate-spin" />
                ) : null}
                Confirm replace
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => setConfirmingRestore(true)}
                disabled={busy !== null || !restoreId.trim()}
              >
                Restore…
              </Button>
            )}
          </div>
          {confirmingRestore ? (
            <p className="mt-2 text-xs text-[var(--color-status-error)]">
              Restoring replaces the session&rsquo;s current datasets,
              models, priors and artifacts with the backup&rsquo;s
              registry.
            </p>
          ) : null}
          {restoreNote ? (
            <p className="mt-2 text-xs text-[var(--color-status-success)]">
              {restoreNote}
            </p>
          ) : null}
        </Card>
      </div>

      <div className="mt-4 overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-card)]">
        <div className="border-b border-[var(--color-border)] px-5 py-3">
          <h3 className="text-sm font-semibold text-[var(--color-foreground)]">
            Recent jobs (persisted history)
          </h3>
        </div>
        {jobs && jobs.length > 0 ? (
          <table className="w-full text-left text-sm">
            <thead className="bg-[var(--color-muted)] text-xs text-[var(--color-muted-foreground)]">
              <tr>
                <th scope="col" className="px-5 py-2 font-medium">State</th>
                <th scope="col" className="px-5 py-2 font-medium">Operation</th>
                <th scope="col" className="px-5 py-2 font-medium">Workspace</th>
                <th scope="col" className="px-5 py-2 font-medium">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--color-border)]">
              {jobs.map((job) => (
                <tr key={job.job_id} className="align-top">
                  <td className="px-5 py-2.5">
                    <JobStateChip state={job.state} />
                  </td>
                  <td className="px-5 py-2.5 font-mono text-xs text-[var(--color-foreground)]">
                    {job.operation}
                  </td>
                  <td className="px-5 py-2.5 text-[var(--color-muted-foreground)]">
                    {job.workspace}
                  </td>
                  <td className="px-5 py-2.5 text-xs text-[var(--color-muted-foreground)]">
                    {job.created_at}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="px-5 py-4 text-sm text-[var(--color-muted-foreground)]">
            {loading
              ? "Reading the job history…"
              : "No persisted jobs yet — run a computation in any workspace and it lands here."}
          </p>
        )}
      </div>
    </section>
  );
}
