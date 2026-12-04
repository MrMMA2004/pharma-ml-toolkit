# DRAFT RELEASE NOTES — PharmaML Studio v1.2.291

Drafted round 424 (the 217th recorded run) as the part25 Phase 19
item-5 deliverable. The published release's `generate_release_notes`
lane produces the commit list automatically; this draft is the
human-readable narrative the release carries in its body (the
windows-release workflow attaches the EXE + MSI + RELEASE_MANIFEST +
SBOM + SHA256SUMS automatically on the tag build).

**Unsigned build disclosure:** this release is NOT code-signed. Code
signing remains BLOCKED until a certificate is provided (the standing
RELEASE_BLOCKERS B-4 row). Windows SmartScreen may warn on first
launch — the SHA256SUMS file alongside the installers is the
integrity reference.

## What's new since v1.2.276 (the last published release)

The v1.2.277–v1.2.291 dev ladder (rounds r409–r424, MASTER_PROMPT
part24 + part25):

* **The part25 program** (r411–r424): architecture/quality phase, the
  ML-worker termination fix, the explicit descriptor catalog with
  stable IDs + leakage-safe Top-K, the official RDKit SA-Score data
  packaging (digest-pinned), the Meeko bad-residue recovery lane, the
  automatic binding-site/grid-box lane, the PK/PD Stage-4 chart
  contract, per-workflow visualization + the real verified-download
  lane, bulk dataset/analysis deletion with dependency protection, the
  active-Tauri uninstaller data choice, navigation/themes/suggested
  values/resource-monitor completion, the executable dependency
  policy, the 9-family statistical distributions toolbox, the
  auditable cleaning pipeline, survey sampling, the algorithm
  taxonomy, the Bacteriology/AMR workspace audit + the data-driven
  taxonomy import lane, the UI/UX ecosystem review, and the r424
  security/release/final-acceptance + documentation/traceability
  close-out.
* **The r424 round specifically**: the one-by-one backend↔frontend
  connection audit (217/230 operations verified connected, 13
  backend-only lanes each with its honest reason, zero gaps, zero
  orphans), the seven-surface threat-model update with live pins, the
  measured performance baseline, the GPU honesty pins, the part25
  final audit summary with the R01–R25 traceability matrix.
* **The AMR/Bacteriology workspace** (part24 + part25 Phase 16): the
  ten-module workspace audit board, the NCBI taxdump + BacDive import
  lanes (offline, caps-enforced, license-recorded), the eleventh
  workflow stage. Research/education use only — never clinical
  diagnosis, treatment selection, or dosing.

## Installers

| Asset | Description |
| --- | --- |
| `PharmaML_Studio_Setup_v1.2.291.exe` | NSIS installer (x64) with the WebView2 offline bootstrapper embedded |
| `PharmaML_Studio_v1.2.291.msi` | WiX MSI (x64) |
| `RELEASE_MANIFEST.json` | build provenance (commit, runner, toolchain versions) |
| `sbom.cdx.json` | CycloneDX 1.6 SBOM of the backend stack |
| `SHA256SUMS.txt` | integrity reference for every asset |

## Known honest boundaries

* Not code-signed (see above).
* The breakpoint tables in the AMR workspace ship SYNTHETIC DEMO rows
  (the licensed-table known-answer suite is the acceptance gate before
  any clinical-validation claim); CARD/RGI stays license-gated;
  FASTQ input is not supported.
* The AMR ML cohorts are clearly-labelled synthetic demo data.
* Clean-machine Windows install/upgrade/uninstall smoke and the
  offline WebView2 flows were exercised on CI runners, not on a
  pristine owner machine — the owner-side smoke checklist lives in
  `packaging/windows/TAURI_RELEASE_PIPELINE.md`.
* The research/education boundary statement rides every report,
  export and surface.
