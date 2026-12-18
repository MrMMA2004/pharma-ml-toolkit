# BATCH A BRIEF — r532-r536, the ML page's five annex lanes (the thirty-rounds firing r532-561 continuing)

You are one of five PARALLEL authoring agents. Each of you authors exactly ONE
complete Persian-locale i18n lane (a "round") of the part27 Phase 6 page-body
long tail. Your specific round/lane/branch is given in YOUR task prompt; this
brief is the shared convention.

## Project context

PharmaML Studio, Tauri desktop app. The frontend is at
`/home/z/my-project/pharma-ml-toolkit/frontend` (React + Vite + TypeScript +
vitest + @testing-library). Phase 6 adds a genuine OPTIONAL Persian locale:
each workflow stage's chrome (titles, descriptions, labels, buttons, busy
labels, table headers, empty states, notes, {0}-slot templates) rides a live
dictionary branch; machine VALUES (numbers, algorithm names, API route paths,
backend error strings, MEASURED reports, request vocabulary keys, column
names from the backend) stay machine — page-local, never localized.
English is the default; Persian is a real translation, selectable at runtime.

The dictionaries: `frontend/src/services/i18n/en.ts` (the `en` const, source
of truth) and `frontend/src/services/i18n/fa.ts` (`fa: Dictionary` — the key
inventory MUST mirror en exactly or tsc fails). The runtime hook
`useTranslation()` and the template filler `fmtN("{0} … {1}", a, b)` live in
`frontend/src/services/i18n/index.ts`.

## The precedent to study FIRST (read all of these before authoring)

1. `frontend/src/features/ml/UnsupervisedLearningLane.tsx` — the r529
   delegated-annex-lane precedent: near the top of the component it binds
   `const unsupervisedStrings = t.mlUnsupervised;` and every chrome literal
   rides a lookup; machine values stay inline.
2. `frontend/src/features/ml/__tests__/MLUnsupervised.i18n.test.tsx` — the
   annex-lane twin precedent: renders the LANE standalone (no page nav),
   mocks ONLY at the network/service boundary, asserts the en chrome from the
   dictionary (frozen anchors), the runtime Persian switch through the
   settings store, the machine VALUES verbatim, plus lane-specific
   interactions (a click drive, a busy label, an empty state) and data
   guards. Copy its structure and mock discipline.
3. `frontend/src/services/i18n/en.ts` — the `mlUnsupervised` branch and the
   `mlAlgorithm` branch (with its JSDoc flight comment): branch shape + JSDoc
   voice. Also `mlAdmet`/`mlDta` for annex-lane key granularity.
4. `frontend/src/services/i18n/fa.ts` — the `mlUnsupervised` Persian branch:
   the translation voice — real Persian prose, ZWNJ (U+200C) where Persian
   orthography requires, the ezafe "ِ" idiom, machine tokens (algorithm
   names, API paths, request keys, English column names) staying Latin
   inside the Persian prose.
5. `tests/test_frontend_i18n.py` lines ~3280-3440 — the mlAlgorithm guard
   trio: `test_the_ml_algorithm_lane_consumes_the_dictionary`,
   `test_the_ml_algorithm_branch_is_bilingual`,
   `test_the_ml_algorithm_ride_is_pinned`. Your three guards follow this
   exact shape (consumes: src pins + re-frozen-literal refusals + lookup
   render-site pins + machine-value pins; bilingual: key-inventory parity +
   English frozen anchors exact + Persian real-translation pins + every fa
   value carries Arabic-script chars; ride_is_pinned: the twin read as
   existence proof + the pin list with en./fa. lookups and one Persian
   anchor string). Also read the staged-guards comment-block voice (search
   "Staged for the tests/test_frontend_i18n.py merge").

## Your four deliverables

1. **The ride** — edit YOUR lane component
   `frontend/src/features/ml/<YourLane>.tsx`:
   - bind once near the component top: `const <yourVar> = t.<branch>;`
   - replace every chrome literal with a lookup; dynamic slots through
     `fmtN(<yourVar>.<template>, …)`.
   - leave a one-line comment at the binding (the mlUnsupervised style).
   - behavior/structure/props/machine values: UNCHANGED. Only literal→lookup.
2. **The twin** — write
   `frontend/src/features/ml/__tests__/<YourLane>.i18n.test.tsx`
   (~300-350 lines, the MLUnsupervised structure, your lane's own services
   mocked at the boundary). The JSDoc header names YOUR round (r5XX, the
   thirty-rounds firing continuing) and the lane + branch.
3. **Staging en block** — `/home/z/my-project/scratch/staging_r5XX/en_branch.txt`:
   the exact text block to insert into en.ts = a JSDoc flight comment
   (naming r5XX, the lane, the frozen-anchor rule, the real-translation
   rule) followed by `  <branch>: { … },` — English values BYTE-IDENTICAL to
   the component's pre-flight literals (JSX entities normalized to the
   rendered character: `&apos;` → `'`, `&rsquo;` → `’`, `&mdash;` → `—`).
   2-space indent, trailing `},`.
4. **Staging fa block + guards** — same dir: `fa_branch.txt` (same shape,
   the Persian twin with its JSDoc comment; real translation) and
   `guards.py` (the three guard functions with the lane path constant and a
   staged-for-merge comment header — the main session appends this to
   tests/test_frontend_i18n.py; the helpers `_read`, `_ts_branch`, `SRC`,
   `I18N`, `FRONTEND` are already defined in that file's top — use them,
   do NOT redefine them; your guard function names MUST NOT already exist
   in tests/test_frontend_i18n.py — grep to check).

## Sanity checks before you finish

- `python3 -c "import ast; ast.parse(open('/home/z/my-project/scratch/staging_r5XX/guards.py').read())"`
  must pass.
- Every lookup key you ride in the component exists in your en/fa blocks
  (the inventories must match key-for-key).
- The re-frozen-literal refusals in your consumes guard must list literals
  that really moved out of the component (grep your edited component to
  confirm each refusal string is GONE).

## HARD RULES

- Edit ONLY: your lane component, your twin file, and the three staging
  files in your staging dir. NOTHING else. NEVER touch en.ts / fa.ts /
  tests/test_frontend_i18n.py / MLPage.tsx / git / any file under
  .credentials/ or upload/ (never read or print secrets).
- Do NOT run vitest/tsc/bun — the dictionaries are merged by the main
  session AFTER the batch; your twin will be run then. Keep types honest so
  the merge compiles.
- No emojis. No placeholder/TODO text. Real Persian only (use ZWNJ
  correctly); machine tokens Latin.
- If your lane component turns out to already ride a dictionary branch
  (search for `useTranslation` in it first), STOP and report — do not edit.

## REPORT (your final message)

Report concisely: the branch name + key count; the frozen-literal count
extracted; the four file paths authored; judgment calls (keys you kept
machine, interactions your twin drives); any risk you see for the post-merge
tsc/vitest (e.g., tricky typing or async behavior your twin guards around).
