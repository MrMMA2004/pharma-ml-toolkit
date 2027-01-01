# PK/PD chart contract (part25 Phase 7)

**Status**: registered — the master prompt's item 45. This document is
the machine-checked contract every PK/PD workspace chart is trued
against. The API side is pinned by `tests/api/test_pkpd_chart_contract.py`,
the page side by `tests/test_pkpd_chart_contract.py` and the vitest
suite (`frontend/src/features/pkpd/__tests__/ConcentrationTimeCharts.test.tsx`,
`SensitivityTornadoCard.test.tsx`).

## The unit convention

The workspace's own parameter labels state it: `CL (L/h)`, `V (L)`,
`ka/ke (1/h)`, `dose (mg)`. The coherent derived units are therefore
**time in hours (h)** and **concentration in mg/L** (`c0 = dose/V`,
`dose_per_volume` is mg/L directly, PBPK `dose_mg` over L-scale
compartments). The PD effect carries the model's own Emax scale
(`e0 … e0 + emax`) — no unit conversion, labelled `model units`. The
sensitivity elasticity `d ln(PK)/d ln(p)` is **dimensionless**.

## The concentration-time family (Stage 5 / Stage 7)

| Endpoint | X (field mapping) | Y (field mapping) | Units (X → Y) | Series | Scale | Chart type |
| --- | --- | --- | --- | --- | --- | --- |
| `POST /api/v1/pkpd/iv-bolus` | `times[i]` (the response's own grid) | `concentration[i]` | h → mg/L | one (`concentration (mg/L)`) | linear | line+markers |
| `POST /api/v1/pkpd/bateman` | `times[i]` | `concentration[i]` | h → mg/L | one | linear | line+markers |
| `POST /api/v1/pkpd/superposition` | `times[i]` | `concentration[i]` | h → mg/L | one | linear | line+markers |
| `POST /api/v1/pkpd/pbpk` | `rows[i].time` | `rows[i].C_plasma` | h → mg/L | one (`C_plasma (mg/L)`) | linear | line+markers |
| `POST /api/v1/pkpd/pd` | `concentration[i]` | `effect[i]` | mg/L → model units | one (`effect (model units)`) | linear | line+markers |
| `POST /api/v1/pkpd/population` (sync body / job REST result) | `times[i]` | `summary.mean[i]`, `summary.p5[i]`, `summary.p95[i]` | h → mg/L | three: `mean` solid, `p5`/`p95` dashed | linear | line+markers + legend |
| `POST /api/v1/pkpd/ode` | `times[i]` | the NCA column / first state at `[i]` | h → model units | one | linear | line+markers |

Rules every lane obeys (the no-fabrication contract):

1. **The chart's X is the response's own grid** — the exact times the
   backend evaluated. Never the UI's request-side grid (which may be
   edited while a job runs), never an array index.
2. **Exact pairs only** — the strict parsers refuse mismatched series
   lengths as transport errors; the pair zipper drops positions where
   either entry is non-finite. A missing Y is never fabricated as 0.
3. **Sorted ascending by X for the line** — the API answers in the
   request's order (verbatim); the chart sorts the pairs so an
   unsorted grid never zigzags. Each point keeps its own measured Y —
   a presentation order, never a recomputation.
4. **Two finite points minimum** — a single-point answer draws the
   honest minimum message instead of a fabricated curve.
5. **Units on the axes, model in the caption** — `time (h)`,
   `concentration (mg/L)`, `effect (model units)`; each result caption
   names the model family and the endpoint.

## The sensitivity tornado (Stage 4, PK-4)

| Endpoint | X | Y | Units | Series | Scale | Chart type |
| --- | --- | --- | --- | --- | --- | --- |
| `POST /api/v1/pkpd/sensitivity` | `rows[*].Value` (SIGNED elasticity) | `rows[*].Parameter` | dimensionless (`d ln(PK) / d ln(p)`) | one horizontal bar per parameter | linear | horizontal bar tornado |

Rules:

1. **Signed effects on X** — the elasticity sign is the science; the
   bars colour by sign and the axis title states the quantity and its
   dimensionlessness.
2. **Zero baseline** — the x-axis carries `zeroline` plus an explicit
   full-height line at elasticity 0 (the no-effect reference every bar
   is read against).
3. **Ranking** — the backend's own rows sorted by `|Value|`
   descending; plotly draws bottom-up, so the reversed order puts the
   biggest effect at the top.
4. **The rows are the engine's** — the UI never recomputes an
   elasticity; the `sa.csv` schema fields (`QuantityPath`,
   `Parameter`, `PKParameter`, `Value`) ride verbatim, and the
   cumulative-0.9 `thresholded_rows` subset is the engine's own
   filter.

## Reproduction

`python tools/pkpd_stage4_probe.py` traces every family's raw JSON
through the real app (the same routes the UI calls) and prints the
field-level evidence this contract is trued against.
