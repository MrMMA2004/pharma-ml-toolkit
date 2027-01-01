/**
 * The bulk-action bar (part25 Phase 9) — the shared selection surface
 * for the managed bulk lifecycle.
 *
 * The phase's GUI contract: checkbox selection (owned by the page),
 * filtered select-all, the live selected count, a bulk action bar,
 * explicit confirmation (a second confirmation for the permanent
 * purge), and the per-ID results summary after the batch (every
 * outcome visible — deleted / already deleted / blocked / unknown —
 * never a blanket "OK").
 *
 * The component is deliberately stateless about WHAT is selected (the
 * page owns the selection set); it renders the bar, the confirm
 * panels, and the honest outcome summary.
 *
 * part27 Phase 6 (flight 14 — the registry lane's shared bulk
 * machinery): every human-facing string rides the live locale
 * through the ``bulkBar`` dictionary branch; the caller declares the
 * row KIND and the noun slot comes from the branch's ``nouns`` —
 * pluralized per locale by ``countedNoun`` (en morphology appends
 * the suffix; the fa numeral takes the singular noun). Every VALUE
 * stays machine: the counts, the action tokens (delete / restore /
 * purge), the per-ID outcome tokens, the ids.
 */

import { useEffect, useState } from "react";
import { AlertTriangle, RotateCcw, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { countedNoun, fmt, fmt2, fmt3, useTranslation } from "@/services/i18n";

/** One per-ID outcome (the datasets' + runs' shared row shape). */
export interface BulkOutcome {
  readonly id: string;
  readonly outcome: string;
}

/** The batch's answer (the pages' shared projection). */
export interface BulkResults {
  readonly action: string;
  readonly mode?: string;
  readonly outcomes: readonly BulkOutcome[];
  readonly duplicates: readonly string[];
  readonly summary: Readonly<Record<string, number>>;
}

/**
 * part27 Phase 16 (r679) — the pre-execution preview projection (the
 * REQ-37 confirmation surface): each selected id's own name, its
 * actionability + the honest reason, the dependency count that
 * SURVIVES, and the mode's own reversibility verdict.  ``null`` from
 * the loader renders no panel (never a guessed shell).
 */
export interface BulkPreviewData {
  readonly mode: "soft" | "purge";
  readonly rows: readonly {
    readonly id: string;
    readonly name: string | null;
    readonly known: boolean;
    readonly actionable: boolean;
    readonly reason: string | null;
    readonly nDependencies: number;
  }[];
  readonly nActionable: number;
  readonly reversibility: string;
}

/**
 * The kind of row the bar counts — keyed into the ``bulkBar.nouns``
 * branch for the noun slot (the flight-14 guard pins the parity: a
 * kind without a noun entry fails the build).
 */
export type BulkRowKind =
  | "dataset"
  | "trashedDataset"
  | "analysisResult"
  | "trashedAnalysisResult";

export interface BulkActionBarProps {
  /** The kind of row (the ``bulkBar.nouns`` key for the noun slot). */
  readonly rowKind: BulkRowKind;
  /** How many rows the current filter shows (select-all's scope). */
  readonly filteredCount: number;
  /** The selected ids. */
  readonly selectedIds: readonly string[];
  readonly onSelectAll: () => void;
  readonly onClearSelection: () => void;
  /**
   * The batch action: `delete` = soft delete to trash (live view);
   * `restore` = bring trashed rows back; `purge` = the permanent
   * removal of TRASHED rows (the double-confirm panel).
   */
  readonly action: "delete" | "restore" | "purge";
  readonly busy: boolean;
  readonly results: BulkResults | null;
  readonly onConfirm: (
    action: "delete" | "restore" | "purge",
  ) => Promise<void>;
  readonly onDismissResults: () => void;
  /**
   * part27 Phase 16 (r679) — the optional pre-execution preview
   * loader (REQ-37): when supplied, the confirm panels load + render
   * the names/dependencies/reversibility verdict BEFORE the buttons
   * commit anything.  Absent = the prior panels, unchanged.
   */
  readonly onPreview?: () => Promise<BulkPreviewData | null>;
}

export function BulkActionBar({
  rowKind,
  filteredCount,
  selectedIds,
  onSelectAll,
  onClearSelection,
  action,
  busy,
  results,
  onConfirm,
  onDismissResults,
  onPreview,
}: BulkActionBarProps) {
  // (part27 Phase 6, flight 14) the bar's chrome rides the live
  // locale through the shared ``bulkBar`` branch; the noun slot is
  // keyed by the caller's rowKind and pluralized per locale.
  const { locale, t } = useTranslation();
  const strings = t.bulkBar;
  const nounBase = strings.nouns[rowKind];
  const noun = (n: number) => countedNoun(locale, nounBase, n);
  const [confirming, setConfirming] = useState(false);
  const [purgeAcknowledged, setPurgeAcknowledged] = useState(false);
  const count = selectedIds.length;

  // part27 Phase 16 (r679) — the pre-execution preview (REQ-37): the
  // confirm panels load the names + dependencies + reversibility
  // verdict BEFORE any button commits; a failed load renders its own
  // note (never a guessed shell), an absent loader renders nothing
  const [preview, setPreview] = useState<BulkPreviewData | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  useEffect(() => {
    if (!confirming || onPreview === undefined) {
      setPreview(null);
      setPreviewBusy(false);
      setPreviewFailed(false);
      return;
    }
    let cancelled = false;
    setPreview(null);
    setPreviewFailed(false);
    setPreviewBusy(true);
    onPreview()
      .then((data) => {
        if (cancelled) return;
        setPreview(data);
        setPreviewBusy(false);
      })
      .catch(() => {
        if (cancelled) return;
        setPreviewBusy(false);
        setPreviewFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [confirming, onPreview]);

  const previewPanel = previewBusy || previewFailed || preview === null ? (
    previewBusy ? (
      <p className="mt-2 text-xs text-muted-foreground" role="status">
        {strings.previewBusy}
      </p>
    ) : previewFailed ? (
      <p className="mt-2 text-xs text-muted-foreground" role="alert">
        {strings.previewLoadFailed}
      </p>
    ) : null
  ) : (
    <div
      data-testid="bulk-preview-panel"
      className="mt-2 rounded border border-border bg-muted/40 p-2"
    >
      <p className="text-xs font-medium">{strings.previewTitle}</p>
      <p className="mt-1 text-xs text-muted-foreground">
        {fmt2(
          strings.previewDepsTemplate,
          String(preview.nActionable),
          String(preview.rows.length),
        )}
      </p>
      <ul className="mt-1 text-xs">
        {preview.rows.map((row) => (
          <li key={row.id} className="py-0.5">
            <span className="font-mono">{row.id}</span> —{" "}
            {row.name ?? strings.previewUnknown}
            {row.actionable ? "" : ` (${row.reason ?? ""})`}{" "}
            · {row.nDependencies}
          </li>
        ))}
      </ul>
      <p className="mt-1 text-xs text-muted-foreground">
        {(preview.mode === "purge"
          ? strings.previewPurgeVerdict
          : strings.previewSoftVerdict)}{" "}
        {preview.reversibility}
      </p>
    </div>
  );

  // a changing selection invalidates an open confirm panel
  useEffect(() => {
    setConfirming(false);
    setPurgeAcknowledged(false);
  }, [count, action]);

  const canAct = count > 0 && !busy;
  const deleteLabel = fmt2(strings.deleteLabelTemplate, String(count), noun(count));
  const restoreLabel = fmt2(strings.restoreLabelTemplate, String(count), noun(count));
  const purgeLabel = fmt2(strings.purgeLabelTemplate, String(count), noun(count));
  const labels: Record<typeof action, string> = {
    delete: deleteLabel,
    restore: restoreLabel,
    purge: purgeLabel,
  };

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium" aria-live="polite">
            {count === 0
              ? fmt(strings.noneSelectedTemplate, noun(0))
              : fmt3(strings.selectedCountTemplate, String(count), String(filteredCount), noun(filteredCount))}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={onSelectAll}
            disabled={busy || filteredCount === 0 || count === filteredCount}
            aria-label={fmt2(strings.selectAllAriaTemplate, String(filteredCount), noun(filteredCount))}
          >
            {fmt(strings.selectAllButtonTemplate, String(filteredCount))}
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onClearSelection}
            disabled={busy || count === 0}
          >
            {strings.clearButton}
          </Button>
          <div className="grow" />
          {action === "restore" ? (
            <Button
              size="sm"
              variant="outline"
              disabled={!canAct}
              onClick={() => void onConfirm("restore")}
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              {labels.restore}
            </Button>
          ) : (
            <Button
              size="sm"
              variant={action === "purge" ? "destructive" : "outline"}
              disabled={!canAct}
              onClick={() => setConfirming(true)}
            >
              {action === "purge" ? (
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              )}
              {labels[action]}
            </Button>
          )}
        </div>
        {busy ? (
          <p className="mt-2 text-sm text-muted-foreground" role="status">
            {fmt(strings.busyTemplate, action)}
          </p>
        ) : null}
        {confirming && action === "delete" ? (
          <div
            className="mt-3 rounded border border-border bg-muted/40 p-3"
            role="alertdialog"
            aria-label={strings.deleteDialogAria}
          >
            <p className="text-sm">
              {fmt2(strings.deleteConfirmTemplate, String(count), noun(count))}
            </p>
            {onPreview !== undefined ? previewPanel : null}
            <div className="mt-2 flex gap-2">
              <Button
                size="sm"
                onClick={() => {
                  setConfirming(false);
                  void onConfirm("delete");
                }}
              >
                {strings.moveToTrashButton}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConfirming(false)}
              >
                {strings.cancelButton}
              </Button>
            </div>
          </div>
        ) : null}
        {confirming && action === "purge" ? (
          <div
            className="mt-3 rounded border border-destructive/50 bg-destructive/10 p-3"
            role="alertdialog"
            aria-label={strings.purgeDialogAria}
          >
            <p className="text-sm font-medium text-destructive">
              {fmt2(strings.purgeConfirmTitleTemplate, String(count), noun(count))}
            </p>
            <p className="mt-1 text-sm">
              {fmt2(strings.purgeConfirmBodyTemplate, noun(count), noun(count))}
            </p>
            {onPreview !== undefined ? previewPanel : null}
            <label className="mt-2 flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={purgeAcknowledged}
                onChange={(event) => setPurgeAcknowledged(event.target.checked)}
                className="mt-1"
              />
              <span>
                {strings.purgeAck}
              </span>
            </label>
            <div className="mt-2 flex gap-2">
              <Button
                size="sm"
                variant="destructive"
                disabled={!purgeAcknowledged}
                onClick={() => {
                  setConfirming(false);
                  setPurgeAcknowledged(false);
                  void onConfirm("purge");
                }}
              >
                {strings.purgeConfirmButton}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setConfirming(false);
                  setPurgeAcknowledged(false);
                }}
              >
                {strings.cancelButton}
              </Button>
            </div>
          </div>
        ) : null}
        {results !== null ? (
          <div className="mt-3 rounded border border-border p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">
                {fmt(strings.resultsTitleTemplate, results.action)}
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={onDismissResults}
                aria-label={strings.dismissAria}
              >
                {strings.dismissButton}
              </Button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {Object.entries(results.summary)
                .map(([outcome, n]) => `${outcome}: ${n}`)
                .join(" · ")}
              {results.duplicates.length > 0
                ? fmt(strings.duplicatesTemplate, String(results.duplicates.length))
                : ""}
            </p>
            <div className="mt-2 max-h-40 overflow-y-auto">
              <ul className="text-xs">
                {results.outcomes.map((row) => (
                  <li
                    key={row.id}
                    className={
                      row.outcome === "unknown" || row.outcome === "blocked"
                        ? "py-0.5 font-medium text-destructive"
                        : "py-0.5"
                    }
                  >
                    <span className="font-mono">{row.id}</span> — {row.outcome}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
