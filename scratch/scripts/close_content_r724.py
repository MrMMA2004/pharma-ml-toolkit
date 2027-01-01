#!/usr/bin/env python3
"""r724 close-content patch — the pins + ledgers for the four-phase close.

Applies (idempotently aborts if a marker already present):
  (1) toolkit-stats.ts carrier re-trues (measurement-last);
  (2) the CHANGELOG r724 addendum;
  (3) the RELEASE_READINESS R724 addendum;
  (4) the worklog r724 row (the 519th recorded run);
  (5) the counter 518 -> 519 (the ledger-agreement shape);
  (6) the BRANCH_RECONCILIATION doc's self-SHA truing (the ship-chain
      rebuild changed the merge SHA: 29d65bb0 -> 9c4ea0f2).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

REPO = Path("/home/z/my-project")


def main() -> int:
    # ---- (1) the carriers -------------------------------------------------
    stats = (REPO / "src/lib/toolkit-stats.ts").read_text(encoding="utf-8")
    if "r724 re-true" in stats:
        print("already applied (r724 markers present) — nothing done")
        return 0

    reps = [
        (
            "export const SHIPPED_TEST_COUNT = 10828;",
            'export const SHIPPED_TEST_COUNT = 10848;  /* r724 re-true (the part29 Phase I+J+K+L window, measurement-last on the r724-ship tree): 10,828 -> 10,848 (+20 = the absorbed freebuff battery — the aware-sync + workspace-audit + AMR-report-PDF + viz-paper-style + web-parity additions; the collection census 10,848 / 634 file-lines / 0 errors live) */',
        ),
        (
            "export const SHIPPED_COMPONENT_TEST_COUNT = 2067;",
            'export const SHIPPED_COMPONENT_TEST_COUNT = 2073;  /* r724 re-true (the part29 Phase I+J+K+L window, measurement-last on the r724-ship tree): the full vitest battery 298 files / 2,073 tests GREEN FOREGROUND 408.56s + tsc rc=0 (the +6 over the r723 pin 2,067 = the absorbed keyboard-interaction audit suite riding the freebuff merge) */',
        ),
        (
            "export const SHIPPED_FILE_COUNT = 2545;",
            'export const SHIPPED_FILE_COUNT = 2560;  /* r724 re-true (the part29 Phase I+J+K+L window, measurement-last on the r724-ship tree): the census walk 2,560 files / 750,199 lines live (+15 files over the r723 pin 2,545 = the absorbed freebuff toolkit files) */',
        ),
        (
            "export const SHIPPED_SOURCE_LINES = 748566;",
            'export const SHIPPED_SOURCE_LINES = 750199;  /* r724 re-true (the part29 Phase I+J+K+L window, measurement-last on the r724-ship tree): the census walk 2,560 files / 750,199 lines live (+1,633 over the r723 pin 748,566 — the absorbed engines + docs) */',
        ),
    ]
    for old, new in reps:
        if old not in stats:
            print(f"carrier not found: {old[:60]}")
            return 1
        stats = stats.replace(old, new, 1)
    (REPO / "src/lib/toolkit-stats.ts").write_text(stats, encoding="utf-8")
    print("carriers re-trued: 10848 / 2073 / 2560 / 750199")

    # ---- (2) the CHANGELOG addendum --------------------------------------
    cl = REPO / "pharma-ml-toolkit/CHANGELOG.md"
    text = cl.read_text(encoding="utf-8")
    addendum = (
        "- **The r724 addendum (same version — the NO-RELEASE rule stands; "
        "the owner's part29 continuation directive — \"Continue MASTER_PROMPT "
        "part29 (do 4 phases) (not the housekeeping) (all requests are "
        "approved) / Use GitHub actions if needed / Answer in English / Push\" "
        "— the 519th recorded run): the LAST FOUR PHASES of the part29 "
        "ladder in one window.** PHASE I (scratch organized safely, §10): "
        "the full inventory manifest scratch/data/scratch_inventory_r724.json "
        "(2,231 files — path/type/bytes/SHA-256/git blob/last-commit/category/"
        "references/duplicate-group, the credential digest redacted by "
        "policy), the part28-deferred duplicate consolidation completed (14 "
        "byte-identical twins removed after live-reference updates — every "
        "removal recorded in scratch_migration_manifest_r724.json with "
        "old->new + SHA + reason), scratch/README.md (the taxonomy + the "
        "canonical filing homes + the three-proof retention chain + the "
        "quarantine preserve-whole + the CI hygiene rules), the "
        "docs/audits/SCRATCH_INVENTORY.md deliverable. PHASE J (the focused "
        "skills, §11): the eight project-authored packs "
        "skills/pharmaml-{ml-debugging,export-pipeline,tauri-windows-debugging,"
        "hardware-telemetry,i18n-fa-rtl,design-themes,performance-profiling,"
        "scratch-hygiene}/SKILL.md — each with the YAML frontmatter + the "
        "full required anatomy, written from this repo's own audit evidence; "
        "the skills/PHARMAML_SKILLS_INDEX.md index; the validator "
        "skills/pharmaml_skill_validator.py; the router wired (the eight "
        "packs as project skills across the five lanes, additive, the "
        "routing batteries green); AGENTS.md's routing table trued. PHASE K "
        "(the roadmap audit, §12): the "
        "docs/audits/ARCHITECTURE_ROADMAP_AUDIT.md — every item verified "
        "with live file:line evidence, 8/9 fully verified, the named gaps "
        "stated honestly (the dataset content-hash not embedded in the run "
        "record, the uncertainty/XAI/AD as referenced surfaces, no "
        "WebSocket envelope schema-version field, the topics EMPTY "
        "owner-actionable gap). PHASE L (the branch consolidation, §13): "
        "freebuff/followups-r706 — the last non-main remote branch — "
        "absorbed into main (the six unique commits: the WHO AWaRe "
        "verify-sync engine + the AMR PDF report lane + the workspace "
        "audit + the web-console GUI gap closures (table-tools / "
        "studio-bridge / the /api/studio route / the playground extras) + "
        "the keyboard-interaction audit tests + the QA residue docs), the "
        "five ledger conflicts resolved per the standing pattern (the "
        "counter + the web pins to main's newer truth; the three ledgers "
        "as the chronological union), the branch's 9 ruff + 4 mypy defects "
        "healed before landing, the battery verified live (153 passed + 1 "
        "skipped + the root table-tools 10/10 + the frontend keyboard/"
        "Bacteriology 17/17), the branch DELETED after the tip-ancestor "
        "machine proof, the docs/audits/BRANCH_RECONCILIATION.md "
        "deliverable. THE GATES: ruff clean + mypy clean over src/pharmaml "
        "(397 files), the full vitest battery 298 files / 2,073 tests "
        "GREEN + tsc rc=0, the collection census 10,848 / 634 file-lines / "
        "0 errors. THE CARRIERS re-trued measurement-last: SHIPPED_TEST_COUNT "
        "10,828 -> 10,848 / the component carrier 2,067 -> 2,073 / "
        "SHIPPED_FILE_COUNT 2,545 -> 2,560 / SHIPPED_SOURCE_LINES 748,566 -> "
        "750,199 (the census walk live on the ship tree). The same-version "
        "re-ship v1.2.296 rides this close. NO-RELEASE stands — no bump.\n"
    )
    anchor = "- **The r723 addendum"
    if anchor in text:
        text = text.replace(anchor, addendum + anchor, 1)
    else:
        # fall back: insert right after the version header line
        lines = text.split("\n")
        for i, ln in enumerate(lines):
            if ln.startswith("## [1.2.296]"):
                lines.insert(i + 1, addendum.rstrip())
                break
        text = "\n".join(lines)
    cl.write_text(text, encoding="utf-8")
    print("CHANGELOG r724 addendum applied")

    # ---- (3) the RELEASE_READINESS addendum -------------------------------
    rr = REPO / "pharma-ml-toolkit/docs/RELEASE_READINESS.md"
    text = rr.read_text(encoding="utf-8")
    addendum_rr = """

**R724 — the owner's interactive part29 four-phase close (the 519th recorded run, 2026-12-19): the last four phases of the part29 ladder — I (scratch organized safely), J (the eight focused pharmaml skills), K (the architecture roadmap audit), L (the branch consolidation) — all landed with their deliverables and honest receipts.** Phase I: the full scratch inventory manifest (2,231 files, the machine-readable engine read-only), the part28-deferred duplicate consolidation completed (14 byte-identical twins removed after live-reference updates, the migration manifest with old->new + SHA + reason, the historical prose bridged), the scratch/README.md policy, the SCRATCH_INVENTORY.md deliverable. Phase J: the eight project-authored skill packs with the validator + the router wiring + the index, all batteries green (the routing 9 + the new 6-case pack battery). Phase K: the ARCHITECTURE_ROADMAP_AUDIT.md with live file:line evidence — 8/9 verified, the named gaps stated honestly (the dataset content-hash not embedded in the run record, the uncertainty/XAI/AD as referenced report surfaces, no WebSocket envelope schema-version field, the repository topics EMPTY — the owner-actionable one). Phase L: freebuff/followups-r706 absorbed into main (the six unique commits — the WHO AWaRe verify-sync engine, the AMR PDF report lane, the workspace audit, the web-console GUI gap closures, the keyboard-audit tests, the QA residue docs), the branch's latent lint debt healed BEFORE landing (ruff + mypy clean over all 397 files), the battery verified live (153 + 1 skipped / the root table-tools 10/10 / the frontend keyboard + Bacteriology 17/17), the branch deleted after the tip-ancestor machine proof, the BRANCH_RECONCILIATION.md deliverable with the full disposition table. **The gates:** ruff + mypy clean; the full vitest battery 298 files / 2,073 tests GREEN + tsc rc=0; the collection census 10,848 / 634 file-lines / 0 errors; the census walk 2,560 files / 750,199 lines. **The carriers re-trued measurement-last:** 10,828 -> 10,848 / 2,067 -> 2,073 / 2,545 -> 2,560 / 748,566 -> 750,199. **The same-version re-ship:** v1.2.296 all homes + the offsite byte-identical, zero leaks. The push rides the r724-ship chain (the quarantine snapshot parked local-only); the push's own CI rides its own terminal per the never-predict rule. Still honestly BLOCKED/OUTSTANDING: signing, the GPU/CUDA desktop legs, Figma, the owner physical-machine install, the part29 Windows GUI acceptances, and the Phase F Class-C translation queue — all recorded in the audit deliverables. NO-RELEASE stands — v1.2.296, no bump.
"""
    text = text.rstrip() + addendum_rr
    rr.write_text(text, encoding="utf-8")
    print("RELEASE_READINESS R724 addendum applied")

    # ---- (4) the worklog row ----------------------------------------------
    wl = REPO / "worklog.md"
    text = wl.read_text(encoding="utf-8")
    row = """

---

**R724 — the 519th recorded run** (the owner's interactive part29
four-phase continuation firing, 2026-12-19 — the
'Continue MASTER_PROMPT part29 (do 4 phases) (not the housekeeping)
(all requests are approved) / Use GitHub actions if needed / Answer in
English / Push' directive): THE WINDOW — the last four phases of the
part29 ladder (I + J + K + L), executed whole on the live tree and
pushed through the r724-ship chain.

**PHASE I** (scratch organized safely, part29 §10): the full inventory
manifest `scratch/data/scratch_inventory_r724.json` (2,231 files —
path/type/bytes/SHA-256/git blob/last-commit/category/references/
duplicate-group; the credential digest redacted by policy; the
read-only generator `scratch_inventory_r724.py`), the part28-deferred
duplicate consolidation completed (14 byte-identical twins removed
after the live-reference updates — the 8 REPOSITORY_FILE_INVENTORY
rows + 6 duplicate-group rows trued, the 3 zero-reference gate logs,
the census_walk r497/r562 -> r530 twins, the pat_recover_r562 copy the
r562 report itself calls 'a copy of the r492 drill' — every removal
recorded in `scratch_migration_manifest_r724.json` with old->new +
SHA + reason, the historical worklog prose preserved and bridged),
`scratch/README.md` (the taxonomy + the canonical filing homes + the
three-proof retention chain + the quarantine preserve-whole + the CI
hygiene rules), the `docs/audits/SCRATCH_INVENTORY.md` deliverable
(the category census, the deliberate non-moves: the quarantine trees +
the en/fa keys + the 209 loose round files with their 35 live
gate-runner references) — hashes verified pre/post, zero dangling live
references, no unknown file deleted, no history rewritten.

**PHASE J** (the focused skills, part29 §11): the eight
project-authored packs `skills/pharmaml-{ml-debugging,export-pipeline,
tauri-windows-debugging,hardware-telemetry,i18n-fa-rtl,design-themes,
performance-profiling,scratch-hygiene}/SKILL.md` — each with the YAML
frontmatter + the full required anatomy (triggers/non-triggers/source
inspection/workflow/safety/tests/deliverables/verified
links/limitations/escalation), written from this repo's own audit
evidence (the ML r717 contracts, the EXPORT r722 lane, the TELEMETRY
9-field contract + the unsigned-driver exclusion, the i18n r723 gates,
the DESIGN_THEMES registry, the STARTUP_PERFORMANCE PEP 562 catalogs,
the SCRATCH three-proof chain) — no third-party skill content copied,
no adequate-equivalent duplication; the index
`skills/PHARMAML_SKILLS_INDEX.md`; the validator
`skills/pharmaml_skill_validator.py` (frontmatter + required sections
+ local references with the toolkit-relative resolution + URL
well-formedness + index completeness); the router wired (the eight
packs as project skills across the five lanes, additive, all 9 routing
tests + the new 6-case battery `tests/test_pharmaml_skills.py` green);
AGENTS.md's routing table trued.

**PHASE K** (the roadmap audit, part29 §12): the
`docs/audits/ARCHITECTURE_ROADMAP_AUDIT.md` — every item verified with
live file:line evidence (the three-surface boundaries + the
machine-guarded api->application->domain direction, the layer map, the
ExperimentRunRecord field-by-field checklist table, the JobManager
resource envelope, the vault/hash/migrations/backup-restore lanes, the
React feature architecture, the OpenAPI single-source + drift gate +
the EventEnvelope, the scientific lane, the repo metadata — the
Discussions flag + the description live-API-verified); 8/9 fully
verified with the named gaps stated honestly (the dataset content-hash
not embedded in the run record, the uncertainty/XAI/AD as referenced
surfaces, no WebSocket envelope schema-version field, the topics EMPTY
owner-actionable gap); the no-brokers grep CLEAN; no new ADR owed.

**PHASE L** (the branch consolidation, part29 §13):
`freebuff/followups-r706` — the last non-main remote branch —
INSPECTED live (tip 6b11bedc, merge base 3fab6100, 6 unique commits,
54 files +9,846 lines, no PR ever, unprotected) and classified MERGE;
absorbed into main (the owner's standing absorb-all directive) with
the five ledger conflicts resolved per the standing pattern (the
counter + the web pins to main's newer truth; the CHANGELOG +
RELEASE_READINESS + worklog rows as the chronological union with the
parallel-session merge note — their r722/r723/r724 rows preserved
verbatim, their own sandbox timeline counted); the branch's latent
lint debt healed BEFORE landing (9 ruff + 4 mypy defects: the B008
singleton, the B023 loop-var binding, the dialect-class return type,
the row/match shadowing, the F401 __all__ truing, the import sort,
the collections.abc Iterator) — ruff + mypy CLEAN over all 397 files;
the absorbed battery verified live (153 passed + 1 skipped over the
web-parity probes + the AMR report/aware-sync/workspace-audit + the
viz paper style — the 11 mid-run failures root-caused to the
janitor-wiped node_modules and healed by the depstore nm_restore
hardlink drill; the root table-tools suite 10/10; the frontend
keyboard + Bacteriology suites 17/17); the branch DELETED via the API
after the tip-ancestor machine proof (git merge-base --is-ancestor —
every unique commit in main) + the deletion re-fetched (the remote
list = main only); the `docs/audits/BRANCH_RECONCILIATION.md`
deliverable (the full disposition table for every observed branch
name — the r704/r718/r719 receipts + this round's absorption + the
refused scipy proposal's standing evidence).

**THE RECOVERY (the standing sandbox fight, honestly recorded)**: the
pip cache purged (891 MB) to fit the root fe tree beside the 8G app
tree; the root node_modules landed (924 packages) then reaped by the
node_modules janitor mid-battery twice — healed by the depstore drill
(`scratch/shell/nm_restore.sh`, both stores at /home/z/.depstore
re-hardlinked); the git HEAD rollback between tool-call boundaries
caught twice (the r724-ship chain rebuilt cleanly through it — the
phase commits cherry-picked onto origin/main 94e4ac14 + the merge
redone with the identical resolution, the r723 quarantine snapshot
parked at the ghost/r724-snapshot ref, never pushed by design); the
full vitest battery + tsc re-run GREEN on the final ship tree.

**THE GATES**: ruff CLEAN + mypy CLEAN (src/pharmaml, 397 files — the
CI Lint lanes' exact scope); the absorbed battery 153+1; the skills +
routing batteries 6+9; the vitest battery 298 files / 2,073 tests
GREEN FOREGROUND 408.56s + tsc rc=0; the collection census 10,848
tests / 634 file-lines / 0 errors; the census walk 2,560 files /
750,199 lines. THE CARRIERS re-trued measurement-last: 10,828 ->
10,848 / 2,067 -> 2,073 / 2,545 -> 2,560 / 748,566 -> 750,199. The
same-version re-ship v1.2.296 landed (the r705 shape, all homes + the
offsite byte-identical, zero leaks). NO-RELEASE stands — v1.2.296, no
bump. The push's own CI rides its own terminal per the never-predict
rule — the next firing verifies. Windows GUI acceptance remains the
standing outstanding lane.

counter 518 -> 519 (the same commit as this row — the
ledger-agreement shape).
"""
    text = text.rstrip() + "\n" + row
    wl.write_text(text, encoding="utf-8")
    print("worklog R724 row applied")

    # ---- (5) the counter ---------------------------------------------------
    counter_path = REPO / "scratch/data/100runs-counter.json"
    counter = json.loads(counter_path.read_text(encoding="utf-8"))
    assert counter["runs_completed"] == 518, counter["runs_completed"]
    counter["runs_completed"] = 519
    counter["last_run"] = "2026-12-19"
    counter["last_run_note"] = (
        "round 724 = the 519th recorded run (the owner's interactive part29 "
        "four-phase continuation firing, 2026-12-19): the last four phases of "
        "the part29 ladder — Phase I scratch organized safely (the inventory "
        "manifest + the part28-deferred 14-twin consolidation + the README "
        "policy + the SCRATCH_INVENTORY deliverable), Phase J the eight "
        "pharmaml skill packs + the index + the validator + the router wiring "
        "+ the 6-case battery, Phase K the ARCHITECTURE_ROADMAP_AUDIT (8/9 "
        "verified with the named gaps stated honestly), Phase L the "
        "freebuff/followups-r706 absorption (the 6 unique commits carried "
        "into main, the lint debt healed, the battery verified live, the "
        "branch deleted after the tip-ancestor proof) + the "
        "BRANCH_RECONCILIATION deliverable; the gates green (ruff + mypy "
        "clean, the vitest battery 298/2,073 + tsc rc=0, the collection "
        "census 10,848/634/0); the carriers re-trued measurement-last "
        "(10,848 / 2,073 / 2,560 / 750,199); the same-version re-ship "
        "v1.2.296 the homes + the offsite byte-identical; the push rides the "
        "r724-ship chain (the quarantine snapshot parked local-only). "
        "NO-RELEASE stands — v1.2.296 no bump. The push's own CI rides its "
        "own terminal per the never-predict rule."
    )
    counter_path.write_text(json.dumps(counter, indent=2, ensure_ascii=False) + "\n",
                            encoding="utf-8")
    print("counter 518 -> 519")

    # ---- (6) the recon doc self-SHA truing ---------------------------------
    rec = REPO / "pharma-ml-toolkit/docs/audits/BRANCH_RECONCILIATION.md"
    text = rec.read_text(encoding="utf-8")
    if "29d65bb0" in text:
        text = text.replace(
            "merge commit `29d65bb0`",
            "merge commit `9c4ea0f2` (the ship-chain rebuild re-landed the "
            "identical resolution after the sandbox HEAD rollback; the "
            "original chain is parked at `ghost/r724-work`)",
        )
        text = text.replace(
            "merge commit 29d65bb0",
            "merge commit 9c4ea0f2",
        )
        rec.write_text(text, encoding="utf-8")
        print("BRANCH_RECONCILIATION self-SHA trued")
    return 0


if __name__ == "__main__":
    sys.exit(main())
