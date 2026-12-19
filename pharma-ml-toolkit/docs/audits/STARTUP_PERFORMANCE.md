# STARTUP_PERFORMANCE.md — PharmaML Studio master-prompt part29, Phase H

- **Timestamp (audit-freeze):** 2026-12-19 01:55 UTC (2026-12-19 05:25 Asia/Tehran).
- **Auditing session:** the 518th recorded run (r723), the four-phase window (D+F+G+H).
- **Baseline:** `67f41b02` (the D+F+G close). VERSION `1.2.296`.
- **Environment:** the QA venv (Python 3.12.16), `-X importtime` over the sidecar's
  `pharmaml.api` import surface — the Phase H rule applied: PROFILE FIRST, targets
  from the baseline (never guessed), before/after published below, no
  correctness/security surface weakened (the auth/origin checks untouched; the
  full test battery green after every conversion).

## 1. The baseline (what the sidecar paid at every startup)

`import pharmaml.api` (the FastAPI app the Tauri sidecar boots): **3.12 s**, of
which `fastapi` itself 0.49 s (the floor) and the rest the route-table wiring +
the EAGER engine imports:

| Chain | Baseline cost | Pulled by |
| --- | --- | --- |
| sklearn (via `pharmaml.application.descriptors`) | 369 ms | the `chem`/`application` import chains |
| pandas | 207 ms | the stores/persistence (the app's own durable infra — needed) |
| the `pharmaml.ml` catalog (`__init__`'s 43 eager submodule imports) | ~1.15 s at first ML import | every `import pharmaml.ml.X` |
| the `pharmaml.viz` catalog (11 plot modules) | 766 ms standalone / 142 ms marginal | every `import pharmaml.viz.X` |
| the `pharmaml.studio` catalog (reports → matplotlib) | ~600 ms ride | every `import pharmaml.studio` |
| the `pharmaml.chem` catalog (16 submodules) | ~700 ms ride | every `import pharmaml.chem.X` |
| torch / rdkit / matplotlib at startup | ABSENT | the historical engine deferrals (held — verified in BOTH traces) |

## 2. The optimizations (the lazy-import conversions, profiled then fixed)

**The four package catalogs → PEP 562 lazy surfaces** (the root-cause class):
`pharmaml/ml/__init__.py` (769 lines → the 348-name `_LAZY_EXPORTS` map),
`pharmaml/viz/__init__.py` (109 names), `pharmaml/studio/__init__.py` (42),
`pharmaml/chem/__init__.py` (198). Every map GENERATED from the previous eager
import blocks (paren + single-line forms, aliases preserved; `__all__`
byte-identical to the eager era). The smoke gate: **all 697 lazy exports resolve
through `__getattr__` — zero failures.**

**The route-level deferrals** (the eager-import seams measured per route):
`applicability_domain` (the measured 672 ms sklearn chain → first-call),
`datasets` (`ml.splits` 342 ms → the split body), `artifacts`
(`ml.persistence` 383 ms → the figure/model registration bodies), `chemistry`
(`application.descriptors` 692 ms → the descriptor/standardize/register bodies +
the historical aliases through a module `__getattr__` so the
architecture-boundary identity pins hold), and the `UseCaseCancelled` exception
imports in `dl`/`generative`/`docking` (a tiny exception class whose eager
import rode the whole 700 ms stack — now resolved at the except-site).

## 3. The before/after (the published evidence)

| Metric | Baseline | After | Δ |
| --- | --- | --- | --- |
| `import pharmaml.api` (the sidecar app import) | 3.12 s | **2.81 s** | −10% |
| sklearn in the startup trace | 369 ms | **276 ms** | −25% (the residue rides `routes.ml`'s `ml.models` import — the recorded follow-up) |
| `import pharmaml.ml` (first ML engine use) | ~1.15 s (43 submodules) | **~2 ms** (lazy map) | the catalog cost removed from first-use |
| `import pharmaml.viz` (first figure lane) | 766 ms (11 modules) | **3.3 ms** | ditto |
| `import pharmaml.studio` / `.chem` | ~600 / ~700 ms rides | lazy | ditto |
| torch / rdkit / matplotlib at startup | absent | absent | the historical deferrals held |

**The residual (honestly recorded, the follow-up queue):** `routes.ml`'s module-
level engine imports (`ml.models` → sklearn, 216 ms), `routes.distributions`'
scipy chain (322 ms — an honest engine dep for the distribution lane), and the
`fastapi` + `runtime` floors (488 + 311 ms — the app's own machinery). Converting
`routes.ml`'s seam is the same mechanical pattern as `chemistry`'s; it is queued
with the rest of the eager-import route list (`dl`'s engine set, `semi_supervised`,
`runs`, `algorithms`, `dta`, `unsupervised`, `reinforce`) as the standing Phase H
continuation — each its own reviewable commit with the same before/after
measurement discipline.

## 4. The correctness verification (no security/correctness regression)

- The architecture-boundary suite (the identity pins over the historical aliases)
  + phase17 consistency: **46 passed** — including the one honest red-first catch
  (the chemistry `_standardize_body`'s `except UseCaseCancelled` needed the
  local import too — caught by `test_the_register_lane_cancellation_translates_
  to_cancelled_job`, fixed in-window).
- The descriptor/catalog/viz/ml-catalog suites: **338 passed**.
- The deferred-route surfaces (applicability + AMR + studio): **133 passed**.
- The API tests over the deferred routes (admet/artifact-provenance/chemistry):
  **34 passed**.
- The lazy-export smoke gate: **697/697 names resolve**.

The Windows/Tauri sidecar cold-start wall-clock (the WebView handshake + the
process launch around this import surface) remains the owner's physical-machine
lane — the same standing boundary the sibling audits record; the import-level
measurement here is the surface this environment can measure honestly.
