# Round 419 — part25 Phases 10 + 11 (two phases in one round): the active Tauri uninstaller's data choice, and the navigation/themes/suggested-values/resource-monitor completion (1.2.286 → 1.2.287)

The 212th recorded run. The standing checks at the open: **the pen-test
ride 47106354119 in_progress = NOT TESTED** (the fifth dispatch in a row
without conclusions); **CI at the r418 close-out HEAD `2a37eeec` green**
(run 47106596923 + the Push-on-main 47106595924); **v1.2.276 stands**
(no release/tag).

## 0. The fourth rollback + the recovery ritual (verbatim)

The sandbox rolled back between rounds again: the repo layer at
round-186 `2eb0ede`, the origin remote + `.credentials/` + the venv's
chem/GUI layer (rdkit/meeko/gemmi/selfies/shap/mordred/torch/PySide6)
+ the root dist-archive + the offsite all wiped; the frontend's
node_modules gone; the working tree survived at the r418 state. The
ritual ran verbatim: PAT re-spliced (93-char, masked, 600-mode +
askpass), origin re-added, fetch → `git reset origin/main` (mixed)
proved the tree **byte-identical at `2a37eeec`** (zero modified files
— only the 17 known untracked rollback zombies); the zombies
re-retired per their disciplines (the r304 playground pair + the r302
nested `.github/` swept; the r398 `scratch/ml-codes-extract/` mirror
g5-preflighted **SAFE** then deleted); `venv_repair.sh FOREGROUND`
(rdkit 2026.09.1 / torch 2.14.1+cpu / pyinstaller 6.22.3, pharmaml
1.2.287 editable); the frontend restored with `npm ci`; the daemon up.

## 1. Phase 10 — the active Tauri uninstaller (items 58-62) — PASS

**The audit (item 58)**: the production packaging is
`src-tauri/tauri.conf.json` — `bundle.targets = ["nsis", "msi"]`,
`installMode: currentUser`; the Inno Setup lane
(`packaging/windows/installer.iss` + `build_windows.ps1`) is the r368-
retired reference (its README now carries the retirement banner with
the pointer to the active path). The uninstaller contract was verified
against the **live tauri-v2.13.0 bundler template** (fetched + read,
never recalled): the MUI uninstall-confirm page's built-in
`Delete the application data` checkbox (default **UNCHECKED = keep**),
the `/DELETEAPPDATA` flag (silent consent + interactive pre-check),
and the stock purge of the BUNDLE-ID homes — which **misses
PharmaML's real data homes** (the audit's core find).

**The choice architecture (items 59-60)**, riding the built-in
machinery — never a parallel one: the checkbox is the default-keep
choice; the opt-in delete raises the exact-paths backup warning
(`MB_OKCANCEL|MB_DEFBUTTON2` — **Cancel is the default button**;
cancelling downgrades to keep; `/SD IDCANCEL` keeps silent runs
honest) listing the two PharmaML homes
(`%LOCALAPPDATA%\PharmaML Studio` + `%USERPROFILE%\.pharmaml`), the
two bundle-id/WebView2 homes and the HKCU entries; the purge
(`NSIS_HOOK_POSTUNINSTALL`) targets **exactly the two owned homes**
(the allow-list pinned) after the app files + the stock bundle-id
purge; **locked files are left on disk and named in the uninstall
log** (never force-killed, never `/REBOOTOK`); the
`%LOCALAPPDATA%\PharmaML Studio` install-home/data-home naming
collision (the smoke lane's sixth-dispatch discovery) documented —
keep-mode leaves the data residue in the formerly-install dir, the
delete-mode `RmDir /r` covers both halves.

**Upgrades (item 61)**: never run the uninstall section, plus the
`$UpdateMode <> 1` guard — and the MSI/NSIS parity table stated
honestly: both default keep; both preserve on upgrade; the opt-in
purge exists only in the NSIS flavor (**Tauri's WiX bundling supports
no installer hooks** — the constraint recorded, the MSI user's manual
path documented).

**The runner lane (item 62)**:
`.github/workflows/uninstaller-matrix.yml` builds the HEAD installers
through the release pipeline's recipe (the `cargo tauri build` there
is the .nsh **compile gate** — no NSIS compiler exists in the
authoring sandbox, the r418 `save_artifact` precedent) then runs the
seven legs on a clean `windows-2022`: **A** the keep-default (silent,
no flag — data kept, app files gone); **B** the opt-in purge
(`/DELETEAPPDATA` — the owned homes gone, the decoys + the
cross-user decoy intact); **C** the locked-file honesty (the locked
vault file survives, siblings purged, exit 0); **D** the GUI
keep/delete through the real dialogs (SendKeys-driven: the default
keep, the warning's Cancel downgrade, the warning's OK purge); **E**
the upgrade rule (published v1.2.276 → HEAD, data preserved, version
updated); **F** the MSI parity (silent install/uninstall, data kept
unconditionally); **G** the Unicode profile (a real `ÜnïcodeÜser`
local account + Unicode filenames — the purge resolves under the
Unicode profile; the primary user's data survives).

**The local gates**: `tools/validate_uninstaller_hooks.py` (the
structural gate — exactly the two macros, the allow-list purge, the
keep-default invariants, no HKLM/Exec//REBOOTOK, the locked-file
reporting; comment-stripped so the header's own rule-naming cannot
false-positive) + `tests/test_uninstaller_policy.py` (**10 tests**:
the purge paths cross-pinned to `persistence.APP_DIR_NAME` + the
workspace home, the tauri.conf wiring, the retired-Inno markers, the
policy tables, every workflow leg, the template-facts documentation).

## 2. Phase 11 — the GUI completion (items 63-68) — PASS

- **Item 63 (BackToTop)**: the reusable component mounted once in the
  App shell (every workflow scrolls the same document); the
  400 px threshold (prop-overridable), the native-button keyboard
  access, the reduced-motion instant scroll (matchMedia read at click
  time, never cached), the bottom-left placement clear of the floating
  panels, the passive listeners with cleanup — **10 tests**.
- **Item 64 (the tracked-SVG token audit)**: the four tracked SVGs
  audited — the brand mark + favicon verified token-pure
  (`#076f73` = `--primary`); the GitHub hero re-colored from its
  drifted mint palette to exact Mineral tokens (the full mapping table
  regenerated by the tool); the RDKit legend exempt as a program
  output (evidence never re-colored); **the ABSENCE of a tracked
  design-system reference recorded** (the authoritative canvas stays
  upload/-only — nothing guesses) — `tools/audit_tracked_svgs.py` +
  the regenerated `docs/QA/TRACKED_SVG_TOKEN_AUDIT.md`.
- **Item 65 (contrast + focus-visible)**: the WCAG 2.1 guard suite
  computed both themes' text pairs live from globals.css — one
  **genuine find**: the dark destructive `#d24952` measured **3.69:1
  on the dark card** (AA needs 4.5:1) and was adjusted to `#e56a71`
  (5.08:1 card / 5.53:1 page / 4.55:1 muted — passing on every dark
  surface; the canvas value recorded as provenance in the token
  comment). The global `:focus-visible` baseline added (the
  `outline: 2px solid var(--ring)` fallback that per-component rings
  override cleanly); the Okabe-Ito chart palette pinned in both themes
  + the CVD lane; the reduced-motion rule pinned — **11 tests** in
  `tests/test_design_system_guards.py`.
- **Item 66 (the text twin)**: `SuggestedTextValueInput` — the
  numeric twin's six requirements mirrored for text (dropdown
  suggestions + freeform + honest validation, the raw invalid text
  never discarded); the Generative stage 3 wired: the prior-name field
  (the lane conventions as suggestions; maxLength 64 stated in-code as
  a UI-only guard — the backend grep proved no constraint exists, so
  none was invented) + the objective-spec params (the registry's own
  examples as suggestions; the backend 422 stays the honest
  validation) — **14 tests**.
- **Items 67+68 (the Resource Monitor)**: the accessible progress
  meters (CPU/memory/swap/disk/process; `role="progressbar"` with
  `aria-valuenow`; **null = the honest dash, never a fabricated 0**),
  tabular numbers on every value, the last-update line (the receipt
  timestamp, deterministic UTC), the typographic scale formalized —
  and the drag/resize/keyboard/polling-preference/hidden-document-
  pause clauses preserved (the hidden-document pause newly pinned) —
  **+8 tests** (11 → 19).

## 3. The gates

The consolidated vitest **130 files / 902 passed rc=0** (the r418
baseline 127/870 + 3 files + 32 tests — exactly the three lanes'
new tests); `tsc --noEmit` 0 errors; ruff + mypy clean on every new
file (the EXE001 exec-bit sweep applied); the version-carrier
lockstep **19/19** after the bump (the version_info **spaced tuple**
caught in-round again — the r417 lesson, now twice-recorded); the
contract verified **unchanged** (204 paths / 156 schemas, live ==
committed — the app's OpenAPI version is a literal "1", so the
carrier bump does not ride it); the ten-chunk gate + the notebook
re-exec at 1.2.287 double-forked (their verdicts in §5).

## 4. The honest ledger

- The NSIS hook file is **structurally validated + cross-pinned
  locally but compiled only on the Windows runner** — the matrix
  lane's dispatch is the compile gate; until it runs green, the hooks
  are "authored, not yet compiled" (the r418 save_artifact precedent).
- The GUI legs (D) ride SendKeys UI automation on the runner — three
  keystroke sequences with generous waits; a desync fails loudly (the
  filesystem asserts), never silently passes.
- The runner's WebView2 is preinstalled (the offline bootstrap never
  fires there — as the smoke lane's honest scope already records).
- The dark destructive token changed (#d24952 → #e56a71) — a WCAG
  correction of a canvas-sampled value, recorded in the token comment.
- The audit tool's report is a generated doc; the tool + the guard
  suite are the source of truth.

## 5. The measured totals

- **The collection**: **8,487 backend tests over 551 collected files +
  937 src doctests = 9,424** (the +21 over the r418 pin = the
  uninstaller-policy suite 10 + the design-system guards 11).
- **The doctests**: rc=0 (all 937).
- **The component lane**: **902 vitest over 130 files rc=0** (the +32
  = BackToTop 10 + SuggestedTextValueInput 12 + the Stage-3
  integration 2 + the ResourceMonitor lanes 8).
- **The ten-chunk gate**: **rc=0 — every leg green** (the verdict from
  the CONCURRENT 2h-sync firing's independent re-run over this round's
  terminal tree: a-c/d-e/f-g/h-l/m-o/p/q-s/t-v/w-z/api all rc=0; the
  first run's two red legs — the notebook-freshness race + the
  root-node_modules zustand reap — both repaired in-round and
  re-verified: the freshness test green on the re-run after the
  notebook re-exec completed; the zustand resolution restored via the
  ancestor-level `~/node_modules` install after the sandbox
  reaper proved to delete the project-root node_modules contents
  within 10 s while leaving empty dirs — the r412 lesson sharpened).
- **The notebooks**: re-executed at 1.2.287, stripped, the variants
  guard green (both the round's run and the concurrent firing's run).
- **The web parity suite**: green (after the zustand repair; the
  suite execs the root web console's probes through bun).
- **The contract**: 204 paths / 156 schemas, live == committed (the
  app's OpenAPI version is a literal "1" — the carrier bump does not
  ride it; no re-export needed, no drift).

## 6. The ship

The carrier bump **1.2.286 → 1.2.287**; the shipped
`pharma-ml-toolkit-v1.2.287.zip` = **31,030,082 B** — six homes
byte-identical (the root dist-archive recreated after the
rollback wipe — the ship script's first pass caught the missing home
loudly, the MISMATCH repaired in-round). The offsite honestly at
**3 zips** (the ancient tracked 209/210 pair + the 287 — the
pre-rollback 13-zip history was lost with the sandbox rollback, and
this round's sweep consumed the rollback-resurrected old zips; nothing
is padded to pretend otherwise). The full sha256 of the shipped bytes
lives in the round's worklog + the counter — **outside this archive**,
per the self-reference rule (a sha claimed inside its own container
can never converge: writing the digest changes the bytes the digest
names; this doc therefore carries the size — which converges at fixed
width — and defers the digest). **The re-ship (the close-out's own
truthing)**: the firing's first ship (31,028,870 B, sha `251a7c49…`
in the worklog) rode the pre-§5/§6 tree — the docs it zipped were
older than the ones it committed seconds later — and its six published
copies were then deliberately removed by the CONCURRENT 2h-sync
firing's close-out (its own rebuild was first REFUSED by the builder's
overwrite guard against the stale 17:32Z artifact, the six copies were
removed as pre-terminal, its second attempt was stopped by the leak
gate on the results doc's home-absolute node_modules mention (the same
`~/node_modules` form this paragraph itself must use) — and its third built the
terminal-tree bytes above); the re-ship is the shipped bytes above, the
claims trued to the measurement (the walk re-verified 2,160 files /
670,370 lines at the same terminal). **NO
release/tag** (the part25 rule; **v1.2.276 stands**).
