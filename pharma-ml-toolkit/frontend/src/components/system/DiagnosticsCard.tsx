/**
 * part16 §15.5 — the Diagnostics card (the Phase-12 frontend lane).
 *
 * The §15.5 "Diagnostics and Recovery" surface over
 * `GET /api/v1/system/diagnostics`, mounted in the Introduction
 * workspace beside the studio-database section (which already owns
 * the backup/restore + job-history half of §15.5): the dependency
 * availability table (the requirements.txt vocabulary with the
 * required/optional tiers), the scientific-tool probes (rdkit /
 * torch / selfies with their functional results), the storage
 * health (disk, the SQLite database, the vault), the crash
 * diagnostics (the recent FAILED jobs with their errors), the log
 * configuration report, and the recoverable job state (the two
 * views honestly split).
 *
 * The one mutation control is the safe cache cleanup — §15.5's own
 * lane: `POST /api/v1/system/cache/cleanup` clears ONLY the
 * enumerated derived cache, and the card renders the preserved
 * guarantee verbatim with the result. Nothing else here mutates
 * anything: the diagnostics are read-only by design.
 *
 * (part27 Phase 6, flight 12 — the diagnostics lane, the LAST
 * Introduction page-body surface): the card's chrome rides the live
 * locale through the `diagnostics` dictionary branch; every VALUE
 * stays machine — the dependency names, the versions, the probe
 * expressions, the tier tokens, the byte figures with their GB/kB
 * units, the crash rows, the log level, the recovery state tokens —
 * so only the chrome localizes. The §15.5 guarantee quote stays
 * VERBATIM in both locales (the requirements' own English sentence);
 * the cleanup note renders from the LIVE dictionary at render time
 * (the machine count held in state, never a locale-frozen closure
 * snapshot — the r485/r487 lesson applied from the start).
 */

import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  CheckCircle2,
  CircleAlert,
  Copy,
  Download,
  HardDrive,
  LoaderCircle,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { systemApi, type DiagnosticsSnapshot } from "@/services/system/client";
import { saveDownloadedBlob } from "@/services/artifacts/download";
import { fmt, useTranslation } from "@/services/i18n";

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function formatBytes(bytes: number): string {
  if (bytes >= 1_073_741_824) {
    return `${(bytes / 1_073_741_824).toFixed(2)} GB`;
  }
  if (bytes >= 1_048_576) {
    return `${(bytes / 1_048_576).toFixed(1)} MB`;
  }
  if (bytes >= 1_024) {
    return `${(bytes / 1_024).toFixed(1)} kB`;
  }
  return `${bytes} B`;
}

/** One availability row: importable version or the honest error. */
function DependencyLine({
  name,
  version,
  error,
  tier,
  unavailableTemplate,
}: {
  name: string;
  version: string | null;
  error: string | null;
  tier: "required" | "optional";
  unavailableTemplate: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5">
      <span className="flex items-baseline gap-2">
        <span className="font-mono text-xs text-[var(--color-foreground)]">
          {name}
        </span>
        <span className="text-[10px] uppercase tracking-wide text-[var(--color-muted-foreground)]">
          {tier}
        </span>
      </span>
      {error !== null ? (
        <span className="text-right text-[11px] text-[var(--color-destructive)]">
          {fmt(unavailableTemplate, error)}
        </span>
      ) : (
        <span className="text-right font-mono text-[11px] text-[var(--color-muted-foreground)]">
          {version || "—"}
        </span>
      )}
    </div>
  );
}

/** The scientific-tool probe row (null probe = the absent tool). */
function ToolLine({
  name,
  version,
  functionalProbe,
  absentLabel,
}: {
  name: string;
  version: string | null;
  functionalProbe: boolean | null;
  absentLabel: string;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-0.5">
      <span className="flex items-baseline gap-2">
        {functionalProbe === true ? (
          <CheckCircle2
            aria-hidden
            className="size-3 text-[var(--color-primary)]"
          />
        ) : functionalProbe === false ? (
          <CircleAlert
            aria-hidden
            className="size-3 text-[var(--color-destructive)]"
          />
        ) : (
          <span aria-hidden className="size-3 text-center text-[10px] text-[var(--color-muted-foreground)]">
            —
          </span>
        )}
        <span className="font-mono text-xs text-[var(--color-foreground)]">
          {name}
        </span>
      </span>
      <span className="text-right font-mono text-[11px] text-[var(--color-muted-foreground)]">
        {version ?? absentLabel}
      </span>
    </div>
  );
}

/**
 * The §15.5 diagnostics card. Self-contained by design: it loads
 * its own data through `systemApi.diagnostics()`, no global state,
 * no context — the host page only positions it.
 */
export function DiagnosticsCard() {
  const { t } = useTranslation();
  const strings = t.diagnostics;
  const [snapshot, setSnapshot] = useState<DiagnosticsSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [cleanupBusy, setCleanupBusy] = useState(false);
  // the machine count held in state: the note itself renders from the
  // LIVE dictionary at render time (never a locale-frozen snapshot)
  const [cleanupCount, setCleanupCount] = useState<number | null>(null);
  // part30 Phase 12 — the Details / Copy-diagnostic-report lane: the
  // copied note surfaces only after a successful clipboard write (a
  // failed write surfaces its own error note, never a silent miss)
  const [copyNote, setCopyNote] = useState<string | null>(null);
  // part34 Phase 6 (r765) — the local diagnostics bundle download: the
  // explicit user action that saves the SAME snapshot JSON as a file
  // (nothing is sent anywhere; the payload is the local answer verbatim)
  const [exportNote, setExportNote] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setSnapshot(await systemApi.diagnostics());
    } catch (requestError) {
      setError(describeError(requestError));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const runCleanup = useCallback(async () => {
    if (cleanupBusy) {
      return;
    }
    setCleanupBusy(true);
    setError(null);
    setCleanupCount(null);
    try {
      const answer = await systemApi.cleanupCache();
      setCleanupCount(answer.cleared.samples_stats_entries);
    } catch (requestError) {
      setError(describeError(requestError));
    } finally {
      setCleanupBusy(false);
    }
  }, [cleanupBusy]);

  // part30 Phase 12 (rule 1: "Keep detailed diagnostic data behind a
  // Details / Copy diagnostic report action") — the copy lane: a
  // LOCAL read-only export of the snapshot the card already renders,
  // serialized as JSON onto the clipboard. Never a backend mutation,
  // never a fabricated value — the payload IS the machine snapshot
  // verbatim (backend identity, scientific tools + probes, dependency
  // table, storage health, crash rows, log config, recovery state).
  const copyReport = useCallback(async () => {
    if (snapshot === null) {
      return;
    }
    setCopyNote(null);
    try {
      await navigator.clipboard.writeText(JSON.stringify(snapshot, null, 2));
      setCopyNote(strings.copyReportDone);
    } catch {
      // clipboard can be denied (permissions, insecure context, a
      // WebView policy) — the honest note, never a silent failure
      setCopyNote(strings.failedPrefix);
    }
  }, [snapshot, strings.copyReportDone, strings.failedPrefix]);

  const exportReport = useCallback(async () => {
    if (snapshot === null) {
      return;
    }
    setExportNote(null);
    try {
      // the service-owned save lane (the r754 FigureFamilyLane
      // precedent): the diagnostics bundle rides the same trusted
      // filename sanitizer + browser anchor / native Tauri dialog
      // + object-URL hygiene every artifact save uses -- the card
      // never hand-rolls its own anchor or object URL again.
      const blob = new Blob([JSON.stringify(snapshot, null, 2)], {
        type: "application/json",
      });
      const stamp = (snapshot.generated_at ?? new Date().toISOString()).replace(
        /[:.]/g,
        "-",
      );
      // a locally-built bundle carries no registry digest: the trio's
      // honest null/empty semantics (no route promise, no verification
      // claim) — the save lane itself only reads the blob + filename
      const outcome = await saveDownloadedBlob(
        {
          blob,
          filename: `pharmaml-diagnostics-${stamp}.json`,
          sha256: "",
          actual_sha256: null,
          digest_verified: null,
        },
        null,
      );
      if (outcome.saved) {
        setExportNote(strings.exportDone);
      } else if (!outcome.cancelled) {
        setExportNote(strings.failedPrefix);
      }
      // a cancelled native save dialog is an honest no-op: no note
    } catch {
      // a denied blob/download lane surfaces the honest failure note
      setExportNote(strings.failedPrefix);
    }
  }, [snapshot, strings.exportDone, strings.failedPrefix]);

  return (
    <Card id="diagnostics-card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Activity aria-hidden className="size-4" />
          {strings.title}
        </CardTitle>
        <CardDescription>{strings.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => void refresh()}
            disabled={loading}
            aria-label={strings.refreshAria}
          >
            {loading ? (
              <LoaderCircle aria-hidden className="size-4 animate-spin" />
            ) : (
              <RefreshCw aria-hidden className="size-4" />
            )}
            {strings.refresh}
          </Button>
          {snapshot !== null && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => void copyReport()}
              aria-label={strings.copyReportAria}
            >
              <Copy aria-hidden className="size-4" />
              {strings.copyReportButton}
            </Button>
          )}
          {snapshot !== null && (
            <Button
              variant="outline"
              size="sm"
              onClick={exportReport}
              aria-label={strings.exportAria}
            >
              <Download aria-hidden className="size-4" />
              {strings.exportButton}
            </Button>
          )}
          {snapshot !== null && (
            <span className="text-xs text-[var(--color-muted-foreground)]">
              {strings.backendWord}{" "}
              <span className="font-mono">{snapshot.backend.version}</span>{" "}
              · Python {snapshot.backend.python}
            </span>
          )}
        </div>

        {copyNote !== null && (
          <p role="status" className="text-xs text-[var(--color-muted-foreground)]">
            {copyNote}
          </p>
        )}

        {exportNote !== null && (
          <p role="status" className="text-xs text-[var(--color-muted-foreground)]">
            {exportNote}
          </p>
        )}

        {error !== null && (
          <div
            role="alert"
            className="rounded-md border border-[var(--color-destructive)] bg-[var(--color-destructive)]/10 px-3 py-2 text-sm"
          >
            <span className="font-medium">{strings.failedPrefix}</span>{" "}
            <span className="text-[var(--color-muted-foreground)]">{error}</span>
          </div>
        )}

        {loading && snapshot === null && (
          <p role="status" className="text-sm text-[var(--color-muted-foreground)]">
            {strings.loading}
          </p>
        )}

        {snapshot !== null && (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                  {strings.toolsTitle}
                </h4>
                <div className="rounded-md border border-[var(--color-border)] p-2">
                  {snapshot.scientific_tools.map((tool) => (
                    <ToolLine
                      key={tool.name}
                      name={tool.name}
                      version={tool.version}
                      functionalProbe={tool.functional_probe}
                      absentLabel={strings.toolAbsent}
                    />
                  ))}
                </div>
                <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
                  {strings.functionalProbesPrefix}
                  {snapshot.scientific_tools
                    .map((tool) => tool.probe)
                    .join("; ")}.
                </p>
              </div>

              <div>
                <h4 className="mb-1 flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                  <HardDrive aria-hidden className="size-3" />
                  {strings.storageTitle}
                </h4>
                <div className="rounded-md border border-[var(--color-border)] p-2 text-xs">
                  <div className="flex items-baseline justify-between gap-3 py-0.5">
                    <span className="text-[var(--color-muted-foreground)]">
                      {strings.diskFreeLabel}
                    </span>
                    <span className="font-mono text-[var(--color-foreground)]">
                      {formatBytes(snapshot.storage.disk.free)} /{" "}
                      {formatBytes(snapshot.storage.disk.total)}
                    </span>
                  </div>
                  {snapshot.storage.database !== null ? (
                    <>
                      <div className="flex items-baseline justify-between gap-3 py-0.5">
                        <span className="text-[var(--color-muted-foreground)]">
                          {strings.databaseLabel}
                        </span>
                        <span className="font-mono text-[var(--color-foreground)]">
                          {formatBytes(snapshot.storage.database.size_bytes ?? 0)} ·{" "}
                          {snapshot.storage.integrity ?? "—"}
                        </span>
                      </div>
                      <div className="flex items-baseline justify-between gap-3 py-0.5">
                        <span className="text-[var(--color-muted-foreground)]">
                          {strings.vaultLabel}
                        </span>
                        <span className="font-mono text-[var(--color-foreground)]">
                          {formatBytes(snapshot.storage.vault_bytes ?? 0)}
                        </span>
                      </div>
                    </>
                  ) : (
                    <p className="py-0.5 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
                      {strings.ephemeralPrefix}
                      {snapshot.storage.reason ?? "no data_dir"}.
                    </p>
                  )}
                </div>
              </div>
            </div>

            <details className="rounded-md border border-[var(--color-border)] p-2">
              <summary className="cursor-pointer text-xs text-[var(--color-muted-foreground)]">
                {fmt(
                  strings.dependencyTableTemplate,
                  String(snapshot.dependencies.length),
                )}
              </summary>
              <div className="mt-2 max-h-64 overflow-y-auto">
                {snapshot.dependencies.map((row) => (
                  <DependencyLine
                    key={row.name}
                    name={row.name}
                    version={row.version}
                    error={row.error}
                    tier={row.tier}
                    unavailableTemplate={strings.unavailableTemplate}
                  />
                ))}
              </div>
            </details>

            <div>
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                {strings.crashTitle}
              </h4>
              {snapshot.crash.recent_failed.length === 0 ? (
                <p className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-2 text-xs text-[var(--color-muted-foreground)]">
                  {fmt(strings.noFailedTemplate, snapshot.crash.source)}
                </p>
              ) : (
                <ul className="space-y-1">
                  {snapshot.crash.recent_failed.map((row, index) => (
                    <li
                      key={row.job_id ?? index}
                      className="rounded-md border border-[var(--color-border)] p-2 text-xs"
                    >
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-mono text-[10px] text-[var(--color-muted-foreground)]">
                          {row.job_id ?? "—"}
                        </span>
                        <span className="text-[var(--color-foreground)]">
                          {row.operation ?? "—"}
                        </span>
                        <span className="text-[10px] uppercase tracking-wide text-[var(--color-muted-foreground)]">
                          {row.workspace ?? "—"}
                        </span>
                        <span className="ml-auto text-[10px] text-[var(--color-muted-foreground)]">
                          {row.completed_at ?? ""}
                        </span>
                      </div>
                      {row.error !== null && (
                        <p className="mt-1 font-mono text-[11px] text-[var(--color-destructive)]">
                          {row.error}
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                  {strings.logsTitle}
                </h4>
                <div className="rounded-md border border-[var(--color-border)] p-2 text-xs">
                  <div className="flex items-baseline justify-between gap-3 py-0.5">
                    <span className="text-[var(--color-muted-foreground)]">
                      {strings.levelLabel}
                    </span>
                    <span className="font-mono text-[var(--color-foreground)]">
                      {snapshot.logs.level}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 py-0.5">
                    <span className="text-[var(--color-muted-foreground)]">
                      {strings.handlersLabel}
                    </span>
                    <span className="font-mono text-[var(--color-foreground)]">
                      {snapshot.logs.handlers
                        .map((h) => h.kind)
                        .join(", ") || strings.handlersNone}
                    </span>
                  </div>
                </div>
              </div>
              <div>
                <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                  {strings.recoveryTitle}
                </h4>
                <div className="rounded-md border border-[var(--color-border)] p-2 text-xs">
                  <div className="flex items-baseline justify-between gap-3 py-0.5">
                    <span className="text-[var(--color-muted-foreground)]">
                      {strings.persistedLabel}
                    </span>
                    <span className="font-mono text-[var(--color-foreground)]">
                      {Object.entries(snapshot.recovery.persisted_by_state)
                        .map(([state, n]) => `${state}:${n}`)
                        .join(" ") || strings.recoveryNone}
                    </span>
                  </div>
                  <div className="flex items-baseline justify-between gap-3 py-0.5">
                    <span className="text-[var(--color-muted-foreground)]">
                      {strings.inSessionLabel}
                    </span>
                    <span className="font-mono text-[var(--color-foreground)]">
                      {Object.entries(snapshot.recovery.in_session_by_state)
                        .filter(([, n]) => n > 0)
                        .map(([state, n]) => `${state}:${n}`)
                        .join(" ") || strings.recoveryIdle}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div>
              <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                {strings.recentLogsTitle} ({snapshot.recent_logs.count})
              </h4>
              {snapshot.recent_logs.records.length === 0 ? (
                <p className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-2 text-xs text-[var(--color-muted-foreground)]">
                  {strings.recentLogsEmpty}
                </p>
              ) : (
                <ul className="max-h-48 space-y-1 overflow-y-auto">
                  {snapshot.recent_logs.records.slice(-20).map((entry, index) => (
                    <li
                      key={`${entry.request_id ?? "log"}-${index}`}
                      className="rounded-md border border-[var(--color-border)] p-2 font-mono text-[11px]"
                    >
                      <span className="text-[10px] uppercase tracking-wide text-[var(--color-muted-foreground)]">
                        {entry.level ?? "—"} · {entry.ts ?? ""}
                      </span>{" "}
                      <span className="text-[var(--color-foreground)]">
                        {entry.message ?? "—"}
                      </span>{" "}
                      {entry.request_id !== null && (
                        <span className="text-[10px] text-[var(--color-muted-foreground)]">
                          #{entry.request_id}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="border-t border-[var(--color-border)] pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void runCleanup()}
                  disabled={cleanupBusy}
                  aria-label={strings.cleanupAria}
                >
                  {cleanupBusy ? (
                    <LoaderCircle aria-hidden className="size-4 animate-spin" />
                  ) : (
                    <Trash2 aria-hidden className="size-4" />
                  )}
                  {strings.cleanupButton}
                </Button>
                {cleanupCount !== null && (
                  <span role="status" className="text-xs text-[var(--color-foreground)]">
                    {fmt(
                      cleanupCount === 1
                        ? strings.cleanupNoteSingular
                        : strings.cleanupNotePlural,
                      String(cleanupCount),
                    )}
                  </span>
                )}
              </div>
              <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
                {strings.cleanupGuarantee}
              </p>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
