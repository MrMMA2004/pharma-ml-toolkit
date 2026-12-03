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
 */

import { useEffect, useState } from "react";
import { AlertTriangle, RotateCcw, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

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

export interface BulkActionBarProps {
  /** The kind of row (labels: "dataset" / "analysis result"). */
  readonly rowLabel: string;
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
}

export function BulkActionBar({
  rowLabel,
  filteredCount,
  selectedIds,
  onSelectAll,
  onClearSelection,
  action,
  busy,
  results,
  onConfirm,
  onDismissResults,
}: BulkActionBarProps) {
  const [confirming, setConfirming] = useState(false);
  const [purgeAcknowledged, setPurgeAcknowledged] = useState(false);
  const count = selectedIds.length;

  // a changing selection invalidates an open confirm panel
  useEffect(() => {
    setConfirming(false);
    setPurgeAcknowledged(false);
  }, [count, action]);

  const canAct = count > 0 && !busy;
  const labels: Record<typeof action, string> = {
    delete: `Delete ${count} ${rowLabel}${count === 1 ? "" : "s"} (to trash)`,
    restore: `Restore ${count} ${rowLabel}${count === 1 ? "" : "s"}`,
    purge: `Permanently delete ${count} ${rowLabel}${count === 1 ? "" : "s"}`,
  };

  return (
    <Card>
      <CardContent className="p-4">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-medium" aria-live="polite">
            {count === 0
              ? `No ${rowLabel}s selected`
              : `${count} of ${filteredCount} ${rowLabel}${filteredCount === 1 ? "" : "s"} selected`}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={onSelectAll}
            disabled={busy || filteredCount === 0 || count === filteredCount}
            aria-label={`Select all ${filteredCount} filtered ${rowLabel}s`}
          >
            Select all ({filteredCount})
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={onClearSelection}
            disabled={busy || count === 0}
          >
            Clear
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
            the bulk {action} is running…
          </p>
        ) : null}
        {confirming && action === "delete" ? (
          <div
            className="mt-3 rounded border border-border bg-muted/40 p-3"
            role="alertdialog"
            aria-label="Confirm the bulk delete"
          >
            <p className="text-sm">
              Move {count} {rowLabel}{count === 1 ? "" : "s"} to the trash?
              Nothing is permanently deleted — the trash keeps them
              restorable, and nothing else is touched (models, runs,
              artifacts and source files survive; they keep their
              references).
            </p>
            <div className="mt-2 flex gap-2">
              <Button
                size="sm"
                onClick={() => {
                  setConfirming(false);
                  void onConfirm("delete");
                }}
              >
                Move to trash
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setConfirming(false)}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : null}
        {confirming && action === "purge" ? (
          <div
            className="mt-3 rounded border border-destructive/50 bg-destructive/10 p-3"
            role="alertdialog"
            aria-label="Confirm the permanent purge"
          >
            <p className="text-sm font-medium text-destructive">
              Permanently delete {count} {rowLabel}{count === 1 ? "" : "s"}?
            </p>
            <p className="mt-1 text-sm">
              This is the SECOND confirmation: the permanent purge removes
              the trashed {rowLabel}{count === 1 ? "" : "s"} and their own
              source bytes forever. Models, runs and artifacts are never
              deleted by this action — only the {rowLabel}
              {count === 1 ? "" : "s"} themselves and their own payloads.
            </p>
            <label className="mt-2 flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                checked={purgeAcknowledged}
                onChange={(event) => setPurgeAcknowledged(event.target.checked)}
                className="mt-1"
              />
              <span>
                I understand this cannot be undone (the restore lane is
                gone after the purge).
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
                Permanently delete
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setConfirming(false);
                  setPurgeAcknowledged(false);
                }}
              >
                Cancel
              </Button>
            </div>
          </div>
        ) : null}
        {results !== null ? (
          <div className="mt-3 rounded border border-border p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm font-medium">
                Bulk {results.action} — the per-ID outcomes
              </p>
              <Button
                size="sm"
                variant="outline"
                onClick={onDismissResults}
                aria-label="Dismiss the results summary"
              >
                Dismiss
              </Button>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              {Object.entries(results.summary)
                .map(([outcome, n]) => `${outcome}: ${n}`)
                .join(" · ")}
              {results.duplicates.length > 0
                ? ` · duplicates collapsed: ${results.duplicates.length}`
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
