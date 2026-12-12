import { useState } from "react";
import { ArchiveRestore, ChevronDown, ChevronRight } from "lucide-react";
import { fmt, useTranslation } from "@/services/i18n";

/**
 * INT-2 (the roadmap's row 26) — the startup-recovery verdict, surfaced.
 *
 * `services/database/client.ts` has always typed
 * `DatabaseStatus.startup_recovery` ("the optional startup_recovery
 * report") — but the Introduction page dropped it on the floor: after
 * a crash the user had no way to learn what survived without opening
 * the diagnostics card. This notice renders the compact verdict under
 * the studio-database Status card when the report is present: the
 * per-table re-registration counts (`recover_registry`'s own
 * datasets/models/priors/artifacts/runs), the honestly-degraded
 * dropped rows when any, and the full JSON behind a bounded-JSON
 * reveal (the Job Center's own 4,000-character pattern — never a fake
 * summary, never an unbounded payload).
 *
 * Absence renders nothing: a clean startup stays silent.
 */
export function StartupRecoveryNotice({
  report,
}: {
  report?: Readonly<Record<string, unknown>>;
}) {
  const { t } = useTranslation();
  // part27 Phase 6 (flight 8 — the system-ledger lane): the notice's
  // chrome rides the live locale; the counts join, the table names and
  // the JSON payload stay machine.
  const strings = t.systemLedger.startupRecovery;
  const [showJson, setShowJson] = useState(false);

  if (report === undefined) {
    return null;
  }

  const counts: Array<[string, unknown]> = [
    ["datasets", report["datasets"]],
    ["models", report["models"]],
    ["priors", report["priors"]],
    ["artifacts", report["artifacts"]],
    ["runs", report["runs"]],
  ].filter(([label]) => label !== undefined) as Array<[string, unknown]>;

  const dropped = Array.isArray(report["dropped"])
    ? (report["dropped"] as unknown[])
    : [];

  let text: string;
  try {
    text = JSON.stringify(report, null, 2);
  } catch {
    text = String(report);
  }
  const bounded = text.length > 4000 ? `${text.slice(0, 4000)}…` : text;

  return (
    <div
      role="status"
      className="mt-3 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/40 px-3 py-2"
    >
      <div className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
        <ArchiveRestore aria-hidden className="h-3.5 w-3.5" />
        <span>
          {fmt(
            strings.recoveredTemplate,
            counts
              .filter(([, value]) => typeof value === "number")
              .map(([label, value]) => `${value} ${label}`)
              .join(" · "),
          )}
        </span>
      </div>
      {dropped.length > 0 ? (
        <p className="mt-1 text-xs text-[var(--color-muted-foreground)]">
          {fmt(
            dropped.length === 1 ? strings.droppedSingular : strings.droppedPlural,
            String(dropped.length),
          )}
        </p>
      ) : null}
      <button
        type="button"
        aria-expanded={showJson}
        onClick={() => setShowJson((open) => !open)}
        className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-muted-foreground)] underline-offset-2 hover:underline"
      >
        {showJson ? (
          <ChevronDown aria-hidden className="h-3 w-3" />
        ) : (
          <ChevronRight aria-hidden className="h-3 w-3" />
        )}
        {strings.fullReport}
      </button>
      {showJson ? (
        <pre className="mt-2 max-h-72 overflow-auto rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-3 font-mono text-[11px] leading-relaxed text-[var(--color-foreground)]">
          {bounded}
        </pre>
      ) : null}
    </div>
  );
}
