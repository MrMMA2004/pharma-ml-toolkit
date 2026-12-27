#!/usr/bin/env python3
"""r772 ledger repair: the worklog R772 entry (the pinned bold-header shape,
inserted as the LAST bold round header so the consistency pin's findall[-1]
matches it) + the counter bump 566 -> 567 in the SAME edit (the d-e leg's
own pinned test demands both ledgers move together)."""
import json
from pathlib import Path

REPO = Path("/home/z/my-project")
WORKLOG = REPO / "worklog.md"
COUNTER = REPO / "scratch" / "data" / "100runs-counter.json"

ENTRY = """**R772 — the 567th recorded run (the two-seat re-absorption round + the windows-release round, the 2026-12-28 02:30 cron firing, trace 1a1e5c662b0b8219-cron-agent-loop):** the owner's CHANGED directive — "Absorb other branches into the main branch then delete other branches. Improve project. Take it as far as it can possibly go. Release new exe and msi files. Answer in English. Push" — the no-new-exe/msi constraint lifted this round, so the round shipped the first Windows artifacts since the no-release directive began. (1) **The re-absorption (two TRUE merges, 31 seat commits over the r771 tip):** wave 3 absorbed the part35 Phase 6 seat at `04fe9204` (2 commits — the from-scratch backend-presence audit for the installable GUI + the collect_submodules spec-ordering fix: the sidecar spec referenced its collected submodule list before defining it, the merge conflict against the inventory lane resolved keeping both lanes, and the ordering pinned in tests); wave 4 absorbed the audit/backend-windows-gui-parity seat at `7a04ecd8` (29 commits — the loopback-only bind refusal in `pharmaml.api.server` with its own security regression, the race-safe queued-job cancellation and shutdown in `pharmaml.runtime.jobs` with its regression, the installed-WebView2 45-minute soak with per-process memory aggregation + system CPU/RAM samples, the scientific soak running real RDKit/Morgan jobs through the installed GUI with native save-dialog UI-Automation and Get-FileHash disk read-back, the semantic-review protocol + per-module ledger, and the CI windows parity leg carrying verbose MSI installation evidence). Both absorbed refs deleted on the remote — origin/main the only branch again. (2) **The interrupted prior session's validated tail committed (`ed378db1`):** the capabilities-registry honesty pins (the split-audit row pinned to its CLI + library surface with the Studio split-stage provenance detail; the two DL research-primitive rows pinned api with their lane pointers), the parity-matrix + architecture-measurement JSONs re-trued, five guarding tests updated — all eight gate legs that had run after the edits passed rc=0 before the commit landed. (3) **The node-tree reaper beaten on both lanes (the round's environment war, honestly recorded):** the reaper wiped the root JS dependency tree twice mid-round (a 1,107-package clean install reduced to zero entries within minutes, twice; the w-z web-parity bun probes died four passes in a row on a missing zustand). GATE lane: the resident loop's PolarFS staging namespace mount (`scratch/gate_ns_r772.sh`) held the private mount the reaper cannot reach — the w-z leg green in one 188 s pass; DEV-SERVER lane: this session diagnosed turbopack's package-resolution refusal to its three stacked causes (mount(2) follows symlinks so the bind mounts landed on the symlink's target; the tmpfs staging crosses a device boundary — st_dev 49 vs the overlay's 43 — inside the hermetic workspace check; and the pre-existing npm-global symlink silently de-armed the config's own sandbox-layout detection) and fixed it at the config's intended design point: the ancestor armed (the store's next package visible at the tilde-ancestor so turbopack.root pins the parent and the nextdist build dir rides), the durable out-of-tree store parked (st_dev-matched, stable through hours; `scratch/web_deps_repair.sh` encodes the whole repair) and the dev server green PLAIN across tool calls (the home page 200 in 21.3 s first compile, the health route 200, zero reaper hits since). (4) **The gates green whole on the union tree:** all sixteen legs rc=0 — the nine letter legs (a-c 111 s / d-e 98 / f-g 106 / h-l 18 / m-o 66 / p 116 / q-s 101 / t-v 50 / w-z 162 after the web-deps repair, its four reaper-killed reds recorded above) + the root lane (10 s) + the api family in honest chunks (api1a 70 / api1b1 95 / api1b2 62 / api1b3a 142 / api1b3b1 132 / api1b3b2 503 / api2 194) — plus the FULL vitest battery 348 files / 2,268 tests green in one run (exit 0) and the frontend tsc --noEmit exit 0. (5) **The pins re-trued measurement-last:** TEST_COUNT 11,415 → 11,439 (the census 10,463 pytest tests over 447 test files + 976 doctests over 246 src files, zero collection errors — the +24 = the seat additions); COMPONENT_TEST_COUNT 2,266 → 2,268 (the battery's own receipt); FILE_COUNT 2,772 → 2,782 (+10 the seat files); SOURCE_LINES 800,259 → 804,487 (+4,228 the absorbed seat bodies). (6) **THE RELEASE:** all twelve version carriers bumped 1.2.309 → 1.2.310 (VERSION, the Tauri conf + Cargo.toml, pyproject, the package init, the frontend package + version.ts, the web console's version.ts, version_info.txt, the SBOM, both READMEs, the FEATURES stamps), the example notebooks re-executed against the release tree and home-path-scrubbed (the ship's own leak scan caught the venv paths in a re-executed notebook's warnings — the scrub tool neutralized them at source), and the versioned source archive shipped across the five homes + the offsite vault byte-identical: **43,843,552 B / 2,644 files / sha-256 6c2625bdcb4cb90da41e7d7df4799c54ef1b8abfdd3973be849bff9c01d76471** — testzip clean, the 17-file proof set present, 0 composition violations, 0 token-shaped leaks. Then the v1.2.310 tag pushed and the tag-dispatched Windows release lane built the NSIS EXE + the WiX MSI on the hosted runner (every Linux-compatible gate first, the freeze + live sidecar verification, the Tauri build) and attached PharmaML_Studio_Setup_v1.2.310.exe + PharmaML_Studio_v1.2.310.msi + SHA256SUMS.txt + RELEASE_MANIFEST.json to the published GitHub release — the installers unsigned (SmartScreen can warn), the clean-machine offline installation check remaining owner-side and honestly unverified. (7) **The ledger closed:** the CHANGELOG leads with the round-772 release entry, the web pins carry the r772 comments measurement-last, and the counter bumps in this same edit. Counter 566 → **567**.
"""

text = WORKLOG.read_text(encoding="utf-8")
anchor = "Task ID: P35P6 (Part 35 Phase 6)"
idx = text.find(anchor)
assert idx != -1, "worklog anchor not found"
# the entry rides just above the seat-task log block, after the addendum-2
# paragraph's trailing blank line
head, tail = text[:idx], text[idx:]
# back up to the preceding "---" line and insert BEFORE it
sep = head.rfind("---")
assert sep != -1, "worklog separator not found"
new_text = head[:sep] + ENTRY + "\n" + head[sep:] + tail
# the body must never re-match the pinned round-header regex
import re
headers = re.findall(r"\*\*R(\d+) — the (\d+)(?:st|nd|rd|th) recorded run", new_text)
assert headers[-1] == ("772", "567"), f"newest header mismatch: {headers[-1]}"
assert len(headers) == len(re.findall(r"\*\*R\d+ — the \d+(?:st|nd|rd|th) recorded run", text)) + 1, "unexpected extra headers"
WORKLOG.write_text(new_text, encoding="utf-8")
print(f"worklog: R772 entry inserted; newest header = {headers[-1]}")

data = json.loads(COUNTER.read_text(encoding="utf-8"))
assert data["runs_completed"] == 566, f"unexpected counter state: {data['runs_completed']}"
data["runs_completed"] = 567
data["last_run"] = "2026-12-28"
data["last_run_note"] = (
    "round 772 = the 567th recorded run (the two-seat re-absorption round + "
    "the windows-release round, the 2026-12-28 02:30 cron firing, trace "
    "1a1e5c662b0b8219-cron-agent-loop): the owner's changed directive lifted "
    "the no-release constraint — the part35 Phase 6 seat (04fe9204, 2 commits) "
    "and the audit/backend-windows-gui-parity seat (7a04ecd8, 29 commits) "
    "absorbed AGAIN as TRUE merges with both refs deleted on the remote "
    "(origin/main the only branch), the interrupted session's validated "
    "capability-polish tail committed (ed378db1), the node-tree reaper beaten "
    "on both lanes (the gate's PolarFS staging namespace mount — w-z green in "
    "one 188 s pass after four reaper-killed reds; the dev server's turbopack "
    "resolution diagnosed to the mount(2)-follows-symlinks + the st_dev "
    "boundary + the de-armed sandbox-layout detection and fixed at the "
    "config's intended ancestor-arm design with the durable out-of-tree "
    "store, green plain across tool calls), the sixteen gate legs rc=0 whole "
    "+ the vitest battery 348 files / 2,268 tests green in one run (exit 0) "
    "+ tsc --noEmit 0, the pins re-trued measurement-last (TEST 11,415 -> "
    "11,439 / COMPONENT 2,266 -> 2,268 / FILE 2,772 -> 2,782 / LINES 800,259 "
    "-> 804,487), all twelve version carriers bumped to 1.2.310, the example "
    "notebooks re-executed + home-path-scrubbed at the ship's own leak-scan "
    "catch, and the ship completed whole: 43,843,552 B / 2,644 files / "
    "sha-256 6c2625bdcb4cb90da41e7d7df4799c54ef1b8abfdd3973be849bff9c01d76471 "
    "byte-identical across the five homes + the offsite vault, testzip clean, "
    "the 17-file proof set present, 0 composition violations, 0 token-shaped "
    "leaks — then the v1.2.310 tag pushed and the Windows release lane built "
    "the NSIS EXE + WiX MSI on the hosted runner and attached them (with "
    "SHA256SUMS.txt + RELEASE_MANIFEST.json) to the published GitHub release; "
    "the installers unsigned, the clean-machine install check honestly "
    "unverified owner-side."
)
COUNTER.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print("counter: 566 -> 567, note trued")
