"""The data-driven taxonomy sources — part25 Phase 16 (item 95).

The scientific pins these tests enforce:

* the NCBI taxdump parser is validated-input-or-loud-refusal: malformed
  lines, duplicate/conflicting names, oversized payloads and orphan
  names-without-nodes all raise with the line stated;
* the BacDive JSON lane rejects per-record with reasons (nothing
  disappears silently) and never guesses an unrecognized gram/oxygen
  value;
* imported rows arrive BPPL-free — the WHO priority tier can NEVER ride
  a taxonomy import (part24 §2.3 + part25 item 95);
* the merge reports conflicts instead of overwriting the seed (no
  silent losses, no silent replacements);
* the item-96 coverage registry resolves every named organism against
  the live catalog by name or synonym.
"""

from __future__ import annotations

import pytest

from pharmaml.amr.models import BPPLTier, Organism
from pharmaml.amr.taxonomy import all_organisms
from pharmaml.amr.taxonomy_sources import (
    AMR_TAXONOMY_SOURCES_VERSION,
    IMPORT_LIMITS,
    REQUIRED_ORGANISM_COVERAGE,
    SOURCE_LICENSES,
    BacdiveRecordError,
    NcbiTaxdumpError,
    coverage_report,
    import_bacdive_json,
    import_ncbi_taxdump,
    merge_imported_organisms,
    parse_ncbi_names,
    parse_ncbi_nodes,
)


def _names_dmp(*lines: str) -> str:
    return "".join(line + "\n" for line in lines)


# ---------------------------------------------------------------------------
# The license records
# ---------------------------------------------------------------------------


class TestSourceLicenses:
    def test_both_sources_carry_license_records(self) -> None:
        assert sorted(SOURCE_LICENSES) == ["bacdive_json", "ncbi_taxdump"]

    def test_ncbi_is_public_domain_with_unrestricted_redistribution(self) -> None:
        rec = SOURCE_LICENSES["ncbi_taxdump"]
        assert "public domain" in rec.license.lower()
        assert "unrestricted" in rec.redistribution

    def test_bacdive_requires_attribution(self) -> None:
        rec = SOURCE_LICENSES["bacdive_json"]
        assert rec.license == "CC BY 4.0"
        assert "attribution" in rec.redistribution.lower()
        assert "CC BY 4.0" in rec.attribution
        assert "bacdive.dsmz.de" in rec.attribution


# ---------------------------------------------------------------------------
# names.dmp parsing
# ---------------------------------------------------------------------------


class TestParseNcbiNames:
    def test_scientific_name_and_synonyms(self) -> None:
        names = parse_ncbi_names(
            _names_dmp(
                "632\t|\tEscherichia coli\t|\t\t|\tscientific name\t|",
                "632\t|\tE. coli\t|\t\t|\tsynonym\t|",
                "632\t|\tecoli\t|\t\t|\tgenbank common name\t|",
            )
        )
        assert names[632]["name"] == "Escherichia coli"
        assert names[632]["synonyms"] == ("E. coli", "ecoli")

    def test_unknown_name_classes_are_ignored_not_fatal(self) -> None:
        names = parse_ncbi_names(
            _names_dmp(
                "632\t|\tEscherichia coli\t|\t\t|\tscientific name\t|",
                "632\t|\tsome included-in block\t|\t\t|\tincluded-in\t|",
            )
        )
        assert names[632]["synonyms"] == ()

    def test_malformed_line_raises_with_line_number(self) -> None:
        with pytest.raises(NcbiTaxdumpError, match="line 2"):
            parse_ncbi_names(
                _names_dmp(
                    "632\t|\tEscherichia coli\t|\t\t|\tscientific name\t|",
                    "garbage-without-pipes",
                )
            )

    def test_non_integer_tax_id_raises(self) -> None:
        with pytest.raises(NcbiTaxdumpError, match="not an integer"):
            parse_ncbi_names("abc\t|\tThing\t|\t\t|\tscientific name\t|\n")

    def test_non_positive_tax_id_raises(self) -> None:
        with pytest.raises(NcbiTaxdumpError, match="positive"):
            parse_ncbi_names("0\t|\tThing\t|\t\t|\tscientific name\t|\n")

    def test_conflicting_scientific_names_raise(self) -> None:
        with pytest.raises(NcbiTaxdumpError, match="conflicting"):
            parse_ncbi_names(
                _names_dmp(
                    "632\t|\tName one\t|\t\t|\tscientific name\t|",
                    "632\t|\tName two\t|\t\t|\tscientific name\t|",
                )
            )

    def test_name_without_scientific_class_raises(self) -> None:
        with pytest.raises(NcbiTaxdumpError, match="no scientific name"):
            parse_ncbi_names("632\t|\tE. coli\t|\t\t|\tsynonym\t|\n")

    def test_oversized_payload_raises(self) -> None:
        big = _names_dmp(
            "632\t|\tEscherichia coli\t|\t\t|\tscientific name\t|"
        ) + "632\t|\t" + "x" * (IMPORT_LIMITS.max_bytes) + "\t|\t\t|\tsynonym\t|\n"
        with pytest.raises(NcbiTaxdumpError, match="byte cap"):
            parse_ncbi_names(big)

    def test_synonym_cap_enforced(self) -> None:
        lines = ["632\t|\tEscherichia coli\t|\t\t|\tscientific name\t|"]
        for i in range(IMPORT_LIMITS.max_synonyms + 1):
            lines.append(f"632\t|\tsyn{i}\t|\t\t|\tsynonym\t|")
        with pytest.raises(NcbiTaxdumpError, match="synonym cap"):
            parse_ncbi_names(_names_dmp(*lines))


# ---------------------------------------------------------------------------
# nodes.dmp parsing
# ---------------------------------------------------------------------------


class TestParseNcbiNodes:
    def test_rank_and_parent(self) -> None:
        nodes = parse_ncbi_nodes("632\t|\t561\t|\tspecies\t|\n")
        assert nodes[632] == {"parent": 561, "rank": "species"}

    def test_duplicate_tax_id_raises(self) -> None:
        with pytest.raises(NcbiTaxdumpError, match="duplicate"):
            parse_ncbi_nodes(
                "632\t|\t561\t|\tspecies\t|\n632\t|\t561\t|\tspecies\t|\n"
            )

    def test_short_line_raises(self) -> None:
        with pytest.raises(NcbiTaxdumpError, match="line 1"):
            parse_ncbi_nodes("632\t|\t561\n")

    def test_record_cap_enforced(self) -> None:
        lines = "\n".join(
            f"{i}\t|\t1\t|\tsubspecies\t|" for i in range(2, IMPORT_LIMITS.max_records + 3)
        ) + "\n"
        with pytest.raises(NcbiTaxdumpError, match="record cap"):
            parse_ncbi_nodes(lines)


# ---------------------------------------------------------------------------
# The taxdump import
# ---------------------------------------------------------------------------


class TestImportNcbiTaxdump:
    NAMES = _names_dmp(
        "632\t|\tEscherichia coli\t|\t\t|\tscientific name\t|",
        "632\t|\tE. coli\t|\t\t|\tsynonym\t|",
        "9999\t|\tVibrio exampleus\t|\t\t|\tscientific name\t|",
    )
    NODES = _names_dmp(
        "632\t|\t561\t|\tspecies\t|",
        "9999\t|\t66\t|\tspecies\t|",
    )

    def test_rows_carry_real_provenance(self) -> None:
        rows = import_ncbi_taxdump(self.NAMES, self.NODES)
        assert len(rows) == 2
        assert rows[0].tax_id == 632
        assert rows[0].scientific_name == "Escherichia coli"
        assert rows[0].genus == "Escherichia"
        assert rows[0].species == "coli"
        assert rows[0].synonyms == ("E. coli",)
        assert "NCBI Taxonomy taxdump import" in rows[0].taxonomy_source

    def test_imported_rows_are_bppl_free(self) -> None:
        rows = import_ncbi_taxdump(self.NAMES, self.NODES)
        assert all(r.bppl_tier is BPPLTier.NOT_LISTED for r in rows)

    def test_names_without_nodes_refused(self) -> None:
        names = _names_dmp("12345\t|\tOrphanus maximus\t|\t\t|\tscientific name\t|")
        with pytest.raises(NcbiTaxdumpError, match="missing from nodes.dmp"):
            import_ncbi_taxdump(names, self.NODES)

    def test_metadata_is_not_invented(self) -> None:
        rows = import_ncbi_taxdump(self.NAMES, self.NODES)
        # taxdump carries no gram/oxygen facts — the row says so honestly
        assert "pending curation" in rows[0].taxonomy_source
        assert rows[0].organism_group.startswith("ncbi rank: species")

    def test_rank_rides_the_group_field(self) -> None:
        rows = import_ncbi_taxdump(self.NAMES, self.NODES)
        assert "ncbi rank: species" in rows[1].organism_group


# ---------------------------------------------------------------------------
# The BacDive JSON import
# ---------------------------------------------------------------------------


class TestImportBacdiveJson:
    def test_valid_record_round_trip(self) -> None:
        rows, rejects = import_bacdive_json(
            '[{"tax_id": 1280, "scientific_name": "Staphylococcus aureus",'
            ' "genus": "Staphylococcus", "species": "aureus",'
            ' "family": "Staphylococcaceae", "gram_stain": "positive",'
            ' "oxygen_requirement": "facultative_anaerobe",'
            ' "morphology": "coccus, clusters", "synonyms": ["S. aureus"]}]'
        )
        assert rejects == []
        assert len(rows) == 1
        row = rows[0]
        assert row.tax_id == 1280
        assert row.family == "Staphylococcaceae"
        assert row.synonyms == ("S. aureus",)
        assert "BacDive" in row.taxonomy_source

    def test_imported_rows_are_bppl_free(self) -> None:
        rows, _ = import_bacdive_json(
            '[{"tax_id": 1280, "scientific_name": "Staphylococcus aureus",'
            ' "gram_stain": "positive", "oxygen_requirement": "aerobic"}]'
        )
        assert all(r.bppl_tier is BPPLTier.NOT_LISTED for r in rows)

    def test_missing_tax_id_rejected_with_reason(self) -> None:
        rows, rejects = import_bacdive_json(
            '[{"scientific_name": "No Taxid"}]'
        )
        assert rows == []
        assert rejects[0]["reason"].startswith("tax_id")

    def test_missing_name_rejected_with_reason(self) -> None:
        _rows, rejects = import_bacdive_json('[{"tax_id": 5}]')
        assert rejects[0]["reason"].startswith("scientific_name")

    def test_unknown_gram_value_rejected_never_guessed(self) -> None:
        rows, rejects = import_bacdive_json(
            '[{"tax_id": 5, "scientific_name": "Weirdus thing",'
            ' "gram_stain": "sort of purple"}]'
        )
        assert rows == []
        assert "not recognized" in rejects[0]["reason"]

    def test_unknown_oxygen_value_rejected(self) -> None:
        _rows, rejects = import_bacdive_json(
            '[{"tax_id": 5, "scientific_name": "Weirdus thing",'
            ' "gram_stain": "positive", "oxygen_requirement": "sometimes"}]'
        )
        assert "not recognized" in rejects[0]["reason"]

    def test_non_object_record_rejected(self) -> None:
        _, rejects = import_bacdive_json('["just a string"]')
        assert rejects[0]["reason"] == "not a JSON object"

    def test_invalid_json_raises(self) -> None:
        with pytest.raises(BacdiveRecordError, match="not valid JSON"):
            import_bacdive_json("{not json")

    def test_non_array_payload_raises(self) -> None:
        with pytest.raises(BacdiveRecordError, match="JSON array"):
            import_bacdive_json('{"tax_id": 1}')

    def test_genus_species_inferred_from_binomial(self) -> None:
        rows, _ = import_bacdive_json(
            '[{"tax_id": 573, "scientific_name": "Klebsiella pneumoniae",'
            ' "gram_stain": "negative", "oxygen_requirement": "aerobic"}]'
        )
        assert rows[0].genus == "Klebsiella"
        assert rows[0].species == "pneumoniae"


# ---------------------------------------------------------------------------
# The merge + report
# ---------------------------------------------------------------------------


def _organism(tax_id: int, name: str) -> Organism:
    from pharmaml.amr.models import GramStain, OxygenRequirement

    return Organism(
        tax_id=tax_id,
        scientific_name=name,
        genus=name.split()[0] if name.split() else "",
        species=name.split()[1] if len(name.split()) > 1 else "",
        family="",
        gram_stain=GramStain.NOT_APPLICABLE,
        oxygen_requirement=OxygenRequirement.AEROBIC,
        morphology="",
    )


class TestMergeImportedOrganisms:
    def test_new_tax_id_extends_the_catalog(self) -> None:
        report = merge_imported_organisms(
            [_organism(99999, "Novelus organisimus")], "bacdive_json"
        )
        assert report.rows_imported == 1
        assert report.conflicts == []
        assert report.merged_catalog_size == len(all_organisms()) + 1

    def test_same_name_is_a_refresh_not_an_overwrite(self) -> None:
        seed_size = len(all_organisms())
        report = merge_imported_organisms(
            [_organism(562, "Escherichia coli")], "bacdive_json"
        )
        assert report.rows_imported == 1
        assert report.conflicts == []
        assert report.merged_catalog_size == seed_size
        assert any("refresh" in note for note in report.notes)

    def test_name_conflict_is_reported_never_overwritten(self) -> None:
        report = merge_imported_organisms(
            [_organism(562, "Not The Same Organism")], "ncbi_taxdump"
        )
        assert report.conflicts == [
            {
                "tax_id": 562,
                "seed_name": "Escherichia coli",
                "imported_name": "Not The Same Organism",
                "resolution": "seed retained; the operator resolves the conflict",
            }
        ]

    def test_report_carries_the_license_record(self) -> None:
        report = merge_imported_organisms([], "bacdive_json")
        assert report.as_dict()["license"]["license"] == "CC BY 4.0"
        assert report.as_dict()["engine_version"] == AMR_TAXONOMY_SOURCES_VERSION

    def test_rejects_ride_into_the_report(self) -> None:
        report = merge_imported_organisms(
            [_organism(1, "Fine Name")],
            "bacdive_json",
            rejects=[{"record": 0, "reason": "test reject"}],
        )
        assert report.rows_rejected == 1
        assert report.as_dict()["rejects"] == [{"record": 0, "reason": "test reject"}]

    def test_bppl_note_always_present(self) -> None:
        report = merge_imported_organisms([], "ncbi_taxdump")
        assert any("BPPL-free" in note for note in report.notes)


# ---------------------------------------------------------------------------
# Item 96 — the coverage registry
# ---------------------------------------------------------------------------


class TestCoverageReport:
    def test_all_named_organisms_covered(self) -> None:
        report = coverage_report()
        assert report["all_covered"] is True
        assert report["missing"] == []

    def test_coverage_is_synonym_aware(self) -> None:
        # 'C. diff' is a synonym of Clostridioides difficile in the seed
        catalog = list(all_organisms())
        report = coverage_report(catalog)
        assert report["all_covered"] is True

    def test_missing_coverage_is_detected_honestly(self) -> None:
        empty: list[Organism] = []
        report = coverage_report(empty)
        assert report["all_covered"] is False
        assert len(report["missing"]) >= 17

    def test_required_registry_lists_the_three_groups(self) -> None:
        assert sorted(REQUIRED_ORGANISM_COVERAGE) == [
            "gram_negative", "gram_positive", "other_clinically_important",
        ]
        # item 96's named lists ride the registry
        assert "Acinetobacter baumannii" in REQUIRED_ORGANISM_COVERAGE["gram_negative"]
        assert "Streptococcus agalactiae" in REQUIRED_ORGANISM_COVERAGE["gram_positive"]
        assert "Mycobacterium tuberculosis" in REQUIRED_ORGANISM_COVERAGE["other_clinically_important"]
