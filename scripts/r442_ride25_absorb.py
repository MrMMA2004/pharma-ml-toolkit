#!/usr/bin/env python3
"""R442 ride-25 verdict absorption: register section + readiness bullet +
CHANGELOG sentence. Byte-level anchors verified via repr before any write."""
from pathlib import Path

ROOT = Path("/home/z/my-project/pharma-ml-toolkit")

REGISTER = ROOT / "docs/QA/SECURITY_REMEDIATION_REGISTER.md"
READINESS = ROOT / "docs/RELEASE_READINESS.md"
CHANGELOG = ROOT / "CHANGELOG.md"

GATE_LINE = ("zap-gate: High=3 Informational=9 Low=13 suppressed=3 "
             "expired_suppressions=0 reports=10 -> PASS")

REGISTER_APPEND = f"""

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

`{GATE_LINE}`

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
"""

READINESS_ANCHOR = "- **Honest limits**: Phase 5's exit gate stays OPEN"
READINESS_BULLET = (
    "- **The ride-25 staged-scan terminal absorbed this round**: the standing\n"
    "  schedule's next authenticated scan (penetration-test #25 = run\n"
    "  47860985284 at `e6f1ad85`) completed 2026-12-07T16:23:00Z — the gate's\n"
    "  own verdict line `" + GATE_LINE + "`: the severity gate re-proven PASS\n"
    "  at the ADR-migrated tree (the second consecutive terminal after the\n"
    "  r439 ride-24 re-proof). All three High instances are the known\n"
    "  plugin-40018 sa-score evidenced false positive appearing in three\n"
    "  overlapping stage partitions (ride 24 saw two); the single\n"
    "  `uri_regex`-scoped suppression covered all three; no new finding\n"
    "  class; `expired_suppressions=0`. The register's Round 442 section\n"
    "  records the decode.\n"
)

CHANGELOG_ANCHOR = "Honest queue: the shell UI extensions"
CHANGELOG_INSERT = (
    "**The ride-25 staged-scan terminal (absorbed the same round)**: the "
    "standing schedule's next authenticated scan (penetration-test #25 = run "
    "47860985284 at `e6f1ad85`) completed 2026-12-07T16:23:00Z with the "
    "aggregate gate's own verdict `" + GATE_LINE + "` — the severity gate "
    "re-proven PASS at the ADR-migrated tree, the second consecutive terminal "
    "after the r439 ride-24 re-proof; all three High instances are the known "
    "plugin-40018 sa-score evidenced false positive (no SQL in the call "
    "graph; the poisoned-sqlite + boolean-equivalence proofs pinned in "
    "TestZapFindingsR438) appearing in three overlapping stage partitions "
    "(ride 24 saw two), the single `uri_regex`-scoped suppression covering "
    "all three, no new finding class, `expired_suppressions=0`; the "
    "register's Round 442 section records the decode. "
)


def byte_find(path: Path, anchor: str) -> int:
    data = path.read_bytes()
    idx = data.find(anchor.encode())
    print(f"{path.name}: anchor at byte {idx} (found={idx >= 0})")
    if idx >= 0:
        print("  context:", repr(data[max(0, idx - 40):idx + len(anchor) + 40].decode(errors="replace"))[:220])
    return idx


# 1. register append (idempotent)
reg = REGISTER.read_text(encoding="utf-8")
if "Round 442 — the ride-25 staged-scan terminal" not in reg:
    with open(REGISTER, "a", encoding="utf-8") as fh:
        fh.write(REGISTER_APPEND)
    print("register: appended")
else:
    print("register: already present")

# 2. readiness bullet before the Honest limits bullet (idempotent)
rdata = READINESS.read_text(encoding="utf-8")
if "The ride-25 staged-scan terminal absorbed this round" not in rdata:
    byte_find(READINESS, READINESS_ANCHOR)
    idx = rdata.find(READINESS_ANCHOR)
    assert idx > 0, "readiness anchor missing"
    rdata = rdata[:idx] + READINESS_BULLET + rdata[idx:]
    READINESS.write_text(rdata, encoding="utf-8")
    print("readiness: inserted")
else:
    print("readiness: already present")

# 3. changelog sentence inside the r442 addendum bullet (idempotent)
cdata = CHANGELOG.read_text(encoding="utf-8")
if "ride-25 staged-scan terminal" not in cdata:
    byte_find(CHANGELOG, CHANGELOG_ANCHOR)
    idx = cdata.find(CHANGELOG_ANCHOR)
    assert idx > 0, "changelog anchor missing"
    cdata = cdata[:idx] + CHANGELOG_INSERT + cdata[idx:]
    CHANGELOG.write_text(cdata, encoding="utf-8")
    print("changelog: inserted")
else:
    print("changelog: already present")

print("--- verification ---")
for p, needle in [
    (REGISTER, "Round 442 — the ride-25 staged-scan terminal"),
    (REGISTER, GATE_LINE),
    (READINESS, GATE_LINE),
    (CHANGELOG, GATE_LINE),
]:
    d = p.read_text(encoding="utf-8")
    print(p.name, "contains:", needle in d)
