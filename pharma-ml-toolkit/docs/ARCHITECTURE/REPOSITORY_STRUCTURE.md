# REPOSITORY_STRUCTURE — part22 §8.6 (Phase 5's navigation deliverable)

Created round 395 (the 188th recorded run — MASTER_PROMPT part22
Stage D/E); updated round 406 (the 199th recorded run — part23 Stage E:
the ECC import + the skill-routing layer). The concise tree + the
description of every major directory. The full per-file inventory
(`REPOSITORY_FILE_INVENTORY.md`, part22 §8.1 / part23 §9.2) is the
companion deliverable; this document is the navigation layer.

## The three application surfaces (part22 §2 — keep them separate)

1. **The Python scientific toolkit + FastAPI backend** —
   `pharma-ml-toolkit/src/pharmaml/` (the science: `ml/`, `dl/`,
   `chem/`, `docking/`, `pkpd/`, `md/`, `viz/`, `data/`, `api/`).
2. **The React/TypeScript + Tauri 2 desktop application** —
   `pharma-ml-toolkit/frontend/` (the Vite/React Studio GUI) and
   `pharma-ml-toolkit/src-tauri/` (the minimal Rust host: the sidecar
   supervisor + the two protected IPC bridges).
3. **The root Next.js Web Console** — the repo root's `src/`,
   `package.json`, `prisma/`, `public/` (the download/QA dashboard;
   NOT the desktop frontend).

## The tree

```
<repo root>/
├── .github/workflows/          # ci.yml (push gates) · windows-release.yml (tag → EXE+MSI)
│                               # windows-install-smoke.yml (dispatch) · security-scan.yml · penetration-test.yml
├── AGENTS.md                   # the repository-level agent instructions (part23 §8.2): scopes,
│                               # the mandatory skill workflow, the task→skill routing table,
│                               # the honest enforcement model (instructions vs the tested router)
├── src/ … prisma/ … public/    # the root Next.js Web Console (the download/QA dashboard)
├── skills/                     # the project skills (ASR/LLM/TTS/VLM/charts/docx/…) + ecc/ (the
│                               # imported ECC collection: 328 skills, 660 files, MIT, upstream-
│                               # pinned, manifest-hash-guarded — part23 §8.1)
├── .agents/skills/             # the curated Codex routing set (26 real-file skill copies,
│                               # Windows-compatible, never symlinks; hash-parity guarded)
├── scripts/skill_router.py    # the TESTED skill-selection command router (part23 §8.2's hook)
│   scripts/build_ecc_manifest.py  # the ECC manifest builder (the sync procedure's core)
├── download/  dist-archive/    # the zip ship homes (repo-root side of the six-home ritual)
├── scratch/                    # the round tooling (zip builders, notebook batteries, recovery
│                               # scripts) — dev-only, never shipped in the release zips
├── worklog.md                  # THE round-by-round ledger (newest entry = current truth)
├── PROJECT_AUDIT_PROGRESS.md   # HISTORICAL (2026-11-05; labeled, part22 Phase 6)
└── pharma-ml-toolkit/          # ── the toolkit proper ──
    ├── src/pharmaml/           # the Python package: api/ (FastAPI routes + server),
    │                           # application/ (the use-case layer — part27 Phase 4 ADR),
    │                           # ml/ dl/ chem/ docking/ pkpd/ md/ viz/ data/ (the science),
    │                           # studio/ (legacy-quarantined GUI internals), cli.py
    ├── frontend/               # the Studio GUI (Vite + React + TS; services/, app/, hooks/,
    │                           # components/, features/workflows/ (the part27 Phase-5
    │                           # WorkflowDefinition contract + the subsection-search core
    │                           # + the shell UI extensions: the title section menu, the
    │                           # header search wiring, the heading subtitles; the
    │                           # per-workspace shell migrations — PK/PD the pilot,
    │                           # Bacteriology & AMR at r444 with the registry trued to
    │                           # the shipped page + the overviewExtra domain slot;
    │                           # Machine Learning at r446, the 29-stage registry truing
    │                           # (the specialist + annex lanes the r442 draft missed)
    │                           # + the five probe-test carries);
    │                           # the component-test lane lives in src/**/__tests__)
    ├── src-tauri/              # the Rust host (backend_manager.rs = the sidecar supervisor
    │                           # with the D-11 job object + D-12 restart; commands.rs = the
    │                           # two IPC bridges; security.rs = the loopback/token contract)
    ├── contracts/              # the exported OpenAPI contract (openapi.json) + the
    │                           # generated TypeScript api.d.ts — the drift-guarded truth
    ├── tests/                  # the backend test tree (unit + drift guards; tests/api/ =
    │                           # the API/integration suite; tests/api/test_penetration_security.py
    │                           # = the 67 OWASP-mapped legs)
    ├── examples/               # the executed workflow notebooks + the *_no_output twins +
    │                           # examples/data/ (the shipped demo data, provenance-mapped)
    ├── packaging/              # PyInstaller sidecar spec · windows/ (NSIS + WiX assets,
    │                           # version_info.txt, installer-requirements) · sbom/ (CycloneDX)
    ├── tools/                  # the maintenance scripts (reexec_notebooks.py,
    │                           # strip_notebook_outputs.py, packaging_validation.py …)
    ├── docs/                   # QA/ (the audit/register/roadmap layer) · ARCHITECTURE/ (this
    │                           # layer) · the topical science/QA docs · gui/ research/ assets/
    ├── legacy/                 # the quarantine (the retired PySide6 studio.py et al.)
    ├── VERSION  pyproject.toml  CHANGELOG.md  README.md   # the version carriers + the release history
    └── dist-archive/ download/                                  # the toolkit-side zip homes
```

## Directory-by-directory (the majors, with their gates)

| Path | What it is | The gate that owns it |
| --- | --- | --- |
| `pharma-ml-toolkit/src/pharmaml/api/` | The FastAPI app: routes/, server.py, security.py (the trusted-origin/CORS/session-token policy) | `tests/api/` (incl. `test_trusted_origins.py`, `test_ws_origin.py`, `test_penetration_security.py`) |
| `pharma-ml-toolkit/src/pharmaml/application/` | The use-case layer (part27 Phase 4, `ADR_MODULAR_MONOLITH.md`): orchestration behind ports — never imports `pharmaml.api` | `tests/test_architecture_boundaries_r441.py` (the dependency-direction + cycle + facade guards) |
| `pharma-ml-toolkit/src/pharmaml/{ml,dl,chem,docking,pkpd,md,viz,data}/` | The scientific engines — no GUI logic ever | the per-module suites + the scientific validation tests |
| `pharma-ml-toolkit/frontend/` | The Studio GUI (the nine workspaces behind the StartupGate) | vitest (the component lane) + tsc + the Python drift guards in `tests/test_frontend_*.py` |
| `pharma-ml-toolkit/src-tauri/` | The Rust host — minimal by rule (no scientific logic) | `tests/test_windows_pipeline.py` (the static pins) + the windows-release runner (the only cargo environment) |
| `pharma-ml-toolkit/contracts/` | The OpenAPI export + the generated TS — the contract truth | the contract-drift gate (the release runner) + `tests/test_openapi_*` |
| `pharma-ml-toolkit/packaging/` | The freeze + installer definitions (PyInstaller spec, NSIS/WiX, the SBOM) | `packaging_validation.py --static` (27 legs) + the release pipeline steps |
| `pharma-ml-toolkit/docs/QA/` | The audit layer: DEFECT_REGISTER, the roadmaps, the per-round reports | `tests/test_documentation_consistency.py` |
| `pharma-ml-toolkit/legacy/` | The quarantine (retired code, kept for history) | `tests/test_legacy_retirement.py` |
| `<root>/src/` | The Next.js Web Console | the root `bun run lint` + the CI web lane |
| `<root>/skills/ecc/` | The imported ECC collection (328 skills, upstream-pinned `4adeee67`, MIT) | `tests/test_ecc_manifest.py` (hash vs `skills/ecc/MANIFEST.json`) |
| `<root>/.agents/skills/` | The 26 curated Codex routing copies (real files, Windows-compatible) | `tests/test_ecc_manifest.py` (hash-parity + the no-symlink rule) |
| `<root>/AGENTS.md` + `scripts/skill_router.py` | The skill-usage rules + the tested task→skill router | `tests/test_skill_routing.py` (all lanes + CLI) |

## Where things go (the part22 §8.2 mapping, as-built)

Documentation: current docs stay under `docs/` by topic; QA/verification
under `docs/QA/`; architecture under `docs/ARCHITECTURE/`; historical
records are labeled HISTORICAL in place (the part22 Phase-6 rule —
preserve, never rewrite). Tests: `pharma-ml-toolkit/tests/` (backend +
drift guards) and `frontend/src/**/__tests__/` (the component lane) —
discovery must never break. Examples/data: `examples/` + `examples/data/`
with the provenance map. Build/packaging: `packaging/`. Generated files:
`contracts/` (regenerated, drift-guarded), `packaging/sbom/` (regenerated
by the release pipeline), the notebooks' committed outputs (re-executed
by the ship ritual). Scratch: root `scratch/` — dev-only, excluded from
the release zips. Skills (part23 §9.2's class): project skills at
`skills/` top level; the imported ECC collection at `skills/ecc/`
(verbatim, manifest-guarded); the curated routing copies at
`.agents/skills/` (Windows-compatible integration). Never shipped in
release zips; never symlinked.
