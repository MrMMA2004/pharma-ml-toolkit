# Round 423 — part25 Phases 16 + 17 (two phases in one round): the Bacteriology/AMR existing-workspace audit + the data-driven taxonomy lane, and the UI/UX ecosystem review (1.2.289 → 1.2.290)

**Status: PASS** — both phases implemented, tested, gated and shipped;
the honest ledger (what is proven, what is stated, what is refused)
rides every section below.

## 1. The phase texts and what they demanded

**Phase 16 (BACTERIOLOGY/AMR — the existing workspace audit)**: audit
`api/routes/amr.py`, `frontend/src/features/bacteriology/`, the
router lane `bacteriology-amr` and the existing project skill —
extend WITHOUT duplicate; the ten modules (Organism/Taxonomy, Isolate
Registry, Antibiotic Catalog, AST/MIC, Breakpoint Engine, Resistance
Phenotype, AMR Genomics, Epidemiology, AMR ML, Reports/Export);
taxonomy data-driven from NCBI/BacDive with the WHO BPPL as a
priority list, never a taxonomy; the named organism groups
(gram-negatives: Enterobacterales, A. baumannii, P. aeruginosa, N.
gonorrhoeae, H. influenzae, Campylobacter; gram-positives: S. aureus,
E. faecium/faecalis, S. pneumoniae, S. pyogenes, S. agalactiae;
others: TB complex, H. pylori, C. difficile, Listeria, anaerobes,
fastidious); resistance tags MRSA/VRE/ESBL/AmpC/CRE/CRAB/CRPA +
organism-specific coverage-aware MDR/XDR/PDR; raw MIC/zone immutable
with versioned interpretation; EUCAST/CLSI/FDA never mixed; EUCAST I
= Susceptible, increased exposure; missing breakpoint = NOT
susceptible; no detected gene ≠ not susceptible... (item 99: absence
of a resistance gene is never susceptibility); genotype separate from
phenotype; AMRFinderPlus/ResFinder/CARD-RGI adapters optional with
license/data-redistribution checked; FASTQ only with a validated
pipeline; antibiogram denominator/first-isolate/dedup/CI/time-window/
min-count recorded; AMR ML splits patient/isolate/clone/site/time-
aware; research/education only — never clinical diagnosis or
prescribing; secure file/archive validation.

**Phase 17 (UI/UX ECOSYSTEM)**: shadcn/Radix + Motion stay the
foundations; mapcn only for the AMR epidemiology map; Anime.js and
Motion Primitives never duplicate animation runtimes without a
specific reviewed use-case; Spline and liquid-glass-studio only
marketing/onboarding, lazy-loaded with static fallback, never core
scientific workflow; Uiverse/React Bits/Aceternity/Magic UI/21st.dev
components only isolated after license/a11y/reduced-motion/bundle
review; Open Peeps/3dicons/unDraw only empty-state/illustration with
per-asset license recorded; getdesign.md/Refero/Mobbin/Httpster/
Land-book/Component Gallery are research-only — proprietary
screens/assets never copied.

## 2. Phase 16 — the audit as code

`src/pharmaml/amr/workspace_audit.py` — one live finding per item
93–102. The audit reads the engine's own `MODULE_STATUS` board (it
never re-declares it) and cites EXECUTING evidence:

| Item | The live check | Verdict |
|---|---|---|
| 93 | the route module imported + endpoints counted; the frontend page, the workspaces lane and the SKILL.md checked against the real tree (zip-only layouts skip honestly) | pass |
| 94 | the ten module keys verified against MODULE_STATUS + the nine engine modules imported live; module 10 rides the API export lane | pass |
| 95 | a real names.dmp/nodes.dmp pair imported through the new lane; imported rows verified BPPL-free; the two license records cited | pass |
| 96 | `coverage_report()` — the 17 named organisms/groups resolved live by name or synonym | pass |
| 97 | the ruleset's seven specific tags enumerated from `_RULES`; the Magiorakos MDR/XDR/PDR coverage arithmetic cited | pass |
| 98 | a no-row EUCAST interpretation REALLY returns NO_BREAKPOINT (no cross-standard fallback); the EUCAST I label map verified verbatim | pass |
| 99 | the NOT_ASSESSED gate fired live on an out-of-scope organism; the discordance-report both-sides contract cited | pass |
| 100 | two adapters shipped with license records; CARD/RGI recorded LICENSE-GATED and unbundled; FASTQ recorded NOT supported | pass_with_notes |
| 101 | the AntibiogramPolicy defaults (dedup unit, window, min denominator) + a live 8-subject cohort showing subject-grouped/site-separated/time-aware splits | pass |
| 102 | the boundary statement verified in the route family + the SKILL; the import-lane caps enumerated | pass |

Summary: **9 pass + 1 pass_with_notes + 0 gap**; the honest gaps
(synthetic demo tables, the queued PDF lane, the CARD/RGI gate, the
unsupported FASTQ lane) surfaced in `summary.honest_gaps` — never
laundered into silent passes.

## 3. Phase 16 — the data-driven taxonomy lane (item 95's queued sync, implemented)

`src/pharmaml/amr/taxonomy_sources.py`:

| Requirement | The implementation | The proof |
|---|---|---|
| NCBI data-driven | `parse_ncbi_names`/`parse_ncbi_nodes` — the taxdump format, malformed lines refused with the line number, conflicting scientific names refused, caps enforced (2 MB / 5,000 records / 400-char fields / 12 synonyms) | `TestParseNcbiNames` (9), `TestParseNcbiNodes` (4) |
| BacDive data-driven | `import_bacdive_json` — record-shape validation, unknown gram/oxygen values REJECTED with reasons (never guessed), per-record rejects returned (nothing disappears silently) | `TestImportBacdiveJson` (10) |
| BPPL ≠ taxonomy | imported rows arrive `not_listed` — the priority tier cannot ride an import; the merge note states it; tests pin it on both lanes | both import tests |
| license discipline | `SOURCE_LICENSES` — NCBI public domain (unrestricted redistribution), BacDive CC BY 4.0 (attribution string enforced on every export) | `TestSourceLicenses` (3) |
| no silent merge | `merge_imported_organisms` — same-name = refresh (seed retained), different-name = CONFLICT recorded for the operator, new tax_id = extension; rejects ride into the report | `TestMergeImportedOrganisms` (6) |
| item 96 coverage | `REQUIRED_ORGANISM_COVERAGE` + `coverage_report()` — every named organism resolved by name or synonym; missing coverage detected honestly (the empty-catalog test) | `TestCoverageReport` (4) |
| metadata honesty | the taxdump carries no gram/oxygen facts — the imported row says "pending curation" instead of inventing them | `TestImportNcbiTaxdump` (5) |

## 4. The API + frontend lanes (Phase 16)

- `GET /api/v1/amr/workspace-audit` — the items board with verdicts,
  evidence, honest gaps and the boundary statement.
- `POST /api/v1/amr/taxonomy/import` — both source lanes with the
  caps; 422s carry the stated reason (missing pair member, missing
  content, malformed JSON, malformed dmp line); conflicts and rejects
  surfaced per the merge contract.
- `GET /api/v1/amr/taxonomy/imports` — the session history + the two
  source license records.
- The contract re-exported: **223 paths / 167 schemas** (r422:
  220/166); `api.d.ts` regenerated.
- The Bacteriology page's eleventh stage — the Workspace Audit board
  (verdict chips, the honest-gaps panel, per-item evidence rows, the
  boundary) + the taxonomy import card inside the Organisms stage
  (source select, payload editors, the license record, the import
  report with conflicts/rejects surfaced). The stage-count guard
  updated 10 → 11.

## 5. Phase 17 — the UI/UX ecosystem review as code

`frontend/src/lib/uiuxEcosystem.ts` + the vitest suite (22 tests):

| Item | The registry | The live pin |
|---|---|---|
| 103 | FOUNDATIONS — the six that stay (Radix tabs, cva, clsx, tailwind-merge, Motion, lucide) | all six verified installed against the real package.json |
| 104 | SCOPED — mapcn (only the AMR epidemiology map), anime.js + motion-primitives (duplicate runtimes while Motion present) | neither runtime installed; the duplicate-runtime violation path tested |
| 105 | MARKETING_ONLY — Spline, liquid-glass-studio (lazy + static fallback, never core workflow) | honestly absent; the admission checklist carries the lazy/fallback gates |
| 106 | GALLERY_CANDIDATES — the five component libraries | the four-part review (license/a11y/reduced-motion/bundle) named and tested |
| 107 | ILLUSTRATION_SETS — Open Peeps/3dicons/unDraw | empty-state-only rule + the per-asset license ledger gate |
| 108 | RESEARCH_REFERENCES — the six design-research sites | never-installed is the ONLY ok state (installed = violation, tested) |

The scope boundary (react/react-dom/@tauri-apps/api/plotly/three/
fontsource) is stated and pinned — the platform core and the
scientific-viz stack are governed by their own lanes, and the
untracked check exists to catch ungoverned UI/UX additions (the
policy precedes the package). The live report over the real runtime
dependency map: **all six foundations present, zero violations, zero
duplicate runtimes, zero untracked UI dependencies**.

## 6. The environment recovery (the rollback before the round)

The sandbox recycle rolled the git refs back to a Nov-3 checkpoint,
removed the remote and `.credentials/`, and restored `~/.venv` to a
Nov-18 snapshot. The recovery (all verified, nothing trusted):

- the PAT re-spliced from `upload/MASTER_PROMPT.pdf` (the r414 drill;
  600-mode storage, masked output only, API-validated);
- the remote re-attached; the temp-index diff proved the working tree
  byte-identical to origin/main on every tracked file (135 untracked
  local artifacts, zero M/D) — refs reset `--mixed` to `2a3d7706`;
- the venv repaired to the exact pins (rdkit 2026.9.1, torch
  2.14.1+cpu, numpy 1.26.4, matplotlib 3.10.9, shap 0.46.0, mordred,
  meeko, gemmi, selfies, MDAnalysis, ruff 0.17.1, mypy 2.4.0) —
  verified by re-collecting the PRISTINE r422 tree at exactly
  **8,801** before proceeding;
- the ghost sweep (the r357/r422 precedent): `playground.py` +
  `tests/test_playground.py` (753 ghost tests) + the nested
  `.github/workflows/ci.yml` + the retired v103/105/106/288 zips
  removed;
- the two bundled rdkit-stubs `None`-member annotations patched
  venv-side (the r357 repair).

## 7. The gates

- ruff clean over `src/pharmaml/` + `tests/` (after the 85 exec-bit
  drift sweep — the rollback restored old modes);
- mypy clean over 348 source files (after the stub patch);
- the new backend suites: 48 (taxonomy sources) + 34 (workspace
  audit) + 7 (api) = 89 green;
- the module doctests: 963 collected (r422: 954; +9 from the two new
  modules);
- the version-carrier lockstep green at 1.2.290 — the quadruples
  bumped FIRST (the standing lesson);
- the collection **8,890 backend + 963 doctests = 9,853** (r422:
  8,801+954=9,755);
- the 8-notebook battery re-executed at 1.2.290 (219s, zero
  error-outputs, the strip + variants guards green — the dev server
  stopped for the battery per the round-209 ritual, restarted after,
  GET / 200);
- the consolidated vitest **949/949 over 135 files + tsc 0** (from
  the outside-the-tree escape copy `~/fe-r423`, recreated after the
  rollback ate `~/fe-r421`);
- the ten-chunk gate on the terminal tree (verdict recorded in the
  worklog close-out).

## 8. The ship

1.2.289 → 1.2.290 across every carrier (VERSION, pyproject,
`__init__`, the web `toolkit-version.ts`, frontend package.json +
version.ts, tauri.conf.json, Cargo.toml, the SBOM component, the
version_info quadruples, the FEATURES stamp, the CHANGELOG lead).
The zip: six locations byte-identical + the offsite; sha256 in the
worklog. **No release/tag — v1.2.276 stands** (dev-only bump, the
standing rule). The penetration test: 46921860735 cancelled +
47176803009 cancelled = **NOT TESTED** (the eleventh ride).

## 9. What is refused, stated plainly

- The breakpoint tables ship SYNTHETIC DEMO rows; licensed verified
  EUCAST/CLSI/FDA tables load through the owner-managed lane, and the
  known-answer suite against official tables remains the acceptance
  gate before any clinical-validation claim.
- CARD/RGI stays LICENSE-GATED and unbundled; the FASTQ pipeline is
  NOT implemented (the adapters take the tools' reported outputs; no
  fabricated confidence).
- The AMR ML cohorts are clearly-labelled SYNTHETIC demo data.
- None of this is a clinical diagnosis, treatment-selection or dosing
  system — the boundary statement rides every lane, every report and
  the SKILL.
