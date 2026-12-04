OutFile "hook-check.exe"
InstallDir "$PROGRAMFILES64\PharmaML"

; The r424 NSIS hook syntax gate (the four release fires' class fix).
;
; The uninstaller hooks (`uninstaller-hooks.nsh`) ride UNCOMPILED
; through every Python/vitest gate -- only makensis can parse them,
; and only the windows-release pipeline ran makensis, so the r418/
; r419-era API drifts (the r419 draft's numeric Win32 flag form, the
; /SD-before-text argument order) survived three rounds of green gates until
; the v1.2.291 release fires found them.  This harness replicates
; the tauri installer.nsi context faithfully (the include order of
; template lines 27-49; the macros inserted inside Section Uninstall
; per template lines 555-666) so `makensis -V2` on THIS file parses
; the real hooks on every push:
;
;   * MUI2/FileFunc/x64/WordFunc/StrFunc -> LogicLib, ${Silent},
;     ${FileExists}, ${GetOptions} all defined, exactly as the hook
;     header documents;
;   * ${BUNDLEID} defined BEFORE Section Uninstall (the lazy macro
;     expansion point), matching the template's line-66 define;
;   * the two template Vars the hooks read.
;
; Run locally with NSISDIR pointed at a share tree (the r424 drill
; used the portable Debian nsis 3.13 + nsis-common pair) or on CI
; via `sudo apt-get install -y nsis`.

!include "MUI2.nsh"
!include "FileFunc.nsh"
!include "x64.nsh"
!include "WordFunc.nsh"
!include "StrFunc.nsh"
!define BUNDLEID "com.pharmaml.harness"
!define PRODUCTNAME "PharmaML Studio"
Var DeleteAppDataCheckboxState
Var UpdateMode

!include "uninstaller-hooks.nsh"

Section "the harness's dummy install section"
  DetailPrint "the harness installs nothing"
SectionEnd

Section Uninstall
  !insertmacro NSIS_HOOK_PREUNINSTALL
  !insertmacro NSIS_HOOK_POSTUNINSTALL
SectionEnd
