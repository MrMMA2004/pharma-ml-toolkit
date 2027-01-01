# Test profiles (Part 5, incremental)

Run the Python commands from the toolkit root. Use separate virtual environments
for each profile; start with `python -m pip install -r requirements.txt`,
`python -m pip install --no-deps -e .`, then the packages listed below. The
commands are **named targeted profiles**, not assertions that the entire backend,
GUI, or release is covered. Record passes, failures and skips separately.
`requirements.txt` remains the pinned core stack; optional version pins below
are the versions exercised in this phase, not claims about every supported version.

| Profile | Additional dependencies | Targeted command |
| --- | --- | --- |
| Core backend | `pytest==9.0.2`; no GUI, RDKit, Mordred, Meeko or gemmi | `python -m pytest tests/test_data_loading.py tests/test_pk.py tests/test_conformal.py -o addopts="-q --tb=short"` |
| scikit-learn compatibility | pytest; core pins with a deliberate `--no-deps` replacement of scikit-learn to 1.3.0, 1.5.2 or 1.8.0 in separate environments | `python -m pytest tests/test_estimator_compatibility.py tests/test_conformal.py tests/test_conformal_classification.py tests/test_label_conditional_conformal.py tests/test_coverage_diagnostics.py -o addopts="-q --tb=short"` |
| Cheminformatics | pytest; `rdkit==2026.9.3`, `mordred==1.2.0` | `python -m pytest tests/test_descriptors.py -o addopts="-q --tb=short"` |
| Docking preparation | pytest; `rdkit==2026.9.3`, `meeko==0.8.0`, `gemmi==0.7.5` | `python -m pytest tests/test_docking_prep.py -o addopts="-q --tb=short"` |
| Retired PySide6 UI (archival tests) | From the toolkit root, install `python -m pip install -e '.[gui-test]'`; pinned CI versions in workflow; `matplotlib==3.10.9`; OS Qt/GL libraries. This does not test the supported React/Tauri Studio. | `QT_QPA_PLATFORM=offscreen PYQTGRAPH_QT_LIB=PySide6 python -m pytest legacy/tests_ui/test_molecular_dynamics_page.py legacy/tests_ui/test_main_window.py -o addopts="-q --tb=short"` |
| Notebook and provenance | pytest; pinned RDKit; `nbformat` | `python -m pytest tests/test_data_provenance.py tests/test_notebook_variants.py tests/test_docs_index.py -o addopts="-q --tb=short"`; `python tools/build_example_data.py --check` |
| RDKit drawing (headless) | pytest; pinned `rdkit`; the system library `libXrender.so.1` (and `libcairo` when the wheel needs it) | Without that library the drawing tests skip with the library named in the reason. A skip is not a pass; install the library before you claim the drawing lane ran. |
| Web integration/parity | Full monorepo, Bun, Python core and pytest; RDKit and matplotlib plus system Xrender libraries for bridge rendering; some probes also depend on local scratch scripts and may write temporary probe output | `python -m pytest tests/test_web_parity.py tests/test_version_carriers.py -o addopts="-q --tb=short"`; web build/lint separately from repository root using the commands in CI |
| Standalone release ZIP | Isolated extraction, pytest, pinned RDKit and `nbformat`; no Git or web tree | See [standalone testing](STANDALONE_TESTING.md) for the explicit `--standalone-release` selection. |
| Full source/release | All required optional stacks, platform/system libraries, Bun, real release inputs, and engine runtimes | `python -m pytest` is a starting point, **not** a complete release validation by itself. Run the other profiles, archive verification and engine checks separately; see the audit for remaining blockers. |

Use `python -m pip install -c requirements.txt ...` for optional package pins to
avoid silently changing the core stack. Installing the retired Qt test wheels
alone does not supply system GL libraries; offscreen mode still loads Qt's
native libraries.
The docking preparation profile exercises Meeko-backed preparation, not docking
engine execution. Running engine mocks or checking binary hashes is not a real
engine invocation.

The root CI workflow currently includes a focused core matrix, chemistry and
docking-preparation selections, React/Tauri frontend tests and build, a separate
focused selection for the retired PySide6 source, and a web-console build. The
archived Qt job does not validate the current desktop app. The broader notebook,
web-parity, full legacy-Qt and full source/release profiles are not implied by
those jobs. For observed results and unexecuted work, see
[Part 5 audit](PART5_PHASE0_AUDIT.md).

## Windows bundled-engine smoke

CI invokes `python tools/windows_engine_smoke.py` on Windows: it verifies bundled
binary hashes, invokes AutoGrid4 and AutoDock4 help only, and attempts a Vina
docking run on deliberately artificial tiny PDBQT geometry. It checks process
exit, a finite score and a pose record, not chemical or biological validity,
reproducibility across engines, or the toolkit runner. Logs and CI results, not
this description, establish what actually ran. AutoGrid4 and AutoDock4 map
generation and docking require separate validation. The script requires Windows.

## Studio frontend component-lane timing flakes

The Studio frontend component lane (`.github/workflows/ci.yml`, job
`studio-frontend`) has recorded false reds on hosted runners. This is the
record, so a future failure is read against it instead of guessed at.

- **What failed.** A different set of vitest legs on each run: 3, then 2, then
  3, then 7 legs across the fires recorded for v1.2.265. The set was never the
  same twice, and the same tree was green locally and green on a re-run.
- **Why.** Runner load, not a code change. Those legs run past vitest's 5 s
  default timeout when the runner is busy.
- **What the lane does now.** The CI invocation passes
  `--testTimeout=30000 --hookTimeout=30000`. The local lane keeps the fast-fail
  default, and no assertion is weakened anywhere.
- **Where it is recorded.** The comment on that step in `ci.yml`, and
  `worklog.md` round 334 (the post-ledger flake) and round 397 (the change).
- **What this does not prove.** A green component lane does not prove the legs
  are fast. The lane publishes no per-test durations, so the headroom is a
  known choice, not a measurement of every run.

## Two results that move with the machine

> **Correction (part34 Phase 1.3, 2026-12-24):** the paragraphs below record
> the 2026-11 drift and its 2026.9.1 resolution. The current pins across
> `requirements.txt`, `packaging/windows/installer-requirements.txt`, and every
> CI workflow are `rdkit==2026.9.3` (pinned by
> `tests/test_dependency_pins_in_sync.py`); the 2026.9.1 narrative is kept as
> history.

Both cases were read from the 15 Dec 2026 Nightly logs. Neither is a code
change; both are results that only one machine state produces.

- **The pareto front size: one RDKit build, one answer (resolved).** The
  seed-42 druglike run read `7 of 36` on one machine and `8 of 35` on the
  nightly runner. The cause was the RDKit build, not the seed.
  `requirements.txt` and every CI science lane install rdkit 2026.9.1, but
  `packaging/windows/installer-requirements.txt` (which the Nightly's heavy
  lane installs) had drifted to 2026.9.3, under a comment that called it a
  normalized spelling of 2026.09.1. Installing each build in turn reproduces
  each reading exactly, and the suite was stable across six `PYTHONHASHSEED`
  values on one build. The 2026.9.3 build rejects one generated molecule and
  removes one band tie, so the pool goes 36 to 35 and the front 7 to 8.

  The project ships **2026.9.1**: every CI lane, the verified numeric
  spot-checks and the QA record were probed on it. The installer pin is back
  at `rdkit==2026.9.1`, so the tested stack and the shipped stack match.
  `tests/test_cli_features.py` asserts `7 of 36` exactly and fails on an
  unrecorded build. `tests/test_dependency_pins_in_sync.py` fails if the
  optional rdkit pin in `requirements.txt` and the installer pin differ
  again.
- **Cooperative cancellation.** Two API tests expected a cancelled job and got
  `COMPLETED`: `test_population_cancel_never_failed` and
  `test_cancellation_lands_between_adam_steps`. They passed in the focused API
  lane and failed in the loaded full-suite shard. The cause is the race, not
  the state machine: the 201-time, 20 000-subject population run finished in
  about 0.8 s, so the cancel request arrived after the job ended, and a job
  that ends first reports `COMPLETED`. Both cases now use the route's own
  maximum workload so the cancel lands while the job runs, and the population
  case fails loudly if the job never reported `RUNNING`. The assertion stays
  strict: an accepted cancel must end `CANCELLED`.

## The API surface lane installs no optional wheels

- **A new route answered 500 there.** On the PR merge run `49491068488`, the
  runtime probe found `POST /api/v1/chemistry/structure/svg` at 500. That lane
  installs `.[api]` and no RDKit. `pharmaml.chem.depiction` imported RDKit bare,
  so the absent wheel came out as an `ImportError`, and the app had no typed
  answer for it. The module now raises `DependencyError`, which the app maps to
  422 with the pip hint. `tests/api/test_chemistry_structure_svg.py` blocks the
  RDKit import and pins that 422.
- **The drawing tests need a system library.** RDKit's `MolDraw2D` loads
  `libXrender.so.1`. A machine without it fails the tests that need a real SVG
  (5 of 8 here); the runner has the library. The other three tests, including
  the absent-RDKit case, pass without it.

## Optional pins in requirements.txt

- The commented pins in `requirements.txt` are starting hints. The installer
  file is the shipped stack and it receives the dependency bumps. The science
  pins (rdkit, mordred, meeko, gemmi, xgboost, lightgbm, catboost) must match
  the installer, and `tests/test_dependency_pins_in_sync.py` fails otherwise.
  Eight helper hints may lag and are listed in `_HINT_ONLY`: fpdf2, httpx,
  matplotlib, numba, pillow, pyqtgraph, pyside6, selfies. A second test reads
  the literal rdkit pins in `ci.yml` and `nightly.yml` and requires the
  installer's build.

For interrupted release publication, see
[read-only recovery inventory](INTERRUPTED_RELEASE_RECOVERY.md).

The Windows docking integration job also uses the toolkit's `run_vina`,
`run_vina_batch`, `write_gpf`, `write_dpf`, and `run_autodock4` on synthetic
fixtures. The AutoDock4 case includes a valid `C`/`OA` receptor, verifies
AutoGrid4 map generation and a finite binding-energy result, and separately
confirms that a raw `O` atom type is refused before AutoGrid4 creates maps.
This tests the reported failure class; it does not infer a chemically valid
`OA`/`OS` assignment for an arbitrary receptor. Users must reprepare an
incorrectly typed receptor from its original PDB through the Meeko preparation
path. These fixtures are not a real receptor or ligand, and neither scientific
validity nor input/engine reproducibility has been established. Vina batch
captures console output as its log rather than relying on the unsupported Vina
1.2 `--log` option. A two-file pose/log promotion is not crash-atomic. Resume's
existing-file heuristic does not verify inputs or provenance: use a new output
directory if the configuration, ligand, receptor, engine or seed changes.

### AutoGrid and Vina geometry

The same `GridBox` historically writes `npts` to AutoGrid but uses
`(npts - 1) * spacing` for Vina. The bundled AutoGrid test showed `npts 30`
produces a map with `NELEMENTS 30` and 31 grid points; `npts 21` was silently
reduced to `NELEMENTS 20`. Other engine builds may differ. To explicitly request
the predicted AutoGrid span as Vina kwargs for **positive even** `npts`:

```python
from pharmaml.docking.preparation import GridBox
box = GridBox(0, 0, 0, npts=(30, 30, 30), spacing=0.375)
legacy = box.as_vina_kwargs()                         # 10.875 Å, unchanged
matched = box.as_vina_kwargs(convention="autogrid")   # 11.25 Å
```

The opt-in rejects odd/invalid values, but it predicts rather than validates an
engine map: inspect `NELEMENTS`, `SPACING` and `CENTER` in that actual map,
including engine size limits and any precision effects. `write_gpf` warns on
odd npts but preserves the requested file. Existing `size`, `compute_grid_box`,
and `dock_smiles_array` defaults remain unchanged; the opt-in does not silently
update them. Changing the search box can change docking results. Neither toy
geometry nor matching dimensions validates scientific docking accuracy.
