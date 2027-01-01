#!/usr/bin/env python3
"""r717 — the owner's part29 Phase B seat (the 512th recorded run).

The interactive continuation directive ("Continue MASTER_PROMPT part29 —
not the housekeeping — all requests approved; use GitHub actions if needed;
push") on the seventeenth-rollback recovery (the lightest shape yet: the PAT
credential, the venv and both node_modules trees survived whole). Phase B
(ML execution) executed: the live route-layer reproduction, two backend
fixes + two frontend fixes failing-test-first, the ML_FAILURE_ANALYSIS.md
deliverable, the gates, the same-version re-ship, the carrier truing.
This updater writes the worklog R717 entry + counter 511 -> 512.
"""
import json
from pathlib import Path

ROOT = Path("/home/z/my-project")
COUNTER = ROOT / "scratch" / "100runs-counter.json"
WORKLOG = ROOT / "worklog.md"

ENTRY = """
**R717 — the 512th recorded run** (the owner's interactive part29 Phase B seat, 2026-12-18 — the seventeenth-rollback recovery, the lightest shape yet).

**THE ROLLBACK SHAPE — nothing repaired, everything survived**: HEAD parked at the LOCAL snapshot ghost `e4916243` (a fresh UUID-named child of `origin/main` = `6d01d8ad` the r716 close, tree = the r716 close minus three disk files; verified credential-free via ls-tree — no credential blob ever entered its tree), the remote config INTACT, **scratch/.pat_credential SURVIVED 600-mode** (hash prefix 4f46c07b6879 MATCH vs upload/GitHub_token.txt, never printed), the askpass wrapper survived, the venv SURVIVED at the exact pins (numpy 1.26.4 / torch 2.14.1+cpu / matplotlib 3.10.9 / pharmaml 1.2.296 / fastapi 0.166.0, PySide6 OK pyqtgraph 0.13.7 — zero repair owed), BOTH node_modules trees survived (root 537 / frontend 151), the offsite SURVIVED, the dev server alive at 200 with dev.log clean. THE SYNC: fetch clean (origin/main = 6d01d8ad, nothing new), the disk ledger verified byte-identical, `reset --hard` onto origin/main (the ghost discarded — its tree carried only the three-file deletion), and the three rollback-dropped disk files RESTORED from the ghost blobs and secret-scanned CLEAN (scripts/pat_recover_r333.py + scripts/recover_pat_r308.py — the KEEP_EVIDENCE pair cited by REPOSITORY_FILE_INVENTORY.md keep-rows, hash-identical to the ghost blobs; scratch/r716_browser_download.png the prior session's evidence). ZERO arena/* refs.

**PART29 PHASE B — ML EXECUTION (the §3 checklist verified live + four defects fixed)**: the live route-layer reproduction ran first (`scratch/p29_phaseb_e2e_r717.py`, the exact /api/v1 routes MLPage.tsx calls): classification JOB-mode (poll -> COMPLETED, cv_mean 1.0, the parallelism advisory requested/executed) + regression SYNC + registry listing + reload view + predict rows AND dataset lanes + the four split strategies (random/stratified/scaffold/group — shared_groups EMPTY at every carve, the model's n_train_rows == the carved train side) + the typed error table (unknown model 422 naming the registry, unknown dataset 404, negative-features 422 the count contract, cv>rows 422, the loader's honest "Dropping N rows with missing target") + the explicit n_jobs=-1 resolved memory-aware (requested -1 -> executed 2) and reported + the rare-class degenerate-folds contract (HTTP 200, fold scores [0.63, 0.82, 0.76, None, None], cv_mean NaN — explicit, no crash, no fabricated number). The checklist verification against source: the loader excludes non-numeric columns from X (target never in X), the split carves BEFORE the fit through the shared ml/splits engine, the impute+scale+one-hot Pipeline wraps the estimator so preprocessing is fitted INSIDE each CV fold, _select_scorer's roc_auc_ovo with the balanced_accuracy fallback, the ONE shared n_jobs policy (ml.parallelism) riding the route, train_model AND the estimator-internal parameter, the threadpoolctl native budget, the worker-death translation to typed ModelError with memory forensics, the JobManager a ThreadPoolExecutor (no spawn boundary; loky only under n_jobs>1), progress real (10% "preparing features" + the WS/REST-reconciled card), every transition persisted to SQLite. The frontend trace (subagent-verified, file:line evidence): mode "job" hardcoded in handleTrain, the WS-overlay + 1.5s-poll tracker, the REST-authoritative result relay, the predict lane always dataset-mode — and four DEFECT CANDIDATES of which four were dispositioned: two FIXED this round, one Deferred (TrackedJob.lastError never rendered — needs its own transient-vs-frozen UX decision), one mitigated-by-the-backend-fix (the model×dataset mix path — the typed predict contract now names both sides).

**THE FIXES (failing test first, part29 §0.2)**: (1) BACKEND — the mid-fit cooperative cancel was SILENTLY DISCARDED: a cancel acknowledged during a 38s grid fit saw the record flip CANCELLATION_REQUESTED -> COMPLETED with the model registered anyway (the flag was observed only at body entry; the `except CancelledJob` design intent had no wiring at the fit-end boundary). Fixed: the cooperative check at the fit-end stage boundary in `_ml_train_body` (routes/ml.py) — the run ends CANCELLED, NOTHING registered, the run record says "Cancelled after the fit stage; the trained model was not registered.", the honest mid-fold-interruption limit documented. (2) BACKEND — the predict rows-column contract: extra/missing columns surfaced sklearn's raw feature-name mismatch (which never states the expected set); fixed with the typed 422 naming BOTH sides (the trained feature list + the extra/missing lists) and the frame reindexed onto the trained column order (dict key order stops being part of the contract). Both pinned by `tests/api/test_ml_cancel_and_predict_contract.py` (4 tests, RED pre-fix / GREEN post-fix — the cancel test asserted CANCELLED against a real COMPLETED, the extra-columns test demanded the expected-set naming, the key-order test demanded 200 against the raw order-422). (3) FRONTEND — the ML job card's chrome hardcoded English ("Tracking job…", "Cancel", "% · ", "queued") while the Datasets twin card rides the localized t.datasetsImport keys present in BOTH dictionaries; fixed to the same keys + fmt2 (dictionaries untouched — parity green). (4) FRONTEND — a failed cancel click died as an UNHANDLED REJECTION (useJob.cancel uncaught; the 409 race shape); fixed: surfaced through the card's existing error-banner lane. Both frontend fixes pinned by the new MLTrain.i18n card-contract case (the harness gained a lazy-delegating cancel mock — the pre-fix harness returned undefined, which the new .catch exposed as a TypeError, fixed in the same commit).

**THE GATES**: the ten-chunk gate ALL TEN LEGS GREEN rc=0 x10 run FOREGROUND (a-c 64 files/111s, d-e 35/102s, f-g 78/99s, h-l 15/19s, m-o 19/73s, p 22/93s, q-s 44/115s, t-v 16/53s, w-z 7/177s + bun install rc=0) — the api leg OUTGREW the 600s tool window this round (the r716 590s + the 4 new tests ≈ 640s: the first solo attempt was killed by the window at 600s with no rc, the orphan loky workers swept) and re-ran as TWO foreground parts (`scratch/chunk_gate_r717_api.py`): api1 58 files/529s rc=0 + api2 29 files/129s rc=0 — the split recorded honestly, the foreground discipline kept; the dev server stopped for the heavy legs and re-forked at close. The vitest battery GREEN FOREGROUND 294 files / 2,042 tests / 384s (scratch/r717_vitest_fg.txt) + the registry 33 (pharmaml.ml.models.MODEL_REGISTRY) + frontend tsc --noEmit rc=0 + the targeted sweeps (the ML api family 71 green + the adjacent API suites 321 green + the ML feature suite 66 files/347 tests green + the MLTrain.i18n suite 7 green).

**THE ZIP RITUAL**: the same-version re-ship OWED (the Phase B code + docs delta) and landed (`scripts/build_zip_r717.py`): fresh 2,087 entries / 1,876 files / 34,227,753 B, testzip OK, sha-256 fa411a218b9aedae, the six homes + the offsite byte-identical, proof files zero missing (the r709/r710 proofs + the Phase B deliverables), composition violations zero, token-shape leaks zero — the two "stray" flags are the owner's upload-inbox zips again (Design System part2.zip + the Persian-named project zip — the inbox's own content, dispositioned honestly, not ship residue).

**THE CARRIERS (measurement-last, this round's own measurements)**: the pytest collection census 10,789 tests / 626 files / 0 errors = the SHIPPED_TEST_COUNT pin EXACT (+4 = the Phase B contract suite); the vitest 2,042 = the component carrier EXACT (+1); the tracked census walk 2,532 files / 746,091 lines -> SHIPPED_FILE_COUNT 2,530 -> 2,532 (+2 = docs/audits/ML_FAILURE_ANALYSIS.md + tests/api/test_ml_cancel_and_predict_contract.py) and SHIPPED_SOURCE_LINES 745,667 -> 746,091 (+424 = the two new files + the two backend fixes + the two frontend fixes + the test delta); the web pins trued in src/lib/toolkit-stats.ts in the same close. NO-RELEASE stands — v1.2.296, no bump.

**THE LEDGER + SOURCES**: the counter 511 -> 512 (the note carries the whole window); the r717 evidence set committed (scratch/r717_gate_*.txt x9 + scratch/r717_gate_api1.txt + scratch/r717_gate_api2.txt + scratch/r717_vitest_fg.txt + scratch/p29_phaseb_e2e_r717.py + scratch/p29_phaseb_e2e_r717.txt) beside the round's scripts (scratch/chunk_gate_r717.py + scratch/chunk_gate_r717_api.py + scripts/build_zip_r717.py + scripts/update_counter_r717.py); the ledger guard (test_documentation_consistency.py::TestLedgerAgreement) re-proven green at close; the dev server re-forked 200 at close.

**NOT DONE / HONEST LEDGER**: the api leg's first solo attempt died to the 600s tool window (recorded — no hidden retry; the split re-run is the verdict's carrier); Phase B's Windows GUI acceptance (the part29 §3 items 1-8 against the real Desktop Studio) stays the owner's physical-machine lane — the audit records it as Not Verifiable in Current Environment; the TrackedJob.lastError surfacing is Deferred (queued follow-up with its own UX decision); the standing BLOCKED_EXTERNAL set unchanged (signing, GPU/CUDA, Figma, the owner physical-machine install, the Prisma 7 audit-branch decision — the owner's lanes, never predicted); Phase C (Export) is the next part29 phase in the standing sequence.

counter 511 -> 512.
"""

wl = WORKLOG.read_text(encoding="utf-8")
if "R717 — the 512th recorded run" not in wl:
    if not wl.endswith("\n"):
        wl += "\n"
    wl += "\n" + ENTRY
    WORKLOG.write_text(wl, encoding="utf-8")
    print("worklog R717 entry appended")
else:
    print("worklog R717 entry already present")

NOTE = (
    "round 717 = the 512th recorded run (the interactive part29 Phase B seat at "
    "the owner's directive, 2026-12-18 — the seventeenth-rollback recovery, the "
    "lightest shape yet: the PAT + the venv + both node_modules + the offsite "
    "SURVIVED, zero repair owed; HEAD parked at the local snapshot ghost "
    "e4916243, a credential-free child of origin/main = 6d01d8ad the r716 close, "
    "reset onto it, the three rollback-dropped disk files restored from the "
    "ghost blobs and secret-scanned CLEAN — the KEEP_EVIDENCE pair + the "
    "evidence png): PART29 PHASE B EXECUTED — the live route-layer reproduction "
    "(scratch/p29_phaseb_e2e_r717.py: the classification job lane with "
    "polling + metrics + the parallelism advisory, the regression sync lane, "
    "the registry reload + predict rows/dataset lanes, the four split "
    "strategies with shared_groups EMPTY, the typed error table, the explicit "
    "n_jobs=-1 resolved -1 -> 2 and reported, the rare-class degenerate-folds "
    "NaN contract) + the §3 checklist verified against source with file:line "
    "evidence + the frontend call-chain trace; FOUR DEFECTS FIXED failing-test-"
    "first: (1) the mid-fit cooperative cancel SILENTLY DISCARDED pre-fix (the "
    "record flipped CANCELLATION_REQUESTED -> COMPLETED with the model "
    "registered) -> the fit-end stage-boundary check lands (CANCELLED, nothing "
    "registered, the honest mid-fold limit documented); (2) the predict "
    "rows-column contract (typed 422 naming BOTH sides, dict key order out of "
    "the contract) — pinned by tests/api/test_ml_cancel_and_predict_contract.py "
    "x4 RED pre-fix / GREEN post-fix; (3) the ML job card's hardcoded English "
    "chrome -> the localized datasetsImport keys the Datasets twin uses; (4) "
    "the failed cancel click's unhandled rejection -> the card's error-banner "
    "lane — both pinned by the new MLTrain.i18n card-contract case (the "
    "lazy-delegating cancel mock); the deliverable docs/audits/"
    "ML_FAILURE_ANALYSIS.md + the CHANGELOG r717 + RELEASE_READINESS R717 "
    "addenda; THE GATES: the ten-chunk gate ALL TEN LEGS GREEN rc=0 x10 "
    "foreground (a-c 64/111s, d-e 35/102s, f-g 78/99s, h-l 15/19s, m-o 19/73s, "
    "p 22/93s, q-s 44/115s, t-v 16/53s, w-z 7/177s + bun install; the api leg "
    "OUTGREW the 600s tool window — first solo attempt killed at the window "
    "with no rc, orphan loky swept — re-ran as TWO foreground parts api1 "
    "58/529s + api2 29/129s both rc=0, the split recorded honestly); the "
    "vitest battery GREEN FOREGROUND 294 files / 2,042 tests / 384s + the "
    "registry 33 + tsc rc=0; THE ZIP RITUAL: the same-version re-ship landed "
    "(scripts/build_zip_r717.py — fresh 2,087 entries / 1,876 files / "
    "34,227,753 B, testzip OK, sha-256 fa411a218b9aedae, the six homes + the "
    "offsite byte-identical, zero leaks, the two stray flags = the owner's "
    "upload-inbox zips dispositioned honestly); THE CARRIERS re-trued "
    "measurement-last: SHIPPED_TEST_COUNT 10,785 -> 10,789 (+4) / the "
    "component carrier 2,041 -> 2,042 (+1) / SHIPPED_FILE_COUNT 2,530 -> "
    "2,532 (+2) / SHIPPED_SOURCE_LINES 745,667 -> 746,091 (the census walk), "
    "the web pins trued in the same close; NO-RELEASE stands — v1.2.296, no "
    "bump; Phase C (Export) is the next part29 phase in the standing sequence"
)

data = json.loads(COUNTER.read_text(encoding="utf-8"))
assert data["runs_completed"] == 511, f"unexpected counter state {data['runs_completed']}"
data["runs_completed"] = 512
data["last_run"] = "2026-12-18"
data["last_run_note"] = NOTE
COUNTER.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n",
                   encoding="utf-8")
print("counter 511 -> 512")
