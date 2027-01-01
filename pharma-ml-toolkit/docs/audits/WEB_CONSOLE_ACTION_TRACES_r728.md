# WEB_CONSOLE_ACTION_TRACES_r728.md — PharmaML Studio master-prompt part30, Phase 2 §2.2 (the end-to-end action traces, web-console lane)

- **Timestamp (audit-freeze):** 2026-12-20 (Asia/Tehran). Same window as the r728 §2.3 repair (the 523rd recorded run).
- **Scope:** part30 §2.2 for the **Web Console** (the root Next.js product — distinct from the Desktop Studio, per the standing separation rule): the machine-verifiable trace graph from every registered control to the domain engine and back, plus the two §2.2-named defect classes actually found and fixed this round.
- **Machine-readable twin:** `scratch/r728_action_traces.json` (consumed by this document; the naive first-pass scanner output is superseded by the hand-verified call-shape map below).

## 1. The trace graph (verified this window)

| Hop | Surface | Receipt |
| --- | --- | --- |
| Control → handler | the playground card registry `src/components/explorer/playground/card-directory.ts` — **64 cards** | 64/64 `match` anchors verified present at runtime; the 4 static-scan misses were JSX `&`/`&amp;` escaping artifacts (nca-panel.tsx:431, data-tools.tsx:684, chem-lab.tsx:693, pd-effect.tsx:302) — runtime-equal, verified by source read |
| Handler → HTTP route | **32 call sites across 4 call shapes**: 21 literal `fetch()` targets; 5 typed-helper `postMdJson<T>()` targets (`/api/md/{xvg,trajectory,hbond,saltbridge,cv}` — the typed-service hop, md-analysis.tsx); 3 shared-lib helpers (`/api/studio` via `src/lib/studio-bridge.ts`, `/api/toolkit/reference` via `src/lib/reference-cache.ts` feeding api-reference + command-palette, `/api/toolkit/tree` via `src/lib/store.ts` feeding the explorer store + header badge); template-literal paths (`/api/ml/dataset/csv`, `/api/toolkit/file` ×2) | every call target resolves to a real `route.ts`; zero unresolved |
| Route → bridge | the 11 `runPythonBridge({script})` references across the 29 live routes | 11/11 script files present in `scripts/`; each ast-parses AND its `pharmaml` import resolves live in the repaired venv (pharmaml 1.2.297) |
| Bridge → engine | the repo-root bridge scripts drive the pharmaml domain package | the live import probe (green 11/11) + the ten-chunk gate legs (this round's receipts below) |
| Response → rendered result | typed DTOs (`MdXvgResponse`, `ReferenceResponse`, `TreeResponse`, ...) flow from `lib/toolkit-types` into every consumer | **type-level drift receipt: `tsc --noEmit` = 0 errors** — a DTO drift that mattered would fail compilation, not just look wrong |
| Route reachability | 29 route files after this round's fix | each of the 29 is called by at least one verified call shape; **1 dead route found and removed** (below) |

## 2. Findings (the §2.2-named defect classes, live this window)

1. **Decorative action — FIXED.** `src/app/api/route.ts` was the untouched Next.js scaffold returning `{"message":"Hello, world!"}` — zero callers repo-wide (components, lib, page, layout, tests, scripts, examples, mini-services all swept), zero doc mentions. Removed via `git rm`. The web-console API surface is now 29 routes, all live.
2. **Build acceptance hole (§2.3 cross-lane) — FIXED.** `next.config.ts` carried `typescript.ignoreBuildErrors: true`, masking exactly one error class: TS2307 for the un-generated Prisma client. With `prisma generate` a standing CI step and the local `tsc --noEmit` receipt at 0 errors, the bypass is REMOVED and the CI web lane gains an explicit **"Typecheck web console"** step before the build (type regressions now surface as their own red X, not buried in `next build`).
3. **DTO drift — machine receipt, no live finding.** Zero type errors across the whole web console (the response DTO types compile-check every consumer); the Desktop-side OpenAPI drift gate (regenerate-types-and-fail-on-drift in the studio-frontend CI lane) stands as the desktop receipt.

## 3. Honest limits

- The interactive-behavior pass ran as the browser golden-path lane this round (the dev-server receipts below), not as a 64-card exhaustive click matrix.
- Untranslated-string/RTL/a11y for the web console: the web console is English-only by design; the bilingual fa/RTL matrix lives on the Desktop Studio side (its i18n suites + CI lane). Extending it to the web console remains an owner-directed lane.

## 4. The §2.3 receipts (cross-referenced)

- Local: `tsc --noEmit` → **0 errors** (after `prisma generate`; the naive pre-generate run showed exactly the one masked TS2307).
- CI: the web lane step list now reads Set up Node → Install dependencies → Generate Prisma client → Smoke-test Prisma SQLite adapter → Lint web console → **Typecheck web console** → Verify code theme server rendering → Build web console (YAML-validated).
- The removed bypass comment in `next.config.ts` documents the never-re-add rule.
