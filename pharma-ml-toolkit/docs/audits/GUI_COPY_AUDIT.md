# GUI_COPY_AUDIT.md — PharmaML Studio master-prompt part29, Phase G

- **Timestamp (audit-freeze):** 2026-12-19 00:55 UTC (2026-12-19 04:25 Asia/Tehran).
- **Auditing session:** the 518th recorded run (r723), the four-phase window (D+F+G+H).
- **Baseline:** `ad795340`. VERSION `1.2.296`.
- **Method:** machine scans over the rendered surfaces (the JSX-literal scan + the
  dictionary-value scan), the fixes applied per the phase's classification rules, and
  a new standing guard that fails CI on the internal-marker class.

## 1. The scan (what the user was seeing)

Three marker classes found in the RENDERED copy (comments in source are developer
documentation — out of scope, correctly):

| Class | Example (verbatim, before) | Count | Disposition |
| --- | --- | --- | --- |
| **Process references** — part/§/round ids in user prose | `"The part13 Phase-5 lane over the REAL in-tree backend (ml/dta.py — …)"`, `"Unsupervised Learning (part18 §4.3 + §4.5)"`, `"§15.5: \"Do not delete user data…\"` | **~50 dictionary values (EN+FA) + the registry + page-local twins** | REMOVED this round — the lane names now describe the lane (drug-target-affinity, response-model, multi-response, response-surface, ADMET, reinforcement-learning, semi-supervised regression), the surface names describe the surface (the diagnostics surface, the read-only scan), the rules cite their owner (the toolkit's own assessment, the engine's own rule) |
| **Roadmap/row references** | `"the part26 R21 regression lane"`, `"the part26 R17 two-panel engine"`, `"(the R441-migrated application lane)"` | 4 | REMOVED — the last one (R441) was caught by the NEW guard (a genuine catch: the earlier manual scans had missed it) |
| **Jargon without context** | `"honest nulls"` (the runs-lineage label for the derived-null count), the `— (not captured)` provenance slots | ~6 | **Queued refinement, honestly recorded**: the runs-lineage field labels are scientific-provenance metadata (schema, seed, config hash — the reproducibility record the tool's own audits demand); renaming "honest nulls" to a clearer label is a follow-up that must ride the i18n lane (EN+FA) rather than a silent one-locale tweak this round |

## 2. What was preserved (the phase's own keep-list)

- **Every scientific caveat and limitation stays**: the leakage-reorder explanation, the
  SYNTHETIC data labels, the "never a clinical claim" boundary notes, the no-fake-images
  rule, the NO_BREAKPOINT honesty — the edits removed ONLY the process references
  (`part13 Phase-5 lane over`, `(part18 §5.4)`, `§17.1's`), never the caveat content.
- **The REAL/SYNTHETIC data-provenance markers stay** (Phase G's "clearly distinguish
  measured data, model predictions, synthetic demo data" — the REAL/SYNTHETIC
  convention is that distinction).
- **Machine identifiers stay Latin**: route paths (`POST /api/v1/…`), method names
  (Mean Shift, Morgan (RDKit)), metric axis labels (ks p, macro avg, train/val loss),
  the MD-N demo fixture ids — per the terminology allowlist (Phase F's glossary).

## 3. The mechanics of the fix (the mirror discipline)

The copy lives in a mirrored set — `en.ts` + `fa.ts` (the dictionaries) +
`definitions.ts` (the workflow registry) + the page-local stage arrays
(MLPage/PKPDPage/GenerativePage) + the vitest twins' frozen anchors + the Python
guards' verbatim pins. The fix landed as ONE coherent table applied to every mirror,
then the failing pins were trued one by one: **65 vitest twin failures → 0;
15 Python guard failures → 0**; the byte-identity contracts (the dictionary pinned to
the registries) hold because both sides moved together. The Persian edits mirror the
English ones with the domain vocabulary the shipped dictionary already uses
(«مسیرِ میلِ دارو–هدف», «مسیرِ داروژنومیک», «مسیرِ چندپاسخی», «مسیرِ سطحِ پاسخ»,
«مسیرِ یادگیریِ تقویتی»).

## 4. The standing guard (the phase's "tests for known internal markers")

`tests/test_frontend_i18n.py::test_no_internal_process_markers_in_the_dictionary_values`
— scans every dictionary VALUE line (comment lines excluded — the markers are
legitimate developer vocabulary there) for the process-marker shapes
(`partNN`, `§N.N`, `RNN`, `Phase N`) and fails on any hit. Red-first evidence: the
guard's first run caught the R441 leak the manual scans had missed. The full
verification after the fixes: **the complete frontend vitest battery 296 files /
2,067 tests GREEN, `tsc --noEmit` clean, the i18n guard file 332 tests GREEN
(including the new guard), phase17 consistency 15 GREEN.**

## 5. The honest boundary (the same standing lane)

The Windows Desktop Studio visual acceptance of the edited copy (the panels actually
rendering the new lane names in the Tauri WebView, EN + fa) remains the owner's
physical-machine lane — the same Not-Verifiable-in-this-environment boundary the
Phase B/C/E audits record; the API-level and component-level behavior is what the
296-file battery pins here.
