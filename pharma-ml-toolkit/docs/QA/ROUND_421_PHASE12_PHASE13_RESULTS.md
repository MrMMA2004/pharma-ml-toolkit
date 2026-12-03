# Round 421 — part25 Phases 12 + 13 (two phases in one round): the dependency policy made executable, and the statistical distributions toolbox (1.2.287 → 1.2.288)

The interactive firing of the master prompt's part25 phase ladder
("Continue MASTER_PROMPT part25 (two phases in a row)"), riding the
04:30 housekeeping firing's recovered environment (the PAT re-spliced
and validated, main ff-synced at `7273e106` with the two dependabot
branches left on their own PRs — not arena/*, absorption not
applicable; the venv pin-verified rdkit 2026.9.1 / torch 2.14.1+cpu;
the dev daemon double-forked green GET / 200 after the port-3000
zombie was swept; the ten-chunk gate re-run 10/10 green on the base
tree; the four-home zip ritual verified all six locations
byte-identical `2e790520…` / 31,030,082 B before any tree change).

## 0. The phase text (verbatim scope)

Phase 12 — LIBRARIES: Reuse. NumPy/pandas/SciPy/scikit-learn/
matplotlib/PyTorch. Evaluate Polars and Numba only as optional extras
after workload benchmarks; statsmodels optional for inferential
statistics. CVXPY only for real constrained optimization and
license/solver review. Do not add arch, PyPortfolioOpt or vectorbt to
core; they target finance/econometrics. Reuse existing
XGBoost/LightGBM/CatBoost; ensure one thread policy. New dependencies
need lazy import, optional extra, license/SBOM and Windows packaging
tests.

Phase 13 — DISTRIBUTIONS: Add Normal, Student t, Chi-square, F,
Binomial, Poisson, Uniform, Exponential and Log-normal via
scipy.stats. Provide valid parameters/support, PDF or PMF, CDF,
PPF/quantile, seeded random sampling and plots. Distinguish discrete
mass from continuous density.

## 1. Phase 12 — the dependency policy (items 69-75) — PASS

`pharmaml/ml/dependency_policy.py` + `tests/test_dependency_policy.py`
(34 tests) — the governance clause as executable code:

- **item 69** — `CORE_STACK` + `core_stack_report()`: the six reused
  foundations each verified importable, versioned, licensed, and
  resolving to EXACTLY ONE installed distribution (the
  no-duplicate-install proof — the provider walk reads the installed
  metadata; a vendored second copy would show as two). The pyproject
  core carries the foundations and never the optional extras (the
  test pins both directions).
- **items 70-72** — `OPTIONAL_EXTRAS`: polars (lazy/streaming ONLY —
  the DataFrame migration is forbidden and the scoping rule says so),
  numba (profiled hot loops only, after the before/after benchmark;
  the first-run compile + Windows packaging caveats stated), statsmodels
  (the inferential/diagnostic surfaces scipy lacks), cvxpy (REAL
  constrained optimization behind a solver/license review). Each
  declared in `pyproject [project.optional-dependencies]` with the
  admission gate + scoping rule + build-size note in the comment;
  `require_optional_extra()` is the lazy-import contract (import
  inside the caller, the typed `DependencyError` with the exact pip
  command on absence — the test simulates the absent wheel through
  the import hook, so the gate never depends on the live venv).
- **item 73** — `FORBIDDEN_CORE` (arch, PyPortfolioOpt, vectorbt —
  finance/econometrics) scanned across the three durable surfaces
  (pyproject core dependencies, the Windows installer requirements,
  the shipped SBOM components); the scanner demonstrably CATCHES a
  poisoned fixture in each surface (the tests' fixtures).
- **item 74** — `BOOSTING_STACK` + `boosting_thread_policy_report()`:
  the three engines reused (never re-installed), each engine's
  thread-count parameter (`n_jobs` / `num_threads` / `thread_count`)
  exercised by the tiny-fit DLL smoke at ONE thread — the run is the
  claim, never the accuracy of a one-round two-row fit; the
  no-oversubscription policy statement (the effective count, `-1`
  only as the user's explicit choice) + the Windows CI lane named as
  the full DLL matrix.
- **item 75** — `NEW_DEPENDENCY_CHECKLIST`: the five admission gates
  (optional_extra / lazy_import / license_sbom / build_size /
  missing_dep_tests), each `passed=None` until evidence lands (an
  unproven gate is never a pass); `new_dependency_checklist(name)`
  returns the checklist for any candidate name with the name
  validated.

## 2. Phase 13 — the distributions toolbox (items 76-79) — PASS

`pharmaml/ml/distributions.py` + `tests/test_distributions.py`
(78 tests) + the API family + the frontend lane:

- **item 76** — the nine families: seven continuous (normal,
  student_t, chi_square, f, uniform, exponential, lognormal) + two
  discrete (binomial, poisson), each a `DistributionSpec` with its
  parameters' validation rules, its support and its units/scale
  statement.
- **item 77** — `validate_parameters` (every invalid shape named,
  per-kind defaults resolved — the poisson's rate defaults 1.0, not
  the normal's location 0.0), `density_or_mass` (the PDF/PMF at
  points), `cdf_values`, `quantiles` (the PPF; probabilities bounded
  [0,1]), `sample_values` (seeded rvs; the count parameter is `size`
  so the binomial's `n` never collides — the collision was found by
  the tests and the rename documented in-code).
- **item 78** — the separation as the API's own shape: the `measure`
  field ("density" | "mass") + the units statement ride every
  evaluate response; the property tests prove the PDF integrates to
  1 (numerically, all seven continuous families), the PMF sums to
  exactly 1, the CDF/PPF round-trip holds exactly for continuous
  families and as the honest step-function inequalities for discrete
  ones (cdf(ppf(p)) >= p), and a density > 1 is legal (the normal
  at sigma=0.2 peaks at ~2.0 — never read as a probability).
- **item 79** — `distribution_summary` (the moments with honest
  `None` where the family defines none: t(df<=1) has NO mean,
  F(dfd<=2) has NO mean; the lognormal's mean always above its
  median), `sample_diagnostics` (the moment comparison + the
  goodness-of-fit: Kolmogorov-Smirnov for continuous, the pooled
  chi-square for discrete with the expected-count rule — an
  insufficient sample is the honest "insufficient" verdict with the
  reason, never a fabricated p-value), `plot_distribution` (the
  histogram-vs-curve / stems-vs-frequencies figure through the lazy
  headless layer, byte-reproducible; stats computed first — the
  no-path call never needs matplotlib).

## 3. The API family + the frontend lane

`/api/v1/distributions` (`routes/distributions.py`): GET the catalog;
POST evaluate / quantiles / sample / summary / diagnostics — all
sync-only (one frozen distribution + vector math, the
model-evaluation precedent). The OpenAPI contract re-exported
(210 paths / 161 schemas) after the `SampleRequest` name collision
with the generative route made the export hash-seed-unstable (the
r419 anti-collision rule: unique `Distribution*Request` prefixes; the
export verified stable across repeated processes). The 422s carry
the backend's own named-parameter messages verbatim.

The frontend: `services/ml/distributions.ts` (the runtime parsers'
narrowing discipline, honest-null moments never coerced) +
`features/ml/DistributionsLane.tsx` (the nine-family select grouped
continuous/discrete, the dynamic parameter inputs with the rules
stated, the evaluation table with the density/mass column header
painted per family — item 78 as the lane's visual language — the PPF
quantile line, the seeded sample with its moment comparison + GOF
verdict, the honest "not defined" rendering) + the vitest suite
(7 tests). The vitest consolidated suite: **131 files / 909 passed**
(+7 over the r420 baseline), run from the outside-the-tree escape
copy after the sandbox's node_modules reaper returned (the r419
escape precedent; tsc 0).

## 4. The gates

- ruff whole-tree clean (the 85 exec-bit drifts swept — the rollback
  restored old modes, the r419 EXE001 class); mypy 340 files clean;
  the doctests 936 passed + 3 env-skips (939 collected with the two
  new module doctests); the version-carrier lockstep green at
  1.2.288 (ten text carriers + the SBOM component + the FEATURES
  freeze stamp); the architecture-hygiene suite 470/470; the
  contracts suite 6/6 (twice-stable export); the api lane green with
  the new family (the full ten-chunk gate re-run on the terminal
  tree below); the d-e letter leg 790 green (both new backend suites
  ride it); the consolidated vitest 909/909 + tsc 0 (the escape
  copy).

## 5. The measured totals

- The collection (repo-wide `pytest --collect-only`): **9,552 =
  8,613 backend + 939 doctests** (+128 over the r419 9,424: the
  distributions suite 78 + the dependency-policy suite 34 + the API
  family 14 + the two module doctests).
- The vitest: **909 over 131 files** (+7, the DistributionsLane
  suite).
- The census walk replica at the terminal: **2,170 files / 673,768
  lines** (measured after every tree change landed; the same-width
  rule held for the §6 size truthing below).

## 6. The ship

The carrier bump **1.2.287 → 1.2.288**; the shipped
`pharma-ml-toolkit-v1.2.288.zip` = **31,080,475 B** — six homes
byte-identical and the offsite (the 288 joining the 285/286 survivors,
nothing padded). The full sha256 of the shipped bytes lives in the
round's worklog + the counter — outside this archive, per the
self-reference rule (a sha claimed inside its own container can
never converge: writing the digest changes the bytes the digest
names; this doc carries the SIZE, which converges at fixed width).
**NO release/tag** (the part25 rule; **v1.2.276 stands**) — 1.2.288
is a dev-only carrier bump.
