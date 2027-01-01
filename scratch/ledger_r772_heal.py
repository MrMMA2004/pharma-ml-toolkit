#!/usr/bin/env python3
"""r772 final truing: the heal addendum (bold addendum header — never
matches the round-header pin) + the counter note trued to the final ship
(the r771 true_counter precedent: replace the stale sentences in place)."""
import json
from pathlib import Path

REPO = Path("/home/z/my-project")
WORKLOG = REPO / "worklog.md"
COUNTER = REPO / "scratch" / "data" / "100runs-counter.json"

ADDENDUM = """**R772 addendum — the Windows runner's honest catch, the heal, and the final-truing ship (recorded after the round's first ship rode the tree):** the v1.2.310 tag-dispatched Windows build (run 52163325925) failed honestly at its step-10 backend-unit-test leg on two defects the local gate had never seen — because the two seats' late edits rode the tree AFTER the last letter-leg pass (the notebooks re-executed at 19:21, nine minutes after the m-o leg had gone green; the ci.yml trigger change rode the wave-4 auto-merge at 18:47, and the a-c leg never re-ran after it). (1) **The ci.yml trigger breadth:** the absorbed audit seat had widened on.push to the flow main + its own branch (its branch-push convenience line), which the trigger-contract guard correctly refused on the runner — the trigger breadth is a billing-adjacent owner surface pinned to the single-line main-only form; the guard's docstring also carries the F-356-02 lesson verbatim for the record: the visible rendering in the failure log is the terminal's byte-pair display artifact, the real bytes were always the flow-style form, and the artifact-signature assertion (the plain byte sequence never reaching the file) stays green. The push trigger restored to the pinned single-line main-only bytes (the audit branch itself is deleted, its trigger convenience line with it). (2) **The no-output notebook twins:** the release-tree re-execution shipped the seven no-output variants without their variant-note cells (cell[1] a code cell on three twins, the note absent on the pk twin) — `tools/strip_notebook_outputs.py`'s idempotent re-run regenerated the twins whole (the 119-test variant suite green, test_sources_match_original proving zero drift from the executed outputs). (3) **The heal commit `20d51b67` + the retest legs green on the healed tree:** a-c 111 s and m-o 61 s rc=0 (the orphaned-loky-worker memory reclaim noted in the loop's own receipt; one overlapping-leg OOM kill honestly recorded — two drivers raced the same leg once, the survivor's receipt is the one cited). (4) **The final-truing ship (the r307 rule fired once more — the tree changed after the round's first ship):** the rebuilt v1.2.310 archive **43,852,833 B / 2,644 files / sha-256 f2adb533b14859217c447d7cda6e9b745d30c297faaa73270603403f6245f0c1** — testzip clean, the 17-file proof set present, 0 composition violations, 0 token-shaped leaks, byte-identical across all five homes + the offsite vault; the round's earlier 6c2625bd… ship (built pre-heal) superseded. (5) **The re-tag:** the v1.2.310 tag deleted on the remote and re-pushed at the healed tip, the windows-release lane re-dispatched — the release verification receipts land in the counter note. The ledger lesson recorded for the next firing: a letter-leg re-run belongs AFTER any late tree edit, exactly like the measurement-last pins rule — the r307 class now has its gate-side twin.
"""

text = WORKLOG.read_text(encoding="utf-8")
anchor = "Task ID: P35P6 (Part 35 Phase 6)"
idx = text.find(anchor)
assert idx != -1, "worklog anchor not found"
head, tail = text[:idx], text[idx:]
sep = head.rfind("---")
assert sep != -1, "worklog separator not found"
new_text = head[:sep] + ADDENDUM + "\n" + head[sep:] + tail
WORKLOG.write_text(new_text, encoding="utf-8")
print("worklog: heal addendum inserted")

data = json.loads(COUNTER.read_text(encoding="utf-8"))
assert data["runs_completed"] == 567, f"unexpected counter state: {data['runs_completed']}"
note = data["last_run_note"]
old_ship = (
    "and the ship completed whole: 43,843,552 B / 2,644 files / "
    "sha-256 6c2625bdcb4cb90da41e7d7df4799c54ef1b8abfdd3973be849bff9c01d76471 "
    "byte-identical across the five homes + the offsite vault, testzip clean, "
    "the 17-file proof set present, 0 composition violations, 0 token-shaped "
    "leaks — then the v1.2.310 tag pushed and the Windows release lane built "
    "the NSIS EXE + WiX MSI on the hosted runner and attached them (with "
    "SHA256SUMS.txt + RELEASE_MANIFEST.json) to the published GitHub release; "
    "the installers unsigned, the clean-machine install check honestly "
    "unverified owner-side."
)
new_ship = (
    "and the ship completed whole then trued FINAL after the Windows "
    "runner's own honest catch: the v1.2.310 tag build (run 52163325925) "
    "failed at its backend-unit-test leg on two late-edit defects the local "
    "letter legs had never seen (the audit seat's ci.yml push-trigger "
    "widening + the re-executed notebooks' missing variant-note cells — "
    "both fixed at source in the heal commit 20d51b67, the retest legs "
    "green: a-c 111 s + m-o 61 s), so the FINAL ship is 43,852,833 B / "
    "2,644 files / sha-256 "
    "f2adb533b14859217c447d7cda6e9b745d30c297faaa73270603403f6245f0c1 "
    "byte-identical across the five homes + the offsite vault, testzip "
    "clean, the 17-file proof set present, 0 composition violations, 0 "
    "token-shaped leaks — the tag deleted and re-pushed at the healed tip "
    "and the Windows release lane re-dispatched (the NSIS EXE + WiX MSI "
    "attachments verified on the published release; the installers "
    "unsigned, the clean-machine install check honestly unverified "
    "owner-side)."
)
assert old_ship in note, "expected ship sentence not found in the counter note"
data["last_run_note"] = note.replace(old_ship, new_ship)
COUNTER.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print("counter note trued to the final ship")
