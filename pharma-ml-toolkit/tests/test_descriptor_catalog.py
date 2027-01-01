"""part25 §6 Phase 3 — the descriptor catalog (items 18, 19, 20, 22).

The stable-ID catalog every descriptor/fingerprint feature is selected
from: id, kind, family, description, unit (only where chemically
documented — never guessed), cost class, and missing behavior; the
search/filter lane; and the pre-run column/memory estimate.
"""

from __future__ import annotations

import pytest

from pharmaml.chem.descriptor_catalog import (
    CatalogEntry,
    estimate_selection,
    get_entry,
    rdkit_descriptor_names,
    search_catalog,
)
from pharmaml.exceptions import DataValidationError


class TestCatalogIntegrity:
    def test_every_rdkit_descriptor_has_a_stable_id(self):
        from rdkit.Chem import Descriptors

        entries = search_catalog(family="rdkit_2d")
        expected = {name for name, _ in Descriptors.descList}
        assert {e.label for e in entries} == expected
        # stable IDs: the rdkit. prefix + the descriptor's own name
        assert all(e.id == f"rdkit.{e.label}" for e in entries)

    def test_ids_are_unique(self):
        entries = search_catalog()
        ids = [e.id for e in entries]
        assert len(ids) == len(set(ids))

    def test_units_only_where_documented(self):
        # the documented set carries real units; everything else is
        # honestly None (rendered "undocumented" downstream) — a
        # guessed unit is a scientific defect.
        by_label = {
            e.label: e.unit
            for e in search_catalog(family="rdkit_2d")
        }
        assert by_label["MolWt"] == "g/mol"
        assert by_label["HeavyAtomMolWt"] == "g/mol"
        assert by_label["ExactMolWt"] == "g/mol"
        assert by_label["TPSA"] == "A^2"
        assert by_label["MolLogP"] is not None
        # fr_* fragment counts are dimensionless counts — documented
        assert by_label["fr_tetrazole"] == "count"
        # a descriptor with no documented unit stays None
        assert by_label["MaxEStateIndex"] is None

    def test_every_entry_carries_the_full_contract(self):
        for entry in search_catalog():
            assert isinstance(entry, CatalogEntry)
            assert entry.kind in ("descriptor", "fingerprint")
            assert entry.family
            assert entry.description
            assert entry.cost in ("cheap", "moderate", "expensive")
            assert entry.missing_behavior in ("nan", "row_dropped", "not_applicable")

    def test_fingerprint_entries_declare_family_controls(self):
        by_id = {e.id: e for e in search_catalog(kind="fingerprint")}
        assert set(by_id) >= {
            "fp.morgan", "fp.rdkit", "fp.atom_pair", "fp.avalon",
            "maccs",
        }
        morgan = by_id["fp.morgan"]
        assert morgan.family == "fingerprint"
        # radius is meaningful ONLY for the families that use it
        assert "radius" in morgan.controls
        assert "n_bits" in morgan.controls
        assert "counts" in morgan.controls
        assert "chirality" in morgan.controls
        rdkit_fp = by_id["fp.rdkit"]
        assert "radius" not in rdkit_fp.controls
        assert "counts" not in rdkit_fp.controls
        maccs = by_id["maccs"]
        assert "n_bits" not in maccs.controls  # fixed 166 keys


class TestSearchFilter:
    def test_family_filter(self):
        entries = search_catalog(family="fingerprint")
        assert entries and all(e.family == "fingerprint" for e in entries)

    def test_kind_filter(self):
        entries = search_catalog(kind="descriptor")
        assert entries and all(e.kind == "descriptor" for e in entries)

    def test_free_text_query(self):
        hits = search_catalog(query="molecular weight")
        assert hits, "the documented description must be searchable"
        assert any(e.label == "MolWt" for e in hits)

    def test_query_is_case_insensitive_substring(self):
        assert search_catalog(query="MOLWT")
        assert not search_catalog(query="no-such-descriptor-xyz")

    def test_unknown_family_is_a_typed_rejection(self):
        with pytest.raises(DataValidationError, match="family"):
            search_catalog(family="not_a_family")


class TestSelectionEstimate:
    def test_estimate_columns_and_bytes(self):
        ids = ["rdkit.MolWt", "rdkit.TPSA", "fp.morgan"]
        est = estimate_selection(ids, n_rows=1000)
        assert est["columns"] == 2 + 2048  # morgan defaults to 2048 bits
        assert est["n_rows"] == 1000
        # float64 descriptors + uint8 bits, honestly accounted
        expected = 2 * 1000 * 8 + 2048 * 1000 * 1
        assert est["estimated_bytes"] == expected
        assert est["entries"][0]["id"] == "rdkit.MolWt"
        assert est["entries"][2]["columns"] == 2048

    def test_estimate_rejects_unknown_ids(self):
        with pytest.raises(DataValidationError, match="unknown"):
            estimate_selection(["rdkit.MolWt", "rdkit.NotARealOne"], 10)

    def test_estimate_validates_rows(self):
        with pytest.raises(DataValidationError, match="n_rows"):
            estimate_selection(["rdkit.MolWt"], 0)
        with pytest.raises(DataValidationError, match="n_rows"):
            estimate_selection(["rdkit.MolWt"], -5)

    def test_estimate_empty_selection_is_typed(self):
        with pytest.raises(DataValidationError, match="empty"):
            estimate_selection([], 10)


class TestExactColumnMapping:
    def test_rdkit_names_for_maps_ids_to_engine_names(self):
        names = rdkit_descriptor_names(["rdkit.MolWt", "rdkit.TPSA"])
        assert names == ["MolWt", "TPSA"]

    def test_non_rdkit_ids_are_rejected(self):
        with pytest.raises(DataValidationError, match="rdkit"):
            rdkit_descriptor_names(["fp.morgan"])
        with pytest.raises(DataValidationError, match="unknown"):
            rdkit_descriptor_names(["rdkit.Nope"])

    def test_get_entry(self):
        entry = get_entry("fp.morgan")
        assert entry.id == "fp.morgan"
        with pytest.raises(DataValidationError, match="unknown"):
            get_entry("nope")


class TestExactColumnCompute:
    """Item 18's select-exact-columns contract at the engine: the
    ``columns`` subset lane computes ONLY the requested RDKit names,
    with the same invalid-row accounting as the full suite."""

    def test_subset_computes_only_requested_columns(self):
        from pharmaml.chem.descriptors import compute_descriptors

        frame = compute_descriptors(
            ["CCO", "c1ccccc1"],
            columns=["MolWt", "TPSA"],
            progress=False,
        )
        assert list(frame.columns) == ["SMILES", "MolWt", "TPSA"]
        assert frame["MolWt"].iloc[0] == pytest.approx(46.069, abs=1e-2)

    def test_subset_keeps_invalid_row_accounting(self):
        from pharmaml.chem.descriptors import compute_descriptors

        frame = compute_descriptors(
            ["not_a_smiles", "CCO"],
            columns=["MolWt"],
            progress=False,
        )
        assert frame.index.tolist() == [1]

    def test_unknown_column_is_a_typed_rejection(self):
        from pharmaml.chem.descriptors import compute_descriptors

        with pytest.raises(DataValidationError, match="NotADescriptor"):
            compute_descriptors(["CCO"], columns=["MolWt", "NotADescriptor"])

    def test_subset_rejected_for_non_rdkit_sets(self):
        from pharmaml.chem.descriptors import compute_descriptors

        with pytest.raises(DataValidationError, match="columns"):
            compute_descriptors(
                ["CCO"], descriptor_set="morgan", columns=["MolWt"],
                progress=False,
            )

    def test_catalog_ids_map_through_the_subset_lane(self):
        from pharmaml.chem.descriptors import compute_descriptors

        names = rdkit_descriptor_names(["rdkit.MolWt", "rdkit.TPSA"])
        frame = compute_descriptors(["CCO"], columns=names, progress=False)
        assert list(frame.columns) == ["SMILES", "MolWt", "TPSA"]
