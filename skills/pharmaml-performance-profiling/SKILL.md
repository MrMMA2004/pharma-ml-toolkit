---
name: pharmaml-performance-profiling
description: The PharmaML startup/runtime performance lane — profile first (never guess), then convert hot import paths to PEP 562 lazy catalogs and route-level deferrals, re-measure, and guard the lazy-export smoke gate (all __all__ exports resolving).
---

# Skill: pharmaml-performance-profiling

Project-specific skill for the **startup/runtime performance** lane.
Written from the r723 Phase-H evidence
(`pharma-ml-toolkit/docs/audits/STARTUP_PERFORMANCE.md`).

## Triggers

- Startup/import-time regressions (slow first paint, slow sidecar
   readiness).
- A feature request to speed up any runtime path.
- Adding heavy third-party imports anywhere in the import graph.
- CI or vitest slowness traced to module import cost.

## Non-triggers

- ML training time itself (→ the ml lane; `n_jobs` is a scientific
  resource contract, not a web perf knob).
- Bundle/minify questions of the web console (the Next.js surface
  rides its own toolchain).

## Source inspection (read first, in order)

1. `pharma-ml-toolkit/docs/audits/STARTUP_PERFORMANCE.md` — the
   baseline numbers, the conversion pattern, the measured results.
2. The four package catalogs converted to PEP 562 lazy surfaces
   (`ml`, `viz`, `studio`, `chem` — 697 exports resolving through
   `__getattr__`, `__all__` byte-identical).
3. The route-level deferred imports (the `applicability_domain`,
   `datasets`, `artifacts`, `chemistry` routes + the historical
   alias `__getattr__` shim) — the import-inside-handler pattern.
4. The lazy-export smoke gate (the 697/697 resolving check) — this
   is the guard that keeps the conversion honest.

## Step-by-step workflow

1. **Profile FIRST** (the phase's own rule): measure the actual
   import cost / startup time on the live tree before any change —
   `python -X importtime`, `time python -c "import ..."` for the
   sidecar chain, the timing harness shapes in the audit doc. Never
   optimize from intuition.
2. **Identify the hot module boundary** — heavy scientific stacks
   (torch, rdkit, matplotlib) at import time are the known class;
   confirm which ones actually sit on the startup path.
3. **Convert catalogs to PEP 562 lazy surfaces**: module-level
   `__getattr__` deferring member imports, `__all__` preserved
   byte-identical, every export still resolving (identity pins
   preserved through the module `__getattr__` where history
   requires it).
4. **Defer route-level imports into handlers** where the route's
   first use is a request, not startup; keep historical aliases
   alive through the module `__getattr__` shim.
5. **Re-measure the same chain** (before/after in the same units —
   the r723 receipts: sidecar import 3.12s → 2.81s, sklearn 369 →
   276ms, heavy stacks absent before AND after).
6. **Guard it**: run the lazy-export smoke gate (all exports
   resolving) + the full Python battery; a laziness fix that breaks
   an export is a regression, not a win.
7. **Record** the before/after in the audit doc + CHANGELOG with the
   exact measurement commands.

## Safety constraints

- Never trade correctness for startup: deferred imports must not
  change resolution order semantics for identity-pinned exports.
- Never hide import failures inside `__getattr__` (raise honestly
  at first use).
- Startup performance claims require receipts (commands + numbers),
  not vibes — the never-fabricate rule applies to timings too.
- Scientific stacks that ARE needed at startup stay imported
  (measure again after any routing change).

## Tests

- The lazy-export smoke gate (697/697 resolving) — the invariant.
- The full Python suite battery (deferred routes exercised through
  their handlers).
- The relevant frontend lanes when the frontend import graph moves.

## Deliverables

Dated addendum in `docs/audits/STARTUP_PERFORMANCE.md` with the
before/after numbers + the exact measurement commands; the carrier
pins re-trued if the census moves.

## Links

- React render-and-commit (frontend re-render cost):
  https://react.dev/learn/render-and-commit
- React Profiler:
  https://react.dev/reference/react/Profiler
- Vite (the frontend toolchain):
  https://vite.dev/guide/
- PEP 562 (module `__getattr__`) — the Python language mechanism
  the lazy catalogs use.

## Limitations

- Hosted-runner CI timings are noisy; before/after comparisons from
  the same machine/session are the only receipts that count.
- Import-time is the measured axis here; request-time latency has
  its own measurement lane and must not be conflated.

## Escalation rules

- A lazy conversion that would change a public export's identity or
  timing semantics needs the pin-guard battery owner's sign-off
  first.
- If a deferred heavy dependency is later needed eagerly by a new
  feature, re-measure the startup chain and update the audit doc in
  the same change — silent re-eagering is the known regression
  class.
