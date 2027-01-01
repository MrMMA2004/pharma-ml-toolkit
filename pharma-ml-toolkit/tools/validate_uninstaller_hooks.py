#!/usr/bin/env python3
"""part25 Phase 10 — the local structural gate for the NSIS uninstaller hooks.

This sandbox has no NSIS compiler (and no cargo), so the .nsh file's
compile gate is the Windows CI lane (.github/workflows/
uninstaller-matrix.yml, whose `cargo tauri build` fails loudly on any
NSIS error). This script is the IN-ROUND gate: it pins the structural
invariants the phase's policy depends on, so a careless edit cannot
silently turn the uninstaller into a data hazard:

  1. exactly the two uninstall hooks are defined (PRE/POSTUNINSTALL —
     the install-side hooks stay out of scope by design);
  2. both ride the Tauri-built-in $DeleteAppDataCheckboxState choice
     (never a second, divergent source of truth);
  3. the keep-default: PREUNINSTALL guards on the checkbox AND the
     update mode, and its warning dialog is never the silent-mode
     default answer (/SD IDCANCEL + the ${IfNot} ${Silent} bypass);
  4. the delete action is never the dialog's default outcome
     (MB_DEFBUTTON2 — the FOCUSED default interactively — plus /SD
     IDCANCEL for the silent answer; the r426 correction of the r424
     over-removal: NSIS's MessageBox DOES carry the MB_DEFBUTTON1..4
     family — the official Reference lists it and makensis 3.11
     compiles the symbolic form; without the flag the platform default
     focus is OK, the destructive button, which the v1.2.291-matrix
     leg-D3 runner failure exposed);
  5. the purge targets EXACTLY the two PharmaML-owned homes and
     nothing else — every RmDir line is checked against the owned
     allow-list (the stock bundle-id purge stays the template's own);
  6. the locked-file honesty: leftovers are DETECTED and reported,
     never /REBOOTOK-scheduled, never force-deleted;
  7. the safety floor: no HKLM access of any kind, no Exec/ExecWait
     (no process killing), no DeleteRegKey (registry cleanup is the
     Tauri template's own, never ours), no ${Silent} inversion.

Exit code 0 = SAFE; anything else prints the violated invariant and
exits nonzero (build_guard-compatible).
"""
from __future__ import annotations

import re
import sys
from pathlib import Path

HOOKS = Path(__file__).resolve().parents[1] / "packaging" / "windows" / "nsis" / "uninstaller-hooks.nsh"

#: The PharmaML-owned purge allow-list (part25 Phase 10; cross-pinned
#: with src/pharmaml/runtime/persistence.py's APP_DIR_NAME home and the
#: studio workspace family's ~/.pharmaml home by
#: tests/test_uninstaller_policy.py).
OWNED_PURGE_TARGETS = {
    '"$LOCALAPPDATA\\PharmaML Studio"',
    '"$PROFILE\\.pharmaml"',
}

FAILURES: list[str] = []


def check(condition: bool, message: str) -> None:
    if not condition:
        FAILURES.append(message)


def macro_body(text: str, name: str) -> str:
    match = re.search(
        rf"!macro {name}\b(.*?)(?=^!macroend)", text, re.DOTALL | re.MULTILINE
    )
    if match is None:
        raise SystemExit(f"BUILD FAILED: !macro {name} not found in {HOOKS}")
    return match.group(1)


def main() -> int:
    text = HOOKS.read_text(encoding="utf-8")

    # -- 1. exactly the two uninstall hooks --------------------------
    defined = set(re.findall(r"^!macro (NSIS_HOOK_\w+)", text, re.MULTILINE))
    check(
        defined == {"NSIS_HOOK_PREUNINSTALL", "NSIS_HOOK_POSTUNINSTALL"},
        f"the hooks file must define exactly PREUNINSTALL + POSTUNINSTALL, found {sorted(defined)}",
    )

    # -- 2. the single source of choice ------------------------------
    for name in ("NSIS_HOOK_PREUNINSTALL", "NSIS_HOOK_POSTUNINSTALL"):
        body = macro_body(text, name)
        check(
            "$DeleteAppDataCheckboxState" in body,
            f"{name} must ride the Tauri-built-in $DeleteAppDataCheckboxState choice",
        )

    pre = macro_body(text, "NSIS_HOOK_PREUNINSTALL")
    post = macro_body(text, "NSIS_HOOK_POSTUNINSTALL")

    # -- 3. the keep-default + the silent bypass ---------------------
    check(
        "${If} $DeleteAppDataCheckboxState = 1" in pre
        and "$UpdateMode <> 1" in pre,
        "PREUNINSTALL must guard on the checkbox AND $UpdateMode <> 1",
    )
    check(
        "${IfNot} ${Silent}" in pre,
        "PREUNINSTALL must bypass the dialog in silent runs (/DELETEAPPDATA is the consent)",
    )
    check(
        "/SD IDCANCEL" in pre,
        "the warning dialog must carry /SD IDCANCEL (silent never deletes by dialog default)",
    )

    # -- 4. Cancel is the dialog's default outcome (silent AND focused) --
    check(
        "MB_OKCANCEL" in pre and "/SD IDCANCEL" in pre,
        "the warning must be MB_OKCANCEL with /SD IDCANCEL (the silent-default answer is Cancel — delete is never the default outcome)",
    )
    check(
        "MB_DEFBUTTON2" in pre,
        "the warning must carry MB_DEFBUTTON2 — without it the platform default focus lands on OK, the destructive button (the official NSIS Reference lists the MB_DEFBUTTON1..4 family and makensis 3.11 compiles the symbolic form; the v1.2.291-matrix leg-D3 runner failure is the dated find)",
    )
    check(
        '/SD IDCANCEL IDOK pharmaml_data_ok IDCANCEL pharmaml_data_cancel' in pre,
        "the /SD clause must come AFTER the message text and BEFORE the return checks (makensis's MessageBox argument order — the fire-4 find)",
    )
    check(
        "IDCANCEL pharmaml_data_cancel" in pre
        and "StrCpy $DeleteAppDataCheckboxState 0" in pre,
        "the Cancel branch must downgrade the choice to keep",
    )

    # -- 5. the purge allow-list --------------------------------------
    rmdir_targets = re.findall(r"^\s*RmDir\s+/r\s+(\"[^\"]+\")", post, re.MULTILINE)
    check(
        len(rmdir_targets) == len(OWNED_PURGE_TARGETS)
        and set(rmdir_targets) == OWNED_PURGE_TARGETS,
        f"the purge must target exactly {sorted(OWNED_PURGE_TARGETS)}, found {rmdir_targets}",
    )
    check(
        "$UpdateMode <> 1" in post,
        "POSTUNINSTALL must never purge on update runs",
    )
    check(
        "SetShellVarContext current" in post,
        "POSTUNINSTALL must pin SetShellVarContext current (per-user paths, never all-users)",
    )

    # -- 6/7. the locked-file honesty + the safety floor ---------------
    # (on the COMMENT-STRIPPED text: the header documents the rules by
    # naming what is forbidden — those words must not trip the scan)
    code = "\n".join(
        line.split(";", 1)[0] if not line.lstrip().startswith(";") else ""
        for line in text.splitlines()
    )
    check(
        "${If} ${FileExists}" in post and "DetailPrint" in post,
        "leftover (locked) files must be detected and reported in the log",
    )
    check(
        "/REBOOTOK" not in code,
        "no /REBOOTOK anywhere (locked files are never reboot-scheduled)",
    )

    # -- 7. the safety floor -------------------------------------------
    check("HKLM" not in code, "no HKLM access of any kind in the hooks")
    check("HKEY_LOCAL_MACHINE" not in code, "no HKEY_LOCAL_MACHINE access in the hooks")
    check(
        not re.search(r"^\s*(Exec|ExecWait|ExecShell|nsExec|ExecDos)", code, re.MULTILINE),
        "no process execution (locked files are never force-killed)",
    )
    check(
        "DeleteRegKey" not in code,
        "registry cleanup is the Tauri template's own (the hooks never delete registry keys directly)",
    )

    if FAILURES:
        for failure in FAILURES:
            print(f"UNINSTALLER-HOOKS-VALIDATION: {failure}")
        print("BUILD FAILED: the uninstaller hooks violate the Phase-10 policy")
        return 1
    print(f"uninstaller hooks SAFE: {len(defined)} macros, {len(rmdir_targets)} owned purge targets, keep-default + locked-file honesty pinned")
    return 0


if __name__ == "__main__":
    sys.exit(main())
