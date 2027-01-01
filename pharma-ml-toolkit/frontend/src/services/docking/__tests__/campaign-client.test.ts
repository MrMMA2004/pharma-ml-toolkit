import { describe, expect, it } from "vitest";

import {
  parseCampaignCensus,
  parseCampaignResultView,
} from "@/services/docking/client";

/**
 * DOCK-2 (the roadmap's row 20) — the campaign client pair: the
 * strict parsers over the route's own answer.
 *
 * The honest clauses the roadmap pins:
 *
 *   the census counts mirror `vina_batch_progress`'s own view (the
 *   same skip rule the resumed run applies — "N docked, M to go" is
 *   a promise the run keeps); the result rows carry the engine's own
 *   DockingRunResult fields (the skipped rows ride `skipped: true`
 *   with `ok: true`); a null census stays null (the submit answer
 *   before any run); a malformed answer is the parser's own refusal.
 */

const CENSUS = {
  total: 3,
  docked: 1,
  remaining: 2,
  collisions: 0,
};

const CAMPAIGN_RESULT = {
  campaign_id: "campaign-9beb0fa95687",
  n_ligands: 3,
  n_ok: 3,
  n_failed: 0,
  n_skipped: 3,
  rows: [
    {
      log_file: "/data/campaigns/x/out/lig1.log",
      ok: true,
      skipped: true,
      seconds: 0.0,
      error: null,
    },
    {
      log_file: "/data/campaigns/x/out/lig2.log",
      ok: true,
      skipped: false,
      seconds: 12.5,
      error: null,
    },
    {
      log_file: null,
      ok: false,
      skipped: false,
      seconds: 2.1,
      error: "Vina produced no new non-empty pose file",
      // r666: the failed row's own structured engine-failure report
      // (the EngineDiagnosticsPanel's source)
      diagnostics: {
        engine: "/opt/engines/vina",
        engine_version: null,
        resolved_executable: "/opt/engines/vina",
        command: "/opt/engines/vina --receptor r.pdbqt",
        returncode: 0,
        stdout: null,
        stderr: null,
        failed_stage: "engine-invocation",
        receptor: null,
        receptor_bytes: null,
        ligand: "/data/campaigns/x/lig3",
        ligand_bytes: null,
        expected_output: null,
        expected_output_exists: null,
        diagnostic_log: null,
      },
    },
  ],
  census: CENSUS,
  note:
    "the durable, resumable campaign over the REAL engine: " +
    "run_vina_batch(skip_existing) writing every pose + log under the " +
    "campaign folder — cancel at ligand N and every completed pose " +
    "survives on disk; re-submit with the same campaign_id to skip the " +
    "completed ligands (the engine's own file-presence heuristic: it " +
    "does not match ligand content, configuration, engine, or seed — " +
    "its stated caveat). The conf is Vina's own vocabulary (the box " +
    "sized in Å directly; spacing is stated, never applied).",
};

describe("parseCampaignCensus — the DOCK-2 resume read", () => {
  it("mirrors the engine's own census counts field-for-field", () => {
    const parsed = parseCampaignCensus(CENSUS, "census");
    expect(parsed).toEqual(CENSUS);
  });

  it("keeps a null census honestly null (the pre-run submit answer)", () => {
    expect(parseCampaignCensus(null, "census")).toBeNull();
    expect(parseCampaignCensus(undefined, "census")).toBeNull();
  });

  it("refuses a non-object census outright", () => {
    expect(() => parseCampaignCensus("nope", "census")).toThrow();
  });
});

describe("parseCampaignResultView — the DOCK-2 result relay", () => {
  it("mirrors the answer field-for-field (rows + census + note)", () => {
    const parsed = parseCampaignResultView(CAMPAIGN_RESULT, "campaign");
    expect(parsed.campaign_id).toEqual("campaign-9beb0fa95687");
    expect(parsed.n_ligands).toEqual(3);
    expect(parsed.n_ok).toEqual(3);
    expect(parsed.n_failed).toEqual(0);
    expect(parsed.n_skipped).toEqual(3);
    expect(parsed.rows).toHaveLength(3);
    // the skipped row: ok true, seconds 0 (the engine's own semantics)
    expect(parsed.rows[0]).toEqual({
      log_file: "/data/campaigns/x/out/lig1.log",
      ok: true,
      skipped: true,
      seconds: 0.0,
      error: null,
      // r666: every row carries the structured diagnostics slot too
      // (null on ok rows — the failed row's own report below)
      diagnostics: null,
    });
    // the fresh row: skipped false, seconds the engine measured
    expect(parsed.rows[1]?.skipped).toBe(false);
    expect(parsed.rows[1]?.seconds).toEqual(12.5);
    // the failed row: its own error, never a fake ok — and its own
    // structured engine-failure report (r666: the panel's source)
    expect(parsed.rows[2]?.ok).toBe(false);
    expect(parsed.rows[2]?.error).toContain("no new non-empty pose file");
    const failedDiag = parsed.rows[2]?.diagnostics;
    expect(failedDiag?.failed_stage).toBe("engine-invocation");
    expect(parsed.census).toEqual(CENSUS);
    // the note states the engine's own heuristic caveats honestly
    expect(parsed.note).toContain("file-presence heuristic");
    expect(parsed.note).toContain("Vina's own vocabulary");
  });

  it("keeps a null census honestly null", () => {
    const parsed = parseCampaignResultView(
      { ...CAMPAIGN_RESULT, census: null },
      "campaign",
    );
    expect(parsed.census).toBeNull();
  });

  it("refuses an answer that lost its id/note", () => {
    expect(() =>
      parseCampaignResultView(
        { ...CAMPAIGN_RESULT, campaign_id: 42 },
        "campaign",
      ),
    ).toThrow(/lost its id\/note/);
    expect(() =>
      parseCampaignResultView({ ...CAMPAIGN_RESULT, note: null }, "campaign"),
    ).toThrow(/lost its id\/note/);
  });

  it("refuses a non-object answer outright", () => {
    expect(() => parseCampaignResultView("not-an-object", "campaign")).toThrow();
  });
});
