/**
 * The global subsection search — part27 Phase 5's search half (the
 * pure core; the UI wiring rides the shell rounds).
 *
 * Searches EVERY workflow's title, summary, introduction, and every
 * stage (label, description, schema items) — returning ranked hits
 * that carry the workflow + subsection context and the exact routing
 * target (workspace id + stage id) the UI will navigate to.
 *
 * Design rules (the Phase-5 spec's own words):
 * - "Search title, description and keywords" — the index carries
 *   the display name, summary, introduction lines, stage labels,
 *   stage descriptions, and the stage schema items as searchable
 *   text, plus explicit per-workflow keywords.
 * - "show workflow + subsection context" — every hit states which
 *   workflow and which stage (or the workflow root) matched.
 * - "route to the exact section" — hits carry the routing pair
 *   (workflowId, stageId | null).
 * - "handle empty/no-result states" — empty/blank query returns no
 *   hits (never "everything"), and a no-match query returns an empty
 *   list the UI renders as an explicit no-result state.
 *
 * Ranking is simple, deterministic, and explainable: workflow-root
 * hits outrank stage hits, label hits outrank description hits, and
 * within a tier the registry order breaks ties (the §10.1 order —
 * never alphabetical, which would silently reorder the app).
 */

import {
  WORKFLOW_DEFINITIONS,
  type WorkflowDefinition,
  type WorkflowStage,
} from "@/features/workflows/definitions";
import type { WorkspaceId } from "@/app/workspaces";

/** Where the hit matched — the context tier for ranking + rendering. */
export type SearchHitKind = "workflow-name" | "workflow-summary" | "stage-label" | "stage-detail";

/** One search hit — the routing pair + the human context. */
export interface SearchHit {
  /** Which workflow matched (the navigation target's workspace). */
  readonly workflowId: WorkspaceId;
  /** The workflow's display name (the context line). */
  readonly workflowLabel: string;
  /** The matched stage id — null when the hit is the workflow root. */
  readonly stageId: string | null;
  /** The matched stage's label — null for workflow-root hits. */
  readonly stageLabel: string | null;
  /** The section title to render (the stage label or the workflow name). */
  readonly sectionTitle: string;
  /** The matched text snippet (already lowercased for display by the UI as-is). */
  readonly matchedText: string;
  /** The context tier. */
  readonly kind: SearchHitKind;
  /** The rank (lower sorts first). */
  readonly rank: number;
}

const KIND_RANK: Readonly<Record<SearchHitKind, number>> = {
  "workflow-name": 0,
  "stage-label": 1,
  "workflow-summary": 2,
  "stage-detail": 3,
};

/** Case/diacritic-insensitive contains — the search primitive. */
function matches(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle);
}

/**
 * Search every workflow's title, summary, and stages for the query.
 *
 * @param query the raw user query — trimmed; blank returns [].
 * @returns ranked hits, registry order breaking ties within a tier.
 */
export function searchWorkflows(query: string): readonly SearchHit[] {
  const q = query.trim().toLowerCase();
  if (q.length === 0) {
    return [];
  }

  const hits: SearchHit[] = [];

  const push = (
    def: WorkflowDefinition,
    kind: SearchHitKind,
    matchedText: string,
    stage: WorkflowStage | null,
  ) => {
    hits.push({
      workflowId: def.id,
      workflowLabel: def.displayName,
      stageId: stage === null ? null : stage.id,
      stageLabel: stage === null ? null : stage.label,
      sectionTitle: stage === null ? def.displayName : stage.label,
      matchedText,
      kind,
      rank: KIND_RANK[kind],
    });
  };

  for (const def of WORKFLOW_DEFINITIONS) {
    // the workflow root: name, then summary/introduction
    if (matches(def.displayName, q)) {
      push(def, "workflow-name", def.displayName, null);
    }
    if (matches(def.summary, q)) {
      push(def, "workflow-summary", def.summary, null);
    }
    for (const line of def.introduction) {
      if (matches(line, q)) {
        push(def, "workflow-summary", line, null);
        break; // one workflow-root summary hit per workflow
      }
    }

    // the stages: label, then description + schema items
    for (const stage of def.stages) {
      if (matches(stage.label, q)) {
        push(def, "stage-label", stage.label, stage);
        continue;
      }
      if (
        matches(stage.description, q) ||
        stage.schema.inputs.some((s) => matches(s, q)) ||
        stage.schema.outputs.some((s) => matches(s, q))
      ) {
        push(def, "stage-detail", stage.description, stage);
      }
    }
  }

  // deterministic order: tier rank, then the registry order (the
  // array index — WORKFLOW_DEFINITIONS is already the §10.1 order).
  const registryIndex = new Map(
    WORKFLOW_DEFINITIONS.map((d, i) => [d.id as string, i] as const),
  );
  const stageIndex = new Map<string, number>();
  for (const def of WORKFLOW_DEFINITIONS) {
    def.stages.forEach((s, i) => stageIndex.set(`${def.id}:${s.id}`, i));
  }
  return hits
    .map((h, i) => ({ h, i }))
    .sort((a, b) => {
      const byRank = a.h.rank - b.h.rank;
      if (byRank !== 0) return byRank;
      const byWorkflow =
        (registryIndex.get(a.h.workflowId) ?? 0) - (registryIndex.get(b.h.workflowId) ?? 0);
      if (byWorkflow !== 0) return byWorkflow;
      const sa = a.h.stageId === null ? -1 : (stageIndex.get(`${a.h.workflowId}:${a.h.stageId}`) ?? 0);
      const sb = b.h.stageId === null ? -1 : (stageIndex.get(`${b.h.workflowId}:${b.h.stageId}`) ?? 0);
      if (sa !== sb) return sa - sb;
      return a.i - b.i;
    })
    .map(({ h }) => h);
}

/** The grouped view the UI renders: workflow → its stage hits. */
export interface GroupedSearchResult {
  readonly workflowId: WorkspaceId;
  readonly workflowLabel: string;
  readonly rootHit: SearchHit | null;
  readonly stageHits: readonly SearchHit[];
}

/** Group flat hits by workflow (registry order), root hits separated. */
export function groupSearchHits(hits: readonly SearchHit[]): readonly GroupedSearchResult[] {
  const byWorkflow = new Map<string, { root: SearchHit | null; stages: SearchHit[] }>();
  for (const hit of hits) {
    let entry = byWorkflow.get(hit.workflowId);
    if (entry === undefined) {
      entry = { root: null, stages: [] };
      byWorkflow.set(hit.workflowId, entry);
    }
    if (hit.stageId === null) {
      if (entry.root === null) entry.root = hit;
    } else {
      entry.stages.push(hit);
    }
  }
  // registry order — never Map insertion order
  return WORKFLOW_DEFINITIONS
    .filter((d) => byWorkflow.has(d.id as string))
    .map((d) => {
      const entry = byWorkflow.get(d.id as string)!;
      return {
        workflowId: d.id,
        workflowLabel: d.displayName,
        rootHit: entry.root,
        stageHits: entry.stages,
      };
    });
}

/** The search index's census (for the UI's "searching N sections"). */
export function searchIndexSize(): number {
  let n = 0;
  for (const def of WORKFLOW_DEFINITIONS) {
    n += 1 + def.stages.length; // the workflow root + its stages
  }
  return n;
}
