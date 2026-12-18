# SECURITY REMEDIATION REGISTER — part17 §4.5 deliverable (Round 356, lane P1)

The register of every security finding the program produces, with
severity, status, evidence, remediation, and retest — plus the
accepted-risk rows the threat model documents. Statuses: OPEN,
FIXED+PINNED, ACCEPTED (documented), SUPPRESSED (only via the
documented channel in `packaging/security/zap-suppressions.json`).

| ID | Finding | Severity | Status | Evidence / Reproduction | Remediation | Retest |
| --- | --- | --- | --- | --- | --- | --- |
| F-356-01 | Content-Disposition injection via artifact filenames (raw `Path(base).stem` kept CR/LF/quotes into the download header) | Low | **FIXED+PINNED** | pre-fix: `POST /api/v1/artifacts/figure` with `filename='evil\r\nSet-Cookie: x\r\n\r\n<body>'` stored the CRLF; the download header would carry the smuggled line | `routes/artifacts.py::_safe_stem` (`safe_filename` at all three registration sites) + `_download_headers` CR/LF/quote strip (defense-in-depth) | `tests/api/test_penetration_security.py::TestUnsafeExportNamesF35601` — 3/3 green (2026-11-25) |
| F-356-02 | **RESOLVED — PHANTOM DEFECT (part28 audit)**: the live `.github/workflows/ci.yml` was re-verified at the bytes level (`od -c` at 7aaf43f7): both triggers read `branches: [main]`. The previously recorded `branches: ain]` was a *viewing-pipeline artifact* — the agent terminal rendering eats the `[m` byte pair, so `[main]` displays as `ain]` (reproduced: `printf` of `[main]` renders `ain]` in the same pipeline); `git log -S 'branches: ain]'` finds the corruption never existed in any commit. | Informational | **RESOLVED (invalid)** | `od -c` byte proof at 7aaf43f7; `git log -S` history sweep (zero hits); Actions API re-verification (runs #785–#787 `event=push` on `main`, all green; #788 `workflow_dispatch`) | no file change needed — the trigger was never broken; guard added: `pharma-ml-toolkit/tests/test_ci_trigger_contract.py` (4 tests: push scope == [main], PR scope == [main], dispatch present, artifact signature absent from raw bytes) | closed by the part28 audit round; the class is pinned so a display artifact can never again masquerade as a file defect |
| A-01 | No TLS on the backend transport | — | **ACCEPTED** | the product binds loopback only; the token never crosses a network segment it could be sniffed on | none (design) | the loopback-bind lanes |
| A-02 | Single-user product, no authorization model (the API5/BFLA lane degenerates to "every route equally token-gated") | — | **ACCEPTED** | a local single-user scientific workbench by design | none (documented) | `TestObjectLevelAuthorization` |
| A-03 | `style-src 'unsafe-inline'` in the desktop CSP | — | **ACCEPTED** | the Tauri inline-style requirement; `script-src` stays strict | none (documented) | `TestDesktopSurfaceStaticPins` |
| A-04 | The Rust-side handshake validation cases are compile-blocked on this host | — | **ACCEPTED (environment)** | no Windows toolchain in the sandbox; the cases ride the Windows release pipeline | the pipeline's `cargo test` lane | the release pipeline |

Standing verified rows (the lanes this program inherits as
evidence — see the plan's test-ID map): the D-1..D-6 origin/CORS/WS
closure (`test_trusted_origins.py` 34 legs, `test_ws_origin.py`
12/12), the supply-chain guard (8/8 + the CI security lanes), the
vault traversal lanes, the upload validation lanes, the secret-pattern
tree scan (the PAT stays disk-only, `.gitignore`-quarantined), and
the CodeQL analyze suite inside the 19/19 terminal checks.

## Suppression channel

The ONLY suppression mechanism is
`packaging/security/zap-suppressions.json` (ships empty). Entries
require `pluginid` + `regex` + `justification` + `expires` (ISO
date); an expired entry is silently ignored by `tools/zap_gate.py`
(the finding returns and the gate fails again). Blanket suppressions
are never valid.

---

## Round 437b staged-scan findings — appended r438 (part27 Phase 2)

The r437b ride-23 authenticated staged scan (penetration-test #22 =
run 47719590885 and #23 = run 47721939376 — both terminal `failure`
**BY the severity gate**, never a crash) archived 30 reports across
10 bounded route-family stages over the 229-path contract:
`High=5 Informational=9 Low=46 suppressed=0 -> FAIL`. The r438
triage resolved every High with a code-level disposition, found and
fixed the REAL root cause behind the 80 error-disclosure Lows, and
hardened the response surface. The authenticated re-scan that
re-proves the gate is the open lane — dispatched at this round's
terminal commit and never counted green before its own terminal
verdict (the standing R418 honesty rule).

| ID | Finding | Severity | Status | Evidence / Reproduction | Remediation | Retest |
| --- | --- | --- | --- | --- | --- | --- |
| F-437b-01 | SQL Injection (plugin 40018, Medium confidence) on `POST /api/v1/chemistry/sa-score` — 4 alert instances (one per stage report whose active rules touched the chemistry family) | High | **SUPPRESSED (evidenced false positive)** | ZAP's boolean heuristic otherinfo: "The vulnerability was detected by successfully restricting the data originally returned" — the seeded request scored; every attacked payload (`John Doe AND 1=1 --` / `John Doe AND 1=2 --`) degraded to the SAME typed invalid-SMILES row (`SMILES did not parse to a valid molecule`); empty `evidence` field on all four instances | No SQL anywhere in the route's call graph (pydantic → `chem.sa_scoring.sa_scores` → RDKit). Runtime proofs: `TestZapFindingsR438::test_sa_score_never_touches_sql` (sqlite3.connect poisoned on the DURABLE app — the route still scores) and `test_sa_score_boolean_payloads_are_equivalent` (both payloads byte-identical modulo the caller's own echoed input and timing) | `packaging/security/zap-suppressions.json` entry (pluginid 40018 + name + `uri_regex` scoping to the sa-score endpoint, expires 2027-03-07); the next authenticated staged scan re-proves |
| F-437b-02 | Path Traversal (plugin 6, **Low** confidence) on `DELETE /api/v1/database/preferences/{key}` | High | **SUPPRESSED (evidenced false positive) + reflection hardened** | The attack was a non-traversal probe string (`thishouldnotexistandhopefullyitwillnot`); the signal was fed by the 404 body echoing `{key!r}` back; the key flows ONLY into the parameterized `SELECT key FROM user_preferences WHERE key = ?` / `delete_preference` — no filesystem API exists in the route module (statically pinned) | The 404s now carry the fixed message "Unknown preference key." (no echo); traversal-shaped keys provably return plain 404s with no file content: `TestZapFindingsR438::test_preferences_traversal_payloads_are_inert` | suppression entry (pluginid 6 + `uri_regex` on the preferences path, expires 2027-03-07); the next staged scan re-proves |
| F-437b-03 | Application Error Disclosure (plugin 90022) + Debug Error Messages (plugin 10023) — 40+40 instances, every stage report, on `POST /api/v1/chemistry/descriptors` and `POST /api/v1/chemistry/fingerprints` | Low | **FIXED+PINNED (real defect — in the scan launcher, not the API)** | Reproduced locally: the r437b `zap_target.py` seeded through a TestClient context manager (whose exit ran the ASGI lifespan shutdown — the JobManager died) and then served the SAME app object with uvicorn, so every `mode:"job"` submission (the OpenAPI default!) on the scanned socket answered a bare `500 Internal Server Error` — that response body is exactly both plugins' evidence string | `tools/zap_target.py` rewritten: the uvicorn server runs in a daemon thread and seeding goes through the LIVE loopback socket (one lifespan — the scanned surface is the real app, jobs alive); defense-in-depth: `create_app` now revives a shut-down JobManager on a restarted lifespan and the shutdown handler closes the CURRENT manager | `TestZapFindingsR438::test_job_mode_survives_lifespan_restart` (the old pattern was a bare 500; now a real job record) + `test_zap_target_seeds_through_the_live_socket` (launcher pin); live end-to-end: job-mode 200 with a RUNNING job record on the relaunched target, 229-path OpenAPI dumped |
| F-437b-04 | X-Content-Type-Options Header Missing (plugin 10021) — 47 instances, every stage | Low | **FIXED+PINNED** | every scanned response lacked `X-Content-Type-Options: nosniff` | response middleware sets the header on every served response (`setdefault`, so a route-set value wins) | `TestZapFindingsR438::test_nosniff_on_every_response` (200/404/401 lanes) + the next staged scan |
| F-437b-05 | Cross Site Scripting Weakness, Persistent in JSON Response (plugin 40014, Low confidence) — 8 instances on `GET /api/v1/artifacts?filename=<script>` | Low | **ACCEPTED (documented false positive)** | the endpoint has NO `filename` parameter (ignored query param; the registry filter set is workflow/run/job/dataset/model/unowned/limit) — ZAP's own otherinfo concedes "Raised with LOW confidence as the Content-Type is not HTML"; the typed client never renders payloads as HTML | none needed (documented; no suppression — Low does not gate) | the next staged scan |
| F-437b-06 | Timestamp Disclosure - Unix (plugin 10096) — 8 instances on `GET /api/v1/system/resources` | Low | **ACCEPTED (documented)** | the monitoring lane's legitimate `updated_at` epoch fields — a resource monitor that hides its timestamps is useless | none (design) | the next staged scan |
| F-437b-07 | User Agent Fuzzer (plugin 10104, Informational) — 27 instances | Informational | **ACCEPTED (documented)** | odd user agents receive the same typed handling as normal ones (no differential) | none (design) | the next staged scan |

Standing r438 notes: F-356-02 (the cosmetic `branches: ain]` CI
trigger filter) remains **OPEN** pending the owner's preference; the
suppression channel gained the r438 `uri_regex` narrowing field
(`tools/zap_gate.py` — an entry so scoped applies only when EVERY
instance URI matches; mixed-location alerts are never
blanket-suppressed; entries without the field keep the pre-r438
semantics), pinned by `TestZapFindingsR438::test_gate_uri_regex_*`.
The five Highs are gone at source (two suppressed-with-evidence,
one root-fixed, two hardened) — **the severity gate itself is NOT
re-proven until the next authenticated staged scan terminal**, and
until then part26's R18 lane stays PARTIAL, exactly as the honesty
ledger requires.

---

## Round 439 — the ride-24 re-scan verdict (the r438 open lane closed) — appended r439 (part27 continues)

The dispatched authenticated staged re-scan (penetration-test #24 =
run 47767639461 at `b81b8a2e`, the r438 terminal commit) reached its
own terminal 2026-12-07T07:18:17Z: every job green — the passive
baseline, all nine active stages, and the aggregate gate — and the
aggregate gate's own verdict line (quoted verbatim, never read off a
bare job-success):

`zap-gate: High=2 Informational=9 Low=13 suppressed=2 expired_suppressions=0 reports=10 -> PASS`

The severity gate is therefore **re-proven PASS at the remediated
tree**, closing the standing r438 caveat above and moving part26's
R18 lane from PARTIAL to gate-proven. Residual accounting: the 2
suppressed instances are the two evidenced false-positive entries
(F-437b-01/F-437b-02, `uri_regex`-scoped, expiring 2027-03-07,
`expired_suppressions=0` confirming both still live); the residual
High=2 / Informational=9 / Low=13 population and its per-instance
dispositions ride the archived stage reports (artifacts
`zap-baseline`, `zap-stage-*`, `zap-aggregate-verdict` of run
47767639461) — this register records the gate's own verdict line and
adds no interpretation. F-356-02 (the cosmetic `branches: ain]` CI
trigger filter) remains **OPEN** pending the owner's preference —
unchanged.


---

## Round 442 — the ride-25 staged-scan terminal (the first ride at the
ADR-migrated tree; the gate re-proven PASS, the three-instance decode)

The next authenticated staged scan in the standing schedule (penetration-test
#25 = run 47860985284 at `e6f1ad85`, the r441 terminal — the first full ride
over the tree carrying the Modular Monolith ADR + the `pharmaml.application`
migration) reached its own terminal 2026-12-07T16:23:00Z: every job green
(the passive baseline, all nine active stages, the aggregate gate), and the
aggregate gate's own verdict line (quoted verbatim, never read off a bare
job-success):

`zap-gate: High=3 Informational=9 Low=13 suppressed=3 expired_suppressions=0 reports=10 -> PASS`

The severity gate therefore stands re-proven PASS at the migrated tree — the
r438 caveat stays closed (the r439 ride-24 re-proof is now confirmed by a
second consecutive terminal, not a one-off). Instance decode: all three High
instances are plugin-40018 "SQL Injection" on `/api/v1/chemistry/sa-score` —
the exact class the r438 triage dispositioned as an evidenced false positive
(no SQL anywhere in the call graph; the poisoned-sqlite runtime proof +
the boolean-payload equivalence test, both pinned in
`tests/api/test_penetration_security.py::TestZapFindingsR438`, re-verified
green in this repository's own gate legs at the same tree). Ride 24 saw the
class in two stage reports (High=2/suppressed=2); ride 25 sees it in three
(viz-chem-artifacts, docking-pkpd, datasets-db-runs — the chemistry surface
overlaps three stage partitions) — the single `uri_regex`-scoped suppression
(F-437b-01) covered all three instances, hence suppressed=3; no new finding
class appeared anywhere in the ten reports. `expired_suppressions=0` confirms
both owned entries (expiry 2027-03-07) remain live. The per-instance
population and its dispositions ride the archived stage reports (artifacts
`zap-baseline`, `zap-stage-*`, `zap-aggregate-verdict` of run 47860985284) —
this register records the gate's own verdict line and adds no interpretation
beyond the three-instance decode above. F-356-02 (the cosmetic
`branches: ain]` CI trigger filter) remains **OPEN** pending the owner's
preference — unchanged.
