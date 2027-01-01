"""The part25 Phase-16 workspace audit tests — items 93–102.

The pins these tests enforce:

* every item 93–102 has exactly one finding, in order, with a verdict
  from the honest vocabulary (pass / pass_with_notes / gap);
* the audit is LIVE: the no-mixing breakpoint check really calls the
  engine, the NOT_ASSESSED gate really fires, the coverage check
  really resolves the item-96 organisms;
* the honest gaps stay visible — the CARD/RGI license gate, the
  unsupported FASTQ lane and the synthetic demo tables are recorded
  in the report, never laundered into silent passes;
* the four audited assets (route family, frontend page, router lane,
  project skill) are checked against the real tree, with the honest
  skip when a layout lacks them;
* no duplication: the audit reads MODULE_STATUS — the test fails if
  the board and the item-94 check drift apart.
"""

from __future__ import annotations

import pytest

import pharmaml.amr as amr_pkg
from pharmaml.amr.workspace_audit import (
    AMR_WORKSPACE_AUDIT_VERSION,
    FRONTEND_PAGE,
    FRONTEND_WORKSPACES,
    MODULE_ITEM_KEYS,
    PROJECT_SKILL,
    REQUIRED_ADAPTERS,
    REQUIRED_RESISTANCE_TAGS,
    workspace_audit_report,
)


@pytest.fixture(scope="module")
def report() -> dict:
    return workspace_audit_report()


@pytest.fixture(scope="module")
def findings(report: dict) -> dict[str, dict]:
    return {f["item"]: f for f in report["findings"]}


# ---------------------------------------------------------------------------
# The report shape
# ---------------------------------------------------------------------------


class TestReportShape:
    def test_ten_items_in_order(self, findings: dict) -> None:
        assert sorted(findings, key=int) == [
            "93", "94", "95", "96", "97", "98", "99", "100", "101", "102",
        ]

    def test_every_verdict_from_the_honest_vocabulary(self, report: dict) -> None:
        for finding in report["findings"]:
            assert finding["verdict"] in {"pass", "pass_with_notes", "gap"}

    def test_no_gap_verdicts(self, report: dict) -> None:
        # every item's target is implemented or honestly noted — none
        # is an open gap after phase 16
        assert report["summary"]["verdicts"]["gap"] == 0

    def test_summary_counts_match_the_findings(self, report: dict) -> None:
        verdicts = report["summary"]["verdicts"]
        assert verdicts["pass"] + verdicts["pass_with_notes"] + verdicts["gap"] == 10

    def test_every_finding_carries_live_evidence(self, findings: dict) -> None:
        for item, finding in findings.items():
            assert finding["evidence"], f"item {item} has no evidence"

    def test_engine_version_stamped(self, report: dict) -> None:
        assert report["engine_version"] == AMR_WORKSPACE_AUDIT_VERSION
        assert report["phase"].startswith("part25 Phase 16")

    def test_honest_gaps_surfaced_in_summary(self, report: dict) -> None:
        gaps = " | ".join(report["summary"]["honest_gaps"])
        assert "CARD/RGI" in gaps
        assert "FASTQ" in gaps or "FASTQ inputs" in gaps


# ---------------------------------------------------------------------------
# Item 93 — the four assets
# ---------------------------------------------------------------------------


class TestItem93Assets:
    def test_route_family_endpoint_count_is_live(self, findings: dict) -> None:
        evidence = " ".join(findings["93"]["evidence"])
        assert "pharmaml.api.routes.amr" in evidence
        assert "endpoints" in evidence

    def test_frontend_page_checked_or_skipped_honestly(
        self, findings: dict
    ) -> None:
        if FRONTEND_PAGE.is_file():
            assert any(
                "BacteriologyPage.tsx" in e for e in findings["93"]["evidence"]
            )
        else:
            assert any(
                "zip-only" in s for s in findings["93"]["skipped"]
            )

    def test_router_lane_registered(self, findings: dict) -> None:
        if FRONTEND_WORKSPACES.is_file():
            evidence = " ".join(findings["93"]["evidence"])
            assert '"bacteriology-amr"' in evidence

    def test_project_skill_checked_or_skipped_honestly(
        self, findings: dict
    ) -> None:
        if PROJECT_SKILL.is_file():
            assert any(
                "microbiology-amr/SKILL.md" in e
                for e in findings["93"]["evidence"]
            )
        else:
            assert findings["93"]["skipped"]

    def test_no_duplicate_amr_lane_claimed(self, findings: dict) -> None:
        evidence = " ".join(findings["93"]["evidence"])
        assert "no duplicate AMR lane" in evidence


# ---------------------------------------------------------------------------
# Item 94 — the module board
# ---------------------------------------------------------------------------


class TestItem94Modules:
    def test_audit_reads_the_engine_board_without_redeclaring(self) -> None:
        assert set(MODULE_ITEM_KEYS.values()) == set(amr_pkg.MODULE_STATUS)

    def test_every_board_row_cited_in_the_finding(self, findings: dict) -> None:
        evidence = " ".join(findings["94"]["evidence"])
        for label in MODULE_ITEM_KEYS:
            assert label in evidence

    def test_board_states_are_honest_vocabulary(self) -> None:
        for state in amr_pkg.MODULE_STATUS.values():
            assert state["state"].startswith("implemented")

    def test_engine_version_bumped_for_phase16(self) -> None:
        assert amr_pkg.AMR_ENGINE_VERSION == "1.1.0-part25-phase16"

    def test_taxonomy_board_names_the_import_lane(self) -> None:
        scope = amr_pkg.MODULE_STATUS["organism_taxonomy"]["scope"]
        assert "data-driven" in scope
        assert "BacDive" in scope


# ---------------------------------------------------------------------------
# Items 95–96 — the data-driven taxonomy + coverage
# ---------------------------------------------------------------------------


class TestItems95And96:
    def test_item95_cites_the_live_taxdump_parse(self, findings: dict) -> None:
        evidence = " ".join(findings["95"]["evidence"])
        assert "import_ncbi_taxdump" in evidence

    def test_item95_bppl_free_evidence(self, findings: dict) -> None:
        evidence = " ".join(findings["95"]["evidence"])
        assert "BPPL-free" in evidence

    def test_item95_license_records_cited(self, findings: dict) -> None:
        evidence = " ".join(findings["95"]["evidence"])
        assert "public domain" in evidence
        assert "CC BY 4.0" in evidence

    def test_item95_offline_note(self, findings: dict) -> None:
        notes = " ".join(findings["95"]["notes"])
        assert "never fetches live" in notes

    def test_item96_all_covered_live(self, findings: dict) -> None:
        evidence = " ".join(findings["96"]["evidence"])
        assert "all_covered" in evidence or "all 17" in evidence

    def test_item96_summary_catalog_note(self, findings: dict) -> None:
        notes = " ".join(findings["96"]["notes"])
        assert "SUMMARY" in notes


# ---------------------------------------------------------------------------
# Items 97–99 — resistance, breakpoints, uninterpretable
# ---------------------------------------------------------------------------


class TestItems97To99:
    def test_item97_lists_all_seven_specific_tags(self, findings: dict) -> None:
        evidence = " ".join(findings["97"]["evidence"])
        for tag in REQUIRED_RESISTANCE_TAGS[:7]:
            assert tag in evidence

    def test_item97_cites_the_magiorakos_arithmetic(self, findings: dict) -> None:
        evidence = " ".join(findings["97"]["evidence"])
        assert "Magiorakos" in evidence
        assert "coverage-aware" in evidence

    def test_item98_no_cross_standard_fallback_live(self, findings: dict) -> None:
        evidence = " ".join(findings["98"]["evidence"])
        assert "NO_BREAKPOINT" in evidence
        assert "no cross-standard fallback" in evidence

    def test_item98_eucast_i_wording(self, findings: dict) -> None:
        evidence = " ".join(findings["98"]["evidence"])
        assert "Susceptible, increased exposure" in evidence

    def test_item98_synthetic_demo_tables_stay_flagged(self, findings: dict) -> None:
        notes = " ".join(findings["98"]["notes"])
        assert "SYNTHETIC DEMO" in notes

    def test_item99_not_assessed_gate_fired_live(self, findings: dict) -> None:
        evidence = " ".join(findings["99"]["evidence"])
        assert "NOT_ASSESSED" in evidence or "NOT ASSESSED" in evidence

    def test_item99_discordance_report_cited(self, findings: dict) -> None:
        evidence = " ".join(findings["99"]["evidence"])
        assert "discordance" in evidence

    def test_the_no_mixing_check_is_really_live(self) -> None:
        from pharmaml.amr.breakpoints import default_registry
        from pharmaml.amr.breakpoints import interpret as interpret_obs
        from pharmaml.amr.models import (
            ASTCategory,
            ASTMethod,
            ASTObservation,
            ASTValueUnit,
            StandardProvider,
        )

        obs = ASTObservation(
            isolate_id="t",
            antimicrobial="not-a-real-drug",
            method=ASTMethod.BROTH_MICRODILUTION,
            value=2.0,
            unit=ASTValueUnit.MG_L,
        )
        result = interpret_obs(
            obs, "Escherichia coli", default_registry(),
            provider=StandardProvider.EUCAST,
        )
        assert result.category is ASTCategory.NO_BREAKPOINT


# ---------------------------------------------------------------------------
# Items 100–102 — adapters, antibiogram/ML, boundary/security
# ---------------------------------------------------------------------------


class TestItems100To102:
    def test_item100_names_the_adapter_trio(self) -> None:
        assert REQUIRED_ADAPTERS == ("AMRFinderPlus", "ResFinder", "CARD/RGI")

    def test_item100_license_gate_recorded_not_laundered(
        self, findings: dict
    ) -> None:
        notes = " ".join(findings["100"]["notes"])
        assert "LICENSE-GATED" in notes
        assert findings["100"]["verdict"] == "pass_with_notes"

    def test_item100_fastq_refused_honestly(self, findings: dict) -> None:
        notes = " ".join(findings["100"]["notes"])
        assert "FASTQ" in notes
        assert "NOT supported" in notes

    def test_item101_antibiogram_policy_fields(self, findings: dict) -> None:
        evidence = " ".join(findings["101"]["evidence"])
        for needle in (
            "first-isolate", "time window", "minimum denominator",
            "Wilson 95% CI",
        ):
            assert needle in evidence

    def test_item101_ml_split_evidence_is_live(self, findings: dict) -> None:
        evidence = " ".join(findings["101"]["evidence"])
        assert "generate_ml_cohort (live" in evidence
        assert "subject-grouped" in evidence
        assert "site-B" in evidence
        assert "time-aware" in evidence

    def test_item102_boundary_statement_cited(self, findings: dict) -> None:
        evidence = " ".join(findings["102"]["evidence"])
        assert "RESEARCH_BOUNDARY" in evidence

    def test_item102_validation_caps_cited(self, findings: dict) -> None:
        evidence = " ".join(findings["102"]["evidence"])
        assert "hard caps" in evidence

    def test_item102_pdf_and_aware_sync_lanes_are_implemented(self, findings: dict) -> None:
        notes = " ".join(findings["102"]["notes"])
        assert "PDF report" in notes
        assert "artifact-registered" in notes
        assert "AWaRe verification sync lane is implemented" in notes
        assert "queued" not in notes


# ---------------------------------------------------------------------------
# The skipped-checks contract (layout honesty)
# ---------------------------------------------------------------------------


class TestLayoutHonesty:
    def test_skipped_checks_only_when_layout_lacks_the_asset(
        self, report: dict
    ) -> None:
        repo_layout = PROJECT_SKILL.is_file()
        for skipped in report["summary"]["skipped_checks"]:
            assert "skipped" in skipped
            if "skill" in skipped:
                assert not repo_layout

    def test_this_checkout_has_all_four_assets(self) -> None:
        # the dev/CI layout: everything present, nothing skipped
        assert FRONTEND_PAGE.is_file()
        assert FRONTEND_WORKSPACES.is_file()
        assert PROJECT_SKILL.is_file()
