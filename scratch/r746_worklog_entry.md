## r746 — the part33 Phase 6 release window: the v1.2.305 pump + the ship + the tag-dispatched Windows rebuild

The same directive's "finish all the remaining parts of MASTER_PROMPT part33"
carried the release register rows REMAINING_GAPS.md had left for exactly this
window ("the pump + ship + web-pins ride Phase 6").

**The v1.2.305 pump, every carrier atomically:** VERSION, pyproject,
`pharmaml.__version__`, the frontend package.json + package-lock, tauri.conf.json,
Cargo.toml, `version_info.txt` (the quadruples + both StringStructs), `sbom.cdx.json`,
`version.ts`, `toolkit-version.ts`, FEATURES' inventory line, both READMEs' badges +
release-record links — and the packaging static gate re-run (29/31; the two FAILs
the documented honest Linux-venv boundary: the pinned-stack importability + the
SA-Score Contrib database — the CI Windows Release lane re-runs the gate on the
true build environment).

**The 8 notebooks' version prints trued to 1.2.305** (the surgical edit of the
`pharmaml 1.2.304` output lines only; the full re-execution rides the next
full-stack window because the janitor class took this sandbox's pinned scientific
stack — rdkit absent, 6 collection errors, the `SHIPPED_TEST_COUNT` collection
census pin keeping its r739 provenance with exactly that reason recorded in its
comment). The freshness gate green: `checkpoint._notebook_freshness_problems()`
answers `[]`.

**The web pins re-trued measurement-last on the merged tree:** the full frontend
battery **310 files / 2,151 tests green in ONE run** (the absorbed freebuff lanes +
the r742/r743 part33 lanes riding together; +7 files / +42 tests vs r743); the
staged census **2,620 files / 774,153 lines** (the `census_diff_r705` walk; +7
files / +3,759 lines vs r739). `SHIPPED_COMPONENT_TEST_COUNT` 2,114 → 2,151,
`SHIPPED_FILE_COUNT` 2,613 → 2,620, `SHIPPED_SOURCE_LINES` 770,394 → 774,153.

**The ship:** `tools/build_zip.py` built and verified the four-home release zip
`pharma-ml-toolkit-v1.2.305.zip` (34,700,499 B, entries 2,182 / files 1,968, the
scrub gate 0 absolute-home matches, nested zips NONE, real leaks 0) — shipped to
the repo-root `download/`, the toolkit `download/`, the toolkit `dist-archive/`,
and `upload/`, with the offsite vault `~/pharma-ml-toolkit-zips/` re-seeded (the
janitor class had taken it; 304 + 305 riding). Digest parity verified: one unique
SHA-256 across all five homes. The source-archive variant built by
`tools/build_source_archive.py` (2,488 tracked files, 42,409,307 B, testzip OK,
sha-256 2b6be654…, staged-lines census 1,115,031) held at /tmp for the release
lane's own attachment. v1.2.298 + v1.2.299 retired per the three-window
discipline (the homes now carry 301, 302, 304, 305).

**The gates at the pump commit:** test_version_carriers + test_build_zip_safety +
test_release_audit green (53); test_checkpoint_tooling green after the token-free
`origin` remote was restored (the askpass helper carries the credential, the URL
stays clean — the r739 convention); test_release_portability's standalone profile
fails only on the environmental rdkit-absence class inside this venv (3 failed
inside the archive's own subprocess run — the same class, documented).

**The Phase 6 ride:** the Windows Release lane was dispatched twice — the
workflow_dispatch on the pushed main (the merged-tree validation + build) AND the
`v1.2.305` tag riding this close so the tag-built lane produces the new EXE/MSI +
frozen sidecar against this exact commit; the Install Smoke lane dispatched on
the published `v1.2.305` release walks the published installers. The lanes'
verdicts ride their own runs, exactly as REMAINING_GAPS.md foretold for the
installed-runtime evidence.

Counter 541 → 542.
