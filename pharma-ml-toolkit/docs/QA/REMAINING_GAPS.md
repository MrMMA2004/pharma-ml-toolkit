# Remaining Gaps — r734 (part31)

The honest register of what this round did NOT close.  Nothing here
is hidden behind a PASS claim; each item names its owner lane and the
next concrete step.

## Demo data (part31 Phase 8)

1. **The four producer notebooks still carry the pre-r734 inline
   generation cells.**  `pharmaml_walkthrough.ipynb` (cell 3),
   `complete_ml_workflow.ipynb` (cell 3), `complete_cellline_workflow.ipynb`
   (cell 3), and `complete_docking_workflow.ipynb` (cell 3) each
   embed the OLD data-generation code; their committed outputs
   therefore show the pre-repair censuses.  The shipped CSVs
   themselves are the repaired reality (the builder owns them now
   and documents the r734 provenance in its header), but the
   notebooks' cells + outputs need the planned round-23-style
   conversion: re-execute against the shipped files and replace the
   inline producers with loads.  Owner lane: the notebook
   re-execution driver (`scripts/reexecute_notebooks_*.py` pattern);
   needs a full foreground window.
2. **The deep-learning workflow notebook** references
   `qsar_classification.csv` as a dataset source; its committed
   outputs predate the repair the same way (same follow-up round).

## Stage-level visualization matrix (part31 Phases 6/7)

3. **`STAGE_COVERAGE_STATUS.json` (the machine-readable producer
   matrix) is not yet a standing artifact.**  The coverage that
   exists is real and tested (the workflow-owned visualization
   audit, the ML/DL visualization reports, the per-feature DOM-order
   and download-coverage suites, and the new
   `pharmaml-stage-visualization` skill documenting the contract),
   but part31's named deliverable — one authoritative JSON matrix
   cross-checking every producer's viz/download status in CI — is a
   dedicated round's work (enumerate every feature page's producer
   controls against their tests).  Next step: generate the matrix
   from the existing audit docs + test inventory with honest
   PASS/PARTIAL statuses, then wire an automated consistency check.

## Skills ecosystem (part31 Phases 1/2)

4. **Cross-agent runtime testing beyond the current state stays
   Untested.**  The repo's `.agents/skills/` curated set (28 ECC
   copies, hash-verified) is the Codex-compatible surface and the
   AGENTS.md + router contract is tested; the part31 §3.6
   Codex/Claude/Cursor/Gemini per-agent runtime discovery checks
   need the respective CLIs which this sandbox does not carry —
   configuration compatibility stands, runtime-tested does not.

## Windows validation (part31 Phase 12)

5. **No native Windows hardware in this window.**  The v1.2.301
   installer release (EXE + MSI) and its Install Smoke lane verdict
   (run 50709276817, SUCCESS) stand from r733; this round's changes
   are source-only and ride the NEXT released build per the standing
   directive flow — the in-place upgrade leg for the r734 changes
   is a future Windows lane's verification, honestly not claimed
   here.

## Verification boundary of THIS round

Verified in this window: the demo-data remediation through the full
backend test batch (database audit, samples API + packaging, data
provenance, viz, workflow pipelines, i18n/notebook-variant pins —
all green), the DL one-click export flow through its two new vitest
suites + typecheck clean, and the two new skill packs through the
validator + routing tests.  Not verified here: notebook
re-execution, full-suite frontend run (2,097 tests), CI dispatch
verdict (rides this push — see the worklog r734 entry for the
receipt).
