# RELEASE BLOCKERS — part15 §13 deliverable #8

The honest blocked-release register over `0132d409` (round r340).
Nothing here is concealed (§19 rule); the published v1.2.240 release
stands as the byte-frozen, smoke-passed release (the r334 ruling), and
these are the gates a FUTURE version (v1.2.241+) must clear before its
ship. The version never moves silently (§5).

| ID | Gate | Status | What clears it |
| --- | --- | --- | --- |
| B-1 | Rust toolchain legs — `cargo fmt --check` / `clippy` / `cargo test` (the D-4/D-5 register rows) | **BLOCKED** (sandbox has no Rust toolchain; source + 11 unit cases delivered) | `scripts/windows/test-rust.ps1` green on the owner's box → both rows convert to plain FIXED |
| B-2 | The nine SS11 PowerShell scripts (execution) | **BLOCKED** (no PowerShell in this sandbox; source-delivered, PS 5.1-compatible) | the owner-side runs with transcripts (`WINDOWS_VALIDATION_GUIDE.md`) |
| B-3 | Clean-machine Windows acceptance gates E/F on real Win10/11 desktops (the interactive packaged-app legs: §A integration, §D/E interactive charts/3D, §G performance profiles, third-party AV) | **PARTIALLY VERIFIED** — the automated smoke lane is green end-to-end on clean runners (ninth dispatch `45086526069`, all 16 steps); the owner-desktop legs remain **NOT TESTED** | the owner's manual pass over `MANUAL_TEST_CHECKLIST.md` part15 §A–H rows |
| B-4 | Installer digital signing | **BLOCKED** (certificate-gated; the installers ship unsigned with SHA256SUMS digest verification) | an owner-provided code-signing certificate wired into `windows-release.yml` |
| B-5 | PySide6 Stage-5 retirement (the legacy Studio surface) | **BLOCKED** by design (§2 rule: do not retire until migration-parity + clean-Windows acceptance genuinely pass) | the B-3 owner pass + the parity checklist (PROJECT_STATUS Stage-5 lane) |
| B-6 | Disk-full / low-disk behavior lane | **BLOCKED** (needs a controlled low-disk environment; never simulated on the live box) | a dedicated low-disk test pass (the §4.5 environmental leg) |
| B-7 | ECC install-state on the OWNER's Windows box | standing directive (sandbox re-installed + check GREEN each round since r335; the Windows-side install is the owner's environmental choice per part15 §9) | optional: the owner may install ECC locally; the repo never depends on it |

The standing release verdict (unchanged this round): **v1.2.240 is the
published, smoke-passed release** — five assets intact (EXE
558,022,042 B / MSI 710,553,078 B / SHA256SUMS / RELEASE_MANIFEST /
sbom.cdx.json), byte-frozen (no re-ship without owner approval), CI
19/19 at HEAD, six-home zip parity `0fadb6e5…a63e2cb3`. The new-version
lane opens the day B-1..B-5 clear.

— trued round 340 (the 132nd recorded run) at `0132d409`.

---

## SUPERSEDED-STATE RECONCILIATION — part24 §1.2 (round 408, the 201st recorded run)

> **This document's r340 snapshot is HISTORICAL.** The part24 audit
> round reconciled it with the Round 407 terminal evidence: the rows
> below state what superseded each entry and where the live evidence
> lives. The current reference for release status is
> `docs/QA/FINAL_AUDIT_SUMMARY.md` plus the final round commits and
> workflow runs — per the part24 §1.2 instruction, this file's
> superseded blockers must be marked, NOT re-executed.

| Row | r340 state | Superseded by (evidence) | Current honest state |
| --- | --- | --- | --- |
| B-1 (Rust toolchain legs) | BLOCKED (sandbox) | **CLEARED** — the release ladder's first-ever Rust host compile + tests + clippy/fmt legs green on windows-2022: runs `46811710943` / `46813808446` (the Send/Sync fix) / `46819855953` (all 30 steps, the terminal fire) | PASS on the hosted lane; the sandbox stays honestly Rust-less (B-1's sandbox scope is NOT APPLICABLE now — the runner is the compiler) |
| B-2 (nine SS11 PowerShell scripts) | BLOCKED (no PowerShell) | Superseded by the GitHub Actions windows-release + install-smoke lanes (runs `46819855953`, `46825073855` — install/uninstall/upgrade/sidecar lifecycle on clean runners) | PASS on the hosted lane (the runner-provable scope); the legacy PS scripts remain owner-side artifacts |
| B-3 (clean-machine gates E/F) | PARTIALLY VERIFIED | **CLEARED (runner scope)** — the BLK-1 clean-machine smoke `46825073855` green on EVERY step: silent MSI + NSIS installs, tree verifies, Defender scan, sidecar handshake/health/guard/shutdown, host launch + graceful close + no-orphan, both uninstalls, the v1.2.265→v1.2.276 upgrade with user-data retention | PASS on immutable hosted runners; the consumer Windows 10/11 desktop interactive legs remain **NOT TESTED** (the owner's MANUAL_TEST_CHECKLIST pass) |
| B-4 (code signing) | BLOCKED (certificate) | Unchanged — still BLOCKED until an owner-provided certificate | BLOCKED (cert-gated; installers ship unsigned with SHA256SUMS verification) |
| B-5 (PySide6 Stage-5 retirement) | BLOCKED by design | Unchanged — the migration-parity + owner-acceptance precondition stands | BLOCKED by design (no retirement without the owner pass) |
| B-6 (low-disk lane) | BLOCKED | Unchanged — needs a disposable quota-limited runner/VHD; never on the dev box | BLOCKED (environment-gated; the part24 Stage 2 disposable-runner lane is the designed unblock) |
| B-7 (ECC on owner box) | standing directive | Unchanged (owner's environmental choice) | standing |

**The verdict line superseded**: v1.2.276 (not v1.2.240) is the
published release — run `46819855953` published five assets (EXE
560,039,425 B / MSI 712,612,048 B / SHA256SUMS / RELEASE_MANIFEST /
sbom.cdx.json) from the tagged fixed tree; the clean-machine smoke
`46825073855` verified them end-to-end. The B-1..B-3 gates the r340
verdict named are cleared in their runner-provable scope; the honest
residue (real-GPU, owner-desktop interactive, code signing, low-disk)
is tracked in FINAL_AUDIT_SUMMARY's part23 ledger and the part24 gap
register.

— reconciled round 408 at the part24 baseline (`4f0b6eac` → this
round's tree).

---

> **r411 reconciliation note (2026-12-02, part25 Phase 0):** verdict
> re-verified live — `releases/latest` = v1.2.276, five assets, no
> re-publish since r408's reconciliation. B-4 (certificate), B-5
> (PySide6 retirement by design), B-6 (low-disk lane) and the
> owner-desktop legs remain the honest residue.

> **r424 reconciliation note (2026-12-06, part25 Phase 19):** B-4
> (code-signing certificate) remains BLOCKED — the v1.2.291 release
> ships UNSIGNED with that stated in its notes, on the owner's
> explicit release directive ("Release new exe and msi files",
> recorded verbatim in the r424 worklog). B-1 (Rust compile) stays
> cleared. The Windows release pipeline (windows-release.yml) builds
> the NSIS EXE + WiX MSI on windows-2022 with SHA256SUMS + SBOM; the
> clean-machine install/uninstall/upgrade smoke stays with the
> owner-side lanes (NOT TESTED here — no Windows environment).
