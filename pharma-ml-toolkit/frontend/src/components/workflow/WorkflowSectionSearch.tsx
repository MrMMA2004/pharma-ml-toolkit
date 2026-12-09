import { useCallback, useState } from "react";
import { Search } from "lucide-react";
import {
  groupSearchHits,
  searchIndexSize,
  searchWorkflows,
} from "@/features/workflows/search";
import type { WorkspaceId } from "@/app/workspaces";

/**
 * The global subsection search UI — part27 Phase 5's search half,
 * wired (r443) into the app header so the search is present on EVERY
 * workspace, not only the shell-migrated pages ("global subsection
 * search across all workflows").
 *
 * The rules this component implements, in the Phase-5 spec's own
 * words:
 * - "Search title, description and keywords" — the input feeds the
 *   pure `searchWorkflows` core (r442); this component adds no
 *   matching logic of its own.
 * - "show workflow + subsection context" — results render grouped by
 *   workflow (the group header is the workflow context; each hit line
 *   is the subsection, the workflow root hits read "the whole
 *   workflow").
 * - "route to the exact section" — every hit button carries the
 *   routing pair and fires `onNavigate(workflowId, stageId | null)`;
 *   the App wires the pair to the workspace switch and the target
 *   page's stage state (exact-section targeting is live for the
 *   shell-migrated workflows; the others open at their own default —
 *   honest, and documented in the App wiring).
 * - "handle empty/no-result states" — a blank query shows the census
 *   hint (what the search covers, never "everything"), and a no-match
 *   query shows an explicit no-result line instead of an empty panel.
 *
 * Interaction (the title-menu's accessibility rules apply here too):
 * focus or typing opens the panel, Escape clears the query first and
 * closes the panel when it is already clear, focus leaving the whole
 * disclosure closes it, and touch/click selects — hover is never the
 * only interaction (there is no hover behavior at all here).
 */
export interface WorkflowSectionSearchProps {
  /** Receives the exact routing pair of the chosen hit. */
  readonly onNavigate: (workflowId: WorkspaceId, stageId: string | null) => void;
}

export function WorkflowSectionSearch({ onNavigate }: WorkflowSectionSearchProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const trimmed = query.trim();
  const hasQuery = trimmed.length > 0;
  const grouped = groupSearchHits(searchWorkflows(query));
  const totalSections = searchIndexSize();

  const closePanel = useCallback(() => setOpen(false), []);

  const chooseHit = useCallback(
    (workflowId: WorkspaceId, stageId: string | null) => {
      onNavigate(workflowId, stageId);
      setQuery("");
      setOpen(false);
    },
    [onNavigate],
  );

  return (
    <div
      className="relative"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          closePanel();
        }
      }}
    >
      <label className="sr-only" htmlFor="workflow-section-search">
        Search workflow sections
      </label>
      <div className="flex items-center gap-2 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2.5 py-1.5">
        <Search
          aria-hidden
          className="h-3.5 w-3.5 shrink-0 text-[var(--color-muted-foreground)]"
        />
        <input
          id="workflow-section-search"
          type="search"
          value={query}
          placeholder={`Search ${totalSections} sections…`}
          aria-label="Search workflow sections"
          onChange={(event) => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              if (query.length > 0) {
                setQuery("");
              } else {
                setOpen(false);
              }
            }
          }}
          className="w-32 bg-transparent text-xs text-[var(--color-foreground)] placeholder:text-[var(--color-muted-foreground)] focus:outline-none sm:w-44"
        />
      </div>
      {open ? (
        hasQuery ? (
          grouped.length > 0 ? (
            <div
              role="group"
              aria-label="Section search results"
              className="absolute right-0 z-40 mt-2 max-h-96 w-80 overflow-y-auto rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-2 shadow-lg"
            >
              {grouped.map((group) => (
                <div key={group.workflowId} className="mt-2 first:mt-0">
                  <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[var(--color-muted-foreground)]">
                    {group.workflowLabel}
                  </p>
                  {group.rootHit ? (
                    <button
                      type="button"
                      aria-label={`go to ${group.workflowLabel}`}
                      onClick={() => chooseHit(group.workflowId, null)}
                      className="block w-full rounded-md px-2 py-1.5 text-left transition-colors hover:bg-[var(--color-muted)]"
                    >
                      <span className="block text-xs font-medium text-[var(--color-foreground)]">
                        {group.rootHit.sectionTitle}
                      </span>
                      <span className="block text-[11px] text-[var(--color-muted-foreground)]">
                        the whole workflow
                      </span>
                    </button>
                  ) : null}
                  {group.stageHits.map((hit) => (
                    <button
                      key={hit.stageId}
                      type="button"
                      aria-label={`go to ${group.workflowLabel} — ${hit.sectionTitle}`}
                      onClick={() => chooseHit(group.workflowId, hit.stageId)}
                      className="block w-full rounded-md px-2 py-1.5 text-left transition-colors hover:bg-[var(--color-muted)]"
                    >
                      <span className="block text-xs font-medium text-[var(--color-foreground)]">
                        {hit.sectionTitle}
                      </span>
                      <span className="block text-[11px] text-[var(--color-muted-foreground)]">
                        stage subsection
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          ) : (
            <p
              role="status"
              aria-label="no search results"
              className="absolute right-0 z-40 mt-2 w-80 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-3 text-xs leading-relaxed text-[var(--color-muted-foreground)] shadow-lg"
            >
              No section matches “{trimmed}” — try a workflow name, a stage
              label, or a schema keyword.
            </p>
          )
        ) : (
          <p className="absolute right-0 z-40 mt-2 w-80 rounded-lg border border-[var(--color-border)] bg-[var(--color-card)] p-3 text-xs leading-relaxed text-[var(--color-muted-foreground)] shadow-lg">
            Search {totalSections} sections across the ten workflows — names,
            summaries, stage labels, and schema keywords.
          </p>
        )
      ) : null}
    </div>
  );
}
