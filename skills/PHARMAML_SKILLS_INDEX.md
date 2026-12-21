# PharmaML Skills Index — part29 Phase J (r724)

The eight focused, project-authored skill packs under `skills/pharmaml-*/`
(written from this repository's own verified evidence; no third-party
skill content copied). Each pack's `SKILL.md` carries YAML frontmatter
(`name`, concise `description`) plus: triggers, non-triggers, source
inspection, step-by-step workflow, safety constraints, tests,
deliverables, links, limitations, and escalation rules.

Routing: `python3 scripts/skill_router.py "<task>"` (the tested router
selects these packs per the AGENTS.md lanes — see the table below).
Validation: `python3 skills/pharmaml_skill_validator.py` (frontmatter,
required sections, local references, URL links).

| Pack | Category | Primary trigger (route keyword) | Path |
|---|---|---|---|
| pharmaml-ml-debugging | ML execution | ML job/predict/split/cancel defects | `skills/pharmaml-ml-debugging/SKILL.md` |
| pharmaml-export-pipeline | Export | export CSV/TSV/XLSX artifacts | `skills/pharmaml-export-pipeline/SKILL.md` |
| pharmaml-tauri-windows-debugging | Desktop | Windows installer/sidecar/shell | `skills/pharmaml-tauri-windows-debugging/SKILL.md` |
| pharmaml-hardware-telemetry | Telemetry | CPU temperature/sensor family | `skills/pharmaml-hardware-telemetry/SKILL.md` |
| pharmaml-i18n-fa-rtl | Localization | Persian/RTL/parity/terminology | `skills/pharmaml-i18n-fa-rtl/SKILL.md` |
| pharmaml-design-themes | Design system | theme family/registry/tokens | `skills/pharmaml-design-themes/SKILL.md` |
| pharmaml-performance-profiling | Performance | startup/import/profiling | `skills/pharmaml-performance-profiling/SKILL.md` |
| pharmaml-scratch-hygiene | Repository | scratch cleanup/inventory/dedup | `skills/pharmaml-scratch-hygiene/SKILL.md` |
| pharmaml-stage-visualization | Stage contract | stage-level/DOM order/download section coverage | `skills/pharmaml-stage-visualization/SKILL.md` |
| pharmaml-demo-data-validation | Demo data | demo-data/sample-catalog/RDKit validation | `skills/pharmaml-demo-data-validation/SKILL.md` |

## Router lanes (how they are discovered)

| Lane | Project skill(s) added |
|---|---|
| ml-scientific | pharmaml-ml-debugging, pharmaml-demo-data-validation |
| python-backend | pharmaml-export-pipeline, pharmaml-performance-profiling |
| tauri-rust | pharmaml-tauri-windows-debugging, pharmaml-hardware-telemetry |
| react-frontend | pharmaml-i18n-fa-rtl, pharmaml-design-themes, pharmaml-stage-visualization |
| docs-repository | pharmaml-scratch-hygiene |

The packs ride ALONGSIDE the curated ECC skills per lane (never
replacing them), exactly like the `microbiology-amr` project skill
rides its dedicated lane.

## Provenance and license

All ten packs are original project-authored content (repository
MIT license), derived from this repository's own audit documents and
test receipts. The two part31 packs (r734) —
`pharmaml-stage-visualization` and `pharmaml-demo-data-validation` —
cite the stage-contract and demo-data QA evidence bases the same way.
External links are references to official
documentation (Tauri 2, FastAPI, scikit-learn, joblib, React,
psutil, LibreHardwareMonitor [evaluated + excluded, reference only],
W3C/WCAG, GitHub docs) — no copied skill content, no license
encumbrance.

## Maintenance

- The validator (`skills/pharmaml_skill_validator.py`) runs in the
  skill-routing test battery; a pack failing frontmatter/section/
  reference/link validation fails the battery.
- Packs cite audit documents (`pharma-ml-toolkit/docs/audits/*.md`)
  as their evidence base — when an audit doc's contract changes,
  update the citing pack in the same round.
