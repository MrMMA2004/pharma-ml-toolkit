# Project Skills Catalog — part28 (2026-12-16)

A stage-by-stage inventory of the skills this repository actually offers,
verified against the live tree (not documentation counts). The routing
half is enforced by `scripts/skill_router.py` (tested by
`pharma-ml-toolkit/tests/test_skill_routing.py`); the workflow half is
instruction-enforced via `AGENTS.md`.

## 1. Provenance and inventory classes

| Class | Path | Count (verified live) | License/provenance carrier |
|---|---|---|---|
| ECC import | `skills/ecc/` | 328 skills / 660 files | `skills/ecc/MANIFEST.json` (upstream `affaan-m/ECC` @ `4adeee67`, MIT; license sha pinned; every file hash verified by `tests/test_ecc_manifest.py`) |
| Superpowers import | `skills/superpowers/` | 15 skills | `skills/superpowers/MANIFEST.json` (upstream v7.0.2 @ `22f0b46`, MIT; verified by `tests/test_superpowers_import.py`) |
| Curated routing copies | `.agents/skills/` | **28** (26 + part28's `design-system` + `frontend-design-direction`) — real files, never symlinks, hash-identical to `skills/ecc/` sources (verified by `tests/test_ecc_manifest.py::test_curated_agents_copies_hash_identical`) | inherits ECC MIT |
| Project skills | `skills/` (top level) | 18 named (`microbiology-amr`, `charts`, `agent-browser`, `fullstack-dev`, `docx`, `pdf`, `xlsx`, `pptx`, ASR/TTS/LLM/VLM, image-*, skill-creator, …) | per-skill SKILL.md frontmatter; `microbiology-amr` carries its own scientific/licensing constraints |

## 2. The stage-by-stage map used by the part28 window

| Phase of the brief | Skills actually read this window (complete reads) | Why |
|---|---|---|
| Phase 0/1 (audit + defect verification) | `.agents/skills/repo-scan` (bootstrap pointer; audit method applied locally), `.agents/skills/verification-loop` (via the verification discipline), `skills/superpowers/verification-before-completion` (the iron law: evidence before claims — the F-356-02 phantom disproving is its direct application) | baseline + independent verification |
| Phase 2 (skills curation) | `skills/ecc/design-system`, `skills/ecc/frontend-design-direction` (complete reads — both then routed + curated), `scripts/skill_router.py` + `tests/test_skill_routing.py` + `tests/test_ecc_manifest.py` (the routing/parity architecture) | router fix + catalog |
| Phase 4 (Design System part2) | `skills/ecc/design-system` (Mode 2 visual-audit dimensions + Mode 3 slop check as the audit rubric), `skills/ecc/frontend-design-direction` (the evidence contract + rendered finish gate — the browser pass, viewport pair, dark/light), `skills/agent-browser` (the render/measure/toggle tooling) | the delta audit + the visual verification gate |
| Verification lanes | `skills/superpowers/verification-before-completion` (applied at every claim), the ten-chunk gate runner (repo's own harness) | gates |

## 3. Skills used for the code changes (recorded per the mandatory workflow)

- **P-1 (logistic penalty regression)**: python-backend lane — the fix rode
  the existing pinned test as its regression pin (TDD red→green at the
  7aaf43f7 tree).
- **P-3/P-4 (root tsc defects)**: react-frontend/docs lanes; verification =
  `bunx tsc --noEmit` clean.
- **P-5 (lint ignore)**: docs-repository governance reasoning.
- **D-5 (axis-title contract)**: design-system + frontend-design-direction
  (the delta matrix verdict justified the change; the rendered-finish gate
  was the PlotlyFigure test lane).
- **D-11 (header clip)**: frontend-design-direction's rendered finish gate
  (DOM measurement + both-theme captures), agent-browser.

## 4. Router coverage after this window's fix

`--list` (verified live): 11 lanes — python-backend, ml-scientific,
react-frontend (**now carrying design-system + frontend-design-direction**
and the design/visual/palette/typograph keywords), tauri-rust, testing-qa,
security, release-packaging, docs-repository, content, bacteriology-amr.

Gap analysis per the brief's requirement matrix:
- A design-system/frontend-visual task now routes the design guidance —
  **closed this window** (was the brief's predicted gap, confirmed real).
- Scratch-cleanup/evidence-consolidation tasks match no dedicated lane
  (they route via docs-repository keywords: audit/inventory/census). A
  dedicated lane is **not proposed**: the docs-repository lane already
  carries repo-scan/codebase-onboarding/living-docs-governance and the
  brief's "smallest maintainable fix" rule doesn't justify a new lane for a
  task class whose skills are already routed. Documented as a gap note.

## 5. Catalog verdicts (the relevant-subset table per §4.1 of the brief)

| Skill | Path class | Used by router? | Verdict |
|---|---|---|---|
| design-system | ecc + curated copy | yes (react-frontend, this window) | **ROUTE** (done) + **USE** |
| frontend-design-direction | ecc + curated copy | yes (react-frontend, this window) | **ROUTE** (done) + **USE** |
| repo-scan / codebase-onboarding / living-docs-governance / architecture-decision-records | ecc + curated | yes (docs-repository) | KEEP/USE |
| python-patterns / python-testing / fastapi-patterns / api-design | ecc + curated | yes (python-backend) | KEEP/USE |
| mle-workflow / pytorch-patterns / ai-regression-testing / benchmark-methodology | ecc + curated | yes (ml-scientific) | KEEP |
| react-patterns / react-testing / react-performance / frontend-a11y | ecc + curated | yes (react-frontend) | KEEP/USE |
| rust-patterns / rust-testing / windows-desktop-e2e | ecc + curated | yes (tauri-rust/release) | KEEP |
| tdd-workflow / verification-loop / e2e-testing / browser-qa | ecc + curated | yes (testing-qa) | KEEP/USE |
| security-review | ecc + curated | yes (security) | KEEP |
| deployment-patterns / generating-python-installer | ecc + curated | yes (release-packaging) | KEEP |
| microbiology-amr | project | yes (bacteriology-amr — mandatory for AMR domain work) | KEEP (scientific constraints preserved; not touched this window) |
| charts | project | explicit | KEEP (chart review; Plotly preserved) |
| agent-browser | project | yes (testing-qa) | KEEP/USE |
| fullstack-dev, skill-creator, docx/pdf/xlsx/pptx, ASR/TTS/LLM/VLM, image-* | project | content lane / explicit | KEEP (used when their domains are the task; none required this window beyond VLM for board analysis) |
| The remaining ~300 ECC skills | ecc import only | no | DO_NOT_ADD to the curated set (the brief's anti-duplication rule; the full import stays queryable under `skills/ecc/`) |

No new project skill was created this window: the brief's threshold
("only if it adds project-specific contracts not already expressed in
AGENTS.md, microbiology-amr, or existing ECC skills") is not met — the
design-integration contracts are now expressed in
`docs/design/DESIGN_SYSTEM_PART2_AUDIT.md` and the routed ECC design
skills.
