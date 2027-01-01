# PART23 — Stage D Baseline (Phase-0, read-only) and Acceptance Record

**Directive:** "PharmaML Studio — Evidence-Gated Functional Recovery, Scientific
Validation, GPU Enablement, and Systematic UI Engineering"
(upload/MASTER_PROMPT part23.txt, 2,282 lines). Stage D = "UI/UX and branding":
PHASE 6 (§6.1 workflow structure, §6.2 whitespace, §6.3 editable suggestions,
§6.4 scientific explanations) + PHASE 7 (§7.1 SVG verification, §7.2 visual
identity, §7.3 actual EXE/MSI verification).
**Round:** R405. **Status discipline:** every requirement ends PASS / PARTIAL /
FAIL / BLOCKED / NOT APPLICABLE — never "implemented" as an acceptance result.

---

## D.0 Baseline state (recorded 2026-12-02, read-only audit, before any edit)

| Fact | Value |
|---|---|
| Branch / HEAD | `main` @ `06ae2973` (the r404 close-out terminal; tree byte-clean) |
| Source version | `1.2.274` — all twelve carriers agree (VERSION, pyproject, `__init__`, frontend `version.ts` + `package.json`, `tauri.conf.json`, `Cargo.toml`, the `version_info.txt` string pair AND numeric quadruple, sbom, FEATURES freeze stamp, root README badge, web `SHIPPED_TOOLKIT_VERSION`) |
| Latest published release | `v1.2.265` (no release after it — Stage F requires explicit authorization) |
| Test collection | 8,991 items over 520 files (the r404 pin) |
| Frontend suites | vitest 735/735 over 103 files (the r404 pin) |
| Ship | v1.2.274 six-home byte-identical 29,579,840 B sha `eb57faf8…` |

## D.1 §7.1 — the authoritative SVG: located and verified

| Fact | Value |
|---|---|
| File | `upload/Design System.svg` — 19,899,234 B, mtime 2025-11-30 21:40 |
| Structure | 8,900 × 10,012 viewBox design canvas, **vector-only** (0 embedded `<image>` elements; all text is glyph-outline paths) |
| Rendered inspection | cairosvg rasterizations: full canvas + the header band + the direction row + the SYSTEM INDEX + the prototype shell + the nav mark at 10× |
| Self-identification | breadcrumb "PHARMAML STUDIO / SYSTEM 01 / DESKTOP RESEARCH SOFTWARE"; headline "A clearer path from molecules to evidence."; "Mineral — a precise, quiet interface for computational pharmacology. Designed for long sessions, dense data and reproducible scientific workflows." |
| Direction selection | "Three directions. One scientific foundation." — **01 / MINERAL = "Selected — evidence before decoration"** (IBM Plex Sans + JetBrains Mono, "cool mineral neutrals, deep teal actions and flat, layered surfaces. Compact 36 px controls; 1 px rules; 6 px corners"); 02 / SPECTRAL (indigo/paper) is the documented alternative, NOT selected; "Why Mineral wins: semantic teal separates actions from data; cool neutral surfaces reduce competing contrast" |
| Principles | 01 Scientific clarity ("Data first. Quiet chrome. Distinct train, validation and test semantics."), 02 Predictable depth ("Home → Workspace → Workbench"), 03 Reusable by design ("One canonical component. State variants. Semantic theme aliases."), "Never hide a missing dependency." |
| Prototype | full app shell mock: ink sidebar with the hourglass mark + "PharmaML Studio" wordmark, top search (Ctrl K), nine-card home, dark-variant shell with deep-teal active nav pill |
| **Logo mark geometry** | a **stroked teal hourglass**: top bar, bottom bar, diagonals crossing at the center (≈52 × 40 units at canvas scale, stroke ≈ 3 units, teal `#076F73` on light / turquoise `#79D9CF` on dark), wordmark "PharmaML Studio" in ink `#14232C` (sampled exactly) |

### D.1.1 The extracted authoritative palette (hex histogram over the whole canvas)

| Role | Hex (canvas frequency) |
|---|---|
| Ink (primary dark / text) | `#14232C` (490) with ramp `#1B2C35` (35), `#263A45` (21), `#0D1B23` (21) |
| Slate secondary text | `#4D6572` (208); muted icons `#697F8A` (195) |
| Borders / steel | `#CCD8DE` (196), `#A9BCC6` (143) |
| Cool surfaces | `#DCE6EB` (192), `#EAF0F2` (56), `#F4F7F8` (42), canvas page `#F5F5F5` |
| **Primary teal (actions)** | `#076F73` (114) with deep ramp `#06494E` (18), `#05565B` (2) |
| Turquoise highlight | `#79D9CF` (92), tint `#A0E9DF` (3), pale tint `#E3F3F1` (17) |
| Danger | `#B33840` (78) with tints `#FFADB1` (78), `#FCECEE` (1) |
| Chart categorical (2× each — Okabe-Ito family) | `#0072B2`, `#D55E00`, `#009E73`, `#CC79A7`, `#5048A5`, `#246C48`, `#805400`, `#172F43`, `#05565B` |

## D.2 The mismatch inventory (what Stage D corrects; theme architecture preserved)

| Carrier | Baseline (r404) | Authoritative (the SVG / Mineral) | Disposition |
|---|---|---|---|
| Logo + desktop icon (`packaging/windows/assets/logo_1024.png` + `pharmaml.ico`) | **green** growth-arrow mark (sampled ≈ `#2EA353` family) | Mineral teal `#076F73` identity | regenerate from the authoritative palette, mark geometry = the canvas hourglass |
| Navigation branding (`App.tsx` header) | generic plus-cross glyph in a teal rounded square | the canvas hourglass mark + ink wordmark | replace with the Mineral mark component |
| `--primary` (light) | `oklch(0.596 0.145 163.225)` — saturated green-teal, hue 163 | `#076F73` — deeper, cooler teal (hue ≈ 199) | re-derive |
| Light surfaces | pure white `oklch(1 0 0)` background, hueless grays | `#F4F7F8` page, `#FFFFFF` cards, cool borders `#CCD8DE` | re-derive |
| Dark surfaces | hueless grays (0.145/0.205/0.269) | ink ramp `#0D1B23` / `#14232C` / `#1B2C35` / `#263A45`, foreground `#EAF0F2`, highlight `#79D9CF` | re-derive |
| Danger | `oklch(0.577 0.245 27.325)` bright red | `#B33840` deep mineral red | re-derive |
| Corner radius | `--radius: 0.625rem` (10 px) | "6 px corners" | `0.375rem` |
| Typography | `ui-sans-serif, system-ui, …` (no brand font) | IBM Plex Sans + JetBrains Mono | bundle via @fontsource (OFL), CSP `font-src 'self'` respected |
| Default chart palette | teal-first 5 vars (data tinted like actions) | Okabe-Ito categorical (data ≠ actions — "semantic teal separates actions from data") | re-derive; the `.charts-cvd` opt-in keeps its semantics |
| Favicon / splash | none (index.html has no favicon link; empty `#root` white flash) | the mark on the ink surface | add favicon.svg + an ink Mineral splash inside `#root` |
| ICO resolutions | {16, 32, 48, 64, 128, 256} (multi-res valid) | same family, regenerated from the new master (+24 px layer) | regenerate + verify |

## D.3 §6.2 baseline width census (grep over `src/features`, `src/app`, `src/components/layout`)

| Constraint | Sites | Where |
|---|---|---|
| `max-w-7xl` (1280 px) | 9 | shell header, Datasets, DL, Docking, Generative, Introduction, ML pages |
| `max-w-5xl` (1024 px) | 3 | MD, PKPD, Visualization pages |
| `max-w-3xl` (768 px) | 7 | inner prose/form lanes |
| `max-w-md` (448 px) | 2 | small inner blocks |

At 1920 × 1080 the `max-w-7xl`/`max-w-5xl` main containers leave ≈320–448 px
blank on each side — exactly the "huge left/right blank areas" PHASE 6 §6.2
forbids at 1440p and larger. Disposition: the shell and every workspace main
container widen to `max-w-screen-2xl` (1536 px) with fluid padding; inner prose
lanes keep a readable measure; multi-column lanes move to responsive grids.

## D.4 §6.3 baseline parameter-field inventory

| Field family | Baseline state | Suggested values wired this stage |
|---|---|---|
| Grid Box spacing | chips + custom input (Stage C §4.2) | already compliant (kept; the canonical pattern it inspired) |
| DL epochs / batch size / learning rate | raw number inputs (`DLPage` ~964–966), no suggestions | epochs 20/40/60/100/200; batch 16/32/64/128; lr 0.001/0.003/0.01/0.03/0.1 (log space, the tune schema's own bounds) |
| ML CV folds / seed / splits / estimator params | numeric inputs (the params table `MLPage` ~186–280), no suggestions | folds 3/5/10; seed 0/42/123/2024; per-key estimator suggestions from the params table's own ranges |
| Fingerprint radius / bits | to locate in the chemistry lane | radius 0–3 (default 2); bits 512/1024/2048/4096 |
| Docking exhaustiveness / MD analysis options | raw inputs | exhaustiveness 8/16/32/64; MD window/stride suggestions from the lane's own defaults |

Each wired field carries: display label, one-line scientific explanation
(§6.4), default, suggested values, valid range, unit where applicable — with
backend validation unchanged (the frontend range hints mirror the backend's
pydantic contracts; a typed out-of-range value shows an honest error, never a
silent discard).

## D.5 §6.1 nine-workspace structure audit (verified this round)

Audited 2026-12-01 by reading each workspace's page source. The two
Stage-D-owned lanes (introduction, visualization) were audited against
their landed edits; the other seven were audited READ-ONLY and
tolerantly — their agents were editing them concurrently, so each row
states what was verifiable at read time (two lanes visibly mid-flight;
noted inline, never guessed). The house pattern checked per row:
numbered `StageHeader` lanes, parameters grouped per stage card, the
shared ErrorBanner / JobRunCard / busy-state vocabulary, consistent
`text-xs text-[var(--color-muted-foreground)]` input labels, no fake
controls, and inputs preserved when a request fails (verified by
reading every `catch` block — they set error/busy state only, never
input state).

| Workspace | Lane sequence actually implemented | Progression & parameter grouping | Labels · loading · errors | Dead controls · inputs on failure | Disposition |
|---|---|---|---|---|---|
| introduction | No StageHeader lanes by design — the nine-card home: hero → three architecture cards → the nine-workspace directory → capability census → demo data → studio database (status / backup / restore / persisted history) → preferences → job center → diagnostics | Not applicable (a directory, not a computation); the database card groups status / backup / history / preferences into separate cards | Consistent muted labels; explicit loading (“Reading the local database…” / “Reading the job history…”), `role="alert"` error banner, refresh; sibling cards own their own states | None found; the restore-id input survives a failed restore (test-pinned) | **verified** — §6.2/§6.4 fixed this round by its agent (max-w-screen-2xl + fluid padding, responsive 1/2/3-column directory grid, nine one-line scientific purposes, backend error detail surfaced) |
| datasets | Import → Inspect → Validate → Clean/Standardize/Select Columns → Descriptor/Fingerprint Generation → Split/Leakage Audit → Visualize → Export — the science starts at import+validate, as §6.1's sequence prescribes | 8 numbered lanes, clear; one card per stage (import, profile, clean verbs, descriptor/fingerprint engines, split policy, statplots, export) | Consistent labels; ErrorBanner at 16 sites + JobRunCard + per-button busy states; 5 SuggestedValueInput fields observed landing mid-round | None found (every `disabled=` is a conditional busy/empty gate); catch blocks touch error/busy state only | **verified** — container widened to max-w-screen-2xl by its agent during this audit (observed landing) |
| machine-learning | Select Dataset → Target & Features → Preprocess → Configure Split/CV → Select Algorithm → Configure Hyperparameters → Train → Evaluate → Compare → Applicability Domain → campaign rows 11–21 (ADMET, DTI, Repurposing, Drug Response, Pharmacogenomics, Multi-objective, Workflow Builder, Semi-supervised, Explainability, Multi-Response, Experimental Design) → Export | 22 numbered lanes, clear; per-stage cards plus the estimator params table (grouped per algorithm) | Consistent labels; ErrorBanner at 27 sites + JobRunCard (“Tracking job…”); 7 SuggestedValueInput fields (folds/seed/estimator knobs). Minor: the initial dataset-registry fetch renders the empty-state row until the first answer (no distinct loading interim; errors still surface) | None found; catch blocks touch error/busy state only | **verified** (minor loading-interim nuance noted, not a fake control); widened this round by its agent |
| deep-learning | Select Dataset → Validate → Preprocess → Select Architecture → Configure Model → Configure Training → Train → Monitor → Evaluate → Visualize → Save Checkpoint/Export — the fullest house sequence (every §6.1 stage explicit, including monitor) | 11 numbered lanes, clear; architecture, model and training knobs each own a card | Consistent labels; ErrorBanner at 21 sites + JobRunCard; 3 SuggestedValueInput fields (epochs / batch size / learning rate, log-space suggestions). Same registry-loading nuance as ML | None found; catch blocks touch error/busy state only | **verified**; widened + fluid padding this round by its agent |
| generative-ai | Select Generation Method → Define Starting Molecules → Configure Constraints/Objectives → Generate → Validate → Calculate Properties → Filter → Rank → Visualize → Export | 10 numbered lanes, clear; method, seeds, constraints and the post-generation pipeline each own a card | Consistent labels; ErrorBanner at 16 sites + JobRunCard + “loading the objective catalog…”; 34 raw number inputs and **zero** SuggestedValueInput at audit time | None found; catch blocks touch error/busy state only | structure **verified**; §6.2 (still max-w-7xl at read time) and §6.3 visibly mid-flight in its own agent's lane — **structural-debt-noted, re-verify at close-out** |
| molecular-docking | Select Ligands → Prepare Ligands → Prepare Receptor → Define Binding Site/Grid → Configure Engine → Run Docking → Inspect Poses → Analyze Interactions → Visualize → Export | 10 numbered lanes, clear; ligand prep, receptor, site/grid, engine knobs and pose/interaction inspection each own a card | Consistent labels; ErrorBanner at 22 sites + JobRunCard + five explicit loading texts; 7 SuggestedValueInput fields | None found; catch blocks touch error/busy state only | **verified**; widened + fluid padding this round by its agent |
| pkpd | Import Data → Inspect → Select Model → Configure Parameters → Fit/Simulate → Diagnostics → Exposure/Response Visualization → Export | 8 numbered lanes, clear; model choice, parameters, fit and diagnostics each own a card | Consistent labels; ErrorBanner at 16 sites + JobRunCard + busy states; 5 SuggestedValueInput fields observed landing mid-round (0 at first read), 1 raw number input remaining | None found; catch blocks touch error/busy state only | **verified** — §6.3 landed by its agent during this audit (observed landing) |
| molecular-dynamics | Load Topology/Trajectory → Validate → Select Analysis → Execute → Inspect Results → Visualize → Export (trajectory **analysis**, honestly not simulation) | 7 numbered lanes, clear; the analysis catalog and per-analysis options grouped per card | Consistent labels; ErrorBanner at 6 sites + JobRunCard + loading texts; 14 SuggestedValueInput fields and **zero** raw number inputs — the most thorough §6.3 lane | None found; catch blocks touch error/busy state only | **verified**; widened + fluid padding this round by its agent |
| visualization | Select Dataset/Analysis Result → Select Visualization → Configure Variables → Generate → Inspect → Filter/Compare → Export — the read-only aggregate over the session's artifact registry (select/filter/export; no training or fitting, honestly) | 7 numbered lanes, clear; source registry + paste lanes, family catalog, per-family configuration, results, compare each own a card | Consistent labels; loading interims (“loading the registry…”, “loading the catalog…”), ErrorBanner per lane, JobRunCard for the report job; §6.3 this round: whis / n_boot / seed ride the shared SuggestedValueInput with the StatRequest's own bounds (bins stays honestly raw — `int \| "auto"` is a string union the numeric component cannot carry) | None found; paste lanes and knob fields survive a failed generate (catch touches error/busy state only) | **verified** — §6.2/§6.3/§6.4 fixed this round by its agent (fluid padding, responsive 1/2/3-column artifact gallery, family + kind one-liners, sha256 provenance line) |

§6.1 verdict per requirement, all nine workspaces: clear stage
progression **PASS** (numbered lanes everywhere the science has
stages; the home page is honestly a directory); grouped parameters
**PASS**; consistent input labels **PASS**; loading/error states
**PASS** (the two registry-loading nuances recorded above are honest
empty-states, not fake controls); no dead controls **PASS** (no
unconditional `disabled`, no placeholder buttons found in any lane);
inputs preserved on failure **PASS**. Open item carried to close-out:
generative-ai's §6.2/§6.3 lanes, mid-flight at audit time.

## D.6 §7.3 EXE/MSI verification — honestly BLOCKED

The sandbox is Linux; there is no Windows runner, no EXE/MSI build artifact,
and no installed application to inspect. The blocking evidence required by
§7.3 (all still missing, exactly as named): executable icon extraction from a
built EXE, the installed application icon, Start Menu / Desktop shortcut
targets, the uninstaller entry, MSI product branding, NSIS installer branding,
upgrade and uninstall behavior. This lane rides the Windows release workflow
(Stage F), and stays BLOCKED until that hardware/runner exists. What IS
verifiable here and done this stage: the icon assets themselves (multi-res ICO
verified by re-reading the layer table), the Tauri/Inno icon references, and
the identity source documents.

---

## D.7 Stage-D implementation record (the R405 close-out)

Every §6/§7 requirement closed at the r405 terminal (v1.2.275):

| Requirement | Disposition | Evidence |
|---|---|---|
| §7.1 locate/verify the SVG | **PASS** | §D.1: 19,899,234 B, vector-only, Mineral selected; the mark extracted VERBATIM (M48.64 1222.56L44.48 1218.92H52.8Z / …1226.2H52.8Z, stroke-width 0.832) — a geometry that exists nowhere else on the canvas; the first tracing (bars + crossing diagonals) was an approximation and was corrected at reconciliation (the directive's "do not approximate its geometry" honored at the extraction level) |
| §7.2 logo/nav/header/splash/favicon | **PASS** | `MineralMark` (the verbatim bowtie on the 24-grid: glyph 16×14, apex (12,14) — the source's own ratio preserved, stroke 1.6 = 10%), the App header mark + ink wordmark, the StartupGate connecting surface, the pre-React splash, `public/favicon.svg`; 4 MineralMark tests |
| §7.2 desktop icon + installer branding assets | **PASS (assets)** / **§7.3 BLOCKED** | `packaging/windows/assets/pharmaml.ico` regenerated from the bowtie master — 7 layers verified {16,24,32,48,64,128,256}; `logo_1024.png` the same master; the PyInstaller spec + Inno Setup + Tauri carriers unchanged (paths preserved). The actual EXE/MSI inspection stays BLOCKED (§D.6) — no Windows runner in this sandbox |
| §7.2 themes (light/dark/system) + chart palette + typography | **PASS** | globals.css re-derived hex-exact from the canvas (§D.2 table): light #F4F7F8/white/#14232C/#4D6572/#CCD8DE, dark ink ramp #0D1B23–#263A45/#EAF0F2 with the #79D9CF highlight, danger #B33840, ring teal; `--radius` 10 px → 6 px (the canvas rule); the default chart palette = the canvas's Okabe-Ito categorical set in BOTH themes (`.charts-cvd` now an honest alias — data never borrows the action teal); IBM Plex Sans + JetBrains Mono bundled via @fontsource (OFL), CSP `font-src 'self'` truthful, no remote fetch |
| §6.1 workflow structure (nine workspaces) | **PASS (audit, preserved)** | §D.5: the lane sequences verified per workspace; no structural rewrite — the prior-phase lanes already satisfy the progression/grouping/labels requirements; the structure is re-verified, not re-invented |
| §6.2 whitespace / responsive | **PASS** | §D.3 census → the shell header, WorkspaceNav, and all nine main containers at `max-w-screen-2xl` with fluid padding; prose lanes keep a readable measure; the `stage_d_width_guard` vitest pins the containers + the identity carriers at source |
| §6.3 editable suggested values | **PASS** | the shared `SuggestedValueInput` (label · explanation · default · suggestions · range · unit · honest aria-invalid, custom typing always allowed, never a discrete-choice trap; 10 dedicated tests) wired across the nine workspaces: ML (folds/seed/splits/estimator params), DL (epochs/batch/lr), Docking (exhaustiveness/num-modes/workers/seed/timeout + the Stage-C grid box kept), MD (10 analysis options — window/cutoffs/gamma/PCA/bins/r_max), Generative (the sampler numerics), Datasets/Introduction (the split + seed fields); every range mirrors the backend's own pydantic declaration (routes/docking.py, routes/md.py, the ML/DL schemas) — exclusive lower bounds mirror only the maximum; nothing invented |
| §6.4 concise scientific explanations | **PASS** | every wired field carries its one-line explanation (what/why/output meaning); §6.4 section notes added where a heading lacked one; no promotional filler anywhere |
| Stage-D desktop + responsive acceptance | **PASS** | the full vitest suite 796/796 over 118 files (+61) at the final tree; tsc clean; the production build green (27.98 s); browser evidence captured at the directive's six viewports (see the round worklog for the capture manifest) |
| §7.3 actual EXE/MSI verification | **BLOCKED** | §D.6 unchanged — rides the Windows release workflow (Stage F) |

**Net counts:** +28 files (2,037 → 2,065 by the walk at the final fixed
point, the close-out re-true over the mid-flight 2,057), +436 viewable
lines (646,949 → 647,385), vitest 735 → 796, python collection unchanged at
8,991/520 (Stage D added vitest-only coverage), the census 48 duplicate
groups unchanged (6 intentional + 42 reviewable).
