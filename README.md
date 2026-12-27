<p align="center">
  <img src="pharma-ml-toolkit/docs/assets/github-hero.svg" width="100%" alt="Illustrative molecular structure and model-evaluation curve for the PharmaML Toolkit; the plotted curve is not experimental data.">
</p>

<div align="center">

# PharmaML Toolkit

**Open-source Python tools for molecular data, pharmaceutical modeling, and research workflows.**

[![CI on main](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/workflows/ci.yml)
[![Nightly](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/workflows/nightly.yml/badge.svg?branch=main)](https://github.com/MrMMA2004/pharma-ml-toolkit/actions/workflows/nightly.yml)
[![Latest release](https://img.shields.io/github/v/release/MrMMA2004/pharma-ml-toolkit?label=latest%20release&color=087f6a)](https://github.com/MrMMA2004/pharma-ml-toolkit/releases/latest)
[![Source version](https://img.shields.io/badge/source%20version-1.2.309-087f6a)](pharma-ml-toolkit/VERSION)
[![Python 3.10–3.12](https://img.shields.io/badge/tested%20Python-3.10%E2%80%933.12-3776ab?logo=python&logoColor=white)](pharma-ml-toolkit/pyproject.toml)
[![MIT License](https://img.shields.io/badge/license-MIT-526b66)](LICENSE)

[Start here](#start-here) · [Research workflows](#research-workflows) · [Scientific use and limits](#scientific-use-and-limits) · [Interfaces](#choose-an-interface) · [Studio preview](#preview-the-studio-interface) · [How the project is checked](#how-the-project-is-checked) · [Documentation](#documentation)

</div>

---

## About

PharmaML is an offline-first Python toolkit for **cheminformatics, QSAR and machine learning, molecular docking, PK/PD calculations, biological-response analysis, and scientific visualization**. Use the Python API or CLI in scripts and notebooks; the React/Tauri Studio and Next.js console are separate applications with their own documented scope, not alternate interfaces with assumed feature parity.

The core toolkit does not require a cloud account or API key. Individual workflows may need optional Python packages, external engines, or suitable input data. The software is for research and education—not clinical decision support, a validated medical device, or a substitute for domain review.

## Start here

The installable Python package is in the **inner** `pharma-ml-toolkit/` directory. This quickstart uses the pinned core dependencies and a bundled example CSV; it does not require RDKit, a GUI, or an external dataset. Python 3.10 or newer is required, and CI runs the core tests on Python 3.10, 3.11 and 3.12.

**1. Clone the repository and enter the package directory**

```bash
git clone https://github.com/MrMMA2004/pharma-ml-toolkit.git
cd pharma-ml-toolkit/pharma-ml-toolkit
python -m venv .venv
```

**2. Activate the environment and install the core toolkit**

```bash
# macOS / Linux
source .venv/bin/activate
python -m pip install -r requirements.txt
python -m pip install --no-deps -e .
```

In Windows PowerShell, activate with `.venv\Scripts\Activate.ps1`, then run the same two installation commands. The pinned `requirements.txt` is the project's tested snapshot; optional extras and other installation routes are described in the [installation guide](pharma-ml-toolkit/README.md#installation).

**3. Inspect a bundled dataset**

```bash
pharmaml data inspect --data examples/data/qsar_classification.csv --target activity --head 3
```

This reports basic file and target information and prints three rows; it does not change the input file. Substitute your own CSV, TSV, or Excel path and target column. Run `pharmaml --help` to see the available command groups.

<details>
<summary><strong>Try a small Python API example</strong></summary>

```python
from pharmaml.pharma.pk import half_life

# First-order elimination rate constant: 0.35 per hour
print(f"Half-life: {half_life(0.35):.2f} hours")
```

This illustrates the equation `t½ = ln(2) / kₑ`; it is not a patient-specific estimate or dosing recommendation. See the [PK workflow notebook](pharma-ml-toolkit/examples/complete_pk_workflow.ipynb) for a broader example.

</details>

## Research workflows

Use the guides to review each workflow's inputs, assumptions, optional dependencies, and limits. Example notebooks use bundled data unless stated otherwise.

- **Data review and split design** — inspect tables, review data quality, and check exact identifier overlap across named splits. [Data-quality audit notes](pharma-ml-toolkit/docs/RESEARCH_WORKFLOWS.md#data-quality-audit) · [Data splitting guide](pharma-ml-toolkit/docs/DATA_SPLITTING.md)
- **QSAR and machine learning** — prepare features, train models, and examine validation and uncertainty workflows. [ML notebook](pharma-ml-toolkit/examples/complete_ml_workflow.ipynb) · [Nested validation](pharma-ml-toolkit/docs/RESEARCH_WORKFLOWS.md#nested-validation)
- **Cheminformatics** — molecular descriptors, fingerprints, similarity, and molecular-format workflows. [API and module index](pharma-ml-toolkit/docs/INDEX.md) · [Generative workflow notebook](pharma-ml-toolkit/examples/complete_generative_workflow.ipynb)
- **Molecular docking** — prepare inputs and inspect docking campaigns; engine-dependent execution is optional. [Docking notebook](pharma-ml-toolkit/examples/complete_docking_workflow.ipynb) · [Read-only Vina campaign inspection](pharma-ml-toolkit/docs/RESEARCH_WORKFLOWS.md#inspecting-an-interrupted-vina-campaign)
- **PK/PD** — inspect calculations, concentration–time data, and model assumptions. [PK notebook](pharma-ml-toolkit/examples/complete_pk_workflow.ipynb) · [PK analysis script](pharma-ml-toolkit/examples/run_pk_analysis.py)
- **Biological response** — analyze cell-line drug-response tables and related expression or biomarker data. [Cell-line workflow notebook](pharma-ml-toolkit/examples/complete_cellline_workflow.ipynb)
- **Bacteriology and antimicrobial resistance (AMR)** — register isolates, validate raw AST observations, interpret through versioned breakpoint tables, import validated genome assemblies (FASTA or GenBank) with checksummed provenance, and render the workspace's figure families (AST S/I/R heatmap, MIC distribution, stacked antibiogram, resistance prevalence with Wilson intervals, surveillance trend, genome QC, ML ROC/PR/calibration curves drawn from the trained model's real per-row evaluation scores, and the gene-phenotype concordance joining the imported gene-call sets to the called AST interpretations through the import lane's coarse class matching — single-sided isolates stated, never dropped) as digest-verified downloadable artifacts. This is a research and laboratory data-analysis surface, not a clinical diagnosis or treatment-selection system; raw reads (FASTQ) are refused rather than fabricated into confidence. [Part 24 workspace report](pharma-ml-toolkit/docs/QA/PART24_BASELINE_AND_BATCH_REPORT.md)
- **Visualization and reporting** — plot and export analysis artifacts; the generic surface is comparison-only by design: its cross-workflow lane requires artifacts from at least two distinct workflow IDs (a single workflow's figures render under that workflow's own result cards, which refresh as each calculation finishes), refuses less with the explanation, and shows each side's source id, run id and an honest metric/units compatibility verdict. [Research workflow guide](pharma-ml-toolkit/docs/RESEARCH_WORKFLOWS.md) · [Molecular-dynamics visualization notes](pharma-ml-toolkit/docs/MD_VISUALIZATION.md) · [Workflow-owned visualization audit](pharma-ml-toolkit/docs/QA/WORKFLOW_OWNED_VISUALIZATION_AUDIT_R436.md)

Browse the [examples directory](pharma-ml-toolkit/examples/) for notebooks and scripts. Files ending in `_no_output` are compact notebook variants without saved cell outputs.

## Scientific use and limits

A sound analysis usually moves from **data review → split design → training → held-out evaluation → reporting**. Software can make these steps easier to inspect; it cannot establish that a study design, dataset, model, or result is scientifically valid.

- **Plan splits before model selection.** Choose a separation unit appropriate to the question—such as scaffold, compound, patient, or batch. Exact-key overlap checks catch only the identifiers supplied; they do not prove independence or rule out all leakage.
- **Keep held-out data held out.** Fit preprocessing and models on training data. Reserve validation, calibration, and test sets for their stated roles. See the separate-file workflows for [regression intervals](pharma-ml-toolkit/docs/RESEARCH_WORKFLOWS.md#held-out-regression-uncertainty) and [classification sets](pharma-ml-toolkit/docs/RESEARCH_WORKFLOWS.md#held-out-classification-uncertainty). In-memory summaries alone cannot verify independence from model fitting or selection; the archived PySide6 Statistics-tab procedures in the workflow guide are not features of current Studio.
- **Treat uncertainty as conditional on assumptions.** Conformal marginal coverage depends on exchangeability; subgroup estimates are empirical, not conditional guarantees. Small, shifted, or dependent groups can make comparisons unstable.
- **Interpret scores in context.** A docking score is not a measured binding affinity; a predicted activity or generated-molecule objective is not experimental confirmation. PK/PD outputs depend on model structure, units, inputs, and parameter assumptions.
- **Keep provenance honest.** Run records, declared manifests, and [checkpoint diagnostics](pharma-ml-toolkit/docs/RESEARCH_WORKFLOWS.md#checkpoint-inspection) document different kinds of evidence. A declaration is not an observed training record; matching hashes do not prove reproducibility, correctness, or validity. Review metadata for sensitive information before sharing.
- **Check operational boundaries.** Docking execution requires a compatible engine and appropriate inputs. The [campaign inspector](pharma-ml-toolkit/docs/RESEARCH_WORKFLOWS.md#inspecting-an-interrupted-vina-campaign) is read-only; it does not resume a campaign. Python API capabilities and checkpoint limits do not imply matching controls in either desktop or web-console interface.

For supported checkpoint objectives and refusal behavior, see the [genetic checkpoint limits](pharma-ml-toolkit/docs/CHECKPOINT_SCHEMA.md#genetic-checkpoint-compatibility-and-limits). Verify units, data rights, licenses, and intended-use requirements independently.

## Choose an interface

| Interface | What it is | How to begin |
| :--- | :--- | :--- |
| **Python package and CLI** | The core toolkit for scripts, notebooks, and local analysis. | Follow [Start here](#start-here), then run `pharmaml --help`. |
| **PharmaML Studio** | A separate React + Tauri 2 desktop application: ten workspaces (nine workflow workspaces and an Introduction start page) over a local FastAPI sidecar. It is not the retired PySide6 application. | **Windows installers:** [PharmaML_Studio_Setup_v1.2.309.exe](https://github.com/MrMMA2004/pharma-ml-toolkit/releases/download/v1.2.309/PharmaML_Studio_Setup_v1.2.309.exe) (per-user NSIS installer) or [PharmaML_Studio_v1.2.309.msi](https://github.com/MrMMA2004/pharma-ml-toolkit/releases/download/v1.2.309/PharmaML_Studio_v1.2.309.msi) (MSI installer). Both bundle the frozen Python backend and the offline WebView2 runtime. They are unsigned, so Windows SmartScreen can warn. See the [release record](https://github.com/MrMMA2004/pharma-ml-toolkit/releases/tag/v1.2.309) for checksums and the SBOM, or [GitHub Releases](https://github.com/MrMMA2004/pharma-ml-toolkit/releases) for other versions. For development, see [`frontend/README.md`](pharma-ml-toolkit/frontend/README.md). The legacy launcher is archived in [`legacy/`](pharma-ml-toolkit/legacy/README.md) and is unsupported. |
| **Web console** | A separate Next.js project site for code browsing, API reference, downloads, and a demonstration Playground. It is not the Python package or the desktop application. | Follow [web console development](CONTRIBUTING.md#web-console-development); the app runs separately from the toolkit. |

## Preview the Studio interface

<p align="center">
  <img src="pharma-ml-toolkit/docs/gui/screenshots/r461-introduction-desktop.png" width="960" alt="Round 460 browser capture of PharmaML Studio: the header, the ten-workspace navigation bar, and the Introduction start page.">
</p>

<p align="center">
  <img src="pharma-ml-toolkit/docs/gui/screenshots/r461-machine-learning-desktop.png" width="960" alt="Round 460 browser capture of the Machine Learning workspace: the 29 workflow stages and the Select Dataset table with the bundled QSAR classification demo loaded.">
</p>

<p><em>This is a round 461 browser capture: the Introduction start page, then the Machine Learning workspace with the bundled QSAR classification demo loaded (420 rows, 11 columns). It is not evidence of a packaged Windows launch or a clean-machine installation. The design-directions evidence card is captured separately <a href="pharma-ml-toolkit/docs/gui/screenshots/r432-design-directions-desktop.png">here</a>. See the current <a href="pharma-ml-toolkit/frontend/README.md">frontend development notes</a> for the desktop app structure.</em></p>

## Version and release evidence

**Source version in this checkout:** `v1.2.309` ([`VERSION`](pharma-ml-toolkit/VERSION)). Read the [v1.2.309 release record](https://github.com/MrMMA2004/pharma-ml-toolkit/releases/tag/v1.2.309) (the versioned source archive and its checksums; the Windows installers EXE/MSI ride this release through the tag-dispatched Windows Release lane) and [GitHub Releases](https://github.com/MrMMA2004/pharma-ml-toolkit/releases) for every release's record, checksums, the software bill of materials, and the versioned source archive (`pharma-ml-toolkit-v<version>.zip`). The release workflow builds that archive from the tracked files with `tools/build_source_archive.py`, so its name and contents follow the checkout. This project is distributed from its source repository and GitHub releases; it is not currently published on PyPI.

The Windows build and hosted-runner installer-smoke workflows provide useful CI evidence, but they are **not** a substitute for a separate clean-machine offline install and upgrade check; that owner-side check is still not recorded. Installer signing also remains certificate-gated. Two producers write a file named `pharma-ml-toolkit-v<version>.zip`: the release workflow, from the tracked files, and the archive committed under [`download/`](download/README.md), from a working-tree snapshot. Compare the SHA-256 in the release record before you treat one as the other. Read the [changelog](pharma-ml-toolkit/CHANGELOG.md) and the [Windows release workflow](.github/workflows/windows-release.yml) for recorded changes and build scope.

## How the project is checked

Each automated check runs in [GitHub Actions](https://github.com/MrMMA2004/pharma-ml-toolkit/actions). These checks record evidence about the code; they do not certify the science, the installers or a user's results.

| When | What runs |
| :--- | :--- |
| Every push and pull request ([`ci.yml`](.github/workflows/ci.yml)) | Lint and type check of the Python package; the focused core tests on Python 3.10, 3.11 and 3.12; the API suite against a real local server, with a runtime probe that must answer without server errors; the web console lint, type check, server-render check, unit tests and build; the Studio frontend build, component tests, and a Chromium smoke test of the built interface; chemistry and docking, generative scoring, MD Studio, and scikit-learn compatibility lanes; the GitHub page and citation metadata check |
| Windows runners ([`windows-release.yml`](.github/workflows/windows-release.yml), [`windows-install-smoke.yml`](.github/workflows/windows-install-smoke.yml), [`uninstaller-matrix.yml`](.github/workflows/uninstaller-matrix.yml), and the `windows-engine-*` jobs in [`ci.yml`](.github/workflows/ci.yml)) | Build, installer smoke, uninstaller and bundled-engine checks for the Windows application |
| Security and packaging scans ([`security-scan.yml`](.github/workflows/security-scan.yml), [`penetration-test.yml`](.github/workflows/penetration-test.yml)) | Dependency, static and API-route security checks, and the packaging audit |
| Every day ([`schedule-watchdog.yml`](.github/workflows/schedule-watchdog.yml)) | Fails when the Nightly or the monthly dependency-freshness schedule has no recent successful run, so a schedule that stops firing is visible instead of silent |
| Every night ([`nightly.yml`](.github/workflows/nightly.yml)) | The full Python suite, split across shards, against the same pinned dependency stack the Windows installer ships; the torch and Qt lanes run in one separate job so those large wheels are installed once. The run prints every skip reason, records the slowest tests, and reports one combined coverage number for the whole package |
| Monthly ([`dependency-freshness.yml`](.github/workflows/dependency-freshness.yml)) | The API suite against the newest release each declared range allows, so a newer package that breaks it is seen before a user finds it. This lane changes no file |

Some checks need optional packages, a compatible engine, a Windows runner or browser libraries. When a check cannot run in a given environment, the workflow says so by skipping or failing that lane; a skip is not a pass. The separate clean-machine offline install and upgrade check is still **not recorded** (see [Version and release evidence](#version-and-release-evidence)), and installer signing remains certificate-gated.

To run the same checks locally, see the [contribution guide](CONTRIBUTING.md) and the [installation guide](pharma-ml-toolkit/README.md#testing).

## What this page does not prove

The page shows evidence. It is not a certificate. Read these limits with every claim above.

- **The interface images are browser captures.** They come from a development build in a browser, not from a packaged Windows install on a clean machine.
- **Nightly results live on the Nightly badge, not here.** The nightly job runs on its own schedule, and this page never restates its result. Read the badge for the current one.
- **Some drawing tests need a system library.** The RDKit drawing tests need `libXrender`. On a machine without it they skip with that reason, and a skip is not a pass.
- **The published installer is unsigned.** Installer signing stays certificate-gated.

## Documentation

| Resource | Use it for |
| :--- | :--- |
| [Installation guide](pharma-ml-toolkit/README.md#installation) | Source install, core dependencies, optional extras, and testing |
| [Research workflow guide](pharma-ml-toolkit/docs/RESEARCH_WORKFLOWS.md) | Inputs, assumptions, workflow behavior, and limitations |
| [API and module index](pharma-ml-toolkit/docs/INDEX.md) | Public Python modules and symbols |
| [Example notebooks and scripts](pharma-ml-toolkit/examples/) | Reproducible starting points using bundled data |
| [Frontend development notes](pharma-ml-toolkit/frontend/README.md) | React/Tauri Studio frontend architecture and commands |
| [Which part to change](docs/WHICH_PART_TO_CHANGE.md) | Pick the right surface before reading code |
| [Clean-machine install checklist](pharma-ml-toolkit/docs/QA/CLEAN_MACHINE_INSTALL_CHECKLIST.md) | The steps and the record for the unrecorded offline install check |
| [Database operations](docs/DATABASE_OPERATIONS.md) | Safe schema sync, guarded local reset, and database logging policy |
| [Skills ecosystem](docs/skills/README.md) | Project-local Skills, router, agent adapters, validation, and security policy |
| [Contribution guide](CONTRIBUTING.md) | Development, local CI mirror, tests, accessibility, and pull requests |
| [Changelog](pharma-ml-toolkit/CHANGELOG.md) | Version history and recorded verification evidence |

## Repository map

<details>
<summary><strong>Where things live</strong></summary>

```text
pharma-ml-toolkit/           Python package, CLI, examples, and scientific docs
pharma-ml-toolkit/frontend/  React + TypeScript Studio frontend
pharma-ml-toolkit/src-tauri/ Tauri 2 desktop host
pharma-ml-toolkit/legacy/    Retired PySide6 launcher and archival code
src/                         Separate Next.js web console
.agents/skills/              Project-local Skills, router, and curated ECC copies
scripts/                     Repository and web integration tools
tests/                       Web, packaging, and landing-page checks
.github/workflows/           CI, nightly suite, and Windows release checks
download/                    Versioned source archives
```

</details>

## Contributing and citation

Focused bug reports and pull requests are welcome. Read the [contribution guide](CONTRIBUTING.md), [code of conduct](CODE_OF_CONDUCT.md), and [security policy](SECURITY.md). Report security concerns through the policy, not a public issue; do not submit credentials, patient information, or private datasets.

For research, record the exact package version or commit and cite the software using [`CITATION.cff`](CITATION.cff) or GitHub's **Cite this repository** feature. See [GitHub Releases](https://github.com/MrMMA2004/pharma-ml-toolkit/releases) for versioned artifacts.

Distributed under the [MIT License](LICENSE).
