# The Uninstaller Data Policy (part25 Phase 10)

The data-deletion choice in the production Windows packaging: what the
uninstaller deletes, what it never deletes, and how the choice is made.
Authored round 419 (the 212th recorded run); the audit base is the
tauri-v2.13.0 bundler template (tag `tauri-v2.13.0`,
`crates/tauri-bundler/src/bundle/windows/nsis/installer.nsi` +
`includes/pages/uninstall-confirm.nsh` + `languages/English.nsh`),
verified against the live sources, not recalled from memory.

## 1. The production packaging map (item 58)

| Surface | Path | Status |
| --- | --- | --- |
| Production installer (NSIS) | `src-tauri/tauri.conf.json` → `bundle.targets = ["nsis", "msi"]`, `bundle.windows.nsis.installMode = "currentUser"` | **Active** — the per-user Setup EXE |
| Production installer (MSI) | `bundle.windows.wix.language = ["en-US"]` | **Active** — the WiX MSI |
| Uninstaller data hooks | `packaging/windows/nsis/uninstaller-hooks.nsh`, wired via `bundle.windows.nsis.installerHooks` | **This phase** — the data-choice layer |
| Old reference (Inno Setup) | `packaging/windows/installer.iss` + `build_windows.ps1` | **Retired** (r368 / part19 Phase 2): the part9-era legacy builder for the retired PySide6 GUI; kept for archival/reproducibility only, NOT part of any supported release workflow |

The Inno Setup path's own uninstaller already implemented the
user-data-safe rule ("explicit opt-in question only" — its README line);
this phase carries the same rule into the ACTIVE Tauri packaging.

## 2. The data inventory — what "PharmaML data" is

The app's own stores and nothing else (each path cross-pinned by
`tests/test_uninstaller_policy.py` against the resolving source code):

| Home | Resolving code | Contents |
| --- | --- | --- |
| `%LOCALAPPDATA%\PharmaML Studio` | `src/pharmaml/api/persistence.py` `default_data_dir()` (`APP_DIR_NAME`), overridable by `PHARMAML_STUDIO_DATA` | The SQLite store (datasets, runs, artifacts, audit) + the file vault |
| `%USERPROFILE%\.pharmaml` | `src/pharmaml/studio/workspace.py`, `runs.py`, `src/pharmaml/utils/checkpoints.py` | `studio-workspace.json`, `studio-runs/`, `checkpoints/` |
| `%APPDATA%\com.pharmaml.studio` + `%LOCALAPPDATA%\com.pharmaml.studio` | The Tauri/WebView2 bundle-id homes | The WebView2 profile (browser caches — not scientific data) |
| `HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\PharmaML Studio` + the manufacturer keys | The Tauri NSIS template's own | The Windows uninstall entries |

The `$PHARMAML_STUDIO_DATA` / `$PHARML_STUDIO_WORKSPACE` environment
overrides are **not** knowable to the uninstaller: the purge covers the
DEFAULT homes only, and the policy doc + the warning dialog say so —
an overridden location is the user's own responsibility.

**The naming collision** (the smoke lane's sixth-dispatch discovery,
kept true here): with `installMode: currentUser` the NSIS install home
is also `%LOCALAPPDATA%\PharmaML Studio` — the APP files
(`pharmaml-studio.exe`, `backend/`, `uninstall.exe`) and the DATA
(`studio.db`, `files/`) live in ONE directory. Consequences, honestly
drawn: a keep-mode uninstall leaves the data files in the (formerly)
install directory (the documented retention residue); the delete-mode
purge removes the whole directory after the app files are gone — the
same `RmDir /r` covers both halves.

## 3. The choice architecture (items 59-60)

The layer rides the Tauri-built-in machinery — never a parallel one:

1. **The checkbox** — the MUI uninstall-confirm page carries the
   bundler's own `Delete the application data` checkbox
   (`uninstall-confirm.nsh`; label from `$(deleteAppData)`). It ships
   **UNCHECKED** — *Keep my data is the default*. The stock label
   cannot be reworded from a hook (a `LangString` redefinition is an
   NSIS compile error); the precise wording lives in the warning
   dialog instead.
2. **The command-line flag** — `/DELETEAPPDATA` (parsed by the template
   in `un.onInit`): the documented consent for silent/passive runs and
   the interactive pre-check for the checkbox.
3. **The backup warning** (`NSIS_HOOK_PREUNINSTALL`, interactive runs
   only): choosing delete raises `MB_OKCANCEL|MB_ICONEXCLAMATION|
   MB_DEFBUTTON2` listing the **exact** directories + registry paths
   (the two PharmaML homes, the two bundle-id homes, the HKCU
   entries), with the backup warning. **Cancel is the default button**
   — the destructive action is never the default — and cancelling
   downgrades the run to keep. `/SD IDCANCEL` keeps silent runs honest
   even if the `${IfNot} ${Silent}` bypass were ever removed.
4. **The purge** (`NSIS_HOOK_POSTUNINSTALL`): the two PharmaML-owned
   homes only, after the app files and the stock bundle-id purge. The
   guards mirror the stock purge: `$DeleteAppDataCheckboxState = 1`
   AND `$UpdateMode <> 1`.
5. **Locked files are honest**: `RmDir /r` leaves in-use files on
   disk; the hook detects the leftovers (`${FileExists}`) and names
   them in the uninstall log. Never force-killed (no process
   execution in the hooks), never reboot-scheduled (no `/REBOOTOK`),
   never a failed uninstall.
6. **Only PharmaML-owned paths**: the purge allow-list is exactly the
   two homes (pinned by `tools/validate_uninstaller_hooks.py`);
   parent folders, sibling applications, other users' profiles and
   HKLM are never touched.

## 4. Upgrades (item 61)

An in-place upgrade (running the new Setup EXE over an existing
installation) never runs the uninstall section, and the purge's own
`$UpdateMode <> 1` guard covers the maintenance-mode `/UPDATE` path
besides. The upgrade lane of the runner matrix (§6, leg E) verifies it
live: install → seed data → upgrade → data intact.

## 5. MSI/NSIS parity (item 61) — the honest constraint

Tauri's WiX bundling supports **no installer hooks** (the
`installerHooks` key exists only under `bundle.windows.nsis`), so the
MSI uninstaller cannot carry the checkbox, the warning, or the purge.
The parity statement, honestly drawn:

| Behavior | NSIS EXE | WiX MSI |
| --- | --- | --- |
| Uninstall default | **Keep data** (checkbox unchecked) | **Keep data** (unconditionally) |
| Upgrade | Data preserved | Data preserved |
| Opt-in data deletion | The checkbox + `/DELETEAPPDATA` + the warning dialog | **Not offered** — the documented manual path (§2's two folders, removable by hand after uninstall) |

Both flavors behave identically on the default and the upgrade axes;
the opt-in axis exists only where the bundler makes it possible. MSI
users who want the purge use the manual path — this table, not a
pretense, is the contract. Leg F of the runner matrix pins the MSI
default-keep live.

## 6. The clean-runner verification lane (item 62)

`.github/workflows/uninstaller-matrix.yml` (dispatched) builds the
HEAD installers through the same recipe as the release pipeline, then
exercises the matrix on a clean `windows-2022` runner:

| Leg | Scenario | Asserts |
| --- | --- | --- |
| A | Silent install → seed data → silent uninstall (no flag) | Owned homes **intact**; app files gone; decoys intact |
| B | Silent install → seed → `uninstall.exe /S /DELETEAPPDATA` | Owned homes **purged**; non-owned siblings + parent folders intact; the other user's PharmaML home intact (no cross-user deletion) |
| C | Locked file held open during the purge | Locked file + its folder remain; unlocked siblings purged; uninstaller exit 0 |
| D | GUI runs (UI automation): default keep; warning cancelled; warning confirmed | Keep-default verified through the real dialog flow; cancel downgrades to keep; OK purges |
| E | Upgrade: published v1.2.276 → HEAD build | Data preserved across the in-place upgrade; version updated |
| F | MSI parity: silent install → seed → silent uninstall | Data **kept** (the §5 table, live) |
| G | Unicode user profile (`Ünïcode Üser` local account) + Unicode filenames | The purge resolves + removes the per-user homes under a Unicode profile; the primary user's data survives (cross-user again) |

What the lane is NOT (the honest scope): no human GUI walkthrough
beyond the SendKeys-driven dialog flow; the runner's WebView2 runtime
is preinstalled, so the offline bootstrap never fires; the evidence
bundle carries every leg's filesystem + registry snapshots.

## 7. Where the policy is pinned

* `tools/validate_uninstaller_hooks.py` — the structural gate
  (allow-list purge, keep-default, no HKLM/Exec//REBOOTOK, locked-file
  reporting).
* `tests/test_uninstaller_policy.py` — the cross-pins: the hook's
  paths == the resolving source constants; the tauri.conf wiring; the
  retired-Inno markers; the workflow's legs; this document's own
  tables.
* The Windows CI compile: `cargo tauri build` in the matrix lane is
  the .nsh compile gate (no NSIS compiler exists in the authoring
  sandbox — the r418 `save_artifact` precedent).

> **r424 correction note (2026-12-06, the v1.2.291 release fire):** the
> r419 hook draft's `MB_DEFBUTTON2` flag was rejected by makensis and
> the flag was removed with the validator forbidding the family.
>
> **r426 correction note (2026-12-05, the v1.2.291 uninstaller-matrix
> leg-D3 find):** the r424 removal over-generalized. The r419 draft
> carried TWO real defects (a numeric Win32 flag form and the
> `/SD`-before-text argument order — both still fatal, both still
> pinned above), but the symbolic NSIS modeflag `MB_DEFBUTTON2` itself
> is documented in the official MessageBox Reference and compiles
> clean (makensis 3.11, verified locally and by CI). Removing it left
> the interactive dialog's focused default on **OK — the destructive
> button** — which the matrix leg D3 exposed on the runner: the
> TAB-to-OK navigation (written for the designed Cancel-default
> dialog) landed on Cancel and the purge never fired. The flag is
> restored: Cancel is now the focused default interactively AND the
> silent default (`/SD IDCANCEL`), matching §3 exactly; the validator
> now REQUIRES `MB_DEFBUTTON2` instead of forbidding the family.
