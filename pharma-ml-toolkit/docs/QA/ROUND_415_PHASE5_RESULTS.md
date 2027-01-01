# ROUND 415 RESULTS — MASTER_PROMPT part25 Phase 5 (Meeko receptor recovery: `allow_bad_res` end to end) + the r414 CI repair

Created round 415 (the 208th recorded run). The round opened on the
**r414 push-trigger CI verdict: run 46987145346 completed FAILURE**
(the github-page job's "Validate landing page and citation metadata"
step) — repaired first, then part25 **Phase 5 (items 30–35: the
`allow_bad_res` wire from UI through API / `prepare_protein` / campaign
preparation, opt-in and OFF by default, the removal audit, the
binding-site warning + confirmation, the never-overwrite rule)**
executed. Statuses use part25 §18's vocabulary.

## 0. The r414 CI repair (the round's first commit, `4d0e8935`)

| Fact | Evidence |
| --- | --- |
| The failure | `check_github_page.py`: "README source version is 1.2.281, expected 1.2.282" — the r414 twelve-carrier sed bumped the TOOLKIT README (which carries no version string at all) and missed the ROOT `README.md`, the landing-page carrier r412/r413 both bumped |
| The fix | the badge + the source-version statement trued 1.2.281 → 1.2.282; the guard green locally (check passed + 18/18 unittest) |
| No re-ship | the root README does NOT ride the zip (the zip's `README.md` is the toolkit's own); the r413-fix same-version rule did not apply |
| The repair push | `12ec2340..4d0e8935`; its CI run 46988836029 fired — verdict below in §5 |
| Also recorded | the pen-test `46921860735` finally resolved **cancelled** (2026-12-02T22:03:41Z, after 8 days `in_progress`) = **NOT TESTED** (no conclusions produced); a fresh dispatch fired at main (HTTP 204) = run **46988803498**, the new ride |

## 1. Phase 5 deliverables (items 30–35)

| Item | Deliverable | Verdict |
| --- | --- | --- |
| 30 — the wire, UI → API → engine → campaign | `ReceptorPrepareOptions.allowBadRes` (client) → `ReceptorPrepareRequest.allow_bad_res` (contract field, default `False`) → `prepare_protein(allow_bad_res=...)` (engine, default `False` — unchanged) → `build_preparation_plan(allow_bad_res=False)` + `prepare_reviewed_inputs` (campaign); the import lane's multipart twin rides the same opt-in (`allow_bad_res: bool = Form(False)`) | PASS |
| 31 — opt-in, OFF by default | every layer defaults OFF (the engine signature, the API model fields, the UI `useState(false)`, the campaign plan option, the import Form); the UI checkbox is disabled on the pdbqt passthrough lane (the fallback only exists on the Meeko lane); the strict refusal remains the honest default; chain/altloc/hetero/hydrogen/water policy untouched (byte-identical pins re-run green) | PASS |
| 32 — the removal audit | `ProteinReport.bad_residue_atoms` (id → atom records removed) joins `bad_residue_ids`; the audit note names each residue WITH its count; `as_dict`/`__str__` carry both; the API artifact meta + the import lane's report + the campaign record's `receptor.audit` all persist them; the UI result panel renders the list (id — N atom records, a NEAR badge when applicable) | PASS |
| 33 — binding-site warning + confirmation | `prepare_protein(binding_site=(cx, cy, cz, radius))`: each removed residue's centroid is distance-checked against the site; `bad_residues_near_site` + a WARNING note ("deleting structure inside the docking site changes the physics of every pose scored there"); the API lane REFUSES (a typed 422 `confirmation_required` with `near_residues`/`removed_residues`/`removed_atom_counts`) until `confirm_bad_res=true`; the UI renders the confirm card (every near residue + count, Confirm/Cancel) and only Confirm re-sends accepted; the site reference is the stage-4 grid center (radius = half the box's largest dimension) | PASS |
| 34 — never overwrite the original | pinned by test: the source file's bytes are byte-identical after the run; the cleaned receptor is a separate file (`receptor-clean.pdbqt` at the API, `receptor.pdbqt` in the campaign output beside the `inputs/receptor_source.pdb` snapshot); the provenance (source name, allow_bad_res, every removal) rides the artifact meta and the campaign record | PASS |
| 35 — the A:972/A:973/A:976/A:992/A:1014 tests + edge cases | the engine/API/UI fixtures are the real 1CRN with five residues truncated (the way real structures break — template-UNMATCHABLE, not unknown-named) and renumbered to the user report's own identifiers; 1/1/3/3/3 kept atoms so the per-residue accounting is not uniform | PASS |

## 2. Round gates

| Gate | Result |
| --- | --- |
| New tests | engine 15 (`test_receptor_bad_res.py`) + campaign 4 (the strict/audit/old-plan lanes) + API 13 (`test_docking_bad_res.py`) = **32 backend**, plus **5 vitest** (`BadResidueLane.test.tsx`) — all green |
| Neighbors | docking prep + receptor-format + import + bad-res + campaign = **153 rc=0** |
| Contract | regenerated **194 paths / 149 schemas** (+`BindingSiteSpec`); the schema pins trued (148→149, r414-provenance notes); drift guards **85 rc=0** |
| Full vitest | **819/819 over 122 files** (814/121 at r414 + the 5 lane tests) |
| Types/lint | tsc 0; ruff clean; mypy clean (receptor, campaign_preparation, routes/docking) |
| Doctests | the two changed modules rc=0 |
| Ten-chunk gate | running at close — the ledger records its verdict honestly below |
| Thirteen-carrier bump | 1.2.282 → **1.2.283** (the root README included this time — the r414 lesson; zero residual `1.2.282` in carriers) |
| Release/tag | **NONE** — the part25 rule; v1.2.276 stands |

## 3. Honest ledger

- The old-plan normalization: plans reviewed before Phase 5 (no
  `allow_bad_res` key) are normalized to the strict default INSIDE
  `prepare_reviewed_inputs` so the re-verification compares equal — an
  old plan stays exactly as strict as when it was reviewed (test-pinned).
- The import lane has no binding-site gate (the upload flow has no grid
  box yet): removals are reported with the full audit, proximity is
  checked only where a site exists. The UI checkbox lives on the paste
  lane (stage 3) whose stage-4 grid center is the natural reference.
- The `ain]` ci.yml trigger form is the known r409-recorded state
  ("branches ain] since the first CI commit … so push CI finally
  fires") — push CI demonstrably fires (event: push, branch: main);
  deliberately untouched.

## Resume map (next round, part25 Phase 6)

Phase 6 — auto grid: define the valid auto sources (co-crystal /
reference ligand, known ligand coordinates, selected residues, a
documented pocket detector); never call the protein centroid a binding
site for an arbitrary apo PDB; preview center, XYZ size, margin, Å
units, chain, source, method, confidence and atom coverage; preserve
the manual override, the ambiguity confirmation, the GridBoxViewer
sync and the run provenance. The pen-test verdict (run 46988803498)
rides again.

— recorded round 415, the 208th run, at the 1.2.283 tree

## Addendum — the gates' verdicts + the ship (measurement-last)

| Gate | Verdict |
| --- | --- |
| Ten-chunk gate (launched double-forked before the docs landed) | a-c, f-g, h-l, m-o, p, q-s, t-v, w-z, api all **rc=0**; the d-e leg's two reds were both repaired in-round and re-verified green (28 passed): the frontend mirror pin (`test_receptor_prepare_request_fields_mirror_the_backend` — the conditional spread hid `binding_site` from the extractor; the serializer now sends it explicitly, `null` when absent) and the worklog/counter ledger (red until this round's counter 207 → 208) |
| Notebook freshness | 8/8 re-executed at pharmaml 1.2.283 (334 s, zero errors) + the 7 stripped twins + the variants guard 47/47 — rc=0 |
| The ship | `scratch/shell/ship_r415.sh` swept every older zip from the five tracked homes, `tools/build_zip.py` at the terminal tree, published to `download/`, root `dist-archive/`, `pharma-ml-toolkit/download/`, `pharma-ml-toolkit/dist-archive/`, `upload/` + the offsite, sha256 + size verified byte-identical across all six — the bytes are recorded in the root `worklog.md` Round 415 entry and the counter note (the one place a change to them does not change them) |
| The web pins | re-trued measurement-last at the terminal tree (`src/lib/toolkit-stats.ts`) |
