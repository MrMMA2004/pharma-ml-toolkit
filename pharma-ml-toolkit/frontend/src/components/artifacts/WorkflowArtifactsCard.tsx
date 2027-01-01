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

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Download, Eye, RefreshCw, Upload } from "lucide-react";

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
  type SaveChannel,
} from "@/services/artifacts/download";
import { countedNoun, fmtN, useTranslation } from "@/services/i18n";
import type { Dictionary } from "@/services/i18n";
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

/**
 * One row's per-download status (the save lane's honest answer) —
 * part27 Phase 6 (r577): the MACHINE pieces (the channel, the
 * filename, the path, the byte figure, the digest verdict) live
 * here in component state and the wording composes at render time
 * from the live dictionary (the r485 stale-closure lesson — a locale
 * switch re-renders an existing status line without a re-download).
 */
type RowStatus =
  | { readonly kind: "busy" }
  | {
      readonly kind: "saved";
      readonly channel: SaveChannel;
      readonly filename: string;
      readonly path: string | null;
      readonly sizeBytes: number;
      readonly digestPrefix: string;
      readonly digestVerified: boolean | null;
      /** part27 Phase 16 (r683) — REQ-36's read-back verdict. */
      readonly readBackVerified: boolean | null;
    }
  | { readonly kind: "refused" }
  | { readonly kind: "cancelled" }
  | { readonly kind: "error"; readonly message: string };

/** The save-lane status wording, composed from the live branch. */
function rowStatusText(
  status: RowStatus,
  strings: Dictionary["workflowArtifactsCard"],
): string {
  switch (status.kind) {
    case "busy":
      return strings.verifyingSavingLabel;
    case "cancelled":
      return strings.cancelledMessage;
    case "refused":
      return strings.digestMismatchMessage;
    case "error":
      return status.message;
    case "saved": {
      const digestNote =
        status.digestVerified === true
          ? fmtN(strings.digestVerifiedTemplate, [status.digestPrefix])
          : strings.digestUnverifiedNote;
      // part27 Phase 16 (r683) — REQ-36: the read-back verdict's own
      // note rides the status (a null verdict renders nothing — the
      // browser anchor + the cancelled dialog never claim parity)
      const readBackNote =
        status.readBackVerified === null
          ? ""
          : status.readBackVerified
            ? ` ${strings.readBackVerifiedNote}`
            : ` ${strings.readBackMismatchNote}`;
      return status.channel === "tauri-save-dialog"
        ? fmtN(strings.savedTauriTemplate, [
            formatBytes(status.sizeBytes),
            status.path ?? "",
            digestNote,
          ]) + readBackNote
        : fmtN(strings.downloadedBrowserTemplate, [
            status.filename,
            formatBytes(status.sizeBytes),
            digestNote,
          ]);
    }
  }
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
function provenanceLine(
  artifact: ArtifactView,
  strings: Dictionary["workflowArtifactsCard"],
): string {
  const parts: string[] = [];
  const workflow = artifact.provenance["workflow"];
  if (typeof workflow === "string" && workflow !== "") {
    parts.push(workflow);
  }
  const runId = artifact.provenance["run_id"];
  if (typeof runId === "string" && runId !== "") {
    parts.push(fmtN(strings.runRefTemplate, [runId]));
  }
  const jobId = artifact.provenance["job_id"];
  if (typeof jobId === "string" && jobId !== "") {
    parts.push(fmtN(strings.jobRefTemplate, [jobId]));
  }
  const datasetId = artifact.provenance["dataset_id"];
  if (typeof datasetId === "string" && datasetId !== "") {
    parts.push(fmtN(strings.datasetRefTemplate, [datasetId]));
  }
  const modelId = artifact.provenance["model_id"];
  if (typeof modelId === "string" && modelId !== "") {
    parts.push(fmtN(strings.modelRefTemplate, [modelId]));
  }
  return parts.length > 0 ? parts.join(" · ") : strings.unowned;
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
  // part27 Phase 6 (r577) — the card's chrome rides the live locale
  // through the ``workflowArtifactsCard`` branch; every machine VALUE
  // (the workflow token, the rows' filenames/kinds/MIME/sizes/sha256s/
  // timestamps, the run/job/dataset/model ids, the download routes,
  // the backend's error payload) stays machine.
  const { locale, t } = useTranslation();
  const strings = t.workflowArtifactsCard;
  const [artifacts, setArtifacts] = useState<readonly ArtifactView[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statuses, setStatuses] = useState<Record<string, RowStatus>>({});
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [bundleBusy, setBundleBusy] = useState(false);
  const [bundleStatus, setBundleStatus] = useState<RowStatus | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importMessage, setImportMessage] = useState<
    { readonly kind: "ok" | "error"; readonly text: string } | null
  >(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);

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
      [artifact.artifact_id]: { kind: "busy" },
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
          [artifact.artifact_id]: { kind: "cancelled" },
        }));
        return;
      }
      setStatuses((prev) => ({
        ...prev,
        [artifact.artifact_id]: {
          kind: "saved",
          channel: result.channel,
          filename: result.filename,
          path: result.path,
          sizeBytes: result.size_bytes,
          digestPrefix: result.sha256.slice(0, 12),
          digestVerified: result.digest_verified,
          readBackVerified: result.read_back_verified,
        },
      }));
    } catch (cause) {
      if (cause instanceof ArtifactDigestMismatchError) {
        setStatuses((prev) => ({
          ...prev,
          [artifact.artifact_id]: { kind: "refused" },
        }));
        return;
      }
      setStatuses((prev) => ({
        ...prev,
        [artifact.artifact_id]: {
          kind: "error",
          message: cause instanceof Error ? cause.message : String(cause),
        },
      }));
    }
  }, []);

  const handleExportBundle = useCallback(async () => {
    setBundleBusy(true);
    setBundleStatus({ kind: "busy" });
    try {
      const bundle = await artifactsApi.exportBundle({
        workflow,
        ...(runId !== undefined ? { run_id: runId } : {}),
        ...(jobId !== undefined ? { job_id: jobId } : {}),
        ...(datasetId !== undefined ? { dataset_id: datasetId } : {}),
        ...(modelId !== undefined ? { model_id: modelId } : {}),
        filename: `${workflow}-results`,
      });
      const result = await saveArtifact({
        artifact_id: bundle.artifact.artifact_id,
        filename: bundle.artifact.filename,
        sha256: bundle.artifact.sha256,
      });
      if (result.cancelled) {
        setBundleStatus({ kind: "cancelled" });
        return;
      }
      setBundleStatus({
        kind: "saved",
        channel: result.channel,
        filename: result.filename,
        path: result.path,
        sizeBytes: result.size_bytes,
        digestPrefix: result.sha256.slice(0, 12),
        digestVerified: result.digest_verified,
        readBackVerified: result.read_back_verified,
      });
      void reload();
    } catch (cause) {
      if (cause instanceof ArtifactDigestMismatchError) {
        setBundleStatus({ kind: "refused" });
        return;
      }
      setBundleStatus({
        kind: "error",
        message: cause instanceof Error ? cause.message : String(cause),
      });
    } finally {
      setBundleBusy(false);
    }
  }, [workflow, runId, jobId, datasetId, modelId, reload]);

  const handleImportBundle = useCallback(
    async (file: File) => {
      setImportBusy(true);
      setImportMessage(null);
      try {
        const result = await artifactsApi.importBundle(file);
        setImportMessage({
          kind: "ok",
          text: fmtN(strings.importedTemplate, [String(result.count)]),
        });
        void reload();
      } catch (cause) {
        setImportMessage({
          kind: "error",
          text: fmtN(strings.importFailedTemplate, [
            cause instanceof Error ? cause.message : String(cause),
          ]),
        });
      } finally {
        setImportBusy(false);
      }
    },
    [reload, strings],
  );

  const summary = useMemo(() => {
    const bytes = artifacts.reduce((sum, a) => sum + a.size_bytes, 0);
    return fmtN(
      strings.summaryTemplate,
      [
        String(artifacts.length),
        countedNoun(locale, strings.artifactNoun, artifacts.length),
        formatBytes(bytes),
      ],
    );
  }, [artifacts, locale, strings]);

  return (
    <Card>
      <CardHeader>
        <CardTitle>{title ?? fmtN(strings.titleTemplate, [workflow])}</CardTitle>
        <CardDescription>
          {description ?? strings.description}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between gap-2">
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {busy ? strings.loadingStatus : error !== null ? strings.unavailableStatus : summary}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={importInputRef}
              type="file"
              accept=".zip,application/zip"
              className="sr-only"
              aria-label={strings.importBundleAria}
              onChange={(event) => {
                const chosen = event.target.files?.[0];
                event.target.value = "";
                if (chosen !== undefined) {
                  void handleImportBundle(chosen);
                }
              }}
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() => importInputRef.current?.click()}
              disabled={busy || importBusy}
              aria-label={strings.importBundleButton}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              {importBusy ? strings.importingLabel : strings.importBundleButton}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void handleExportBundle()}
              disabled={busy || bundleBusy}
              aria-label={strings.exportAllAria}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              {bundleBusy ? strings.exportingAllLabel : strings.exportAllButton}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => void reload()}
              disabled={busy}
              aria-label={strings.refreshAria}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              {strings.refreshButton}
            </Button>
          </div>
        </div>
        {importMessage !== null ? (
          <p
            className={
              importMessage.kind === "error"
                ? "mt-2 text-xs font-medium text-destructive"
                : "mt-2 text-xs text-muted-foreground"
            }
            aria-live="polite"
          >
            {importMessage.text}
          </p>
        ) : null}
        {bundleStatus !== null ? (
          <p
            className={
              bundleStatus.kind === "refused" || bundleStatus.kind === "error"
                ? "mt-2 text-xs font-medium text-destructive"
                : "mt-2 text-xs text-muted-foreground"
            }
            aria-live="polite"
          >
            {bundleStatus.kind === "refused" ? (
              <AlertTriangle
                className="mr-1 inline h-3 w-3"
                aria-hidden="true"
              />
            ) : null}
            {rowStatusText(bundleStatus, strings)}
          </p>
        ) : null}
        {error !== null ? (
          <p
            className="mt-2 rounded border border-destructive/40 bg-destructive/10 p-2 text-sm text-destructive"
            role="alert"
          >
            {fmtN(strings.errorTemplate, [error])}
          </p>
        ) : null}
        {busy ? (
          <p className="mt-3 text-sm text-muted-foreground">
            {strings.busyLine}
          </p>
        ) : artifacts.length === 0 && error === null ? (
          <p className="mt-3 text-sm text-muted-foreground">
            {strings.emptyState}
          </p>
        ) : (
          <div className="relative mt-3 max-h-96 overflow-auto pr-1">
            <table className="w-full text-sm">
              <caption className="sr-only">
                {fmtN(strings.captionTemplate, [workflow])}
              </caption>
              <thead>
                <tr className="border-b text-left text-muted-foreground">
                  <th scope="col" className="py-2 pr-2 font-medium">{strings.headerFile}</th>
                  <th scope="col" className="py-2 pr-2 font-medium">{strings.headerKind}</th>
                  <th scope="col" className="py-2 pr-2 font-medium">{strings.headerSize}</th>
                  <th scope="col" className="py-2 pr-2 font-medium">{strings.headerCreated}</th>
                  <th scope="col" className="py-2 pr-2 font-medium">
                    <span className="sr-only">{strings.headerActions}</span>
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
                          {provenanceLine(artifact, strings)}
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
                            aria-label={fmtN(strings.downloadAriaTemplate, [
                              artifact.filename,
                            ])}
                          >
                            <Download className="h-4 w-4" aria-hidden="true" />
                            {strings.downloadButton}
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
                            aria-label={fmtN(
                              strings.viewMetadataAriaTemplate,
                              [artifact.filename],
                            )}
                          >
                            <Eye className="h-4 w-4" aria-hidden="true" />
                            {isOpen ? strings.hideButton : strings.viewButton}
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
                            {rowStatusText(status, strings)}
                          </p>
                        ) : null}
                        {isOpen ? (
                          <div className="mt-2 rounded border bg-muted/40 p-2 text-xs">
                            <p className="break-all">
                              <span className="font-medium">{strings.shaLabel}</span>{" "}
                              {artifact.sha256}
                            </p>
                            <p>
                              <span className="font-medium">{strings.suggestedNameLabel}</span>{" "}
                              {sanitizeArtifactFilename(
                                artifact.filename,
                                artifact.artifact_id,
                              )}
                            </p>
                            <p>
                              <span className="font-medium">{strings.downloadLabel}</span>{" "}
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
