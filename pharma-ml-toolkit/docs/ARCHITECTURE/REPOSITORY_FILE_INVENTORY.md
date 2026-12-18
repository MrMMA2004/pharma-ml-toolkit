# REPOSITORY_FILE_INVENTORY — part22 §8.1 (Phase 5's per-file census)

Generated round 406 (the 199th recorded run — MASTER_PROMPT part23
Stage E, the ECC-import round) from the live tracked
tree at `bf6ee41ec2ec` (the ECC collection imported: 328 skills /
660 files under skills/ecc/ + the 26-skill curated routing set at
.agents/skills/ + AGENTS.md + the tested router; the r396/r398/
r399/r404 censuses remain in git history as baselines),
2026-12-01 23:38 UTC. Generator:
`scratch/scripts/build_file_inventory_r406.py` (rerun to regenerate). Method:
`git ls-files -z` (every tracked file, unicode paths verbatim) +
content-sha256 duplicate detection (§8.5). The per-file `purpose`
column is derived from the file's own content (first module
docstring line for Python/Rust/TS sources, first heading for
Markdown); the reference fields (import/build/CI references) are
carried at the owning-section grain below, which is where
references actually bind (path-prefix based) — with per-file notes
for the path-critical carriers.

## 1. Summary

- **Tracked files: 4296** (523,489,126 B total)
- The three application surfaces (part22 §2): the Python toolkit + FastAPI backend, the React/Tauri desktop app, the root Next.js Web Console — plus the ship homes, the owner's uploaded research material, and the sandbox environment layer.

### 1.1 By owning surface

| Owning surface | Files | Section reference note (import/build/CI) |
| --- | ---: | --- |
| sandbox-env | 1234 | The working-environment layer (scratch/ round tooling, scripts/, .zscripts/, agent-ctx/, repo-clones/, screenshots/, mini-services/, root tests/ + examples/): dev-only, excluded from the release zips by the builder's composition rules; scratch/data/100runs-counter.json is pinned by the ledger-agreement guard. |
| skills-ecc | 663 | The imported ECC skill collection (skills/ecc/ -- 328 skills, 660 files, MIT, upstream-pinned at 4adeee67, part23 Stage E section 8.1). Content hash-verified against skills/ecc/MANIFEST.json by tests/test_ecc_manifest.py; synchronized per skills/ecc/README.md. |
| ship-homes | 438 | The zip ship homes of the six-home ritual (repo download/ + dist-archive/, toolkit download/ + dist-archive/, upload/, offsite). Byte-identical per version, sha256-recorded in the worklog; retention-trimmed to the newest set. The durable record for older versions = GitHub tags/releases. |
| toolkit-backend | 320 | Imported as the `pharmaml` package (pyproject entry). Build: the PyInstaller sidecar spec (`packaging/`). CI: ci.yml backend gates + the release runner's unit/API gates + the freeze verification. Tests: `tests/` discovers via testpaths; doctests collected from these modules (931 items at r395). |
| toolkit-tests | 309 | Discovered by pytest testpaths (`tests/`); the ten-chunk gate runs them in legs; CI: ci.yml backend gate + the release runner. Never shipped in the zip. |
| toolkit-docs | 250 | Referenced by docs/INDEX.md (generated module index), README links, and `tests/test_documentation_consistency.py` (the deliverable-set + ledger guards). Historical layers labeled HISTORICAL in place (part22 Phase 6 rule). |
| toolkit-frontend | 224 | Built by Vite (`frontend/package.json` scripts); typed by tsc; tested by the vitest component lane + the Python drift guards `tests/test_frontend_*.py`. CI: ci.yml component lane + the release runner's frontend gates. |
| skills-project | 167 | The project skill layer (skills/ top level: ASR, LLM, TTS, VLM, charts, docx, pdf, xlsx, pptx, ...) -- tracked, dev-facing; never shipped in release zips. |
| web-console | 162 | The root Next.js app: built by `bun run dev`/next build; linted by eslint.config.mjs; prisma/schema.prisma + db/custom.db are its data layer; public/ its static assets; Caddyfile the sandbox gateway. CI: the web lane. |
| owner-uploads | 161 | The owner's uploaded research material (upload/, extracted/ -- Persian-named ML research code, reference PDFs, engine copies). USER DATA: never modified, never deleted, never shipped in release zips; tracked for provenance. |
| toolkit-legacy | 154 | The quarantine: retired code kept for history. Guarded by `tests/test_legacy_retirement.py` (must stay retired, never imported). |
| toolkit-examples | 70 | Loaded by the notebooks themselves; re-executed by the ship ritual (`tools/reexec_notebooks.py`); examples/data carries the provenance map. |
| agents-integration | 29 | The Codex skill-routing integration (.agents/skills/ -- the 26 curated engineering-lane skills as REAL FILE COPIES, Windows-compatible, never symlinks; hash-parity with skills/ecc/ guarded by tests/test_ecc_manifest.py) + the repository-level AGENTS.md routing rules and the tested router scripts/skill_router.py (part23 Stage E section 8.2). |
| toolkit-root-carriers | 29 | The version-carrier lockstep (VERSION, pyproject, __init__, CHANGELOG lead, README badge) -- pinned by tests/test_version_carriers.py (7 legs) + the documentation-consistency guard. NEVER move or rename. |
| repo-root | 26 | The repo's own documents + the CI definitions (.github/workflows: ci.yml, windows-release.yml, windows-install-smoke.yml, security-scan.yml, penetration-test.yml) + the round ledger (worklog.md) + GITHUB_* registries. |
| toolkit-tools | 25 | Maintenance scripts run by the ship ritual + CI lanes (reexec_notebooks, strip_notebook_outputs, packaging_validation, build_docs_index). |
| toolkit-packaging | 21 | Build inputs: the PyInstaller spec (sidecar freeze), windows/ (NSIS + WiX + version_info.txt), sbom/ regenerated by the release pipeline. Pinned by `packaging_validation.py --static` (27 legs) + test_windows_pipeline.py. |
| toolkit-host | 9 | Compiled by cargo (the release runner is the only cargo environment -- no rustc in the dev sandbox). Static-pinned by `tests/test_windows_pipeline.py`. tauri.conf.json wires the sidecar + resources. |
| toolkit-engines | 4 | Runtime-required Windows binaries (vina.exe / autodock4.exe / autogrid4.exe): bundled as Tauri resources, located at runtime via the engines catalog; tested through the PATH-shim pair (r394). NEVER move without re-wiring tauri.conf.json resources + the engines catalog + the shim tests. |
| toolkit-contracts | 1 | Generated + drift-guarded: openapi.json re-exported by the contract lane; api.d.ts consumed by frontend/src/services/api.ts. The contract-drift gate (release runner) + tests/test_openapi_* pin both. |

### 1.2 By classification

| Class | Files |
| --- | ---: |
| tooling/env | 709 |
| skill (imported ECC, MIT, upstream-pinned) | 660 |
| source | 585 |
| tooling (toolkit-internal scratch) | 518 |
| archive (release zip) | 438 |
| test | 427 |
| doc | 269 |
| skill (project) | 167 |
| user material (research code/data/references) | 161 |
| legacy (quarantined) | 154 |
| data | 45 |
| config | 30 |
| skill (curated Codex routing copy) | 27 |
| tooling | 25 |
| config/doc | 24 |
| generated+source (notebook, outputs re-executed per ship) | 15 |
| config (CI) | 9 |
| test/demo (web-console lane) | 7 |
| doc/config | 5 |
| carrier/config | 5 |
| binary (engine) | 4 |
| doc (reference PDF) | 3 |
| asset | 2 |
| tooling (the tested skill router / the manifest builder) | 2 |
| doc (license/provenance) | 2 |
| data (sqlite) | 1 |
| generated (drift-guarded) | 1 |
| generated (manifest, drift-guarded) | 1 |

### 1.3 By extension (top 20)

| Ext | Files |
| --- | ---: |
| py | 1733 |
| md | 753 |
| png | 714 |
| tsx | 225 |
| txt | 192 |
| ts | 184 |
| json | 132 |
| sh | 61 |
| xml | 45 |
| ipynb | 20 |
| html | 18 |
| csv | 16 |
| pdf | 15 |
| mjs | 15 |
| svg | 14 |
| dlg | 13 |
| glg | 13 |
| ps1 | 12 |
| exe | 11 |
| js | 11 |

## 2. Duplicate detection (§8.5, content-hash exact)

Exact content duplicates (identical sha256): **87
groups** covering 213
file entries. Each group is dispositioned: intentional (the ship
ritual's zip homes keep byte-identical copies per version; the
executed notebooks and their `*_no_output` twins share cells by
design; engine binaries are copied between the toolkit bundle and
the owner's upload material) or reviewable (any other identical
content).

### 2.1 Intentional duplicate classes (33 groups)

| sha256 (16) | Copies | Class |
| --- | ---: | --- |
| `3e9bb5409ce8df1b…` | 4 | release zip × ship homes |
| `e0c4b2715e0c1a74…` | 3 | engine binary copies |
| `83f2f5c4083af576…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `250e464413a13c0e…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `263b20e81801aa5f…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `f24585262b9c3e10…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `6226f5fb711aca98…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `ef88873a4b0d0fe1…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `b864abd1954570c4…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `b0e00e7e17cb2591…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `3ad1bb7ce5d48722…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `e00991a3f4d47fcf…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `47e73ef601d900be…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `fc5c19666eee0c49…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `2497888dd543ca7b…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `103e0130dac33a49…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `8f8c24020abbf953…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `168c8740f548414a…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `f3208d44a5d55303…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `ac76e8694d4f802a…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `51c18b4e28285bb8…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `b3318f6263629467…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `51379df2bd92a482…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `02a9a40dcc42dd21…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `58fe0f172e73c3f8…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `7d9a83852475a939…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `32cadd702f7430e8…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `9ee288d426660b0c…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `cbc93a1e2514ecdc…` | 2 | ECC curated routing copy (skills/ecc ↔ .agents/skills) |
| `36c0b16c04d7df8e…` | 2 | engine binary copies |
| `797efce687d1ae82…` | 2 | engine binary copies |
| `ec7a0d40cad1a103…` | 2 | engine binary copies |
| `62947a93075e394f…` | 2 | engine binary copies |

### 2.2 Reviewable duplicates (54 groups)

The reviewable groups fall into these named classes:

| Class | Groups | Disposition |
| --- | ---: | --- |
| other | 19 | case-by-case review in a future batch |
| the owner-research mirror (extracted/ ↔ scratch/ml-codes-extract/ ↔ upload/ extraction copies) | 16 | RESOLVED (round 398, batch 1): the scratch/ml-codes-extract mirror was removed by the G-5 consolidation batch after the §8.4 reference sweep + the content-safety preflight (every mirror file sha256-identical to a canonical copy; evidence in REPOSITORY_REORGANIZATION_REPORT.md). The owner's material stays canonical under upload/ + extracted/ (user data never deleted). A group appearing under this class again means the batch was reverted -- investigate before any re-removal |
| ECC upstream-internal duplicates (verbatim upstream content within skills/ecc/) | 11 | intentional-by-import (upstream preservation rule, part23 §8.1: content is preserved verbatim and hash-pinned to skills/ecc/MANIFEST.json — consolidating would break upstream parity; no action) |
| shared license texts (self-contained skills/toolkit copies) | 4 | intentional (each distribution carries its license) — no action |
| owner reference PDFs copied between upload/ and the repo root | 2 | review in a future batch (the root copies serve the README/registry links; the upload/ copies are the owner's originals — never delete) |
| empty markers (__init__.py package pins, .gitkeep, empty owner notes) | 1 | intentional (package/keep markers) — no action |
| toolkit source duplicated into a scratch snapshot | 1 | RESOLVED (round 399, batch 2): the 95-file scratch/r315-wip WIP snapshot was removed after the §8.4 reference sweep + the git-history recoverability preflight (every file a tracked blob at the pre-removal commit — byte-for-byte restorable; evidence in REPOSITORY_REORGANIZATION_REPORT.md batch 2). A residual group under this class is an internal live-tree duplication — investigate case-by-case before any action |

| sha256 (16) | Size (B) | Files |
| --- | ---: | --- |
| `e3b0c44298fc1c14…` | 0 | extracted/کدهای ماشین لرنینگ/others/Docking/New Text Document.txt; extracted/کدهای ماشین لرنینگ/others/Ml/New Text Document.txt; mini-services/.gitkeep; pharma-ml-toolkit/legacy/ui/pages/__init__.py … |
| `03513ad6a08181d1…` | 21 | pharma-ml-toolkit/examples/data/docking_campaign/01_aspirin/r.glg; pharma-ml-toolkit/examples/data/docking_campaign/02_ibuprofen/r.glg; pharma-ml-toolkit/examples/data/docking_campaign/03_naproxen/r.glg; pharma-ml-toolkit/examples/data/docking_campaign/04_paracetamol/r.glg … |
| `1b98e51cad503b3b…` | 1080 | skills/ASR/LICENSE.txt; skills/LLM/LICENSE.txt; skills/TTS/LICENSE.txt; skills/VLM/LICENSE.txt … |
| `0e576d5fcab4050e…` | 745 | skills/charts/LICENSE.txt; skills/docx/LICENSE.txt; skills/pdf/LICENSE.txt; skills/xlsx/LICENSE.txt |
| `10ea6975502a45ec…` | 831 | extracted/کدهای ماشین لرنینگ/others/Docking/Prettier_extracted_dlgs.py; extracted/کدهای ماشین لرنینگ/others/General/Prettier_extracted_dlgs.py; extracted/کدهای ماشین لرنینگ/others/Prettier_extracted_dlgs.py |
| `91835c30f92b947a…` | 2736 | extracted/کدهای ماشین لرنینگ/others/Docking/ligand generation/niggamatch.py; upload/extracted_ali_code/کد علی/mismatchcheck.py; upload/extracted_newfolder/ligand generation/niggamatch.py |
| `93bfdcc0cbb536c4…` | 3485 | extracted/کدهای ماشین لرنینگ/others/Docking/ligand generation/niggaqt.py; upload/extracted_ali_code/کد علی/pdbqtgeneration.py; upload/extracted_newfolder/ligand generation/niggaqt.py |
| `c3c19b45fd8819e8…` | 2943 | extracted/کدهای ماشین لرنینگ/others/Docking/reader_at_same_folder.py; extracted/کدهای ماشین لرنینگ/others/General/reader_at_same_folder.py; extracted/کدهای ماشین لرنینگ/others/reader_at_same_folder.py |
| `d52ae50059dc94b1…` | 31178 | skills/ecc/taste-application/scripts/falapi.py; skills/ecc/taste-application/scripts/taste/falapi.py; skills/ecc/taste-distillation/scripts/taste/falapi.py |
| `58e34b75834b77ae…` | 203880 | GitHub_Links_Registry.pdf; upload/GitHub_Links_Registry.pdf |
| `7202eeaa40a5cf8f…` | 1078 | LICENSE; pharma-ml-toolkit/LICENSE |
| `f974234ac6e58bc8…` | 178582 | Prompt_Registry.pdf; upload/Prompt_Registry.pdf |
| `6855b7c544e33fce…` | 138250 | database-audit-r103.png; download/database-audit-r103.png |
| `2b967c26158037a0…` | 13312 | extracted/کدهای ماشین لرنینگ/Classification/Descriptor/Descriptor reuse.py; extracted/کدهای ماشین لرنینگ/Regression/Descriptor/Descriptor reuse.py |
| `8b8c06aba83cf909…` | 1615 | extracted/کدهای ماشین لرنینگ/Convert SMI to CSV.py; extracted/کدهای ماشین لرنینگ/others/General/Convert SMI to CSV.py |
| `ac7ad58709a2c24e…` | 3287 | extracted/کدهای ماشین لرنینگ/Tanimoto-edited.py; extracted/کدهای ماشین لرنینگ/others/Ml/Tanimotoedited.py |
| `02e95134750b7246…` | 3561 | extracted/کدهای ماشین لرنینگ/others/Docking/dpfer.py; extracted/کدهای ماشین لرنینگ/others/dpfer.py |
| `17e835ca70fe29f6…` | 2635 | extracted/کدهای ماشین لرنینگ/others/Docking/gpfer.py; extracted/کدهای ماشین لرنینگ/others/gpfer.py |
| `19e7c5b322878177…` | 2587 | extracted/کدهای ماشین لرنینگ/others/Docking/ligand generation/mismatch2.py; upload/extracted_newfolder/ligand generation/mismatch2.py |
| `55e1d2601e28ad15…` | 1419 | extracted/کدهای ماشین لرنینگ/others/Docking/main.py; extracted/کدهای ماشین لرنینگ/others/main.py |
| `efa112cc14ac1ea8…` | 1000 | extracted/کدهای ماشین لرنینگ/others/General/adder.py; extracted/کدهای ماشین لرنینگ/others/adder.py |
| `019e501a6b10df51…` | 1250 | extracted/کدهای ماشین لرنینگ/others/General/extaacter.py; extracted/کدهای ماشین لرنینگ/others/dlg_extracter.py |
| `9df09cfd589207fd…` | 2032 | extracted/کدهای ماشین لرنینگ/others/Vina/vinar.py; upload/extracted_newfolder/Vina_contol/vinar.py |
| `4e809cb4e24b6cf0…` | 227349 | pharma-ml-toolkit/docs/assets/web-console-v1.2.160.png; pharma-ml-toolkit/scratch/r248_web_verify.png |
| `568110c8a6fae4d5…` | 134273 | pharma-ml-toolkit/docs/gui/screenshots/r322-phase6-desktop.png; scratch/images/p13r322-phase6-desktop.png |
| `b3e1c22de27669d9…` | 135106 | pharma-ml-toolkit/docs/gui/screenshots/r322-phase6-mobile.png; scratch/images/p13r322-phase6-mobile.png |
| `ee7c96343e69f0e3…` | 193894 | pharma-ml-toolkit/docs/gui/screenshots/r322-recovery-desktop.png; scratch/images/p13r322-recovery-desktop.png |
| `208f391f3c9dc193…` | 135061 | pharma-ml-toolkit/docs/gui/screenshots/r322-recovery-mobile.png; scratch/images/p13r322-recovery-mobile.png |
| `d6a6b33828711bd9…` | 205 | pharma-ml-toolkit/download/pg137-shared-order.json; pharma-ml-toolkit/download/pg138-shared-order.json |
| `4fe2558cdfabedc9…` | 24370 | pharma-ml-toolkit/download/pg145-chem-ecfp3.png; pharma-ml-toolkit/scratch/pg145-chem-ecfp3.png |
| `cc88661a993832ed…` | 48980 | pharma-ml-toolkit/download/pg145-ml-permutation.png; pharma-ml-toolkit/scratch/pg145-ml-permutation.png |
| `e8e748b51cf96af0…` | 24950 | pharma-ml-toolkit/download/pg145-ml-prep.png; pharma-ml-toolkit/scratch/pg145-ml-prep.png |
| `ba22a6fb9f001121…` | 5614 | pharma-ml-toolkit/scratch/scrub_home_paths_137.py; pharma-ml-toolkit/tools/scrub_home_paths.py |
| `d5558cd419c8d46b…` | 14 | repo-clones/pymol.tgz; repo-clones/pymol2.tgz |
| `82b3e6a6c090a576…` | 19 | scratch/logs/p14_r328_ruff_run.txt; scratch/logs/p15_r342_ruff3.txt |
| `ee0df463bdd1c8d9…` | 1705 | scratch/logs/p14_r329_push_attempt.txt; scratch/logs/p14_r329_token_analysis.txt |
| `1e96f5ec2cb861f4…` | 16 | scratch/logs/p14_r329_root_bun_install4.txt; scratch/logs/p14_r329_root_bun_install7.txt |
| `8ee5d01b9c54d43c…` | 11 | scratch/logs/p14_r330_frontend_tsc_run.txt; scratch/logs/p14_r331_frontend_tsc_run.txt |
| `050c69da23536758…` | 11 | scratch/logs/p15_r342_root_lint.txt; scratch/logs/p15_r343_root_lint.txt |
| `bd1c2dfcfced1749…` | 87 | scratch/logs/p15_r343_consistency.txt; scratch/logs/p15_r343_consistency_pre.txt |
| `4f52f720cc8a6107…` | 3035 | scripts/scrub_twins_221.py; scripts/scrub_twins_225.py |
| `326146379f01bb13…` | 1071 | skills/ecc/LICENSE; skills/ecc/taste-application/scripts/LICENSE |
| `a8e7f5b9077814b7…` | 20283 | skills/ecc/taste-application/scripts/distill.py; skills/ecc/taste-distillation/scripts/distill.py |
| `90dc757f11462ee4…` | 7979 | skills/ecc/taste-application/scripts/mint.py; skills/ecc/taste-distillation/scripts/mint.py |
| `05dbbbc794b83028…` | 11847 | skills/ecc/taste-application/scripts/taste/assemble.py; skills/ecc/taste-distillation/scripts/taste/assemble.py |
| `0cbbf74701943b9b…` | 11414 | skills/ecc/taste-application/scripts/taste/cadence.py; skills/ecc/taste-distillation/scripts/taste/cadence.py |
| `d9bc5f1df87592a9…` | 11985 | skills/ecc/taste-application/scripts/taste/frames.py; skills/ecc/taste-distillation/scripts/taste/frames.py |
| `2e4cfaa6e932dbf6…` | 33442 | skills/ecc/taste-application/scripts/taste/grade.py; skills/ecc/taste-distillation/scripts/taste/grade.py |
| `db67cb8459e1335e…` | 5422 | skills/ecc/taste-application/scripts/taste/pack.py; skills/ecc/taste-distillation/scripts/taste/pack.py |
| `2b93a78f9fb17f85…` | 9983 | skills/ecc/taste-application/scripts/taste/plates.py; skills/ecc/taste-distillation/scripts/taste/plates.py |
| `3902b8973c651d80…` | 10461 | skills/ecc/taste-application/scripts/taste/render3d.py; skills/ecc/taste-distillation/scripts/taste/render3d.py |
| `bbd8c53139dea08e…` | 20837 | skills/ecc/taste-application/scripts/taste/timeline.py; skills/ecc/taste-distillation/scripts/taste/timeline.py |
| `75c1063170890ded…` | 30932 | upload/Screenshot 2026-10-20 190358.png; upload/pasted_image_1792510425142.png |
| `ef42437b5cf7b55b…` | 8163 | upload/extracted_newfolder/Vina/vina_license.rtf; upload/extracted_newfolder/Vina_contol/vina_license.rtf |

Disposition rule (part22 §8.5): no file is deleted on filename
similarity or duplication alone; every removal must document why
it is safe (references checked, provenance preserved). The
reviewable groups above are candidates for future consolidation
batches, each gated by the §8.4 dependency-aware move rules.

## 3. Reorganization acceptance gates (§8.7)

Rounds 398 and 399 performed the first two reorganization batches:
batch 1 (G-5, r398) removed the 118-file scratch/ml-codes-extract
dev-time mirror; batch 2 (r399) removed the 95-file scratch/r315-wip
superseded WIP snapshot — both pure removals (no moves, no renames),
shipped-surface-neutral by design (scratch/ is excluded from both
the release zips and the web tree walk), with the batch evidence
recorded in REPOSITORY_REORGANIZATION_REPORT.md. The gates below are
the standing verification the ritual re-runs every round; this round
re-ran them against the post-batch tree and the results ride the
worklog R399 entry; every future move batch must do the same:

| §8.7 gate | Standing verification (this round's result in the worklog R399 entry) |
| --- | --- |
| All tracked files inventoried | this document — every tracked file carries a row below |
| Python imports work | the pytest collection gate (8,903+ items, 0 errors) + the editable install |
| TypeScript imports work | tsc 0 errors + the vitest component lane |
| Rust modules compile | BLOCKED in the dev sandbox (no cargo) — the windows-release runner is the compile lane (the standing honest blocker) |
| PyInstaller resource paths valid | packaging_validation --static (27 legs) + the release freeze step |
| Tauri resource paths valid | tauri.conf.json + test_windows_pipeline.py static pins |
| Tests discovered correctly | the ten-chunk gate legs + the collection count |
| CI workflows use correct paths | test_windows_pipeline.py + the ci.yml push gates |
| Documentation links work | test_documentation_consistency.py 12/12 + docs/INDEX.md regeneration |
| Build scripts work | the ship ritual (tools/build_zip.py) + notebook battery |
| Release packaging works | the v1.2.265 release evidence (five assets, the 25-step green) |
| No active source accidentally removed | the §8.4 rule: every move batch updates refs in the same change + the census deltas must be explained |

## 4. The per-file inventory (grouped by owning surface)

### 4.5 toolkit-backend (320 files)

*References:* Imported as the `pharmaml` package (pyproject entry). Build: the PyInstaller sidecar spec (`packaging/`). CI: ci.yml backend gates + the release runner's unit/API gates + the freeze verification. Tests: `tests/` discovers via testpaths; doctests collected from these modules (931 items at r395).

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `pharma-ml-toolkit/src/pharmaml/__init__.py` | py | 2,293 | source | shipped | keep | PharmaML — a production-ready toolkit for computational pharmacy. |
| `pharma-ml-toolkit/src/pharmaml/__main__.py` | py | 740 | source | shipped | keep | ``python -m pharmaml`` entry point. |
| `pharma-ml-toolkit/src/pharmaml/api/__init__.py` | py | 8,762 | source | shipped | keep | The PharmaML Studio local backend service (part10 Phase Six → |
| `pharma-ml-toolkit/src/pharmaml/api/__main__.py` | py | 105 | source | shipped | keep | ``python -m pharmaml.api`` — the WinUI-hostable backend entry.""" |
| `pharma-ml-toolkit/src/pharmaml/api/evaluation_curves.py` | py | 20,376 | source | shipped | keep | part21 §3 — the evaluation-sample curve and diagnostic computations. |
| `pharma-ml-toolkit/src/pharmaml/api/events.py` | py | 7,787 | source | shipped | keep | Typed event envelopes and the per-session event bus (part10 §9.3). |
| `pharma-ml-toolkit/src/pharmaml/api/jobs.py` | py | 12,863 | source | shipped | keep | The centralized backend Job Manager (part10 Phase Nine). |
| `pharma-ml-toolkit/src/pharmaml/api/ml_reports.py` | py | 12,656 | source | shipped | keep | part23 §2.4 — the first-class PDF report for ML and DL results. |
| `pharma-ml-toolkit/src/pharmaml/api/persistence.py` | py | 46,179 | source | shipped | keep | SQLite persistence for the local backend (part11 Phase Eleven). |
| `pharma-ml-toolkit/src/pharmaml/api/routes/__init__.py` | py | 3,587 | source | shipped | keep | Route aggregation — organised by domain (part10 §9.1). |
| `pharma-ml-toolkit/src/pharmaml/api/routes/admet.py` | py | 6,700 | source | shipped | keep | ``/api/v1/admet`` — the ADMET-AI registry + scorecard surface over the |
| `pharma-ml-toolkit/src/pharmaml/api/routes/applicability_domain.py` | py | 18,700 | source | shipped | keep | ``/api/v1/applicability-domain`` — the AD analysis surface over the |
| `pharma-ml-toolkit/src/pharmaml/api/routes/artifacts.py` | py | 12,004 | source | shipped | keep | ``/api/v1/artifacts`` — the artifact surface + the file |
| `pharma-ml-toolkit/src/pharmaml/api/routes/capabilities.py` | py | 1,814 | source | shipped | keep | ``/api/v1/capabilities`` — capability discovery (part10 §9.1). |
| `pharma-ml-toolkit/src/pharmaml/api/routes/chemistry.py` | py | 30,307 | source | shipped | keep | ``/api/v1/chemistry`` — descriptors & fingerprints over the REAL |
| `pharma-ml-toolkit/src/pharmaml/api/routes/database.py` | py | 6,804 | source | shipped | keep | ``/api/v1/database`` — the database surface (part11 Phase Eleven, |
| `pharma-ml-toolkit/src/pharmaml/api/routes/datasets.py` | py | 33,956 | source | shipped | keep | ``/api/v1/datasets`` — the Datasets workspace's API surface |
| `pharma-ml-toolkit/src/pharmaml/api/routes/dl.py` | py | 88,906 | source | shipped | keep | ``/api/v1/dl`` — the Deep Learning workspace's API surface over the |
| `pharma-ml-toolkit/src/pharmaml/api/routes/docking.py` | py | 56,444 | source | shipped | keep | ``/api/v1/docking`` — the Docking workspace's API surface over the |
| `pharma-ml-toolkit/src/pharmaml/api/routes/drugresponse.py` | py | 19,055 | source | shipped | keep | ``/api/v1/drugresponse`` — the cancer cell-line drug-response lane |
| `pharma-ml-toolkit/src/pharmaml/api/routes/dta.py` | py | 11,465 | source | shipped | keep | ``/api/v1/dta`` — the DeepDTA encoding/paired-feature boundary over |
| `pharma-ml-toolkit/src/pharmaml/api/routes/events.py` | py | 4,442 | source | shipped | keep | ``/api/v1/events`` — the typed WebSocket channel (part10 §9.3). |
| `pharma-ml-toolkit/src/pharmaml/api/routes/generative.py` | py | 65,503 | source | shipped | keep | ``/api/v1/generative`` — the Generative AI workspace's API surface |
| `pharma-ml-toolkit/src/pharmaml/api/routes/glossary.py` | py | 1,613 | source | shipped | keep | ``GET /api/v1/glossary`` — the INT-3 contextual-help lane. |
| `pharma-ml-toolkit/src/pharmaml/api/routes/health.py` | py | 1,356 | source | shipped | keep | ``/api/v1/health`` — liveness + identity (part10 §10.1 step 9). |
| `pharma-ml-toolkit/src/pharmaml/api/routes/jobs.py` | py | 2,119 | source | shipped | keep | ``/api/v1/jobs`` — submit / poll / cancel (part10 Phase Nine). |
| `pharma-ml-toolkit/src/pharmaml/api/routes/md.py` | py | 57,709 | source | shipped | keep | ``/api/v1/md`` — the Molecular Dynamics workspace's API surface |
| `pharma-ml-toolkit/src/pharmaml/api/routes/ml.py` | py | 50,751 | source | shipped | keep | ``/api/v1/ml`` — the ML workspace's API surface over the REAL |
| `pharma-ml-toolkit/src/pharmaml/api/routes/model_evaluation.py` | py | 17,898 | source | shipped | keep | ``/api/v1/model-evaluation`` — the conformal + coverage-diagnostics |
| `pharma-ml-toolkit/src/pharmaml/api/routes/multiobjective.py` | py | 23,539 | source | shipped | keep | ``/api/v1/multiobjective`` — the multi-objective HPO lane over the |
| `pharma-ml-toolkit/src/pharmaml/api/routes/multiresponse.py` | py | 15,607 | source | shipped | keep | ``/api/v1/multiresponse`` — the generic multi-response ML lane |
| `pharma-ml-toolkit/src/pharmaml/api/routes/pharmacogenomics.py` | py | 21,512 | source | shipped | keep | ``/api/v1/pharmacogenomics`` — the pharmacogenomic-association lane |
| `pharma-ml-toolkit/src/pharmaml/api/routes/pkpd.py` | py | 51,432 | source | shipped | keep | ``/api/v1/pkpd`` — the PK/PD workspace's API surface over the REAL |
| `pharma-ml-toolkit/src/pharmaml/api/routes/reinforce.py` | py | 9,421 | source | shipped | keep | ``/api/v1/reinforce`` — the part18 §6 experimental RL lane. |
| `pharma-ml-toolkit/src/pharmaml/api/routes/repurposing.py` | py | 13,829 | source | shipped | keep | ``/api/v1/repurposing`` — the drug-repurposing lane over the REAL |
| `pharma-ml-toolkit/src/pharmaml/api/routes/rsm.py` | py | 20,863 | source | shipped | keep | ``/api/v1/rsm`` — the Response Surface Methodology lane (part17 |
| `pharma-ml-toolkit/src/pharmaml/api/routes/runs.py` | py | 1,843 | source | shipped | keep | Experiment-run lineage surface — part16 §15.2 (the Phase-12 lane). |
| `pharma-ml-toolkit/src/pharmaml/api/routes/samples.py` | py | 31,941 | source | shipped | keep | ``/api/v1/samples`` — the part16 §8 (Phase 5) demo-data lane. |
| `pharma-ml-toolkit/src/pharmaml/api/routes/semi_supervised.py` | py | 12,174 | source | shipped | keep | ``/api/v1/semi-supervised`` — the semi-supervised workspace's API |
| `pharma-ml-toolkit/src/pharmaml/api/routes/system.py` | py | 30,649 | source | shipped | keep | ``/api/v1/system/resources`` — part13 §15's resource-monitoring lane. |
| `pharma-ml-toolkit/src/pharmaml/api/routes/unsupervised.py` | py | 21,704 | source | shipped | keep | ``/api/v1/unsupervised`` — the part18 §4.3/§4.5 lane (extended |
| `pharma-ml-toolkit/src/pharmaml/api/routes/visualization.py` | py | 45,085 | source | shipped | keep | ``/api/v1/visualization`` — the Image Lab workspace's API surface |
| `pharma-ml-toolkit/src/pharmaml/api/routes/workflow.py` | py | 13,554 | source | shipped | keep | ``/api/v1/workflow`` — the lightweight Scientific Workflow Engine |
| `pharma-ml-toolkit/src/pharmaml/api/runs.py` | py | 16,723 | source | shipped | keep | part16 §15.2 — experiment tracking / run lineage (the Phase-12 lane). |
| `pharma-ml-toolkit/src/pharmaml/api/security.py` | py | 7,386 | source | shipped | keep | Local-only API security for the PharmaML Studio backend service. |
| `pharma-ml-toolkit/src/pharmaml/api/server.py` | py | 7,350 | source | shipped | keep | The loopback uvicorn runner with the structured startup handshake |
| `pharma-ml-toolkit/src/pharmaml/api/stores.py` | py | 22,528 | source | shipped | keep | Session-scoped stores: datasets, trained models, downloadable |
| `pharma-ml-toolkit/src/pharmaml/biology/__init__.py` | py | 2,864 | source | shipped | keep | Cell-line biology: drug-response screens, omics and biomarkers. |
| `pharma-ml-toolkit/src/pharmaml/biology/association.py` | py | 35,383 | source | shipped | keep | Biomarker association testing: the GDSC protocol and friends (100x-171). |
| `pharma-ml-toolkit/src/pharmaml/biology/biomarkers.py` | py | 9,664 | source | shipped | keep | Biomarker discovery: gene-expression / drug-sensitivity associations. |
| `pharma-ml-toolkit/src/pharmaml/biology/enrichment.py` | py | 16,624 | source | shipped | keep | Gene-set enrichment scoring: the Precily feature engine. |
| `pharma-ml-toolkit/src/pharmaml/biology/omics.py` | py | 31,374 | source | shipped | keep | Gene-expression feature tables for cell-line panels. |
| `pharma-ml-toolkit/src/pharmaml/biology/response.py` | py | 38,225 | source | shipped | keep | Drug-response screens: GDSC/CCLE-style pharmacology tables. |
| `pharma-ml-toolkit/src/pharmaml/chem/__init__.py` | py | 9,931 | source | shipped | keep | Cheminformatics helpers: conversion, descriptors, the multi-family |
| `pharma-ml-toolkit/src/pharmaml/chem/bit_highlights.py` | py | 8,909 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/chem/converters.py` | py | 46,688 | source | shipped | keep | Bioactivity endpoint and file-format conversions. |
| `pharma-ml-toolkit/src/pharmaml/chem/csv_standardize.py` | py | 74,865 | source | shipped | keep | CSV -> canonical SMILES: the batch standardization pipeline. |
| `pharma-ml-toolkit/src/pharmaml/chem/descriptors.py` | py | 33,709 | source | shipped | keep | Molecular descriptors and fingerprints (RDKit-backed, lazy import). |
| `pharma-ml-toolkit/src/pharmaml/chem/druglikeness.py` | py | 36,836 | source | shipped | keep | Drug-likeness scoring: QED, an adapted QEPPI-style PPI score, and the bRo5 space map. |
| `pharma-ml-toolkit/src/pharmaml/chem/features.py` | py | 107,433 | source | shipped | keep | Multi-family molecular feature factory: compute, rank, select. |
| `pharma-ml-toolkit/src/pharmaml/chem/featurize.py` | py | 5,896 | source | shipped | keep | Molecule → graph featurization — the ``rdkit/rdkit`` bridge role. |
| `pharma-ml-toolkit/src/pharmaml/chem/graphics3d.py` | py | 42,685 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/chem/interactions.py` | py | 39,726 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/chem/interpret.py` | py | 27,344 | source | shipped | keep | Morgan-bit interpretability — decode fingerprint bits back to chemistry. |
| `pharma-ml-toolkit/src/pharmaml/chem/molgraph.py` | py | 83,204 | source | shipped | keep | Pure-Python molecular graph core — the RDKit concept, absorbed natively. |
| `pharma-ml-toolkit/src/pharmaml/chem/molgrid.py` | py | 27,094 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/chem/oracles.py` | py | 31,553 | source | shipped | keep | Molecule oracles: QED, SA, penalized LogP, filters, similarity (100x-175). |
| `pharma-ml-toolkit/src/pharmaml/chem/rism.py` | py | 24,622 | source | shipped | keep | 3D-RISM-KH-inspired solvation descriptors (RDKit-backed, lazy import). |
| `pharma-ml-toolkit/src/pharmaml/chem/sa_scoring.py` | py | 18,059 | source | shipped | keep | Synthetic Accessibility (SA) scoring -- Ertl & Schuffenhauer (2009). |
| `pharma-ml-toolkit/src/pharmaml/chem/selfies_codec.py` | py | 40,220 | source | shipped | keep | SELFIES: the robust molecular string representation, as a toolkit surface. |
| `pharma-ml-toolkit/src/pharmaml/chem/similarity.py` | py | 27,864 | source | shipped | keep | Molecular similarity (Tanimoto and friends). |
| `pharma-ml-toolkit/src/pharmaml/chem/smiles_enumeration.py` | py | 15,679 | source | shipped | keep | SMILES enumeration: the classic atom-order augmentation, as a toolkit surface. |
| `pharma-ml-toolkit/src/pharmaml/chem/standardize.py` | py | 23,589 | source | shipped | keep | Molecular standardization and 3D ligand generation. |
| `pharma-ml-toolkit/src/pharmaml/chem/structure.py` | py | 58,111 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/chem/tables.py` | py | 15,975 | source | shipped | keep | Ligand-table reconciliation, SMILES annotation and table merging. |
| `pharma-ml-toolkit/src/pharmaml/cli.py` | py | 166,541 | source | shipped | keep | Command-line interface — the scaffolding entry point of PharmaML. |
| `pharma-ml-toolkit/src/pharmaml/config.py` | py | 2,619 | source | shipped | keep | Typed runtime configuration shared across pipeline components. |
| `pharma-ml-toolkit/src/pharmaml/data.py` | py | 29,256 | source | shipped | keep | Bring your own data: import user files (CSV/TSV/TXT/Excel) into PharmaML. |
| `pharma-ml-toolkit/src/pharmaml/data_profiling.py` | py | 12,084 | source | shipped | keep | Dataset profiling -- the fg-data-profiling metric core. |
| `pharma-ml-toolkit/src/pharmaml/data_quality.py` | py | 21,778 | source | shipped | keep | Dataset quality -- the part16 §15.4 scientific-validation report. |
| `pharma-ml-toolkit/src/pharmaml/docking/__init__.py` | py | 5,144 | source | shipped | keep | Molecular-docking workflows: preparation, execution, parsing, scoring |
| `pharma-ml-toolkit/src/pharmaml/docking/campaign.py` | py | 30,352 | source | shipped | keep | Docking-campaign file management: collect, distribute, clean, report. |
| `pharma-ml-toolkit/src/pharmaml/docking/campaign_launch.py` | py | 10,964 | source | shipped | keep | Review-then-launch sequential Vina campaigns in a fresh output directory. |
| `pharma-ml-toolkit/src/pharmaml/docking/campaign_preparation.py` | py | 10,092 | source | shipped | keep | Review and prepare a fresh Vina input tree; no docking is executed.""" |
| `pharma-ml-toolkit/src/pharmaml/docking/campaign_preview.py` | py | 5,623 | source | shipped | keep | Read-only Vina campaign review; no preparation, execution or file writes.""" |
| `pharma-ml-toolkit/src/pharmaml/docking/campaign_status.py` | py | 13,119 | source | shipped | keep | Read-only inspection of review-first Vina campaign artifacts. |
| `pharma-ml-toolkit/src/pharmaml/docking/contacts.py` | py | 26,165 | source | shipped | keep | Protein-ligand contact geometry and PLIF-style interaction fingerprints. |
| `pharma-ml-toolkit/src/pharmaml/docking/dockstring.py` | py | 11,489 | source | shipped | keep | Offline DOCKSTRING target boxes and original benchmark objectives. |
| `pharma-ml-toolkit/src/pharmaml/docking/ligands.py` | py | 38,108 | source | shipped | keep | Ligand library import (CSV) and batch PDBQT preparation. |
| `pharma-ml-toolkit/src/pharmaml/docking/parsing.py` | py | 16,069 | source | shipped | keep | Parsers for AutoDock4 (DLG) and Vina outputs. |
| `pharma-ml-toolkit/src/pharmaml/docking/pose_rmsd.py` | py | 48,350 | source | shipped | keep | DiffDock's pose analysis, ported to the toolkit's stack. |
| `pharma-ml-toolkit/src/pharmaml/docking/preparation.py` | py | 37,560 | source | shipped | keep | Ligand and grid preparation for AutoDock4 / Vina docking. |
| `pharma-ml-toolkit/src/pharmaml/docking/receptor.py` | py | 31,863 | source | shipped | keep | Receptor (protein) import and preparation for AutoDock docking. |
| `pharma-ml-toolkit/src/pharmaml/docking/scoring.py` | py | 15,429 | source | shipped | keep | Post-docking scoring: ligand efficiency and consensus rescoring. |
| `pharma-ml-toolkit/src/pharmaml/docking/smiles_docking.py` | py | 27,499 | source | shipped | keep | Dock a pasted SMILES array with Vina or AutoDock4, all at once. |
| `pharma-ml-toolkit/src/pharmaml/docking/workflow.py` | py | 37,215 | source | shipped | keep | Docking execution workflows (AutoDock4 and Vina). |
| `pharma-ml-toolkit/src/pharmaml/exceptions.py` | py | 3,394 | source | shipped | keep | Custom exception hierarchy for PharmaML. |
| `pharma-ml-toolkit/src/pharmaml/generative/__init__.py` | py | 8,209 | source | shipped | keep | Molecule generation from 0 to 100: objectives, genetic algorithm, RL. |
| `pharma-ml-toolkit/src/pharmaml/generative/_utils.py` | py | 2,262 | source | shipped | keep | Private shared helpers for the generative subpackage. |
| `pharma-ml-toolkit/src/pharmaml/generative/bioisostere.py` | py | 8,866 | source | shipped | keep | Single-atom bioisostere mutations -- the heteroatom-exchange moves. |
| `pharma-ml-toolkit/src/pharmaml/generative/checkpoint_identity.py` | py | 4,535 | source | shipped | keep | Conservative identity for supported genetic-search checkpoints. |
| `pharma-ml-toolkit/src/pharmaml/generative/corpus.py` | py | 10,883 | source | shipped | keep | Bundled seed corpus for de novo molecule generation. |
| `pharma-ml-toolkit/src/pharmaml/generative/diffusion.py` | py | 23,324 | source | shipped | keep | Feature-space diffusion model (PyTorch DDPM) — part18 §5.6. |
| `pharma-ml-toolkit/src/pharmaml/generative/diversity.py` | py | 26,773 | source | shipped | keep | REINVENT4's diversity filters, ported to the toolkit's stack. |
| `pharma-ml-toolkit/src/pharmaml/generative/gan.py` | py | 23,203 | source | shipped | keep | Feature-space GAN (PyTorch) — part18 §5.6. |
| `pharma-ml-toolkit/src/pharmaml/generative/genetic.py` | py | 95,468 | source | shipped | keep | SMILES genetic algorithm: de novo and seeded molecule generation. |
| `pharma-ml-toolkit/src/pharmaml/generative/mcts.py` | py | 25,526 | source | shipped | keep | Monte Carlo tree search molecule generation -- the ChemTSv2 model. |
| `pharma-ml-toolkit/src/pharmaml/generative/moses_metrics.py` | py | 24,971 | source | shipped | keep | MOSES-lite evaluation: audit a generated SMILES list the way the benchmark would. |
| `pharma-ml-toolkit/src/pharmaml/generative/pareto.py` | py | 18,343 | source | shipped | keep | Multi-objective Pareto front extraction for generation runs. |
| `pharma-ml-toolkit/src/pharmaml/generative/result.py` | py | 18,605 | source | shipped | keep | Result container for every generation run (GA and RL alike).""" |
| `pharma-ml-toolkit/src/pharmaml/generative/rl.py` | py | 23,147 | source | shipped | keep | Reinforcement-learning molecule generation (REINVENT-style fine-tuning). |
| `pharma-ml-toolkit/src/pharmaml/generative/rnn.py` | py | 29,191 | source | shipped | keep | Character-level SMILES RNN -- the "prior" of the generative toolkit. |
| `pharma-ml-toolkit/src/pharmaml/generative/scaffold_hop.py` | py | 66,039 | source | shipped | keep | BREED-style scaffold-hop crossover for the genetic algorithm. |
| `pharma-ml-toolkit/src/pharmaml/generative/scoring.py` | py | 29,247 | source | shipped | keep | Objective library for molecule generation: SMILES -> score in [0, 1]. |
| `pharma-ml-toolkit/src/pharmaml/generative/scoring_transforms.py` | py | 40,755 | source | shipped | keep | REINVENT4's score-transform DSL, ported to the toolkit's stack. |
| `pharma-ml-toolkit/src/pharmaml/generative/topology.py` | py | 10,178 | source | shipped | keep | Ring-topology mutations -- the single-parent medchem moves. |
| `pharma-ml-toolkit/src/pharmaml/logger.py` | py | 3,002 | source | shipped | keep | Centralised logging configuration. |
| `pharma-ml-toolkit/src/pharmaml/md/__init__.py` | py | 4,936 | source | shipped | keep | Molecular-dynamics analysis — trajectories, metrics, interactions. |
| `pharma-ml-toolkit/src/pharmaml/md/align.py` | py | 4,268 | source | shipped | keep | Kabsch optimal superposition — the alignment every RMSD needs. |
| `pharma-ml-toolkit/src/pharmaml/md/cv.py` | py | 24,511 | source | shipped | keep | PLUMED-style collective variables — the enhanced-sampling vocabulary. |
| `pharma-ml-toolkit/src/pharmaml/md/dimred.py` | py | 9,707 | source | shipped | keep | Essential dynamics — trajectory PCA and tICA, the deeptime core. |
| `pharma-ml-toolkit/src/pharmaml/md/enm.py` | py | 9,527 | source | shipped | keep | Elastic network models — ProDy's ANM and GNM in plain NumPy. |
| `pharma-ml-toolkit/src/pharmaml/md/hbond.py` | py | 9,405 | source | shipped | keep | Geometric hydrogen bonds and salt bridges — ``gmx hbond`` in plain NumPy. |
| `pharma-ml-toolkit/src/pharmaml/md/metrics.py` | py | 13,318 | source | shipped | keep | Trajectory metrics — the GROMACS/cpptraj analysis vocabulary. |
| `pharma-ml-toolkit/src/pharmaml/md/plif.py` | py | 9,019 | source | shipped | keep | Protein–ligand interaction fingerprints — ProLIF's geometric core. |
| `pharma-ml-toolkit/src/pharmaml/md/readers.py` | py | 6,557 | source | shipped | keep | Real trajectory file loading behind the optional MDAnalysis wheel |
| `pharma-ml-toolkit/src/pharmaml/md/study.py` | py | 10,425 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/md/trajectory.py` | py | 22,346 | source | shipped | keep | Trajectory containers and atom selections — the MDAnalysis/mdtraj core. |
| `pharma-ml-toolkit/src/pharmaml/md/xvg.py` | py | 15,796 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/ml/__init__.py` | py | 17,525 | source | shipped | keep | QSAR machine learning: preprocessing, training, evaluation, persistence, |
| `pharma-ml-toolkit/src/pharmaml/ml/_estimator_compat.py` | py | 2,342 | source | shipped | keep | Version-aware estimator classification without requiring every predictor to be sklearn.""" |
| `pharma-ml-toolkit/src/pharmaml/ml/active_learning.py` | py | 14,659 | source | shipped | keep | Active Learning for assay prioritization (part8 §14.1, evaluated). |
| `pharma-ml-toolkit/src/pharmaml/ml/admet.py` | py | 19,611 | source | shipped | keep | The ADMET-AI endpoint registry and scorecard (100x-175). |
| `pharma-ml-toolkit/src/pharmaml/ml/adversarial.py` | py | 17,366 | source | shipped | keep | Adversarial robustness without gradients: the zeroth-order audit. |
| `pharma-ml-toolkit/src/pharmaml/ml/annsearch.py` | py | 14,562 | source | shipped | keep | Approximate nearest-neighbour search in plain NumPy: the LSH lesson. |
| `pharma-ml-toolkit/src/pharmaml/ml/anomaly.py` | py | 10,079 | source | shipped | keep | Isolation-forest anomaly detection (the part18 §4.5 lane). |
| `pharma-ml-toolkit/src/pharmaml/ml/applicability.py` | py | 58,468 | source | shipped | keep | Applicability domain analysis — is a prediction trustworthy? |
| `pharma-ml-toolkit/src/pharmaml/ml/apriori.py` | py | 25,514 | source | shipped | keep | Market-basket association mining: the Apriori algorithm in pure Pandas. |
| `pharma-ml-toolkit/src/pharmaml/ml/attention.py` | py | 15,036 | source | shipped | keep | The Transformer's mathematics: attention and positional encoding. |
| `pharma-ml-toolkit/src/pharmaml/ml/autoencoder.py` | py | 21,920 | source | shipped | keep | Tabular autoencoder (PyTorch) — part18 §5.5. |
| `pharma-ml-toolkit/src/pharmaml/ml/autograd.py` | py | 39,358 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/ml/bayesopt.py` | py | 17,277 | source | shipped | keep | keras-tuner's Bayesian oracle: the GP surrogate and its acquisition. |
| `pharma-ml-toolkit/src/pharmaml/ml/benchmark.py` | py | 46,026 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/ml/benchmetrics.py` | py | 26,927 | source | shipped | keep | Chemistry benchmark metrics, hand-rolled (100x-175). |
| `pharma-ml-toolkit/src/pharmaml/ml/calibration.py` | py | 13,490 | source | shipped | keep | Probability calibration: does a predicted 0.8 actually mean 80%? |
| `pharma-ml-toolkit/src/pharmaml/ml/catalog.py` | py | 243,596 | source | shipped | keep | The best-of-ml-python catalogue: the ML landscape as queryable data. |
| `pharma-ml-toolkit/src/pharmaml/ml/checkpoint_diagnostics.py` | py | 2,022 | source | shipped | keep | Read-only inspection of existing registered checkpoint envelopes.""" |
| `pharma-ml-toolkit/src/pharmaml/ml/clustering.py` | py | 19,227 | source | shipped | keep | Density, mean-shift and spectral clustering (the part18 §4.3 lane). |
| `pharma-ml-toolkit/src/pharmaml/ml/cnn.py` | py | 30,667 | source | shipped | keep | Sequence CNN estimators (PyTorch) — part18 §5.2. |
| `pharma-ml-toolkit/src/pharmaml/ml/comparison.py` | py | 18,886 | source | shipped | keep | Is the leaderboard's top model *really* ahead? |
| `pharma-ml-toolkit/src/pharmaml/ml/conformal.py` | py | 19,633 | source | shipped | keep | Split-conformal prediction intervals for single-output regression. |
| `pharma-ml-toolkit/src/pharmaml/ml/conformal_classification.py` | py | 13,795 | source | shipped | keep | Split-conformal prediction sets for fixed probabilistic classifiers. |
| `pharma-ml-toolkit/src/pharmaml/ml/coverage_diagnostics.py` | py | 6,618 | source | shipped | keep | Empirical prediction-coverage summaries, including subgroup diagnostics. |
| `pharma-ml-toolkit/src/pharmaml/ml/curation.py` | py | 26,541 | source | shipped | keep | Dataset curation views -- voxel51/fiftyone, absorbed offline. |
| `pharma-ml-toolkit/src/pharmaml/ml/cv_results.py` | py | 44,524 | source | shipped | keep | Cross-validation as a first-class result -- the Part-3 §19 layer. |
| `pharma-ml-toolkit/src/pharmaml/ml/dalex.py` | py | 25,500 | source | shipped | keep | DALEX-style model explanations: the Explainer facade (100x-174). |
| `pharma-ml-toolkit/src/pharmaml/ml/dataset.py` | py | 35,631 | source | shipped | keep | The MoleculeNet data layer: Dataset, splitters, transformers (100x-175). |
| `pharma-ml-toolkit/src/pharmaml/ml/decision.py` | py | 16,814 | source | shipped | keep | Decision-curve analysis: does acting on the model beat the default rules? |
| `pharma-ml-toolkit/src/pharmaml/ml/deepensemble.py` | py | 13,495 | source | shipped | keep | Deep ensembles the Precily way: diverse members, mean and spread. |
| `pharma-ml-toolkit/src/pharmaml/ml/diagnostics.py` | py | 37,496 | source | shipped | keep | Model & feature diagnostics: the yellowbrick concepts, re-derived. |
| `pharma-ml-toolkit/src/pharmaml/ml/drift.py` | py | 16,872 | source | shipped | keep | Distribution shift: has a new batch stopped looking like the training data? |
| `pharma-ml-toolkit/src/pharmaml/ml/drugresponse.py` | py | 80,066 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/ml/dta.py` | py | 15,329 | source | shipped | keep | Protein--ligand affinity features: DeepDTA encodings plus paired ECFP/AAC. |
| `pharma-ml-toolkit/src/pharmaml/ml/ebm.py` | py | 15,414 | source | shipped | keep | Explainable Boosting Machines — the interpret EBM concept on numpy. |
| `pharma-ml-toolkit/src/pharmaml/ml/evaluation.py` | py | 42,103 | source | shipped | keep | Model evaluation with structured, report-friendly result objects. |
| `pharma-ml-toolkit/src/pharmaml/ml/explain.py` | py | 90,727 | source | shipped | keep | SHAP explanations for fitted tree models (100x-154, 100x-160). |
| `pharma-ml-toolkit/src/pharmaml/ml/explainers.py` | py | 33,570 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/ml/file_split_audit.py` | py | 2,249 | source | shipped | keep | Text-preserving, read-only exact identifier audits across partition files.""" |
| `pharma-ml-toolkit/src/pharmaml/ml/fitting.py` | py | 16,615 | source | shipped | keep | Nonlinear least squares the scipy way: LM fitting, dose-response first. |
| `pharma-ml-toolkit/src/pharmaml/ml/formula.py` | py | 34,924 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/ml/from_scratch.py` | py | 39,882 | source | shipped | keep | From-scratch teaching classics: a step-activation perceptron, DBSCAN, mean |
| `pharma-ml-toolkit/src/pharmaml/ml/geometric.py` | py | 58,346 | source | shipped | keep | Geometric graph learning -- pytorch_geometric + DIG-xgraph, absorbed. |
| `pharma-ml-toolkit/src/pharmaml/ml/gnn.py` | py | 31,204 | source | shipped | keep | Graph neural networks — ``pyg-team/pytorch_geometric``'s message passing, |
| `pharma-ml-toolkit/src/pharmaml/ml/gnnxai.py` | py | 19,160 | source | shipped | keep | Graph explainability — DIG's ``xgraph`` and PyG's ``explain`` lineages, |
| `pharma-ml-toolkit/src/pharmaml/ml/harness.py` | py | 17,979 | source | shipped | keep | Offline sharded-training harness -- the ZeRO stages + EarlyStopping. |
| `pharma-ml-toolkit/src/pharmaml/ml/heldout_diagnostics.py` | py | 5,746 | source | shipped | keep | Descriptive held-out probability and distance diagnostics. |
| `pharma-ml-toolkit/src/pharmaml/ml/heldout_partition.py` | py | 3,127 | source | shipped | keep | Positional holdout partitioning and conservative subgroup row alignment. |
| `pharma-ml-toolkit/src/pharmaml/ml/hierarchical.py` | py | 17,325 | source | shipped | keep | Hierarchical Support Vector Regression (HSV / HSVR). |
| `pharma-ml-toolkit/src/pharmaml/ml/hpo.py` | py | 33,143 | source | shipped | keep | Offline hyperparameter optimization -- the TPE / SHA / Hyperband lineages. |
| `pharma-ml-toolkit/src/pharmaml/ml/hpo_presets.py` | py | 64,014 | source | shipped | keep | The hyperparameter recommendations layer (Part-3 §18.2/§18.3). |
| `pharma-ml-toolkit/src/pharmaml/ml/inferential.py` | py | 19,635 | source | shipped | keep | Inferential statistics scipy never grew -- the pingouin gaps. |
| `pharma-ml-toolkit/src/pharmaml/ml/interpolate.py` | py | 17,514 | source | shipped | keep | The scipy.interpolate core: three 1-D interpolators, gap filling. |
| `pharma-ml-toolkit/src/pharmaml/ml/interpret.py` | py | 71,611 | source | shipped | keep | The offline glass box -- InterpretML, absorbed. |
| `pharma-ml-toolkit/src/pharmaml/ml/lime.py` | py | 30,989 | source | shipped | keep | LIME tabular explanations, pure NumPy/sklearn (100x-174). |
| `pharma-ml-toolkit/src/pharmaml/ml/manifold.py` | py | 9,770 | source | shipped | keep | Manifold-learning embeddings (PDSH 05.10). |
| `pharma-ml-toolkit/src/pharmaml/ml/metalearn.py` | py | 18,085 | source | shipped | keep | TCRP's few-shot transfer: first-order MAML in plain NumPy. |
| `pharma-ml-toolkit/src/pharmaml/ml/model_card.py` | py | 14,848 | source | shipped | keep | Model cards: the provenance and honesty sheet for a saved model. |
| `pharma-ml-toolkit/src/pharmaml/ml/models.py` | py | 42,498 | source | shipped | keep | Unified model registry. |
| `pharma-ml-toolkit/src/pharmaml/ml/mpnn.py` | py | 28,724 | source | shipped | keep | The D-MPNN message-passing network, pure NumPy (100x-175). |
| `pharma-ml-toolkit/src/pharmaml/ml/multiobjective.py` | py | 33,375 | source | shipped | keep | Multi-objective hyperparameter optimization -- the Pareto study. |
| `pharma-ml-toolkit/src/pharmaml/ml/multiplicity.py` | py | 4,339 | source | shipped | keep | Multiple-comparison corrections for a family of p-values. |
| `pharma-ml-toolkit/src/pharmaml/ml/multiresponse.py` | py | 42,324 | source | shipped | keep | Generic multi-response (multi-output) regression -- part17 §5. |
| `pharma-ml-toolkit/src/pharmaml/ml/nested_classification.py` | py | 9,658 | source | shipped | keep | Nested logistic classification with explicit class and group fold checks.""" |
| `pharma-ml-toolkit/src/pharmaml/ml/neural.py` | py | 52,310 | source | shipped | keep | Deep-learning estimators for QSAR (PyTorch, scikit-learn compatible). |
| `pharma-ml-toolkit/src/pharmaml/ml/numpy_neural.py` | py | 35,612 | source | shipped | keep | Deep-learning estimators for QSAR on the toolkit's own autograd engine. |
| `pharma-ml-toolkit/src/pharmaml/ml/parallelism.py` | py | 8,020 | source | shipped | keep | The ONE ML resource-control policy (part23 §1.2). |
| `pharma-ml-toolkit/src/pharmaml/ml/persistence.py` | py | 17,525 | source | shipped | keep | Model persistence with provenance metadata. |
| `pharma-ml-toolkit/src/pharmaml/ml/pharmacogenomics.py` | py | 59,599 | source | shipped | keep | Pharmacogenomic association: five repositories, one analysis layer. |
| `pharma-ml-toolkit/src/pharmaml/ml/power.py` | py | 11,481 | source | shipped | keep | How many folds would it take to *resolve* a gap? |
| `pharma-ml-toolkit/src/pharmaml/ml/preprocessing.py` | py | 36,025 | source | shipped | keep | Data preprocessing for QSAR tables. |
| `pharma-ml-toolkit/src/pharmaml/ml/privacy.py` | py | 21,250 | source | shipped | keep | Differential privacy in plain NumPy: the mechanisms, the budget |
| `pharma-ml-toolkit/src/pharmaml/ml/probability_calibration.py` | py | 7,824 | source | shipped | keep | Held-out binary probability recalibration with three disjoint partitions.""" |
| `pharma-ml-toolkit/src/pharmaml/ml/provenance.py` | py | 5,776 | source | shipped | keep | Read-only experiment fingerprints and environment metadata. |
| `pharma-ml-toolkit/src/pharmaml/ml/pruning.py` | py | 14,772 | source | shipped | keep | Offline weight and channel pruning -- the torch.nn.utils.prune lineage. |
| `pharma-ml-toolkit/src/pharmaml/ml/quantization.py` | py | 15,620 | source | shipped | keep | Offline weight quantization -- NF4, int8 absmax, and LLM.int8(). |
| `pharma-ml-toolkit/src/pharmaml/ml/recommend.py` | py | 17,440 | source | shipped | keep | Collaborative filtering in plain NumPy: the recommender's core. |
| `pharma-ml-toolkit/src/pharmaml/ml/reinforce.py` | py | 29,278 | source | shipped | keep | Experimental reinforcement learning / sequential optimization. |
| `pharma-ml-toolkit/src/pharmaml/ml/research_audit.py` | py | 4,591 | source | shipped | keep | Data quality and exact split-overlap summaries for research workflows. |
| `pharma-ml-toolkit/src/pharmaml/ml/response_model.py` | py | 39,202 | source | shipped | keep | The drug-response recommender: CaDRReS's model, DeepResponse's harness. |
| `pharma-ml-toolkit/src/pharmaml/ml/rsm.py` | py | 78,645 | source | shipped | keep | Response Surface Methodology (RSM) -- part17 §6 (the R1 lane). |
| `pharma-ml-toolkit/src/pharmaml/ml/runboard.py` | py | 27,127 | source | shipped | keep | The offline run-trace board -- TensorBoard, absorbed. |
| `pharma-ml-toolkit/src/pharmaml/ml/sar.py` | py | 26,546 | source | shipped | keep | Structure-activity relationship analytics: MMP, activity cliffs, R-groups. |
| `pharma-ml-toolkit/src/pharmaml/ml/scaffold_coverage.py` | py | 5,016 | source | shipped | keep | Scaffold-aware coverage diagnostics — part13 §9.3's scaffold-aware |
| `pharma-ml-toolkit/src/pharmaml/ml/semi_supervised.py` | py | 45,962 | source | shipped | keep | Semi-supervised learning — profiting from the rows nobody labeled. |
| `pharma-ml-toolkit/src/pharmaml/ml/sequences.py` | py | 40,430 | source | shipped | keep | Timeseries forecasting: sliding windows and from-scratch RNNs. |
| `pharma-ml-toolkit/src/pharmaml/ml/signal.py` | py | 23,475 | source | shipped | keep | The scipy.signal core: peak finding and Savitzky-Golay smoothing. |
| `pharma-ml-toolkit/src/pharmaml/ml/split_audit.py` | py | 6,749 | source | shipped | keep | Exact-key overlap audits across data partitions. |
| `pharma-ml-toolkit/src/pharmaml/ml/splits.py` | py | 23,521 | source | shipped | keep | Train/test split strategies for QSAR data (round 179). |
| `pharma-ml-toolkit/src/pharmaml/ml/stacking.py` | py | 20,296 | source | shipped | keep | Out-of-fold (OOF) stacking for regression endpoints. |
| `pharma-ml-toolkit/src/pharmaml/ml/stats.py` | py | 32,285 | source | shipped | keep | Statistics for data science: tests, intervals, distributions. |
| `pharma-ml-toolkit/src/pharmaml/ml/studio_diagnostics.py` | py | 2,252 | source | shipped | keep | Isolated, read-only access to checkout-only reproducibility diagnostics.""" |
| `pharma-ml-toolkit/src/pharmaml/ml/subgroups.py` | py | 29,482 | source | shipped | keep | Subgroup (stratified) performance audit: where does the model quietly fail? |
| `pharma-ml-toolkit/src/pharmaml/ml/surrogate.py` | py | 22,100 | source | shipped | keep | Local surrogate explanations — the lime and DALEX concepts on numpy. |
| `pharma-ml-toolkit/src/pharmaml/ml/tensors.py` | py | 42,757 | source | shipped | keep | Tensors and the from-scratch training loop (the Chollet foundations). |
| `pharma-ml-toolkit/src/pharmaml/ml/timeseries.py` | py | 25,639 | source | shipped | keep | The time-series core: correlation structure, decomposition, |
| `pharma-ml-toolkit/src/pharmaml/ml/training.py` | py | 46,206 | source | shipped | keep | Training, hyperparameter search and model comparison. |
| `pharma-ml-toolkit/src/pharmaml/ml/training_provenance.py` | py | 8,763 | source | shipped | keep | Opt-in observed CLI training records and read-only record comparison. |
| `pharma-ml-toolkit/src/pharmaml/ml/transformer.py` | py | 30,754 | source | shipped | keep | Tabular Transformer estimators (PyTorch) — part18 §5.4. |
| `pharma-ml-toolkit/src/pharmaml/ml/tuner.py` | py | 98,699 | source | shipped | keep | Keras-tuner-style hyperparameter search for scikit-compatible models. |
| `pharma-ml-toolkit/src/pharmaml/ml/umap.py` | py | 28,299 | source | shipped | keep | UMAP -- lmcinnes/umap, absorbed offline (numpy + scipy + sklearn). |
| `pharma-ml-toolkit/src/pharmaml/ml/umap_lite.py` | py | 13,704 | source | shipped | keep | A pure-NumPy UMAP: fuzzy-simplicial set + force-directed embedding. |
| `pharma-ml-toolkit/src/pharmaml/ml/uncertainty_workbench.py` | py | 13,737 | source | shipped | keep | Explicit held-out regression and classification uncertainty workflows. |
| `pharma-ml-toolkit/src/pharmaml/ml/unsupervised.py` | py | 36,890 | source | shipped | keep | Unsupervised analysis: PCA, k-means, Gaussian mixtures and KDE. |
| `pharma-ml-toolkit/src/pharmaml/ml/validation_workbench.py` | py | 6,903 | source | shipped | keep | Narrow, nested-CV ridge regression validation with fold-local preprocessing.""" |
| `pharma-ml-toolkit/src/pharmaml/ml/visiblenet.py` | py | 38,482 | source | shipped | keep | DrugCell's visible neural network: the ontology as architecture. |
| `pharma-ml-toolkit/src/pharmaml/ml/xai.py` | py | 92,486 | source | shipped | keep | The offline attribution engine -- four interpretability repos, absorbed. |
| `pharma-ml-toolkit/src/pharmaml/pharma/__init__.py` | py | 2,537 | source | shipped | keep | Pharmaceutical calculations: units, PK, PD, dosage design, regulatory-approval filtering.""" |
| `pharma-ml-toolkit/src/pharmaml/pharma/approvals.py` | py | 8,133 | source | shipped | keep | Regulatory-approval filtering over drug interaction tables. |
| `pharma-ml-toolkit/src/pharmaml/pharma/compartment.py` | py | 10,656 | source | shipped | keep | Compartmental PK by numerical ODE integration: the RK4 engine. |
| `pharma-ml-toolkit/src/pharmaml/pharma/diagnostics.py` | py | 17,027 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/pharma/dosage.py` | py | 11,097 | source | shipped | keep | Dosage-regimen design and adjustment. |
| `pharma-ml-toolkit/src/pharmaml/pharma/events.py` | py | 32,463 | source | shipped | keep | Dosing-event semantics: EVID records, addl/until expansion, infusions, steady state. |
| `pharma-ml-toolkit/src/pharmaml/pharma/eventtable.py` | py | 19,860 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/pharma/fih.py` | py | 24,345 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/pharma/lincmt.py` | py | 28,194 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/pharma/nlme.py` | py | 43,731 | source | shipped | keep | Nonlinear mixed-effects population PK -- the nlmixr2 concepts. |
| `pharma-ml-toolkit/src/pharmaml/pharma/odesim.py` | py | 47,783 | source | shipped | keep | ODE-based PK/PD simulation — the mrgsolve and RxODE concepts on numpy. |
| `pharma-ml-toolkit/src/pharmaml/pharma/pbpk.py` | py | 45,371 | source | shipped | keep | The Open-Systems-Pharmacology absorption: PBPK as data, as ODEs, as DDI. |
| `pharma-ml-toolkit/src/pharmaml/pharma/pd.py` | py | 8,058 | source | shipped | keep | Pharmacodynamic models (Emax family, linear, inhibitory). |
| `pharma-ml-toolkit/src/pharmaml/pharma/pk.py` | py | 14,449 | source | shipped | keep | Pharmacokinetic calculations (non-compartmental + 1-compartment). |
| `pharma-ml-toolkit/src/pharmaml/pharma/pkpd.py` | py | 71,495 | source | shipped | keep | Compartmental PK/PD simulation: ODE engine, event tables, terminal-phase |
| `pharma-ml-toolkit/src/pharmaml/pharma/pkstats.py` | py | 26,287 | source | shipped | keep | Trial statistics for PK data: bioequivalence, dose proportionality, |
| `pharma-ml-toolkit/src/pharmaml/pharma/poppk.py` | py | 19,943 | source | shipped | keep | The Pharmacometrics_Portfolio absorption: popPK diagnostics in NumPy. |
| `pharma-ml-toolkit/src/pharmaml/pharma/tissue.py` | py | 33,171 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/pharma/units.py` | py | 8,235 | source | shipped | keep | Unit conversions and molar-mass arithmetic. |
| `pharma-ml-toolkit/src/pharmaml/pkpd/__init__.py` | py | 7,797 | source | shipped | keep | PK/PD engines: ODEs, compartments, population NLME, PBPK, DDI. |
| `pharma-ml-toolkit/src/pharmaml/pkpd/_physiology_data.py` | py | 42,896 | source | shipped | keep | Static PK-Sim physiology tables — generated, do not edit by hand. |
| `pharma-ml-toolkit/src/pharmaml/pkpd/compartments.py` | py | 13,724 | source | shipped | keep | Exact linear compartment models via the matrix exponential (linCmt). |
| `pharma-ml-toolkit/src/pharmaml/pkpd/compounds.py` | py | 9,230 | source | shipped | keep | PBPK compound parameter sets: digoxin and the itraconazole chain. |
| `pharma-ml-toolkit/src/pharmaml/pkpd/ddi.py` | py | 13,950 | source | shipped | keep | DDI qualification: ratios, GMFE, Guest limits, FDA classification. |
| `pharma-ml-toolkit/src/pharmaml/pkpd/diagnostics.py` | py | 11,860 | source | shipped | keep | Pharmacometric diagnostics: VPC, bootstrap, operating characteristics. |
| `pharma-ml-toolkit/src/pharmaml/pkpd/events.py` | py | 29,568 | source | shipped | keep | The mrgsolve / rxode2 event grammar over the toolkit's ODE engine. |
| `pharma-ml-toolkit/src/pharmaml/pkpd/nca_ext.py` | py | 16,967 | source | shipped | keep | Non-compartmental extensions: pkpdutils' NCA beyond the trapezoid. |
| `pharma-ml-toolkit/src/pharmaml/pkpd/ode.py` | py | 14,173 | source | shipped | keep | ODE engine with pharmacokinetic dosing events (RxODE/pkpdutils semantics). |
| `pharma-ml-toolkit/src/pharmaml/pkpd/osplib.py` | py | 8,186 | source | shipped | keep | The OSP PBPK model library registry (40 released models, v12.3). |
| `pharma-ml-toolkit/src/pharmaml/pkpd/pbpk.py` | py | 18,164 | source | shipped | keep | Minimal PBPK: five compartments, IVIVE, well-stirred liver, DDI math. |
| `pharma-ml-toolkit/src/pharmaml/pkpd/physiology.py` | py | 26,660 | source | shipped | keep | PK-Sim's static physiology layer: species, ontogeny, Kp methods, IVIVE. |
| `pharma-ml-toolkit/src/pharmaml/pkpd/population.py` | py | 22,536 | source | shipped | keep | Population NLME estimation: FOCEi-lite with nlmixr2 conventions. |
| `pharma-ml-toolkit/src/pharmaml/pkpd/pregnancy.py` | py | 9,420 | source | shipped | keep | Maternal--fetal PK: the OSP pregnancy models' transferable core. |
| `pharma-ml-toolkit/src/pharmaml/pkpd/sensitivity.py` | py | 19,326 | source | shipped | keep | OSPSuite-R semantics: PK registry, sensitivity, individual characteristics. |
| `pharma-ml-toolkit/src/pharmaml/profiling.py` | py | 29,899 | source | shipped | keep | Dataset & column profiling: the fg-data-profiling concepts, re-derived. |
| `pharma-ml-toolkit/src/pharmaml/py.typed` | typed | 0 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/studio/__init__.py` | py | 2,775 | source | shipped | keep | The pharmaml.studio package — Studio-side persistence for part5 §11. |
| `pharma-ml-toolkit/src/pharmaml/studio/capability_registry.py` | py | 22,929 | source | shipped | keep | The complete capability registry (part6 §6, Phase 2). |
| `pharma-ml-toolkit/src/pharmaml/studio/comparison.py` | py | 15,833 | source | shipped | keep | §17C — experiment comparison over the Studio's saved runs. |
| `pharma-ml-toolkit/src/pharmaml/studio/evidence.py` | py | 21,096 | source | shipped | keep | Per-card evidence for the §11 nine-card previews — real or precisely empty. |
| `pharma-ml-toolkit/src/pharmaml/studio/glossary.py` | py | 13,136 | source | shipped | keep | Contextual scientific help (part6 §17 F, Phase 5). |
| `pharma-ml-toolkit/src/pharmaml/studio/pipelines.py` | py | 32,806 | source | shipped | keep | Sequential workflow pipelines + the §17A template library. |
| `pharma-ml-toolkit/src/pharmaml/studio/plot_coverage.py` | py | 6,447 | source | shipped | keep | The plot-coverage registry (part8 §4.2). |
| `pharma-ml-toolkit/src/pharmaml/studio/reports.py` | py | 16,164 | source | shipped | keep | §17D — structured scientific reports from saved runs. |
| `pharma-ml-toolkit/src/pharmaml/studio/runs.py` | py | 7,096 | source | shipped | keep | Persisted Studio run records — part5 §11's "actual saved runs" home. |
| `pharma-ml-toolkit/src/pharmaml/studio/workspace.py` | py | 12,839 | source | shipped | keep | The shared project/session workspace (part6 §8, Phase 4). |
| `pharma-ml-toolkit/src/pharmaml/utils/__init__.py` | py | 1,533 | source | shipped | keep | Shared I/O, validation and checkpointing helpers.""" |
| `pharma-ml-toolkit/src/pharmaml/utils/checkpoint_schema.py` | py | 26,945 | source | shipped | keep | Part 5 §13 — the resumable-operation checkpoint schema (envelope v2). |
| `pharma-ml-toolkit/src/pharmaml/utils/checkpoints.py` | py | 14,233 | source | shipped | keep | Durable checkpoints for long-running jobs (MASTER_PROMPT Part-3 §20). |
| `pharma-ml-toolkit/src/pharmaml/utils/compute.py` | py | 54,850 | source | shipped | keep | joblib's three conveniences as readable pure Python (utils/compute). |
| `pharma-ml-toolkit/src/pharmaml/utils/identifier_table.py` | py | 2,414 | source | shipped | keep | Strict tabular reader preserving identifier text for split-aware workflows.""" |
| `pharma-ml-toolkit/src/pharmaml/utils/io.py` | py | 29,085 | source | shipped | keep | Robust tabular and filesystem I/O. |
| `pharma-ml-toolkit/src/pharmaml/utils/profile.py` | py | 13,342 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/utils/progress.py` | py | 3,975 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/utils/reshape.py` | py | 20,788 | source | shipped | keep | Validated table reshaping for the Datasets workspace (part8 r9). |
| `pharma-ml-toolkit/src/pharmaml/utils/resources.py` | py | 7,196 | source | shipped | keep | Memory-aware execution presets (part6 §17 E, Phase 5). |
| `pharma-ml-toolkit/src/pharmaml/utils/validation.py` | py | 8,905 | source | shipped | keep | Input validation guards. |
| `pharma-ml-toolkit/src/pharmaml/viz/__init__.py` | py | 9,840 | source | shipped | keep | Visual output for every PharmaML domain — plots, tables, HTML reports. |
| `pharma-ml-toolkit/src/pharmaml/viz/_compat.py` | py | 7,650 | source | shipped | keep | Matplotlib backend helpers — lazy, headless-safe, format-aware. |
| `pharma-ml-toolkit/src/pharmaml/viz/_palette_data.py` | py | 28,502 | source | shipped | keep | Color data tables for the five visualization repositories (100x-170). |
| `pharma-ml-toolkit/src/pharmaml/viz/chem_plots.py` | py | 20,648 | source | shipped | keep | Visual cheminformatics output — descriptor landscapes and similarity. |
| `pharma-ml-toolkit/src/pharmaml/viz/colors.py` | py | 17,270 | source | shipped | keep | Color parsing, colormaps and palettes -- matplotlib, bokeh and plotly's |
| `pharma-ml-toolkit/src/pharmaml/viz/coverage.py` | py | 7,574 | source | shipped | keep | The five-visualization-repository coverage audit (100x-170). |
| `pharma-ml-toolkit/src/pharmaml/viz/dashlite.py` | py | 48,347 | source | shipped | keep | dash's reactive core, absorbed as a headless engine (100x-170). |
| `pharma-ml-toolkit/src/pharmaml/viz/diagnostics.py` | py | 12,783 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/viz/docking_plots.py` | py | 31,458 | source | shipped | keep | Visual molecular-docking output — energy landscapes and rankings. |
| `pharma-ml-toolkit/src/pharmaml/viz/export.py` | py | 34,704 | source | shipped | keep | First-class image export: PNG, SVG, TIFF and JPEG (Part-3 §17). |
| `pharma-ml-toolkit/src/pharmaml/viz/figures.py` | py | 28,084 | source | shipped | keep | plotly.py's figure model and express transforms, plus bokeh's data |
| `pharma-ml-toolkit/src/pharmaml/viz/generative_plots.py` | py | 28,998 | source | shipped | keep | Visual generative-design output — the optimiser's own learning curves. |
| `pharma-ml-toolkit/src/pharmaml/viz/interactive.py` | py | 61,478 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/viz/md_plots.py` | py | 21,343 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/viz/ml_plots.py` | py | 176,943 | source | shipped | keep | Visual diagnostics for machine-learning results. |
| `pharma-ml-toolkit/src/pharmaml/viz/multiobjective_plots.py` | py | 3,567 | source | shipped | keep | Visualization of multi-objective hyperparameter studies.""" |
| `pharma-ml-toolkit/src/pharmaml/viz/palettes.py` | py | 20,219 | source | shipped | keep | seaborn's palette generators, absorbed natively (100x-170). |
| `pharma-ml-toolkit/src/pharmaml/viz/pharma_plots.py` | py | 11,294 | source | shipped | keep | Visual pharmacokinetic output — profiles and dosing regimens. |
| `pharma-ml-toolkit/src/pharmaml/viz/qt_backend.py` | py | 6,340 | source | shipped | keep | Optional Qt backend detection (the PySide6 probe pattern). |
| `pharma-ml-toolkit/src/pharmaml/viz/report.py` | py | 50,857 | source | shipped | keep | Multi-format output of results — HTML/PDF/Word reports and exportable tables. |
| `pharma-ml-toolkit/src/pharmaml/viz/scales.py` | py | 20,317 | source | shipped | keep | matplotlib's normalization, ticker and scale math, absorbed natively |
| `pharma-ml-toolkit/src/pharmaml/viz/statplots.py` | py | 33,893 | source | shipped | keep | - |
| `pharma-ml-toolkit/src/pharmaml/workflow/__init__.py` | py | 2,168 | source | shipped | keep | The lightweight Scientific Workflow Engine (part13 Phase 6, §8 — |
| `pharma-ml-toolkit/src/pharmaml/workflow/contracts.py` | py | 14,874 | source | shipped | keep | The typed step contracts of the lightweight Scientific Workflow |
| `pharma-ml-toolkit/src/pharmaml/workflow/engine.py` | py | 23,279 | source | shipped | keep | The graph machinery of the lightweight Scientific Workflow Engine |
| `pharma-ml-toolkit/src/pharmaml/workflow/runners.py` | py | 17,696 | source | shipped | keep | The step runners of the lightweight Scientific Workflow Engine |
| `pharma-ml-toolkit/src/pharmaml/workflow/templates.py` | py | 7,813 | source | shipped | keep | The built-in workflow templates (part13 Phase 6, §8 — the |

### 4.6 toolkit-frontend (224 files)

*References:* Built by Vite (`frontend/package.json` scripts); typed by tsc; tested by the vitest component lane + the Python drift guards `tests/test_frontend_*.py`. CI: ci.yml component lane + the release runner's frontend gates.

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `pharma-ml-toolkit/frontend/.gitignore` | gitignore | 28 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/README.md` | md | 3,518 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/index.html` | html | 2,215 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/package-lock.json` | json | 146,663 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/package.json` | json | 1,656 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/public/brand-mark.svg` | svg | 617 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/public/favicon.svg` | svg | 565 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/app/App.tsx` | tsx | 4,784 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/app/StartupGate.tsx` | tsx | 8,360 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/app/__tests__/App.test.tsx` | tsx | 8,142 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/app/__tests__/StartupGate.test.tsx` | tsx | 10,628 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/app/__tests__/stage_d_width_guard.test.tsx` | tsx | 3,571 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/app/__tests__/workspaces.test.ts` | ts | 1,710 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/app/workspaces.ts` | ts | 3,612 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/brand/MineralMark.tsx` | tsx | 2,304 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/brand/__tests__/MineralMark.test.tsx` | tsx | 2,050 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/charts/PlotlyFigure.tsx` | tsx | 23,000 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/charts/__tests__/PlotlyFigure.test.tsx` | tsx | 11,481 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/demo/DemoDataSection.tsx` | tsx | 15,527 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/demo/__tests__/DemoDataSection.test.tsx` | tsx | 7,980 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/docking/GridBoxViewer.tsx` | tsx | 37,560 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/docking/__tests__/GridBoxViewer.test.tsx` | tsx | 11,987 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/evaluation/CalibrationChart.tsx` | tsx | 4,530 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/evaluation/ClassMetricsTable.tsx` | tsx | 3,940 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/evaluation/ConfusionChart.tsx` | tsx | 7,804 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/evaluation/EvalRowInspector.tsx` | tsx | 4,314 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/evaluation/EvaluationCharts.tsx` | tsx | 8,900 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/evaluation/ParityChart.tsx` | tsx | 3,881 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/evaluation/PrCurveChart.tsx` | tsx | 5,227 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/evaluation/QqPlotChart.tsx` | tsx | 4,283 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/evaluation/ResidualHistogramChart.tsx` | tsx | 3,613 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/evaluation/RocCurveChart.tsx` | tsx | 4,607 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/evaluation/__tests__/EvaluationCharts.test.tsx` | tsx | 24,295 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/evaluation/exportRows.ts` | ts | 2,410 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/evaluation/formatValue.ts` | ts | 474 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/help/HelpTerm.tsx` | tsx | 5,550 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/help/__tests__/HelpTerm.test.tsx` | tsx | 4,535 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/inputs/SuggestedValueInput.tsx` | tsx | 8,643 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/inputs/__tests__/SuggestedValueInput.test.tsx` | tsx | 6,305 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/layout/WorkspaceNav.tsx` | tsx | 2,332 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/layout/WorkspaceShell.tsx` | tsx | 1,274 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/molecular3d/Molecule3D.tsx` | tsx | 22,288 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/quality/DataQualityCard.tsx` | tsx | 9,758 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/quality/__tests__/DataQualityCard.test.tsx` | tsx | 6,308 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/registry/ModelRegistry.tsx` | tsx | 30,373 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/registry/__tests__/ModelRegistry.test.tsx` | tsx | 12,905 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/runs/RunLineage.tsx` | tsx | 18,325 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/runs/__tests__/RunLineage.test.tsx` | tsx | 11,775 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/settings/JobCompletionToasts.tsx` | tsx | 3,315 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/settings/SettingsEntry.tsx` | tsx | 2,371 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/settings/SettingsPanel.tsx` | tsx | 13,745 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/settings/__tests__/ExecutionPresets.test.tsx` | tsx | 4,746 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/settings/__tests__/JobCompletionToasts.test.tsx` | tsx | 4,055 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/settings/__tests__/SettingsPanel.test.tsx` | tsx | 6,505 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/system/CapabilityCensusCard.tsx` | tsx | 7,659 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/system/DatabasePreferences.tsx` | tsx | 13,564 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/system/DiagnosticsCard.tsx` | tsx | 17,327 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/system/JobCenterCard.tsx` | tsx | 14,466 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/system/ResourceMonitor.tsx` | tsx | 19,326 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/system/StartupRecoveryNotice.tsx` | tsx | 3,413 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/system/__tests__/CapabilityCensusCard.test.tsx` | tsx | 6,582 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/system/__tests__/DatabasePreferences.test.tsx` | tsx | 10,267 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/system/__tests__/DiagnosticsCard.test.tsx` | tsx | 9,369 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/system/__tests__/JobCenterCard.test.tsx` | tsx | 8,804 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/system/__tests__/ResourceMonitor.test.tsx` | tsx | 14,643 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/system/__tests__/StartupRecoveryNotice.test.tsx` | tsx | 3,290 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/training/LossCurveChart.tsx` | tsx | 5,474 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/training/__tests__/LossCurveChart.test.tsx` | tsx | 8,020 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/ui/__tests__/atoms.test.tsx` | tsx | 4,587 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/components/ui/button.tsx` | tsx | 1,737 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/ui/card.tsx` | tsx | 1,409 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/components/ui/tabs.tsx` | tsx | 1,584 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/features/datasets/DatasetsPage.tsx` | tsx | 147,020 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/features/datasets/__tests__/DatasetsPage.test.tsx` | tsx | 76,053 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/datasets/__tests__/StageDSuggestedInputs.test.tsx` | tsx | 8,521 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/dl/DLPage.tsx` | tsx | 220,401 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/features/dl/__tests__/CnnAutoencoderLane.test.tsx` | tsx | 16,876 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/dl/__tests__/EfficiencyLane.test.tsx` | tsx | 14,045 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/dl/__tests__/EvaluateStageCharts.test.tsx` | tsx | 11,268 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/dl/__tests__/GnnExplainLane.test.tsx` | tsx | 14,901 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/dl/__tests__/GnnLane.test.tsx` | tsx | 12,938 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/dl/__tests__/MpnnLane.test.tsx` | tsx | 11,183 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/dl/__tests__/StageDSuggestedInputs.test.tsx` | tsx | 12,595 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/dl/__tests__/TuneLane.test.tsx` | tsx | 14,941 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/docking/DockingPage.tsx` | tsx | 183,907 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/features/docking/__tests__/CampaignLane.test.tsx` | tsx | 9,362 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/docking/__tests__/DockFigureLane.test.tsx` | tsx | 7,999 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/docking/__tests__/GridBoxSuggestedInputs.test.tsx` | tsx | 11,183 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/docking/__tests__/PosePlifCharts.test.tsx` | tsx | 14,135 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/docking/__tests__/ReceptorFormatLane.test.tsx` | tsx | 6,632 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/docking/__tests__/StageDSuggestedInputs.test.tsx` | tsx | 7,199 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/docking/__tests__/StructureImportLane.test.tsx` | tsx | 11,422 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/generative/GenerativePage.tsx` | tsx | 191,446 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/features/generative/__tests__/FeatureGenerativeLane.test.tsx` | tsx | 11,950 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/generative/__tests__/MctsLane.test.tsx` | tsx | 9,826 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/generative/__tests__/MetricsLane.test.tsx` | tsx | 9,541 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/generative/__tests__/OperatorModesLane.test.tsx` | tsx | 7,623 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/generative/__tests__/ResultCharts.test.tsx` | tsx | 24,044 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/generative/__tests__/RlLane.test.tsx` | tsx | 8,321 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/generative/__tests__/SelfiesLane.test.tsx` | tsx | 9,807 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/generative/__tests__/StageDSuggestedInputs.test.tsx` | tsx | 12,529 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/introduction/IntroductionPage.tsx` | tsx | 25,591 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/features/introduction/__tests__/IntroductionPage.test.tsx` | tsx | 9,675 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/md/MDPage.tsx` | tsx | 170,684 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/features/md/__tests__/CvSeriesCard.test.tsx` | tsx | 10,382 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/md/__tests__/HbondTimelineCard.test.tsx` | tsx | 12,468 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/md/__tests__/MovingAverageWindowLane.test.tsx` | tsx | 7,513 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/md/__tests__/PlifOccupancyCard.test.tsx` | tsx | 10,303 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/md/__tests__/RdfDihedralLane.test.tsx` | tsx | 11,851 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/md/__tests__/ResultCharts.test.tsx` | tsx | 14,016 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/md/__tests__/SuggestedAnalysisOptions.test.tsx` | tsx | 7,172 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/md/__tests__/TrajectoryUploadLane.test.tsx` | tsx | 6,833 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/MLPage.tsx` | tsx | 460,813 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/UnsupervisedLearningLane.tsx` | tsx | 39,035 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/AdDistanceBoxLane.test.tsx` | tsx | 13,556 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/AdWilliamsScatterLane.test.tsx` | tsx | 19,666 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/AdmetLane.test.tsx` | tsx | 11,563 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/ConformalLane.test.tsx` | tsx | 17,318 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/DriftLane.test.tsx` | tsx | 16,481 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/DrugResponseLane.test.tsx` | tsx | 23,392 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/DtaLane.test.tsx` | tsx | 14,692 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/MultiobjectiveLane.test.tsx` | tsx | 34,878 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/MultiresponseLane.test.tsx` | tsx | 44,181 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/PharmacogenomicsLane.test.tsx` | tsx | 25,295 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/RepurposingLane.test.tsx` | tsx | 18,167 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/RsmLane.test.tsx` | tsx | 33,752 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/StageDParamsTables.test.tsx` | tsx | 13,887 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/StageDSuggestedInputs.test.tsx` | tsx | 13,011 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/TrainSplitLane.test.tsx` | tsx | 13,913 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/UnsupervisedMethodsLane.test.tsx` | tsx | 13,409 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/UnsupervisedReinforceLane.test.tsx` | tsx | 11,567 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/ml/__tests__/WorkflowBuilderLane.test.tsx` | tsx | 41,142 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/pkpd/PKPDPage.tsx` | tsx | 159,254 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/features/pkpd/__tests__/DatasetBridgeLane.test.tsx` | tsx | 10,321 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/pkpd/__tests__/DdiVerdictCard.test.tsx` | tsx | 9,969 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/pkpd/__tests__/NlmeEstimationCard.test.tsx` | tsx | 6,372 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/pkpd/__tests__/OdeModelCard.test.tsx` | tsx | 5,760 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/pkpd/__tests__/SensitivityTornadoCard.test.tsx` | tsx | 9,889 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/pkpd/__tests__/StageDSuggestedInputs.test.tsx` | tsx | 6,492 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/visualization/VisualizationPage.tsx` | tsx | 103,382 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/features/visualization/__tests__/DatasetColumnBridge.test.tsx` | tsx | 12,768 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/visualization/__tests__/InteractiveFigureLane.test.tsx` | tsx | 12,429 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/visualization/__tests__/StageDExplanationsAndWidth.test.tsx` | tsx | 9,750 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/visualization/__tests__/StatMatrixKinds.test.tsx` | tsx | 10,087 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/features/visualization/__tests__/VisualizationPage.test.tsx` | tsx | 11,858 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/hooks/useJobTracking.ts` | ts | 4,511 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/hooks/useSettings.ts` | ts | 775 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/lib/utils.ts` | ts | 298 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/lib/version.ts` | ts | 366 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/main.tsx` | tsx | 809 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/api/__tests__/startup.test.ts` | ts | 8,019 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/api/client.ts` | ts | 4,669 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/api/startup.ts` | ts | 11,848 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/artifacts/client.ts` | ts | 7,656 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/capabilities/__tests__/capabilities-client.test.ts` | ts | 3,446 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/capabilities/client.ts` | ts | 5,386 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/chemistry/client.ts` | ts | 19,083 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/database/client.ts` | ts | 10,734 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/datasets/__tests__/client.test.ts` | ts | 4,319 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/datasets/client.ts` | ts | 19,835 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/dl/__tests__/dl-efficiency.test.ts` | ts | 6,791 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/dl/__tests__/dl-tune.test.ts` | ts | 7,241 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/dl/__tests__/gnn-explain.test.ts` | ts | 5,991 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/dl/__tests__/mpnn-client.test.ts` | ts | 5,551 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/dl/client.ts` | ts | 81,058 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/docking/__tests__/campaign-client.test.ts` | ts | 4,568 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/docking/__tests__/gridBox.test.ts` | ts | 7,948 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/docking/client.ts` | ts | 55,325 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/docking/gridBox.ts` | ts | 10,236 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/generative/__tests__/mcts-client.test.ts` | ts | 3,912 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/generative/__tests__/rl-client.test.ts` | ts | 3,808 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/generative/client.ts` | ts | 54,202 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/glossary/__tests__/glossary-client.test.ts` | ts | 3,568 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/glossary/client.ts` | ts | 3,646 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/jobs/client.ts` | ts | 2,779 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/jobs/tracker.ts` | ts | 11,114 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/jobs/types.ts` | ts | 3,954 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/md/__tests__/cv-client.test.ts` | ts | 4,550 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/md/__tests__/hbond-client.test.ts` | ts | 6,639 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/md/__tests__/plif-client.test.ts` | ts | 5,531 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/md/client.ts` | ts | 72,938 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/ml/__tests__/ad-distance-box.test.ts` | ts | 6,778 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/ml/__tests__/drift.test.ts` | ts | 7,933 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/ml/__tests__/model-evaluation.test.ts` | ts | 8,654 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/ml/__tests__/registry.test.ts` | ts | 5,878 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/ml/__tests__/train-split.test.ts` | ts | 3,991 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/ml/client.ts` | ts | 269,220 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/ml/unsupervised.ts` | ts | 20,896 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/molecular3d/pdbqt.ts` | ts | 10,633 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/pkpd/__tests__/ddi-client.test.ts` | ts | 11,088 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/pkpd/__tests__/sensitivity-client.test.ts` | ts | 9,257 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/pkpd/client.ts` | ts | 70,834 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/quality/__tests__/types.test.ts` | ts | 5,926 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/quality/client.ts` | ts | 2,005 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/quality/types.ts` | ts | 7,225 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/runs/__tests__/client.test.ts` | ts | 13,828 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/runs/client.ts` | ts | 3,095 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/runs/types.ts` | ts | 17,120 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/samples/client.ts` | ts | 4,771 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/settings/__tests__/store.test.ts` | ts | 7,075 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/settings/store.ts` | ts | 10,492 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/settings/types.ts` | ts | 2,994 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/system/__tests__/client.test.ts` | ts | 8,409 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/system/__tests__/diagnostics.test.ts` | ts | 9,901 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/system/__tests__/panelState.test.ts` | ts | 2,784 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/system/__tests__/presets.test.ts` | ts | 4,629 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/system/client.ts` | ts | 2,904 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/system/diagnostics.ts` | ts | 14,546 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/system/panelState.ts` | ts | 3,899 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/system/presets.ts` | ts | 5,355 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/system/types.ts` | ts | 10,852 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/visualization/client.ts` | ts | 46,900 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/websocket/__tests__/client.test.ts` | ts | 16,169 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/frontend/src/services/websocket/client.ts` | ts | 15,942 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/services/websocket/events.ts` | ts | 3,111 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/styles/globals.css` | css | 5,618 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/test/setup.ts` | ts | 331 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/types/api.d.ts` | ts | 389,013 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/types/plotly.d.ts` | ts | 1,221 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/src/vite-env.d.ts` | ts | 413 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/tsconfig.json` | json | 684 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/vite.config.ts` | ts | 2,426 | source | shipped | keep | - |
| `pharma-ml-toolkit/frontend/vitest.config.ts` | ts | 1,640 | source | shipped | keep | - |

### 4.7 toolkit-host (9 files)

*References:* Compiled by cargo (the release runner is the only cargo environment -- no rustc in the dev sandbox). Static-pinned by `tests/test_windows_pipeline.py`. tauri.conf.json wires the sidecar + resources.

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `pharma-ml-toolkit/src-tauri/Cargo.toml` | toml | 1,307 | source | shipped (host) | keep | - |
| `pharma-ml-toolkit/src-tauri/build.rs` | rs | 39 | source | shipped (host) | keep | - |
| `pharma-ml-toolkit/src-tauri/capabilities/default.json` | json | 494 | source | shipped (host) | keep | - |
| `pharma-ml-toolkit/src-tauri/src/backend_manager.rs` | rs | 26,534 | source | shipped (host) | keep | - |
| `pharma-ml-toolkit/src-tauri/src/commands.rs` | rs | 2,375 | source | shipped (host) | keep | - |
| `pharma-ml-toolkit/src-tauri/src/lib.rs` | rs | 3,055 | source | shipped (host) | keep | - |
| `pharma-ml-toolkit/src-tauri/src/main.rs` | rs | 285 | source | shipped (host) | keep | - |
| `pharma-ml-toolkit/src-tauri/src/security.rs` | rs | 2,658 | source | shipped (host) | keep | - |
| `pharma-ml-toolkit/src-tauri/tauri.conf.json` | json | 1,479 | source | shipped (host) | keep | - |

### 4.8 toolkit-tests (309 files)

*References:* Discovered by pytest testpaths (`tests/`); the ten-chunk gate runs them in legs; CI: ci.yml backend gate + the release runner. Never shipped in the zip.

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `pharma-ml-toolkit/tests/__init__.py` | py | 45 | test | no (test lane) | keep | The toolkit test package (root suite).""" |
| `pharma-ml-toolkit/tests/api/__init__.py` | py | 0 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/tests/api/test_admet.py` | py | 7,876 | test | no (test lane) | keep | part13 Phase 5's next remainder item — the ADMET API lane over the |
| `pharma-ml-toolkit/tests/api/test_artifact_cors_exposure.py` | py | 6,413 | test | no (test lane) | keep | Part23 §1.4 / §10.2 — the artifact digest contract under the REAL |
| `pharma-ml-toolkit/tests/api/test_backend_service.py` | py | 28,113 | test | no (test lane) | keep | part10 Phase Six opening — the local FastAPI backend service. |
| `pharma-ml-toolkit/tests/api/test_chemistry_compute_rejects.py` | py | 3,200 | test | no (test lane) | keep | part23 §2.1 — the compute lane's honest per-row reject accounting. |
| `pharma-ml-toolkit/tests/api/test_contracts.py` | py | 4,081 | test | no (test lane) | keep | part11 Phase Twelve §12.2 — the OpenAPI contract as the single DTO |
| `pharma-ml-toolkit/tests/api/test_data_quality.py` | py | 16,048 | test | no (test lane) | keep | The part16 §15.4 data-quality lane -- the API proof. |
| `pharma-ml-toolkit/tests/api/test_datasets_endpoint.py` | py | 12,820 | test | no (test lane) | keep | DS-5 (the roadmap's row 24) — the pIC50 endpoint-preparation lane. |
| `pharma-ml-toolkit/tests/api/test_datasets_ml_artifacts.py` | py | 84,093 | test | no (test lane) | keep | The part11 Datasets/ML workflow's API and artifact surface. |
| `pharma-ml-toolkit/tests/api/test_datasets_molecules.py` | py | 6,186 | test | no (test lane) | keep | DS-4 (the roadmap's row 23) — the molecule-file ingestion lane. |
| `pharma-ml-toolkit/tests/api/test_dl_architectures.py` | py | 23,925 | test | no (test lane) | keep | part18 §5/§9 — the DL architecture expansion's API pins. |
| `pharma-ml-toolkit/tests/api/test_dl_efficiency.py` | py | 11,982 | test | no (test lane) | keep | DL-3 (the roadmap's row 15) — ``POST /api/v1/dl/efficiency``. |
| `pharma-ml-toolkit/tests/api/test_dl_gnn_explain.py` | py | 8,791 | test | no (test lane) | keep | DL-2 (the roadmap's row 14) — ``POST /api/v1/dl/gnn-explain``. |
| `pharma-ml-toolkit/tests/api/test_dl_mpnn.py` | py | 13,193 | test | no (test lane) | keep | DL-4 (the roadmap's row 16) — ``POST /api/v1/dl/mpnn-train`` + |
| `pharma-ml-toolkit/tests/api/test_dl_semi_generative.py` | py | 39,120 | test | no (test lane) | keep | part10's third queued row — the dl / semi-supervised / generative |
| `pharma-ml-toolkit/tests/api/test_dl_tune.py` | py | 10,865 | test | no (test lane) | keep | DL-1 (the roadmap's row 13) — ``POST /api/v1/dl/train`` with ``tune``. |
| `pharma-ml-toolkit/tests/api/test_docking_campaign.py` | py | 10,739 | test | no (test lane) | keep | DOCK-2 (the roadmap's row 20) — ``POST /api/v1/docking/campaign``. |
| `pharma-ml-toolkit/tests/api/test_docking_figures.py` | py | 9,201 | test | no (test lane) | keep | DOCK-4 (the roadmap's row 27) — the docking figure families as |
| `pharma-ml-toolkit/tests/api/test_docking_import.py` | py | 19,657 | test | no (test lane) | keep | part23 §3.1 — the real structure file import lane of |
| `pharma-ml-toolkit/tests/api/test_docking_pkpd_md_viz_ad.py` | py | 52,329 | test | no (test lane) | keep | part10 row four — the docking / pkpd / md / visualization / |
| `pharma-ml-toolkit/tests/api/test_docking_receptor_format.py` | py | 8,409 | test | no (test lane) | keep | DOCK-3 (the roadmap's row 26) — the receptor format lane of |
| `pharma-ml-toolkit/tests/api/test_docking_spacing.py` | py | 5,221 | test | no (test lane) | keep | DOCK-1 (the roadmap's row 19) — the ``spacing`` lane of ``POST /api/v1/docking/dock``. |
| `pharma-ml-toolkit/tests/api/test_drugresponse.py` | py | 10,418 | test | no (test lane) | keep | part13 Phase 5's next remainder item — the cancer cell-line |
| `pharma-ml-toolkit/tests/api/test_dta.py` | py | 10,576 | test | no (test lane) | keep | part13 Phase 5's next remainder item — the DTA API lane over the |
| `pharma-ml-toolkit/tests/api/test_generative_mcts.py` | py | 9,189 | test | no (test lane) | keep | GEN-4 (the roadmap's row 18) — ``POST /api/v1/generative/mcts-optimize``. |
| `pharma-ml-toolkit/tests/api/test_generative_rl.py` | py | 7,480 | test | no (test lane) | keep | GEN-3 (the roadmap's row 17) — ``POST /api/v1/generative/rl-optimize``. |
| `pharma-ml-toolkit/tests/api/test_generative_selfies.py` | py | 13,494 | test | no (test lane) | keep | GEN-5 (the roadmap's row 39) — the SELFIES representation mode. |
| `pharma-ml-toolkit/tests/api/test_glossary.py` | py | 3,188 | test | no (test lane) | keep | INT-3 (the roadmap's row 21) — the ``GET /api/v1/glossary`` lane. |
| `pharma-ml-toolkit/tests/api/test_md_cv.py` | py | 10,139 | test | no (test lane) | keep | MD-3 (the roadmap's row 34) — the collective-variables lane over |
| `pharma-ml-toolkit/tests/api/test_md_hbond.py` | py | 9,654 | test | no (test lane) | keep | MD-1 (the roadmap's row 31) — the hydrogen-bond / salt-bridge |
| `pharma-ml-toolkit/tests/api/test_md_load.py` | py | 8,842 | test | no (test lane) | keep | MD-5 (the roadmap's row 41) — the real trajectory file ingestion |
| `pharma-ml-toolkit/tests/api/test_md_plif.py` | py | 11,524 | test | no (test lane) | keep | MD-2 (the roadmap's row 33) — the protein-ligand interaction |
| `pharma-ml-toolkit/tests/api/test_md_rdf.py` | py | 13,061 | test | no (test lane) | keep | MD-4 (the roadmap's row 35) — the RDF and dihedral distribution |
| `pharma-ml-toolkit/tests/api/test_ml_drift.py` | py | 9,103 | test | no (test lane) | keep | ML-5 (the roadmap's row 12) — ``POST /api/v1/ml/drift``. |
| `pharma-ml-toolkit/tests/api/test_ml_parallelism_safety.py` | py | 14,296 | test | no (test lane) | keep | Part23 §1.2 — the ML worker-termination / nested-parallelism contract. |
| `pharma-ml-toolkit/tests/api/test_ml_pdf_reports.py` | py | 7,916 | test | no (test lane) | keep | part23 §2.4 — the first-class PDF report for ML and DL results. |
| `pharma-ml-toolkit/tests/api/test_ml_predict_evaluation_curves.py` | py | 15,172 | test | no (test lane) | keep | part21 §3/§4 — the evaluation-sample diagnostics on /ml/predict. |
| `pharma-ml-toolkit/tests/api/test_ml_registry.py` | py | 9,744 | test | no (test lane) | keep | The part16 §15.3 (Phase 12) model-registry lane — the API proof. |
| `pharma-ml-toolkit/tests/api/test_ml_worker_termination.py` | py | 9,733 | test | no (test lane) | keep | The part16 Phase-Two regression suite -- the ML training worker |
| `pharma-ml-toolkit/tests/api/test_model_evaluation.py` | py | 25,958 | test | no (test lane) | keep | part13 Phase 4's queued row — the Model-Evaluation/Applicability- |
| `pharma-ml-toolkit/tests/api/test_multiobjective.py` | py | 19,282 | test | no (test lane) | keep | part13 Phase 5's LAST remainder item — the multi-objective HPO API |
| `pharma-ml-toolkit/tests/api/test_multiresponse.py` | py | 31,785 | test | no (test lane) | keep | part17 §5 (the M1 lane) -- the generic multi-response ML API tests |
| `pharma-ml-toolkit/tests/api/test_penetration_security.py` | py | 38,270 | test | no (test lane) | keep | part17 §4 — the penetration-testing program's automated security |
| `pharma-ml-toolkit/tests/api/test_persistence.py` | py | 25,571 | test | no (test lane) | keep | part11 Phase Eleven — SQLite persistence for the local backend. |
| `pharma-ml-toolkit/tests/api/test_persistence_database.py` | py | 27,828 | test | no (test lane) | keep | part11 Phase Eleven — SQLite persistence + the database surface. |
| `pharma-ml-toolkit/tests/api/test_pharmacogenomics.py` | py | 12,377 | test | no (test lane) | keep | part13 Phase 5's next remainder item — the pharmacogenomic |
| `pharma-ml-toolkit/tests/api/test_pkpd_ddi.py` | py | 8,869 | test | no (test lane) | keep | PK-3 (the roadmap's row 29) — the DDI risk-assessment lane over |
| `pharma-ml-toolkit/tests/api/test_pkpd_nlme.py` | py | 11,371 | test | no (test lane) | keep | PK-5 (the roadmap's row 40) — the NLME estimation lane. |
| `pharma-ml-toolkit/tests/api/test_pkpd_ode.py` | py | 8,557 | test | no (test lane) | keep | PK-2 (the roadmap's row 28) — the generic compartmental ODE |
| `pharma-ml-toolkit/tests/api/test_pkpd_sensitivity.py` | py | 9,727 | test | no (test lane) | keep | PK-4 (the roadmap's row 30) — the sensitivity / |
| `pharma-ml-toolkit/tests/api/test_repurposing.py` | py | 9,245 | test | no (test lane) | keep | part13 Phase 5's next remainder item — the drug-repurposing API lane |
| `pharma-ml-toolkit/tests/api/test_rsm.py` | py | 48,684 | test | no (test lane) | keep | part17 §6 (the R1 lane) -- the Response Surface Methodology API |
| `pharma-ml-toolkit/tests/api/test_runs.py` | py | 17,938 | test | no (test lane) | keep | The part16 §15.2 (Phase 12) experiment-tracking lane — the API proof. |
| `pharma-ml-toolkit/tests/api/test_samples.py` | py | 16,807 | test | no (test lane) | keep | The part16 §8 (Phase 5) demo/sample-data lane — the API proof. |
| `pharma-ml-toolkit/tests/api/test_samples_packaging.py` | py | 13,025 | test | no (test lane) | keep | Part23 §1.1 — the Demo Dataset packaging and loading contract. |
| `pharma-ml-toolkit/tests/api/test_system.py` | py | 5,894 | test | no (test lane) | keep | part13 Phase-6 §15 — the resource-monitoring API lane. |
| `pharma-ml-toolkit/tests/api/test_system_diagnostics.py` | py | 15,608 | test | no (test lane) | keep | The part16 §15.5 diagnostics/recovery lane -- the API proof. |
| `pharma-ml-toolkit/tests/api/test_system_presets.py` | py | 5,271 | test | no (test lane) | keep | INT-4 (the roadmap's row 22) — the ``GET /api/v1/system/presets`` lane. |
| `pharma-ml-toolkit/tests/api/test_system_telemetry.py` | py | 9,648 | test | no (test lane) | keep | Part23 §1.3 — the Resource Monitor's real-telemetry contract. |
| `pharma-ml-toolkit/tests/api/test_trusted_origins.py` | py | 10,477 | test | no (test lane) | keep | part14 Phase 2/4 — the Tauri/WebView2 <-> FastAPI origin incident. |
| `pharma-ml-toolkit/tests/api/test_unsupervised_reinforce.py` | py | 22,949 | test | no (test lane) | keep | part18 §4.3/§4.5/§6 — the unsupervised (clustering + anomaly) and |
| `pharma-ml-toolkit/tests/api/test_visualization_chem.py` | py | 10,578 | test | no (test lane) | keep | The VIZ-3 chem figure family API suite (the roadmap's row 36). |
| `pharma-ml-toolkit/tests/api/test_visualization_data_echo.py` | py | 6,073 | test | no (test lane) | keep | The VIZ-4 data-echo API contract suite (the roadmap's row 37). |
| `pharma-ml-toolkit/tests/api/test_visualization_interactive.py` | py | 18,600 | test | no (test lane) | keep | The VIZ-5 figure-as-data API suite (the roadmap's row 42). |
| `pharma-ml-toolkit/tests/api/test_visualization_stat_matrix.py` | py | 9,083 | test | no (test lane) | keep | The VIZ-2 matrix-kind API suite (the roadmap's row 35). |
| `pharma-ml-toolkit/tests/api/test_workflow.py` | py | 12,835 | test | no (test lane) | keep | part13 Phase 6, §8 — the workflow-engine API lane |
| `pharma-ml-toolkit/tests/api/test_ws_origin.py` | py | 7,063 | test | no (test lane) | keep | part15 §4.2 (D-6) — the WebSocket handshake Origin validation. |
| `pharma-ml-toolkit/tests/conftest.py` | py | 5,747 | test | no (test lane) | keep | Shared pytest fixtures: sample docking outputs and synthetic QSAR data.""" |
| `pharma-ml-toolkit/tests/data/1crn.pdb` | pdb | 49,491 | test | no (test lane) | keep | molecular structure data |
| `pharma-ml-toolkit/tests/test_active_learning.py` | py | 5,392 | test | no (test lane) | keep | Active Learning tests (part8 §14.1). |
| `pharma-ml-toolkit/tests/test_anomaly.py` | py | 5,011 | test | no (test lane) | keep | Tests for :mod:`pharmaml.ml.anomaly` -- the part18 §4.5 lane. |
| `pharma-ml-toolkit/tests/test_applicability.py` | py | 36,841 | test | no (test lane) | keep | Unit tests for applicability-domain analysis (the 2026-10 upload).""" |
| `pharma-ml-toolkit/tests/test_applicability_schema.py` | py | 3,106 | test | no (test lane) | keep | Descriptor alignment must not silently change applicability results.""" |
| `pharma-ml-toolkit/tests/test_approvals.py` | py | 6,639 | test | no (test lane) | keep | Tests for regulatory-approval filtering (the ``approved.py`` upgrade). |
| `pharma-ml-toolkit/tests/test_architecture_hygiene.py` | py | 15,931 | test | no (test lane) | keep | Round-304 (part12 Phase-3) — the architecture-hygiene guard. |
| `pharma-ml-toolkit/tests/test_autoencoder.py` | py | 6,198 | test | no (test lane) | keep | Tests for the tabular autoencoder (``pharmaml.ml.autoencoder``). |
| `pharma-ml-toolkit/tests/test_biology.py` | py | 51,765 | test | no (test lane) | keep | Tests for the ``pharmaml.biology`` subpackage (cell line data). |
| `pharma-ml-toolkit/tests/test_build_zip_safety.py` | py | 13,105 | test | no (test lane) | keep | Four-home publication tests with synthetic files, never actual releases.""" |
| `pharma-ml-toolkit/tests/test_calibration.py` | py | 9,332 | test | no (test lane) | keep | Tests for probability calibration (:mod:`pharmaml.ml.calibration`).""" |
| `pharma-ml-toolkit/tests/test_campaign.py` | py | 70,531 | test | no (test lane) | keep | Unit tests for the docking-campaign additions: DPF/GPF generation |
| `pharma-ml-toolkit/tests/test_campaign_launch.py` | py | 7,014 | test | no (test lane) | keep | Safe-ish reviewed Vina launch using a disposable synthetic engine and inputs.""" |
| `pharma-ml-toolkit/tests/test_campaign_preparation.py` | py | 10,544 | test | no (test lane) | keep | Review and preparation of real small receptor/ligand fixtures.""" |
| `pharma-ml-toolkit/tests/test_campaign_preview.py` | py | 3,384 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/tests/test_campaign_status.py` | py | 10,472 | test | no (test lane) | keep | Read-only, conservative inspection of review-first Vina campaigns.""" |
| `pharma-ml-toolkit/tests/test_capability_registry.py` | py | 10,570 | test | no (test lane) | keep | The capability registry contract (part6 §6.2, Phase 2). |
| `pharma-ml-toolkit/tests/test_catalog_foldins.py` | py | 11,900 | test | no (test lane) | keep | Tests for the 140-repository catalog's remaining offline fold-ins.""" |
| `pharma-ml-toolkit/tests/test_cellline_examples.py` | py | 9,793 | test | no (test lane) | keep | Synthetic cell line data generator + demo script tests. |
| `pharma-ml-toolkit/tests/test_checkpoint_build_safety.py` | py | 5,375 | test | no (test lane) | keep | No-clobber checkpoint ZIP staging; all files here are synthetic fixtures.""" |
| `pharma-ml-toolkit/tests/test_checkpoint_diagnostics.py` | py | 1,409 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/tests/test_checkpoint_restore_transaction.py` | py | 11,758 | test | no (test lane) | keep | Release restore: hostile ZIPs and fault-injected rollback on isolated trees.""" |
| `pharma-ml-toolkit/tests/test_checkpoint_schema.py` | py | 15,703 | test | no (test lane) | keep | Tests for :mod:`pharmaml.utils.checkpoint_schema` — Part-5 §13 envelope. |
| `pharma-ml-toolkit/tests/test_checkpoint_ship_safety.py` | py | 8,237 | test | no (test lane) | keep | Isolated publication/retention tests; no real release or Git mutation.""" |
| `pharma-ml-toolkit/tests/test_checkpoint_tooling.py` | py | 18,439 | test | no (test lane) | keep | The round-260 §4 integrity suite (MASTER_PROMPT part4, Phase 1). |
| `pharma-ml-toolkit/tests/test_checkpoints.py` | py | 10,742 | test | no (test lane) | keep | Tests for :mod:`pharmaml.utils.checkpoints` -- Part-3 §20 checkpoint depth. |
| `pharma-ml-toolkit/tests/test_chem_standardize.py` | py | 10,601 | test | no (test lane) | keep | Tests for molecular standardization and 3D ligand generation. |
| `pharma-ml-toolkit/tests/test_chem_tables.py` | py | 14,861 | test | no (test lane) | keep | Tests for ligand-table reconciliation, SMILES annotation and merging. |
| `pharma-ml-toolkit/tests/test_classification_workbench.py` | py | 6,542 | test | no (test lane) | keep | Held-out classification prediction sets and safe split checks.""" |
| `pharma-ml-toolkit/tests/test_cli_features.py` | py | 78,173 | test | no (test lane) | keep | CLI-level tests for the new commands and flags. |
| `pharma-ml-toolkit/tests/test_cli_predict_card.py` | py | 9,534 | test | no (test lane) | keep | CLI tests for ``ml predict`` and ``ml card``. |
| `pharma-ml-toolkit/tests/test_cli_split_audit.py` | py | 4,891 | test | no (test lane) | keep | End-to-end safety tests for the split overlap audit CLI.""" |
| `pharma-ml-toolkit/tests/test_clustering.py` | py | 10,392 | test | no (test lane) | keep | Tests for :mod:`pharmaml.ml.clustering` -- the part18 §4.3 lane. |
| `pharma-ml-toolkit/tests/test_cnn.py` | py | 6,197 | test | no (test lane) | keep | Tests for the sequence CNN estimators (``pharmaml.ml.cnn``). |
| `pharma-ml-toolkit/tests/test_comparison.py` | py | 14,716 | test | no (test lane) | keep | Tests for leaderboard uncertainty (``pharmaml.ml.comparison`` and |
| `pharma-ml-toolkit/tests/test_conformal.py` | py | 4,624 | test | no (test lane) | keep | Split-conformal regression: finite-sample ranks and honest evaluation.""" |
| `pharma-ml-toolkit/tests/test_conformal_classification.py` | py | 7,484 | test | no (test lane) | keep | Classification conformal scores, class mapping, coverage and validation.""" |
| `pharma-ml-toolkit/tests/test_converters.py` | py | 21,522 | test | no (test lane) | keep | Unit tests for bioactivity converters and table utilities.""" |
| `pharma-ml-toolkit/tests/test_coverage_diagnostics.py` | py | 5,390 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/tests/test_csv_standardize.py` | py | 20,319 | test | no (test lane) | keep | Tests for the CSV -> canonical SMILES standardization pipeline. |
| `pharma-ml-toolkit/tests/test_curation.py` | py | 12,435 | test | no (test lane) | keep | Tests for :mod:`pharmaml.ml.curation` -- voxel51/fiftyone absorbed |
| `pharma-ml-toolkit/tests/test_cv_group_labels_integrity.py` | py | 1,527 | test | no (test lane) | keep | Grouped CV must not accept unknown leakage-unit labels.""" |
| `pharma-ml-toolkit/tests/test_cv_parameters_integrity.py` | py | 3,010 | test | no (test lane) | keep | Cross-validation must evaluate the parameters it reports.""" |
| `pharma-ml-toolkit/tests/test_cv_results.py` | py | 21,405 | test | no (test lane) | keep | Tests for ``pharmaml.ml.cv_results`` -- the Part-3 §19 layer. |
| `pharma-ml-toolkit/tests/test_cv_scaffold_integrity.py` | py | 3,444 | test | no (test lane) | keep | Regression tests for the actual grouping used by scaffold cross-validation.""" |
| `pharma-ml-toolkit/tests/test_data_drift_diagnostic.py` | py | 2,799 | test | no (test lane) | keep | The optional drift diagnostic must describe differences, never waive them.""" |
| `pharma-ml-toolkit/tests/test_data_loading.py` | py | 14,592 | test | no (test lane) | keep | Tests for :mod:`pharmaml.data` — importing the user's own files. |
| `pharma-ml-toolkit/tests/test_data_provenance.py` | py | 15,143 | test | no (test lane) | keep | Data-provenance round-trip guards (100x-115, extended 100x-116). |
| `pharma-ml-toolkit/tests/test_database_audit.py` | py | 12,249 | test | no (test lane) | keep | Database-audit regression guards (100x-103). |
| `pharma-ml-toolkit/tests/test_dataset_provenance_v2.py` | py | 6,874 | test | no (test lane) | keep | (part8 §14.2 Proposal A, round 6) Dataset-level provenance and versioning. |
| `pharma-ml-toolkit/tests/test_decision.py` | py | 15,594 | test | no (test lane) | keep | Tests for decision-curve analysis (``pharmaml.ml.decision`` and ``ml decide``). |
| `pharma-ml-toolkit/tests/test_descriptor_batch_resumability.py` | py | 12,576 | test | no (test lane) | keep | The §13 exact-restore proofs for the resumable descriptor batch. |
| `pharma-ml-toolkit/tests/test_descriptors.py` | py | 33,713 | test | no (test lane) | keep | Tests for :mod:`pharmaml.chem.descriptors` (RDKit-backed paths). |
| `pharma-ml-toolkit/tests/test_diversity.py` | py | 15,938 | test | no (test lane) | keep | Tests for :mod:`pharmaml.generative.diversity` (round 100x-164). |
| `pharma-ml-toolkit/tests/test_dl_workspace.py` | py | 17,972 | test | no (test lane) | keep | part11 §11.3, the Deep Learning workspace row — the drift guards. |
| `pharma-ml-toolkit/tests/test_docking.py` | py | 25,241 | test | no (test lane) | keep | Unit tests for docking preparation, parsing, and scoring.""" |
| `pharma-ml-toolkit/tests/test_docking_batch_resumability.py` | py | 20,524 | test | no (test lane) | keep | The §13 exact-restore proofs for the resumable docking batch. |
| `pharma-ml-toolkit/tests/test_docking_contacts.py` | py | 16,525 | test | no (test lane) | keep | Unit tests for docking contact geometry and PLIF fingerprints (r264). |
| `pharma-ml-toolkit/tests/test_docking_prep.py` | py | 53,879 | test | no (test lane) | keep | Tests for the ligand-library import and protein-receptor preparation. |
| `pharma-ml-toolkit/tests/test_docking_workspace.py` | py | 39,721 | test | no (test lane) | keep | part11 §11.5, the Molecular Docking workspace row — the drift guards. |
| `pharma-ml-toolkit/tests/test_docs_index.py` | py | 10,605 | test | no (test lane) | keep | Drift guard: keep ``docs/INDEX.md`` in sync with the live ``pharmaml`` API. |
| `pharma-ml-toolkit/tests/test_documentation_consistency.py` | py | 6,374 | test | no (test lane) | keep | part13 §18's automation lane — documentation consistency guards. |
| `pharma-ml-toolkit/tests/test_domain_box.py` | py | 7,451 | test | no (test lane) | keep | Applicability-domain box: recording it in a bundle, checking a query. |
| `pharma-ml-toolkit/tests/test_dosage.py` | py | 5,401 | test | no (test lane) | keep | Unit tests for dosage-regimen calculations.""" |
| `pharma-ml-toolkit/tests/test_drift.py` | py | 10,985 | test | no (test lane) | keep | Distribution-shift detection: PSI + KS, and the ``ml drift`` command. |
| `pharma-ml-toolkit/tests/test_drugresponse.py` | py | 12,707 | test | no (test lane) | keep | The focused headless suite for ``pharmaml.ml.drugresponse``. |
| `pharma-ml-toolkit/tests/test_ecc_manifest.py` | py | 5,708 | test | no (test lane) | keep | ECC import integrity (part23 Stage E, §8.1 acceptance). |
| `pharma-ml-toolkit/tests/test_engine_discovery_part5.py` | py | 11,174 | test | no (test lane) | keep | Engine discovery and PE validation; subprocesses are mocked, not engines.""" |
| `pharma-ml-toolkit/tests/test_estimator_compatibility.py` | py | 9,248 | test | no (test lane) | keep | Estimator-type and fitted-state contracts across supported sklearn versions.""" |
| `pharma-ml-toolkit/tests/test_evaluation_auc_integrity.py` | py | 4,124 | test | no (test lane) | keep | ROC-AUC must never guess around invalid class or probability contracts.""" |
| `pharma-ml-toolkit/tests/test_experiment_comparison.py` | py | 8,866 | test | no (test lane) | keep | §17C experiment comparison — the pins. |
| `pharma-ml-toolkit/tests/test_explain.py` | py | 62,668 | test | no (test lane) | keep | Tests for :mod:`pharmaml.ml.explain` and its viz twins. |
| `pharma-ml-toolkit/tests/test_export_images.py` | py | 12,383 | test | no (test lane) | keep | Tests for the Part-3 §17 image-export engine (viz/export.py). |
| `pharma-ml-toolkit/tests/test_feature_config.py` | py | 5,779 | test | no (test lane) | keep | (part8 Phase D) the structured feature-generation configuration. |
| `pharma-ml-toolkit/tests/test_feature_inventory.py` | py | 10,357 | test | no (test lane) | keep | Pins for ``docs/FEATURES.md`` — the §4.5 truthful feature inventory. |
| `pharma-ml-toolkit/tests/test_features.py` | py | 62,006 | test | no (test lane) | keep | Tests for :mod:`pharmaml.chem.features` — the multi-family feature factory. |
| `pharma-ml-toolkit/tests/test_file_split_audit.py` | py | 1,820 | test | no (test lane) | keep | Separate-file audit uses literal identifiers and the real overlap engine.""" |
| `pharma-ml-toolkit/tests/test_format_converters.py` | py | 27,844 | test | no (test lane) | keep | Tests for the molecular file-format converters (.smi / table / .sdf). |
| `pharma-ml-toolkit/tests/test_freeze_equivalent.py` | py | 8,151 | test | no (test lane) | keep | Focused tests for the part9 freeze-equivalent campaign (r273+r274). |
| `pharma-ml-toolkit/tests/test_frontend_artifacts_view_delete.py` | py | 8,635 | test | no (test lane) | keep | part17 §3.2 (Round 360, the G1 lane) — the Visualization |
| `pharma-ml-toolkit/tests/test_frontend_capability_census.py` | py | 5,454 | test | no (test lane) | keep | The INT-1 capability-census drift guard (the roadmap's row 25). |
| `pharma-ml-toolkit/tests/test_frontend_database_preferences.py` | py | 9,689 | test | no (test lane) | keep | part17 §3.2 (Round 360, the G1 lane) — the durable |
| `pharma-ml-toolkit/tests/test_frontend_datasets_delete.py` | py | 9,250 | test | no (test lane) | keep | part17 §3.1 (Round 356) — the dataset-deletion drift guards. |
| `pharma-ml-toolkit/tests/test_frontend_datasets_endpoint.py` | py | 4,131 | test | no (test lane) | keep | The DS-5 endpoint-lane drift guard (the roadmap's row 24). |
| `pharma-ml-toolkit/tests/test_frontend_diagnostics.py` | py | 9,379 | test | no (test lane) | keep | part16 §15.5 (Phase 12) — the diagnostics/recovery drift guards. |
| `pharma-ml-toolkit/tests/test_frontend_dl_efficiency.py` | py | 6,768 | test | no (test lane) | keep | The DL-3 efficiency-lab drift guard (the roadmap's row 15). |
| `pharma-ml-toolkit/tests/test_frontend_dl_gnn_explain.py` | py | 6,370 | test | no (test lane) | keep | The DL-2 GNN explainability lane drift guard (the roadmap's row 14). |
| `pharma-ml-toolkit/tests/test_frontend_dl_mpnn.py` | py | 6,848 | test | no (test lane) | keep | The DL-4 D-MPNN molecular-lane drift guard (the roadmap's row 16). |
| `pharma-ml-toolkit/tests/test_frontend_dl_tune.py` | py | 6,592 | test | no (test lane) | keep | The DL-1 hyperparameter search lane drift guard (the roadmap's row 13). |
| `pharma-ml-toolkit/tests/test_frontend_docking_campaign.py` | py | 7,339 | test | no (test lane) | keep | The DOCK-2 campaign-lane drift guard (the roadmap's row 20). |
| `pharma-ml-toolkit/tests/test_frontend_docking_figures.py` | py | 5,240 | test | no (test lane) | keep | The DOCK-4 docking-figures-lane drift guard (the roadmap's row 27). |
| `pharma-ml-toolkit/tests/test_frontend_docking_receptor_format.py` | py | 4,093 | test | no (test lane) | keep | The DOCK-3 receptor-format-lane drift guard (the roadmap's row 26). |
| `pharma-ml-toolkit/tests/test_frontend_docking_spacing.py` | py | 4,636 | test | no (test lane) | keep | The DOCK-1 spacing-lane drift guard (the roadmap's row 19). |
| `pharma-ml-toolkit/tests/test_frontend_foundation.py` | py | 8,872 | test | no (test lane) | keep | part11 Phase Three — the frontend foundation drift guards. |
| `pharma-ml-toolkit/tests/test_frontend_frames_register.py` | py | 9,926 | test | no (test lane) | keep | The frames-register drift guard (DS-3, the roadmap's row 7). |
| `pharma-ml-toolkit/tests/test_frontend_generative_mcts.py` | py | 6,997 | test | no (test lane) | keep | The GEN-4 MCTS-lane drift guard (the roadmap's row 18). |
| `pharma-ml-toolkit/tests/test_frontend_generative_rl.py` | py | 6,150 | test | no (test lane) | keep | The GEN-3 REINVENT-style RL-lane drift guard (the roadmap's row 17). |
| `pharma-ml-toolkit/tests/test_frontend_generative_selfies.py` | py | 9,105 | test | no (test lane) | keep | The GEN-5 SELFIES-representation drift guard (the roadmap's row 39). |
| `pharma-ml-toolkit/tests/test_frontend_glossary.py` | py | 5,375 | test | no (test lane) | keep | The INT-3 glossary-lane drift guard (the roadmap's row 21). |
| `pharma-ml-toolkit/tests/test_frontend_gridbox.py` | py | 9,604 | test | no (test lane) | keep | part16 §12 (Phase 9) — the grid-box visualization drift guards. |
| `pharma-ml-toolkit/tests/test_frontend_job_center.py` | py | 8,434 | test | no (test lane) | keep | part17 §3.2 (Round 360, the G1 lane) — the global Job Center |
| `pharma-ml-toolkit/tests/test_frontend_md_cv.py` | py | 5,009 | test | no (test lane) | keep | The MD-3 cv-lane drift guard (the roadmap's row 34). |
| `pharma-ml-toolkit/tests/test_frontend_md_hbond.py` | py | 4,663 | test | no (test lane) | keep | The MD-1 hbond-lane drift guard (the roadmap's row 31). |
| `pharma-ml-toolkit/tests/test_frontend_md_load.py` | py | 8,616 | test | no (test lane) | keep | The MD-5 real-trajectory ingestion drift guard (the roadmap's row 41). |
| `pharma-ml-toolkit/tests/test_frontend_md_plif.py` | py | 4,567 | test | no (test lane) | keep | The MD-2 plif-lane drift guard (the roadmap's row 33). |
| `pharma-ml-toolkit/tests/test_frontend_md_rdf.py` | py | 5,116 | test | no (test lane) | keep | The MD-4 rdf/dihedral-lane drift guard (the roadmap's row 35). |
| `pharma-ml-toolkit/tests/test_frontend_ml_ad_lanes.py` | py | 8,717 | test | no (test lane) | keep | The ML-2 AD sub-lane drift guard (the roadmap's row 10). |
| `pharma-ml-toolkit/tests/test_frontend_ml_drift.py` | py | 6,673 | test | no (test lane) | keep | The ML-5 data-drift lane drift guard (the roadmap's row 12). |
| `pharma-ml-toolkit/tests/test_frontend_model_evaluation.py` | py | 6,812 | test | no (test lane) | keep | The model-evaluation consumer drift guard (ML-1, the roadmap's row 3). |
| `pharma-ml-toolkit/tests/test_frontend_molecule_upload.py` | py | 4,161 | test | no (test lane) | keep | The DS-4 molecule-ingestion drift guard (the roadmap's row 23). |
| `pharma-ml-toolkit/tests/test_frontend_multiresponse.py` | py | 12,631 | test | no (test lane) | keep | part17 §5 (the M1 lane) — the multi-response ML drift guards. |
| `pharma-ml-toolkit/tests/test_frontend_pk_nlme.py` | py | 7,526 | test | no (test lane) | keep | The PK-5 NLME estimation drift guard (the roadmap's row 40). |
| `pharma-ml-toolkit/tests/test_frontend_pkpd_bridge.py` | py | 7,697 | test | no (test lane) | keep | The PK/PD dataset-bridge drift guard (PK-1, the roadmap's row 8). |
| `pharma-ml-toolkit/tests/test_frontend_pkpd_ddi.py` | py | 4,866 | test | no (test lane) | keep | The PK-3 DDI-lane drift guard (the roadmap's row 29). |
| `pharma-ml-toolkit/tests/test_frontend_pkpd_ode.py` | py | 4,244 | test | no (test lane) | keep | The PK-2 ODE-lane drift guard (the roadmap's row 28). |
| `pharma-ml-toolkit/tests/test_frontend_pkpd_sensitivity.py` | py | 4,851 | test | no (test lane) | keep | The PK-4 sensitivity-lane drift guard (the roadmap's row 30). |
| `pharma-ml-toolkit/tests/test_frontend_presets.py` | py | 5,301 | test | no (test lane) | keep | The INT-4 execution-presets drift guard (the roadmap's row 22). |
| `pharma-ml-toolkit/tests/test_frontend_quality.py` | py | 7,212 | test | no (test lane) | keep | part16 §15.4 (Phase 12) — the data-quality drift guards. |
| `pharma-ml-toolkit/tests/test_frontend_registry.py` | py | 10,204 | test | no (test lane) | keep | part16 §15.3 (Phase 12) — the model-registry drift guards. |
| `pharma-ml-toolkit/tests/test_frontend_resource_monitor.py` | py | 10,930 | test | no (test lane) | keep | part16 Phase 8 — the floating resource-monitor drift guards. |
| `pharma-ml-toolkit/tests/test_frontend_rsm.py` | py | 15,288 | test | no (test lane) | keep | part17 §6 (the R1 lane) — the Response Surface Methodology drift |
| `pharma-ml-toolkit/tests/test_frontend_runs.py` | py | 10,223 | test | no (test lane) | keep | part16 §15.2 (Phase 12) — the experiment-tracking drift guards. |
| `pharma-ml-toolkit/tests/test_frontend_services.py` | py | 19,505 | test | no (test lane) | keep | part11 Phase Three, services part two — the service-layer drift guards. |
| `pharma-ml-toolkit/tests/test_frontend_settings.py` | py | 9,294 | test | no (test lane) | keep | part16 Phase 7 — the settings-lane drift guards. |
| `pharma-ml-toolkit/tests/test_frontend_split_strategy.py` | py | 9,328 | test | no (test lane) | keep | The split-strategy drift guard (DS-1 + ML-3, the roadmap's first rows). |
| `pharma-ml-toolkit/tests/test_frontend_standardize_action.py` | py | 8,293 | test | no (test lane) | keep | The standardization-action drift guard (DS-2, the roadmap's row 6). |
| `pharma-ml-toolkit/tests/test_frontend_startup.py` | py | 10,478 | test | no (test lane) | keep | part11 §14.1's startup bridge — the Phase Sixteen fix, drift-guarded. |
| `pharma-ml-toolkit/tests/test_frontend_startup_recovery.py` | py | 3,852 | test | no (test lane) | keep | The INT-2 startup-recovery drift guard (the roadmap's row 26). |
| `pharma-ml-toolkit/tests/test_frontend_unsupervised_methods.py` | py | 8,098 | test | no (test lane) | keep | The ML-4 unsupervised-families drift guard (the roadmap's row 11). |
| `pharma-ml-toolkit/tests/test_frontend_viz_bridge.py` | py | 8,306 | test | no (test lane) | keep | The Visualization dataset-column bridge drift guard (VIZ-1, the |
| `pharma-ml-toolkit/tests/test_frontend_viz_chem_families.py` | py | 7,959 | test | no (test lane) | keep | The VIZ-3 chem-figure-family drift guard (the roadmap's row 36). |
| `pharma-ml-toolkit/tests/test_frontend_viz_interactive.py` | py | 9,825 | test | no (test lane) | keep | The VIZ-5 figure-as-data drift guard (the roadmap's row 42). |
| `pharma-ml-toolkit/tests/test_frontend_viz_plotly_echo.py` | py | 5,476 | test | no (test lane) | keep | The VIZ-4 inline-preview drift guard (the roadmap's row 37). |
| `pharma-ml-toolkit/tests/test_frontend_viz_stat_kinds.py` | py | 7,074 | test | no (test lane) | keep | The VIZ-2 stat-matrix-kind drift guard (the roadmap's row 35). |
| `pharma-ml-toolkit/tests/test_ga_checkpoint_identity.py` | py | 6,978 | test | no (test lane) | keep | Fail-closed genetic checkpoint identity and preservation tests.""" |
| `pharma-ml-toolkit/tests/test_ga_cooperative_stop.py` | py | 1,083 | test | no (test lane) | keep | The GA backend exposes a partial result on cooperative Stop without checkpointing.""" |
| `pharma-ml-toolkit/tests/test_generative.py` | py | 220,115 | test | no (test lane) | keep | Tests for :mod:`pharmaml.generative` — the molecule-generation subpackage. |
| `pharma-ml-toolkit/tests/test_generative_gan_diffusion.py` | py | 9,143 | test | no (test lane) | keep | Tests for the feature-space generative models (part18 §5.6). |
| `pharma-ml-toolkit/tests/test_generative_result_sa.py` | py | 11,269 | test | no (test lane) | keep | Unit tests for the section 24.3/24.4 SA surface on GenerationResult (r265). |
| `pharma-ml-toolkit/tests/test_generative_sa_cli.py` | py | 4,329 | test | no (test lane) | keep | SA reward integration in the generative CLI (real RDKit, no torch).""" |
| `pharma-ml-toolkit/tests/test_generative_search_resumability.py` | py | 12,663 | test | no (test lane) | keep | The §13 exact-restore proofs for the resumable generative search. |
| `pharma-ml-toolkit/tests/test_generative_workspace.py` | py | 24,393 | test | no (test lane) | keep | part11 §11.4, the Generative AI workspace row — the drift guards. |
| `pharma-ml-toolkit/tests/test_geometric.py` | py | 33,588 | test | no (test lane) | keep | Tests for :mod:`pharmaml.ml.geometric` -- pytorch_geometric 2.9.0 and |
| `pharma-ml-toolkit/tests/test_gnn.py` | py | 16,293 | test | no (test lane) | keep | Tests for the round-187 trio that landed orphaned (G-2 in the audit). |
| `pharma-ml-toolkit/tests/test_grid_geometry_compatibility.py` | py | 2,610 | test | no (test lane) | keep | Explicit cross-engine geometry must never silently use legacy sizing.""" |
| `pharma-ml-toolkit/tests/test_harness.py` | py | 13,267 | test | no (test lane) | keep | Tests for ``pharmaml.ml.harness`` -- the ZeRO stages + EarlyStopping. |
| `pharma-ml-toolkit/tests/test_heldout_diagnostics.py` | py | 2,675 | test | no (test lane) | keep | Checks on calculations and train-only distance references.""" |
| `pharma-ml-toolkit/tests/test_heldout_partition.py` | py | 2,458 | test | no (test lane) | keep | Disjoint calibration/evaluation and subgroup-alignment regression tests.""" |
| `pharma-ml-toolkit/tests/test_hierarchical.py` | py | 10,529 | test | no (test lane) | keep | Tests for HierarchicalSVR (``pharmaml.ml.hierarchical``). |
| `pharma-ml-toolkit/tests/test_hpo.py` | py | 15,015 | test | no (test lane) | keep | Tests for ``pharmaml.ml.hpo`` -- the TPE / SHA / Hyperband engines. |
| `pharma-ml-toolkit/tests/test_hpo_presets.py` | py | 27,343 | test | no (test lane) | keep | Tests for ``pharmaml.ml.hpo_presets`` -- the Part-3 §18.2/§18.3 layer. |
| `pharma-ml-toolkit/tests/test_hpo_resumability.py` | py | 13,785 | test | no (test lane) | keep | The §13 exact-restore proofs for the resumable HPO study. |
| `pharma-ml-toolkit/tests/test_interactive.py` | py | 8,892 | test | no (test lane) | keep | Tests for :mod:`pharmaml.viz.interactive`'s round-186 express layer |
| `pharma-ml-toolkit/tests/test_interpret.py` | py | 54,549 | test | no (test lane) | keep | Tests for :mod:`pharmaml.chem.interpret` + its two viz twins, and |
| `pharma-ml-toolkit/tests/test_io.py` | py | 28,445 | test | no (test lane) | keep | Tests for :mod:`pharmaml.utils.io` -- the I/O foundation of the package.""" |
| `pharma-ml-toolkit/tests/test_label_conditional_conformal.py` | py | 6,787 | test | no (test lane) | keep | Label-conditional calibration ranks, fallbacks, coverage and integration.""" |
| `pharma-ml-toolkit/tests/test_leakage.py` | py | 5,914 | test | no (test lane) | keep | (100x-137) The build-machine-path LEAKAGE guard. |
| `pharma-ml-toolkit/tests/test_legacy_retirement.py` | py | 16,191 | test | no (test lane) | keep | part18 §10 — the legacy studio.py retirement guards. |
| `pharma-ml-toolkit/tests/test_manifold.py` | py | 6,108 | test | no (test lane) | keep | Tests for :mod:`pharmaml.ml.manifold` -- the PDSH handbook's |
| `pharma-ml-toolkit/tests/test_mcts.py` | py | 12,651 | test | no (test lane) | keep | Tests for :mod:`pharmaml.generative.mcts` (round 100x-163). |
| `pharma-ml-toolkit/tests/test_md_analysis.py` | py | 32,992 | test | no (test lane) | keep | Tests for :mod:`pharmaml.md` — the round-249 molecular-dynamics package. |
| `pharma-ml-toolkit/tests/test_md_cv.py` | py | 20,081 | test | no (test lane) | keep | Tests for :mod:`pharmaml.md.cv` — the PLUMED-style collective variables. |
| `pharma-ml-toolkit/tests/test_md_plots.py` | py | 5,404 | test | no (test lane) | keep | MD figures use actual series values and refuse unsafe correlations. |
| `pharma-ml-toolkit/tests/test_md_workspace.py` | py | 28,535 | test | no (test lane) | keep | part11 §11.7, the Molecular Dynamics Analysis workspace row — the |
| `pharma-ml-toolkit/tests/test_ml_catalog.py` | py | 4,145 | test | no (test lane) | keep | Best-of-ML catalogue regression pins (r368 / part19 Phase 5). |
| `pharma-ml-toolkit/tests/test_ml_pipeline.py` | py | 134,959 | test | no (test lane) | keep | Integration tests for the ML pipeline (registry -> train -> evaluate -> persist).""" |
| `pharma-ml-toolkit/tests/test_ml_workspace.py` | py | 18,653 | test | no (test lane) | keep | part11 §11.2, the ML workspace row — the drift guards. |
| `pharma-ml-toolkit/tests/test_model_card.py` | py | 5,224 | test | no (test lane) | keep | Tests for :mod:`pharmaml.ml.model_card`. |
| `pharma-ml-toolkit/tests/test_molecular3d.py` | py | 17,553 | test | no (test lane) | keep | part11 Phase Eighteen — the Three.js 3D scientific visualization |
| `pharma-ml-toolkit/tests/test_multiclass.py` | py | 14,649 | test | no (test lane) | keep | Multiclass classification (2+ classes) end-to-end tests. |
| `pharma-ml-toolkit/tests/test_multiobjective_hpo.py` | py | 16,442 | test | no (test lane) | keep | Tests for ``pharmaml.ml.multiobjective`` -- the Pareto HPO study. |
| `pharma-ml-toolkit/tests/test_nested_classification.py` | py | 8,941 | test | no (test lane) | keep | Nested classification split hygiene, reports, and file/CLI behavior.""" |
| `pharma-ml-toolkit/tests/test_neural.py` | py | 55,688 | test | no (test lane) | keep | Tests for the PyTorch deep-learning estimators (``pharmaml.ml.neural``). |
| `pharma-ml-toolkit/tests/test_notebook_variants.py` | py | 18,076 | test | no (test lane) | keep | Guards for the notebook variants and the no-inline-fabrication contract. |
| `pharma-ml-toolkit/tests/test_numpy_neural_checkpoints.py` | py | 15,869 | test | no (test lane) | keep | The Part-3 SS20.4/SS20.5 NumPy-trainer checkpoint-depth suite. |
| `pharma-ml-toolkit/tests/test_pareto_shortlist_plot.py` | py | 4,386 | test | no (test lane) | keep | Tests for full-front shortlisting and multi-objective study plots.""" |
| `pharma-ml-toolkit/tests/test_pd.py` | py | 6,078 | test | no (test lane) | keep | Unit tests for pharmacodynamic models.""" |
| `pharma-ml-toolkit/tests/test_phase5_backends.py` | py | 4,725 | test | no (test lane) | keep | Round 22 (part6 Phase 5): glossary, resources, settings surfaces.""" |
| `pharma-ml-toolkit/tests/test_phase6_readiness.py` | py | 4,236 | test | no (test lane) | keep | Phase 6 (part6 §16): the release-readiness evidence pins. |
| `pharma-ml-toolkit/tests/test_pk.py` | py | 13,892 | test | no (test lane) | keep | Unit tests for pharmacokinetic calculations.""" |
| `pharma-ml-toolkit/tests/test_pkpd_engines.py` | py | 30,668 | test | no (test lane) | keep | Round-176 tests: PK-Sim physiology, the mrgsolve/rxode2 event grammar, |
| `pharma-ml-toolkit/tests/test_pkpd_workspace.py` | py | 32,935 | test | no (test lane) | keep | part11 §11.6, the PK/PD workspace row — the drift guards. |
| `pharma-ml-toolkit/tests/test_pose_rmsd.py` | py | 19,609 | test | no (test lane) | keep | Tests for :mod:`pharmaml.docking.pose_rmsd` (round 100x-164). |
| `pharma-ml-toolkit/tests/test_power.py` | py | 12,127 | test | no (test lane) | keep | Fold-count power analysis (`ml compare --significance --power`). |
| `pharma-ml-toolkit/tests/test_preprocessing_resumability.py` | py | 13,194 | test | no (test lane) | keep | The §13 exact-restore proofs for the resumable chunked preprocessing. |
| `pharma-ml-toolkit/tests/test_probability_calibration.py` | py | 7,892 | test | no (test lane) | keep | Independent binary recalibration, leakage guards, and held-out scoring.""" |
| `pharma-ml-toolkit/tests/test_pruning.py` | py | 12,773 | test | no (test lane) | keep | Tests for ``pharmaml.ml.pruning`` -- magnitude/channel pruning engines. |
| `pharma-ml-toolkit/tests/test_quantization.py` | py | 12,054 | test | no (test lane) | keep | Tests for ``pharmaml.ml.quantization`` -- NF4 / int8 / LLM.int8() engines. |
| `pharma-ml-toolkit/tests/test_reinforce.py` | py | 7,132 | test | no (test lane) | keep | Tests for :mod:`pharmaml.ml.reinforce` -- the part18 §6 lane. |
| `pharma-ml-toolkit/tests/test_release_audit.py` | py | 11,997 | test | no (test lane) | keep | Regression tests for the read-only release archive evidence generator.""" |
| `pharma-ml-toolkit/tests/test_release_portability.py` | py | 4,027 | test | no (test lane) | keep | Exercise the shipped files without scratch, Git, or the companion web tree.""" |
| `pharma-ml-toolkit/tests/test_release_recovery_status.py` | py | 2,802 | test | no (test lane) | keep | Interrupted-publication inventory is read-only and fails closed.""" |
| `pharma-ml-toolkit/tests/test_report_figures.py` | py | 3,281 | test | no (test lane) | keep | R27 — §17D figure embedding (HTMLReport.add_image + run reports). |
| `pharma-ml-toolkit/tests/test_repository_hygiene.py` | py | 9,966 | test | no (test lane) | keep | part22 Phase 5 / Stage D — the repository-hygiene drift guards. |
| `pharma-ml-toolkit/tests/test_reproducibility_manifest.py` | py | 7,702 | test | no (test lane) | keep | (part8 §14.2 Proposal B, round 7) Reproducibility manifests. |
| `pharma-ml-toolkit/tests/test_requirements.py` | py | 7,967 | test | no (test lane) | keep | The pinned-stack requirements.txt can never drift from pyproject.toml. |
| `pharma-ml-toolkit/tests/test_research_audit.py` | py | 2,377 | test | no (test lane) | keep | Dataset audit describes exact findings without claiming independence.""" |
| `pharma-ml-toolkit/tests/test_research_provenance.py` | py | 2,052 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/tests/test_reshape.py` | py | 19,418 | test | no (test lane) | keep | Tests for pharmaml.utils.reshape (part8 r9 — the STRETCH-card backend). |
| `pharma-ml-toolkit/tests/test_resume_release.py` | py | 9,852 | test | no (test lane) | keep | Recovery tests are restricted to disposable synthetic archive homes.""" |
| `pharma-ml-toolkit/tests/test_rism.py` | py | 9,717 | test | no (test lane) | keep | Tests for the 3D-RISM-KH-inspired solvation descriptors. |
| `pharma-ml-toolkit/tests/test_run_reports.py` | py | 6,362 | test | no (test lane) | keep | §17D scientific report generation — the pins. |
| `pharma-ml-toolkit/tests/test_runboard.py` | py | 11,510 | test | no (test lane) | keep | Tests for :mod:`pharmaml.ml.runboard` -- tensorflow/tensorboard |
| `pharma-ml-toolkit/tests/test_sa_score.py` | py | 10,986 | test | no (test lane) | keep | Synthetic Accessibility (SA) score tests -- MASTER_PROMPT part3 §24. |
| `pharma-ml-toolkit/tests/test_sar.py` | py | 10,575 | test | no (test lane) | keep | Tests for :mod:`pharmaml.ml.sar` — MMP, activity cliffs, R-groups. |
| `pharma-ml-toolkit/tests/test_scaffold_coverage.py` | py | 6,658 | test | no (test lane) | keep | Scaffold-aware coverage — part13 §9.3's scaffold-aware evaluation leg. |
| `pharma-ml-toolkit/tests/test_scoring_transforms.py` | py | 15,541 | test | no (test lane) | keep | Tests for :mod:`pharmaml.generative.scoring_transforms` (round 100x-164). |
| `pharma-ml-toolkit/tests/test_security_supply_chain.py` | py | 5,673 | test | no (test lane) | keep | part13 §17's local half — the offline supply-chain hygiene guard. |
| `pharma-ml-toolkit/tests/test_selfies_codec.py` | py | 16,105 | test | no (test lane) | keep | Tests for :mod:`pharmaml.chem.selfies_codec` (round 100x-162). |
| `pharma-ml-toolkit/tests/test_semi_supervised.py` | py | 17,398 | test | no (test lane) | keep | Semi-supervised learning: validation, training, and honest evaluation.""" |
| `pharma-ml-toolkit/tests/test_similarity.py` | py | 11,853 | test | no (test lane) | keep | Unit tests for similarity math and validation helpers.""" |
| `pharma-ml-toolkit/tests/test_similarity_campaign_resumability.py` | py | 12,240 | test | no (test lane) | keep | The §13 exact-restore proofs for the resumable similarity campaign. |
| `pharma-ml-toolkit/tests/test_skill_routing.py` | py | 4,412 | test | no (test lane) | keep | Skill routing verification (part23 Stage E, §8.2 acceptance). |
| `pharma-ml-toolkit/tests/test_split_categorical.py` | py | 13,436 | test | no (test lane) | keep | Tests for the stratified table splitter and categorical encoding. |
| `pharma-ml-toolkit/tests/test_split_overlap_audit.py` | py | 4,720 | test | no (test lane) | keep | Audit exact leakage keys across train/calibration/test partitions.""" |
| `pharma-ml-toolkit/tests/test_splits_integrity.py` | py | 6,519 | test | no (test lane) | keep | Split integrity: aligned rows, group isolation and feasible holdouts.""" |
| `pharma-ml-toolkit/tests/test_stacking.py` | py | 11,968 | test | no (test lane) | keep | OOF stacking (the look.ipynb upgrade): end-to-end, determinism, guards, progress.""" |
| `pharma-ml-toolkit/tests/test_stress_performance.py` | py | 11,411 | test | no (test lane) | keep | Stress tests for the §5.5/16.5 performance targets (part8 round 3). |
| `pharma-ml-toolkit/tests/test_studio_diagnostics.py` | py | 1,412 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/tests/test_studio_evidence.py` | py | 15,534 | test | no (test lane) | keep | part5 §11 — the nine-card evidence contract: real or precisely empty. |
| `pharma-ml-toolkit/tests/test_subgroups.py` | py | 29,025 | test | no (test lane) | keep | Tests for stratified subgroup performance (``pharmaml.ml.subgroups`` and ``ml subgroup``). |
| `pharma-ml-toolkit/tests/test_training_provenance.py` | py | 9,449 | test | no (test lane) | keep | Observed, opt-in training provenance; real runs and safety boundaries.""" |
| `pharma-ml-toolkit/tests/test_transformer.py` | py | 9,318 | test | no (test lane) | keep | Tests for the Tabular Transformer estimators (``pharmaml.ml.transformer``). |
| `pharma-ml-toolkit/tests/test_tuner.py` | py | 64,097 | test | no (test lane) | keep | Tests for the keras-tuner-style search (``pharmaml.ml.tuner``). |
| `pharma-ml-toolkit/tests/test_umap.py` | py | 10,248 | test | no (test lane) | keep | Tests for :mod:`pharmaml.ml.umap` -- lmcinnes/umap absorbed offline |
| `pharma-ml-toolkit/tests/test_uncertainty_workbench.py` | py | 6,049 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/tests/test_units.py` | py | 6,996 | test | no (test lane) | keep | Unit tests for unit conversion and molar-mass arithmetic.""" |
| `pharma-ml-toolkit/tests/test_unsupervised.py` | py | 14,688 | test | no (test lane) | keep | Tests for :mod:`pharmaml.ml.unsupervised` -- the PDSH handbook's |
| `pharma-ml-toolkit/tests/test_validation_workbench.py` | py | 3,339 | test | no (test lane) | keep | - |
| `pharma-ml-toolkit/tests/test_version_carriers.py` | py | 7,082 | test | no (test lane) | keep | The four-carrier version pin (round 263 — the r262 lesson made structural). |
| `pharma-ml-toolkit/tests/test_vina_output_integrity.py` | py | 4,481 | test | no (test lane) | keep | A zero exit without a new Vina output must not be reported as docking.""" |
| `pharma-ml-toolkit/tests/test_visualization_workspace.py` | py | 24,174 | test | no (test lane) | keep | part11 §11.8, the Visualization workspace row — the drift guards. |
| `pharma-ml-toolkit/tests/test_viz.py` | py | 139,112 | test | no (test lane) | keep | Tests for :mod:`pharmaml.viz` — every plot, every export format, the |
| `pharma-ml-toolkit/tests/test_viz_md_plots.py` | py | 9,741 | test | no (test lane) | keep | Tests for :mod:`pharmaml.viz.md_plots` — the MD viz twins. |
| `pharma-ml-toolkit/tests/test_web_parity.py` | py | 125,833 | test | no (test lane) | keep | Web-mirror parity guards (100x-115, extended 100x-117). |
| `pharma-ml-toolkit/tests/test_windows_pipeline.py` | py | 14,863 | test | no (test lane) | keep | part11_2's Windows release pipeline — the deliverable drift guards. |
| `pharma-ml-toolkit/tests/test_workflow_engine.py` | py | 13,154 | test | no (test lane) | keep | part13 Phase 6, §8 — the lightweight Scientific Workflow Engine's |
| `pharma-ml-toolkit/tests/test_workflow_pipelines.py` | py | 10,231 | test | no (test lane) | keep | §17A workflow templates + §17B sequential pipeline engine — the pins. |
| `pharma-ml-toolkit/tests/test_workspace_gaps.py` | py | 3,526 | test | no (test lane) | keep | §17G — favorites, export presets, layout preferences. |
| `pharma-ml-toolkit/tests/test_xai_registry.py` | py | 9,105 | test | no (test lane) | keep | Regression tests for the GitHub registry's deferred XAI fold-ins. |

### 4.9 toolkit-contracts (1 files)

*References:* Generated + drift-guarded: openapi.json re-exported by the contract lane; api.d.ts consumed by frontend/src/services/api.ts. The contract-drift gate (release runner) + tests/test_openapi_* pin both.

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `pharma-ml-toolkit/contracts/openapi.json` | json | 450,438 | generated (drift-guarded) | build input (TS types) | never-move (drift-guarded paths) | - |

### 4.10 toolkit-engines (4 files)

*References:* Runtime-required Windows binaries (vina.exe / autodock4.exe / autogrid4.exe): bundled as Tauri resources, located at runtime via the engines catalog; tested through the PATH-shim pair (r394). NEVER move without re-wiring tauri.conf.json resources + the engines catalog + the shim tests.

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `pharma-ml-toolkit/engines/README.md` | md | 2,990 | binary (engine) | runtime-required | never-move | bundled Windows docking engine |
| `pharma-ml-toolkit/engines/autodock4.exe` | exe | 619,379 | binary (engine) | runtime-required | never-move | bundled Windows docking engine |
| `pharma-ml-toolkit/engines/autogrid4.exe` | exe | 1,927,292 | binary (engine) | runtime-required | never-move | bundled Windows docking engine |
| `pharma-ml-toolkit/engines/vina.exe` | exe | 1,233,920 | binary (engine) | runtime-required | never-move | bundled Windows docking engine |

### 4.11 toolkit-packaging (21 files)

*References:* Build inputs: the PyInstaller spec (sidecar freeze), windows/ (NSIS + WiX + version_info.txt), sbom/ regenerated by the release pipeline. Pinned by `packaging_validation.py --static` (27 legs) + test_windows_pipeline.py.

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `pharma-ml-toolkit/packaging/sbom/sbom.cdx.json` | json | 22,760 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/security/zap-automation.yaml` | yaml | 3,440 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/security/zap-suppressions.json` | json | 3 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/security/zap-stages.json` | json | 1,884 | config | dev/CI | keep | The canonical staged-scan partition table (part26 R18, Round 437). |
| `pharma-ml-toolkit/packaging/windows/BUILD_REPORT.md` | md | 14,352 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/windows/DEPENDENCY_INVENTORY.md` | md | 16,378 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/windows/README.md` | md | 6,861 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/windows/TAURI_RELEASE_PIPELINE.md` | md | 10,573 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/windows/assets/logo_1024.png` | png | 14,275 | config | build input | never-move (freeze/installer wiring) | image asset/evidence |
| `pharma-ml-toolkit/packaging/windows/assets/pharmaml.ico` | ico | 30,414 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/windows/backend_entry.py` | py | 1,382 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/windows/build_windows.bat` | bat | 724 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/windows/build_windows.ps1` | ps1 | 7,165 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/windows/evidence/freeze-equivalent-r273.json` | json | 7,963 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/windows/evidence/freeze-equivalent-r274.json` | json | 11,438 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/windows/installer-requirements.txt` | txt | 4,790 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/windows/installer.iss` | iss | 5,232 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/windows/packaging_validation.py` | py | 14,865 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/windows/pharmaml.spec` | spec | 6,276 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/windows/pharmaml_backend.spec` | spec | 6,158 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/windows/verify_sidecar.py` | py | 6,251 | config | build input | never-move (freeze/installer wiring) | - |
| `pharma-ml-toolkit/packaging/windows/version_info.txt` | txt | 1,338 | config | build input | never-move (freeze/installer wiring) | - |

### 4.12 toolkit-examples (70 files)

*References:* Loaded by the notebooks themselves; re-executed by the ship ritual (`tools/reexec_notebooks.py`); examples/data carries the provenance map.

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `pharma-ml-toolkit/examples/chart_readability.py` | py | 2,190 | doc | demo/notebook runtime | keep | - |
| `pharma-ml-toolkit/examples/complete_cellline_workflow.ipynb` | ipynb | 393,462 | generated+source (notebook, outputs re-executed per ship) | demo/notebook runtime | keep | notebook |
| `pharma-ml-toolkit/examples/complete_cellline_workflow_no_output.ipynb` | ipynb | 26,598 | generated+source (notebook, outputs re-executed per ship) | demo/notebook runtime | keep | notebook |
| `pharma-ml-toolkit/examples/complete_deep_learning_workflow.ipynb` | ipynb | 390,323 | generated+source (notebook, outputs re-executed per ship) | demo/notebook runtime | keep | notebook |
| `pharma-ml-toolkit/examples/complete_deep_learning_workflow_no_output.ipynb` | ipynb | 23,590 | generated+source (notebook, outputs re-executed per ship) | demo/notebook runtime | keep | notebook |
| `pharma-ml-toolkit/examples/complete_docking_workflow.ipynb` | ipynb | 454,811 | generated+source (notebook, outputs re-executed per ship) | demo/notebook runtime | keep | notebook |
| `pharma-ml-toolkit/examples/complete_docking_workflow_no_output.ipynb` | ipynb | 75,295 | generated+source (notebook, outputs re-executed per ship) | demo/notebook runtime | keep | notebook |
| `pharma-ml-toolkit/examples/complete_generative_workflow.ipynb` | ipynb | 998,060 | generated+source (notebook, outputs re-executed per ship) | demo/notebook runtime | keep | notebook |
| `pharma-ml-toolkit/examples/complete_generative_workflow_no_output.ipynb` | ipynb | 86,891 | generated+source (notebook, outputs re-executed per ship) | demo/notebook runtime | keep | notebook |
| `pharma-ml-toolkit/examples/complete_ml_workflow.ipynb` | ipynb | 1,279,706 | generated+source (notebook, outputs re-executed per ship) | demo/notebook runtime | keep | notebook |
| `pharma-ml-toolkit/examples/complete_ml_workflow_no_output.ipynb` | ipynb | 62,247 | generated+source (notebook, outputs re-executed per ship) | demo/notebook runtime | keep | notebook |
| `pharma-ml-toolkit/examples/complete_pk_workflow.ipynb` | ipynb | 307,506 | generated+source (notebook, outputs re-executed per ship) | demo/notebook runtime | keep | notebook |
| `pharma-ml-toolkit/examples/complete_pk_workflow_no_output.ipynb` | ipynb | 42,331 | generated+source (notebook, outputs re-executed per ship) | demo/notebook runtime | keep | notebook |
| `pharma-ml-toolkit/examples/complete_tuning_workflow.ipynb` | ipynb | 353,819 | generated+source (notebook, outputs re-executed per ship) | demo/notebook runtime | keep | notebook |
| `pharma-ml-toolkit/examples/complete_tuning_workflow_no_output.ipynb` | ipynb | 29,050 | generated+source (notebook, outputs re-executed per ship) | demo/notebook runtime | keep | notebook |
| `pharma-ml-toolkit/examples/data/cellline_expression.csv` | csv | 64,180 | data | demo/notebook runtime | keep (provenance-mapped demo data) | tabular data |
| `pharma-ml-toolkit/examples/data/cellline_screen.csv` | csv | 6,127 | data | demo/notebook runtime | keep (provenance-mapped demo data) | tabular data |
| `pharma-ml-toolkit/examples/data/contacts_demo_ligand.pdbqt` | pdbqt | 1,303 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/01_aspirin/r.dlg` | dlg | 682 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/01_aspirin/r.glg` | glg | 21 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/02_ibuprofen/r.dlg` | dlg | 682 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/02_ibuprofen/r.glg` | glg | 21 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/03_naproxen/r.dlg` | dlg | 682 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/03_naproxen/r.glg` | glg | 21 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/04_paracetamol/r.dlg` | dlg | 682 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/04_paracetamol/r.glg` | glg | 21 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/05_caffeine/r.dlg` | dlg | 682 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/05_caffeine/r.glg` | glg | 21 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/06_theophylline/r.dlg` | dlg | 682 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/06_theophylline/r.glg` | glg | 21 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/07_metformin/r.dlg` | dlg | 682 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/07_metformin/r.glg` | glg | 21 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/08_benzocaine/README.md` | md | 294 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/09_propranolol/r.dlg` | dlg | 682 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/09_propranolol/r.glg` | glg | 21 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/10_nicotine/r.dlg` | dlg | 65 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/10_nicotine/r.glg` | glg | 21 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/11_atenolol/r.dlg` | dlg | 682 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/11_atenolol/r.glg` | glg | 21 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/12_lidocaine/r.dlg` | dlg | 682 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/12_lidocaine/r.glg` | glg | 21 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/13_coumarin/r.dlg` | dlg | 682 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/13_coumarin/r.glg` | glg | 21 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/14_vanillin/r.dlg` | dlg | 682 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/14_vanillin/r.glg` | glg | 21 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/README.md` | md | 348 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/docking_campaign/ligands.csv` | csv | 479 | data | demo/notebook runtime | keep (provenance-mapped demo data) | tabular data |
| `pharma-ml-toolkit/examples/data/library_with_descriptors.csv` | csv | 4,406 | data | demo/notebook runtime | keep (provenance-mapped demo data) | tabular data |
| `pharma-ml-toolkit/examples/data/ligand_library.csv` | csv | 303 | data | demo/notebook runtime | keep (provenance-mapped demo data) | tabular data |
| `pharma-ml-toolkit/examples/data/lysozyme_1aki.pdb` | pdb | 116,397 | data | demo/notebook runtime | keep (provenance-mapped demo data) | molecular structure data |
| `pharma-ml-toolkit/examples/data/pk_profile.csv` | csv | 676 | data | demo/notebook runtime | keep (provenance-mapped demo data) | tabular data |
| `pharma-ml-toolkit/examples/data/qsar_classification.csv` | csv | 43,883 | data | demo/notebook runtime | keep (provenance-mapped demo data) | tabular data |
| `pharma-ml-toolkit/examples/data/qsar_multiclass.csv` | csv | 70,692 | data | demo/notebook runtime | keep (provenance-mapped demo data) | tabular data |
| `pharma-ml-toolkit/examples/data/qsar_regression.csv` | csv | 50,945 | data | demo/notebook runtime | keep (provenance-mapped demo data) | tabular data |
| `pharma-ml-toolkit/examples/data/screening_library.csv` | csv | 2,185 | data | demo/notebook runtime | keep (provenance-mapped demo data) | tabular data |
| `pharma-ml-toolkit/examples/data/seed_molecules.csv` | csv | 443 | data | demo/notebook runtime | keep (provenance-mapped demo data) | tabular data |
| `pharma-ml-toolkit/examples/data/selection_metadata.json` | json | 1,785 | data | demo/notebook runtime | keep (provenance-mapped demo data) | - |
| `pharma-ml-toolkit/examples/data/walkthrough_classification.csv` | csv | 23,079 | data | demo/notebook runtime | keep (provenance-mapped demo data) | tabular data |
| `pharma-ml-toolkit/examples/data/walkthrough_compounds.csv` | csv | 16,108 | data | demo/notebook runtime | keep (provenance-mapped demo data) | tabular data |
| `pharma-ml-toolkit/examples/data/walkthrough_multiclass.csv` | csv | 23,313 | data | demo/notebook runtime | keep (provenance-mapped demo data) | tabular data |
| `pharma-ml-toolkit/examples/make_synthetic_cellline_data.py` | py | 9,324 | doc | demo/notebook runtime | keep | - |
| `pharma-ml-toolkit/examples/make_synthetic_qsar_data.py` | py | 5,918 | doc | demo/notebook runtime | keep | - |
| `pharma-ml-toolkit/examples/pharmaml_walkthrough.ipynb` | ipynb | 118,633 | generated+source (notebook, outputs re-executed per ship) | demo/notebook runtime | keep | notebook |
| `pharma-ml-toolkit/examples/run_cellline_analysis.py` | py | 10,518 | doc | demo/notebook runtime | keep | - |
| `pharma-ml-toolkit/examples/run_classification.py` | py | 6,442 | doc | demo/notebook runtime | keep | - |
| `pharma-ml-toolkit/examples/run_docking_batch.py` | py | 5,261 | doc | demo/notebook runtime | keep | - |
| `pharma-ml-toolkit/examples/run_generative_design.py` | py | 7,453 | doc | demo/notebook runtime | keep | - |
| `pharma-ml-toolkit/examples/run_pk_analysis.py` | py | 4,099 | doc | demo/notebook runtime | keep | - |
| `pharma-ml-toolkit/examples/run_regression.py` | py | 2,150 | doc | demo/notebook runtime | keep | - |
| `pharma-ml-toolkit/examples/samples_manifest.json` | json | 6,128 | doc | demo/notebook runtime | keep | - |

### 4.13 toolkit-tools (25 files)

*References:* Maintenance scripts run by the ship ritual + CI lanes (reexec_notebooks, strip_notebook_outputs, packaging_validation, build_docs_index).

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `pharma-ml-toolkit/tools/audit_release.py` | py | 21,061 | tooling | dev/CI | keep | Audit an existing ZIP without publishing, altering it, or certifying a release. |
| `pharma-ml-toolkit/tools/build_docs_index.py` | py | 4,075 | tooling | dev/CI | keep | Regenerate ``docs/INDEX.md`` from the live ``pharmaml`` package. |
| `pharma-ml-toolkit/tools/build_example_data.py` | py | 50,149 | tooling | dev/CI | keep | Rebuild the examples/data/ inventory after a sandbox reset. |
| `pharma-ml-toolkit/tools/build_samples_manifest.py` | py | 2,825 | tooling | dev/CI | keep | Build ``examples/samples_manifest.json`` — the part23 §1.1 manifest. |
| `pharma-ml-toolkit/tools/build_zip.py` | py | 12,740 | tooling | dev/CI | keep | Build and verify a four-home release ZIP without clobbering existing copies. |
| `pharma-ml-toolkit/tools/checkpoint.py` | py | 43,678 | tooling | dev/CI | keep | Anti-rollback checkpoint ritual for the pharma-ml-toolkit tree. |
| `pharma-ml-toolkit/tools/diagnose_data_drift.py` | py | 5,260 | tooling | dev/CI | keep | Explain strict example-data byte drift without changing data or accepting drift. |
| `pharma-ml-toolkit/tools/export_openapi.py` | py | 2,141 | tooling | dev/CI | keep | Export the FastAPI OpenAPI contract to contracts/openapi.json. |
| `pharma-ml-toolkit/tools/freeze_equivalent.py` | py | 16,402 | tooling | dev/CI | keep | The part9 phase-2 freeze-equivalent builder (round 273). |
| `pharma-ml-toolkit/tools/freeze_smoke_driver.py` | py | 28,734 | tooling | dev/CI | keep | The part9 frozen-smoke driver (phases 2 + 3) — runs INSIDE a frozen app. |
| `pharma-ml-toolkit/tools/packaging_audit.py` | py | 23,340 | tooling | dev/CI | keep | PharmaML Studio — the packaging-readiness audit (part9 §1/§15). |
| `pharma-ml-toolkit/tools/purge_secret_history.sh` | sh | 11,328 | tooling | dev/CI | keep | - |
| `pharma-ml-toolkit/tools/reexec_notebooks.py` | py | 3,793 | tooling | dev/CI | keep | Re-execute all 8 notebooks at the shipped version. |
| `pharma-ml-toolkit/tools/release_readiness.py` | py | 15,544 | tooling | dev/CI | keep | Phase 6 (part6 §16): the evidence-based release-readiness report. |
| `pharma-ml-toolkit/tools/release_recovery_status.py` | py | 2,889 | tooling | dev/CI | keep | Read-only inventory of an interrupted release publication. |
| `pharma-ml-toolkit/tools/resume_release.py` | py | 5,559 | tooling | dev/CI | keep | Resume missing release copies with an explicit digest and independent backup. |
| `pharma-ml-toolkit/tools/run_suite_chunks.py` | py | 7,702 | tooling | dev/CI | keep | Round-250 chunked suite runner (the 246 pattern unchanged; the new |
| `pharma-ml-toolkit/tools/scrub_home_paths.py` | py | 5,614 | tooling | dev/CI | keep | (100x-137) The build-machine-path scrub — the LEAKAGE_AUDIT contract |
| `pharma-ml-toolkit/tools/session_backup.py` | py | 7,382 | tooling | dev/CI | keep | part5-continuation round 4: the session-end safety backup task. |
| `pharma-ml-toolkit/tools/strip_notebook_outputs.py` | py | 3,266 | tooling | dev/CI | keep | Generate no-output variants of the executed workflow notebooks. |
| `pharma-ml-toolkit/tools/venv_repair.sh` | sh | 1,442 | tooling | dev/CI | keep | - |
| `pharma-ml-toolkit/tools/windows_engine_integration.py` | py | 11,308 | tooling | dev/CI | keep | Exercise bundled Vina, AutoGrid4 and AutoDock4 through toolkit APIs. |
| `pharma-ml-toolkit/tools/windows_engine_smoke.py` | py | 3,993 | tooling | dev/CI | keep | Run bundled Windows engines and a tiny synthetic Vina calculation. |
| `pharma-ml-toolkit/tools/zap_gate.py` | py | 5,104 | tooling | dev/CI | keep | The ZAP severity gate (part17 §4.4, Round 356 P1). |
| `pharma-ml-toolkit/tools/zap_target.py` | py | 6,615 | tooling | dev/CI | keep | The disposable penetration-test target (part17 §4.4, Round 356 P1). |
| `pharma-ml-toolkit/tools/zap_stage_config.py` | py | 12,451 | tooling | dev/CI | keep | The staged ZAP config generator + coverage cross-check (part26 R18, Round 437). |

### 4.14 toolkit-docs (250 files)

*References:* Referenced by docs/INDEX.md (generated module index), README links, and `tests/test_documentation_consistency.py` (the deliverable-set + ledger guards). Historical layers labeled HISTORICAL in place (part22 Phase 6 rule).

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `pharma-ml-toolkit/docs/ACCEPTANCE_SWEEP.md` | md | 21,782 | doc | no | keep (historical layers labeled in place) | ACCEPTANCE_SWEEP — part11_1 §46 (historical Phase Thirty-Nine gate) |
| `pharma-ml-toolkit/docs/ARCHITECTURE/BACKEND_FRONTEND_ARCHITECTURE.md` | md | 5,983 | doc | no | keep (historical layers labeled in place) | BACKEND_FRONTEND_ARCHITECTURE — part23 §9.3 (the architecture layer doc) |
| `pharma-ml-toolkit/docs/ARCHITECTURE/REPOSITORY_FILE_INVENTORY.md` | md | 563,291 | doc | no | keep (historical layers labeled in place) | REPOSITORY_FILE_INVENTORY — part22 §8.1 (Phase 5's per-file census) |
| `pharma-ml-toolkit/docs/ARCHITECTURE/REPOSITORY_STRUCTURE.md` | md | 8,537 | doc | no | keep (historical layers labeled in place) | REPOSITORY_STRUCTURE — part22 §8.6 (Phase 5's navigation deliverable) |
| `pharma-ml-toolkit/docs/ARCHITECTURE_REVIEW.md` | md | 9,969 | doc | no | keep (historical layers labeled in place) | ARCHITECTURE REVIEW — the §8 Scientific Workflow Engine evaluation |
| `pharma-ml-toolkit/docs/CAPABILITY_INTEGRATION_MATRIX.md` | md | 45,260 | doc | no | keep (historical layers labeled in place) | CAPABILITY_INTEGRATION_MATRIX — part11_1 §21 (Phase Sixteen) |
| `pharma-ml-toolkit/docs/CAPABILITY_MAP.md` | md | 8,135 | doc | no | keep (historical layers labeled in place) | Capability map — the nine-card-first audit (Phase 0) |
| `pharma-ml-toolkit/docs/CHECKPOINT_SCHEMA.md` | md | 11,465 | doc | no | keep (historical layers labeled in place) | The §13 checkpoint schema (envelope v2) |
| `pharma-ml-toolkit/docs/CLASSIFICATION_EVALUATION.md` | md | 2,035 | doc | no | keep (historical layers labeled in place) | Classification evaluation |
| `pharma-ml-toolkit/docs/COMPREHENSIVE_AUDIT_AND_REMEDIATION.md` | md | 7,604 | doc | no | keep (historical layers labeled in place) | Comprehensive Audit and Remediation — v1.2.203 (historical partX3 round) |
| `pharma-ml-toolkit/docs/CONFORMAL_CLASSIFICATION.md` | md | 6,202 | doc | no | keep (historical layers labeled in place) | Split-conformal classification sets |
| `pharma-ml-toolkit/docs/CONFORMAL_REGRESSION.md` | md | 4,246 | doc | no | keep (historical layers labeled in place) | Split-conformal regression intervals |
| `pharma-ml-toolkit/docs/COVERAGE.md` | md | 227,281 | doc | no | keep (historical layers labeled in place) | RAR → PharmaML Coverage Matrix |
| `pharma-ml-toolkit/docs/COVERAGE_DIAGNOSTICS.md` | md | 2,610 | doc | no | keep (historical layers labeled in place) | Evaluating coverage by group |
| `pharma-ml-toolkit/docs/DATA_AUDIT.md` | md | 3,733 | doc | no | keep (historical layers labeled in place) | Data Audit — the shipped example-data database (1.2.46) |
| `pharma-ml-toolkit/docs/DATA_SPLITTING.md` | md | 7,978 | doc | no | keep (historical layers labeled in place) | Choosing and checking data splits |
| `pharma-ml-toolkit/docs/DESIGN.md` | md | 7,151 | doc | no | keep (historical layers labeled in place) | DESIGN — the PharmaML Studio design system (part18 §12.4) |
| `pharma-ml-toolkit/docs/DESIGN_SYSTEM_IMPLEMENTATION_AUDIT.md` | md | 3,317 | doc | no | keep (historical layers labeled in place) | Design System Implementation Audit — PharmaML Studio |
| `pharma-ml-toolkit/docs/DESIGN_SYSTEM_IMPLEMENTATION_REPORT.md` | md | 2,522 | doc | no | keep (historical layers labeled in place) | Design System Implementation Report — v1.2.202 |
| `pharma-ml-toolkit/docs/DESIGN_SYSTEM_MIGRATION.md` | md | 3,697 | doc | no | keep (historical layers labeled in place) | Design System Migration — part7 → Mineral |
| `pharma-ml-toolkit/docs/FEATURES.md` | md | 35,926 | doc | no | keep (historical layers labeled in place) | Feature inventory — the truthful traceability matrix |
| `pharma-ml-toolkit/docs/FINAL_REPORT.md` | md | 21,090 | doc | no | keep (historical layers labeled in place) | PharmaML Studio — part8 Final Report (v1.2.212) |
| `pharma-ml-toolkit/docs/GENERATIVE_SA.md` | md | 3,549 | doc | no | keep (historical layers labeled in place) | Synthesizability-aware generation |
| `pharma-ml-toolkit/docs/GITHUB_CATALOG_LINKCHECK.md` | md | 9,458 | doc | no | keep (historical layers labeled in place) | GitHub Research Repository Catalog — link check (round 199) |
| `pharma-ml-toolkit/docs/GITHUB_RESEARCH_CATALOG_AUDIT.md` | md | 25,447 | doc | no | keep (historical layers labeled in place) | GitHub Research Repository Catalog — one-by-one disposition |
| `pharma-ml-toolkit/docs/GUI_GAP_AUDIT.md` | md | 11,362 | doc | no | keep (historical layers labeled in place) | GUI / Visualization / Export Gap Audit (§12, part5-continuation rounds 4 + 12) |
| `pharma-ml-toolkit/docs/INDEX.md` | md | 85,052 | doc | no | keep (historical layers labeled in place) | Module index |
| `pharma-ml-toolkit/docs/INTERRUPTED_RELEASE_RECOVERY.md` | md | 3,978 | doc | no | keep (historical layers labeled in place) | Interrupted release: read-only inventory and manual recovery |
| `pharma-ml-toolkit/docs/LEAKAGE_AUDIT.md` | md | 9,983 | doc | no | keep (historical layers labeled in place) | Data-Leakage Audit — the rar, the toolkit, the web mirror |
| `pharma-ml-toolkit/docs/MD_COLLECTIVE_VARIABLES.md` | md | 4,114 | doc | no | keep (historical layers labeled in place) | Collective variables (PLUMED-style) |
| `pharma-ml-toolkit/docs/MD_VISUALIZATION.md` | md | 2,529 | doc | no | keep (historical layers labeled in place) | Molecular-dynamics metric plots |
| `pharma-ml-toolkit/docs/MIGRATION_TAURI2.md` | md | 19,502 | doc | no | keep (historical layers labeled in place) | MIGRATION_TAURI2 — historical part11 campaign ledger |
| `pharma-ml-toolkit/docs/MIGRATION_WINUI3.md` | md | 17,807 | doc | no | keep (historical layers labeled in place) | MIGRATION_WINUI3 — historical part10 campaign ledger |
| `pharma-ml-toolkit/docs/ML/MULTI_RESPONSE_ML.md` | md | 5,535 | doc | no | keep (historical layers labeled in place) | Generic Multi-Response / Multi-Output ML — part17 §5, the M1 lane |
| `pharma-ml-toolkit/docs/ML/RESPONSE_SURFACE_METHODOLOGY.md` | md | 9,314 | doc | no | keep (historical layers labeled in place) | Response Surface Methodology (RSM) — part17 §6, the R1 lane |
| `pharma-ml-toolkit/docs/MULTIOBJECTIVE_WORKFLOW.md` | md | 2,204 | doc | no | keep (historical layers labeled in place) | Multi-objective study: plot and shortlist |
| `pharma-ml-toolkit/docs/NINE_CARD_EVIDENCE.md` | md | 6,341 | doc | no | keep (historical layers labeled in place) | The §11 nine-card evidence contract |
| `pharma-ml-toolkit/docs/PART5_BASELINE_V1.2.172.json` | json | 83,376 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/PART5_PHASE0_AUDIT.md` | md | 36,431 | doc | no | keep (historical layers labeled in place) | Part 5 — phase 0 baseline and restore audit |
| `pharma-ml-toolkit/docs/PROJECT_STATUS.md` | md | 124,656 | doc | no | keep (historical layers labeled in place) | PROJECT_STATUS — historical status snapshot |
| `pharma-ml-toolkit/docs/QA/AUTOMATED_TEST_MATRIX.md` | md | 2,580 | doc | no | keep (historical layers labeled in place) | AUTOMATED TEST MATRIX — part14 §13 deliverable #3 |
| `pharma-ml-toolkit/docs/QA/BACKEND_AUDIT.md` | md | 7,370 | doc | no | keep (historical layers labeled in place) | BACKEND AUDIT — part15 §13 deliverable #2 |
| `pharma-ml-toolkit/docs/QA/BACKEND_FRONTEND_TRACEABILITY.md` | md | 7,796 | doc | no | keep (historical layers labeled in place) | BACKEND–FRONTEND TRACEABILITY — MASTER_PROMPT part20 deliverable B (round 370) |
| `pharma-ml-toolkit/docs/QA/BLOCKED_TESTS_AND_SOLUTIONS.md` | md | 9,829 | doc | no | keep (historical layers labeled in place) | BLOCKED TESTS AND SOLUTIONS — part14 §13 deliverable #7 |
| `pharma-ml-toolkit/docs/QA/COMPREHENSIVE_CURRENT_STATE_AUDIT.md` | md | 20,242 | doc | no | keep (historical layers labeled in place) | COMPREHENSIVE CURRENT STATE AUDIT — part16 §3 (Phase 0) deliverable |
| `pharma-ml-toolkit/docs/QA/COMPREHENSIVE_REPOSITORY_AUDIT.md` | md | 29,439 | doc | no | keep (historical layers labeled in place) | COMPREHENSIVE REPOSITORY AUDIT — part15 §13 deliverable #1 |
| `pharma-ml-toolkit/docs/QA/DEFECT_REGISTER.md` | md | 19,386 | doc | no | keep (historical layers labeled in place) | DEFECT REGISTER — part14 §13.2 |
| `pharma-ml-toolkit/docs/QA/FEATURE_GAP_AND_IMPROVEMENT_REPORT.md` | md | 13,427 | doc | no | keep (historical layers labeled in place) | FEATURE_GAP_AND_IMPROVEMENT_REPORT — part22 Phase 7 (§10) |
| `pharma-ml-toolkit/docs/QA/FINAL_AUDIT_SUMMARY.md` | md | 6,898 | doc | no | keep (historical layers labeled in place) | FINAL_AUDIT_SUMMARY — part23 §9.3 / the FINAL ACCEPTANCE RULES view |
| `pharma-ml-toolkit/docs/QA/FRONTEND_AUDIT.md` | md | 6,529 | doc | no | keep (historical layers labeled in place) | FRONTEND AUDIT — part15 §13 deliverable #3 |
| `pharma-ml-toolkit/docs/QA/FULL_REPOSITORY_AUDIT.md` | md | 13,961 | doc | no | keep (historical layers labeled in place) | FULL REPOSITORY AUDIT — MASTER_PROMPT part20 (round 370) |
| `pharma-ml-toolkit/docs/QA/IMPROVEMENT_ROADMAP.md` | md | 17,956 | doc | no | keep (historical layers labeled in place) | IMPROVEMENT ROADMAP — part15 §13 deliverable #9 (the part16 era rides it forward) |
| `pharma-ml-toolkit/docs/QA/MANUAL_TEST_CHECKLIST.md` | md | 10,230 | doc | no | keep (historical layers labeled in place) | MANUAL TEST CHECKLIST — part14 §13 deliverable #2 |
| `pharma-ml-toolkit/docs/QA/MASTER_TEST_PLAN.md` | md | 3,863 | doc | no | keep (historical layers labeled in place) | MASTER TEST PLAN — part14 §13 deliverable #1 |
| `pharma-ml-toolkit/docs/QA/ML_DL_VISUALIZATION_TEST_REPORT.md` | md | 8,244 | doc | no | keep (historical layers labeled in place) | ML/DL Visualization Test Report — Round 372 (MASTER_PROMPT part21 §11/§12.D) |
| `pharma-ml-toolkit/docs/QA/ML_DL_VISUALIZATION_UNIFICATION.md` | md | 14,517 | doc | no | keep (historical layers labeled in place) | ML/DL Visualization Unification — Round 372 (MASTER_PROMPT part21 §3) |
| `pharma-ml-toolkit/docs/QA/PART14_PHASE1_AUDIT.md` | md | 16,065 | doc | no | keep (historical layers labeled in place) | PART14 PHASE-1 AUDIT — the factual repository and testing audit |
| `pharma-ml-toolkit/docs/QA/PART23_BASELINE_AND_REPRODUCTION.md` | md | 27,649 | doc | no | keep (historical layers labeled in place) | PART23 — Phase 0 Baseline Inventory and Reproduction Plan |
| `pharma-ml-toolkit/docs/QA/PART23_CHART_INTEGRATION_MATRIX.md` | md | 23,720 | doc | no | keep (historical layers labeled in place) | Part23 §5.2 — Workflow-by-Workflow Chart Integration Matrix |
| `pharma-ml-toolkit/docs/QA/PART23_STAGE_D_BASELINE_AND_ACCEPTANCE.md` | md | 21,834 | doc | no | keep (historical layers labeled in place) | PART23 — Stage D Baseline (Phase-0, read-only) and Acceptance Record |
| `pharma-ml-toolkit/docs/QA/PENETRATION_TEST_PLAN.md` | md | 8,476 | doc | no | keep (historical layers labeled in place) | PENETRATION TEST PLAN — part17 §4.5 deliverable (Round 356, lane P1) |
| `pharma-ml-toolkit/docs/QA/PENETRATION_TEST_REPORT.md` | md | 8,088 | doc | no | keep (historical layers labeled in place) | PENETRATION TEST REPORT — part17 §4.5 deliverable (Round 356, lane P1) |
| `pharma-ml-toolkit/docs/QA/R437_PEN_TEST_CANCELLATION_FORENSICS.md` | md | 7,059 | doc | no | keep | The 16-ride cancellation forensics + the staged rework justification (part26 R18, Round 437). |
| `pharma-ml-toolkit/docs/QA/PERFORMANCE_BASELINES.md` | md | 4,202 | doc | no | keep (historical layers labeled in place) | PERFORMANCE BASELINES — part15 §13 deliverable (refreshed round 342) |
| `pharma-ml-toolkit/docs/QA/RELEASE_ACCEPTANCE_REPORT.md` | md | 6,957 | doc | no | keep (historical layers labeled in place) | RELEASE ACCEPTANCE REPORT — part14 §13 deliverable #8 |
| `pharma-ml-toolkit/docs/QA/RELEASE_BLOCKERS.md` | md | 2,791 | doc | no | keep (historical layers labeled in place) | RELEASE BLOCKERS — part15 §13 deliverable #8 |
| `pharma-ml-toolkit/docs/QA/REPOSITORY_REORGANIZATION_REPORT.md` | md | 19,037 | doc | no | keep (historical layers labeled in place) | REPOSITORY_REORGANIZATION_REPORT — part22 Phase 5 / Stage D (§8) |
| `pharma-ml-toolkit/docs/QA/ROUND356_COMPREHENSIVE_AUDIT.md` | md | 21,281 | doc | no | keep (historical layers labeled in place) | ROUND356_COMPREHENSIVE_AUDIT — part17 §2 (the opening-round re-inspection) |
| `pharma-ml-toolkit/docs/QA/ROUND368_API_TRACEABILITY_MATRIX.md` | md | 34,609 | doc | no | keep (historical layers labeled in place) | ROUND 368 API TRACEABILITY MATRIX (part19, Phase 3) |
| `pharma-ml-toolkit/docs/QA/ROUND368_BASELINE_REPORT.md` | md | 7,550 | doc | no | keep (historical layers labeled in place) | ROUND 368 BASELINE REPORT (part19, Phase 0) |
| `pharma-ml-toolkit/docs/QA/ROUND368_FINAL_REPORT.md` | md | 15,700 | doc | no | keep (historical layers labeled in place) | ROUND 368 FINAL REPORT (MASTER_PROMPT part19 — 2026-11-27) |
| `pharma-ml-toolkit/docs/QA/ROUND368_PR_RECONCILIATION.md` | md | 8,925 | doc | no | keep (historical layers labeled in place) | ROUND 368 PR RECONCILIATION — PR #15 "Clarify toolkit parity and verification claims" (part19, P |
| `pharma-ml-toolkit/docs/QA/ROUND368_SCIENTIFIC_VALIDATION_REPORT.md` | md | 12,906 | doc | no | keep (historical layers labeled in place) | ROUND 368 SCIENTIFIC VALIDATION REPORT (part19, Phase 5) |
| `pharma-ml-toolkit/docs/QA/ROUND372_PREVIOUS_TASK_REVALIDATION.md` | md | 29,689 | doc | no | keep (historical layers labeled in place) | ROUND 372 PREVIOUS-TASK REVALIDATION (MASTER_PROMPT part21 / Round 372 — Phase-1) |
| `pharma-ml-toolkit/docs/QA/SECURITY_AUDIT.md` | md | 5,782 | doc | no | keep (historical layers labeled in place) | SECURITY AUDIT — part15 §13 deliverable #4 |
| `pharma-ml-toolkit/docs/QA/SECURITY_REMEDIATION_REGISTER.md` | md | 3,335 | doc | no | keep (historical layers labeled in place) | SECURITY REMEDIATION REGISTER — part17 §4.5 deliverable (Round 356, lane P1) |
| `pharma-ml-toolkit/docs/QA/SECURITY_TEST_REPORT.md` | md | 3,626 | doc | no | keep (historical layers labeled in place) | SECURITY TEST REPORT — part14 §13 deliverable #6 |
| `pharma-ml-toolkit/docs/QA/TEST_AND_VERIFICATION_REPORT.md` | md | 3,816 | doc | no | keep (historical layers labeled in place) | TEST_AND_VERIFICATION_REPORT — part23 §9.3 (the verification-layer doc) |
| `pharma-ml-toolkit/docs/QA/TEST_EXECUTION_REPORT.md` | md | 129,365 | doc | no | keep (historical layers labeled in place) | TEST EXECUTION REPORT — part15 §13 deliverable #5 (the part16 era rides it forward) |
| `pharma-ml-toolkit/docs/QA/THREAT_MODEL.md` | md | 8,344 | doc | no | keep (historical layers labeled in place) | THREAT MODEL — part17 §4.5 deliverable (Round 356, lane P1) |
| `pharma-ml-toolkit/docs/QA/WINDOWS_CLEAN_INSTALL_REPORT.md` | md | 6,728 | doc | no | keep (historical layers labeled in place) | WINDOWS CLEAN INSTALL REPORT (part19, Phase 8 — Round 368, 2026-11-27) |
| `pharma-ml-toolkit/docs/QA/WINDOWS_EXE_MSI_AUDIT.md` | md | 8,221 | doc | no | keep (historical layers labeled in place) | WINDOWS EXE/MSI AUDIT — MASTER_PROMPT part20 deliverable C (round 370) |
| `pharma-ml-toolkit/docs/QA/WINDOWS_TEST_MATRIX.md` | md | 3,212 | doc | no | keep (historical layers labeled in place) | WINDOWS TEST MATRIX — part14 §13 deliverable #4 |
| `pharma-ml-toolkit/docs/QA/WINDOWS_VALIDATION_GUIDE.md` | md | 4,715 | doc | no | keep (historical layers labeled in place) | WINDOWS VALIDATION GUIDE — part15 §13 deliverable #7 |
| `pharma-ml-toolkit/docs/QA/WORKFLOW_ENHANCEMENT_ROADMAP.md` | md | 189,737 | doc | no | keep (historical layers labeled in place) | WORKFLOW ENHANCEMENT ROADMAP — the nine-workspace plan (part21 / Round 372) |
| `pharma-ml-toolkit/docs/RELEASE_AUDIT.md` | md | 4,803 | doc | no | keep (historical layers labeled in place) | Read-only release archive audit |
| `pharma-ml-toolkit/docs/RELEASE_READINESS.md` | md | 36,967 | doc | no | keep (historical layers labeled in place) | Release readiness — historical Phase-6 evidence report (part6 §16) |
| `pharma-ml-toolkit/docs/RESEARCH_WORKFLOWS.md` | md | 31,707 | doc | no | keep (historical layers labeled in place) | Incremental research workflow additions |
| `pharma-ml-toolkit/docs/RESUME.md` | md | 9,834 | doc | no | keep (historical layers labeled in place) | RESUME — the anti-rollback protocol |
| `pharma-ml-toolkit/docs/STANDALONE_TESTING.md` | md | 2,600 | doc | no | keep (historical layers labeled in place) | Standalone release testing |
| `pharma-ml-toolkit/docs/TEST_PROFILES.md` | md | 6,744 | doc | no | keep (historical layers labeled in place) | Test profiles (Part 5, incremental) |
| `pharma-ml-toolkit/docs/assets/chart-readability.png` | png | 94,635 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/assets/github-hero.svg` | svg | 4,503 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/assets/github-social-preview.png` | png | 58,937 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/assets/web-console-v1.2.160.png` | png | 227,349 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/assets/web-console-v1.2.161.png` | png | 208,657 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/GUI_AUDIT.md` | md | 21,399 | doc | no | keep (historical layers labeled in place) | GUI Audit — historical Tkinter/PySide6 redesign map |
| `pharma-ml-toolkit/docs/gui/GUI_REDESIGN.md` | md | 29,540 | doc | no | keep (historical layers labeled in place) | PharmaML Studio — retired PySide6 GUI redesign (historical) |
| `pharma-ml-toolkit/docs/gui/screenshots/dashboard_dark_teal.png` | png | 82,227 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/dashboard_qdarkstyle.png` | png | 87,304 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/data_explorer_dark_teal.png` | png | 180,085 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/model_analysis_dark_teal.png` | png | 80,757 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/p14r326-pins-desktop.png` | png | 226,473 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/p14r326-pins-mobile.png` | png | 133,806 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/p14r328-pins-desktop.png` | png | 226,032 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/p14r328-pins-mobile.png` | png | 134,201 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/p14r329-pins-desktop.png` | png | 227,977 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/p14r329-pins-mobile.png` | png | 71,797 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/p14r330-pins-desktop.png` | png | 27,426 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/p14r330-pins-mobile.png` | png | 21,004 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/p14r331-pins-desktop.png` | png | 741,682 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/p14r331-pins-mobile.png` | png | 627,132 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/p14r332-pins-desktop.png` | png | 331,744 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/p14r332-pins-mobile.png` | png | 311,494 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/p14r333-pins-desktop.png` | png | 331,662 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/p14r333-pins-mobile.png` | png | 311,532 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/p14r335-desktop.png` | png | 744,520 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/p14r335-mobile.png` | png | 630,059 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r289-startup-gate-datasets.png` | png | 60,257 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r289-web-console-1229.png` | png | 193,780 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r290-ml-explainability-mobile.png` | png | 63,808 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r290-ml-explainability-stage.png` | png | 79,410 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r291-dl-learning-curve.png` | png | 502,301 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r291-ml-ad-scatter.png` | png | 617,932 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r291-ml-parity-dark.png` | png | 518,374 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r291-ml-parity-inspector.png` | png | 521,409 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r291-ml-parity-mobile.png` | png | 596,243 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r291-ml-shap-bar.png` | png | 671,333 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r291-pkpd-curve.png` | png | 364,877 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r311-boot-introduction-desktop.png` | png | 119,111 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r311-generative-dark-desktop.png` | png | 132,971 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r311-generative-error-422-desktop.png` | png | 102,371 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r311-generative-validate-desktop.png` | png | 90,578 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r311-generative-verdict-desktop.png` | png | 92,892 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r311-visualization-mdseries-desktop.png` | png | 79,725 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r311-visualization-mobile-390.png` | png | 54,824 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r311-visualization-registry-desktop.png` | png | 92,075 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r311-visualization-report-desktop.png` | png | 91,495 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r311-visualization-stat-inspect-desktop.png` | png | 84,259 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r312-pins-desktop.png` | png | 226,090 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r312-pins-mobile.png` | png | 133,820 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r313-gnn-predict-table-desktop.png` | png | 85,090 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r313-gnn-train-card-desktop.png` | png | 81,477 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r313-pins-desktop.png` | png | 225,616 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r313-pins-mobile.png` | png | 133,525 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r314-admet-card-desktop.png` | png | 127,161 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r314-admet-invalid-desktop.png` | png | 126,028 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r314-pins-desktop.png` | png | 221,716 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r315-dta-card-desktop.png` | png | 129,186 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r315-dta-invalid-desktop.png` | png | 128,212 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r315-pins-desktop.png` | png | 221,228 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r315-pins-mobile.png` | png | 131,919 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r316-pins-desktop.png` | png | 218,102 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r316-repurposing-card-desktop.png` | png | 131,839 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r316-repurposing-gate-desktop.png` | png | 133,066 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r317-drugresponse-card-desktop.png` | png | 137,632 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r317-drugresponse-gate-desktop.png` | png | 129,582 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r317-pins-desktop.png` | png | 221,041 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r318-pharmacogenomics-card-desktop.png` | png | 142,922 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r318-pharmacogenomics-gate-desktop.png` | png | 111,612 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r318-pins-desktop.png` | png | 221,269 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r318-pins-mobile.png` | png | 12,060 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r321-multiobjective-card-desktop.png` | png | 125,150 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r321-multiobjective-gate-desktop.png` | png | 123,374 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r321-pins-desktop.png` | png | 232,235 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r321-pins-mobile.png` | png | 133,630 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r322-phase6-desktop.png` | png | 134,273 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r322-phase6-mobile.png` | png | 135,106 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r322-recovery-desktop.png` | png | 193,894 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r322-recovery-mobile.png` | png | 135,061 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r323-pins-desktop.png` | png | 223,197 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r323-pins-mobile.png` | png | 138,085 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r323-workflowbuilder-card-desktop.png` | png | 176,226 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r323-workflowbuilder-gate-desktop.png` | png | 148,064 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r324-pins-desktop.png` | png | 226,355 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r324-pins-mobile.png` | png | 134,031 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r325-pins-desktop.png` | png | 222,271 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r325-pins-mobile.png` | png | 137,746 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r404-datasets-chem-figures.png` | png | 81,601 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r404-datasets-inline-histogram.png` | png | 55,505 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r404-evaluation-charts.png` | png | 40,659 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r404-gridbox-3d.png` | png | 51,764 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r404-gridbox-noreceptor-webgl.png` | png | 52,094 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r404-point-inspection.png` | png | 46,505 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r404-spacing-validation-blocked.png` | png | 52,150 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r404-visualization-descoped.png` | png | 89,677 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r405-1024x768.png` | png | 120,322 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r405-1280x800.png` | png | 128,224 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r405-1440x900.png` | png | 162,453 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r405-1920x1080.png` | png | 212,318 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r405-390x844.png` | png | 79,552 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r405-768x1024.png` | png | 145,173 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r405-ml-1920.png` | png | 160,723 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/r405-suggested-input-ml.png` | png | 137,677 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/round217_hero_bestofml.png` | png | 194,219 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/round219_hero_responseai.png` | png | 61,024 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/gui/screenshots/settings_light_teal.png` | png | 43,666 | doc | no | keep (historical layers labeled in place) | image asset/evidence |
| `pharma-ml-toolkit/docs/part12_audit/ARCHITECTURE_REVIEW.md` | md | 5,429 | doc | no | keep (historical layers labeled in place) | Architecture Review (part12 Phase 1) |
| `pharma-ml-toolkit/docs/part12_audit/BACKEND_GUI_INTEGRATION_MATRIX.md` | md | 7,772 | doc | no | keep (historical layers labeled in place) | Backend–GUI Integration Matrix (part12 Phase 3) |
| `pharma-ml-toolkit/docs/part12_audit/BUG_REPORT.md` | md | 7,404 | doc | no | keep (historical layers labeled in place) | Bug Report (part12 Phase 1–2) |
| `pharma-ml-toolkit/docs/part12_audit/COMPREHENSIVE_PROJECT_AUDIT.md` | md | 14,450 | doc | no | keep (historical layers labeled in place) | MASTER_PROMPT part12 — Phase 1 Compliance Matrix (COMPREHENSIVE_PROJECT_AUDIT) |
| `pharma-ml-toolkit/docs/part12_audit/FEATURE_GAP_AND_GITHUB_REFERENCES.md` | md | 7,886 | doc | no | keep (historical layers labeled in place) | Feature Gap and GitHub References (part12 PART 20) |
| `pharma-ml-toolkit/docs/part12_audit/PERFORMANCE_REPORT.md` | md | 3,745 | doc | no | keep (historical layers labeled in place) | Performance Report (part12 PART 6) |
| `pharma-ml-toolkit/docs/part12_audit/SCIENTIFIC_VALIDATION_REPORT.md` | md | 6,118 | doc | no | keep (historical layers labeled in place) | Scientific Validation Report (part12) |
| `pharma-ml-toolkit/docs/part12_audit/SECURITY_AND_PACKAGING_AUDIT.md` | md | 5,138 | doc | no | keep (historical layers labeled in place) | Security and Packaging Audit (part12 PART 16) |
| `pharma-ml-toolkit/docs/part12_audit/WINDOWS_CLEAN_INSTALL_REPORT.md` | md | 7,489 | doc | no | keep (historical layers labeled in place) | Windows Clean-Install Report (part12 PART 16 mandatory gate) |
| `pharma-ml-toolkit/docs/part8_SECTION_14_2_PROPOSALS.md` | md | 6,540 | doc | no | keep (historical layers labeled in place) | §14.2 Feature Proposals — Round 5 (v1.2.209) |
| `pharma-ml-toolkit/docs/plans/PART5_S11_S14_CONTINUATION.md` | md | 18,258 | doc | no | keep (historical layers labeled in place) | Part 5 Continuation Plan — §11–§14 onto main @ v1.2.174 |
| `pharma-ml-toolkit/docs/release-audits/v1.2.174-part5-r5-SUMMARY.md` | md | 3,155 | doc | no | keep (historical layers labeled in place) | Archive audit — not a release certification |
| `pharma-ml-toolkit/docs/release-audits/v1.2.174-part5-r5-profile-results.json` | json | 2,928 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.174-part5-r5-report.json` | json | 94,031 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.175-part5-r5-SUMMARY.md` | md | 3,690 | doc | no | keep (historical layers labeled in place) | Archive audit — not a release certification |
| `pharma-ml-toolkit/docs/release-audits/v1.2.175-part5-r5-profile-results.json` | json | 3,940 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.175-part5-r5-report.json` | json | 95,367 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.176-part5-r6-SUMMARY.md` | md | 4,616 | doc | no | keep (historical layers labeled in place) | Archive audit — not a release certification |
| `pharma-ml-toolkit/docs/release-audits/v1.2.176-part5-r6-profile-results.json` | json | 4,895 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.176-part5-r6-report.json` | json | 97,231 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.177-part5-r7-profile-results.json` | json | 4,651 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.177-part5-r7/SUMMARY.md` | md | 4,520 | doc | no | keep (historical layers labeled in place) | Archive audit — not a release certification |
| `pharma-ml-toolkit/docs/release-audits/v1.2.177-part5-r7/report.json` | json | 97,696 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.178-part5-r8-profile-results.json` | json | 5,031 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.178-part5-r8/SUMMARY.md` | md | 4,895 | doc | no | keep (historical layers labeled in place) | Archive audit — not a release certification |
| `pharma-ml-toolkit/docs/release-audits/v1.2.178-part5-r8/report.json` | json | 98,803 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.179-part5-r9-profile-results.json` | json | 5,563 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.179-part5-r9/SUMMARY.md` | md | 5,427 | doc | no | keep (historical layers labeled in place) | Archive audit — not a release certification |
| `pharma-ml-toolkit/docs/release-audits/v1.2.179-part5-r9/report.json` | json | 100,085 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.180-part5-r10-profile-results.json` | json | 6,323 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.180-part5-r10/SUMMARY.md` | md | 6,177 | doc | no | keep (historical layers labeled in place) | Archive audit — not a release certification |
| `pharma-ml-toolkit/docs/release-audits/v1.2.180-part5-r10/report.json` | json | 101,575 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.181-part5-r11-profile-results.json` | json | 6,442 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.181-part5-r11/SUMMARY.md` | md | 6,210 | doc | no | keep (historical layers labeled in place) | Archive audit — not a release certification |
| `pharma-ml-toolkit/docs/release-audits/v1.2.181-part5-r11/report.json` | json | 102,439 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.182-part5-r12-profile-results.json` | json | 6,222 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.182-part5-r12/SUMMARY.md` | md | 6,009 | doc | no | keep (historical layers labeled in place) | Archive audit — not a release certification |
| `pharma-ml-toolkit/docs/release-audits/v1.2.182-part5-r12/report.json` | json | 102,771 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.183-part5-r13/SUMMARY.md` | md | 1,072 | doc | no | keep (historical layers labeled in place) | Archive audit — not a release certification |
| `pharma-ml-toolkit/docs/release-audits/v1.2.183-part5-r13/report.json` | json | 108,932 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.184-part6-r14/SUMMARY.md` | md | 1,072 | doc | no | keep (historical layers labeled in place) | Archive audit — not a release certification |
| `pharma-ml-toolkit/docs/release-audits/v1.2.184-part6-r14/report.json` | json | 109,623 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.201-r33-profile-results.json` | json | 4,354 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.201-r33/SUMMARY.md` | md | 4,024 | doc | no | keep (historical layers labeled in place) | Archive audit — not a release certification |
| `pharma-ml-toolkit/docs/release-audits/v1.2.201-r33/report.json` | json | 124,174 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.222-r278/SUMMARY.md` | md | 1,073 | doc | no | keep (historical layers labeled in place) | Archive audit — not a release certification |
| `pharma-ml-toolkit/docs/release-audits/v1.2.222-r278/report.json` | json | 136,646 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.223-r279/SUMMARY.md` | md | 1,073 | doc | no | keep (historical layers labeled in place) | Archive audit — not a release certification |
| `pharma-ml-toolkit/docs/release-audits/v1.2.223-r279/report.json` | json | 142,812 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/release-audits/v1.2.226-r283/SUMMARY.md` | md | 1,073 | doc | no | keep (historical layers labeled in place) | Archive audit — not a release certification |
| `pharma-ml-toolkit/docs/release-audits/v1.2.226-r283/report.json` | json | 147,967 | doc | no | keep (historical layers labeled in place) | - |
| `pharma-ml-toolkit/docs/research/REGISTRY_RECONCILIATION.md` | md | 4,793 | doc | no | keep (historical layers labeled in place) | Registry Reconciliation — Link Registry × Research Catalog |
| `pharma-ml-toolkit/docs/security/INSTALLER_SIGNING_ASSESSMENT.md` | md | 6,378 | doc | no | keep (historical layers labeled in place) | Installer Digital-Signing Assessment (part13 Phase 2, Blocker C) |
| `pharma-ml-toolkit/docs/security/PAT_EXPOSURE_REMEDIATION.md` | md | 11,465 | doc | no | keep (historical layers labeled in place) | PAT Exposure Remediation — pharma-ml-toolkit monorepo |

### 4.15 toolkit-legacy (154 files)

*References:* The quarantine: retired code kept for history. Guarded by `tests/test_legacy_retirement.py` (must stay retired, never imported).

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `pharma-ml-toolkit/legacy/README.md` | md | 2,234 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | - |
| `pharma-ml-toolkit/legacy/studio.py` | py | 2,861 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | RETIRED (part18 §10, the owner's mandatory directive) -- this file |
| `pharma-ml-toolkit/legacy/tests_ui/__init__.py` | py | 47 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The Studio/UI suite (Qt envelope tests).""" |
| `pharma-ml-toolkit/legacy/tests_ui/conftest.py` | py | 3,084 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Test bootstrap for the Studio UI tests. |
| `pharma-ml-toolkit/legacy/tests_ui/test_active_learning_tab.py` | py | 7,805 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | (part8 §14.1, round 5) The Active Learning tab in ML Workbench. |
| `pharma-ml-toolkit/legacy/tests_ui/test_ad_views.py` | py | 4,247 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | (part8 Phase 10) the completed Applicability-Domain views. |
| `pharma-ml-toolkit/legacy/tests_ui/test_bestofml_page.py` | py | 18,154 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Best-of ML Workbench page tests (increment 10): real engines, real numbers. |
| `pharma-ml-toolkit/legacy/tests_ui/test_biology_expression_path.py` | py | 2,944 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Biology expression-path sharing (R29-d). |
| `pharma-ml-toolkit/legacy/tests_ui/test_biology_page.py` | py | 8,136 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Biology Workbench page tests (increment 4): real API, real numbers. |
| `pharma-ml-toolkit/legacy/tests_ui/test_chart_export.py` | py | 4,596 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Per-page chart export (R30-c, part7 §17 engine). |
| `pharma-ml-toolkit/legacy/tests_ui/test_chart_inspector.py` | py | 11,787 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Round 232 -- Part-3 §21 slice 1: the ChartInspector hover layer. |
| `pharma-ml-toolkit/legacy/tests_ui/test_chemistry_page.py` | py | 12,672 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Chemistry Workbench page tests (increment 2): real API, real guards. |
| `pharma-ml-toolkit/legacy/tests_ui/test_data_audit_page.py` | py | 3,632 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Data Explorer quality controls call the real audit and discard stale results.""" |
| `pharma-ml-toolkit/legacy/tests_ui/test_data_table.py` | py | 2,457 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Data table model/view tests: real frames, sorting, copy, empty state.""" |
| `pharma-ml-toolkit/legacy/tests_ui/test_dataset_provenance_gui.py` | py | 4,369 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | (part8 §14.2 Proposal A, round 6) The GUI wiring half. |
| `pharma-ml-toolkit/legacy/tests_ui/test_deep_learning_page.py` | py | 15,345 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Deep Learning Workbench page tests (increment 7): real API, real numbers. |
| `pharma-ml-toolkit/legacy/tests_ui/test_design_tokens.py` | py | 16,683 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Design-token compliance (Mineral §4/§5/§6 + the §2 alternates). |
| `pharma-ml-toolkit/legacy/tests_ui/test_dl_efficiency_lab.py` | py | 7,009 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Deep Learning Efficiency + GNN lab tests — part6 Phase 3, batch 3. |
| `pharma-ml-toolkit/legacy/tests_ui/test_docking_page.py` | py | 12,561 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Docking Workbench page tests (increment 5): real API, real numbers. |
| `pharma-ml-toolkit/legacy/tests_ui/test_experiment_compare.py` | py | 4,916 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | §17C UI — the experiment-comparison dialog + Job Center wiring. |
| `pharma-ml-toolkit/legacy/tests_ui/test_export_gui.py` | py | 7,649 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | GUI-side §17 export tests: the panels and the Image Lab controls. |
| `pharma-ml-toolkit/legacy/tests_ui/test_feature_config_page.py` | py | 4,748 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | (part8 Phase D) the Chemistry Lab's structured feature configuration. |
| `pharma-ml-toolkit/legacy/tests_ui/test_figure_host.py` | py | 11,783 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The shared backend-figure renderer (part8 §4.1/§4.2) — tests. |
| `pharma-ml-toolkit/legacy/tests_ui/test_file_split_audit.py` | py | 5,409 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Studio's separate-file audit calls the real backend and protects summaries.""" |
| `pharma-ml-toolkit/legacy/tests_ui/test_focus_visibility.py` | py | 6,462 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Focus-visibility audit (R30-b, part7 §8 accessibility). |
| `pharma-ml-toolkit/legacy/tests_ui/test_font_loader.py` | py | 3,053 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Font loading (Mineral §5): IBM Plex Sans + JetBrains Mono with fallbacks.""" |
| `pharma-ml-toolkit/legacy/tests_ui/test_foundations_page.py` | py | 10,843 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Foundations Workbench page tests (increment 9): real engines, real numbers. |
| `pharma-ml-toolkit/legacy/tests_ui/test_generative_page.py` | py | 20,707 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Generative Workbench page tests (increment 8): real API, real numbers. |
| `pharma-ml-toolkit/legacy/tests_ui/test_headless_platform.py` | py | 4,154 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Round 232 -- the platform-aware headless probe (the Windows fix). |
| `pharma-ml-toolkit/legacy/tests_ui/test_image_1to1_246.py` | py | 11,605 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Round 246 -- Part-3 §21.4: the original-resolution (1:1) view tests. |
| `pharma-ml-toolkit/legacy/tests_ui/test_image_hover_probe.py` | py | 11,763 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Round 240 -- Part-3 SS21.4: image pixel/channel inspection tests. |
| `pharma-ml-toolkit/legacy/tests_ui/test_image_lab_page.py` | py | 14,528 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Image Lab page tests (increment 12): real engines, real numbers. |
| `pharma-ml-toolkit/legacy/tests_ui/test_image_subpixel_245.py` | py | 11,421 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Round 245 -- Part-3 §23.10: sub-pixel mapping disclosure tests. |
| `pharma-ml-toolkit/legacy/tests_ui/test_job_worker.py` | py | 12,788 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Job worker tests (16.14): off-thread execution, progress, cooperative stop.""" |
| `pharma-ml-toolkit/legacy/tests_ui/test_legend_policy.py` | py | 7,669 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Part-3 §23.7 legend hygiene tests (round 239; the budget and |
| `pharma-ml-toolkit/legacy/tests_ui/test_main_window.py` | py | 3,918 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Main window shell tests: navigation, pages, status bar, persistence.""" |
| `pharma-ml-toolkit/legacy/tests_ui/test_manifest_and_ga_stop.py` | py | 6,656 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Declared manifests and GA Stop reach real backends through Studio's runner.""" |
| `pharma-ml-toolkit/legacy/tests_ui/test_marker_discipline.py` | py | 5,931 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Marker discipline (Mineral §12, R29-b). |
| `pharma-ml-toolkit/legacy/tests_ui/test_ml_statistical_tools.py` | py | 9,961 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Statistical-tools tab tests — part6 Phase 3, batch 1. |
| `pharma-ml-toolkit/legacy/tests_ui/test_ml_statistics_batch2.py` | py | 15,159 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | ML statistics batch-2 tests — part6 Phase 3, batch 2. |
| `pharma-ml-toolkit/legacy/tests_ui/test_ml_workbench_page.py` | py | 27,010 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | ML Workbench page tests -- the round-228 studio port. |
| `pharma-ml-toolkit/legacy/tests_ui/test_model_analysis_page.py` | py | 12,245 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Model Analysis page tests -- the round-226 §19 CV interface port. |
| `pharma-ml-toolkit/legacy/tests_ui/test_molecular_dynamics_page.py` | py | 6,104 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Offscreen tests for the Studio MD study and plot workflow.""" |
| `pharma-ml-toolkit/legacy/tests_ui/test_mono_adoption.py` | py | 3,222 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Mono-font adoption (part7 §3.2, R29-a). |
| `pharma-ml-toolkit/legacy/tests_ui/test_nine_card_first.py` | py | 10,958 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | (part8 §12) The nine-workspace GUI architecture. |
| `pharma-ml-toolkit/legacy/tests_ui/test_nine_cards.py` | py | 14,070 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | §5 nine-card dashboard contract — the registry, the grid, the honesty. |
| `pharma-ml-toolkit/legacy/tests_ui/test_nine_cards_evidence.py` | py | 6,964 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | part5 §11 — the rendered evidence wiring: same labels, real text. |
| `pharma-ml-toolkit/legacy/tests_ui/test_njobs_field.py` | py | 8,952 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | (part8 Phase 6) The validated manual ``n_jobs`` field. |
| `pharma-ml-toolkit/legacy/tests_ui/test_pages_smoke.py` | py | 4,201 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Page smoke tests: every page renders with REAL backend data offscreen.""" |
| `pharma-ml-toolkit/legacy/tests_ui/test_phase3_batch4.py` | py | 13,014 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Phase 3, batch 4 — the closer: the last three class-C backends' GUIs. |
| `pharma-ml-toolkit/legacy/tests_ui/test_phase4.py` | py | 12,034 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Phase 4 (part6 §7-10): global search, job center, shared workspace. |
| `pharma-ml-toolkit/legacy/tests_ui/test_phase5.py` | py | 5,022 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Phase 5 (part6 §16/§17 E-F) GUI pins: settings surfaces, glossary |
| `pharma-ml-toolkit/legacy/tests_ui/test_pkpd_page.py` | py | 13,224 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | PK/PD Workbench page tests (increment 3): real engines, real series. |
| `pharma-ml-toolkit/legacy/tests_ui/test_plot_legend_placement_243.py` | py | 11,978 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Part-3 §23.9 legend placement tests (round 243). |
| `pharma-ml-toolkit/legacy/tests_ui/test_plot_tick_density.py` | py | 6,902 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Part-3 §23.6 adaptive tick-label density tests (round 238). |
| `pharma-ml-toolkit/legacy/tests_ui/test_plot_title_budget_242.py` | py | 5,813 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Round 242 -- Part-3 §23.8: the plot-title pixel budget. |
| `pharma-ml-toolkit/legacy/tests_ui/test_qt_doctor.py` | py | 6,606 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Round 237 -- the Qt import guard and the ``studio.py --doctor`` self-check. |
| `pharma-ml-toolkit/legacy/tests_ui/test_qt_noise_filter.py` | py | 3,748 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Qt console-noise filter tests (round 231 — the user-reported fix). |
| `pharma-ml-toolkit/legacy/tests_ui/test_reproducibility_manifest_gui.py` | py | 4,552 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | (part8 §14.2 Proposal B, round 7) The Persistence-tab GUI wiring. |
| `pharma-ml-toolkit/legacy/tests_ui/test_research_workflows.py` | py | 20,875 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Offscreen UI tests with real backends and isolated synthetic inputs.""" |
| `pharma-ml-toolkit/legacy/tests_ui/test_resource_monitor.py` | py | 3,678 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | §17E — the live resource-monitor widget. |
| `pharma-ml-toolkit/legacy/tests_ui/test_responseai_page.py` | py | 17,580 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Response AI Workbench page tests (increment 11): real engines, real numbers. |
| `pharma-ml-toolkit/legacy/tests_ui/test_responsive_policy.py` | py | 13,395 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Part-3 §23 responsive-discipline tests. |
| `pharma-ml-toolkit/legacy/tests_ui/test_run_report.py` | py | 3,598 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | §17D UI — the run-report dialog + Job Center wiring. |
| `pharma-ml-toolkit/legacy/tests_ui/test_scatter_meta_241.py` | py | 6,102 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Round 241 -- Part-3 §21 completion: per-point hover meta on the |
| `pharma-ml-toolkit/legacy/tests_ui/test_semi_supervised_page.py` | py | 3,943 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | (part8 Phase F) The Semi-supervised tab's full GUI round trip. |
| `pharma-ml-toolkit/legacy/tests_ui/test_smiles_preview.py` | py | 8,458 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | SMILES-to-molecule interaction tests (Part-3 §22, round 231). |
| `pharma-ml-toolkit/legacy/tests_ui/test_table_tools.py` | py | 9,613 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | GUI tests for the Table Tools page (part8 r9 — the STRETCH-card wiring). |
| `pharma-ml-toolkit/legacy/tests_ui/test_theme_manager.py` | py | 9,612 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Theme manager tests (directive 16.9-16.11): clean switching, palettes.""" |
| `pharma-ml-toolkit/legacy/tests_ui/test_theme_screenshots.py` | py | 6,043 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Screenshot-level theme regression (part7 §9, R29-c; Mineral values). |
| `pharma-ml-toolkit/legacy/tests_ui/test_unsupervised_page.py` | py | 13,014 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Unsupervised Workbench page tests (increment 6): real API, real numbers. |
| `pharma-ml-toolkit/legacy/tests_ui/test_utilities_page.py` | py | 16,087 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Utilities Workbench page tests -- the round-227 studio port. |
| `pharma-ml-toolkit/legacy/tests_ui/test_v204_review_fixes.py` | py | 7,050 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | v1.2.204 review fixes — pinned regressions for the R35 round. |
| `pharma-ml-toolkit/legacy/tests_ui/test_workflow_guide.py` | py | 6,021 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | (part8 §13, round 4) The workflow-guide strip in every workspace. |
| `pharma-ml-toolkit/legacy/tests_ui/test_workflow_guide_lint.py` | py | 4,355 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | (part8 round 5) The workflow-guide ``where`` linter. |
| `pharma-ml-toolkit/legacy/tests_ui/test_workflow_templates.py` | py | 11,351 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The §17A workflow-templates tab — offscreen tests. |
| `pharma-ml-toolkit/legacy/ui/__init__.py` | py | 2,063 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Archived PySide6 interface source; not the supported PharmaML Studio. |
| `pharma-ml-toolkit/legacy/ui/app_settings.py` | py | 1,891 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | QSettings persistence wrapper for PharmaML Studio (directive 16.15). |
| `pharma-ml-toolkit/legacy/ui/card_workspace.py` | py | 5,260 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Generic card workspace (part6 §5, Phase 1). |
| `pharma-ml-toolkit/legacy/ui/design_tokens.py` | py | 18,899 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | PharmaML Studio design tokens (Mineral visual identity). |
| `pharma-ml-toolkit/legacy/ui/doctor.py` | py | 13,045 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | ``python studio.py --doctor`` -- the Studio environment self-check. |
| `pharma-ml-toolkit/legacy/ui/font_loader.py` | py | 4,805 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Application font loading (Mineral §5: IBM Plex Sans + JetBrains Mono). |
| `pharma-ml-toolkit/legacy/ui/headless.py` | py | 4,562 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Headless/environment bootstrap for PharmaML Studio (PySide6 GUI). |
| `pharma-ml-toolkit/legacy/ui/home.py` | py | 2,685 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The nine-card home screen (part6 §2.1, Phase 1). |
| `pharma-ml-toolkit/legacy/ui/introduction.py` | py | 9,427 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The Introduction page (part8 Phase C, §12.2). |
| `pharma-ml-toolkit/legacy/ui/main_window.py` | py | 30,058 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The Studio main window (part8 §12: nine-workspace architecture). |
| `pharma-ml-toolkit/legacy/ui/native/build_stub.sh` | sh | 1,025 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | - |
| `pharma-ml-toolkit/legacy/ui/native/eglstub.c` | c | 2,283 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | - |
| `pharma-ml-toolkit/legacy/ui/native/libEGL.so.1` | 1 | 15,904 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | - |
| `pharma-ml-toolkit/legacy/ui/nine_cards.py` | py | 27,890 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | §5 nine-card dashboard registry — the single source of truth. |
| `pharma-ml-toolkit/legacy/ui/pages/__init__.py` | py | 0 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | - |
| `pharma-ml-toolkit/legacy/ui/pages/bestofml.py` | py | 49,874 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Best-of ML Workbench: the catalogue as data, the coverage audit, the five |
| `pharma-ml-toolkit/legacy/ui/pages/biology.py` | py | 29,932 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Biology Workbench: real screens, real biomarkers (audit row 4). |
| `pharma-ml-toolkit/legacy/ui/pages/calibration_dialog.py` | py | 7,856 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Independent binary probability calibration report in the shared runner.""" |
| `pharma-ml-toolkit/legacy/ui/pages/campaign_status_dialog.py` | py | 4,661 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Read-only inspection of a reviewed Vina campaign output.""" |
| `pharma-ml-toolkit/legacy/ui/pages/campaign_wizard.py` | py | 11,187 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Review-first Vina campaign workflow with explicit fresh-directory launch.""" |
| `pharma-ml-toolkit/legacy/ui/pages/chemistry.py` | py | 29,433 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Chemistry Workbench: real molecules in, real features out (16.8/16.12/16.14). |
| `pharma-ml-toolkit/legacy/ui/pages/dashboard.py` | py | 10,342 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Dashboard: the Studio home screen (directive 16.13). |
| `pharma-ml-toolkit/legacy/ui/pages/data_explorer.py` | py | 28,390 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Data Explorer: real datasets in, tables + distributions out (16.12/16.8). |
| `pharma-ml-toolkit/legacy/ui/pages/declared_manifest_dialog.py` | py | 7,076 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Create a user-declared experiment manifest, without running a model.""" |
| `pharma-ml-toolkit/legacy/ui/pages/deep_learning.py` | py | 73,225 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Deep Learning Workbench: training runs, runboard, UMAP, curation (audit row 8). |
| `pharma-ml-toolkit/legacy/ui/pages/docking.py` | py | 41,084 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Docking Workbench: campaigns, clusters, DOCKSTRING boxes, libraries, contacts (audit row 5). |
| `pharma-ml-toolkit/legacy/ui/pages/file_split_audit_dialog.py` | py | 8,526 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Audit exact keys across separate files without type inference.""" |
| `pharma-ml-toolkit/legacy/ui/pages/foundations.py` | py | 27,918 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Foundations Workbench: real statistics, real profiling (16.8/16.12/16.14). |
| `pharma-ml-toolkit/legacy/ui/pages/generative.py` | py | 50,778 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Generative Workbench: evolution, Pareto front, molecule surgery, oracles (audit row 9). |
| `pharma-ml-toolkit/legacy/ui/pages/image_lab.py` | py | 46,279 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Image Lab: matrix visualization the Part-2 way (16.8.2-16.8.4). |
| `pharma-ml-toolkit/legacy/ui/pages/ml_workbench.py` | py | 180,177 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | ML Workbench: the Data & ML tab's remaining cards, Studio edition. |
| `pharma-ml-toolkit/legacy/ui/pages/model_analysis.py` | py | 74,937 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Model Analysis: real training, real curves, off the GUI thread (16.8.6/16.14). |
| `pharma-ml-toolkit/legacy/ui/pages/molecular_dynamics.py` | py | 17,124 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Studio access to MD study metric plots and figure exports.""" |
| `pharma-ml-toolkit/legacy/ui/pages/pkpd.py` | py | 28,354 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | PK/PD Workbench: real regimens, real NCA (16.8/16.12/16.14). |
| `pharma-ml-toolkit/legacy/ui/pages/preparation_dialog.py` | py | 9,781 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Review-first receptor and ligand preparation; never executes docking.""" |
| `pharma-ml-toolkit/legacy/ui/pages/reproducibility_dialog.py` | py | 9,556 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Read-only environment, strict example-data and checkpoint diagnostics.""" |
| `pharma-ml-toolkit/legacy/ui/pages/responseai.py` | py | 47,755 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Response AI Workbench: drug-response learning as a page (audit row 12). |
| `pharma-ml-toolkit/legacy/ui/pages/settings_page.py` | py | 8,619 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Appearance & behaviour settings (directive 16.9.3/16.15). |
| `pharma-ml-toolkit/legacy/ui/pages/table_tools.py` | py | 26,788 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Table Tools — the pandas-reshaping surface (part8 r9, COVERAGE rows 26-33). |
| `pharma-ml-toolkit/legacy/ui/pages/uncertainty_dialog.py` | py | 10,614 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Held-out uncertainty using three explicitly selected tables.""" |
| `pharma-ml-toolkit/legacy/ui/pages/unsupervised.py` | py | 34,436 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Unsupervised Workbench: PCA, clustering, density, manifolds (audit row 7). |
| `pharma-ml-toolkit/legacy/ui/pages/utilities.py` | py | 51,732 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Utilities Workbench: the rar's own file & table operations, Studio edition. |
| `pharma-ml-toolkit/legacy/ui/pages/validation_dialog.py` | py | 9,131 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Nested regression and classification validation with fold-boundary stop.""" |
| `pharma-ml-toolkit/legacy/ui/qt_import_guard.py` | py | 2,118 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Import-failure guidance for the archived PySide6 interface. |
| `pharma-ml-toolkit/legacy/ui/qt_noise_filter.py` | py | 5,474 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Console-noise filter for known-benign Qt startup warnings (round 231). |
| `pharma-ml-toolkit/legacy/ui/search_index.py` | py | 10,146 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The global capability search / command palette (part6 §7, Phase 4). |
| `pharma-ml-toolkit/legacy/ui/search_palette.py` | py | 3,707 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The command-palette dialog (part6 §7, Phase 4) over :mod:`ui.search_index`. |
| `pharma-ml-toolkit/legacy/ui/studio_theme.py` | py | 14,835 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The 'studio' theme provider — the Mineral identity as QSS. |
| `pharma-ml-toolkit/legacy/ui/theme_manager.py` | py | 9,070 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Centralized theme management for PharmaML Studio. |
| `pharma-ml-toolkit/legacy/ui/widgets/__init__.py` | py | 0 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | - |
| `pharma-ml-toolkit/legacy/ui/widgets/chart_export.py` | py | 4,192 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Per-page chart export affordance (R30-c, part7 §17 engine). |
| `pharma-ml-toolkit/legacy/ui/widgets/chart_inspector.py` | py | 18,009 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Round 232 -- Part-3 §21 slice 1: hover data inspection for every chart. |
| `pharma-ml-toolkit/legacy/ui/widgets/coverage_browser.py` | py | 17,105 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The backend-figure coverage browser (part8 §4.1/§4.2 GUI surface). |
| `pharma-ml-toolkit/legacy/ui/widgets/data_table.py` | py | 7,722 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Model/view data tables for PharmaML Studio (directive 16.12). |
| `pharma-ml-toolkit/legacy/ui/widgets/empty_state.py` | py | 2,385 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Shared empty-state placeholder (review C-1/P-7 fix). |
| `pharma-ml-toolkit/legacy/ui/widgets/experiment_compare.py` | py | 2,380 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The §17C experiment-comparison dialog. |
| `pharma-ml-toolkit/legacy/ui/widgets/figure_canvas_host.py` | py | 11,296 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The shared backend-figure renderer (part8 §4.1). |
| `pharma-ml-toolkit/legacy/ui/widgets/help_dialog.py` | py | 12,961 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | In-app help (review C-2/C-5 fix): the F1 help dialog. |
| `pharma-ml-toolkit/legacy/ui/widgets/image_export.py` | py | 5,871 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Qt widget grab → §17 export bridge (Part-3 §17 for the GUI layer). |
| `pharma-ml-toolkit/legacy/ui/widgets/image_panel.py` | py | 25,998 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Theme-aware PyQtGraph image panel (directive 16.8.2-16.8.4, Part-3 §21.4). |
| `pharma-ml-toolkit/legacy/ui/widgets/job_center.py` | py | 10,995 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The unified job center (part6 §10, Phase 4). |
| `pharma-ml-toolkit/legacy/ui/widgets/navigation.py` | py | 5,180 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Sidebar navigation for PharmaML Studio (directive 16.7). |
| `pharma-ml-toolkit/legacy/ui/widgets/njobs_field.py` | py | 2,717 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Validated manual ``n_jobs`` entry (part8 Phase 6). |
| `pharma-ml-toolkit/legacy/ui/widgets/notification_widget.py` | py | 4,978 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Toast-style notifications for PharmaML Studio (directive 16.7/16.12). |
| `pharma-ml-toolkit/legacy/ui/widgets/page_mirror.py` | py | 2,122 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | A parentless pages-stack mirror (part8 §12 compatibility shim). |
| `pharma-ml-toolkit/legacy/ui/widgets/plot_widget.py` | py | 32,677 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Theme-aware PyQtGraph plot panel (directive 16.8). |
| `pharma-ml-toolkit/legacy/ui/widgets/progress_panel.py` | py | 4,767 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Progress panel: progress bar + cooperative Stop (directive 16.14). |
| `pharma-ml-toolkit/legacy/ui/widgets/resource_monitor.py` | py | 5,144 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | §17E — the live resource-monitor widget. |
| `pharma-ml-toolkit/legacy/ui/widgets/responsive.py` | py | 6,720 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Part-3 §23 responsive discipline: the shared layout policies. |
| `pharma-ml-toolkit/legacy/ui/widgets/run_report.py` | py | 2,986 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The §17D run-report dialog. |
| `pharma-ml-toolkit/legacy/ui/widgets/smiles_preview.py` | py | 18,703 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | SMILES-to-molecule interaction for Studio tables (Part-3 §22, round 231). |
| `pharma-ml-toolkit/legacy/ui/widgets/toast_routing.py` | py | 1,499 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Toast routing for pages (review C-3 fix). |
| `pharma-ml-toolkit/legacy/ui/widgets/top_bar.py` | py | 4,979 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The nine-card-first top navigation bar (part6 §5.2, Phase 1). |
| `pharma-ml-toolkit/legacy/ui/widgets/workflow_guide.py` | py | 15,304 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The §13 workflow-guide strip (part8 round 4, Phase Twelve). |
| `pharma-ml-toolkit/legacy/ui/widgets/workflow_templates.py` | py | 23,291 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The §17A workflow-templates tab (Utilities Workbench). |
| `pharma-ml-toolkit/legacy/ui/widgets/workspace_nav.py` | py | 6,060 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | The horizontal nine-workspace navigation bar (part8 Phase C, §12.1). |
| `pharma-ml-toolkit/legacy/ui/workers/__init__.py` | py | 0 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | - |
| `pharma-ml-toolkit/legacy/ui/workers/job_worker.py` | py | 14,216 | legacy (quarantined) | no (retired) | keep (quarantine, guarded) | Background job execution for PharmaML Studio (directive 16.14). |

### 4.16 toolkit-root-carriers (29 files)

*References:* The version-carrier lockstep (VERSION, pyproject, __init__, CHANGELOG lead, README badge) -- pinned by tests/test_version_carriers.py (7 legs) + the documentation-consistency guard. NEVER move or rename.

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `pharma-ml-toolkit/.gitignore` | gitignore | 586 | config/doc | no | keep | - |
| `pharma-ml-toolkit/CHANGELOG.md` | md | 1,048,387 | carrier/config | build | never-move (lockstep carrier) | - |
| `pharma-ml-toolkit/Dockerfile` | - | 923 | config/doc | no | keep | - |
| `pharma-ml-toolkit/LICENSE` | - | 1,078 | config/doc | no | keep | - |
| `pharma-ml-toolkit/README.md` | md | 124,490 | carrier/config | build | never-move (lockstep carrier) | PharmaML Toolkit |
| `pharma-ml-toolkit/VERSION` | - | 8 | carrier/config | build | never-move (lockstep carrier) | version carrier |
| `pharma-ml-toolkit/conftest.py` | py | 2,139 | config/doc | no | keep | - |
| `pharma-ml-toolkit/fonts/IBMPlexSans-Bold.ttf` | ttf | 207,396 | config/doc | no | keep | - |
| `pharma-ml-toolkit/fonts/IBMPlexSans-Medium.ttf` | ttf | 209,592 | config/doc | no | keep | - |
| `pharma-ml-toolkit/fonts/IBMPlexSans-OFL.txt` | txt | 4,456 | config/doc | build | keep | - |
| `pharma-ml-toolkit/fonts/IBMPlexSans-Regular.ttf` | ttf | 207,768 | config/doc | no | keep | - |
| `pharma-ml-toolkit/fonts/IBMPlexSans-SemiBold.ttf` | ttf | 209,768 | config/doc | no | keep | - |
| `pharma-ml-toolkit/fonts/JetBrainsMono-OFL.txt` | txt | 4,399 | config/doc | build | keep | - |
| `pharma-ml-toolkit/fonts/JetBrainsMono-Regular.ttf` | ttf | 270,224 | config/doc | no | keep | - |
| `pharma-ml-toolkit/pyproject.toml` | toml | 6,285 | carrier/config | build | never-move (lockstep carrier) | version carrier |
| `pharma-ml-toolkit/requirements.txt` | txt | 4,834 | carrier/config | build | never-move (lockstep carrier) | version carrier |
| `pharma-ml-toolkit/scripts/build_capability_map.py` | py | 12,888 | config/doc | no | keep | - |
| `pharma-ml-toolkit/scripts/windows/collect-diagnostics.ps1` | ps1 | 3,711 | config/doc | no | keep | - |
| `pharma-ml-toolkit/scripts/windows/doctor.ps1` | ps1 | 3,808 | config/doc | no | keep | - |
| `pharma-ml-toolkit/scripts/windows/test-api-security.ps1` | ps1 | 4,356 | config/doc | no | keep | - |
| `pharma-ml-toolkit/scripts/windows/test-backend.ps1` | ps1 | 3,222 | config/doc | no | keep | - |
| `pharma-ml-toolkit/scripts/windows/test-frontend.ps1` | ps1 | 3,017 | config/doc | no | keep | - |
| `pharma-ml-toolkit/scripts/windows/test-installers.ps1` | ps1 | 4,017 | config/doc | no | keep | - |
| `pharma-ml-toolkit/scripts/windows/test-persistence.ps1` | ps1 | 2,196 | config/doc | no | keep | - |
| `pharma-ml-toolkit/scripts/windows/test-rust.ps1` | ps1 | 3,500 | config/doc | no | keep | - |
| `pharma-ml-toolkit/scripts/windows/test-tauri.ps1` | ps1 | 3,425 | config/doc | no | keep | - |
| `pharma-ml-toolkit/scripts/windows/validate-clean-machine.ps1` | ps1 | 25,295 | config/doc | no | keep | - |

### 4.17 web-console (162 files)

*References:* The root Next.js app: built by `bun run dev`/next build; linted by eslint.config.mjs; prisma/schema.prisma + db/custom.db are its data layer; public/ its static assets; Caddyfile the sandbox gateway. CI: the web lane.

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `.env.example` | example | 50 | config | build | keep | - |
| `Caddyfile` | - | 493 | config | build | keep | - |
| `components.json` | json | 430 | config | build | keep | - |
| `db/custom.db` | db | 24,576 | data (sqlite) | runtime (web data) | keep | - |
| `eslint.config.mjs` | mjs | 2,691 | source | shipped (web) | keep | - |
| `mini-services/.gitkeep` | gitkeep | 0 | config | build | keep | - |
| `next.config.ts` | ts | 317 | source | shipped (web) | keep | - |
| `package-lock.json` | json | 343,557 | config | build | keep | - |
| `package.json` | json | 3,435 | config | build | keep | - |
| `postcss.config.mjs` | mjs | 81 | source | shipped (web) | keep | - |
| `prisma/schema.prisma` | prisma | 794 | source | shipped (web) | keep | - |
| `public/logo.svg` | svg | 1,065 | asset | shipped (web) | keep | - |
| `public/robots.txt` | txt | 160 | asset | shipped (web) | keep | - |
| `src/app/api/biology/biomarkers/route.ts` | ts | 15,982 | source | shipped (web) | keep | - |
| `src/app/api/chem/features/route.ts` | ts | 2,209 | source | shipped (web) | keep | - |
| `src/app/api/chem/sa-score/route.ts` | ts | 2,191 | source | shipped (web) | keep | - |
| `src/app/api/docking/parse/route.ts` | ts | 1,584 | source | shipped (web) | keep | - |
| `src/app/api/docking/prep/route.ts` | ts | 2,034 | source | shipped (web) | keep | - |
| `src/app/api/docking/rescore/route.ts` | ts | 2,869 | source | shipped (web) | keep | - |
| `src/app/api/gen/mcts/route.ts` | ts | 3,058 | source | shipped (web) | keep | - |
| `src/app/api/gen/surgery/route.ts` | ts | 2,481 | source | shipped (web) | keep | - |
| `src/app/api/md/cv/route.ts` | ts | 2,444 | source | shipped (web) | keep | - |
| `src/app/api/md/hbond/route.ts` | ts | 2,140 | source | shipped (web) | keep | - |
| `src/app/api/md/saltbridge/route.ts` | ts | 2,202 | source | shipped (web) | keep | - |
| `src/app/api/md/trajectory/route.ts` | ts | 2,220 | source | shipped (web) | keep | - |
| `src/app/api/md/xvg/route.ts` | ts | 2,279 | source | shipped (web) | keep | - |
| `src/app/api/ml/ad/route.ts` | ts | 8,940 | source | shipped (web) | keep | - |
| `src/app/api/ml/compare/route.ts` | ts | 8,807 | source | shipped (web) | keep | - |
| `src/app/api/ml/dataset/csv/route.ts` | ts | 2,471 | source | shipped (web) | keep | - |
| `src/app/api/ml/dataset/route.ts` | ts | 10,910 | source | shipped (web) | keep | - |
| `src/app/api/ml/drugresponse/route.ts` | ts | 3,285 | source | shipped (web) | keep | - |
| `src/app/api/ml/learning-curve/route.ts` | ts | 15,711 | source | shipped (web) | keep | - |
| `src/app/api/ml/shap/route.ts` | ts | 11,112 | source | shipped (web) | keep | - |
| `src/app/api/ml/train/route.ts` | ts | 32,299 | source | shipped (web) | keep | - |
| `src/app/api/ml/tune/route.ts` | ts | 17,936 | source | shipped (web) | keep | - |
| `src/app/api/report/session/route.ts` | ts | 3,466 | source | shipped (web) | keep | - |
| `src/app/api/route.ts` | ts | 134 | source | shipped (web) | keep | - |
| `src/app/api/toolkit/download/route.ts` | ts | 8,868 | source | shipped (web) | keep | - |
| `src/app/api/toolkit/file/route.ts` | ts | 5,564 | source | shipped (web) | keep | - |
| `src/app/api/toolkit/reference/route.ts` | ts | 8,809 | source | shipped (web) | keep | - |
| `src/app/api/toolkit/tree/route.ts` | ts | 1,329 | source | shipped (web) | keep | - |
| `src/app/api/toolkit/zip-size/route.ts` | ts | 2,417 | source | shipped (web) | keep | - |
| `src/app/globals.css` | css | 14,271 | config | build | keep | - |
| `src/app/layout.tsx` | tsx | 1,786 | source | shipped (web) | keep | - |
| `src/app/page.tsx` | tsx | 9,835 | source | shipped (web) | keep | - |
| `src/components/explorer/api-reference.tsx` | tsx | 22,910 | source | shipped (web) | keep | - |
| `src/components/explorer/code-block.tsx` | tsx | 12,308 | source | shipped (web) | keep | - |
| `src/components/explorer/code-explorer.tsx` | tsx | 21,192 | source | shipped (web) | keep | - |
| `src/components/explorer/command-palette.tsx` | tsx | 23,178 | source | shipped (web) | keep | - |
| `src/components/explorer/data-file-view.tsx` | tsx | 13,814 | source | shipped (web) | keep | - |
| `src/components/explorer/download-panel.tsx` | tsx | 49,632 | source | shipped (web) | keep | - |
| `src/components/explorer/file-outline.tsx` | tsx | 9,195 | source | shipped (web) | keep | - |
| `src/components/explorer/file-tree.tsx` | tsx | 7,448 | source | shipped (web) | keep | - |
| `src/components/explorer/highlight-text.tsx` | tsx | 1,402 | source | shipped (web) | keep | - |
| `src/components/explorer/overview.tsx` | tsx | 36,401 | source | shipped (web) | keep | - |
| `src/components/explorer/playground.tsx` | tsx | 7,688 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/batch-configs.tsx` | tsx | 25,513 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/biology-playground.tsx` | tsx | 35,476 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/calc-ui.tsx` | tsx | 9,541 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/calibration-widget.tsx` | tsx | 24,477 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/card-directory.ts` | ts | 11,642 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/card-finder.tsx` | tsx | 21,820 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/consensus-rescore.tsx` | tsx | 24,365 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/docking-parser.tsx` | tsx | 40,979 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/feature-factory.tsx` | tsx | 23,825 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/ligand-prep.tsx` | tsx | 20,043 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/ligand-reconciler.tsx` | tsx | 22,141 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/mcts-card.tsx` | tsx | 24,083 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/md-analysis.tsx` | tsx | 87,143 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/ml-playground.tsx` | tsx | 314,857 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/nca-panel.tsx` | tsx | 24,956 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/pd-effect.tsx` | tsx | 20,973 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/pharma-calcs.tsx` | tsx | 36,771 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/pk-simulator.tsx` | tsx | 14,035 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/responseai-card.tsx` | tsx | 34,110 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/sa-score-card.tsx` | tsx | 16,556 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/session-report.tsx` | tsx | 56,774 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/surgery-cards.tsx` | tsx | 22,613 | source | shipped (web) | keep | - |
| `src/components/explorer/playground/vina-folder-scan.tsx` | tsx | 17,542 | source | shipped (web) | keep | - |
| `src/components/explorer/stat-chip.tsx` | tsx | 2,872 | source | shipped (web) | keep | - |
| `src/components/ui/accordion.tsx` | tsx | 2,053 | source | shipped (web) | keep | - |
| `src/components/ui/alert-dialog.tsx` | tsx | 3,864 | source | shipped (web) | keep | - |
| `src/components/ui/alert.tsx` | tsx | 1,614 | source | shipped (web) | keep | - |
| `src/components/ui/aspect-ratio.tsx` | tsx | 280 | source | shipped (web) | keep | - |
| `src/components/ui/avatar.tsx` | tsx | 1,097 | source | shipped (web) | keep | - |
| `src/components/ui/badge.tsx` | tsx | 1,631 | source | shipped (web) | keep | - |
| `src/components/ui/breadcrumb.tsx` | tsx | 2,357 | source | shipped (web) | keep | - |
| `src/components/ui/button.tsx` | tsx | 2,123 | source | shipped (web) | keep | - |
| `src/components/ui/calendar.tsx` | tsx | 7,660 | source | shipped (web) | keep | - |
| `src/components/ui/card.tsx` | tsx | 1,989 | source | shipped (web) | keep | - |
| `src/components/ui/carousel.tsx` | tsx | 5,556 | source | shipped (web) | keep | - |
| `src/components/ui/chart.tsx` | tsx | 9,781 | source | shipped (web) | keep | - |
| `src/components/ui/checkbox.tsx` | tsx | 1,226 | source | shipped (web) | keep | - |
| `src/components/ui/collapsible.tsx` | tsx | 800 | source | shipped (web) | keep | - |
| `src/components/ui/command.tsx` | tsx | 4,818 | source | shipped (web) | keep | - |
| `src/components/ui/context-menu.tsx` | tsx | 8,222 | source | shipped (web) | keep | - |
| `src/components/ui/dialog.tsx` | tsx | 3,982 | source | shipped (web) | keep | - |
| `src/components/ui/drawer.tsx` | tsx | 4,255 | source | shipped (web) | keep | - |
| `src/components/ui/dropdown-menu.tsx` | tsx | 8,284 | source | shipped (web) | keep | - |
| `src/components/ui/form.tsx` | tsx | 3,759 | source | shipped (web) | keep | - |
| `src/components/ui/hover-card.tsx` | tsx | 1,532 | source | shipped (web) | keep | - |
| `src/components/ui/input-otp.tsx` | tsx | 2,254 | source | shipped (web) | keep | - |
| `src/components/ui/input.tsx` | tsx | 967 | source | shipped (web) | keep | - |
| `src/components/ui/label.tsx` | tsx | 611 | source | shipped (web) | keep | - |
| `src/components/ui/menubar.tsx` | tsx | 8,394 | source | shipped (web) | keep | - |
| `src/components/ui/navigation-menu.tsx` | tsx | 6,664 | source | shipped (web) | keep | - |
| `src/components/ui/pagination.tsx` | tsx | 2,712 | source | shipped (web) | keep | - |
| `src/components/ui/popover.tsx` | tsx | 1,635 | source | shipped (web) | keep | - |
| `src/components/ui/progress.tsx` | tsx | 740 | source | shipped (web) | keep | - |
| `src/components/ui/radio-group.tsx` | tsx | 1,466 | source | shipped (web) | keep | - |
| `src/components/ui/resizable.tsx` | tsx | 2,028 | source | shipped (web) | keep | - |
| `src/components/ui/scroll-area.tsx` | tsx | 1,645 | source | shipped (web) | keep | - |
| `src/components/ui/select.tsx` | tsx | 6,253 | source | shipped (web) | keep | - |
| `src/components/ui/separator.tsx` | tsx | 699 | source | shipped (web) | keep | - |
| `src/components/ui/sheet.tsx` | tsx | 4,090 | source | shipped (web) | keep | - |
| `src/components/ui/sidebar.tsx` | tsx | 21,633 | source | shipped (web) | keep | - |
| `src/components/ui/skeleton.tsx` | tsx | 276 | source | shipped (web) | keep | - |
| `src/components/ui/slider.tsx` | tsx | 2,452 | source | shipped (web) | keep | - |
| `src/components/ui/sonner.tsx` | tsx | 564 | source | shipped (web) | keep | - |
| `src/components/ui/switch.tsx` | tsx | 1,177 | source | shipped (web) | keep | - |
| `src/components/ui/table.tsx` | tsx | 2,448 | source | shipped (web) | keep | - |
| `src/components/ui/tabs.tsx` | tsx | 1,969 | source | shipped (web) | keep | - |
| `src/components/ui/textarea.tsx` | tsx | 759 | source | shipped (web) | keep | - |
| `src/components/ui/toast.tsx` | tsx | 4,829 | source | shipped (web) | keep | - |
| `src/components/ui/toaster.tsx` | tsx | 785 | source | shipped (web) | keep | - |
| `src/components/ui/toggle-group.tsx` | tsx | 1,925 | source | shipped (web) | keep | - |
| `src/components/ui/toggle.tsx` | tsx | 1,570 | source | shipped (web) | keep | - |
| `src/components/ui/tooltip.tsx` | tsx | 1,891 | source | shipped (web) | keep | - |
| `src/hooks/use-mobile.ts` | ts | 565 | source | shipped (web) | keep | - |
| `src/hooks/use-toast.ts` | ts | 3,917 | source | shipped (web) | keep | - |
| `src/lib/bayes-acquisition.ts` | ts | 1,960 | source | shipped (web) | keep | - |
| `src/lib/csv.ts` | ts | 15,002 | source | shipped (web) | keep | - |
| `src/lib/data-file.ts` | ts | 8,201 | source | shipped (web) | keep | - |
| `src/lib/db.ts` | ts | 299 | source | shipped (web) | keep | - |
| `src/lib/docking-configs.ts` | ts | 16,866 | source | shipped (web) | keep | - |
| `src/lib/docking-parse.ts` | ts | 14,866 | source | shipped (web) | keep | - |
| `src/lib/docking-samples.ts` | ts | 3,950 | source | shipped (web) | keep | - |
| `src/lib/format.ts` | ts | 5,033 | source | shipped (web) | keep | - |
| `src/lib/hyperband-rungs.ts` | ts | 3,298 | source | shipped (web) | keep | - |
| `src/lib/learning-curve.ts` | ts | 5,716 | source | shipped (web) | keep | - |
| `src/lib/ml-ad.ts` | ts | 10,076 | source | shipped (web) | keep | - |
| `src/lib/ml-data.ts` | ts | 7,228 | source | shipped (web) | keep | - |
| `src/lib/ml-math.ts` | ts | 111,542 | source | shipped (web) | keep | - |
| `src/lib/ml-models.ts` | ts | 42,637 | source | shipped (web) | keep | - |
| `src/lib/outline.ts` | ts | 7,102 | source | shipped (web) | keep | - |
| `src/lib/pinned-trace-store.ts` | ts | 4,670 | source | shipped (web) | keep | - |
| `src/lib/pk-pd.ts` | ts | 20,158 | source | shipped (web) | keep | - |
| `src/lib/python-bridge.ts` | ts | 5,222 | source | shipped (web) | keep | - |
| `src/lib/reference-cache.ts` | ts | 1,380 | source | shipped (web) | keep | - |
| `src/lib/session-report.ts` | ts | 35,804 | source | shipped (web) | keep | - |
| `src/lib/store.ts` | ts | 45,011 | source | shipped (web) | keep | - |
| `src/lib/tab-routing.ts` | ts | 3,120 | source | shipped (web) | keep | - |
| `src/lib/toolkit-fs.ts` | ts | 22,148 | source | shipped (web) | keep | - |
| `src/lib/toolkit-stats.ts` | ts | 68,419 | source | shipped (web) | keep | - |
| `src/lib/toolkit-types.ts` | ts | 52,104 | source | shipped (web) | keep | - |
| `src/lib/toolkit-version.ts` | ts | 372 | source | shipped (web) | keep | - |
| `src/lib/unit-converter.ts` | ts | 3,466 | source | shipped (web) | keep | - |
| `src/lib/utils.ts` | ts | 166 | source | shipped (web) | keep | - |
| `src/lib/variable-genes.ts` | ts | 2,159 | source | shipped (web) | keep | - |
| `tailwind.config.ts` | ts | 1,696 | source | shipped (web) | keep | - |
| `tsconfig.json` | json | 800 | config | build | keep | - |

### 4.18 repo-root (26 files)

*References:* The repo's own documents + the CI definitions (.github/workflows: ci.yml, windows-release.yml, windows-install-smoke.yml, security-scan.yml, penetration-test.yml) + the round ledger (worklog.md) + GITHUB_* registries.

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `.gitattributes` | gitattributes | 1,383 | doc/config | no | keep | - |
| `.github/ISSUE_TEMPLATE/bug_report.yml` | yml | 2,373 | config (CI) | CI | never-move (workflow paths) | - |
| `.github/ISSUE_TEMPLATE/config.yml` | yml | 439 | config (CI) | CI | never-move (workflow paths) | - |
| `.github/ISSUE_TEMPLATE/feature_request.yml` | yml | 1,936 | config (CI) | CI | never-move (workflow paths) | - |
| `.github/pull_request_template.md` | md | 808 | config (CI) | CI | never-move (workflow paths) | - |
| `.github/workflows/ci.yml` | yml | 14,863 | config (CI) | CI | never-move (workflow paths) | - |
| `.github/workflows/penetration-test.yml` | yml | 8,086 | config (CI) | CI | never-move (workflow paths) | - |
| `.github/workflows/security-scan.yml` | yml | 2,607 | config (CI) | CI | never-move (workflow paths) | - |
| `.github/workflows/windows-install-smoke.yml` | yml | 50,923 | config (CI) | CI | never-move (workflow paths) | - |
| `.github/workflows/windows-release.yml` | yml | 21,569 | config (CI) | CI | never-move (workflow paths) | - |
| `.gitignore` | gitignore | 3,088 | doc/config | no | keep | - |
| `AGENTS.md` | md | 5,550 | doc | no | keep | AGENTS.md — PharmaML Repository Agent Instructions |
| `CITATION.cff` | cff | 931 | doc/config | no | keep | - |
| `CODE_OF_CONDUCT.md` | md | 2,323 | doc | no | keep | Code of Conduct |
| `CONTRIBUTING.md` | md | 5,644 | doc | no | keep | Contributing to PharmaML Toolkit |
| `GITHUB_BACKUP_MANIFEST.md` | md | 136,696 | doc | no | keep | - |
| `GITHUB_LINKS_REGISTRY.md` | md | 13,746 | doc | no | keep | GitHub Links Registry — individual coverage audit |
| `GitHub_Links_Registry.pdf` | pdf | 203,880 | doc (reference PDF) | no | keep | - |
| `LICENSE` | - | 1,078 | doc/config | no | keep | - |
| `PROJECT_AUDIT_PROGRESS.md` | md | 22,670 | doc | no | keep (HISTORICAL label, part22 Phase 6) | PROJECT_AUDIT_PROGRESS.md |
| `PharmaML_Studio_part11_Blocker_Register.pdf` | pdf | 189,606 | doc (reference PDF) | no | keep | - |
| `Prompt_Registry.pdf` | pdf | 178,582 | doc (reference PDF) | no | keep | - |
| `README.md` | md | 13,092 | doc | no | keep | PharmaML Toolkit |
| `SECURITY.md` | md | 1,795 | doc | no | keep | Security Policy |
| `database-audit-r103.png` | png | 138,250 | doc/config | no | keep | image asset/evidence |
| `worklog.md` | md | 3,314,730 | doc | no | keep | Worklog — PharmaML Toolkit Upgrade & Codebase Explorer |

### 4.19 ship-homes (438 files)

*References:* The zip ship homes of the six-home ritual (repo download/ + dist-archive/, toolkit download/ + dist-archive/, upload/, offsite). Byte-identical per version, sha256-recorded in the worklog; retention-trimmed to the newest set. The durable record for older versions = GitHub tags/releases.

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `download/README.md` | md | 34 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `download/ad-card-r118.png` | png | 41,357 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/api-reference-r3.png` | png | 75,717 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/biology-r19-cisplatin.png` | png | 101,200 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/biology-r19-dark.png` | png | 83,537 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/biology-r19-light.png` | png | 93,609 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/biology-r19-mobile.png` | png | 52,244 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/biology-r210-download.png` | png | 61,535 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/biology-r210.png` | png | 195,312 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/chem-converters-r110.png` | png | 18,412 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/dark-deeplink-r3.png` | png | 129,809 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/dark-hero-r6.png` | png | 176,470 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/dark-outline-r6.png` | png | 91,415 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/database-audit-r103-mobile.png` | png | 46,135 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/database-audit-r103.png` | png | 138,250 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/deeplink-final.png` | png | 73,411 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/deeplink-verify.png` | png | 85,889 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/deeplink-verify2.png` | png | 84,149 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/desktop-r18.png` | png | 208,089 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/docking-audit-r110.png` | png | 24,580 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/download-tab-csv-round.png` | png | 57,745 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/e2e152-desktop.png` | png | 219,632 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/e2e152-mobile.png` | png | 132,166 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/explorer-25f5-csv-dark.png` | png | 186,295 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/explorer-25f5-csv-mobile.png` | png | 47,151 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/explorer-25f5-csv.png` | png | 118,674 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/explorer-25f5-pdb.png` | png | 101,302 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/explorer-highlight-r5.png` | png | 126,340 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/explorer-permalink-r5.png` | png | 79,764 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/feature-factory-rism-r87-mobile.png` | png | 54,905 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/feature-factory-rism-r87.png` | png | 80,023 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/gp-acquisition-ei-r113.png` | png | 87,748 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/gp-acquisition-r115.png` | png | 87,773 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/gp-acquisition-ucb-r113.png` | png | 88,785 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/gp-acquisition-ucb-r114.png` | png | 86,088 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/hbond-card-r252.png` | png | 107,778 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/hero-deeplink-r6.png` | png | 132,377 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/hero-r6.png` | png | 194,081 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-mobile-r113.png` | png | 51,531 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-mobile-r115.png` | png | 51,798 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r111-final.png` | png | 227,145 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r111-mobile.png` | png | 54,237 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r111.png` | png | 62,806 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r116.png` | png | 225,316 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r250.png` | png | 734,895 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r255.png` | png | 259,973 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r280.png` | png | 61,593 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r67.png` | png | 222,673 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r68.png` | png | 123,349 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r69.png` | png | 123,144 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r70.png` | png | 123,052 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r71-mobile.png` | png | 122,852 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r71.png` | png | 193,514 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r73-mobile.png` | png | 120,486 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r73.png` | png | 223,171 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r74-mobile.png` | png | 120,707 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r74.png` | png | 211,054 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r75-download.png` | png | 119,871 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r75-mobile.png` | png | 120,603 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r75.png` | png | 222,919 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r76-mobile.png` | png | 120,837 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r76.png` | png | 120,422 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r77-mobile.png` | png | 120,352 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r77.png` | png | 222,622 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r78-download.png` | png | 60,726 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r78-mobile.png` | png | 44,624 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r79-download.png` | png | 61,172 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r79-mobile.png` | png | 44,671 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r80.png` | png | 120,765 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r81-download.png` | png | 61,191 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r81-mobile.png` | png | 44,728 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r82-download.png` | png | 60,644 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r82-mobile.png` | png | 44,344 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r83-download.png` | png | 61,332 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r83-mobile.png` | png | 44,948 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r85-final-mobile.png` | png | 58,153 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r85-final.png` | png | 194,351 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r86-mobile.png` | png | 40,328 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r87-final-mobile.png` | png | 209,426 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r87-final.png` | png | 209,222 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r89-mobile.png` | png | 121,083 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r89.png` | png | 66,451 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r90-mobile.png` | png | 42,002 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r90.png` | png | 222,503 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r92.png` | png | 208,153 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r94-mobile.png` | png | 120,636 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r97-mobile.png` | png | 44,283 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/home-r97.png` | png | 207,490 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/hsvr-blend-r92-mobile-card.png` | png | 41,478 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/hsvr-blend-r92-mobile.png` | png | 121,130 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/hsvr-blend-r92.png` | png | 123,757 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/hsvr-trust-scatter-r91.png` | png | 114,176 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/hyperband-facets-bestcv-r116.png` | png | 52,083 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/hyperband-facets-desktop-r116.png` | png | 173,995 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/hyperband-facets-r115.png` | png | 112,470 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/hyperband-facets-r117-mobile.png` | png | 51,858 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/hyperband-facets-r117.png` | png | 108,719 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/hyperband-rung-scatter-r114-mobile.png` | png | 51,760 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/hyperband-rung-scatter-r114.png` | png | 90,629 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/leakage-fix-csv-r101-mobile.png` | png | 44,237 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/leakage-fix-csv-r101.png` | png | 106,432 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/md-tab-dark-r249.png` | png | 70,735 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/md-tab-dynamics-r249.png` | png | 72,548 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/md-tab-mobile-r249.png` | png | 61,378 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/md-tab-r250.png` | png | 116,370 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/md-tab-traj-r249.png` | png | 96,678 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/md-tab-xvg-r249.png` | png | 69,619 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-adaboost-hyperband-r93.png` | png | 126,161 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-cls-tuner-desktop.png` | png | 134,709 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-compare-5models-r96.png` | png | 102,814 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-compare-bars-cls-r98.png` | png | 136,025 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-compare-bars-r98-mobile.png` | png | 38,763 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-compare-bars-r98.png` | png | 127,977 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-compare-cls-r96.png` | png | 81,380 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-compare-r96.png` | png | 99,130 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-extratrees-cls-r94.png` | png | 94,856 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-extratrees-hyperband-r95.png` | png | 95,160 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-extratrees-r94.png` | png | 91,324 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-hsvr-tuner-desktop.png` | png | 181,027 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-hsvr-tuner-mobile.png` | png | 42,929 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-hsvr-tuner-r89.png` | png | 88,374 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-huber-r93.png` | png | 128,977 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-hyperband-r91-mobile.png` | png | 64,140 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-hyperband-r91.png` | png | 124,525 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-hyperband-regression-r92.png` | png | 128,054 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/ml-svm-rbf-r93.png` | png | 123,664 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/mobile-csv-round.png` | png | 132,639 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/mobile-explorer-r5.png` | png | 34,121 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/mobile-hero-r6.png` | png | 114,596 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/mobile-highlight-r5.png` | png | 56,061 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/mobile-ml-r3.png` | png | 37,846 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/mobile-outline-r6.png` | png | 33,879 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/mobile-r18.png` | png | 133,970 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/mobile-symbol-outline-r6.png` | png | 46,896 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pareto-crowding-figure-r69.png` | png | 141,588 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pareto-crowding-r67.png` | png | 110,553 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg119-chem2.png` | png | 22,590 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg119-chemistry.png` | png | 16,918 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg119-home.png` | png | 36,492 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg119-pd-family.png` | png | 22,294 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg119-pk-nca.png` | png | 23,079 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg120-finder.png` | png | 46,578 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg120-jump-flash.png` | png | 16,782 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg120-learning-curve.png` | png | 53,392 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg120-mad-genes.png` | png | 20,772 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg120-vina-parse.png` | png | 23,652 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg120-web-home.png` | png | 224,576 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg120-web-mobile.png` | png | 132,314 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg121-web-home.png` | png | 153,893 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg122-breed.png` | png | 23,208 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg122-ring-moves.png` | png | 21,856 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg122-session-report.pdf` | pdf | 43,312 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `download/pg122-smarts-objective.png` | png | 23,848 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg122-two-figures.png` | png | 22,614 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg122-web-home.png` | png | 223,918 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg123-breed-grid.png` | png | 116,050 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg123-descriptor-table.png` | png | 29,477 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg123-session-report.pdf` | pdf | 197,106 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `download/pg123-topology-grid.png` | png | 51,942 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg123-web-home.png` | png | 224,419 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg124-session-report.html` | html | 245,719 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `download/pg124-top-grid.png` | png | 80,450 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg124-web-home.png` | png | 223,955 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg124-web-mad.png` | png | 122,259 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg125-front-grid.png` | png | 89,538 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg125-web-learning-curve.png` | png | 95,836 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg126-front-export.png` | png | 258,067 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg126-front-save-button.png` | png | 89,683 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg126-report-dark.png` | png | 131,131 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg126-report-light.png` | png | 129,309 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg126-report.html` | html | 216,385 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `download/pg127-breed-save-button.png` | png | 116,073 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg127-results-export.png` | png | 387,173 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg127-results-save-button.png` | png | 97,565 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg127-topo-export.png` | png | 77,758 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg127-topo-save-button.png` | png | 52,527 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg127-web-session-report.png` | png | 106,173 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg128-iv-export.png` | png | 39,997 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg128-iv-save-button.png` | png | 47,879 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg128-ml-save-button.png` | png | 16,632 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg128-nca-export.png` | png | 79,742 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg128-nca-save-button.png` | png | 57,691 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg128-pd-save-button.png` | png | 54,874 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg128-web-home.png` | png | 177,465 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg134-web-preview-inspect.png` | png | 99,777 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg134-web-preview-mobile.png` | png | 57,568 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg157-web-home.png` | png | 194,082 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pg159-web-home.png` | png | 706,982 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pharma-ml-toolkit-v1.2.275.zip` | zip | 30,706,565 | archive (release zip) | no (ship home) | keep (retention-trimmed) | release zip (ship home) |
| `download/pinstack-r93-mobile.png` | png | 44,423 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pinstack-r93.png` | png | 95,912 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pk-simulator-r5.png` | png | 74,080 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pkpd-r20-dark-pd.png` | png | 132,630 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pkpd-r20-dark.png` | png | 116,440 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pkpd-r20-light-nca-full.png` | png | 143,145 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pkpd-r20-light-nca.png` | png | 109,646 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pkpd-r20-light-pd.png` | png | 134,820 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pkpd-r20-light-regimen.png` | png | 106,752 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pkpd-r20-light.png` | png | 117,649 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pkpd-r20-mobile-nca.png` | png | 128,909 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pkpd-r20-mobile-regimen.png` | png | 41,991 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pkpd-r20-mobile.png` | png | 45,041 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pkpd-r20-nca-oral.png` | png | 109,650 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/playground-24b-cls-mlp.png` | png | 86,959 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/playground-24b-mobile.png` | png | 55,939 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/playground-24b-reg-gb.png` | png | 85,778 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/playground-ml-r111.png` | png | 117,178 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/playground-r84-final-mobile.png` | png | 57,299 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/playground-r84-final.png` | png | 288,766 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/playground-r84-rescore.png` | png | 288,917 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pls-train-r100-mobile.png` | png | 39,272 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/pls-train-r100.png` | png | 103,240 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/r287-closeout-desktop.png` | png | 115,397 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/r287-closeout-mobile.png` | png | 54,665 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/r288b-final-verify.png` | png | 193,734 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/r302-part12-audit-desktop.png` | png | 62,090 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/r302-part12-audit-mobile-390.png` | png | 55,858 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/r304-phase3-desktop.png` | png | 194,698 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/r304-phase3-mobile-390.png` | png | 132,533 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/r400-desktop.png` | png | 224,196 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/r400-explorer.png` | png | 105,479 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/r400-mobile-pins.png` | png | 131,854 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/r403-verify-desktop.png` | png | 29,957 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/r403-verify-mobile.png` | png | 51,314 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/round212-e2e-overview.png` | png | 61,162 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/round213-e2e-download.png` | png | 61,086 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/round213-e2e-overview.png` | png | 195,325 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/round214-e2e-download.png` | png | 61,156 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/round214-e2e-overview.png` | png | 195,000 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/utilities-tab-dark-r110.png` | png | 21,698 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/utilities-tab-r110.png` | png | 21,433 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-ad-r118-final.png` | png | 181,182 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-ad-r118.png` | png | 104,914 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-batch-mobile-r112.png` | png | 50,205 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-batch-r112.png` | png | 138,349 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r202-e2e.png` | png | 91,302 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r208-e2e.png` | png | 91,197 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r276-download-tab.png` | png | 98,195 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r276-home-dark.png` | png | 57,226 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r276-home-light.png` | png | 59,723 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r276-mobile-390.png` | png | 53,584 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r365-final-desktop.png` | png | 226,330 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r365-home-desktop.png` | png | 230,261 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r365-mobile-390.png` | png | 55,574 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r366-desktop.png` | png | 209,934 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r366-download.png` | png | 116,034 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r366-mobile.png` | png | 134,459 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r367-desktop.png` | png | 193,403 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r367-mobile.png` | png | 134,974 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r379-desktop.png` | png | 44,382 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r380-desktop.png` | png | 226,070 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r381-desktop.png` | png | 195,279 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r382-desktop.png` | png | 44,792 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r383-desktop.png` | png | 194,194 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r384-verify-desktop.png` | png | 227,732 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r384-verify-mobile.png` | png | 135,538 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r385-verify-desktop.png` | png | 227,636 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r385-verify-mobile.png` | png | 134,418 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r387-verify-desktop.png` | png | 192,977 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r387-verify-mobile.png` | png | 134,415 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r388-verify-desktop.png` | png | 85,387 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r388-verify-mobile.png` | png | 628,821 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r389-verify-desktop.png` | png | 193,017 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r389-verify-mobile.png` | png | 36,695 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r390-verify-desktop.png` | png | 261,537 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r390-verify-mobile.png` | png | 135,037 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r391-verify-desktop.png` | png | 223,607 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r391-verify-mobile.png` | png | 132,225 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r391-verify-reference.png` | png | 46,016 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r392-verify-desktop.png` | png | 224,024 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r392-verify-mobile.png` | png | 133,836 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r393-verify-desktop.png` | png | 235,975 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r393-verify-mobile.png` | png | 132,738 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r394-verify-desktop.png` | png | 260,060 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r394-verify-mobile.png` | png | 133,569 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r395-verify-desktop.png` | png | 195,514 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r395-verify-mobile.png` | png | 132,344 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r396-verify-desktop.png` | png | 209,908 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r396-verify-mobile.png` | png | 133,247 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r397-verify-desktop.png` | png | 206,162 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r397-verify-mobile.png` | png | 50,929 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r398-verify-desktop.png` | png | 221,971 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r398-verify-explorer.png` | png | 38,862 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r398-verify-mobile.png` | png | 132,628 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r399-verify-desktop.png` | png | 221,796 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r399-verify-explorer.png` | png | 60,435 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r399-verify-mobile.png` | png | 131,825 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r400-verify-desktop.png` | png | 194,136 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r400-verify-explorer.png` | png | 101,208 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r400-verify-mobile.png` | png | 133,387 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r404-verify-desktop.png` | png | 195,345 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r404-verify-mobile.png` | png | 132,162 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r405-stage-d-desktop-1024.png` | png | 120,133 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r405-stage-d-desktop-1440.png` | png | 158,936 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r405-stage-d-desktop-1920.png` | png | 214,788 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r405-stage-d-mobile-390.png` | png | 77,310 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-r405-stage-d-tablet-768.png` | png | 127,318 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-vinascan-mobile-r112.png` | png | 63,988 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download/web-vinascan-r112.png` | png | 104,450 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `download_archive/pharma-ml-toolkit-v1.2.227.zip` | zip | 11,712,528 | archive (release zip) | no (ship home) | keep (retention-trimmed) | release zip (ship home) |
| `download_archive/pharma-ml-toolkit-v1.2.85.zip` | zip | 11,256,098 | archive (release zip) | no (ship home) | keep (retention-trimmed) | release zip (ship home) |
| `pharma-ml-toolkit/dist-archive/pharma-ml-toolkit-v1.2.275.zip` | zip | 30,706,565 | archive (release zip) | no (ship home) | keep (retention-trimmed) | release zip (ship home) |
| `pharma-ml-toolkit/download/CHANGELOG-1.2.186.md` | md | 600,213 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/CHANGELOG-1.2.187.md` | md | 601,838 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/CHANGELOG-1.2.188.md` | md | 603,837 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg121-web-home.png` | png | 194,657 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg121-web-ml.png` | png | 109,820 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg129-card-finder.png` | png | 101,710 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg129-dark-app-iv.png` | png | 47,429 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg129-light-app-iv.png` | png | 46,164 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg129-session-dark.pdf` | pdf | 36,134 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg129-session-light.pdf` | pdf | 35,923 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg129-web-finder.png` | png | 142,845 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg129-web-home.png` | png | 103,545 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg130-desktop-breed-card.png` | png | 88,558 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg130-finder-recency-chips.png` | png | 26,396 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg130-finder-recency-filtered.png` | png | 21,229 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg130-web-finder-recency.png` | png | 158,711 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg130-web-home.png` | png | 237,531 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg130-web-surgery-cards.png` | png | 123,946 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg131-desktop-topology-card.png` | png | 52,564 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg131-finder-clear-visible.png` | png | 25,832 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg131-finder-cleared.png` | png | 26,804 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg131-report-html-artifact.png` | png | 127,385 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg131-surgery-report.html` | html | 68,309 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg131-web-home.png` | png | 88,416 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg131-web-report-pkpd-skipped.png` | png | 86,757 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg131-web-session-report-toggles.png` | png | 104,343 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg131-web-surgery-report-census.png` | png | 178,600 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg132-filtered-report.html` | html | 33,095 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg132-picklist-all-on.png` | png | 44,226 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg132-picklist-filtered.png` | png | 43,983 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg132-web-report-desktop.png` | png | 123,140 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg132-web-report-mobile.png` | png | 46,650 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg133-picklist-reordered.png` | png | 45,352 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg133-picklist-walking-order.png` | png | 45,349 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg133-reordered-report.html` | html | 60,525 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg133-web-preview-mobile.png` | png | 56,657 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg133-web-preview-surgery.png` | png | 142,645 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg133-web-preview.png` | png | 129,332 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg134-picklist-first-save.png` | png | 45,736 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg134-picklist-remembered.png` | png | 46,546 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg134-picklist-reset.png` | png | 46,188 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg134-remembered-order.html` | html | 62,812 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg134-remembered-report.html` | html | 60,578 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg135-contents-page-1.png` | png | 33,950 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg135-contents-report.pdf` | pdf | 45,311 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg135-restart-remembered.png` | png | 46,634 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg135-restart-reset.png` | png | 46,106 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg135-web-keyboard-inspect.png` | png | 96,947 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg135-web-keyboard-mobile.png` | png | 60,034 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg136-after-clear.png` | png | 46,082 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg136-contents-report.html` | html | 61,402 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg136-file-menu.png` | png | 43,975 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg136-web-pin-mobile.png` | png | 59,311 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg136-web-pin-persist.png` | png | 137,779 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg137-anchors-report.html` | html | 62,463 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg137-file-menu.png` | png | 43,689 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg137-imported-order.png` | png | 47,028 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg137-shared-order.json` | json | 205 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg137-web-preview-contents.png` | png | 96,838 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg137-web-preview-mobile.png` | png | 60,823 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg138-imported-confession.png` | png | 47,256 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg138-own-order.png` | png | 47,009 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg138-return-leg-report.html` | html | 63,427 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg138-shared-order.json` | json | 205 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg138-web-census-mobile.png` | png | 59,534 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg138-web-census.png` | png | 94,819 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg139-anchor-confession.png` | png | 46,255 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg139-tooltip-report.html` | html | 63,730 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg139-web-confession-mobile.png` | png | 57,197 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg139-web-confession.png` | png | 130,545 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg139-web-strip.png` | png | 130,399 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg140-forward-tooltip-report.html` | html | 64,110 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg140-picklist-anchor.png` | png | 46,271 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg140-web-keyboard.png` | png | 97,014 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg140-web-reset-mobile.png` | png | 57,708 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg140-web-reset.png` | png | 91,299 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg145-chem-ecfp3.png` | png | 24,370 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg145-ml-permutation.png` | png | 48,980 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg145-ml-prep.png` | png | 24,950 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg145-web-home-mobile.png` | png | 131,857 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg146-bio-expr-bar.png` | png | 19,467 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg146-bio-phase.png` | png | 19,340 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg146-ml-perm-save.png` | png | 48,829 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg146-web-home-mobile.png` | png | 131,965 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg148-families.png` | png | 26,605 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg148-ml-benchmark.png` | png | 25,302 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg148-ml-pr.png` | png | 63,165 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg148-ml-triage.png` | png | 24,626 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg149-ml-board.png` | png | 20,106 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg149-ml-stack.png` | png | 47,803 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg150-ml-board-save.png` | png | 17,573 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg150-web-mobile.png` | png | 54,211 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg151-ml-intervals.png` | png | 57,694 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg152-correlation-heatmap.png` | png | 61,174 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg152-ml-correlations.png` | png | 56,221 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg152-morgan-bit-legend.svg` | svg | 1,761 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/pg152-signed-correlations.png` | png | 78,135 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg153-ml-swap-proof.png` | png | 46,219 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg153-web-corr-card.png` | png | 96,366 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg153-web-corr-multi.png` | png | 86,939 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg154-ml-shap-beeswarm.png` | png | 75,538 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg154-ml-shap-top20-bar.png` | png | 43,500 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg154-web-classification-corr.png` | png | 102,531 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg154-web-csv-rowidx.png` | png | 75,378 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg154-web-home.png` | png | 194,434 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg155-download-mobile.png` | png | 55,562 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg155-download-release-badge.png` | png | 63,612 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg156-download-tab.png` | png | 70,896 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg156-ml-shap-card.png` | png | 121,382 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg156-ml-shap-csv.png` | png | 109,588 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg156-web-mobile.png` | png | 56,542 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg157-unsup-gmm-selection.png` | png | 71,229 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg157-unsup-hexbin.png` | png | 98,573 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg157-unsup-isomap-embedding.png` | png | 87,483 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg157-unsup-kde-density.png` | png | 71,284 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg157-unsup-kmeans-diagnostics.png` | png | 91,206 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg157-unsup-pca-variance.png` | png | 46,971 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg159-collapsible-folded.png` | png | 18,735 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg159-collapsible-reset.png` | png | 35,072 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg159-finder-unfold.png` | png | 53,821 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg159-gui-metrics-dark.png` | png | 34,613 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg159-gui-metrics.png` | png | 33,226 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg160-web-home.png` | png | 194,167 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg162-chem-selfies-audit.png` | png | 23,427 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg162-chem-selfies-cards.png` | png | 20,074 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg162-chem-selfies-convert.png` | png | 22,697 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg162-chem-selfies-robustness.png` | png | 47,824 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg162-gen-mcts-params.png` | png | 24,096 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg162-gen-mcts-results.png` | png | 26,287 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pg162-web-download-v1297.png` | png | 61,866 | archive (release zip) | no (ship home) | keep (retention-trimmed) | image asset/evidence |
| `pharma-ml-toolkit/download/pharma-ml-toolkit-v1.2.275.zip` | zip | 30,706,565 | archive (release zip) | no (ship home) | keep (retention-trimmed) | release zip (ship home) |
| `pharma-ml-toolkit/download/v1.2.185-audit-SUMMARY.md` | md | 1,072 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/v1.2.186-audit-SUMMARY.md` | md | 1,072 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/v1.2.187-audit-SUMMARY.md` | md | 1,072 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `pharma-ml-toolkit/download/v1.2.188-audit-SUMMARY.md` | md | 1,072 | archive (release zip) | no (ship home) | keep (retention-trimmed) | - |
| `upload/pharma-ml-toolkit-v1.2.275.zip` | zip | 30,706,565 | archive (release zip) | no (ship home) | keep (retention-trimmed) | release zip (ship home) |

### 4.20 owner-uploads (161 files)

*References:* The owner's uploaded research material (upload/, extracted/ -- Persian-named ML research code, reference PDFs, engine copies). USER DATA: never modified, never deleted, never shipped in release zips; tracked for provenance.

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `extracted/کدهای ماشین لرنینگ/Classification/ADAboost.py` | py | 4,970 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/ANN.py` | py | 4,880 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/ANN/ANN class.py` | py | 9,820 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/ANN/reuse.py` | py | 3,506 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/BBB/BBB_Prediction_model.ipynb` | ipynb | 263,725 | user material (research code/data/references) | no (provenance) | never-delete (user data) | notebook |
| `extracted/کدهای ماشین لرنینگ/Classification/BBB/tuned_random_forest_bbb_prediction_model.pkl` | pkl | 1,948,873 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/CATboost.py` | py | 5,209 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/Decision tree.py` | py | 4,991 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/Descriptor/Descriptor classification.py` | py | 16,307 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/Descriptor/Descriptor reuse(اگه اونیکی کار نکرد).py` | py | 12,790 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/Descriptor/Descriptor reuse.py` | py | 13,312 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/Elastic net.py` | py | 4,957 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/KNN.py` | py | 4,811 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/Lasso.py` | py | 4,784 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/LightGBM.py` | py | 5,299 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/Logestic Regression/Logistic regression class done.py` | py | 13,438 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/Logestic Regression/reuse.py` | py | 3,509 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/Logistic regression.py` | py | 4,793 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/RF.py` | py | 5,301 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/Ridge.py` | py | 4,217 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/SVM.py` | py | 5,016 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/Stacking.py` | py | 4,686 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/Stacking/reuse.py` | py | 3,511 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/Stacking/stacking class.py` | py | 17,515 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/Voting.py` | py | 4,900 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Classification/XGboost.py` | py | 5,044 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Convert CSV to SDF.py` | py | 979 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Convert IC50(nM) to pIC50.py` | py | 1,018 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Convert SMI to CSV.py` | py | 1,615 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Descriptor classification.py` | py | 15,247 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Descriptor regression.py` | py | 15,263 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Non-numerical data remover.py` | py | 860 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/ADAboost.py` | py | 3,782 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/ANN.py` | py | 3,883 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/ANN2.py` | py | 4,442 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/CATboost.py` | py | 3,808 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/Decision tree.py` | py | 3,623 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/Descriptor/Descriptor regression.py` | py | 16,319 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/Descriptor/Descriptor reuse.py` | py | 13,312 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/Elastic net.py` | py | 3,568 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/Huber.py` | py | 3,961 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/KNN.py` | py | 3,767 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/Lasso.py` | py | 3,406 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/LightGBM.py` | py | 3,918 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/Linear regression.py` | py | 3,084 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/RF.py` | py | 3,941 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/Ridge.py` | py | 3,583 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/SVM.py` | py | 7,972 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/SVM/SVM reg.py` | py | 19,280 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/SVM/reuse.py` | py | 6,110 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/Stacking.py` | py | 3,778 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/Stacking/Stacking reg.py` | py | 8,935 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/Stacking/reuse.py` | py | 6,115 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/Voting.py` | py | 3,488 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/Voting/Voting reg.py` | py | 15,323 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/Voting/reuse.py` | py | 6,113 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Regression/XGboost.py` | py | 3,869 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Split CSV file.py` | py | 520 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Tanimoto calculator.py` | py | 5,154 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/Tanimoto-edited.py` | py | 3,287 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/New Text Document.txt` | txt | 0 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/Prettier_extracted_dlgs.py` | py | 831 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/checker.py` | py | 1,286 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/dpfer.py` | py | 3,561 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/gpfer.py` | py | 2,635 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/gpferreceptorni.py` | py | 2,672 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/gpfreader.py` | py | 894 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/ligand generation/mismatch2.py` | py | 2,587 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/ligand generation/nigga.py` | py | 6,872 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/ligand generation/nigga2.py` | py | 6,995 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/ligand generation/niggamatch.py` | py | 2,736 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/ligand generation/niggaqt.py` | py | 3,485 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/ligand_pdbqt_extracter.py` | py | 1,382 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/ligand_preparation_autodock4.py` | py | 7,581 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/main.py` | py | 1,419 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/reader.py` | py | 2,711 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/reader_at_same_folder.py` | py | 2,943 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/readerwithdetails.py` | py | 3,509 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/smilestopdbqt.py` | py | 3,134 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Docking/smiqt.py` | py | 1,600 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/General/CSV_merger.py` | py | 1,087 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/General/Convert SMI to CSV.py` | py | 1,615 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/General/Nameextracter.py` | py | 784 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/General/Prettier_extracted_dlgs.py` | py | 831 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/General/Split CSV file.py` | py | 556 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/General/adder.py` | py | 1,000 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/General/approved.py` | py | 1,726 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/General/common_between_two_excel.py` | py | 970 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/General/delete.py` | py | 1,320 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/General/deleter.py` | py | 832 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/General/extaacter.py` | py | 1,250 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/General/filemerger.py` | py | 1,448 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/General/reader_at_same_folder.py` | py | 2,943 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Ml/Descriptor calculator.py` | py | 2,191 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Ml/Descriptoredited.py` | py | 3,198 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Ml/ECFP_calculation.py` | py | 2,906 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Ml/Mordred_calculation.py` | py | 2,494 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Ml/Morgan_calculator.py` | py | 2,577 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Ml/New Text Document.txt` | txt | 0 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Ml/Sdf reading.ipynb` | ipynb | 80,392 | user material (research code/data/references) | no (provenance) | never-delete (user data) | notebook |
| `extracted/کدهای ماشین لرنینگ/others/Ml/Tanimoto calculator.py` | py | 5,111 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Ml/Tanimotoedited.py` | py | 3,287 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Prettier_extracted_dlgs.py` | py | 831 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Reader for alphabetic folders/dlg_extracter_not_numeral.py` | py | 3,514 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Reader for alphabetic folders/readerwithdetails.py` | py | 4,192 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Readme.txt` | txt | 2,162 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Vina/vina_reader.py` | py | 1,244 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Vina/vinar.py` | py | 2,032 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/Vina/vinar_multiple.py` | py | 1,961 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/adder.py` | py | 1,000 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/compare/notcommon.py` | py | 1,653 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/compare/smilesgetter.py` | py | 1,185 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/dlg_extracter.py` | py | 1,250 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/dpfer.py` | py | 3,561 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/gpfer.py` | py | 2,635 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/ligand_preparation_autodock4.py` | py | 6,083 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/main.py` | py | 1,419 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `extracted/کدهای ماشین لرنینگ/others/reader_at_same_folder.py` | py | 2,943 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/Applicability_domain_analysis.py` | py | 5,092 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/GitHub_Links_Registry.pdf` | pdf | 203,880 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/GitHub_Research_Repository_Catalog.pdf` | pdf | 525,999 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/MD_analysis.py` | py | 17,323 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/Pasted Content_1795882101581.txt` | txt | 47,047 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/Prompt_Registry.pdf` | pdf | 178,582 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/Screenshot 2026-10-20 190358.png` | png | 30,932 | user material (research code/data/references) | no (provenance) | never-delete (user data) | image asset/evidence |
| `upload/autodock4.exe` | exe | 619,379 | user material (research code/data/references) | no (provenance) | never-delete (user data) | Windows binary |
| `upload/autogrid4.exe` | exe | 1,927,292 | user material (research code/data/references) | no (provenance) | never-delete (user data) | Windows binary |
| `upload/extracted_ali_code/کد علی/Ml/D2.py` | py | 36,494 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_ali_code/کد علی/Ml/pred.py` | py | 13,978 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_ali_code/کد علی/conf.txt` | txt | 217 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_ali_code/کد علی/mismatchcheck.py` | py | 2,736 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_ali_code/کد علی/niggavinamulti.py` | py | 3,973 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_ali_code/کد علی/pdbfromsmile.py` | py | 6,874 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_ali_code/کد علی/pdbqtgeneration.py` | py | 3,485 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_ali_code/کد علی/vina.exe` | exe | 1,233,920 | user material (research code/data/references) | no (provenance) | never-delete (user data) | Windows binary |
| `upload/extracted_newfolder/Vina/log.txt` | txt | 2,121 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_newfolder/Vina/vina.conf` | conf | 651 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_newfolder/Vina/vina.exe` | exe | 781,824 | user material (research code/data/references) | no (provenance) | never-delete (user data) | Windows binary |
| `upload/extracted_newfolder/Vina/vina_license.rtf` | rtf | 8,163 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_newfolder/Vina/vina_split.exe` | exe | 325,632 | user material (research code/data/references) | no (provenance) | never-delete (user data) | Windows binary |
| `upload/extracted_newfolder/Vina_contol/adder.py` | py | 1,014 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_newfolder/Vina_contol/batch.py` | py | 1,668 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_newfolder/Vina_contol/conf.txt` | txt | 651 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_newfolder/Vina_contol/niggavina.py` | py | 2,724 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_newfolder/Vina_contol/vina.exe` | exe | 781,824 | user material (research code/data/references) | no (provenance) | never-delete (user data) | Windows binary |
| `upload/extracted_newfolder/Vina_contol/vina_license.rtf` | rtf | 8,163 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_newfolder/Vina_contol/vina_reader.py` | py | 1,241 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_newfolder/Vina_contol/vina_split.exe` | exe | 325,632 | user material (research code/data/references) | no (provenance) | never-delete (user data) | Windows binary |
| `upload/extracted_newfolder/Vina_contol/vinar.py` | py | 2,032 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_newfolder/Vina_contol/vinar_multiple.py` | py | 1,961 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_newfolder/ligand generation/mismatch2.py` | py | 2,587 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_newfolder/ligand generation/nigga.py` | py | 7,237 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_newfolder/ligand generation/niggamatch.py` | py | 2,736 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/extracted_newfolder/ligand generation/niggaqt.py` | py | 3,485 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |
| `upload/fak_ml.ipynb` | ipynb | 1,350,610 | user material (research code/data/references) | no (provenance) | never-delete (user data) | notebook |
| `upload/look.ipynb` | ipynb | 16,534 | user material (research code/data/references) | no (provenance) | never-delete (user data) | notebook |
| `upload/pasted_image_1792510425142.png` | png | 30,932 | user material (research code/data/references) | no (provenance) | never-delete (user data) | image asset/evidence |
| `upload/pasted_image_1793644757560.png` | png | 134,860 | user material (research code/data/references) | no (provenance) | never-delete (user data) | image asset/evidence |
| `upload/vina.exe` | exe | 1,233,920 | user material (research code/data/references) | no (provenance) | never-delete (user data) | Windows binary |
| `upload/xxx.ipynb` | ipynb | 125,294 | user material (research code/data/references) | no (provenance) | never-delete (user data) | notebook |
| `upload/کدهای ماشین لرنینگ.rar` | rar | 662,780 | user material (research code/data/references) | no (provenance) | never-delete (user data) | - |

### 4.21 sandbox-env (1234 files)

*References:* The working-environment layer (scratch/ round tooling, scripts/, .zscripts/, agent-ctx/, repo-clones/, screenshots/, mini-services/, root tests/ + examples/): dev-only, excluded from the release zips by the builder's composition rules; scratch/data/100runs-counter.json is pinned by the ledger-agreement guard.

| Path | Ext | Bytes | Class | Runtime | Verdict | Purpose (derived) |
| --- | --- | ---: | --- | --- | --- | --- |
| `.zscripts/build.sh` | sh | 7,258 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `.zscripts/database-runtime-build.sh` | sh | 901 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `.zscripts/dev.sh` | sh | 4,168 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `.zscripts/gh_backup.sh` | sh | 596 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `.zscripts/mini-services-build.sh` | sh | 2,365 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `.zscripts/mini-services-install.sh` | sh | 1,951 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `.zscripts/mini-services-start.sh` | sh | 3,326 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `.zscripts/python-runtime-build.sh` | sh | 4,190 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `.zscripts/start.sh` | sh | 4,419 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `agent-ctx/100x-19-b-full-stack-developer.md` | md | 4,556 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `agent-ctx/100x-20-b-full-stack-developer.md` | md | 5,245 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `agent-ctx/100x-49-A-fix-subagent.md` | md | 2,260 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `agent-ctx/25-F5-full-stack-developer.md` | md | 4,981 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `agent-ctx/26-R6-full-stack-developer.md` | md | 2,402 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `agent-ctx/26-R8-full-stack-developer.md` | md | 1,736 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `agent-ctx/4-b-2-implementation-agent.md` | md | 10,313 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `agent-ctx/4-c-implementation-agent.md` | md | 8,052 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `agent-ctx/pending-ledger-fix-r384.md` | md | 1,916 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `examples/websocket/frontend.tsx` | tsx | 6,310 | test/demo (web-console lane) | dev-only | keep | - |
| `examples/websocket/server.ts` | ts | 3,536 | test/demo (web-console lane) | dev-only | keep | - |
| `pharma-ml-toolkit/scratch/audit225/SUMMARY.md` | md | 1,073 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit225/report.json` | json | 147,466 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit284/SUMMARY.md` | md | 1,073 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit284/report.json` | json | 148,858 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit287/SUMMARY.md` | md | 1,074 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit287/report.json` | json | 151,108 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit288/SUMMARY.md` | md | 1,074 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit288/report.json` | json | 151,108 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit289/SUMMARY.md` | md | 1,074 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit289/report.json` | json | 152,989 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit_150.txt` | txt | 19,272 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit_151.txt` | txt | 28,685 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit_152.txt` | txt | 24,090 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit_153.txt` | txt | 8,255 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit_154.txt` | txt | 5,961 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit_156.txt` | txt | 5,100 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit_database_103.py` | py | 18,238 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/audit_round7_122.py` | py | 1,301 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/browser_verify_3d.sh` | sh | 7,541 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/browser_verify_md_viz.sh` | sh | 10,705 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/browser_verify_pkpd.sh` | sh | 7,162 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/browser_verify_startup_r289.sh` | sh | 5,699 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_cellline_notebook.py` | py | 17,523 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_deep_learning_notebook_63.py` | py | 16,681 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/scripts/build_docking_notebook.py` | py | 17,507 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/scripts/build_docs_index.py` | py | 260 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_example_data.py` | py | 262 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_generative_notebook.py` | py | 27,988 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_pk_notebook.py` | py | 30,862 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_tuning_notebook_89.py` | py | 19,580 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_154.py` | py | 5,752 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_157.py` | py | 5,728 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_160.py` | py | 5,728 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_179.py` | py | 5,799 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_210.py` | py | 618 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_218.py` | py | 6,616 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/scripts/build_zip_219.py` | py | 6,616 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/scripts/build_zip_220.py` | py | 6,475 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/scripts/build_zip_221.py` | py | 6,436 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_232.py` | py | 3,569 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_233.py` | py | 3,559 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_235.py` | py | 3,559 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_236.py` | py | 3,559 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_240.py` | py | 3,567 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_241.py` | py | 3,567 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_242.py` | py | 3,567 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_243.py` | py | 3,567 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_244.py` | py | 3,567 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_245.py` | py | 3,567 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_246.py` | py | 3,567 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_247.py` | py | 3,567 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_248.py` | py | 3,567 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_250.py` | py | 3,567 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_252.py` | py | 3,567 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_318.py` | py | 12,192 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/build_zip_389.py` | py | 9,129 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/census_210.py` | py | 2,533 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/collect_27.txt` | txt | 1,007 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/collect_default_371.txt` | txt | 14,854 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/dev_daemon_150.py` | py | 965 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/drive_string_classes_169.py` | py | 3,633 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/drive_unsup_tab.py` | py | 4,143 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/drive_unsup_tab2.py` | py | 3,147 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/e2e280/driver.ts` | ts | 7,011 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/e2e281/driver.ts` | ts | 9,044 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/e2e282/driver.ts` | ts | 13,524 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/e2e283/driver.ts` | ts | 12,812 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/e2e283/run.sh` | sh | 1,836 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/e2e284/driver.ts` | ts | 20,104 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/e2e284/run.sh` | sh | 1,809 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/e2e291-toy.csv` | csv | 1,160 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | tabular data |
| `pharma-ml-toolkit/scratch/e2e291_daemons.py` | py | 4,858 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/e2e_docking_r285.py` | py | 13,490 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/e2e_pharmacogenomics_318.py` | py | 5,676 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/e2e_pkpd_r286.py` | py | 14,785 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/e2e_r216_foundations_pins.png` | png | 194,363 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/gate_count_371.txt` | txt | 640 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/gen_structure_fixture_168.py` | py | 4,384 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/gh187_review.md` | md | 12,395 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/helix_168.pdb` | pdb | 2,756 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | molecular structure data |
| `pharma-ml-toolkit/scratch/junit129.xml` | xml | 1,397 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit133.xml` | xml | 310,777 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit134.xml` | xml | 312,290 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit135.xml` | xml | 314,595 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit136.xml` | xml | 317,020 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit137.xml` | xml | 319,742 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit138.xml` | xml | 322,278 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit139.xml` | xml | 323,350 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit140.xml` | xml | 324,810 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit144.xml` | xml | 340,456 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit145.xml` | xml | 346,050 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit146.xml` | xml | 351,004 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit148.xml` | xml | 364,337 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit149.xml` | xml | 368,373 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit150.xml` | xml | 370,484 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit151.xml` | xml | 380,654 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit152.xml` | xml | 394,178 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit154.xml` | xml | 399,006 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit155.xml` | xml | 399,006 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit156.xml` | xml | 399,006 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit157.xml` | xml | 410,467 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit158.xml` | xml | 417,873 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit159.xml` | xml | 414,494 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit160.xml` | xml | 435,731 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit162.xml` | xml | 439,294 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit185_A1.xml` | xml | 104,919 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit185_A2.xml` | xml | 156,775 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit185_A3.xml` | xml | 105,378 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit185_B1.xml` | xml | 32,282 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit185_B2.xml` | xml | 49,103 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit185_B3.xml` | xml | 14,842 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit185_C.xml` | xml | 35,509 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit_cf.xml` | xml | 509 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit_final_129.xml` | xml | 308,917 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit_final_129b.xml` | xml | 302,953 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit_fix_129.xml` | xml | 20,727 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit_gui_130.xml` | xml | 48,328 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit_nongui_130.xml` | xml | 257,751 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit_rep.xml` | xml | 258 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/junit_viz.xml` | xml | 18,258 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_adaptive_operators_39.py` | py | 15,409 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_bioisostere_37.py` | py | 14,409 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_docking_notebook.py` | py | 2,948 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_docking_notebook2.py` | py | 7,958 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_docking_notebook3.py` | py | 12,432 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_docking_notebook4.py` | py | 2,876 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_docking_notebook_141.py` | py | 13,635 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_docking_notebook_143.py` | py | 9,234 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_docking_notebook_83.py` | py | 18,384 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_dpg2_159.py` | py | 27,547 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_fused_rings_30.py` | py | 12,818 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_headtohead_32.py` | py | 15,929 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_huber_corruption_103.py` | py | 3,294 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_ml_ensembles_113.py` | py | 4,737 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_ml_notebook.py` | py | 5,418 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_ml_notebook_205.py` | py | 4,176 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_ml_notebook_78.py` | py | 13,725 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_ml_notebook_ad_118.py` | py | 7,961 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_ml_notebook_classes.py` | py | 8,947 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_ml_notebook_registry_tour_101.py` | py | 8,226 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_notebooks_file_data.py` | py | 29,060 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_operator_trajectory_43.py` | py | 15,685 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_pareto_notebook_59.py` | py | 15,510 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_pareto_prune_70.py` | py | 17,188 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_path_transplants_29.py` | py | 11,144 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_replicate_cv_72.py` | py | 12,792 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_ring_cuts_28.py` | py | 11,954 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_ring_inserts_31.py` | py | 12,516 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_segment_swaps_35.py` | py | 13,048 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_topology_ab_37.py` | py | 16,495 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_topology_mutations_33.py` | py | 11,560 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_tour_budget_row_102.py` | py | 4,069 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_walkthrough_generative_27.py` | py | 11,118 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_walkthrough_heatmap_114.py` | py | 2,305 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/patch_walkthrough_utilities_113.py` | py | 9,825 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/pdsh_extract.py` | py | 8,838 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/pdsh_gmm_sel.png` | png | 76,165 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pdsh_hexbin.png` | png | 76,157 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pdsh_iso_cls.png` | png | 74,506 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pdsh_iso_cont.png` | png | 89,380 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pdsh_kde.png` | png | 80,551 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pdsh_kmeans_diag.png` | png | 77,864 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pdsh_pca_var.png` | png | 42,314 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pdsh_review.md` | md | 23,885 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/pg141-new-cards.png` | png | 18,922 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg141-resume.png` | png | 24,045 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg142-bridge-landing.png` | png | 18,059 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg142-gen-bridge.png` | png | 19,379 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg142-vbatch-count.png` | png | 24,251 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg143-maccs-mixed.png` | png | 18,871 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg143-ml-load-done.png` | png | 22,296 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg143-ml-load-job.png` | png | 19,744 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg143-util-labels.png` | png | 23,785 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg143-web-home-mobile.png` | png | 131,871 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg144-ml-determinate.png` | png | 19,983 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg144-util-approvals.png` | png | 22,480 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg144-util-merge.png` | png | 23,792 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg144-web-home-mobile.png` | png | 131,367 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg145-chem-ecfp3.png` | png | 24,370 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg145-ml-permutation.png` | png | 48,980 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg145-ml-prep.png` | png | 24,950 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg159-zoom-chevron.png` | png | 118,482 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg159-zoom-palette-title.png` | png | 232,420 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg159-zoom-palette-title2.png` | png | 121,581 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg165-foundations-final.png` | png | 25,841 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg165-foundations-final2.png` | png | 75,431 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg165-foundations-seq.png` | png | 117,078 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg165-foundations-top.png` | png | 45,559 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg165-utilities-git.png` | png | 30,085 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg166-bestof-tab-cards.png` | png | 47,798 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg166-bestof-tab-loaded.png` | png | 53,115 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg166-bestof-tab-top.png` | png | 43,091 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg167-responseai-cards.png` | png | 41,925 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg167-responseai-top.png` | png | 42,283 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pg228-web-mobile.png` | png | 131,905 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/pins_318.py` | py | 3,267 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_ad_e2e_118.py` | py | 5,674 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_ad_parity_118.py` | py | 1,660 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_143_a.py` | py | 4,387 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_143_b.py` | py | 2,078 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_144_a.py` | py | 4,880 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_144_b.py` | py | 6,437 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_144_b3.py` | py | 4,748 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_144_b4.py` | py | 5,018 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_144_c.py` | py | 6,239 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_144_d.py` | py | 4,475 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_146_a.py` | py | 7,557 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_146_b.py` | py | 15,058 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_150.py` | py | 2,128 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_151.py` | py | 7,129 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_152.py` | py | 4,481 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_153_a.py` | py | 6,594 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_153_c.py` | py | 6,402 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_153_d.py` | py | 4,224 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_153_e.py` | py | 5,311 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_153_f.py` | py | 8,150 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_153_g2.py` | py | 4,036 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_154_a.py` | py | 6,085 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_154_b.py` | py | 5,934 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_154_c.py` | py | 3,167 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_156_a.py` | py | 8,297 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_audit_156_b.py` | py | 6,591 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_batch_parity_112.py` | py | 2,704 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_bestof_166.py` | py | 3,249 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_bestofml_217.py` | py | 7,523 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_biology_defects.py` | py | 2,765 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_biology_edges.py` | py | 3,832 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_biology_edges2.py` | py | 2,842 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_biology_edges3.py` | py | 2,178 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_biology_edges4.py` | py | 1,300 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_card_finder_129.sh` | sh | 5,110 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_cellline_generator.py` | py | 1,163 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_chem_desc_sim_1.py` | py | 4,290 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_corpus_list.py` | py | 6,122 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_coverage_110.py` | py | 17,333 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_coverage_111.py` | py | 8,063 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_coverage_111_perfile.py` | py | 15,793 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_coverage_113_notebooks.py` | py | 5,082 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_dnn_cellline.py` | py | 1,309 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_docking_211.py` | py | 4,593 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_element_audit.py` | py | 1,562 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_foundations_165.py` | py | 7,816 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_foundations_215.py` | py | 3,190 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_fused_ring_30.py` | py | 5,063 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_review_10_ownhunt.py` | py | 3,789 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_review_11_rl_negseed.py` | py | 2,657 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_review_12_cli_edges.py` | py | 3,781 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_review_13_rl_nonfinite.py` | py | 3,341 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_review_1_ga_hang.py` | py | 3,554 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_review_2_duck.py` | py | 4,353 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_review_3_rl_rnn.py` | py | 4,527 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_review_4_result_seed.py` | py | 3,856 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_review_5_cli.py` | py | 4,950 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_review_6_chem_det.py` | py | 3,760 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_review_7_corpus_mw.py` | py | 3,863 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_review_8_true_structures.py` | py | 3,047 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_review_8b_true_structures.py` | py | 2,046 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_review_9_determinism.py` | py | 1,193 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_v2_1_roundtrip.py` | py | 5,633 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_v2_2_offspring.py` | py | 4,572 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_v2_2b_bridge.py` | py | 2,175 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_v2_3_bondorder.py` | py | 3,296 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_v2_4_stderr.py` | py | 1,204 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_v2_5_leakhunt.py` | py | 1,700 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_v2_6_backcompat.py` | py | 3,573 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_v2_7_novelty.py` | py | 3,637 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gen_v2_8_preservation.py` | py | 2,528 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_generative_corpus.py` | py | 10,057 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_generative_corpus2.py` | py | 3,310 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_generative_corpus3.py` | py | 1,413 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_generative_corpus4.py` | py | 10,754 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_generative_determinism.py` | py | 2,212 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_generative_ga.py` | py | 3,030 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_generative_rl.py` | py | 4,986 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_generative_rnn.py` | py | 5,890 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_generative_tmp.py` | py | 1,801 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gpc_flake_114.py` | py | 2,608 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_gui_e2e.py` | py | 55,813 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_image_1to1_246.py` | py | 5,728 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_image_hover_240.py` | py | 4,790 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_image_scale_245.py` | py | 3,026 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_imagelab_221.py` | py | 7,329 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_interpret_152.py` | py | 5,341 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_lc_parity_125.py` | py | 4,371 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_mad_parity_124.py` | py | 3,157 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_neural_1_earlystop.py` | py | 5,269 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_neural_2_split.py` | py | 4,156 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_neural_3_errors.py` | py | 6,010 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_neural_4_registry.py` | py | 4,083 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_neural_5_smoke.py` | py | 2,034 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_new_features.py` | py | 7,720 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_path_transplants_29.py` | py | 16,116 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_pharma_pkpd_1.py` | py | 11,675 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_pharma_pkpd_2.py` | py | 4,717 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_pharma_pkpd_3.py` | py | 2,370 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_playground_models_24b.py` | py | 11,605 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_playground_models_26.py` | py | 17,512 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_provenance_roundtrip_115.py` | py | 9,947 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_response_218.py` | py | 8,108 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_responseai_167.py` | py | 2,348 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_ring_cuts_28.py` | py | 9,128 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_ring_insert_31.py` | py | 2,940 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_rl_introspection_66.py` | py | 2,874 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_roc_auc_34.py` | py | 2,225 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_round144_quick.py` | py | 8,049 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_round164.py` | py | 7,600 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_statplots_170.py` | py | 1,994 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_topology_33.py` | py | 5,437 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/probe_units_parity_123.py` | py | 2,071 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/r233_mobile.png` | png | 52,916 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/r240_web_verify.png` | png | 91,559 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/r241_web_verify.png` | png | 727,900 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/r242_web_verify.png` | png | 717,971 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/r243_web_verify.png` | png | 218,833 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/r244_web_mobile.png` | png | 61,769 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/r244_web_verify.png` | png | 89,030 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/r245_web_mobile.png` | png | 54,688 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/r245_web_verify.png` | png | 112,794 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/r246_web_mobile.png` | png | 132,018 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/r246_web_verify.png` | png | 113,046 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/r247_web_verify.png` | png | 90,871 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/r248_web_verify.png` | png | 227,349 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/r260-desktop-dark.png` | png | 122,416 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/r260-desktop.png` | png | 132,032 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | image asset/evidence |
| `pharma-ml-toolkit/scratch/reexec_all_detached_166.py` | py | 1,179 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/reexec_ml_detached_164.py` | py | 793 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/reexec_nb_detached_164.py` | py | 836 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/reexec_notebooks_209.py` | py | 564 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/reexec_one_110.py` | py | 3,229 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/reexecute_all_notebooks_64.py` | py | 4,513 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/reexecute_cellline_notebook.py` | py | 1,515 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/reexecute_nb_162.py` | py | 2,768 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/reexecute_nb_164.py` | py | 876 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/reexecute_nb_166.py` | py | 6,489 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/reexecute_nb_client_164.py` | py | 7,017 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/reexecute_notebooks_26.py` | py | 36,764 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/repair_stream_chunks_102.py` | py | 2,601 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/repro_bugs_169.py` | py | 3,194 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/repro_bugs_169b.py` | py | 2,362 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/repro_bugs_169c.py` | py | 1,300 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/rerun_ui_232.py` | py | 2,322 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/rerun_ui_232c.py` | py | 2,322 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_chunked_suite_185.py` | py | 4,783 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_chunked_suite_185b.py` | py | 2,453 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_final_suite_130.sh` | sh | 174 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_full_suite_148.py` | py | 980 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_full_suite_149.py` | py | 955 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_full_suite_150.py` | py | 955 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_full_suite_151.py` | py | 955 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_full_suite_152.py` | py | 955 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_full_suite_154.py` | py | 955 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_full_suite_155.py` | py | 955 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_full_suite_156.py` | py | 955 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_full_suite_157.py` | py | 955 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_full_suite_158.py` | py | 955 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_full_suite_159.py` | py | 955 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_full_suite_160.py` | py | 955 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_full_suite_162.py` | py | 955 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_full_suite_164.py` | py | 996 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_nbexec_160.py` | py | 747 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_nbexec_185.py` | py | 928 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_pg_suite_164.py` | py | 934 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_ship_185.py` | py | 2,056 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_185.py` | py | 5,446 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_186.py` | py | 5,536 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_222.py` | py | 4,200 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_225.py` | py | 542 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_232.py` | py | 5,208 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_233.py` | py | 5,475 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_235.py` | py | 5,482 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_236.py` | py | 5,482 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_237.py` | py | 5,665 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_238.py` | py | 5,682 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_239.py` | py | 5,720 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_240.py` | py | 5,797 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_241.py` | py | 5,853 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_242.py` | py | 5,918 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_243.py` | py | 5,987 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_244.py` | py | 5,987 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_245.py` | py | 6,046 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_246.py` | py | 6,512 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_247.py` | py | 6,611 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_250.py` | py | 579 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_280.py` | py | 4,843 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_284.py` | py | 4,930 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_287.py` | py | 5,111 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_288.py` | py | 5,214 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/run_suite_chunks_289.py` | py | 5,211 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/scrub_home_paths_137.py` | py | 5,614 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shap_optuna_review.md` | md | 21,899 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot120.py` | py | 2,290 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot122.py` | py | 3,252 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot123.py` | py | 4,226 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot124.py` | py | 3,917 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot125.py` | py | 2,518 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot126.py` | py | 4,435 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot127.py` | py | 4,974 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot128.py` | py | 4,225 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot129.py` | py | 3,082 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot130.py` | py | 3,547 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot131.py` | py | 5,813 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot132.py` | py | 4,002 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot133.py` | py | 5,632 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot134.py` | py | 7,488 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot135.py` | py | 8,768 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot136.py` | py | 8,587 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot137.py` | py | 11,204 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot138.py` | py | 10,919 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot139.py` | py | 7,391 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot140.py` | py | 8,419 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot141.py` | py | 3,033 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot142.py` | py | 3,920 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot143.py` | py | 7,747 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot144.py` | py | 7,085 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot145.py` | py | 5,979 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot146.py` | py | 7,874 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot148.py` | py | 7,069 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot149.py` | py | 4,993 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot150.py` | py | 4,774 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot151.py` | py | 4,319 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot152.py` | py | 4,811 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot153.py` | py | 4,538 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot154.py` | py | 4,834 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot157.py` | py | 2,000 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot159.py` | py | 1,903 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot162.py` | py | 4,369 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot_ad_card_118.py` | py | 1,392 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shoot_playground.py` | py | 746 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shot_bestof_166.py` | py | 1,923 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shot_responseai_167.py` | py | 1,559 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke123.py` | py | 3,285 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke124.py` | py | 4,690 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke125.py` | py | 4,960 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke126.py` | py | 5,347 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke127.py` | py | 6,779 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke128.py` | py | 6,639 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke129.py` | py | 5,763 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke130.py` | py | 5,697 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke131.py` | py | 6,652 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke132.py` | py | 7,876 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke133.py` | py | 9,592 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke134.py` | py | 10,700 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke135.py` | py | 8,802 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke136.py` | py | 9,810 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke137.py` | py | 9,425 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke138.py` | py | 11,564 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke139.py` | py | 6,509 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke140.py` | py | 6,625 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke148.py` | py | 6,102 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke149.py` | py | 6,806 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke151.py` | py | 7,205 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/smoke_biology_cli.py` | py | 1,636 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/string_classes_169.csv` | csv | 9,440 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | tabular data |
| `pharma-ml-toolkit/scratch/strip_notebook_outputs.py` | py | 266 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/tree_129.json` | json | 46,937 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vc_371.txt` | txt | 80 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/shell/venv_repair.sh` | sh | 508 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/venv_repair_9.sh` | sh | 984 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/verify_acquisition_parity_114.py` | py | 5,312 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/verify_corr_parity_153.py` | py | 7,407 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/verify_corr_parity_154.py` | py | 11,859 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/verify_example_data_provenance.py` | py | 11,298 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/verify_gp_parity.py` | py | 3,087 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/verify_gpc_parity.py` | py | 4,953 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/verify_gpc_parity_ts.py` | py | 2,628 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/verify_manual_progress_106.py` | py | 3,934 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm142a.json` | json | 1,001 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm142b.json` | json | 1,104 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm142c.json` | json | 1,128 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm143a.json` | json | 909 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm143b.json` | json | 920 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm143c.json` | json | 1,031 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm143d.json` | json | 591 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm143e.json` | json | 861 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm143f.json` | json | 792 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm144a.json` | json | 602 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm144b.json` | json | 602 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm144c.json` | json | 602 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm145a.json` | json | 1,002 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm145b.json` | json | 1,014 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm145c.json` | json | 946 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm146a.json` | json | 602 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm146b.json` | json | 602 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm146c.json` | json | 602 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm148.ts` | ts | 3,770 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm148_families.json` | json | 1,114 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm148_ml-benchmark.json` | json | 1,264 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm148_ml-pr.json` | json | 1,142 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm148_ml-triage.json` | json | 1,023 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm150a.json` | json | 1,314 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm151.json` | json | 1,239 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm151b.json` | json | 1,349 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm151c.json` | json | 1,316 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm152.ts` | ts | 1,992 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm152_ml-correlations.json` | json | 1,254 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm153_swap.json` | json | 1,080 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm154.ts` | ts | 2,811 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm154_shap_beeswarm.json` | json | 1,344 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm154_shap_top20.json` | json | 1,142 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm157_gmm-selection.json` | json | 1,172 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm157_hexbin.json` | json | 1,093 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm157_isomap-embedding.json` | json | 1,143 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm157_kde-density.json` | json | 1,273 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm157_kmeans-diagnostics.json` | json | 1,304 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm157_pca.json` | json | 1,307 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm157_web_home.json` | json | 1,069 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm159_finder.json` | json | 1,908 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm159_folded.json` | json | 1,144 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm159_metrics.json` | json | 616 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm159_metrics_dark.json` | json | 616 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm159_title.json` | json | 987 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm159_title2.json` | json | 586 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm159_web_home.json` | json | 1,112 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm159_zoom.json` | json | 858 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm162_chem.json` | json | 3,224 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm162_gen.json` | json | 2,284 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/vlm162_web.json` | json | 960 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `pharma-ml-toolkit/scratch/xvfb_daemon_158.py` | py | 1,525 | tooling (toolkit-internal scratch) | no | review (residual dev-time scratch — future batch candidates) | - |
| `repo-clones/pymol.tgz` | tgz | 14 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `repo-clones/pymol2.tgz` | tgz | 14 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/data/100runs-counter.json` | json | 3,203 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/blocker_register/body.pdf` | pdf | 105,628 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/blocker_register/build_body.py` | py | 49,957 | tooling/env | dev-only | keep (dev-only, never shipped) | part11 Blocker Register — body PDF (ReportLab, Report brief). |
| `scratch/blocker_register/cover.html` | html | 4,023 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/blocker_register/cover.pdf` | pdf | 78,256 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/blocker_register/merge.py` | py | 968 | tooling/env | dev-only | keep (dev-only, never shipped) | Merge cover + body into the final single PDF (Report brief pipeline).""" |
| `scratch/blocker_register/web-verify-r293.png` | png | 195,398 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/brand/appicon.svg` | svg | 649 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/brand/logo_1024.png` | png | 27,809 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/bridge_r30a.py` | py | 2,829 | tooling/env | dev-only | keep (dev-only, never shipped) | R30-a end-to-end: the report bridge renders the ligands group. |
| `scratch/scripts/build_docking_notebook.py` | py | 20,773 | tooling/env | dev-only | keep (dev-only, never shipped) | Build + execute examples/complete_docking_workflow.ipynb with nbclient. |
| `scratch/scripts/build_docs_index.py` | py | 3,723 | tooling/env | dev-only | keep (dev-only, never shipped) | Generate docs/INDEX.md from the package's public API (module __all__ exports).""" |
| `scratch/scripts/build_file_inventory_r396.py` | py | 30,584 | tooling/env | dev-only | keep (dev-only, never shipped) | build_file_inventory_r396.py -- part22 §8.1 (Phase 5) per-file inventory generator. |
| `scratch/scripts/build_file_inventory_r398.py` | py | 31,753 | tooling/env | dev-only | keep (dev-only, never shipped) | build_file_inventory_r398.py -- part22 §8.1 (Phase 5) per-file inventory generator. |
| `scratch/scripts/build_file_inventory_r399.py` | py | 32,413 | tooling/env | dev-only | keep (dev-only, never shipped) | build_file_inventory_r399.py -- part22 §8.1 (Phase 5) per-file inventory generator. |
| `scratch/scripts/build_file_inventory_r400.py` | py | 33,307 | tooling/env | dev-only | keep (dev-only, never shipped) | build_file_inventory_r399.py -- part22 §8.1 (Phase 5) per-file inventory generator. |
| `scratch/scripts/build_file_inventory_r404.py` | py | 33,307 | tooling/env | dev-only | keep (dev-only, never shipped) | build_file_inventory_r399.py -- part22 §8.1 (Phase 5) per-file inventory generator. |
| `scratch/scripts/build_file_inventory_r406.py` | py | 37,181 | tooling/env | dev-only | keep (dev-only, never shipped) | build_file_inventory_r399.py -- part22 §8.1 (Phase 5) per-file inventory generator. |
| `scratch/scripts/build_ml_notebook.py` | py | 27,222 | tooling/env | dev-only | keep (dev-only, never shipped) | Build + execute examples/complete_ml_workflow.ipynb with nbclient. |
| `scratch/scripts/build_notebook.py` | py | 10,057 | tooling/env | dev-only | keep (dev-only, never shipped) | Build + execute examples/pharmaml_walkthrough.ipynb with nbclient.""" |
| `scratch/scripts/build_sbom_304.py` | py | 4,036 | tooling/env | dev-only | keep (dev-only, never shipped) | round-304 (part12 Phase-3) -- the SBOM builder (FEATURE_GAP item #8). |
| `scratch/scripts/build_zip_180.py` | py | 3,291 | tooling/env | dev-only | keep (dev-only, never shipped) | build_zip_180 -- the round-201 release archive builder. |
| `scratch/scripts/build_zip_181.py` | py | 3,393 | tooling/env | dev-only | keep (dev-only, never shipped) | build_zip_181 -- the round-204 release archive builder (the |
| `scratch/scripts/build_zip_182.py` | py | 3,393 | tooling/env | dev-only | keep (dev-only, never shipped) | build_zip_182 -- the round-205 release archive builder (the |
| `scratch/scripts/build_zip_183.py` | py | 3,397 | tooling/env | dev-only | keep (dev-only, never shipped) | build_zip_183 -- the round-206 release archive builder (the |
| `scratch/scripts/build_zip_212.py` | py | 3,397 | tooling/env | dev-only | keep (dev-only, never shipped) | build_zip_212 -- the round-212 release archive builder (the |
| `scratch/scripts/build_zip_213.py` | py | 3,520 | tooling/env | dev-only | keep (dev-only, never shipped) | build_zip_213 -- the round-213 release archive builder (the |
| `scratch/scripts/build_zip_214.py` | py | 3,520 | tooling/env | dev-only | keep (dev-only, never shipped) | build_zip_214 -- the round-214 release archive builder (the |
| `scratch/scripts/build_zip_215.py` | py | 3,515 | tooling/env | dev-only | keep (dev-only, never shipped) | round-215 -- the round-214 release archive builder (the |
| `scratch/scripts/build_zip_216.py` | py | 5,155 | tooling/env | dev-only | keep (dev-only, never shipped) | round-272 -- the v1.2.216 release archive builder (the |
| `scratch/scripts/build_zip_217.py` | py | 6,336 | tooling/env | dev-only | keep (dev-only, never shipped) | round-273 -- the v1.2.217 release archive builder (the r272 recipe |
| `scratch/scripts/build_zip_219.py` | py | 3,515 | tooling/env | dev-only | keep (dev-only, never shipped) | round-219 -- the round-218 release archive builder (the |
| `scratch/scripts/build_zip_220.py` | py | 3,515 | tooling/env | dev-only | keep (dev-only, never shipped) | round-220 -- the round-219 release archive builder (the |
| `scratch/scripts/build_zip_221.py` | py | 3,515 | tooling/env | dev-only | keep (dev-only, never shipped) | round-221 -- the round-220 release archive builder (the |
| `scratch/scripts/build_zip_222.py` | py | 3,515 | tooling/env | dev-only | keep (dev-only, never shipped) | round-222 -- the round-221 release archive builder (the |
| `scratch/scripts/build_zip_223.py` | py | 3,515 | tooling/env | dev-only | keep (dev-only, never shipped) | round-223 -- the round-222 release archive builder (the |
| `scratch/scripts/build_zip_237.py` | py | 3,515 | tooling/env | dev-only | keep (dev-only, never shipped) | round-223 -- the round-222 release archive builder (the |
| `scratch/scripts/build_zip_238.py` | py | 3,515 | tooling/env | dev-only | keep (dev-only, never shipped) | round-223 -- the round-238 release archive builder (the |
| `scratch/scripts/build_zip_239.py` | py | 3,515 | tooling/env | dev-only | keep (dev-only, never shipped) | round-223 -- the round-239 release archive builder (the |
| `scratch/scripts/build_zip_249.py` | py | 3,515 | tooling/env | dev-only | keep (dev-only, never shipped) | round-223 -- the round-249 release archive builder (the |
| `scratch/scripts/build_zip_257.py` | py | 3,505 | tooling/env | dev-only | keep (dev-only, never shipped) | round-257 -- the release archive builder (the |
| `scratch/scripts/build_zip_258.py` | py | 3,505 | tooling/env | dev-only | keep (dev-only, never shipped) | round-258 -- the release archive builder (the |
| `scratch/scripts/build_zip_263.py` | py | 4,214 | tooling/env | dev-only | keep (dev-only, never shipped) | round-263 -- the release archive builder (the §4.3-fixed recipe). |
| `scratch/scripts/build_zip_264.py` | py | 4,214 | tooling/env | dev-only | keep (dev-only, never shipped) | round-263 -- the release archive builder (the §4.3-fixed recipe). |
| `scratch/scripts/build_zip_265.py` | py | 4,308 | tooling/env | dev-only | keep (dev-only, never shipped) | round-265 -- the release archive builder (the r264 recipe, the |
| `scratch/scripts/build_zip_299.py` | py | 4,975 | tooling/env | dev-only | keep (dev-only, never shipped) | round-299 -- the release archive builder for v1.2.230 (the r265 |
| `scratch/scripts/build_zip_300.py` | py | 5,997 | tooling/env | dev-only | keep (dev-only, never shipped) | round-300 -- the release archive builder for v1.2.231 (the r265/r299 |
| `scratch/scripts/build_zip_301.py` | py | 5,649 | tooling/env | dev-only | keep (dev-only, never shipped) | round-301 -- the release archive RE-SHIP for v1.2.231 (the eighth-carrier |
| `scratch/scripts/build_zip_302.py` | py | 8,895 | tooling/env | dev-only | keep (dev-only, never shipped) | round-302 -- the part12 audit-round archive RE-SHIP for v1.2.231. |
| `scratch/scripts/build_zip_303.py` | py | 9,342 | tooling/env | dev-only | keep (dev-only, never shipped) | round-303 -- the part12 Phase-2 archive RE-SHIP for v1.2.231. |
| `scratch/scripts/build_zip_304.py` | py | 10,263 | tooling/env | dev-only | keep (dev-only, never shipped) | round-304 -- the part12 Phase-3 archive RE-SHIP for v1.2.231. |
| `scratch/scripts/build_zip_307.py` | py | 9,916 | tooling/env | dev-only | keep (dev-only, never shipped) | round-307 -- the part13 Phase-1 archive RE-SHIP for v1.2.231. |
| `scratch/scripts/build_zip_309.py` | py | 8,498 | tooling/env | dev-only | keep (dev-only, never shipped) | round-309 -- the part13 Phase-2 archive RE-SHIP for v1.2.231. |
| `scratch/scripts/build_zip_310.py` | py | 9,516 | tooling/env | dev-only | keep (dev-only, never shipped) | round-310 -- the part13 Phase-3 archive SHIP for v1.2.232. |
| `scratch/scripts/build_zip_311.py` | py | 9,781 | tooling/env | dev-only | keep (dev-only, never shipped) | round-311 -- the part13 archive SHIP for v1.2.233. |
| `scratch/scripts/build_zip_312.py` | py | 10,165 | tooling/env | dev-only | keep (dev-only, never shipped) | round-312 -- the part13 archive SHIP for v1.2.234. |
| `scratch/scripts/build_zip_313.py` | py | 9,996 | tooling/env | dev-only | keep (dev-only, never shipped) | round-313 -- the part13 archive SHIP for v1.2.235. |
| `scratch/scripts/build_zip_314.py` | py | 10,313 | tooling/env | dev-only | keep (dev-only, never shipped) | round-314 -- the part13 archive SHIP for v1.2.236. |
| `scratch/scripts/build_zip_315.py` | py | 11,033 | tooling/env | dev-only | keep (dev-only, never shipped) | round-315 -- the part13 archive SHIP for v1.2.237. |
| `scratch/scripts/build_zip_316.py` | py | 11,223 | tooling/env | dev-only | keep (dev-only, never shipped) | round-316 -- the part13 archive SHIP for v1.2.238. |
| `scratch/scripts/build_zip_317.py` | py | 11,699 | tooling/env | dev-only | keep (dev-only, never shipped) | round-317 -- the part13 archive SHIP for v1.2.239. |
| `scratch/scripts/build_zip_321.py` | py | 12,432 | tooling/env | dev-only | keep (dev-only, never shipped) | round-321 -- the part13 SAME-VERSION re-ship for v1.2.240 (the |
| `scratch/scripts/build_zip_322.py` | py | 13,363 | tooling/env | dev-only | keep (dev-only, never shipped) | round-322 -- the part13 SAME-VERSION re-ship for v1.2.240 (the |
| `scratch/scripts/build_zip_323.py` | py | 13,575 | tooling/env | dev-only | keep (dev-only, never shipped) | round-323 -- the part13 SAME-VERSION re-ship for v1.2.240 (the |
| `scratch/scripts/build_zip_324.py` | py | 14,184 | tooling/env | dev-only | keep (dev-only, never shipped) | round-324 -- the part13 SAME-VERSION re-ship for v1.2.240 (the |
| `scratch/scripts/build_zip_325.py` | py | 14,342 | tooling/env | dev-only | keep (dev-only, never shipped) | round-325 -- the part13 SAME-VERSION re-ship for v1.2.240 (the |
| `scratch/scripts/build_zip_329.py` | py | 9,284 | tooling/env | dev-only | keep (dev-only, never shipped) | round-329 -- the part14 SAME-VERSION re-ship for v1.2.240 (the |
| `scratch/scripts/build_zip_364.py` | py | 9,193 | tooling/env | dev-only | keep (dev-only, never shipped) | round-364 (the 156th recorded run) -- the v1.2.241 NEW-VERSION ship |
| `scratch/scripts/build_zip_365.py` | py | 10,246 | tooling/env | dev-only | keep (dev-only, never shipped) | round-365 (the 157th recorded run, the part18 campaign, trace |
| `scratch/scripts/build_zip_367.py` | py | 11,631 | tooling/env | dev-only | keep (dev-only, never shipped) | round-367 (the 159th recorded run, the part18 campaign, trace |
| `scratch/scripts/build_zip_371.py` | py | 13,443 | tooling/env | dev-only | keep (dev-only, never shipped) | round-371 (the 163rd recorded run, the owner-directed release cycle, |
| `scratch/scripts/build_zip_373.py` | py | 15,026 | tooling/env | dev-only | keep (dev-only, never shipped) | round-373 (the 166th recorded run, MASTER_PROMPT part21, trace |
| `scratch/scripts/build_zip_375.py` | py | 16,114 | tooling/env | dev-only | keep (dev-only, never shipped) | round-375 (the 168th recorded run, the WORKFLOW_ENHANCEMENT_ROADMAP |
| `scratch/scripts/build_zip_376.py` | py | 16,711 | tooling/env | dev-only | keep (dev-only, never shipped) | round-376 (the 169th recorded run, the WORKFLOW_ENHANCEMENT_ROADMAP |
| `scratch/scripts/build_zip_377.py` | py | 17,096 | tooling/env | dev-only | keep (dev-only, never shipped) | round-377 (the 170th recorded run, the WORKFLOW_ENHANCEMENT_ROADMAP |
| `scratch/scripts/build_zip_378.py` | py | 17,281 | tooling/env | dev-only | keep (dev-only, never shipped) | round-378 (the 171st recorded run, the WORKFLOW_ENHANCEMENT_ROADMAP |
| `scratch/scripts/build_zip_379.py` | py | 17,679 | tooling/env | dev-only | keep (dev-only, never shipped) | round-378 (the 171st recorded run, the WORKFLOW_ENHANCEMENT_ROADMAP |
| `scratch/scripts/build_zip_384.py` | py | 19,645 | tooling/env | dev-only | keep (dev-only, never shipped) | round-384 (the 177th recorded run, the WORKFLOW_ENHANCEMENT_ROADMAP |
| `scratch/scripts/build_zip_385.py` | py | 20,654 | tooling/env | dev-only | keep (dev-only, never shipped) | round-385 (the 178th recorded run, the WORKFLOW_ENHANCEMENT_ROADMAP |
| `scratch/scripts/build_zip_387.py` | py | 21,890 | tooling/env | dev-only | keep (dev-only, never shipped) | round-387 (the 180th recorded run, the WORKFLOW_ENHANCEMENT_ROADMAP |
| `scratch/scripts/build_zip_388.py` | py | 22,762 | tooling/env | dev-only | keep (dev-only, never shipped) | round-388 (the 181st recorded run, the WORKFLOW_ENHANCEMENT_ROADMAP |
| `scratch/scripts/build_zip_391.py` | py | 24,357 | tooling/env | dev-only | keep (dev-only, never shipped) | round-391 (the 184th recorded run, the WORKFLOW_ENHANCEMENT_ROADMAP |
| `scratch/scripts/build_zip_395.py` | py | 24,354 | tooling/env | dev-only | keep (dev-only, never shipped) | round-395 (the 184th recorded run, the WORKFLOW_ENHANCEMENT_ROADMAP |
| `scratch/scripts/build_zip_399.py` | py | 24,547 | tooling/env | dev-only | keep (dev-only, never shipped) | round-399 (the 192nd recorded run, the MASTER_PROMPT part22 continuation) |
| `scratch/scripts/build_zip_r400.py` | py | 24,761 | tooling/env | dev-only | keep (dev-only, never shipped) | round-400 (the 193rd recorded run, the MASTER_PROMPT part22 continuation) |
| `scratch/scripts/build_zip_r404.py` | py | 24,780 | tooling/env | dev-only | keep (dev-only, never shipped) | round-404 (the 197th recorded run, the MASTER_PROMPT part23 Stage-C completion) |
| `scratch/scripts/build_zip_r405.py` | py | 25,190 | tooling/env | dev-only | keep (dev-only, never shipped) | round-405 close-out -- the v1.2.275 SAME-VERSION RE-SHIP (the lead |
| `scratch/scripts/bump_counter_r365.py` | py | 3,798 | tooling/env | dev-only | keep (dev-only, never shipped) | Bump the 100-runs counter 156 -> 157 (round 365, the part18 release |
| `scratch/scripts/census.py` | py | 2,514 | tooling/env | dev-only | keep (dev-only, never shipped) | scratch/scripts/census.py -- replicate toolkit-fs.ts's census walk exactly. |
| `scratch/scripts/census_r340.py` | py | 3,462 | tooling/env | dev-only | keep (dev-only, never shipped) | r340 offline census — an exact replica of src/lib/toolkit-fs.ts's walk() |
| `scratch/scripts/census_replica_371.py` | py | 3,186 | tooling/env | dev-only | keep (dev-only, never shipped) | r371 offline census replica — the exact /api/toolkit/tree?fresh=1 walk |
| `scratch/scripts/census_walk_303.py` | py | 2,452 | tooling/env | dev-only | keep (dev-only, never shipped) | Faithful Python replica of src/lib/toolkit-fs.ts walk() census with |
| `scratch/scripts/census_walk_309.py` | py | 3,028 | tooling/env | dev-only | keep (dev-only, never shipped) | Faithful Python replica of src/lib/toolkit-fs.ts walk() census with |
| `scratch/reports/changelog_228_draft.md` | md | 3,120 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/scripts/ci_verdict_r398.py` | py | 1,561 | tooling/env | dev-only | keep (dev-only, never shipped) | r398: report the live CI verdict for the r397-addendum push (ecf6df5d) |
| `scratch/scripts/collision_audit_part12.py` | py | 1,781 | tooling/env | dev-only | keep (dev-only, never shipped) | Collision audit before ff-only sync: compare every file in the working tree |
| `scratch/scripts/collision_audit_r301.py` | py | 3,957 | tooling/env | dev-only | keep (dev-only, never shipped) | Round-301 pre-ff-sync collision audit (the round-300 procedure). |
| `scratch/shell/console-supervisor.sh` | sh | 292 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/scripts/counter_correction_r366.py` | py | 2,064 | tooling/env | dev-only | keep (dev-only, never shipped) | r366 continuation: append the correction sentence to the counter's |
| `scratch/scripts/debug_roundtrip.py` | py | 2,005 | tooling/env | dev-only | keep (dev-only, never shipped) | Debug the cancellable-job roundtrip under Xvfb (round 205).""" |
| `scratch/scripts/debug_roundtrip2.py` | py | 2,252 | tooling/env | dev-only | keep (dev-only, never shipped) | Debug the cancellable-job roundtrip under Xvfb (round 205).""" |
| `scratch/scripts/dev_daemon.py` | py | 3,198 | tooling/env | dev-only | keep (dev-only, never shipped) | The round-258 lesson, codified: the dev server must be launched via |
| `scratch/scripts/dev_r303.py` | py | 1,110 | tooling/env | dev-only | keep (dev-only, never shipped) | round-303 browser-verification daemon v2: fd-clean double-fork.""" |
| `scratch/scripts/dev_r303b.py` | py | 498 | tooling/env | dev-only | keep (dev-only, never shipped) | round-303 vite daemon (the backend stands; vite needs the abs path).""" |
| `scratch/scripts/dev_r323.py` | py | 1,265 | tooling/env | dev-only | keep (dev-only, never shipped) | round-323 browser-E2E daemons: the fd-clean double-forked FastAPI |
| `scratch/scripts/dev_r324.py` | py | 1,230 | tooling/env | dev-only | keep (dev-only, never shipped) | r324 dev-server daemon — the double-fork shape of |
| `scratch/scripts/devserver_318.py` | py | 1,588 | tooling/env | dev-only | keep (dev-only, never shipped) | Double-fork the Next.js dev server (port 3000) so it survives the |
| `scratch/scripts/diag_r371.py` | py | 2,740 | tooling/env | dev-only | keep (dev-only, never shipped) | r371: diagnose the failed windows-release run — jobs, steps, log tail. |
| `scratch/scripts/dispatch_smoke_r365.py` | py | 1,436 | tooling/env | dev-only | keep (dev-only, never shipped) | Dispatch windows-install-smoke on the published v1.2.242 release |
| `scratch/images/e2e-r266-desktop.png` | png | 258,953 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/e2e-r266-mobile.png` | png | 131,872 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/e2e-r267-desktop.png` | png | 207,553 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/e2e-r267-mobile.png` | png | 612,007 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/e2e-r270-dark.png` | png | 68,162 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/e2e-r270-desktop.png` | png | 76,984 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/e2e-r270-mobile.png` | png | 61,784 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/e2e-r275c-desktop.png` | png | 193,772 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/e2e-r275c-mobile.png` | png | 131,758 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/e2e-r277-desktop.png` | png | 222,249 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/e2e-r277-mobile.png` | png | 132,012 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/e2e283-dl-page.png` | png | 81,315 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/e2e311_daemons.py` | py | 5,465 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 311 browser-E2E daemons (the r291 pattern, rewritten after the |
| `scratch/scripts/e2e_admet_314.py` | py | 4,285 | tooling/env | dev-only | keep (dev-only, never shipped) | round-314 browser E2E — the ADMET lane golden path over the REAL |
| `scratch/scripts/e2e_drugresponse_317.py` | py | 5,193 | tooling/env | dev-only | keep (dev-only, never shipped) | round-317 browser E2E — the Cancer Cell-Line Drug Response lane golden |
| `scratch/scripts/e2e_dta_315.py` | py | 4,959 | tooling/env | dev-only | keep (dev-only, never shipped) | round-315 browser E2E — the DTA lane golden path over the REAL |
| `scratch/scripts/e2e_multiobjective_321.py` | py | 5,505 | tooling/env | dev-only | keep (dev-only, never shipped) | round-321 browser E2E — the Multi-objective Optimization lane golden |
| `scratch/scripts/e2e_pgx_318.py` | py | 5,307 | tooling/env | dev-only | keep (dev-only, never shipped) | round-318 browser E2E — the Pharmacogenomics lane golden path over |
| `scratch/shell/e2e_r258.sh` | sh | 3,837 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/shell/e2e_r258b.sh` | sh | 3,859 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/shell/e2e_r258c.sh` | sh | 2,322 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/shell/e2e_r258d.sh` | sh | 4,031 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/scripts/e2e_repurposing_316.py` | py | 4,739 | tooling/env | dev-only | keep (dev-only, never shipped) | round-316 browser E2E — the Drug Repurposing lane golden path over |
| `scratch/images/e2e_round189_ml_tab.png` | png | 66,942 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/e2e_workflowbuilder_323.py` | py | 6,730 | tooling/env | dev-only | keep (dev-only, never shipped) | round-323 browser E2E — the §8 Workflow Builder lane golden path |
| `scratch/shell/ecc_check.sh` | sh | 2,674 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/misc/exit-shim.c` | c | 1,652 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/scripts/fix_file_modes_r354.py` | py | 1,853 | tooling/env | dev-only | keep (dev-only, never shipped) | R354 file-mode realignment drill (the 108-flag EXE001/EXE002 class). |
| `scratch/scripts/fix_logging_leak_249.py` | py | 2,479 | tooling/env | dev-only | keep (dev-only, never shipped) | round-249 -- convert the eight module-level ``logging.disable(CRITICAL)`` |
| `scratch/scripts/g5_preflight_r398.py` | py | 2,102 | tooling/env | dev-only | keep (dev-only, never shipped) | r398 G-5 pre-flight: verify every tracked file under scratch/ml-codes-extract |
| `scratch/github_links_registry/build_body.py` | py | 33,265 | tooling/env | dev-only | keep (dev-only, never shipped) | Build the body PDF for 'The GitHub Link Registry' (Report route, ReportLab). |
| `scratch/github_links_registry/cover.html` | html | 3,759 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/github_links_registry/merge.py` | py | 1,029 | tooling/env | dev-only | keep (dev-only, never shipped) | Merge cover + body into the final registry PDF (normalize to A4).""" |
| `scratch/images/gp-desktop-r264.png` | png | 209,690 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/gp-mobile-r264.png` | png | 132,309 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/gp-r102-mobile.png` | png | 44,374 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/gp-vip-trajectory-r102.png` | png | 116,095 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/isolate_chunk7_271.py` | py | 2,086 | tooling/env | dev-only | keep (dev-only, never shipped) | round-271 -- isolate the chunk-7 OOM: run its 28 files as FOUR fresh |
| `scratch/logs/lint_r406.txt` | txt | 296 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/lint_r406b.txt` | txt | 0 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/reports/master_prompt_audit.md` | md | 7,957 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/master_prompt_full.txt` | txt | 41,031 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/master_prompt_part11_1.txt` | txt | 110,607 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/master_prompt_part11_2.txt` | txt | 12,019 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/master_prompt_part13.txt` | txt | 31,374 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/mp_text.txt` | txt | 41,992 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/nbreview/fak_ml_cells.txt` | txt | 28,824 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/nbreview/xxx_cells.txt` | txt | 80,559 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/scripts/nm_reader.py` | py | 2,664 | tooling/env | dev-only | keep (dev-only, never shipped) | round-277 -- the node_modules READER. The box's diskguard spares |
| `scratch/scripts/node_modules_keeper.py` | py | 1,710 | tooling/env | dev-only | keep (dev-only, never shipped) | round-275 -- the node_modules keeper.  The sandbox's janitor wipes |
| `scratch/scripts/notebook_battery_r392.py` | py | 1,670 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 392 notebook battery (the r391 pattern): the 8 notebooks |
| `scratch/scripts/notebook_battery_r393.py` | py | 1,670 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 392 notebook battery (the r391 pattern): the 8 notebooks |
| `scratch/scripts/notebook_battery_r395.py` | py | 1,670 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 392 notebook battery (the r391 pattern): the 8 notebooks |
| `scratch/scripts/notebook_battery_r396.py` | py | 1,670 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 396 notebook battery (the r395 pattern): the 8 notebooks |
| `scratch/scripts/notebook_battery_r397.py` | py | 1,670 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 397 notebook battery (the r395 pattern): the 8 notebooks |
| `scratch/scripts/notebook_battery_r399.py` | py | 1,670 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 399 notebook battery (the r395 pattern): the 8 notebooks |
| `scratch/scripts/notebook_battery_r400.py` | py | 1,670 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 400 notebook battery (the r399 pattern): the 8 notebooks |
| `scratch/scripts/notebook_cells_verification.py` | py | 4,461 | tooling/env | dev-only | keep (dev-only, never shipped) | Verification script — mirrors examples/pharmaml_walkthrough.ipynb code cells exactly.""" |
| `scratch/probes/o-MLPage.tsx` | tsx | 161,683 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/scripts/o-arch.py` | py | 15,404 | tooling/env | dev-only | keep (dev-only, never shipped) | Round-304 (part12 Phase-3) — the architecture-hygiene guard. |
| `scratch/reports/o-cl.md` | md | 822,058 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/o-client.ts` | ts | 49,403 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/reports/o-f.md` | md | 32,871 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/reports/o-ps.md` | md | 16,182 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/scripts/o-ri.py` | py | 1,699 | tooling/env | dev-only | keep (dev-only, never shipped) | Route aggregation — organised by domain (part10 §9.1). |
| `scratch/scripts/offsite_rebuild_r391.py` | py | 3,194 | tooling/env | dev-only | keep (dev-only, never shipped) | R391 offsite rebuild (fifth rollback drill), v3: per-path add-commit lookup. |
| `scratch/scripts/offsite_rebuild_r406.py` | py | 4,406 | tooling/env | dev-only | keep (dev-only, never shipped) | R406 offsite rebuild, v4 (corrected): final-content blobs, no A-filter gaps. |
| `scratch/shell/oneshot_prod_verify_r366.sh` | sh | 1,921 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/scripts/origin-test-ml-workspace.py` | py | 12,863 | tooling/env | dev-only | keep (dev-only, never shipped) | part11 §11.2, the ML workspace row — the drift guards. |
| `scratch/images/p12r305-desktop.png` | png | 131,981 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/p12r305-mobile.png` | png | 131,958 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/p13r307-desktop.png` | png | 723,873 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/p13r307-mobile.png` | png | 623,936 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/p13r309-desktop.png` | png | 195,530 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/p13r309-mobile.png` | png | 131,845 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/p13r322-phase6-desktop.png` | png | 134,273 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/p13r322-phase6-mobile.png` | png | 135,106 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/p13r322-recovery-desktop.png` | png | 193,894 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/p13r322-recovery-mobile.png` | png | 135,061 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/p14_r326_origin_probe.py` | py | 3,449 | tooling/env | dev-only | keep (dev-only, never shipped) | Part14 round-326 §18.5 reproduction — the Tauri/WebView2 <-> FastAPI |
| `scratch/logs/p14_r326_origin_probe.txt` | txt | 1,028 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r327_api_suite_run.txt` | txt | 5,607 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r327_collection_census.txt` | txt | 16,039 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r327_frontend_tsc_run.txt` | txt | 0 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r327_frontend_vitest_run.txt` | txt | 58 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r327_origin_probe_postfix.txt` | txt | 1,079 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r327_trusted_origins_run.txt` | txt | 1,204 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r327_venv_pins.txt` | txt | 159 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r328_api_suite_run.txt` | txt | 5,607 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r328_browser_verify.txt` | txt | 755 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r328_collection_census.txt` | txt | 16,009 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r328_frontend_npm_ci.txt` | txt | 143 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r328_frontend_tsc_run.txt` | txt | 108 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r328_frontend_vitest_run.txt` | txt | 1,607 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r328_mypy_run.txt` | txt | 43 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r328_pins.txt` | txt | 445 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r328_push_attempt.txt` | txt | 107 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r328_root_bun_install.txt` | txt | 2,099 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r328_root_bun_install2.txt` | txt | 2,100 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r328_root_bun_install3.txt` | txt | 2,100 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r328_ruff_run.txt` | txt | 19 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r328_trusted_origins_run.txt` | txt | 1,053 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r328_web_console_run.txt` | txt | 219 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_api_suite_run.txt` | txt | 5,614 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_collection_census.txt` | txt | 16,016 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_frontend_npm_ci.txt` | txt | 14 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_frontend_tsc_run.txt` | txt | 11 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_frontend_vitest_run.txt` | txt | 1,620 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_mypy_run.txt` | txt | 50 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_push_attempt.txt` | txt | 1,705 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_push_success.txt` | txt | 102 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_reship_run.txt` | txt | 928 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_root_bun_install.txt` | txt | 27 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_root_bun_install2.txt` | txt | 27 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_root_bun_install3.txt` | txt | 16 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_root_bun_install4.txt` | txt | 16 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_root_bun_install5.txt` | txt | 16 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_root_bun_install6.txt` | txt | 16 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_root_bun_install7.txt` | txt | 16 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_ruff_run.txt` | txt | 26 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_token_analysis.txt` | txt | 1,705 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_trusted_origins_run.txt` | txt | 1,060 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_web_console_run.txt` | txt | 259 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r329_zip_ritual.txt` | txt | 285 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r330_api_suite_run.txt` | txt | 5,614 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r330_browser_e2e.txt` | txt | 29,345 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r330_console_restore.txt` | txt | 614 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r330_frontend_npm_ci.txt` | txt | 153 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r330_frontend_tsc_run.txt` | txt | 11 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r330_frontend_vitest_run.txt` | txt | 1,620 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r330_push_result.txt` | txt | 90 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r330_root_bun_install.txt` | txt | 2,114 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r330_root_bun_install2.txt` | txt | 2,115 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r330_root_bun_install3.txt` | txt | 2,115 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r330_trusted_origins_run.txt` | txt | 1,060 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r331_api_suite_run.txt` | txt | 5,811 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r331_api_suite_run2.txt` | txt | 5,614 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r331_browser_e2e.txt` | txt | 19,984 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r331_collection_census.txt` | txt | 708,334 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r331_console_restore.txt` | txt | 183 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r331_failed_test_rerun.txt` | txt | 1,162 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r331_frontend_npm_ci.txt` | txt | 153 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r331_frontend_tsc_run.txt` | txt | 11 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r331_frontend_vitest_run.txt` | txt | 2,061 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r331_mypy_run.txt` | txt | 55 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r331_root_bun_install.txt` | txt | 2,115 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r331_ruff_run.txt` | txt | 9,417 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r331_ruff_run2.txt` | txt | 31 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r331_trusted_origins_run.txt` | txt | 1,060 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r331_venv_repair.txt` | txt | 7,493 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r332_browser_e2e.txt` | txt | 2,231 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r332_ci_verdict.txt` | txt | 345 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r332_console_restore.txt` | txt | 829 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r332_root_bun_install.txt` | txt | 2,099 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r332_root_bun_install2.txt` | txt | 2,100 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r332_root_bun_install3.txt` | txt | 2,100 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r332_root_bun_install4.txt` | txt | 2,100 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r332_root_bun_install5.txt` | txt | 2,100 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r332_root_bun_install6.txt` | txt | 2,100 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r332_trusted_origins_run.txt` | txt | 1,060 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_SHA256SUMS.txt` | txt | 368 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_browser_e2e.txt` | txt | 2,138 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_build_fail_log.txt` | txt | 170,641 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_ci_verdict.txt` | txt | 151 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_ci_verdict2.txt` | txt | 236 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_console_restore.txt` | txt | 335 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_docs_consistency_final.txt` | txt | 99 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_final_docs.txt` | txt | 7 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_fix_verification.txt` | txt | 105 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_freeze_standalone.txt` | txt | 818 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_post_recovery_gates.txt` | txt | 1,060 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_root_bun_install.txt` | txt | 113 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_root_bun_install2.txt` | txt | 97 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_tag_push.txt` | txt | 98 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_trusted_origins_run.txt` | txt | 1,060 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_unit_gate_run.txt` | txt | 28,606 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_unit_gate_run2.txt` | txt | 0 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_unit_gate_run3.txt` | txt | 14,203 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r333_venv_repair.txt` | txt | 3,376 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r334_frontend_fail_log.txt` | txt | 41,575 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r336_release_poll.txt` | txt | 604 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r336_smoke_fail2_log.txt` | txt | 38,157 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r336_smoke_fail3_log.txt` | txt | 43,811 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r336_smoke_fail4_log.txt` | txt | 61,129 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r336_smoke_fail5_log.txt` | txt | 88,575 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r336_smoke_fail6_log.txt` | txt | 89,799 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r336_smoke_fail7_log.txt` | txt | 104,309 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r336_smoke_fail8_log.txt` | txt | 107,890 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r336_smoke_fail_log.txt` | txt | 29,059 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p14_r336_smoke_green_log.txt` | txt | 113,124 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r342_api_suite.txt` | txt | 5,683 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/scripts/p15_r342_backend_perf.py` | py | 4,439 | tooling/env | dev-only | keep (dev-only, never shipped) | r342 (part15 roadmap #4) — the backend performance lanes, sandbox venv. |
| `scratch/logs/p15_r342_backend_perf.txt` | txt | 2,127 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r342_census.txt` | txt | 16,092 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r342_consistency.txt` | txt | 80 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r342_frontend_services.txt` | txt | 80 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r342_mypy.txt` | txt | 349 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r342_portable_scripts.txt` | txt | 1,064 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r342_quick_chunk.txt` | txt | 209 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r342_root_lint.txt` | txt | 11 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r342_ruff.txt` | txt | 6,530 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r342_ruff2.txt` | txt | 4,158 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r342_ruff3.txt` | txt | 19 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r342_supply_chain.txt` | txt | 129 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r342_trusted_origins.txt` | txt | 1,072 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r342_zip_size.txt` | txt | 95 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r343_collection.txt` | txt | 89 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r343_consistency.txt` | txt | 87 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r343_consistency_pre.txt` | txt | 87 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r343_frontend_services.txt` | txt | 87 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r343_mypy.txt` | txt | 204 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r343_quick_chunk.txt` | txt | 209 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r343_root_lint.txt` | txt | 11 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r343_ruff.txt` | txt | 31 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r343_supply_chain.txt` | txt | 87 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r343_tsc.txt` | txt | 11 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r343_vitest.txt` | txt | 142 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r343_walk_pins.txt` | txt | 630 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/logs/p15_r343_walkdiff.txt` | txt | 40 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/scripts/pat_recover_222.py` | py | 1,703 | tooling/env | dev-only | keep (dev-only, never shipped) | PAT recovery from upload/MASTER_PROMPT.pdf -- pdftotext backend. |
| `scratch/scripts/pat_recover_part12.py` | py | 2,288 | tooling/env | dev-only | keep (dev-only, never shipped) | Part12 session recovery: PAT from upload/MASTER_PROMPT.pdf -> ~/.github_token |
| `scratch/scripts/pat_recover_r319.py` | py | 3,693 | tooling/env | dev-only | keep (dev-only, never shipped) | R319 PAT recovery (twelfth rollback): upload/MASTER_PROMPT.pdf is gone, |
| `scratch/scripts/pat_recover_r320.py` | py | 5,074 | tooling/env | dev-only | keep (dev-only, never shipped) | R320 PAT recovery (the 04:30 2h-sync housekeeping firing). |
| `scratch/scripts/pat_recover_r349.py` | py | 4,941 | tooling/env | dev-only | keep (dev-only, never shipped) | R349 PAT recovery (the tenth-rollback recovery drill). |
| `scratch/scripts/pat_recover_r352.py` | py | 4,943 | tooling/env | dev-only | keep (dev-only, never shipped) | R352 PAT recovery (the twelfth-rollback recovery drill). |
| `scratch/scripts/pat_recover_r365.py` | py | 5,443 | tooling/env | dev-only | keep (dev-only, never shipped) | R365 PAT recovery (the eighteenth-rollback recovery drill). |
| `scratch/scripts/pat_recover_r68.py` | py | 2,193 | tooling/env | dev-only | keep (dev-only, never shipped) | Round-68 PAT recovery (rollback-safe): pdftotext -layout backend. |
| `scratch/scripts/pat_validate_311.py` | py | 2,441 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 311 PAT validation: re-derive the 93-char splice candidates from |
| `scratch/pdf-extract/GitHub_Links_Registry.txt` | txt | 21,236 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/pdf-extract/Prompt_Registry.txt` | txt | 26,158 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/pdf-extract/collisions.txt` | txt | 687 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/pg51/dark_chem2.png` | png | 17,159 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/pg51/dark_chemistry.png` | png | 17,747 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/pg51/dark_pk2.png` | png | 15,635 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/pg51/driver.py` | py | 4,590 | tooling/env | dev-only | keep (dev-only, never shipped) | 100x-51 live driver: session round-trip + dark theme under Xvfb.""" |
| `scratch/pg51/e2e_download.png` | png | 126,406 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/pg51~/playground-session.json` | json | 2,997 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/pg51/light_chem2.png` | png | 16,993 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/pg51/light_home.png` | png | 30,708 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/pg51/probe_maps.py` | py | 1,945 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/pg51/probe_style.py` | py | 934 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/pg51/selftest_clean.py` | py | 744 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/pg51/shoot.py` | py | 878 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/pg51/shoot2.py` | py | 952 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/scripts/pins_314.py` | py | 3,304 | tooling/env | dev-only | keep (dev-only, never shipped) | round-314 pins pair -- the terminal three-way render evidence |
| `scratch/scripts/pins_315.py` | py | 4,047 | tooling/env | dev-only | keep (dev-only, never shipped) | round-315 pins pair -- the terminal three-way render evidence |
| `scratch/scripts/pins_316.py` | py | 3,304 | tooling/env | dev-only | keep (dev-only, never shipped) | round-316 pins pair -- the terminal three-way render evidence |
| `scratch/scripts/pins_317.py` | py | 3,304 | tooling/env | dev-only | keep (dev-only, never shipped) | round-317 pins pair -- the terminal three-way render evidence |
| `scratch/scripts/pins_321.py` | py | 2,931 | tooling/env | dev-only | keep (dev-only, never shipped) | round-321 pins pair — the web console page render at the terminal |
| `scratch/scripts/pins_r323.py` | py | 2,555 | tooling/env | dev-only | keep (dev-only, never shipped) | round-323 pins pair — the web-app page render at the trued fixed |
| `scratch/scripts/pins_r325.py` | py | 2,851 | tooling/env | dev-only | keep (dev-only, never shipped) | round-325 pins pair — the web-app page render at the trued fixed |
| `scratch/scripts/poll_r371.py` | py | 3,053 | tooling/env | dev-only | keep (dev-only, never shipped) | r371 close-out poller: watch the tag-triggered workflows and the |
| `scratch/scripts/prereset_315.py` | py | 2,402 | tooling/env | dev-only | keep (dev-only, never shipped) | r315 pre-reset safety check: compare every origin/main tree file against |
| `scratch/probes/probe_ad_parity_118.ts` | ts | 4,070 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_batch_parity_112.ts` | ts | 7,223 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_card_directory_129.ts` | ts | 5,212 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_const_154.ts` | ts | 342 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_corr_adversarial_154.ts` | ts | 1,129 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/scripts/probe_kill_between.py` | py | 3,236 | tooling/env | dev-only | keep (dev-only, never shipped) | Probe v5: exact pytest shape outside pytest. |
| `scratch/probes/probe_lc_parity_125.ts` | ts | 2,575 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_mad_parity_124.ts` | ts | 2,568 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/scripts/probe_mlb_scroll_235.py` | py | 1,513 | tooling/env | dev-only | keep (dev-only, never shipped) | Round-235 probe: which ML Workbench tabs overflow vertically at the |
| `scratch/scripts/probe_pkpd_20b.py` | py | 3,377 | tooling/env | dev-only | keep (dev-only, never shipped) | Cross-validation probe for the PK/PD Explorer frontend (Task 100x-20-b). |
| `scratch/probes/probe_rung_fold_117.ts` | ts | 9,500 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_session_report_127.ts` | ts | 4,132 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_session_report_131.ts` | ts | 6,164 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_session_report_132.ts` | ts | 6,244 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_session_report_133.ts` | ts | 5,901 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_session_report_134.ts` | ts | 4,333 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_session_report_136.ts` | ts | 6,947 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_session_report_137.ts` | ts | 4,530 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_session_report_138.ts` | ts | 5,512 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_session_report_139.ts` | ts | 5,743 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_session_report_140.ts` | ts | 5,393 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_session_report_r30a.ts` | ts | 7,245 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/probe_units_parity_123.ts` | ts | 2,071 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/prompt_registry/body.pdf` | pdf | 98,880 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/prompt_registry/build_body.py` | py | 42,607 | tooling/env | dev-only | keep (dev-only, never shipped) | Build the body PDF for 'The Prompt Registry' (Report route, ReportLab). |
| `scratch/prompt_registry/cover.html` | html | 3,788 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/prompt_registry/cover.pdf` | pdf | 77,030 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/prompt_registry/merge.py` | py | 1,038 | tooling/env | dev-only | keep (dev-only, never shipped) | Merge cover + body into the final Prompt Registry PDF (strict A4 normalize).""" |
| `scratch/reports/qa_section_r365.md` | md | 6,024 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/reports/qa_section_r366.md` | md | 6,826 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/images/r257-saltbridge-desktop.png` | png | 121,292 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r257-saltbridge-mobile.png` | png | 63,244 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r258-cv-desktop.png` | png | 92,022 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r258-cv-mobile.png` | png | 61,073 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r262-verify-desktop.png` | png | 219,479 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r263-verify-desktop.png` | png | 194,463 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r263-verify-mobile.png` | png | 132,045 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r278-desktop.png` | png | 220,867 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r278-mobile-bottom.png` | png | 80,649 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r278-mobile.png` | png | 130,427 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r279-desktop.png` | png | 215,671 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r298-web-desktop.png` | png | 204,264 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r298-web-footer.png` | png | 154,333 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r298-web-mobile.png` | png | 133,687 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r301-web-final-verify.png` | png | 115,729 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/r307_chunk2_decode.py` | py | 3,101 | tooling/env | dev-only | keep (dev-only, never shipped) | round-307 -- the chunk-2 OOM decode (the r275/r304 drill). |
| `scratch/scripts/r307_chunks12.py` | py | 2,999 | tooling/env | dev-only | keep (dev-only, never shipped) | round-307 -- the fresh chunk-1/chunk-2 legs of the ten-chunk gate. |
| `scratch/images/r320-pins-desktop.png` | png | 221,542 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r320-pins-mobile.png` | png | 131,446 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r337-web-verify.png` | png | 84,636 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r337-wip/playground.py` | py | 1,345,918 | tooling/env | dev-only | keep (dev-only, never shipped) | PharmaML Playground -- the whole toolkit behind one window. |
| `scratch/r337-wip/test_playground.py` | py | 691,549 | tooling/env | dev-only | keep (dev-only, never shipped) | Tests for playground.py -- the toolkit's single-file graphical front end. |
| `scratch/images/r338-web-verify.png` | png | 84,752 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r339-web-verify.png` | png | 193,422 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r340-mobile-verify.png` | png | 133,879 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r340-web-verify.png` | png | 744,671 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r341-mobile-verify.png` | png | 626,913 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r341-web-verify.png` | png | 723,305 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r342-mobile-verify.png` | png | 629,229 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r342-web-verify.png` | png | 725,365 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r343-mobile-verify.png` | png | 628,131 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r343-web-verify.png` | png | 743,266 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r344-mobile-verify.png` | png | 627,846 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r344-web-verify.png` | png | 726,857 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r345-mobile-verify.png` | png | 628,491 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r345-web-verify.png` | png | 744,486 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r346-mobile-verify.png` | png | 627,715 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r346-web-verify.png` | png | 725,903 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r348-mobile-verify.png` | png | 597,012 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r348-web-verify.png` | png | 702,810 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/r348_verify.py` | py | 3,905 | tooling/env | dev-only | keep (dev-only, never shipped) | r348 browser verification pass — the resource-monitor round's web |
| `scratch/images/r349-mobile-verify.png` | png | 597,075 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r349-web-verify.png` | png | 703,472 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/r349_verify.py` | py | 3,911 | tooling/env | dev-only | keep (dev-only, never shipped) | r349 browser verification pass — the experiment-tracking round's web |
| `scratch/images/r350-mobile-verify.png` | png | 626,735 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r350-web-verify.png` | png | 723,545 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r351-mobile-verify.png` | png | 630,441 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r351-web-verify.png` | png | 727,285 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r352-mobile-verify.png` | png | 597,578 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r352-web-verify.png` | png | 130,383 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/r352_verify.py` | py | 4,509 | tooling/env | dev-only | keep (dev-only, never shipped) | r352 browser verification pass — the diagnostics/recovery round's web |
| `scratch/images/r353-mobile-verify.png` | png | 597,439 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r353-web-verify.png` | png | 130,093 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/r353_verify.py` | py | 4,501 | tooling/env | dev-only | keep (dev-only, never shipped) | r353 browser verification pass — the grid-box round's web evidence |
| `scratch/images/r354-mobile-verify.png` | png | 597,412 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r354-web-verify.png` | png | 130,060 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/r354_verify.py` | py | 4,501 | tooling/env | dev-only | keep (dev-only, never shipped) | r353 browser verification pass — the grid-box round's web evidence |
| `scratch/images/r356-mobile-verify.png` | png | 597,432 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r356-web-verify.png` | png | 130,140 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/r356_verify.py` | py | 4,508 | tooling/env | dev-only | keep (dev-only, never shipped) | r356 browser verification pass -- the part17 opening round's web |
| `scratch/images/r357-mobile-verify.png` | png | 597,257 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r357-web-verify.png` | png | 130,274 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/r357_verify.py` | py | 4,509 | tooling/env | dev-only | keep (dev-only, never shipped) | r357 browser verification pass -- the part17 first P1 round's web |
| `scratch/images/r358-mobile-verify.png` | png | 597,684 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r358-web-verify.png` | png | 130,251 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/r358_verify.py` | py | 4,503 | tooling/env | dev-only | keep (dev-only, never shipped) | r358 browser verification pass -- the part17 M1 round's web |
| `scratch/images/r359-mobile-verify.png` | png | 597,383 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r359-web-verify.png` | png | 130,262 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/r359_verify.py` | py | 4,474 | tooling/env | dev-only | keep (dev-only, never shipped) | r359 browser verification pass -- the part17 R1 round's web |
| `scratch/images/r368-console-mobile.png` | png | 61,340 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r368-console-playground.png` | png | 81,634 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r369-mobile-verify.png` | png | 134,637 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r369-web-verify.png` | png | 191,199 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r371-mobile-verify.png` | png | 4,530 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r371-web-verify.png` | png | 5,232 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r375-mobile-verify.png` | png | 135,994 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/r375-web-verify.png` | png | 746,838 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/r389_ledger.py` | py | 11,719 | tooling/env | dev-only | keep (dev-only, never shipped) | R389 ledger: append the worklog entry + bump the 100-runs counter. |
| `scratch/scripts/r390_ledger.py` | py | 14,885 | tooling/env | dev-only | keep (dev-only, never shipped) | R390 ledger: append the worklog entry + bump the 100-runs counter. |
| `scratch/scripts/r391_ledger.py` | py | 15,123 | tooling/env | dev-only | keep (dev-only, never shipped) | R391 ledger: append the worklog entry + bump the 100-runs counter. |
| `scratch/scripts/r399_preflight_batch2.py` | py | 6,484 | tooling/env | dev-only | keep (dev-only, never shipped) | r399 G-5 batch-2 pre-flight: the scratch/r315-wip WIP snapshot removal. |
| `scratch/scripts/r400_preflight_batch3.py` | py | 3,101 | tooling/env | dev-only | keep (dev-only, never shipped) | round-400 part22 Stage D batch-3 preflight -- the evidence screenshot |
| `scratch/r405-svg/dir3.png` | png | 62,252 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/full.png` | png | 150,319 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/full1.png` | png | 3,102,093 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/half.png` | png | 1,176,521 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/header_band.png` | png | 107,646 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/hero_card.png` | png | 361,788 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/logo_preview.png` | png | 28,659 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/mark_72.png` | png | 12,436 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/mark_zoom.png` | png | 3,584 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/nav_dark.png` | png | 90,031 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/nav_mark.png` | png | 160,102 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/new_icon_preview.png` | png | 10,921 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/new_icon_preview2.png` | png | 13,023 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/q1.png` | png | 66,763 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/q2.png` | png | 32,199 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/q3.png` | png | 25,917 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/q4.png` | png | 25,318 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/sysindex.png` | png | 145,727 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/tl_a.png` | png | 109,558 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/tl_bot.png` | png | 59,613 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/tl_top.png` | png | 114,457 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/r405-svg/topleft.png` | png | 367,727 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/reconcile_r273.py` | py | 2,633 | tooling/env | dev-only | keep (dev-only, never shipped) | r273 untracked/modified reconcile vs origin/main (rollback recovery). |
| `scratch/scripts/reexec_daemon_371.py` | py | 1,006 | tooling/env | dev-only | keep (dev-only, never shipped) | Double-fork launcher for the r371 notebook re-execution. |
| `scratch/scripts/reexec_daemon_373.py` | py | 1,006 | tooling/env | dev-only | keep (dev-only, never shipped) | Double-fork launcher for the r373 notebook re-execution. |
| `scratch/scripts/reexec_notebooks_257.py` | py | 4,416 | tooling/env | dev-only | keep (dev-only, never shipped) | round-257 -- the notebook re-executor (the round-209 scrubber contract, |
| `scratch/scripts/reexec_notebooks_299_cont.py` | py | 3,402 | tooling/env | dev-only | keep (dev-only, never shipped) | round-299 continuation -- the reexec driver for the seven notebooks |
| `scratch/scripts/reexec_notebooks_388.py` | py | 4,870 | tooling/env | dev-only | keep (dev-only, never shipped) | round-388 -- the notebook re-executor at v1.2.259 (the r257 |
| `scratch/scripts/reexec_walkthrough_only_299.py` | py | 3,441 | tooling/env | dev-only | keep (dev-only, never shipped) | round-299 continuation -- the reexec driver for the seven notebooks |
| `scratch/scripts/release_poll_r365.py` | py | 2,083 | tooling/env | dev-only | keep (dev-only, never shipped) | r365 continuation: poll the third Windows Release build (run 45856387513), |
| `scratch/scripts/render_verify_r366.py` | py | 6,058 | tooling/env | dev-only | keep (dev-only, never shipped) | r366 render-verification in ONE shot: fetch SSR HTML, verify the |
| `scratch/scripts/renumber_qa_r365.py` | py | 1,957 | tooling/env | dev-only | keep (dev-only, never shipped) | Insert the r365 continuation section as the new section 1 of |
| `scratch/scripts/renumber_qa_r366.py` | py | 2,063 | tooling/env | dev-only | keep (dev-only, never shipped) | Insert the r366 verification-pass section as the new section 1 of |
| `scratch/scripts/renumber_qa_r367.py` | py | 8,985 | tooling/env | dev-only | keep (dev-only, never shipped) | r367 QA-section insert + the cascade renumber (the r366 precedent). |
| `scratch/scripts/rerun_chunks_3456_304.py` | py | 2,687 | tooling/env | dev-only | keep (dev-only, never shipped) | r304 gate follow-up: chunks 3-6 of the ten-chunk gate lost their log |
| `scratch/scripts/rerun_chunks_56_304_daemon.py` | py | 2,628 | tooling/env | dev-only | keep (dev-only, never shipped) | r304: chunks 5-6 re-run, daemonized (double fork) because chunk-5's |
| `scratch/reports/round189_state_after_rollback.md` | md | 4,561 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/images/round206-e2e-download.png` | png | 61,571 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/scripts/run39_log_r365.py` | py | 1,481 | tooling/env | dev-only | keep (dev-only, never shipped) | Fetch the failing job log for run 45856387513 and show step 20's failure region. |
| `scratch/scripts/run39_steps_r365.py` | py | 976 | tooling/env | dev-only | keep (dev-only, never shipped) | Inspect jobs/steps of Windows Release run 45864554708 (token never printed).""" |
| `scratch/scripts/run_suite_chunks_249.py` | py | 2,784 | tooling/env | dev-only | keep (dev-only, never shipped) | round-249 -- the nine-chunk gate runner (reconstruction of the lost |
| `scratch/scripts/run_suite_chunks_263.py` | py | 3,414 | tooling/env | dev-only | keep (dev-only, never shipped) | round-263 -- the TEN-chunk gate runner (reconstruction of the lost |
| `scratch/scripts/run_suite_chunks_271_rerun.py` | py | 3,088 | tooling/env | dev-only | keep (dev-only, never shipped) | round-271 -- the failed-chunk re-run (the r263 gate at 22:09 ended |
| `scratch/scripts/run_suite_chunks_272.py` | py | 4,602 | tooling/env | dev-only | keep (dev-only, never shipped) | round-272 -- the TEN-chunk gate runner (the r263 recipe verbatim) |
| `scratch/scripts/run_suite_chunks_272_cont.py` | py | 3,184 | tooling/env | dev-only | keep (dev-only, never shipped) | round-272 -- the gate CONTINUATION (the sibling r272 runner died |
| `scratch/scripts/run_suite_chunks_272_fix.py` | py | 2,634 | tooling/env | dev-only | keep (dev-only, never shipped) | round-272 -- the chunk-6 diagnosis re-run + the chunk-7 sub-batch |
| `scratch/scripts/run_suite_chunks_273.py` | py | 4,603 | tooling/env | dev-only | keep (dev-only, never shipped) | round-273 -- the TEN-chunk gate runner (the r272 recipe verbatim, |
| `scratch/scripts/run_suite_chunks_275.py` | py | 4,385 | tooling/env | dev-only | keep (dev-only, never shipped) | round-275 -- the TEN-chunk gate runner (the r273 recipe verbatim: |
| `scratch/scripts/run_suite_chunks_275_cont.py` | py | 4,979 | tooling/env | dev-only | keep (dev-only, never shipped) | round-275 -- the gate CONTINUATION (the sibling r275 runner died |
| `scratch/scripts/run_suite_chunks_275_makeup.py` | py | 3,872 | tooling/env | dev-only | keep (dev-only, never shipped) | round-275 -- the chunk-4 MAKEUP leg.  chunk-4 went red at 403s on |
| `scratch/scripts/run_suite_chunks_277.py` | py | 4,837 | tooling/env | dev-only | keep (dev-only, never shipped) | round-277 -- the canonical chunked gate for the part10 row-four |
| `scratch/scripts/run_suite_chunks_278.py` | py | 4,848 | tooling/env | dev-only | keep (dev-only, never shipped) | round-278 -- the canonical chunked gate for the part11 Phase Eleven row |
| `scratch/scripts/run_suite_chunks_279.py` | py | 4,854 | tooling/env | dev-only | keep (dev-only, never shipped) | round-279 -- the canonical chunked gate for the part11 Phase Three foundation row |
| `scratch/scripts/run_suite_chunks_299_cont.py` | py | 5,213 | tooling/env | dev-only | keep (dev-only, never shipped) | round-299 continuation -- the r279 gate's second half. |
| `scratch/scripts/run_suite_chunks_300.py` | py | 6,215 | tooling/env | dev-only | keep (dev-only, never shipped) | round-300 (90th recorded run) -- the ten-chunk gate over the POST-MERGE |
| `scratch/scripts/run_suite_chunks_301.py` | py | 6,525 | tooling/env | dev-only | keep (dev-only, never shipped) | round-301 (91st recorded run) -- the ten-chunk gate over the POST-REPAIR |
| `scratch/scripts/run_suite_chunks_303.py` | py | 6,525 | tooling/env | dev-only | keep (dev-only, never shipped) | round-303 (93rd recorded run) -- the ten-chunk gate over the POST-REPAIR |
| `scratch/scripts/run_suite_chunks_304.py` | py | 6,412 | tooling/env | dev-only | keep (dev-only, never shipped) | round-304 (94th recorded run) -- the ten-chunk gate over the |
| `scratch/scripts/run_suite_chunks_325.py` | py | 5,958 | tooling/env | dev-only | keep (dev-only, never shipped) | round-325 (117th recorded run) -- the ten-chunk gate over the |
| `scratch/scripts/run_suite_chunks_348.py` | py | 5,685 | tooling/env | dev-only | keep (dev-only, never shipped) | round-348 (140th recorded run) -- the ten-chunk gate over the |
| `scratch/scripts/run_suite_chunks_349.py` | py | 5,696 | tooling/env | dev-only | keep (dev-only, never shipped) | round-349 (141st recorded run) -- the ten-chunk gate over the |
| `scratch/scripts/run_suite_chunks_350.py` | py | 5,698 | tooling/env | dev-only | keep (dev-only, never shipped) | round-350 (142nd recorded run) -- the ten-chunk gate over the |
| `scratch/scripts/run_suite_chunks_351.py` | py | 5,698 | tooling/env | dev-only | keep (dev-only, never shipped) | round-351 (143rd recorded run) -- the ten-chunk gate over the |
| `scratch/scripts/run_suite_chunks_352.py` | py | 5,793 | tooling/env | dev-only | keep (dev-only, never shipped) | round-352 (144th recorded run) -- the ten-chunk gate over the |
| `scratch/scripts/run_suite_chunks_352_resume.py` | py | 6,154 | tooling/env | dev-only | keep (dev-only, never shipped) | round-352 (144th recorded run) -- the ten-chunk gate over the |
| `scratch/scripts/run_suite_chunks_353.py` | py | 5,793 | tooling/env | dev-only | keep (dev-only, never shipped) | round-353 (145th recorded run) -- the ten-chunk gate over the |
| `scratch/scripts/run_suite_chunks_361.py` | py | 5,942 | tooling/env | dev-only | keep (dev-only, never shipped) | round-361 (the 153rd recorded run of job 533878) -- the ten-chunk |
| `scratch/scripts/run_suite_chunks_363.py` | py | 7,321 | tooling/env | dev-only | keep (dev-only, never shipped) | round-363 (the 155th recorded run of job 533878) -- the ten-chunk |
| `scratch/scripts/shoot110.py` | py | 1,024 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/scripts/smoke_steps_r365.py` | py | 800 | tooling/env | dev-only | keep (dev-only, never shipped) | Capture the install-smoke run 45869621772's step ladder (token masked).""" |
| `scratch/scripts/standalone_daemon.py` | py | 1,950 | tooling/env | dev-only | keep (dev-only, never shipped) | The standalone-server daemon: same double-fork pattern as |
| `scratch/scripts/start_dev_server.py` | py | 768 | tooling/env | dev-only | keep (dev-only, never shipped) | Double-fork daemonized `bun run dev` (the r263 suite-runner pattern -- |
| `scratch/scripts/stress_playground.py` | py | 10,549 | tooling/env | dev-only | keep (dev-only, never shipped) | scratch/scripts/stress_playground.py — the round-205 heavy-work verification. |
| `scratch/scripts/suite387_chunks.py` | py | 3,535 | tooling/env | dev-only | keep (dev-only, never shipped) | round-387 — the ten-chunk test gate over the seventh 3-item set. |
| `scratch/scripts/suite387b.py` | py | 3,537 | tooling/env | dev-only | keep (dev-only, never shipped) | round-387 — the ten-chunk test gate over the seventh 3-item set. |
| `scratch/scripts/suite_rerun_r400.py` | py | 1,877 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 400 gate RE-RUN (the three legs that carried pre-fix failures: |
| `scratch/scripts/suite_runner_r391.py` | py | 3,072 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 391 gate runner (the r289 double-fork pattern). |
| `scratch/scripts/suite_runner_r392.py` | py | 3,072 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 391 gate runner (the r289 double-fork pattern). |
| `scratch/scripts/suite_runner_r393.py` | py | 3,072 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 391 gate runner (the r289 double-fork pattern). |
| `scratch/scripts/suite_runner_r394.py` | py | 3,072 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 391 gate runner (the r289 double-fork pattern). |
| `scratch/scripts/suite_runner_r395.py` | py | 3,265 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 395 gate runner (the m-p glob CORRECTED: r394 ran the empty-glob accident — pytest collect |
| `scratch/scripts/suite_runner_r396.py` | py | 3,205 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 396 gate runner (the m-p glob CORRECTED: r394 ran the empty-glob accident — pytest collect |
| `scratch/scripts/suite_runner_r397.py` | py | 3,220 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 397 gate runner (the m-p glob CORRECTED: r394 ran the empty-glob accident — pytest collect |
| `scratch/scripts/suite_runner_r398.py` | py | 3,220 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 398 gate runner (the m-p glob CORRECTED: r394 ran the empty-glob accident — pytest collect |
| `scratch/scripts/suite_runner_r399.py` | py | 3,144 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 399 gate runner (the r398 leg set unchanged: the ten-chunk gate |
| `scratch/scripts/suite_runner_r400.py` | py | 3,144 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 400 gate runner (the r399 leg set unchanged: the ten-chunk gate |
| `scratch/scripts/suite_runner_r400_retry.py` | py | 2,590 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 400 gate RETRY runner -- re-runs exactly the three legs that |
| `scratch/scripts/suite_runner_r400_retry2.py` | py | 2,534 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 400 gate RETRY runner -- re-runs exactly the three legs that |
| `scratch/scripts/suite_runner_r405.py` | py | 3,144 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 405 gate runner (the r399 leg set unchanged: the ten-chunk gate |
| `scratch/scripts/suite_runner_r406.py` | py | 3,150 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 405 gate runner (the r399 leg set unchanged: the ten-chunk gate |
| `scratch/scripts/suite_rz_final_r400.py` | py | 1,226 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 400 FINAL r-z leg (the web-parity recycle class re-ride: the |
| `scratch/scripts/supervisor_daemon.py` | py | 2,157 | tooling/env | dev-only | keep (dev-only, never shipped) | Launch scratch/shell/console-supervisor.sh with the dev_daemon double-fork |
| `scratch/images/svg_board1.png` | png | 405,262 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/svg_board2.png` | png | 212,396 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/svg_brandrow.png` | png | 63,120 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/svg_header.png` | png | 49,899 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/svg_home.png` | png | 177,688 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/svg_home2.png` | png | 178,435 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/svg_icons.png` | png | 22,448 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/svg_map.png` | png | 123,652 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/shell/venv_repair.sh` | sh | 6,771 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/verify_acquisition_parity_114.ts` | ts | 2,766 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/verify_corr_parity_153.ts` | ts | 2,602 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/verify_corr_parity_154.ts` | ts | 3,682 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/verify_gp_parity.ts` | ts | 1,510 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/probes/verify_gpc_parity.ts` | ts | 1,873 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/scripts/verify_r320.py` | py | 4,801 | tooling/env | dev-only | keep (dev-only, never shipped) | R320 verify -- the 04:30 2h-sync housekeeping firing's evidence pass |
| `scratch/shell/verify_window_r400.sh` | sh | 1,893 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/data/vlm_boards.json` | json | 4,167 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/data/vlm_brand.json` | json | 2,144 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/data/vlm_header.json` | json | 1,678 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/data/vlm_home.json` | json | 3,004 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/data/vlm_home2.json` | json | 4,799 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/data/vlm_icons.json` | json | 2,381 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/data/vlm_logo.json` | json | 2,277 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/data/vlm_map.json` | json | 2,214 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/data/vlm_r405_home.json` | json | 2,295 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/data/vlm_r405_ml.json` | json | 2,906 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/data/vlm_r405_mobile.json` | json | 1,989 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scratch/scripts/walk_replica_r399.py` | py | 3,417 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 399: a Python replica of the web walk (src/lib/toolkit-fs.ts |
| `scratch/images/web_hero_109.png` | png | 222,530 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/web_stacking_109.png` | png | 106,482 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/web_voting_109.png` | png | 108,727 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scratch/images/web_voting_cls_109.png` | png | 102,296 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `screenshots/e2e_r272_mobile_390.png` | png | 58,913 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `screenshots/e2e_r272_responseai_desktop.png` | png | 96,471 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `screenshots/e2e_r273_dark.png` | png | 189,500 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `screenshots/e2e_r273_download.png` | png | 58,707 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `screenshots/e2e_r273_home_desktop.png` | png | 193,008 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `screenshots/e2e_r273_mobile_390.png` | png | 52,976 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `screenshots/e2e_r274_dark.png` | png | 57,750 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `screenshots/e2e_r274_download.png` | png | 61,433 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `screenshots/e2e_r274_home_desktop.png` | png | 196,604 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `screenshots/e2e_r274_mobile_390.png` | png | 54,995 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `screenshots/r265-desktop.png` | png | 139,859 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `screenshots/r265-mobile-390.png` | png | 52,180 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `screenshots/r310_desktop.png` | png | 192,919 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `screenshots/r310_mobile.png` | png | 134,065 | tooling/env | dev-only | keep (dev-only, never shipped) | image asset/evidence |
| `scripts/build_social_preview.py` | py | 6,838 | tooling/env | dev-only | keep (dev-only, never shipped) | Build the version-neutral GitHub social preview. |
| `scripts/census_tracked_r319.py` | py | 2,734 | tooling/env | dev-only | keep (dev-only, never shipped) | R319 housekeeping: census over the TRACKED tree only (git ls-files), |
| `scripts/census_walk_288.py` | py | 1,940 | tooling/env | dev-only | keep (dev-only, never shipped) | Faithful Python replica of src/lib/toolkit-fs.ts walk() census. |
| `scripts/census_worktree.py` | py | 3,194 | tooling/env | dev-only | keep (dev-only, never shipped) | Faithful Python replica of the web app's /api/toolkit/tree walk |
| `scripts/check_github_page.py` | py | 12,876 | tooling/env | dev-only | keep (dev-only, never shipped) | Validate the repository landing page and citation metadata without dependencies. |
| `scripts/chem_features_bridge.py` | py | 6,490 | tooling/env | dev-only | keep (dev-only, never shipped) | Stdin -> stdout JSON bridge for the Next.js ``/api/chem/features`` route. |
| `scripts/chunk1_list_r308.py` | py | 877 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 308: recompute chunk-1 exactly as scratch/scripts/run_suite_chunks_304.py |
| `scripts/copy-standalone.mjs` | mjs | 1,133 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scripts/counter_300.py` | py | 3,278 | tooling/env | dev-only | keep (dev-only, never shipped) | Advance the 100runs counter: 89 -> 90 (round 300, the 90th recorded |
| `scripts/docking_prep_bridge.py` | py | 7,271 | tooling/env | dev-only | keep (dev-only, never shipped) | Stdin -> stdout JSON bridge for the Next.js ``/api/docking/prep`` route. |
| `scripts/docking_rescore_bridge.py` | py | 7,443 | tooling/env | dev-only | keep (dev-only, never shipped) | Stdin -> stdout JSON bridge for the Next.js ``/api/docking/rescore`` route. |
| `scripts/drugresponse_bridge.py` | py | 19,730 | tooling/env | dev-only | keep (dev-only, never shipped) | Stdin -> stdout JSON bridge for the Next.js ``/api/ml/drugresponse`` route. |
| `scripts/extract_part12_redacted.py` | py | 1,437 | tooling/env | dev-only | keep (dev-only, never shipped) | Extract MASTER_PROMPT part12 text with token redaction. |
| `scripts/fetch_frontend_log_r334.py` | py | 1,378 | tooling/env | dev-only | keep (dev-only, never shipped) | Fetch the failing Studio frontend job log (redirect-safe: drop auth on redirect).""" |
| `scripts/ff_merge_collision_check.py` | py | 2,571 | tooling/env | dev-only | keep (dev-only, never shipped) | Check untracked working-tree files that origin/main also tracks. |
| `scripts/ff_sync_main.py` | py | 2,621 | tooling/env | dev-only | keep (dev-only, never shipped) | Complete the ff-only sync: remove untracked files that are byte-identical |
| `scripts/fix_worklog_order_r308.py` | py | 943 | tooling/env | dev-only | keep (dev-only, never shipped) | Move the misplaced Round 308 worklog block to EOF (after Round 307).""" |
| `scripts/full_tree_check_289.py` | py | 1,645 | tooling/env | dev-only | keep (dev-only, never shipped) | Comprehensive disk-vs-origin/main comparison for every file tracked in |
| `scripts/git_auth.sh` | sh | 807 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scripts/mcts_bridge.py` | py | 15,975 | tooling/env | dev-only | keep (dev-only, never shipped) | Stdin -> stdout JSON bridge for the Next.js ``/api/gen/mcts`` route. |
| `scripts/md_bridge.py` | py | 20,657 | tooling/env | dev-only | keep (dev-only, never shipped) | Stdin -> stdout JSON bridge for the Next.js ``/api/md/*`` routes. |
| `scripts/measure_pins_361.py` | py | 1,714 | tooling/env | dev-only | keep (dev-only, never shipped) | round-361 post-gate pin measurement (the carrier-truing inputs). |
| `scripts/pat_recover_r333.py` | py | 2,919 | tooling/env | dev-only | keep (dev-only, never shipped) | r333 housekeeping: recover PAT from upload/MASTER_PROMPT.pdf (93-char splice), |
| `scripts/pre_reset_check_r308.py` | py | 1,558 | tooling/env | dev-only | keep (dev-only, never shipped) | Pre-reset safety check: untracked files that share a path with origin/main |
| `scripts/probe_dl_213.py` | py | 10,188 | tooling/env | dev-only | keep (dev-only, never shipped) | Probe: print the real numbers the Deep Learning Workbench tests will assert. |
| `scripts/probe_docking_211.py` | py | 4,660 | tooling/env | dev-only | keep (dev-only, never shipped) | Probe: print the real numbers the Docking Workbench tests will assert. |
| `scripts/probe_generative_214.py` | py | 9,047 | tooling/env | dev-only | keep (dev-only, never shipped) | Probe: print the real numbers the Generative Workbench tests will assert. |
| `scripts/probe_unsupervised_212.py` | py | 7,389 | tooling/env | dev-only | keep (dev-only, never shipped) | Probe: print the real numbers the Unsupervised Workbench tests will assert. |
| `scripts/r362_phase1_docs.py` | py | 16,594 | tooling/env | dev-only | keep (dev-only, never shipped) | r362 phase 1 -- the four in-tree ledger edits (all inside the walked |
| `scripts/r362_phase3_ledger.py` | py | 12,234 | tooling/env | dev-only | keep (dev-only, never shipped) | r362 phase 3 -- the ledger close-out edits (all OUTSIDE the walked |
| `scripts/r386_ledger.py` | py | 6,365 | tooling/env | dev-only | keep (dev-only, never shipped) | r386 (the 179th) ledger update: append the R386 worklog entry + bump the |
| `scripts/r387_ledger.py` | py | 9,951 | tooling/env | dev-only | keep (dev-only, never shipped) | r387 (the 180th) ledger update: append the R387 worklog entry + bump the |
| `scripts/r388_ledger.py` | py | 12,095 | tooling/env | dev-only | keep (dev-only, never shipped) | r388 (the 181st) ledger update: append the R388 worklog entry + bump the |
| `scripts/r404_browser_chain.sh` | sh | 2,059 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scripts/r404_web_evidence.sh` | sh | 1,540 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scripts/r405_icons.py` | py | 3,736 | tooling/env | dev-only | keep (dev-only, never shipped) | part23 Stage D §7.2 — regenerate the desktop/installer icon assets from |
| `scripts/r405_stage_d_evidence.sh` | sh | 2,985 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scripts/reexecute_notebooks_213.py` | py | 4,437 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 213: re-execute the 8 notebooks at 1.2.127 (foreground) + regenerate the 7 no-output twins |
| `scripts/reexecute_notebooks_214.py` | py | 4,437 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 214: re-execute the 8 notebooks at 1.2.128 (foreground) + regenerate the 7 no-output twins |
| `scripts/reexecute_notebooks_225.py` | py | 4,437 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 225: re-execute the 8 notebooks at 1.2.138 (foreground) + regenerate the 7 no-output twins |
| `scripts/reexecute_notebooks_249.py` | py | 4,437 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 249: re-execute the 8 notebooks at 1.2.161 (foreground) + regenerate the 7 no-output twins |
| `scripts/reexecute_notebooks_310.py` | py | 5,688 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 310: re-execute the 8 notebooks at 1.2.232 (foreground) + regenerate the 7 no-output twins |
| `scripts/reexecute_notebooks_311.py` | py | 6,174 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 311: re-execute the 8 notebooks at 1.2.233 (foreground) + |
| `scripts/reexecute_notebooks_312.py` | py | 5,988 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 312: re-execute the 8 notebooks at 1.2.234 (foreground) with the |
| `scripts/report_bridge.py` | py | 17,808 | tooling/env | dev-only | keep (dev-only, never shipped) | Stdin -> stdout JSON bridge for the Next.js ``/api/report/session`` route. |
| `scripts/rerun_chunk1_288.py` | py | 1,880 | tooling/env | dev-only | keep (dev-only, never shipped) | r288 follow-up: re-run chunk 1 (a-l) ALONE after its first attempt was |
| `scripts/rerun_groups_361.py` | py | 2,392 | tooling/env | dev-only | keep (dev-only, never shipped) | round-361 post-fix group re-runs (the house convention: a decoded |
| `scripts/sa_score_bridge.py` | py | 5,939 | tooling/env | dev-only | keep (dev-only, never shipped) | Stdin -> stdout JSON bridge for the Next.js ``/api/chem/sa-score`` route. |
| `scripts/scrub_twins_213.py` | py | 3,035 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 213 scrub: (1) drop stream outputs carrying absolute paths from the |
| `scripts/scrub_twins_214.py` | py | 3,035 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 214 scrub: (1) drop stream outputs carrying absolute paths from the |
| `scripts/scrub_twins_215.py` | py | 3,035 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 215 scrub: (1) drop stream outputs carrying absolute paths from the |
| `scripts/scrub_twins_216.py` | py | 3,035 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 216 scrub: (1) drop stream outputs carrying absolute paths from the |
| `scripts/scrub_twins_217.py` | py | 3,035 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 217 scrub: (1) drop stream outputs carrying absolute paths from the |
| `scripts/scrub_twins_219.py` | py | 3,035 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 219 scrub: (1) drop stream outputs carrying absolute paths from the |
| `scripts/scrub_twins_220.py` | py | 3,035 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 220 scrub: (1) drop stream outputs carrying absolute paths from the |
| `scripts/scrub_twins_221.py` | py | 3,035 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 221 scrub: (1) drop stream outputs carrying absolute paths from the |
| `scripts/scrub_twins_225.py` | py | 3,035 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 221 scrub: (1) drop stream outputs carrying absolute paths from the |
| `scripts/shap_bridge.py` | py | 8,874 | tooling/env | dev-only | keep (dev-only, never shipped) | Stdin -> stdout JSON bridge for the Next.js ``/api/ml/shap`` route. |
| `scripts/start-standalone.mjs` | mjs | 1,109 | tooling/env | dev-only | keep (dev-only, never shipped) | - |
| `scripts/surgery_bridge.py` | py | 10,521 | tooling/env | dev-only | keep (dev-only, never shipped) | Stdin -> stdout JSON bridge for the Next.js ``/api/gen/surgery`` route. |
| `scripts/sync_check_289.py` | py | 1,623 | tooling/env | dev-only | keep (dev-only, never shipped) | Compare every locally-modified tracked file's disk content against the |
| `scripts/verify_release_r333.py` | py | 1,759 | tooling/env | dev-only | keep (dev-only, never shipped) | r333 housekeeping: verify the v1.2.240 release + CI verdict via GitHub API. |
| `scripts/web_verify_r393.py` | py | 1,814 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 393 browser self-verification: the v1.2.264 banner + the |
| `scripts/wire_startup_gate_289.py` | py | 4,419 | tooling/env | dev-only | keep (dev-only, never shipped) | r289 firing: finish the Phase Sixteen startup-gate wiring. |
| `scripts/zip_ritual_r308.py` | py | 2,340 | tooling/env | dev-only | keep (dev-only, never shipped) | Round 308 zip ritual: testzip every archive in the four homes, then |
| `tests/code-block-ssr.tsx` | tsx | 897 | test/demo (web-console lane) | dev-only | keep | - |
| `tests/database-runtime-build.sh` | sh | 2,191 | test/demo (web-console lane) | dev-only | keep | - |
| `tests/python-runtime-build.sh` | sh | 1,843 | test/demo (web-console lane) | dev-only | keep | - |
| `tests/python-runtime-container.sh` | sh | 837 | test/demo (web-console lane) | dev-only | keep | - |
| `tests/test_github_page.py` | py | 13,481 | test/demo (web-console lane) | dev-only | keep | Regression tests for the offline GitHub landing-page validator.""" |

— generated by `scratch/scripts/build_file_inventory_r399.py`, round 399
(post the batch-2 WIP-snapshot removal; batch 1 = the r398 mirror
removal); the navigation layer is
`REPOSITORY_STRUCTURE.md` (r395); the part22 execution ledger +
resume map live in
`docs/QA/COMPREHENSIVE_REPOSITORY_AUDIT.md` §5; the reorganization
batch records live in `docs/QA/REPOSITORY_REORGANIZATION_REPORT.md`.
