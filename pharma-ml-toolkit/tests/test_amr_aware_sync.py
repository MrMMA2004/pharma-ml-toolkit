"""Tests for the offline WHO AWaRe verification sync lane (part24 residue)."""

from __future__ import annotations

import pytest

from pharmaml.amr.antibiotics import all_antimicrobials, get_antimicrobial
from pharmaml.amr.aware_sync import (
    AWARE_SYNC_VERSION,
    AwareExtractError,
    AwareSyncLimits,
    apply_aware_sync,
    parse_aware_extract,
    verify_aware_sync,
)

EXTRACT = (
    "antimicrobial,aware_group,class\n"
    "meropenem,Watch,carbapenem\n"
    "ceftriaxone,Access,cephalosporin\n"
    "vancomycin,Reserve,glycopeptide\n"
    "colistin,Reserve,polymyxin\n"
)


def test_verify_reports_matches_and_mismatches_without_mutating_seed():
    before = {am.generic_name: am.aware_group for am in all_antimicrobials()}
    report = verify_aware_sync(EXTRACT, source_version="who-aware-2023")
    assert report.source_version == "who-aware-2023"
    assert report.n_rows == 4
    assert report.n_matched == 2  # meropenem + colistin
    assert report.n_mismatched == 2  # ceftriaxone (Watch seed) + vancomycin (Watch seed)
    mismatch = {m["antimicrobial"]: m for m in report.mismatched}
    assert mismatch["ceftriaxone"]["catalog_group"] == "Watch"
    assert mismatch["ceftriaxone"]["extract_group"] == "Access"
    assert mismatch["vancomycin"]["extract_group"] == "Reserve"
    assert report.rejected_rows == ()
    assert report.catalog_untouched is True
    assert report.as_dict()["sync_version"] == AWARE_SYNC_VERSION
    after = {am.generic_name: am.aware_group for am in all_antimicrobials()}
    assert before == after


def test_alias_lookup_matches_generic_and_reports_unknown_and_missing():
    extract = "name\taware\nTMP-SMX\tAccess\nnot-a-drug\tWatch\n"
    report = verify_aware_sync(extract, source_version="test")
    assert report.n_matched == 1
    assert report.matched[0]["antimicrobial"] == "trimethoprim-sulfamethoxazole"
    assert report.unknown_in_extract == ("not-a-drug",)
    assert "meropenem" in report.missing_in_extract


def test_malformed_rows_are_rejected_with_reasons():
    extract = (
        "antimicrobial,aware_group\n"
        "meropenem,Watch\n"
        ",Access\n"
        "aztreonam,\n"
        "cefepime,UnknownGroup\n"
        "meropenem,Reserve\n"
    )
    rows, rejected = parse_aware_extract(extract, limits=AwareSyncLimits())
    assert [r.antimicrobial for r in rows] == ["meropenem"]
    reasons = [r["reason"] for r in rejected]
    assert any("missing antimicrobial name" in reason for reason in reasons)
    assert any("missing AWaRe group" in reason for reason in reasons)
    assert any("unrecognized AWaRe group" in reason for reason in reasons)
    assert any("conflicting duplicate" in reason for reason in reasons)


def test_missing_header_columns_and_empty_extract_raise():
    with pytest.raises(AwareExtractError):
        parse_aware_extract("")
    with pytest.raises(AwareExtractError):
        parse_aware_extract("name,comment\nmeropenem,ok\n")


def test_size_and_record_caps_raise():
    limits = AwareSyncLimits(max_bytes=40, max_records=1)
    with pytest.raises(AwareExtractError):
        parse_aware_extract("antimicrobial,aware_group\n" + "x" * 50, limits=limits)
    with pytest.raises(AwareExtractError):
        parse_aware_extract(
            "antimicrobial,aware_group\nmeropenem,Watch\ncolistin,Reserve\n",
            limits=limits,
        )


def test_apply_returns_new_catalog_with_verified_groups_and_provenance():
    updated = apply_aware_sync(EXTRACT, source_version="who-aware-2023")
    assert isinstance(updated, tuple)
    by_name = {am.generic_name: am for am in updated}
    assert by_name["ceftriaxone"].aware_group.value == "Access"
    assert "who-aware-2023" in by_name["ceftriaxone"].aware_provenance
    assert by_name["colistin"].aware_group.value == "Reserve"
    # unmatched seed rows keep their original provenance
    assert "seed summary" in by_name["doxycycline"].aware_provenance
    # the seed catalog itself did not change
    assert get_antimicrobial("ceftriaxone").aware_provenance.endswith(
        "verify against the WHO publication on sync)"
    )
