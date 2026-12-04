; part25 Phase 10 (items 59-61) — the uninstaller's data-choice hooks.
;
; Wired through src-tauri/tauri.conf.json ->
; bundle.windows.nsis.installerHooks. Verified against the tauri-v2.13.0
; bundler template (crates/tauri-bundler/src/bundle/windows/nsis/
; installer.nsi + includes/pages/uninstall-confirm.nsh, tag
; tauri-v2.13.0): the hooks file is !include'd AFTER MUI2/FileFunc/
; x64/WordFunc/StrFunc (so LogicLib, ${Silent} and ${GetOptions} are
; available here) and BEFORE the ${PRODUCTNAME}/${BUNDLEID} defines
; (so those references only ever live inside macros, where they expand
; lazily at the insertion point).
;
; The Tauri-built-in machinery these hooks RIDE (never duplicated):
;
;   * The MUI uninstall-confirm page's "Delete the application data"
;     checkbox (uninstall-confirm.nsh creates it at the DPI-scaled
;     position) — DEFAULT UNCHECKED, i.e. "Keep my data" is the
;     default (part25 item 59/60). Its stock label comes from the
;     bundler's own language file ($(deleteAppData) = "Delete the
;     application data"); redefining that LangString from a hook is a
;     compile error (double definition), so the precise wording lives
;     in the warning dialog below instead.
;   * The /DELETEAPPDATA command-line flag (parsed in un.onInit): the
;     documented consent for silent/passive runs, and the interactive
;     pre-check for the checkbox.
;   * The stock purge (installer.nsi Section Uninstall, guarded by
;     $DeleteAppDataCheckboxState = 1 AND $UpdateMode <> 1): the
;     BUNDLE-ID homes $APPDATA\${BUNDLEID} + $LOCALAPPDATA\${BUNDLEID}
;     (the WebView2 profile — PharmaML Studio keeps no data of its own
;     there, but the WebView does) and the manufacturer registry keys.
;
; What the stock purge MISSES, and these hooks add — PharmaML Studio's
; real data homes (src/pharmaml/api/persistence.py default_data_dir()
; and the studio workspace family):
;
;   * $LOCALAPPDATA\PharmaML Studio  — the SQLite store + the file
;     vault (datasets, trained models, analysis results, artifacts);
;   * $PROFILE\.pharmaml             — the workspace registry
;     (studio-workspace.json), the run history (studio-runs/) and the
;     per-job checkpoints (checkpoints/).
;
; The choice architecture (part25 items 59-61):
;
;   * KEEP is the default everywhere: the checkbox ships unchecked;
;     a silent uninstall without /DELETEAPPDATA never deletes data;
;     upgrades never delete data ($UpdateMode guard + the uninstall
;     section never runs during an in-place upgrade install).
;   * DELETE is opt-in only (the checkbox or /DELETEAPPDATA), and the
;     interactive path shows the EXACT directories + registry paths in
;     a backup warning whose default button CANCELS the deletion — the
;     destructive action is never the default.
;   * Only PharmaML-owned paths are purged. The parent folders
;     ($LOCALAPPDATA, $PROFILE), sibling folders of other
;     applications, other users' profiles and HKLM are never touched
;     (the purge uses per-user env-var paths only, and this file
;     contains no HKLM access of any kind — pinned by
;     tools/validate_uninstaller_hooks.py).
;   * Locked files are handled honestly: files held open by a running
;     process are left on disk and NAMED in the uninstall log — never
;     force-deleted, never reboot-scheduled (/REBOOTOK), never a
;     reason to fail the uninstall.
;
; The WiX/MSI flavor (part25 item 61): Tauri's WiX bundling supports
; no installer hooks, so the MSI uninstall keeps data unconditionally
; (same default as NSIS) and its opt-in purge lane is the documented
; manual path in docs/QA/UNINSTALLER_DATA_POLICY.md — the parity
; statement and its constraint live there.

!macro NSIS_HOOK_PREUNINSTALL
  ; Runs inside Section Uninstall, BEFORE the app files are removed —
  ; after un.ConfirmLeave has read the checkbox (interactive runs), so
  ; the state is the user's actual choice.
  ;
  ; The fire-6 belt (the v1.2.291 uninstaller-matrix find: the silent
  ; /DELETEAPPDATA purge did not fire on the runner): re-derive the
  ; silent consent directly from the command line. The NSIS manual
  ; promises page callbacks never run in silent mode, so un.onInit's
  ; parse SHOULD carry — but the runner showed otherwise, and silent
  ; runs have no checkbox to consult, so $CMDLINE is the authoritative
  ; consent for them. The interactive path is NEVER overridden here
  ; (its consent is the checkbox the user can uncheck).
  ${If} ${Silent}
    ${GetOptions} $CMDLINE "/DELETEAPPDATA" $R9
    ${IfNot} ${Errors}
      StrCpy $DeleteAppDataCheckboxState 1
    ${EndIf}
  ${EndIf}
  ; The opt-in diagnostic (zero impact on real users): when the caller
  ; drops a marker file in %TEMP%, the uninstaller records the facts it
  ; observed — the uninstaller-matrix evidence lane reads it.
  StrCpy $R9 "interactive"
  ${If} ${Silent}
    StrCpy $R9 "silent"
  ${EndIf}
  ${If} ${FileExists} "$TEMP\pharmaml-uninstall-debug-request.txt"
    FileOpen $R8 "$TEMP\pharmaml-uninstall-debug.txt" w
    FileWrite $R8 "cmdline=$CMDLINE|state=$DeleteAppDataCheckboxState|update=$UpdateMode|mode=$R9"
    FileClose $R8
  ${EndIf}
  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
    ${IfNot} ${Silent}
      ; The backup warning with the EXACT paths (part25 items 59/60).
      ; /SD IDCANCEL is the belt-and-braces silent answer (never reached
      ; — the ${IfNot} ${Silent} guard skips the dialog in silent runs,
      ; where /DELETEAPPDATA is the consent itself). MB_DEFBUTTON2 puts
      ; the dialog's FOCUSED default on Cancel interactively: the r426
      ; correction (the v1.2.291-matrix leg-D3 find) — NSIS's MessageBox
      ; DOES carry the MB_DEFBUTTON1..4 modeflag family (the official
      ; Reference lists it; makensis 3.11 compiles the symbolic form),
      ; and without the flag the platform default focus lands on OK —
      ; the DESTRUCTIVE button — so the r424 removal traded the r419
      ; draft's real defects (a numeric Win32 flag form and the
      ; /SD-before-text argument order, both still fatal) for a silent
      ; regression of the cancel-default design; the /SD clause must
      ; come AFTER the message text (the one r419 lesson that stands).
      MessageBox MB_OKCANCEL|MB_ICONEXCLAMATION|MB_DEFBUTTON2 \
        "Delete ALL PharmaML Studio data?$\n$\n\
        This permanently removes:$\n\
        - $LOCALAPPDATA\PharmaML Studio (datasets, trained models, analysis results, the job database)$\n\
        - $PROFILE\.pharmaml (workspace registry, run history, checkpoints)$\n\
        - $APPDATA\${BUNDLEID} and $LOCALAPPDATA\${BUNDLEID} (the WebView profile, removed by the uninstaller's own checkbox handling)$\n\
        - the PharmaML Studio registry entries under HKEY_CURRENT_USER\Software$\n$\n\
        Back up anything you want to keep first — this cannot be undone.$\n$\n\
        OK deletes the data. Cancel keeps it (you can still remove the folders manually later)." \
        /SD IDCANCEL IDOK pharmaml_data_ok IDCANCEL pharmaml_data_cancel
      pharmaml_data_ok:
        DetailPrint "PharmaML: data deletion confirmed — the PharmaML-owned data homes are removed after the app files."
        Goto pharmaml_data_done
      pharmaml_data_cancel:
        StrCpy $DeleteAppDataCheckboxState 0
        DetailPrint "PharmaML: data deletion cancelled in the warning — user data is KEPT."
      pharmaml_data_done:
    ${EndIf}
  ${EndIf}
!macroend

!macro NSIS_HOOK_POSTUNINSTALL
  ; Runs inside Section Uninstall, AFTER the app files and the stock
  ; bundle-id purge. Same guards as the stock purge: only when
  ; deletion was chosen, never on update runs.
  ${If} $DeleteAppDataCheckboxState = 1
  ${AndIf} $UpdateMode <> 1
    SetShellVarContext current
    ; The two PharmaML-owned homes (and nothing else — see the header
    ; for why these and not the bundle-id paths).
    RmDir /r "$LOCALAPPDATA\PharmaML Studio"
    RmDir /r "$PROFILE\.pharmaml"
    ; The honest locked-file report: RmDir /r leaves in-use files on
    ; disk without failing; anything left is named in the log so the
    ; user knows exactly what survived and why.
    ${If} ${FileExists} "$LOCALAPPDATA\PharmaML Studio\*.*"
      DetailPrint "PharmaML: files under $LOCALAPPDATA\PharmaML Studio are in use and were left on disk — close PharmaML Studio and remove the folder manually."
    ${EndIf}
    ${If} ${FileExists} "$PROFILE\.pharmaml\*.*"
      DetailPrint "PharmaML: files under $PROFILE\.pharmaml are in use and were left on disk — close PharmaML Studio and remove the folder manually."
    ${EndIf}
  ${EndIf}
!macroend
