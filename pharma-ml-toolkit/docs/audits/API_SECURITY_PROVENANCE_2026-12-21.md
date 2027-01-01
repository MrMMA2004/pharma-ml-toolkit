# Phase 14 audit — API, security, scientific provenance (r733)

**Window:** 2026-12-21 (the part30 four-phase window, fourth phase)
**Tree:** origin/main `aed5336b` + this round's edits.

## 1. The checklist vs the live receipts (this window)

| Phase item | Live verification |
|---|---|
| OpenAPI + generated frontend contracts | `tests/test_connection_audit.py` **7/7** (the committed `contracts/openapi.json` == the live schema — the drift gate; zero contract-gap lanes; the parity table); `tests/api/test_contracts.py` **9/9**; `tests/api/test_ml_cancel_and_predict_contract.py` **4/4**. |
| Session/auth, CORS/origin, WS auth | `tests/api/test_penetration_security.py` (1,508 lines — wrong/empty/whitespace/prefix-substring tokens 401, the 401 body never echoes the attempt, origin null/userinfo/lookalike/`data:`/port-bearing refusals, credentials-never-allowed) + `test_trusted_origins.py` + `test_ws_origin.py` — **46 tests green** (the 4403-before-accept WS gate). |
| Path traversal, upload limits, zip bombs | The datasets lane: suffix allowlist (415) + `MAX_UPLOAD_BYTES` (413) + empty (422) + `safe_filename`; the AMR genome lane: archive magics refused UNOPENED (`test_genome_upload_archive_refused_415` — 33/33 green), binary/NUL refused, path-safe bare filenames; the artifact download lane serves only digest-verified registered artifacts. |
| Deserialization / pickle-joblib trust boundary | NO model-upload lane exists (the upload surfaces are data files only). `ml/persistence.load_model` validates the PharmaML bundle shape before use; `runtime/persistence` unpickles only the app's OWN vault payloads (written by the same app); `utils/compute.load` reads only what its own DiskCache `dump` wrote. No untrusted serialized model is ever loaded silently. |
| Scientific provenance | `experiment_manifest` (dataset sha256+size, parameters, split strategy, environment snapshot with the honest "user-declared, not proof" notice), the G-9 environment card (schema, app version, python, platform, seed, config hash, packages, numeric environment, collected-at, the derived-nulls explanation), the run lineage (columns/order, preprocessing, model/version/params, folds/seed, metrics, artifact digest) — `tests/api/test_artifact_provenance.py` **13/13**. |
| Reproducibility + no held-out leakage | AD high-dim **13/13** (`tests/api/test_ad_highdim.py` — the 1000+-feature lane); the leakage-safety rules pinned in source (`ad_space` fitted on training rows only; `applicability` never re-fit on query; `conformal`'s exchangeability caveat; `coverage_diagnostics`' tuning-on-evaluation leakage warning). |
| Cancellation, worker shutdown, bounded queues, concurrency | `tests/api/test_backend_service.py` (the graceful shutdown drain, submit-after-shutdown rejection, the WS shutdown envelope) + the per-workflow cancel lanes (DL/generative/MCTS/PkPD docking) — the 68-test backend/windows set green this window. |
| Security/dependency scans | `tests/test_security_supply_chain.py` **8/8**: the SBOM is a valid CycloneDX covering the pinned core stack; requirements active lines are exact pins; no secret patterns in the shipped tree; credentials quarantined; the security-scan workflow CI-only. **This round's hardening:** the `SECRET_PATTERNS` tier covered the fine-grained `github_pat_` shape but NOT the classic `ghp_/gho_/ghu_/ghs_` token shapes — extended with the length-floored classic-prefix pattern (shape matches, the bare doc mention does not — verified both verdicts), and the suite stays green (no classic tokens anywhere in the shipped tree). |

## 2. This round's changes

1. **The classic-PAT scan-shape hardening** (above) — the coverage gap found
   by auditing the scan itself.
2. **The credential-quarantine pin** (rode the Phase 13 walk, recorded in
   `SCRATCH_HYGIENE_SKILLS_2026-12-21.md`): `scratch/.gh_cred` gitignore
   coverage + the test pin in the same supply-chain suite.

Both changes are test-pinned (the pattern verdicts + the ignore assertion),
zero regressions (the suites green after).

## 3. Verdict

Phase 14's checklist verifies green on this tree with live receipts for
every lane. No unresolved critical/high security issue exists on the
shipped surface; the contracts agree; the scientific artifacts carry the
full provenance the phase demands. The two hardening changes (the classic
scan shape + the credential-coverage pin) land with their own evidence.
