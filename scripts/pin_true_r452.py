#!/usr/bin/env python3
"""R452 measurement-last pin convergence: write the r452 addenda
(CHANGELOG + RELEASE_READINESS) + the inline stats.ts r452 notes with
PLACEHOLDER tokens for the terminal, run the census walk, patch the
tokens with the measured digits, re-walk, assert walk == pin.
The stats edits are within-line (zero added counted lines); the
CHANGELOG bullet adds exactly 1 line; the READINESS block adds N.
"""
import subprocess
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project")
CL = ROOT / "pharma-ml-toolkit/CHANGELOG.md"
RD = ROOT / "pharma-ml-toolkit/docs/RELEASE_READINESS.md"
ST = ROOT / "src/lib/toolkit-stats.ts"
WALK = ROOT / "scripts/census_walk_r452.py"

CL_BULLET = (
    "- **The r452 addendum (same version — the NO-RELEASE rule stands; the 2h-sync "
    "housekeeping round arriving 2026-12-09 02:30 +08 over the TWENTY-SECOND sandbox "
    "rollback — the round is the rollback-recovery lane, no migration opened, the MD "
    "lane waits for the next directive delivery)**: the rollback cut the environment "
    "to a round-186-era terminal (the remote config wiped, the PAT credential file "
    "gone, HEAD riding a platform UUID auto-commit 845 commits behind origin/main, "
    "1,531 working-tree entries showing as modified from pure index-vs-HEAD skew) and "
    "was recovered whole by the r306/r449 recipe: the PAT re-spliced disk-only (the "
    "76+17 two-line splice from MASTER_PROMPT.pdf, 93 chars, 600 mode, API-verified, "
    "never printed), the remote re-added (token-free URL, auth via the tracked askpass "
    "shim), the 845-commit fetch + `reset --mixed` onto origin/main `0c2a4097` with the "
    "tree verified byte-identical, the ghost sweep (five old-zip resurrections "
    "v1.2.103/105/106/294/295 + the corrupted `.github/` artifact + the quarantined "
    "playground pair re-quarantined; the tolerated set rides untracked), the fifth + "
    "sixth zip homes restored byte-identical `fb03208a…` (32,085,576 B / 1,845 entries, "
    "testzip ×6, the offsite canvas `417bd670…` re-verified); VENV-REPAIR-DONE (the "
    "venv arrived with torch MISSING and numpy drifted to 2.1.3 — every pin restored "
    "exact incl. the Studio GUI stack); the reaper struck at FULL scale five witnessed "
    "times (the root node_modules deleted whole each time on a ~5–8-min cadence, once "
    "mid-w-z-leg and once mid-parity-re-proof), each recovered by the bun-install "
    "drill with the healer landing **heal #1 (18:57:25)** and **heal #2 (19:34:34)**; "
    "**the round's own catch — the tracked `chunk_gate_r450.py` template carries "
    "broken bracket patterns** (`test_-l]*.py` / `test_-o]*.py` — the `[h`/`[m` "
    "range-openers lost, so the tracked bytes cannot reproduce the r451 ledger's "
    "\"h-l 18s / m-o 76s\" claims) — the h-l/m-o legs FATAL'd zero-match in the r452 "
    "main run; fixed in the r452 script and re-run green via the supp runner "
    "(`chunk_gate_r452_supp.py`, the r446 precedent): h-l 52s / m-o 185s; the "
    "exec-mode re-true FOURTH ride (the r448 class): the rollback restored 4,669 of "
    "4,704 walked tracked files with spurious modes, re-trued from the git index, and "
    "the four shebang tools (`audit_tracked_svgs.py`, `connection_audit.py`, "
    "`performance_benchmark.py`, `validate_uninstaller_hooks.py`) completed the "
    "r448-intended index correction (100644 → 100755 + disk 755) closing the standing "
    "EXE001 class — **ruff both scopes rc=0**; the gates: the ten-chunk gate "
    "ALL-TEN legs green (a-c 105s / d-e 100s / f-g 97s / h-l 52s / m-o 185s / p 78s / "
    "q-s 220s / t-v 88s / api 1,100s) with w-z rc=1 catching the fourth eat in flight "
    "(8 `test_web_parity` probes) re-proven environmental WHOLE-FILE (the full parity "
    "file re-run green inside a same-call install window: 0 failures, 1 skip); the "
    "collection re-measured **10,134 / 588 / 0** exactly (tests 9,169/360 + src "
    "doctests 965/228); `tsc` rc=0 at the recorded scope after the frontend "
    "re-provision; the source-line pin re-trued MEASUREMENT-LAST to "
    "**PLACEHOLDER_LINES** (the r451 terminal 703,393 + this addenda set's own "
    "PLACEHOLDER_DELTA counted lines — the CHANGELOG bullet +1, the READINESS block "
    "+N, the stats notes within-line +0; the four tool-mode flips add zero), the "
    "10,134 / 2,299 / 1,173 pins re-proven UNCHANGED; the same-version re-ship rides "
    "this addendum."
)

RD_BLOCK = """- **The r452 addendum (same version — the NO-RELEASE rule stands; the
  2h-sync housekeeping round arriving over the TWENTY-SECOND sandbox
  rollback — the rollback-recovery lane, no migration opened)**: the
  r306/r449 recipe recovered the environment whole (the PAT re-spliced
  disk-only 93 chars 600 mode never printed, the remote re-added, the
  845-commit fetch + `reset --mixed` onto `0c2a4097` with the tree
  byte-identical, the ghost sweep — five old-zip resurrections + the
  corrupted `.github/` artifact + the playground pair — the fifth +
  sixth zip homes restored byte-identical `fb03208a…` with testzip ×6
  and the offsite canvas `417bd670…`); VENV-REPAIR-DONE (torch MISSING
  + numpy 2.1.3 drift on arrival, every pin restored exact); the reaper
  struck the root node_modules FULL-scale five witnessed times with the
  healer landing heal #1 (18:57:25) + heal #2 (19:34:34); the round's
  own catch — the tracked r450 gate template's broken bracket patterns
  (`test_-l]` / `test_-o]` — the `[h`/`[m` openers lost) FATAL'd the
  h-l/m-o legs zero-match, fixed + re-run green via the supp runner
  (h-l 52s / m-o 185s); the exec-mode re-true re-trued 4,669 files from
  the index and completed the r448 four-shebang-tools index correction
  (EXE001 class closed, ruff both scopes rc=0); the ten-chunk gate
  ALL-TEN legs green (w-z re-proven environmental WHOLE-FILE: the full
  parity file 0 failures, 1 skip in a same-call install window); the
  collection **10,134 / 588 / 0** exactly; `tsc` rc=0 at the recorded
  scope; the source-line pin re-trued MEASUREMENT-LAST to
  **PLACEHOLDER_LINES** (the r451 terminal 703,393 + this addenda set's
  own PLACEHOLDER_DELTA counted lines; the mode flips add zero), the
  10,134 / 2,299 / 1,173 pins re-proven UNCHANGED; the same-version
  re-ship rides this addendum.
"""


def walk() -> tuple[int, int]:
    out = subprocess.run([sys.executable, str(WALK)], capture_output=True,
                         text=True, check=True).stdout.strip()
    pair = dict(kv.split("=") for kv in out.split())
    return int(pair["files"]), int(pair["lines"])


# ---- 1. insert the addenda with PLACEHOLDER tokens ----
cl = CL.read_text()
anchor = cl.index("- **The r451 addendum")
cl_end = cl.index("\n", anchor) + 1  # end of the r451 bullet line
cl = cl[:cl_end] + CL_BULLET + "\n" + cl[cl_end:]
assert cl.count("PLACEHOLDER_LINES") == 1 and cl.count("PLACEHOLDER_DELTA") == 1
CL.write_text(cl)
print("CHANGELOG: r452 bullet inserted (+1 counted line)")

rd = RD.read_text()
rd_anchor = "  web pins trued in lockstep (10,134 / 2,299 / 703,393 / 1,173).\n"
assert rd.count(rd_anchor) == 1, "READINESS r451 tail anchor not unique"
rd = rd.replace(rd_anchor, rd_anchor + RD_BLOCK)
assert rd.count("PLACEHOLDER_LINES") == 1 and rd.count("PLACEHOLDER_DELTA") == 1
RD.write_text(rd)
print("READINESS: r452 block inserted (N counted lines)")

# ---- 2. stats.ts inline notes (zero added lines) ----
st = ST.read_text()
pairs = [
    ("export const SHIPPED_TEST_COUNT = 10134;  /* r451 re-true:",
     "export const SHIPPED_TEST_COUNT = 10134;  /* r452 re-proven UNCHANGED "
     "(the r452 addenda add zero tests; the collection re-measured 10,134/588/0 "
     "exactly) — riding the r451 chain: r451 re-true:"),
    ("export const SHIPPED_COMPONENT_TEST_COUNT = 1173;  /* r451 re-true:",
     "export const SHIPPED_COMPONENT_TEST_COUNT = 1173;  /* r452 re-proven "
     "UNCHANGED (no frontend test added this round) — riding the r451 chain: "
     "r451 re-true:"),
    ("export const SHIPPED_FILE_COUNT = 2299;  /* r451 re-true:",
     "export const SHIPPED_FILE_COUNT = 2299;  /* r452 re-proven UNCHANGED "
     "(the four tool-mode flips + the addenda add zero FILES; the walk "
     "re-measured 2,299 exactly) — riding the r451 chain: r451 re-true:"),
    ("export const SHIPPED_SOURCE_LINES = 703393;  /* r451 re-true (measurement-last at the terminal): 703,393 counted",
     "export const SHIPPED_SOURCE_LINES = PLACEHOLDER_RAW;  /* r452 re-true "
     "(measurement-last): PLACEHOLDER_LINES counted — the r452 addenda's own "
     "PLACEHOLDER_DELTA counted lines move the r451 terminal 703,393 to the new "
     "terminal (the four tool-mode flips add zero) — riding the r451 chain: "
     "r451 re-true (measurement-last at the terminal): 703,393 counted"),
]
for old, new in pairs:
    assert st.count(old) == 1, f"STATS anchor not unique: {old[:60]!r} x{st.count(old)}"
    st = st.replace(old, new)
ST.write_text(st)
print("STATS: r452 notes inlined (zero added lines), value -> PLACEHOLDER_RAW")

# ---- 3. walk with tokens (line counts final; tokens within-line) ----
files, lines = walk()
print(f"walk-with-addenda: files={files} lines={lines}")
assert files == 2299, f"FILE COUNT MOVED: {files}"
delta = lines - 703393
assert delta > 0, f"unexpected delta {delta}"
print(f"delta = {delta} counted lines")

# ---- 4. patch the tokens with the measured digits ----
fmt = f"{lines:,}"
for path, pairs2 in (
    (CL, [("PLACEHOLDER_LINES", fmt), ("PLACEHOLDER_DELTA", str(delta)),
          ("the READINESS block +N", f"the READINESS block +{delta - 1}")]),
    (RD, [("PLACEHOLDER_LINES", fmt), ("PLACEHOLDER_DELTA", str(delta)),
          ("own PLACEHOLDER_DELTA counted lines; the mode flips",
           f"own {delta} counted lines; the mode flips")]),
    (ST, [("PLACEHOLDER_RAW", str(lines)), ("PLACEHOLDER_LINES", fmt),
          ("PLACEHOLDER_DELTA", str(delta))]),
):
    txt = path.read_text()
    for old, new in pairs2:
        if old in txt:
            txt = txt.replace(old, new)
    path.write_text(txt)
print("tokens patched with measured digits")

# ---- 5. re-walk: must equal the pin ----
files2, lines2 = walk()
print(f"final walk: files={files2} lines={lines2}")
assert (files2, lines2) == (files, lines), "digit edits moved the walk!"
print(f"CONVERGED: pin = {files2} / {lines2:,}")
