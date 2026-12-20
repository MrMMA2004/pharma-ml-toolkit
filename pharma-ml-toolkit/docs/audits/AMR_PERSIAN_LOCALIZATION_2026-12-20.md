# AMR_PERSIAN_LOCALIZATION_2026-12-20.md — part30 Phase 8 audit

- **Timestamp (audit-freeze):** 2026-12-20 16:40 UTC (2026-12-20 20:10 Asia/Tehran).
- **Phase:** MASTER_PROMPT part30 **Phase 8 — Persian localization of the AMR engine and
  reports** (task ID P8-IMPL).
- **Baseline:** the working tree at VERSION `1.2.299`; the AMR engine
  `src/pharmaml/amr/` (16 modules) entered this phase with ZERO locale parameters —
  every user-visible string English-only.
- **Method:** red-first bilingual registry + lane implementation, pinned by the new
  `tests/api/test_amr_i18n.py` (24 tests) and one byte-stability extension in
  `tests/api/test_amr_report_pdf.py`; machine gates per §7. No fabricated claims: what
  is translated, what is pinned, what stays English and why — each stated with its
  evidence.

## 1. What was localized this round (the Phase 8 inventory)

The new bilingual registry **`src/pharmaml/amr/i18n.py`** — `Locale = Literal["en",
"fa-IR"]` (the backend token the frontend's `Literal["en","fa"]` + document language
`fa-IR` round-trips onto), `normalize_locale` (en/en-US→en; fa/fa-IR/fa_IR→fa-IR;
anything else → `ValueError` naming both accepted tokens), `LOCALE_STRINGS`
(**77 keys, every key present in BOTH locales, non-empty, placeholder-multiset parity
pinned by test**), plus `tr()` / `amr_locale_strings()` and the three domain
accessors (`breakpoint_category_labels`, `resistance_explanations_when_yes`,
`module_status_strings`).

| Surface | Keys | Notes |
| --- | --- | --- |
| Report chrome (`amr/report.py`) | title, subtitle template (`{engine_version}`), 5 table titles, 3 empty-state notes, 8 metric keys, methods-row chrome (software version / module board / taxonomy-source template), the 4 Limitations prose entries, digest + not-supplied, Contents/Metrics headings, >38-rows truncation note (`{count}`) | en values byte-pinned to the prior literals → the English PDF stays byte-stable (test-pinned) |
| Research boundary | `boundary.research` | en byte-pinned to `RESEARCH_BOUNDARY` (route constant); fa is a faithful rendering — «تشخیص بالینی … نیست» preserves the NOT-a-clinical-diagnosis semantics; the canonical English sentence ALSO stays in `artifact.meta.boundary` verbatim on every locale (provenance) |
| Module status (10 modules) | state + scope per module | en pinned to `MODULE_STATUS` — the pin test walks the live board and refuses drift |
| Breakpoints | EUCAST/CLSI/FDA S-I-R labels (9), the honest status labels (No breakpoint / Not applicable / Insufficient data), the `[SYNTHETIC DEMO ROW]` marker, the two `_explain` templates (`{val} {unit} {provider} {version} {row_id} {band} {category}` / censored form) | EUCAST *I* stays «حساس، مواجهه افزایش‌یافته» — never folded onto CLSI's «میانی» |
| Resistance | `explanation_when_yes` for MRSA/VRE/ESBL/AmpC/CRE/CRAB/CRPA/fluoroquinolone-resistant + MDR/XDR/PDR + the PDR forbidden-on-incomplete-coverage guard (`part24 §2.4`) | placeholders preserved as an identical multiset |
| Route | `route.note` (the digest explanation) | `POST /api/v1/amr/export/report` gains the OPTIONAL body `AmrExportIn(locale: Locale = "en")` — no-body callers (all pre-phase-8 clients + both existing tests) behave exactly as before; `{"locale":"fr"}` → 422 |

The rendering lane: `build_amr_pdf_report(..., locale=)` resolves every chrome string
through the registry; `"fa-IR"` switches `save_pdf_report(script="arabic")` — the
bundled Vazirmatn faces, harfbuzz shaping, RTL right-aligned body blocks
(`viz/report.py` `PDF_SCRIPTS = ("latin", "arabic")`, wrong token → `ValueError`).
`report_version` bumps to `"1.1.0-part30-phase8-bilingual"`; artifact meta gains
`"locale"`; the carrier filename stays ASCII `amr-session-report.pdf`; `pages`
logic unchanged. Packaging: new `persian-reports` extra (uharfbuzz only — it extends
the `reports` extra; extras cannot self-reference), fonts + OFL.txt added to
package-data, requirements.txt documents the `uharfbuzz==0.57.0` pin + the font
sha256 provenance.

**DIGEST CONTRACT (assertion-style, also carried in the route docstring):** the locale
is a RENDERING knob only — it never enters the JSON `payload`, so the canonical JSON
and its sha256 are IDENTICAL for the same session whether the caller exports `en` or
`fa-IR` (test-frozen timestamp, both lanes compared); only the response `note`, the
PDF's rendered strings and the artifact `meta.locale` change.

## 2. What stays English — the documented convention (per docs/audits/LOCALIZATION_AUDIT.md)

| Class | Examples | Why it stays English |
| --- | --- | --- |
| **B — machine/diagnostic tokens** | engine validation errors (`ASTValidationError`, `NO_BREAKPOINT`, `NOT_APPLICABLE`, `INSUFFICIENT_DATA`, `INSUFFICIENT_COVERAGE`, `NOT_ASSESSED`), route 422 details, registry/audit fields | Class B per the localization audit: developer diagnostics, copyable and greppable — never translation surfaces |
| **User-entered identifiers** | `isolate_id`, `subject_label`, `lab_id`, `accession`, `genome_assembly`, specimen fields, file names | owner data — the toolkit never rewrites what the operator typed |
| **Schema keys** | payload keys (`report_type`, `manifest`, `sections`…), DataFrame column names (`isolate_id`, `tax_id`, `category`, `value`…), module names (`organism_taxonomy`…) | machine contract — the digest and every downstream parser depend on them |
| **Engine-emitted row values** | the interpretation rows' `category_label` / `explanation` / `footnote` (EUCAST/CLSI wording, e.g. "Susceptible, increased exposure", `[SYNTHETIC DEMO ROW]`), gene-call evidence statements, taxonomy licenses/URLs | they ride the exported JSON **verbatim for reproducibility** — localizing display values inside the payload would move the digest. The fa PDF renders these payload rows verbatim (mixed direction); the bilingual *labels* live in the registry for the UI lane to consume. A future payload-external display-mapping lane is the honest next step, recorded here |
| **Taxon names inside payload rows** | "Enterobacterales", "A. baumannii" in row values | scientific names are Latin by convention; in fa prose the registry renders them with the Persian name + the Latin name in parentheses |

Known smaller residues, recorded honestly: the gene-table's `(none)` placeholder
(1 occurrence, payload-derived display value) stays English; the metric VALUE
`bacteriology-amr-session-export` (report_type) stays the machine token it is.

## 3. Canonical-token preservation (token → preserved verbatim inside the fa strings)

Machine-verified against the live registry (fa values, key counts in parentheses):

| Token | Preserved in fa prose |
| --- | --- |
| AMR | report title/subtitle, amr_genomics scope (3) |
| AST | table title, empty-note, resistance + module strings (11) |
| MDR / XDR / PDR | resistance explanation templates + resistance_phenotype scope; PDR also in the forbidden-on-incomplete-coverage guard (2/2/3) |
| AWaRe / WHO | antibiotic_catalog scope (1/1) |
| EUCAST / CLSI / FDA | breakpoint_engine scope (1/1/1) |
| NCBI / BacDive / BPPL | organism_taxonomy scope (1/1/1) |
| SYNTHETIC | the demo-row marker, breakpoint_engine + amr_machine_learning scopes (3) |
| NOT_ASSESSED, AMRFinderPlus, ResFinder, FASTA/FASTQ, GenBank/GBK/GBFF | amr_genomics scope |
| CSV / TSV / JSON / PDF | catalog/epidemiology/genomics/reports scopes, digest + route note |
| sha256 | metric key, digest limitation, route note, genomics scope (4) |
| Wilson, L2 | epidemiology / ML scopes |
| part24 §2.4 / part25 / part26, §-section refs | boundary + scopes (citation anchors stay stable) |
| Enterobacterales, A. baumannii, P. aeruginosa | resistance explanations (with the Persian name alongside) |

Tokens preserved **through the machine payload instead of fa prose** (honest note):
**MIC** (the AST values themselves, `mg/L` units, the `ast_mic` module key), **mecA**
and the other gene symbols (genotype evidence statements), **TaxID** (the `tax_id`
column) — these ride the locale-invariant JSON, whose digest contract §1 pins.
Nothing new was invented: the fa prose mints no Latin token the en strings do not
already carry.

## 4. The Persian PDF lane — evidence

- **Fonts:** bundled in-package `src/pharmaml/viz/fonts/` — Vazirmatn v33.003 (SIL
  OFL 1.1, `OFL.txt` beside them). sha256 `Vazirmatn-Regular.ttf`
  `b69fd4c680b8f3f225feabcc655a2c585d97627b8f5f5c0f9985e894069f3a56` (122,752 B),
  `Vazirmatn-Bold.ttf`
  `f635fdbea28f265de395ba83b4b1570dcf2f58d13c65469e61903b1c2d2ae723` (123,036 B).
  Registered as `"Vazirmatn"` `""`/`"B"` (+ regular face on the `I` slot — no italic
  cut ships; plain rendering, never a fabricated slant).
- **Shaping active:** `pdf.set_text_shaping(True)` over uharfbuzz 0.57.0 + fpdf2
  2.8.5 — shaped, bidi-ordered Persian with real glyph joining. Verified by
  `pdftotext -enc UTF-8` round-trip: the title extracts as «گزارش نشست PharmaML
  AMR», the contents list, metric keys and the Persian boundary all extract as
  readable Persian — the ToUnicode map the lane writes decodes the shaped glyphs.
- **No `?` degradation:** the arabic lane SKIPS `_latin1_safe` entirely (Vazirmatn
  covers Persian + Latin + punctuation); `b"?????"` absent from the written bytes
  (route-level and unit-level tests).
- **Sizes (this run, demo-cohort session, 6 pages):** fa-IR PDF **97,240 bytes**,
  sha256-matched to its artifact view; en PDF (same session) 8,470 bytes — the
  embedded face is the size delta, as expected.
- **Honest fallbacks, both verified live:** uharfbuzz absent → shaping OFF, glyphs
  still real Vazirmatn (no crash, no `?`, nothing claims shaping); font file missing
  → typed `DependencyError` naming the exact file.
- **English lane byte-stability:** default vs `locale="en"` builds are
  byte-identical modulo fpdf2's own `/CreationDate` stamp (masked in the test);
  `Vazirmatn` never appears in the latin lane's bytes.

## 5. Glossary (fa ↔ en, extracted from the shipped registry)

| Persian | English |
| --- | --- |
| مقاومت آنتی‌بیوتیکی | antimicrobial resistance (AMR) |
| حساس | susceptible |
| مقاوم | resistant |
| میانی | intermediate |
| نقطه قطع | breakpoint |
| رژیم دوز استاندارد | standard dosing regimen |
| مواجهه افزایش‌یافته | increased exposure |
| ایزوله | isolate |
| دفتر ثبت ایزوله‌ها | isolate registry |
| فراخوانی ژن مقاومت | resistance gene call |
| ناهمخوانی | discordance |
| رده‌بندی | taxonomy |
| درون‌ریزی / برون‌بری | import / export |
| چکیده | digest |
| محموله | payload |
| محدودیت‌ها و اصالت داده | limitations and provenance |
| مرز پژوهشی | (research) boundary |
| استفاده پژوهشی | research use only |
| کوهورت | cohort |
| دسته ضدمیکروبی | antimicrobial category |
| سانسورشده | censored (value) |
| رقت | dilution |
| نظارت/مراقبت | surveillance |

ZWNJ (U+200C) is used in the standard compounds (آنتی‌بیوتیکی، داده‌ها،
پیاده‌سازی‌شده، روش‌ها…) — extraction tools render it as zero-width, which is correct.

## 6. The human review checklist (part30 §8.10 — machine translation is NOT final quality evidence)

No native Persian reviewer was available in this window. Before the fa lane is
called accepted, a Persian-speaking reviewer MUST perform exactly these checks:

1. **Boundary sentence** — read the fa research boundary in the PDF (Limitations
   page 1) and confirm it reads as an unambiguous non-clinical disclaimer
   («تشخیص بالینی … نیست», «جایگزین آزمایشگاه معتبر … نمی‌شود»), with the same
   force as the English original.
2. **Category semantics** — confirm «حساس، رژیم دوز استاندارد» / «حساس، مواجهه
   افزایش‌یافته» / «مقاوم» / «میانی» read as EUCAST/CLSI terminology, and that the
   EUCAST *I* is NOT understood as CLSI Intermediate.
3. **MDR/XDR/PDR explanations** — confirm the acronyms + Persian glosses read
   correctly in RTL context and the «PDR با پوشش ناقص ممنوع است» guard carries the
   part24 §2.4 prohibition.
4. **Medical transliterations** — «وانکومایسن», «سفالوسپورین», «کارباپنم»,
   «متی‌سیلین/اکساسیلین», «فلوروکینولون», «ایزوله» — approve or correct per house
   style.
5. **Bidi/mixed-script reading** — open the fa PDF in a real viewer and read the
   subtitle (Persian + engine version + «استفاده پژوهشی»), the digest line
   (Persian + sha256 hex) and a methods row (Persian scope with EUCAST/CLSI/FDA
   tokens) — confirm no paren/number/dash flipping that changes meaning.
6. **ZWNJ hygiene** — scan the prose for compound words and confirm the joiners are
   where standard Persian orthography puts them.
7. **Terminology register** — «محموله» (payload), «چکیده» (digest), «رد اعلام»
   (NO_BREAKPOINT is machine-pinned, only the label «بدون نقطه قطع» is display) —
   approve the register for the lab audience.
8. **The empty-state notes + report chrome** — table titles, «فهرست», «سنجه‌ها»,
   «... (N ردیف دیگر)» — natural-language check.
9. **Windows installed app** — the packaged build's fa PDF lane (fonts riding the
   installer, shaping in the frozen sidecar) — rides the NEXT released build (§8).
10. **Sign-off** — record the reviewer's verdict in this file; until then the fa
    strings remain machine-verified but reviewer-pending.

## 7. Test receipts (names + counts + commands)

| File | Tests | What it pins |
| --- | --- | --- |
| `tests/api/test_amr_i18n.py` (NEW) | 24 | registry parity (both locales, non-empty, fa≠en except pure tokens, placeholder-multiset parity), en-pinned-to-engine (MODULE_STATUS/CATEGORY_LABELS/RESEARCH_BOUNDARY), normalize table + rejections, fa-IR route export (200, locale in response+meta, %PDF, no `?????`, Vazirmatn in bytes, Persian note), optional-body default en + 422 on `fr`, digest + payload invariance (frozen clock), unit `build_amr_pdf_report(locale="fa-IR")`, `script="arabic"` + `"turkish"`→ValueError, breakpoints/resistance token preservation (MDR/XDR/PDR/AWaRe/EUCAST/NCBI verbatim), empty-session fa notes Persian |
| `tests/api/test_amr_report_pdf.py` (EXTENDED, existing 2 untouched) | 3 | +1: the en lane stays byte-stable under the locale knob (masked `/CreationDate`, `Vazirmatn` absent from latin bytes) |
| `tests/test_amr_breakpoints.py` (untouched) | 16 | engine semantics unaffected — the phase touches no engine arithmetic |
| `tests/test_amr_resistance.py` (untouched) | 12 | same |

Commands (run this round, all green):

```
/home/z/.venv/bin/python -m pytest tests/api/test_amr_i18n.py \
    tests/api/test_amr_report_pdf.py tests/test_amr_breakpoints.py \
    tests/test_amr_resistance.py -q          # → 55 passed
/home/z/.venv/bin/python -m pytest tests/api/test_amr.py \
    tests/api/test_amr_report_pdf.py tests/api/test_amr_i18n.py -q  # → 60 passed
/home/z/.venv/bin/ruff check src/pharmaml/amr/i18n.py src/pharmaml/amr/report.py \
    src/pharmaml/viz/report.py src/pharmaml/api/routes/amr.py  # → All checks passed
/home/z/.venv/bin/mypy src/pharmaml/amr/i18n.py src/pharmaml/amr/report.py \
    src/pharmaml/viz/report.py src/pharmaml/api/routes/amr.py  # → Success: no issues in 4 files
```

Full-package mypy state: `Found 10 errors in 1 file (checked 399 source files)` —
all ten in `src/pharmaml/ml/ad_space.py` (untouched by Phase 8; last modified
15:59 UTC this date, before this phase's edits — a pre-existing in-flight lane in
the shared tree). The four Phase-8 files mypy clean standalone; **no NEW errors from
this phase**.

## 8. The honest boundary

- **No native Persian reviewer** was available in this window — §6 is the standing
  checklist, not a completed acceptance. The fa strings are machine translations
  whose *structural* correctness (parity, tokens, placeholders, pins) is test-pinned;
  their *linguistic* acceptance is reviewer-pending, stated here rather than
  predicted.
- **Windows-installed-app Persian PDF acceptance rides the next released build** —
  per this round's directive NO new exe/MSI was produced; the fonts + OFL ride
  package-data and the `persian-reports` extra documents the installer's
  uharfbuzz need.
- The engine's computational surfaces remain locale-free by design: `breakpoints.py`
  and `resistance.py` were NOT modified — their outputs (labels, explanations,
  footnotes) ride the payload verbatim (§2), and the localized twins live in the
  registry for display lanes. Migrating the *payload row* display values onto the
  registry (an external, digest-neutral mapping at render time) is the recorded
  follow-up.
- Deviations from the phase spec, all deliberate and documented above: (1) the
  metrics dict carries 8 keys (the spec counted 9 — the ninth chrome string,
  Contents/Metrics headings + the truncation note, landed as extra save_pdf_report
  knobs with English defaults so the latin lane stays byte-identical); (2)
  `save_pdf_report` gained three caller-localized heading/note knobs
  (`contents_heading`/`metrics_heading`/`more_rows_note`) so the Persian PDF carries
  no stray English chrome — defaults are today's exact strings; (3) Persian page
  headings skip `.title()` (it would corrupt `AST` → `Ast` inside fa titles —
  canonical tokens must survive).
