import { describe, expect, it } from "vitest";

import {
  groupSearchHits,
  searchIndexSize,
  searchWorkflows,
} from "@/features/workflows/search";
import { TOTAL_WORKFLOW_STAGES, WORKFLOW_DEFINITIONS } from "@/features/workflows/definitions";

/**
 * part27 Phase 5 — the global subsection search core.
 *
 * The Phase-5 rules this suite pins: search title, description and
 * keywords; show workflow + subsection context; route to the exact
 * section; handle the empty and no-result states; deterministic
 * ranking with the registry (never alphabetical) order.
 */
describe("the global subsection search (Phase 5)", () => {
  it("returns no hits for a blank query (never 'everything')", () => {
    expect(searchWorkflows("")).toEqual([]);
    expect(searchWorkflows("   ")).toEqual([]);
    expect(searchWorkflows("\t\n")).toEqual([]);
  });

  it("returns no hits for a no-match query (the explicit no-result state)", () => {
    expect(searchWorkflows("zzzz-not-a-thing")).toEqual([]);
  });

  it("finds a workflow by name, ranked first, with the workflow-root context", () => {
    const hits = searchWorkflows("docking");
    expect(hits.length).toBeGreaterThan(0);
    const first = hits[0]!;
    expect(first.kind).toBe("workflow-name");
    expect(first.workflowId).toBe("molecular-docking");
    expect(first.workflowLabel).toBe("Molecular Docking");
    expect(first.stageId).toBeNull();
    expect(first.sectionTitle).toBe("Molecular Docking");
  });

  it("matches case-insensitively on names and stage labels", () => {
    const lower = searchWorkflows("docking");
    const upper = searchWorkflows("DOCKING");
    expect(upper.map((h) => `${h.workflowId}:${h.stageId}`)).toEqual(
      lower.map((h) => `${h.workflowId}:${h.stageId}`),
    );
    const stageHit = searchWorkflows("applicability domain");
    expect(stageHit.length).toBeGreaterThan(0);
    expect(stageHit[0]!.workflowId).toBe("machine-learning");
    expect(stageHit[0]!.stageId).toBe("applicability-domain");
    expect(stageHit[0]!.sectionTitle).toBe("Applicability Domain");
  });

  it("carries the workflow + subsection context and the routing pair on stage hits", () => {
    // "NCA" matches only the PK/PD non-compartmental-analysis stage
    // (the vocabulary the stage owns) — a clean stage-detail hit.
    const hits = searchWorkflows("NCA");
    expect(hits.length).toBeGreaterThan(0);
    const hit = hits[0]!;
    expect(hit.workflowId).toBe("pkpd");
    expect(hit.workflowLabel).toBe("PK/PD");
    expect(hit.stageId).toBe("inspect");
    // r443's heading review renamed the stage to name its task
    expect(hit.stageLabel).toBe("Non-Compartmental Analysis");
    // the routing pair the UI navigates with
    expect([hit.workflowId, hit.stageId]).toEqual(["pkpd", "inspect"]);
  });

  it("finds the r443-reviewed headings by their task names (the renamed labels)", () => {
    // the six r443 renames — each stage is now reachable by the
    // scientific task it performs, not the bare action word (the
    // docking engine query trued at r450: the shipped page's own
    // "Configure Engine" label is the authority)
    const renamed: ReadonlyArray<[string, string, string]> = [
      ["run selected analysis", "molecular-dynamics", "execute"],
      ["choose visualization", "visualization", "choose-visualization"],
      ["configure engine", "molecular-docking", "engine"],
      ["prepare ligands", "molecular-docking", "prepare"],
      ["configure training", "deep-learning", "configure-training"],
      ["non-compartmental", "pkpd", "inspect"],
    ];
    for (const [query, workflowId, stageId] of renamed) {
      const hits = searchWorkflows(query);
      expect(hits.length, query).toBeGreaterThan(0);
      expect(
        hits.some(
          (h) =>
            h.workflowId === workflowId &&
            h.stageId === stageId &&
            (h.kind === "stage-label" || h.kind === "stage-detail"),
        ),
        `${query} should land a stage hit on ${workflowId}/${stageId}`,
      ).toBe(true);
    }
  });

  it("searches the stage schema items (the keywords)", () => {
    // "SMILES" appears in stage schema inputs across workflows (and,
    // honestly, in the Datasets introduction — the search reads that
    // too; the assertion is that generative-ai lands a STAGE hit).
    const hits = searchWorkflows("SMILES");
    expect(hits.length).toBeGreaterThan(0);
    const workflows = new Set(hits.map((h) => h.workflowId));
    expect(workflows.has("generative-ai")).toBe(true);
    const generativeStageHits = hits.filter(
      (h) => h.workflowId === "generative-ai" && h.kind === "stage-detail",
    );
    expect(generativeStageHits.length).toBeGreaterThan(0);
    expect(generativeStageHits.every((h) => h.stageId !== null)).toBe(true);
  });

  it("ranks workflow-name hits above stage hits and stage labels above stage details", () => {
    const hits = searchWorkflows("learning");
    const kinds = hits.map((h) => h.kind);
    // machine-learning + deep-learning root hits come first
    expect(kinds[0]).toBe("workflow-name");
    const firstKinds = kinds.filter((k) => k === "workflow-name");
    expect(firstKinds.length).toBeGreaterThanOrEqual(2);
    // once tier-0 is exhausted, no tier-0 appears after a higher tier
    const rankOf = (k: string) =>
      k === "workflow-name" ? 0 : k === "stage-label" ? 1 : k === "workflow-summary" ? 2 : 3;
    for (let i = 1; i < kinds.length; i += 1) {
      expect(rankOf(kinds[i]!)).toBeGreaterThanOrEqual(rankOf(kinds[i - 1]!));
    }
  });

  it("breaks ties in registry order — never alphabetical (the §10.1 order)", () => {
    // "export" is a stage of nearly every workflow — the hit order
    // must be the registry order (datasets before deep-learning
    // before ... before visualization), not the alphabet.
    const hits = searchWorkflows("Export");
    const workflowOrder = hits
      .map((h) => h.workflowId)
      .filter((id, i, arr) => arr.indexOf(id) === i);
    const registryOrder = WORKFLOW_DEFINITIONS.map((d) => d.id);
    const positions = workflowOrder.map((id) => registryOrder.indexOf(id));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("groups hits by workflow in registry order, roots separated from stage hits", () => {
    const grouped = groupSearchHits(searchWorkflows("docking"));
    expect(grouped.length).toBeGreaterThan(0);
    const docking = grouped.find((g) => g.workflowId === "molecular-docking");
    expect(docking).toBeDefined();
    expect(docking?.rootHit?.kind).toBe("workflow-name");
    expect(docking?.stageHits.every((h) => h.stageId !== null)).toBe(true);
    // grouped order follows the registry order too
    const registryOrder = WORKFLOW_DEFINITIONS.map((d) => d.id as string);
    const groupedIds = grouped.map((g) => g.workflowId as string);
    const positions = groupedIds.map((id) => registryOrder.indexOf(id));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
  });

  it("reports the index census (one root + every stage per workflow)", () => {
    expect(searchIndexSize()).toBe(WORKFLOW_DEFINITIONS.length + TOTAL_WORKFLOW_STAGES);
    expect(searchIndexSize()).toBeGreaterThanOrEqual(80);
  });
});
