#!/usr/bin/env python
"""The ZAP severity gate (part17 §4.4, Round 356 P1).

Reads one or more ZAP JSON reports, applies the project's documented
false-positive suppression list, and exits non-zero when any
non-suppressed finding is Critical or High — the workflow's agreed
failure policy ("Fail on agreed critical/high findings").

Round 437 (part26 R18 / Phase 16 — the staged scan architecture):
the workflow now produces ONE report per bounded route-family stage
(``tools/zap_stage_config.py`` + ``packaging/security/
zap-stages.json``); the aggregate gate evaluates the UNION of the
stage reports, and the workflow refuses to reach this gate at all
when any stage failed to produce its terminal report (a partial
matrix is an explicit INCOMPLETE, never a silent PASS).

The suppression list (``packaging/security/zap-suppressions.json``)
is the ONLY suppression channel, and every entry must carry:

* ``pluginid`` + ``regex`` — what is suppressed (the alert-name
  pattern; since r438 an optional ``uri_regex`` narrows the entry
  to finding instances on specific endpoints, and such an entry
  applies only when EVERY instance URI matches — a mixed-location
  alert is never blanket-suppressed);
* ``justification`` — why it is a false positive (never blanket);
* ``expires`` — an ISO date after which the entry is dead (the
  standing rule: expired suppressions are silently ignored, so the
  finding comes back and the gate fails again until re-reviewed).

Usage (from pharma-ml-toolkit/, exercised by the CI workflow — the
staged aggregate form; ``--report`` may be passed any number of
times, once per stage report):

    python tools/zap_gate.py \\
        --report "$RUNNER_TEMP/.../zap-report-amr.json" \\
        --report "$RUNNER_TEMP/.../zap-report-docking-pkpd.json" \\
        --suppress packaging/security/zap-suppressions.json

Exit codes: 0 = no Critical/High survivors; 1 = survivors (the
workflow fails); 2 = malformed inputs.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from collections.abc import Sequence
from dataclasses import dataclass, field
from pathlib import Path

#: riskcode -> severity name (ZAP's own mapping: 3=High, 4=Critical).
RISK_NAMES = {
    0: "Informational",
    1: "Low",
    2: "Medium",
    3: "High",
    4: "Critical",
}

#: the failure threshold: anything at or above this exits 1.
FAIL_AT_OR_ABOVE = 3


@dataclass
class Verdict:
    """The gate's decision record (printed as the workflow's summary)."""

    counts: dict[str, int] = field(default_factory=dict)
    suppressed: int = 0
    expired: int = 0
    exit_code: int = 0
    #: how many stage reports were unioned (1 = the pre-r437 single
    #: report form; the staged aggregate passes one per route family)
    reports: int = 1

    def summary(self) -> str:
        parts = [f"{name}={n}" for name, n in sorted(self.counts.items())]
        parts.append(f"suppressed={self.suppressed}")
        parts.append(f"expired_suppressions={self.expired}")
        parts.append(f"reports={self.reports}")
        return " ".join(parts)


def _today_iso() -> str:
    import datetime

    return datetime.date.today().isoformat()


def load_suppressions(path: Path | None) -> list[dict]:
    if path is None or not path.is_file():
        return []
    raw = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(raw, list):
        raise TypeError("suppression file must be a JSON list")
    for entry in raw:
        for key in ("pluginid", "regex", "justification", "expires"):
            if key not in entry:
                raise ValueError(f"suppression entry missing {key!r}: {entry}")
        if not re.search(r"\d{4}-\d{2}-\d{2}", entry["expires"]):
            raise ValueError(f"suppression expires must be ISO date: {entry}")
    return raw


def _suppression_applies(
    alert: dict, suppression: dict, today: str
) -> bool | None:
    """True = suppressed, False = not this entry, None = entry expired."""
    if str(alert.get("pluginid")) != str(suppression["pluginid"]):
        return False
    if not re.search(suppression["regex"], str(alert.get("name", ""))):
        return False
    # r438 (part27 Phase 2): an optional ``uri_regex`` narrows an
    # entry to finding instances on specific endpoints — the entry
    # then suppresses ONLY when every instance URI matches (an alert
    # spanning other endpoints is left to fail the gate honestly).
    # Entries without the field keep the pre-r438 name-only semantics.
    if "uri_regex" in suppression:
        uris = [
            str(instance.get("uri", ""))
            for instance in (alert.get("instances") or [])
        ]
        if not uris or not all(
            re.search(suppression["uri_regex"], uri) for uri in uris
        ):
            return False
    if suppression["expires"] < today:
        return None  # expired: the finding comes back
    return True


def _evaluate_sites(
    sites: list, suppressions: list[dict], today: str, verdict: Verdict
) -> None:
    """Fold one report's sites into the running verdict (the shared
    core of the single-report and the staged union forms)."""
    for site in sites:
        for alert in site.get("alerts", []):
            risk = int(alert.get("riskcode", 0))
            name = RISK_NAMES.get(risk, f"riskcode-{risk}")
            verdict.counts[name] = verdict.counts.get(name, 0) + 1
            if risk < FAIL_AT_OR_ABOVE:
                continue
            state = None
            for suppression in suppressions:
                applies = _suppression_applies(alert, suppression, today)
                if applies is None:
                    verdict.expired += 1
                elif applies:
                    state = True
                    break
            if state:
                verdict.suppressed += 1
            else:
                verdict.exit_code = 1


def gate_report(
    report_path: Path, suppressions_path: Path | None = None
) -> Verdict:
    """Evaluate one ZAP JSON report against the severity policy."""
    today = _today_iso()
    suppressions = load_suppressions(suppressions_path)
    payload = json.loads(report_path.read_text(encoding="utf-8"))
    verdict = Verdict()
    sites = payload.get("site", []) if isinstance(payload, dict) else []
    _evaluate_sites(sites, suppressions, today, verdict)
    return verdict


def gate_reports(
    report_paths: Sequence[Path], suppressions_path: Path | None = None
) -> Verdict:
    """Evaluate the UNION of the staged reports (one per bounded
    route-family group) against the same severity policy — a finding
    anywhere in the partition fails the aggregate exactly as it
    failed the single-job form."""
    if not report_paths:
        raise ValueError("gate_reports needs at least one report path")
    today = _today_iso()
    suppressions = load_suppressions(suppressions_path)
    verdict = Verdict(reports=len(report_paths))
    for report_path in report_paths:
        payload = json.loads(report_path.read_text(encoding="utf-8"))
        sites = payload.get("site", []) if isinstance(payload, dict) else []
        _evaluate_sites(sites, suppressions, today, verdict)
    return verdict


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument(
        "--report", type=Path, required=True, action="append",
        help=(
            "one ZAP JSON report; repeat per stage report (the staged "
            "aggregate form)"
        ),
    )
    parser.add_argument(
        "--suppress", type=Path, required=True,
        help="the documented suppression list (JSON)",
    )
    args = parser.parse_args(argv)
    try:
        verdict = gate_reports(args.report, args.suppress)
    except (OSError, ValueError, TypeError, json.JSONDecodeError) as exc:
        print(f"zap-gate malformed input: {exc}", file=sys.stderr)
        return 2
    print(
        f"zap-gate: {verdict.summary()} "
        f"-> {'FAIL' if verdict.exit_code else 'PASS'}"
    )
    return verdict.exit_code


if __name__ == "__main__":
    sys.exit(main())
