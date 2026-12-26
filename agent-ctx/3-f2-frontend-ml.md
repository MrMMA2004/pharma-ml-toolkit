# task 3-f2 — round 762 frontend wave, part 2 of 2 (freeze caps + select view-only + ws notifyState + CPU temp)

scope: /home/z/my-project/pharma-ml-toolkit/frontend (React/Vite + TS). no python
files, no package.json touched by this agent. prior agents' records read before
starting (3-f1-frontend-ml.md — the part-1 wave, all green on arrival lanes).

## arrival state (honesty note)

like part 1 (3-f1), the r762 code for this task ID was ALREADY present in the
uncommitted working tree on arrival — a prior run of 3-f2 had implemented all
six items (r762 prose comments present) but left NO /agent-ctx record and no
verified-green gate. this agent's work: (1) verify every contract item
line-by-line against the live code, (2) close the gaps found (one contract
letter + three missing test lanes — see below), (3) drive typecheck + every
touched-lane suite to green, (4) write this record.

## item-by-item audit (what was in the tree, what this agent added)

- item 1 — VisualizationPage.tsx ~1891: `setReportProgress((prev) =>
  [...prev, payload].slice(-50))` — present, comment present. render reads
  only the tail (count + latest stage at ~3655-3659). GAP CLOSED BY TEST: no
  pin existed — new `VizFreezeCaps.test.tsx` drives the report job lane and
  emits 60 `file.progress` envelopes; the line reads "50 ... latest:
  section-60 (60%)" (capped window, live tail).
- item 2 — handleSelect (~1758-1770): present as view-only —
  `setSelectedArtifact` + `setSelectedDigest(digests[id] ?? null)` (the
  digests map is populated only by the explicit Download button's
  handleDownload → verifiedDownload). the onView path (part17 §3.2 G1
  handleArtifactView → the registry-record panel below the list) intact and
  pinned by VisualizationPage.test.tsx's own View tests. the silent
  re-download class comment present. GAP CLOSED BY TEST: new
  VizFreezeCaps.test #2 clicks Select and asserts NO
  `artifactsApi.download` and NO `saveDownloadedBlob` (spied module), then
  walks to the Export stage and asserts the selected row + its own Download
  button still stand (selection works view-only). NOTE for the next agent:
  the Export stage's stage-level Visualization block legitimately FETCHES
  the figure's bytes for the image PREVIEW (StageVisualizationDownload's
  ArtifactImage effect — the stage-visualization contract, a view lane that
  never writes to disk) — the test pins the disk-write absence there, not
  the preview fetch.
- item 3 — websocket client.ts: the tree already removed the per-envelope
  `notifyState()` (~303, replaced by the r762 comment) and made same-state
  `setState` a no-op return (~374). consumer audit done FIRST per the task:
  `useEventStreamState` (useJobTracking.ts) caches the status object in a
  ref and re-renders only on notifications — its only component consumer
  (StartupGate's ConnectionBanner) reads state/attempts/terminalReason, ALL
  transition-scoped fields; lastSequence is read by NO component (tests
  only, via the `client.status` getter — which still reflects it). the
  JobTracker's onStateChange "open"→refreshNonTerminal sweep now fires only
  on real transitions (restoring §13's own "on every stream (re)open"
  contract — the old per-envelope notifyState had turned it into a per-event
  REST storm). the tree's tests already cover the required assertion (two
  envelopes in one state → zero extra notifications + cursor still moves +
  a real transition notifies); verified green, no gap.
- item 4 — DLPage.tsx ~1817: `.slice(-400)` + comment present. GAP CLOSED BY
  TEST: new MonitorTelemetryCap.test.tsx drives dataset → network → train →
  Monitor and emits 401 training.metrics envelopes; stats line reads "400
  epochs seen · epoch 401/500" (fmtN over en.dlMonitor.statsTemplate) and
  exactly one table row at 401/500.
- item 5 — GenerativePage.tsx ~1278: `.slice(-200)` + comment present. GAP
  CLOSED BY TEST: new OptimizeIterationsCap.test.tsx drives the GA lane
  (Run evolution) and emits 220 iteration.update envelopes; line reads "200
  iteration.update envelopes · last: 50% · cycle-220".
- item 6 — CPU temperature honest presentation (ResourceMonitor.tsx, the
  only renderer of the system route's cpu_temperature block): the tree
  rendered ONE neutral muted line ("CPU temperature not available on this
  host — {provider}: {reason}" through the two new i18n keys
  cpuTemperatureUnavailableHost/HostTemplate in BOTH en.ts (~560) and
  fa.ts (~537), old cpuTemperatureUnavailable key fully retired — no stale
  references) with the error_code as an inline diagnostics tail. GAP CLOSED
  (the contract letter): added `title={error_code}` on the line (the
  hover/AT availability arm — "the error_code available in a title/aria")
  + comment; extended the existing r762 test to assert
  toHaveAttribute("title", "sensor-table-empty") AND added a degrade test
  (older backend, no provider/reason/error_code → the bare host statement,
  no dangling "— ", no title attribute). the existing test already pinned
  the neutral styling (text-[var(--color-muted-foreground)], no
  "destructive" class) and the one-line (not two-line) render.

## files changed by THIS agent (on top of the prior-run tree)

- src/components/system/ResourceMonitor.tsx — the title attribute on the
  unavailable line (+ why comment).
- src/components/system/__tests__/ResourceMonitor.test.tsx — title
  assertion + the bare-degrade test.
- NEW src/features/visualization/__tests__/VizFreezeCaps.test.tsx (2 tests).
- NEW src/features/dl/__tests__/MonitorTelemetryCap.test.tsx (1 test).
- NEW src/features/generative/__tests__/OptimizeIterationsCap.test.tsx
  (1 test).

the three cap suites ride the PkpdFit captured-listener WS-bus harness
(getEventStream mock pushes listeners; the test emits envelopes in act()) —
services mocked at the network boundary only, the page + real payload
parsers + DOM live.

## verification (all green)

- `bun run typecheck` — clean (re-run after every batch).
- the five focused suites (websocket client 23, ResourceMonitor 27,
  VizFreezeCaps 2, MonitorTelemetryCap 1, OptimizeIterationsCap 1): 54
  tests passed.
- full visualization folder: 14 files / 101 tests passed.
- DL subset (DLEvaluate.i18n, EvaluateStageCharts, DLMonitor.i18n,
  DLPagePlumbing, DLTrain.i18n): 5 files / 22 tests passed.
- generative subset (GenerativeGenerate.i18n, GenerativePagePlumbing,
  MetricsLane, RlLane, MctsLane): 5 files / 21 tests passed.
- websocket + system components folders: 16 files / 135 tests passed.
- the closest consumer lanes of the notifyState change: StartupGate,
  StartupGate.i18n, App, useActiveRun, JobCompletionToasts: 6 files / 44
  tests passed. locales.test.ts (en/fa key + placeholder parity — covers the
  i18n keys) + terminology.test.ts: 7 + 5 passed.
- totals across the touched lanes: 399 tests, 0 failures, 0 skips.

## operational note (the same one 3-f1 left — still true)

the sandbox disk watchdog DELETES frontend/node_modules within ~a minute
(disk ~86-89%). countermeasure that worked all round: chain
`bun install --frozen-lockfile && bun run test <files>` in ONE bash
invocation and re-install before each new batch. never two test batches
back-to-back without the install chain.

## incomplete

nothing. all six items implemented (five from the prior run verified
line-by-line, one contract letter closed by this agent), all caps pinned by
component-level tests (the task's "small logic test" bar — the component
structure allowed full DOM-level pins), all gates green. scope notes:
(a) no npm dependency added (harnesses reuse existing mocks only);
(b) the report-progress count line intentionally saturates at 50 for >50
envelope runs (the task's own prescribed cap — the window count, not the
total-event census); (c) parts of the round-762 tree belonging to task 3-f1
(MLPage/ml client/ModelRegistry + the i18n blocks for it) were already
audited green by that agent — untouched here.
