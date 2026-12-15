/**
 * part27 Phase 11 — the structured engine-failure diagnostic report.
 *
 * The failed dock/campaign row's own structured report, rendered as an
 * expandable panel: the concise error message stays the row's own text
 * (never a Python ``CalledProcessError`` dump), and this panel carries
 * the report the backend assembles — the engine's own ``--version``
 * answer (or its honest absence), the resolved executable, the
 * shell-quoted command, the return code, the failed stage, the
 * receptor/ligand byte sizes, the expected-output existence, both
 * truncated streams, and (on the swept job lane) the preserved
 * failure-log text.
 *
 * Honesty rules (structurally enforced):
 *
 * * every field renders from the parsed report alone — nothing is
 *   re-derived or guessed client-side;
 * * an absent field renders its own "not available" mark, never a
 *   fabricated value;
 * * the stderr/stdout streams and the preserved log render inside
 *   ``<pre>`` blocks (the engine's own text, verbatim);
 * * the panel renders only when a report actually arrived (the
 *   caller guards; a null report never renders an empty shell).
 */
import { useTranslation } from "@/services/i18n";
import type { DockingDiagnosticsView } from "@/services/docking/client";

export interface EngineDiagnosticsPanelProps {
  readonly diagnostics: DockingDiagnosticsView;
  readonly rowLabel: string;
  readonly testId?: string;
}

function FieldRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
      <span className="min-w-44 font-medium text-[var(--color-foreground)]">
        {label}
      </span>
      <span className="break-all text-[var(--color-muted-foreground)]">
        {value}
      </span>
    </div>
  );
}

function StreamBlock({
  label,
  text,
  emptyMark,
}: {
  label: string;
  text: string | null;
  emptyMark: string;
}) {
  return (
    <div className="mt-1">
      <span className="font-medium text-[var(--color-foreground)]">{label}</span>
      <pre
        data-testid={`${label.toLowerCase()}-block`}
        className="mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-all rounded-md border border-[var(--color-border)] bg-[var(--color-muted)] p-2 font-mono text-xs text-[var(--color-foreground)]"
      >
        {text ?? emptyMark}
      </pre>
    </div>
  );
}

export function EngineDiagnosticsPanel({
  diagnostics,
  rowLabel,
  testId,
}: EngineDiagnosticsPanelProps) {
  const { t } = useTranslation();
  const s = t.dockingEngineDock;
  const sizeNote = (path: string | null, bytes: number | null): string => {
    if (path === null && bytes === null) {
      return s.diagnosticsNotAvailable;
    }
    const pathText = path ?? s.diagnosticsNotAvailable;
    const bytesText =
      bytes === null ? s.diagnosticsNotAvailable : `${bytes} B`;
    return `${pathText} · ${bytesText}`;
  };
  return (
    <details
      data-testid={testId ?? "engine-diagnostics-panel"}
      className="mt-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-3 text-xs"
    >
      <summary className="cursor-pointer font-medium text-[var(--color-foreground)]">
        {s.diagnosticsTitle} — {rowLabel}
      </summary>
      <div className="mt-2 flex flex-col gap-1.5">
        <FieldRow label={s.diagnosticsStage} value={diagnostics.failed_stage ?? s.diagnosticsNotAvailable} />
        <FieldRow label={s.diagnosticsEngine} value={diagnostics.engine ?? s.diagnosticsNotAvailable} />
        <FieldRow
          label={s.diagnosticsEngineVersion}
          value={diagnostics.engine_version ?? s.diagnosticsNotAvailable}
        />
        <FieldRow
          label={s.diagnosticsExecutable}
          value={diagnostics.resolved_executable ?? s.diagnosticsNotAvailable}
        />
        <FieldRow
          label={s.diagnosticsReturncode}
          value={
            diagnostics.returncode === null
              ? s.diagnosticsNotAvailable
              : String(diagnostics.returncode)
          }
        />
        <FieldRow label={s.diagnosticsCommand} value={diagnostics.command ?? s.diagnosticsNotAvailable} />
        <FieldRow
          label={s.diagnosticsReceptor}
          value={sizeNote(diagnostics.receptor, diagnostics.receptor_bytes)}
        />
        <FieldRow
          label={s.diagnosticsLigand}
          value={sizeNote(diagnostics.ligand, diagnostics.ligand_bytes)}
        />
        <FieldRow
          label={s.diagnosticsExpectedOutput}
          value={
            diagnostics.expected_output === null
              ? s.diagnosticsNotAvailable
              : `${diagnostics.expected_output} · ${
                  diagnostics.expected_output_exists
                    ? s.diagnosticsExistsTrue
                    : s.diagnosticsExistsFalse
                }`
          }
        />
        <StreamBlock
          label={s.diagnosticsStderr}
          text={diagnostics.stderr}
          emptyMark={s.diagnosticsStreamEmpty}
        />
        <StreamBlock
          label={s.diagnosticsStdout}
          text={diagnostics.stdout}
          emptyMark={s.diagnosticsStreamEmpty}
        />
        {diagnostics.diagnostic_log_text === null ? null : (
          <StreamBlock
            label={s.diagnosticsPreservedLog}
            text={diagnostics.diagnostic_log_text}
            emptyMark={s.diagnosticsStreamEmpty}
          />
        )}
      </div>
    </details>
  );
}
