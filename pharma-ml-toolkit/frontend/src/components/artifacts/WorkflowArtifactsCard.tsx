/**
 * The workflow result card (part25 Phase 8) — every artifact a
 * workflow produced, under the workflow itself.
 *
 * The phase's ownership rule: artifacts registered with
 * `provenance.workflow = <family>` belong to that workflow's surface
 * (this card, mounted in the producing page); the generic
 * Visualization keeps only the UNOWNED artifacts + the cross-workflow
 * comparison.  The same chart type may appear under several
 * workflows — the context (the provenance line: run/job, dataset,
 * model) is what disambiguates.
 *
 * Every row carries the phase's metadata contract: filename, kind,
 * MIME, size, SHA-256, timestamp, and the run/job + dataset/model
 * references.  The Download button is the REAL save lane
 * (`services/artifacts/download.ts`): fetch -> digest verification ->
 * the browser anchor or the Tauri save dialog — never status text
 * alone, and a digest mismatch REFUSES the save.
 *
 * R436 (part26 Phase 10 / R10) — the refresh-after-success rule: the
 * card reloads itself (debounced) on every terminal-result event the
 * session bus emits (`job.completed` / `result.ready`), so a finished
 * calculation's new artifacts appear without a page remount; the
 * manual Refresh button stays for the sync lanes (their artifacts
 * already render in the calling lane's own result card — this card
 * is the workflow's rollup).  When the event stream is unavailable
 * (the startup handshake incomplete), the card degrades honestly:
 * the manual Refresh only, never fabricated events.
 */

import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertTriangle, Download, Eye, RefreshCw } from "lucide-react";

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
import {
  ArtifactDigestMismatchError,
  saveArtifact,
  sanitizeArtifactFilename,
} from "@/services/artifacts/download";
import { getEventStream } from "@/services/websocket/client";
import type { EventEnvelope } from "@/services/websocket/events";

export interface WorkflowArtifactsCardProps {
  /** The owning workflow family (e.g. "ml", "docking", "md"). */
  readonly workflow: string;
  readonly title?: string;
  readonly description?: string;
  /** Optional reference filters (the producing calculation's ids). */
  readonly runId?: string;
  readonly jobId?: string;
  readonly datasetId?: string;
  readonly modelId?: string;
  /**
   * Bump to force a reload (a page refreshes the card after it
   * produced a new artifact).
   */
  readonly refreshKey?: number;
}

/** One row's per-download status (the save lane's honest answer). */
interface RowStatus {
  readonly kind: "saved" | "refused" | "cancelled" | "error";
  readonly text: string;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KiB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

function formatTimestamp(iso: string): string {
  return iso.slice(0, 19).replace("T", " ");
}

/** The provenance line: the producing calculation's references. */
function provenanceLine(artifact: ArtifactView): string {
  const parts: string[] = [];
  const workflow = artifact.provenance["workflow"];
  if (typeof workflow === "string" && workflow !== "") {
    parts.push(workflow);
  }
  const runId = artifact.provenance["run_id"];
  if (typeof runId === "string" && runId !== "") {
    parts.push(`run ${runId}`);
  }
  const jobId = artifact.provenance["job_id"];
  if (typeof jobId === "string" && jobId !== "") {
    parts.push(`job ${jobId}`);
  }
  const datasetId = artifact.provenance["dataset_id"];
  if (typeof datasetId === "string" && datasetId !== "") {
    parts.push(`dataset ${datasetId}`);
  }
  const modelId = artifact.provenance["model_id"];
  if (typeof modelId === "string" && modelId !== "") {
    parts.push(`model ${modelId}`);
  }
  return parts.length > 0 ? parts.join(" · ") : "unowned";
}

export function WorkflowArtifactsCard({
  workflow,
  title,
  description,
  runId,
  jobId,
  datasetId,
  modelId,
  refreshKey = 0,
}: WorkflowArtifactsCardProps) {
  const [artifacts, setArtifacts] = useState<readonly ArtifactView[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<Record<string, RowStatus>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const reload = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const rows = await artifactsApi.list({
        workflow,
        ...(runId !== undefined ? { run_id: runId } : {}),
        ...(jobId !== undefined ? { job_id: jobId } : {}),
        ...(datasetId !== undefined ? { dataset_id: datasetId } : {}),
        ...(modelId !== undefined ? { model_id: modelId } : {}),
      });
      setArtifacts(rows);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : String(cause),
      );
    } finally {
      setBusy(false);
    }
  }, [workflow, runId, jobId, datasetId, modelId]);

  useEffect(() => {
    void reload();
  }, [reload, refreshKey]);

  // R436 (part26 Phase 10 / R10) — the refresh-after-success
  // subscription: every terminal-result event on the session bus
  // (job.completed / result.ready — the pair one finished job emits)
  // schedules ONE debounced reload, so the rollup shows the finished
  // calculation's new artifacts without a remount.  The stream is a
  // guarded dependency: unavailable (the handshake incomplete, the
  // test host) degrades to the manual Refresh only — never a
  // fabricated event, never a crash.
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let unsubscribe: (() => void) | null = null;
    try {
      const stream = getEventStream();
      unsubscribe = stream.subscribe((envelope: EventEnvelope) => {
        if (
          envelope.event_type !== "job.completed" &&
          envelope.event_type !== "result.ready"
        ) {
          return;
        }
        if (timer !== null) {
          clearTimeout(timer);
        }
        timer = setTimeout(() => {
          if (!cancelled) {
            void reload();
          }
        }, 400);
      });
    } catch {
      unsubscribe = null;
    }
    return () => {
      cancelled = true;
      if (timer !== null) {
        clearTimeout(timer);
      }
      unsubscribe?.();
    };
  }, [reload]);

  const handleDownload = useCallback(async (artifact: ArtifactView) => {
    setStatuses((prev) => ({
      ...prev,
      [artifact.artifact_id]: {
        kind: "saved",
        text: "verifying + saving…",
      },
    }));
    try {
      const result = await saveArtifact({
        artifact_id: artifact.artifact_id,
        filename: artifact.filename,
        sha256: artifact.sha256,
      });
      if (result.cancelled) {
        setStatuses((prev) => ({
          ...prev,
          [artifact.artifact_id]: {
            kind: "cancelled",
            text: "save cancelled (the dialog was closed)",
          },
        }));
        return;
      }
      const digestNote =
        result.digest_verified === true
          ? `digest verified ${result.sha256.slice(0, 12)}…`
          : "route digest received; local re-computation unavailable";
      setStatuses((prev) => ({
        ...prev,
        [artifact.artifact_id]: {
          kind: "saved",
          text:
            result.channel === "tauri-save-dialog"
              ? `saved ${formatBytes(result.size_bytes)} -> ${result.path} (${digestNote})`
              : `downloaded ${result.filename} (${formatBytes(result.size_bytes)}, ${digestNote})`,
        },
      }));
    } catch (cause) {
      if (cause instanceof ArtifactDigestMismatchError) {
        setStatuses((prev) => ({
          ...prev,
          [artifact.artifact_id]: {
            kind: "refused",
            text:
              "DIGEST MISMATCH — the bytes differ from the registry's " +
              "promise; the save was REFUSED",
          },
        }));
        return;
      }
      setStatuses((prev) => ({
        ...prev,
        [artifact.artifact_id]: {
          kind: "error",
          text: cause instanceof Error ? cause.message : String(cause),
        },
      }));
    }
  }, []);

  const summary = useMemo(() => {
    const bytes = artifacts.reduce((sum, a) => sum + a.size_bytes, 0);
    return `${artifacts.length} artifact${artifacts.length === 1 ? "" : "s"} · ${formatBytes(bytes)}`;
  }, [artifacts]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title ?? `Workflow artifacts — ${workflow}`}</CardTitle>
        <CardDescription>
          {description ??
            "Every artifact this workflow produced, with its run/job + dataset/model provenance, digest-verified downloads and metadata."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {busy ? "loading…" : error !== null ? "unavailable" : summary}
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void reload()}
            disabled={busy}
            aria-label="Refresh the workflow artifacts"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </Button>
        </div>
        {error !== null ? (
          <p
            className="mt-2 rounded border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive"
            role="alert"
          >
            the workflow artifacts could not be loaded: {error}
          </p>
        ) : null}
        {busy ? (
          <p className="mt-3 text-sm text-muted-foreground">
            loading the workflow's artifacts…
          </p>
        ) : artifacts.length === 0 && error === null ? (
          <p className="mt-3 text-sm text-muted-foreground">
            no artifacts recorded under this workflow yet — run a calculation
            and its outputs (charts, tables, exports) will appear here.
          </p>
        ) : (
          <div className="mt-3 max-h-96 overflow-y-auto pr-1">
            <table className="w-full text-sm">
              <caption className="sr-only">
                The artifacts produced by the {workflow} workflow
              </caption>
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th scope="col" className="py-2 pr-2 font-medium">File</th>
                  <th scope="col" className="py-2 pr-2 font-medium">Kind</th>
                  <th scope="col" className="py-2 pr-2 font-medium">Size</th>
                  <th scope="col" className="py-2 pr-2 font-medium">Created</th>
                  <th scope="col" className="py-2 pr-2 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {artifacts.map((artifact) => {
                  const status = statuses[artifact.artifact_id];
                  const isOpen = expanded[artifact.artifact_id] === true;
                  return (
                    <tr key={artifact.artifact_id} className="border-b align-top">
                      <td className="py-2 pr-2">
                        <p className="font-mono text-xs break-all">
                          {artifact.filename}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          {provenanceLine(artifact)}
                        </p>
                      </td>
                      <td className="py-2 pr-2">
                        <span className="rounded bg-muted px-1.5 py-0.5 text-xs">
                          {artifact.kind}
                        </span>
                        <p className="mt-1 text-xs text-muted-foreground">
                          {artifact.content_type}
                        </p>
                      </td>
                      <td className="py-2 pr-2 whitespace-nowrap">
                        {formatBytes(artifact.size_bytes)}
                      </td>
                      <td className="py-2 pr-2 whitespace-nowrap text-xs">
                        {formatTimestamp(artifact.created_at)}
                      </td>
                      <td className="py-2 pr-2">
                        <div className="flex flex-wrap gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleDownload(artifact)}
                            aria-label={`Download ${artifact.filename}`}
                          >
                            <Download className="h-4 w-4" aria-hidden="true" />
                            Download
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setExpanded((prev) => ({
                                ...prev,
                                [artifact.artifact_id]: !isOpen,
                              }))
                            }
                            aria-expanded={isOpen}
                            aria-label={`View metadata for ${artifact.filename}`}
                          >
                            <Eye className="h-4 w-4" aria-hidden="true" />
                            {isOpen ? "Hide" : "View"}
                          </Button>
                        </div>
                        {status !== undefined ? (
                          <p
                            className={
                              status.kind === "refused" || status.kind === "error"
                                ? "mt-1 text-xs font-medium text-destructive"
                                : "mt-1 text-xs text-muted-foreground"
                            }
                            aria-live="polite"
                          >
                            {status.kind === "refused" ? (
                              <AlertTriangle
                                className="mr-1 inline h-3 w-3"
                                aria-hidden="true"
                              />
                            ) : null}
                            {status.text}
                          </p>
                        ) : null}
                        {isOpen ? (
                          <div className="mt-2 rounded border bg-muted/40 p-2 text-xs">
                            <p className="break-all">
                              <span className="font-medium">sha256:</span>{" "}
                              {artifact.sha256}
                            </p>
                            <p>
                              <span className="font-medium">suggested name:</span>{" "}
                              {sanitizeArtifactFilename(
                                artifact.filename,
                                artifact.artifact_id,
                              )}
                            </p>
                            <p>
                              <span className="font-medium">download:</span>{" "}
                              {artifact.download_url}
                            </p>
                            <pre className="mt-1 max-h-40 overflow-auto rounded bg-background p-2 font-mono text-[11px]">
                              {JSON.stringify(
                                {
                                  kind: artifact.kind,
                                  content_type: artifact.content_type,
                                  size_bytes: artifact.size_bytes,
                                  provenance: artifact.provenance,
                                  meta: artifact.meta,
                                },
                                null,
                                2,
                              )}
                            </pre>
                          </div>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
