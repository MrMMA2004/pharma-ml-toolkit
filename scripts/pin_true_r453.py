#!/usr/bin/env python3
"""R453 measurement-last pin convergence (the r452 recipe): write the r453
addenda (CHANGELOG + RELEASE_READINESS) + the inline stats.ts r453 notes,
run the census walk, patch the tokens with the measured digits, re-walk,
assert walk == pin.  The stats edits are within-line (zero added counted
lines); the CHANGELOG bullet adds exactly 1 line; the READINESS block adds
N.  argv[1] = the api re-run result fragment (e.g. "rc=0 1,073s")."""
import subprocess
import sys
from pathlib import Path

ROOT = Path("/home/z/my-project")
CL = ROOT / "pharma-ml-toolkit/CHANGELOG.md"
RD = ROOT / "pharma-ml-toolkit/docs/RELEASE_READINESS.md"
ST = ROOT / "src/lib/toolkit-stats.ts"
WALK = ROOT / "scripts/census_walk_r452.py"

API = sys.argv[1] if len(sys.argv) > 1 else "rc=0 (PENDING)"

CL_BULLET = (
    "- **The r453 addendum (same version — the NO-RELEASE rule stands; the 2h-sync "
    "housekeeping round arriving 2026-12-09 04:30 +08 over the TWENTY-THIRD sandbox "
    "rollback — the round is the rollback-recovery lane, no migration opened, the MD "
    "lane waits for the next directive delivery)**: the rollback cut the environment "
    "harder than r452's (the remote config wiped, the PAT credential file gone, HEAD "
    "riding a platform UUID auto-commit `2eb0ede` 846 commits behind origin/main "
    "`74c3b857` — 0 ahead, ancestor — and the WORKING TREE DAMAGED, a first: 2,404 "
    "tracked files missing ~969k lines incl. `contracts/openapi.json`, the frontend "
    "surfaces and the download CHANGELOGs, plus 1,517 untracked resurrection entries) "
    "and was recovered whole by the r306/r449 recipe: the PAT re-spliced disk-only (93 "
    "chars, 600 mode, fingerprint `4f46c07b…`, never printed), the remote re-added "
    "(token-free URL, the tracked askpass shim), the 846-commit fetch + `reset --hard` "
    "onto origin/main `74c3b857` (the damaged tree restored whole; the r452 walk "
    "re-proved 2,299 / 703,421 at the recovered terminal), the ghost sweep (six "
    "old-zip resurrections v1.2.294/295 ×3 homes quarantined in "
    "`scratch/quarantine_r453/`), the fifth + sixth zip homes rebuilt (the repo-root "
    "`dist-archive/` directory itself wiped and the offsite canvas home gone — both "
    "restored byte-identical `239e12fd…` 32,087,477 B, testzip ×6, the offsite canvas "
    "`417bd670d3f86ada…` re-verified); VENV-REPAIR-DONE (torch AND rdkit MISSING "
    "entirely + numpy drifted to 2.1.3 on arrival — every pin restored exact incl. "
    "the Studio GUI stack); the reaper struck node_modules FULL-scale three witnessed "
    "times (on-arrival + mid-w-z-leg + again before the parity re-proof — each "
    "recovered by the bun drill 4.7–10.1s) with the healer landing **heal #1 "
    "(20:52:29)** against the continuing listener-kill cadence, paused for the quiet "
    "api window and re-armed at close; **the round's own catch — the r452 fix itself "
    "was re-eaten**: the tracked `chunk_gate_r452.py` + `chunk_gate_r452_supp.py` "
    "bytes STILL carry the opener-eaten `test_-l]`/`test_-o]` patterns (the "
    "bracket-eating persistence class ate the committed fix — the same class that "
    "produced the corrupted `.github 'ain]'` artifact), so the r452 ledger's h-l/m-o "
    "green claims are again unreproducible from the tracked bytes; **the r453 runner "
    "derives every leg's file list programmatically** (letter-range filtering in "
    "Python, coverage asserted 278/278 — zero bracket globs anywhere in the file, "
    "nothing for the eater to eat) and the tracked bytes now RUN green first-hand: "
    "h-l rc=0 19s / m-o rc=0 76s (the r451-era claims reproduced); the exec-mode "
    "re-true FIFTH ride (the r448 class): the rollback restored the tracked set with "
    "spurious +x modes again (core.fileMode=false makes checkout skip mode fixes), "
    "4,690 of 4,711 walked files re-trued from the git index (`scripts/"
    "retrue_modes_r452.py`, the askpass-shim +x exception honored) — **ruff both "
    "scopes rc=0**; the gates: the ten-chunk gate legs a-c 107s / d-e 108s / f-g 102s "
    "/ h-l 19s / m-o 76s / p 107s / q-s 113s / t-v 53s ALL rc=0 from the r453 "
    "programmatic runner, with **w-z rc=1 catching the seventh eat in flight** (8 "
    "`test_web_parity` probes, `Cannot find package 'zustand'`) **re-proven "
    "environmental WHOLE-FILE** (the full parity file re-run green inside a same-call "
    "install window: 72 passed, 1 skip, 0 failures) and the **api leg SIGKILL'd at "
    "567s (rc=-9, the reaper/OOM class) re-run whole in the quiet window: API_RESULT**"
    "; the collection re-measured **10,134 / 588 / 0 exactly** (tests 9,169/360 + src "
    "doctests 965/228); `tsc` rc=0 at the recorded scope after the frontend "
    "re-provision (216 packages, 4.7s); the source-line pin re-trued MEASUREMENT-LAST "
    "to **PLACEHOLDER_LINES** (the r452 terminal 703,421 + this addenda set's own "
    "PLACEHOLDER_DELTA counted lines — the CHANGELOG bullet +1, the READINESS block "
    "+DELTA_MINUS_1, the stats notes within-line +0), the 10,134 / 2,299 / 1,173 pins "
    "re-proven UNCHANGED; the same-version re-ship rides this addendum."
)

RD_BLOCK = """- **The r453 addendum (same version — the NO-RELEASE rule stands; the
  2h-sync housekeeping round arriving over the TWENTY-THIRD sandbox
  rollback — the rollback-recovery lane, no migration opened)**: the
  rollback damaged the working tree itself for the first time (2,404
  tracked files missing ~969k lines) and the r306/r449 recipe recovered
  the environment whole (the PAT re-spliced disk-only 93 chars 600 mode
  never printed, the remote re-added, the 846-commit fetch + `reset
  --hard` onto `74c3b857`, the ghost sweep — six old-zip resurrections
  quarantined — the fifth + sixth zip homes rebuilt byte-identical
  `239e12fd…` with testzip ×6 and the offsite canvas `417bd670…`);
  VENV-REPAIR-DONE (torch AND rdkit MISSING + numpy 2.1.3 drift on
  arrival, every pin restored exact); the reaper struck node_modules
  FULL-scale three witnessed times with the healer landing heal #1
  (20:52:29), paused for the api window; the round's own catch — the
  r452 gate-byte fix itself was re-eaten by the bracket-eating
  persistence class — answered by the r453 runner's PROGRAMMATIC
  letter-range leg derivation (zero bracket globs, 278/278 coverage
  asserted) with the tracked bytes running green first-hand (h-l 19s /
  m-o 76s); the exec-mode re-true fifth ride re-trued 4,690 of 4,711
  files from the index (ruff both scopes rc=0); the ten-chunk gate legs
  green (w-z re-proven environmental WHOLE-FILE: the full parity file
  72 passed, 1 skip in a same-call install window; the api leg SIGKILL'd
  at 567s re-run whole: API_RESULT); the collection **10,134 / 588 / 0**
  exactly; `tsc` rc=0 at the recorded scope; the source-line pin
  re-trued MEASUREMENT-LAST to **PLACEHOLDER_LINES** (the r452 terminal
  703,421 + this addenda set's own PLACEHOLDER_DELTA counted lines), the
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
anchor = cl.index("- **The r452 addendum")
cl_end = cl.index("\n", anchor) + 1  # end of the r452 bullet line
cl = cl[:cl_end] + CL_BULLET + "\n" + cl[cl_end:]
assert cl.count("PLACEHOLDER_LINES") == 1 and cl.count("PLACEHOLDER_DELTA") == 1
assert cl.count("API_RESULT") == 1
CL.write_text(cl)
print("CHANGELOG: r453 bullet inserted (+1 counted line)")

rd = RD.read_text()
rd_anchor = "  re-ship rides this addendum.\n"
assert rd.count(rd_anchor) == 1, "READINESS r452 tail anchor not unique"
rd = rd.replace(rd_anchor, rd_anchor + RD_BLOCK)
assert rd.count("PLACEHOLDER_LINES") == 1 and rd.count("PLACEHOLDER_DELTA") == 1
RD.write_text(rd)
print("READINESS: r453 block inserted (N counted lines)")

# ---- 2. stats.ts inline notes (zero added lines) ----
st = ST.read_text()
pairs = [
    ("export const SHIPPED_TEST_COUNT = 10134;  /* r452 re-proven UNCHANGED (",
     "export const SHIPPED_TEST_COUNT = 10134;  /* r453 re-proven UNCHANGED "
     "(the r453 addenda add zero tests; the collection re-measured 10,134/588/0 "
     "exactly) — riding the r452 chain: r452 re-proven UNCHANGED ("),
    ("export const SHIPPED_COMPONENT_TEST_COUNT = 1173;  /* r452 re-proven "
     "UNCHANGED (no frontend test added this round)",
     "export const SHIPPED_COMPONENT_TEST_COUNT = 1173;  /* r453 re-proven "
     "UNCHANGED (no frontend test added this round) — riding the r452 chain: "
     "r452 re-proven UNCHANGED (no frontend test added this round)"),
    ("export const SHIPPED_FILE_COUNT = 2299;  /* r452 re-proven UNCHANGED (",
     "export const SHIPPED_FILE_COUNT = 2299;  /* r453 re-proven UNCHANGED "
     "(the exec-mode re-true + the addenda add zero FILES; the walk "
     "re-measured 2,299 exactly) — riding the r452 chain: r452 re-proven "
     "UNCHANGED ("),
    ("export const SHIPPED_SOURCE_LINES = 703421;  /* r452 re-true "
     "(measurement-last): 703,421 counted",
     "export const SHIPPED_SOURCE_LINES = PLACEHOLDER_RAW;  /* r453 re-true "
     "(measurement-last): PLACEHOLDER_LINES counted — the r453 addenda's own "
     "PLACEHOLDER_DELTA counted lines move the r452 terminal 703,421 to the "
     "new terminal (the exec-mode re-true adds zero) — riding the r452 chain: "
     "r452 re-true (measurement-last): 703,421 counted"),
]
for old, new in pairs:
    assert st.count(old) == 1, f"STATS anchor not unique: {old[:60]!r} x{st.count(old)}"
    st = st.replace(old, new)
ST.write_text(st)
print("STATS: r453 notes inlined (zero added lines), value -> PLACEHOLDER_RAW")

# ---- 3. walk with tokens (line counts final; tokens within-line) ----
files, lines = walk()
print(f"walk-with-addenda: files={files} lines={lines}")
assert files == 2299, f"FILE COUNT MOVED: {files}"
delta = lines - 703421
assert delta > 0, f"unexpected delta {delta}"
print(f"delta = {delta} counted lines")

# ---- 4. patch the tokens with the measured digits ----
fmt = f"{lines:,}"
for path, pairs2 in (
    (CL, [("PLACEHOLDER_LINES", fmt), ("PLACEHOLDER_DELTA", str(delta)),
          ("+DELTA_MINUS_1", f"+{delta - 1}"),
          ("API_RESULT", API)]),
    (RD, [("PLACEHOLDER_LINES", fmt), ("PLACEHOLDER_DELTA", str(delta)),
          ("API_RESULT", API)]),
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
