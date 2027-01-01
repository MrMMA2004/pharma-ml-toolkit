"""part25 Phase 6 -- the automatic binding-site / grid-box lane at the
engine (``pharmaml.docking.grid_sites``).

The four valid auto sources (the master prompt's own list), the shared
box geometry, the honest typed refusals, and the documented
LIGSITE-style pocket detector.  The one rule the whole module is
built around is pinned first: the protein centroid is NEVER a site.

The pocket-scan fixture is a synthetic watertight shell (260 atoms on
a radius-7 A sphere) whose single central cavity the detector must
find at the origin -- a geometry with a known answer, unlike a real
protein where "the pocket" is a matter of interpretation.  The real
1CRN crambin rides as the realism check (deterministic ranking, honest
coverage), never as a ground-truth pocket oracle.
"""

from __future__ import annotations

import math
from pathlib import Path

import numpy as np
import pytest

from pharmaml.docking.grid_sites import (
    CENTROID_REFUSAL_NOTE,
    DEFAULT_PADDING,
    ELEMENT_RADII,
    MAX_LATTICE_CELLS,
    SITE_METHODS,
    AtomCoverage,
    StructureAtom,
    box_from_coordinates,
    parse_structure_atoms,
    scan_pockets,
    site_from_ligand_coordinates,
    site_from_ligand_text,
    site_from_selected_residues,
)
from pharmaml.exceptions import DataValidationError

CRAMBIN = Path(__file__).parent / "data" / "1crn.pdb"


def _atom_line(
    serial: int,
    name: str,
    resname: str,
    chain: str,
    resseq: int,
    x: float,
    y: float,
    z: float,
    element: str = "C",
    record: str = "ATOM",
) -> str:
    return (
        f"{record}  {serial:5d} {name:>4s} {resname:>3s} {chain:1s}{resseq:4d}    "
        f"{x:8.3f}{y:8.3f}{z:8.3f}  1.00  0.00          {element:>2s}"
    )


def _shell_fixture(radius: float = 7.0, n: int = 260, seed: int = 11) -> str:
    """A watertight atom shell around the origin (the known-answer cavity)."""
    rng = np.random.default_rng(seed)
    lines = []
    for i in range(n):
        v = rng.normal(size=3)
        v /= np.linalg.norm(v)
        p = v * radius
        element = "N" if i % 5 == 0 else "C"
        name = " N  " if element == "N" else " CA "
        lines.append(_atom_line(i + 1, name, "GLU", "A", 10 + i % 40, *p, element))
    return "\n".join(lines)


def _flat_sheet(n: int = 200, spacing: float = 1.5) -> str:
    """A flat exposed sheet -- geometrically NOT a pocket."""
    lines = []
    for i in range(n):
        x = (i % 20) * spacing
        y = (i // 20) * spacing
        lines.append(_atom_line(i + 1, " CA ", "GLY", "A", 10 + i % 40, x, y, 0.0))
    return "\n".join(lines)


class TestThePinnedRules:
    def test_the_centroid_refusal_note_is_pinned_verbatim(self):
        assert CENTROID_REFUSAL_NOTE == (
            "The whole-protein centroid is never offered as a binding site -- "
            "for an arbitrary apo structure it is a geometric average, not a "
            "pocket; use a co-crystal ligand, known ligand coordinates, "
            "curated residues, or the documented pocket scan."
        )

    def test_the_four_valid_methods_are_the_master_prompts_own(self):
        assert SITE_METHODS == (
            "reference_ligand",
            "ligand_coordinates",
            "selected_residues",
            "pocket_scan",
        )

    def test_no_module_surface_computes_a_whole_protein_centroid(self):
        """The module must never grow a centroid-as-site code path."""
        import inspect

        import pharmaml.docking.grid_sites as module

        for name, fn in vars(module).items():
            if not inspect.isfunction(fn) or fn.__module__ != module.__name__:
                continue
            source = inspect.getsource(fn)
            assert "coords.mean(axis=0)" not in source, (
                f"{name} averages atom coordinates -- the centroid-as-site "
                "rule forbids it (box midpoints of a SOURCE are the only "
                "centres this module computes)"
            )


class TestParseStructureAtoms:
    def test_fixed_columns_parse_with_metadata(self):
        text = _atom_line(1, " CA ", "ALA", "A", 5, 1.0, 2.0, 3.0, "C")
        atom = parse_structure_atoms(text)[0]
        assert atom == StructureAtom(
            serial=1, name="CA", resname="ALA", chain="A", resseq=5,
            x=1.0, y=2.0, z=3.0, element="C",
        )
        assert atom.residue_id == "A:5"

    def test_token_fallback_parses_chain_less_records(self):
        line = "ATOM      2  CA  ALA   6       4.000   5.000   6.000  1.00  0.00           C"
        atom = parse_structure_atoms(line)[0]
        assert (atom.chain, atom.resseq, atom.xyz) == ("", 6, (4.0, 5.0, 6.0))

    def test_hetatm_records_count(self):
        text = _atom_line(1, " C1 ", "LIG", "B", 301, 0.0, 0.0, 0.0, "C", "HETATM")
        assert parse_structure_atoms(text)[0].resname == "LIG"

    def test_two_letter_elements_are_recognised(self):
        text = _atom_line(1, " BR ", "BRW", "A", 1, 0.0, 0.0, 0.0, "BR")
        assert parse_structure_atoms(text)[0].element == "BR"
        assert "BR" in ELEMENT_RADII

    def test_empty_text_is_a_typed_refusal(self):
        with pytest.raises(DataValidationError, match="no ATOM/HETATM records"):
            parse_structure_atoms("REMARK   nothing here\n")

    def test_the_real_crambin_parses(self):
        atoms = parse_structure_atoms(CRAMBIN.read_text())
        assert len(atoms) > 300
        assert all(math.isfinite(a.x) for a in atoms)


class TestBoxGeometry:
    def test_midpoint_centre_and_symmetric_margin(self):
        center, size = box_from_coordinates(
            np.array([[0.0, 0.0, 0.0], [10.0, 4.0, 2.0]]), 4.0
        )
        assert center == (5.0, 2.0, 1.0)
        assert size == (18.0, 12.0, 10.0)

    def test_zero_margin_is_the_pure_extent(self):
        _, size = box_from_coordinates(np.array([[0.0, 0.0, 0.0], [8.0, 0.0, 0.0]]), 0.0)
        assert size == (8.0, 0.0, 0.0)

    def test_negative_margin_is_refused(self):
        with pytest.raises(DataValidationError, match="padding must be >= 0"):
            box_from_coordinates(np.zeros((2, 3)), -1.0)


class TestLigandCoordinatesLane:
    def test_known_box_math(self):
        site = site_from_ligand_coordinates(
            [[0.0, 0.0, 0.0], [10.0, 4.0, 2.0]], [], padding=4.0
        )
        assert site.method == "ligand_coordinates"
        assert site.center == (5.0, 2.0, 1.0)
        assert site.size == (18.0, 12.0, 10.0)
        assert site.margin == 4.0
        assert site.confidence == pytest.approx(0.85)

    def test_numpy_rows_are_accepted(self):
        site = site_from_ligand_coordinates(
            np.array([[0.0, 0.0, 0.0], [6.0, 0.0, 0.0]]), [], padding=2.0
        )
        assert site.size == (10.0, 4.0, 4.0)

    def test_empty_rows_refused(self):
        with pytest.raises(DataValidationError, match="cannot be empty"):
            site_from_ligand_coordinates([], [])

    @pytest.mark.parametrize(
        "rows", [[[1.0, 2.0]], [[1.0, 2.0, 3.0, 4.0]], [["a", 2.0, 3.0]], [[1.0, 2.0, float("nan")]]]
    )
    def test_malformed_rows_are_typed_refusals(self, rows):
        with pytest.raises(DataValidationError):
            site_from_ligand_coordinates(rows, [])

    def test_box_geometry_rejects_non_finite_coordinates_and_padding(self):
        for coords, padding in (
            (np.asarray([[0.0, 0.0, 0.0], [float("nan"), 1.0, 1.0]]), 4.0),
            (np.asarray([[0.0, 0.0, 0.0]]), float("inf")),
        ):
            with pytest.raises(DataValidationError):
                box_from_coordinates(coords, padding)

    def test_zero_receptor_coverage_note_is_honest(self):
        site = site_from_ligand_coordinates(
            [[100.0, 100.0, 100.0]],
            parse_structure_atoms(
                _atom_line(1, " CA ", "ALA", "A", 1, 0.0, 0.0, 0.0)
            ),
        )
        assert site.atom_coverage.receptor_atoms_in_box == 0
        assert any("share one coordinate frame" in n for n in site.notes)


class TestReferenceLigandLane:
    def test_co_crystal_text_site(self):
        ligand = "\n".join(
            _atom_line(i + 1, " C1 ", "LIG", "B", 301, x, 1.0, 1.0, "C", "HETATM")
            for i, x in enumerate((1.0, 3.0))
        )
        site = site_from_ligand_text(ligand, [], padding=2.0)
        assert site.method == "reference_ligand"
        assert site.chain == "B"
        assert site.center == (2.0, 1.0, 1.0)
        assert site.confidence == pytest.approx(0.9)
        assert "co-crystal ligand (2 atoms" in site.source

    def test_ligand_text_needs_atoms(self):
        with pytest.raises(DataValidationError):
            site_from_ligand_text("REMARK nothing\n", [])

    def test_coverage_counts_receptor_atoms_in_the_box(self):
        ligand = _atom_line(1, " C1 ", "LIG", "B", 301, 0.0, 0.0, 0.0, "C", "HETATM")
        receptor = "\n".join(
            _atom_line(i + 1, " CA ", "ALA", "A", i + 1, 0.5, 0.5, 0.5)
            for i in range(3)
        ) + "\n" + _atom_line(9, " CA ", "ALA", "A", 9, 50.0, 50.0, 50.0)
        site = site_from_ligand_text(ligand, parse_structure_atoms(receptor))
        assert site.atom_coverage.receptor_atoms_total == 4
        assert site.atom_coverage.receptor_atoms_in_box == 3
        assert site.atom_coverage.lining_residues == 3


class TestSelectedResiduesLane:
    RECEPTOR = "\n".join(
        [
            _atom_line(1, " CA ", "ALA", "A", 5, 0.0, 0.0, 0.0),
            _atom_line(2, " CB ", "ALA", "A", 5, 1.0, 0.0, 0.0),
            _atom_line(3, " CA ", "ALA", "A", 6, 6.0, 0.0, 0.0),
            _atom_line(4, " CA ", "ALA", "B", 6, 60.0, 0.0, 0.0),
        ]
    )

    def test_the_box_encloses_the_selected_atoms(self):
        atoms = parse_structure_atoms(self.RECEPTOR)
        site = site_from_selected_residues(atoms, ["A:5", "A:6"], padding=2.0)
        assert site.method == "selected_residues"
        assert site.center == (3.0, 0.0, 0.0)
        assert site.size == (10.0, 4.0, 4.0)
        assert site.chain == "A"
        assert site.confidence == pytest.approx(0.75)
        assert "2 selected residue(s), 3 atoms" in site.source

    def test_unknown_ids_are_named_in_the_refusal(self):
        atoms = parse_structure_atoms(self.RECEPTOR)
        with pytest.raises(DataValidationError, match=r"A:404.*A:405"):
            site_from_selected_residues(atoms, ["A:5", "A:404", "A:405"])

    def test_bare_number_across_chains_demands_the_qualifier(self):
        atoms = parse_structure_atoms(self.RECEPTOR)
        with pytest.raises(DataValidationError, match="qualify it"):
            site_from_selected_residues(atoms, ["6"])

    def test_bare_number_unique_matches(self):
        atoms = parse_structure_atoms(self.RECEPTOR)
        site = site_from_selected_residues(atoms, ["5"])
        assert site.source.startswith("1 selected residue")

    def test_leading_zero_residue_ids_normalize(self):
        atoms = parse_structure_atoms(self.RECEPTOR)
        site = site_from_selected_residues(atoms, ["A:005"])
        assert site.source == "1 selected residue(s), 2 atoms"

    def test_blank_id_is_refused(self):
        atoms = parse_structure_atoms(self.RECEPTOR)
        with pytest.raises(DataValidationError, match="cannot be blank"):
            site_from_selected_residues(atoms, ["  "])

    def test_empty_receptor_is_refused(self):
        with pytest.raises(DataValidationError, match="empty"):
            site_from_selected_residues([], ["A:5"])


class TestPocketScan:
    def test_the_known_cavity_is_found_at_the_origin(self):
        atoms = parse_structure_atoms(_shell_fixture())
        pockets = scan_pockets(atoms, step=1.0, padding=4.0)
        assert pockets, "the watertight shell's cavity must be found"
        top = pockets[0]
        assert top.pocket_id == "pocket-1"
        assert all(abs(c) < 2.0 for c in top.center), (
            f"the cavity centre must sit at the origin, got {top.center}"
        )
        assert top.buried_points >= 100
        assert top.method == "pocket_scan"
        assert top.chain == "A"

    def test_ranking_is_by_volume_and_deterministic(self):
        atoms = parse_structure_atoms(_shell_fixture())
        first = scan_pockets(atoms, step=1.0, padding=4.0)
        second = scan_pockets(atoms, step=1.0, padding=4.0)
        assert [p.as_dict() for p in first] == [p.as_dict() for p in second]
        sizes = [p.buried_points for p in first]
        assert sizes == sorted(sizes, reverse=True)

    def test_the_centroid_refusal_rides_every_pocket(self):
        atoms = parse_structure_atoms(_shell_fixture())
        for pocket in scan_pockets(atoms):
            assert CENTROID_REFUSAL_NOTE in pocket.notes

    def test_the_confidence_formula_is_stated_and_bounded(self):
        atoms = parse_structure_atoms(_shell_fixture())
        top = scan_pockets(atoms)[0]
        expected = min(0.9, 0.3 + 0.5 * min(1.0, top.volume_a3 / 500.0))
        assert top.confidence == pytest.approx(expected)
        assert any("0.3 + 0.5" in n for n in top.notes)
        for pocket in scan_pockets(atoms):
            assert 0.0 <= pocket.confidence <= 0.9

    def test_the_detector_is_documented_in_the_source(self):
        atoms = parse_structure_atoms(_shell_fixture())
        top = scan_pockets(atoms)[0]
        assert "LIGSITE-style burial scan" in top.source
        assert "Hendlich" in top.notes[0]

    def test_min_points_filters_small_clusters(self):
        atoms = parse_structure_atoms(_shell_fixture())
        strict = scan_pockets(atoms, min_points=200)
        assert all(p.buried_points >= 200 for p in strict)

    def test_max_pockets_caps_the_candidate_list(self):
        atoms = parse_structure_atoms(_shell_fixture())
        assert len(scan_pockets(atoms, max_pockets=2)) <= 2

    def test_a_flat_exposed_sheet_is_not_a_pocket(self):
        atoms = parse_structure_atoms(_flat_sheet())
        pockets = scan_pockets(atoms, step=1.0, padding=4.0)
        assert pockets == [], (
            "an exposed sheet has no enclosed cavity -- the detector must "
            "honestly find nothing (and must NOT offer the centroid)"
        )

    def test_empty_receptor_is_refused(self):
        with pytest.raises(DataValidationError, match="no centroid fallback exists"):
            scan_pockets([])

    def test_scan_rejects_non_finite_and_invalid_parameters(self):
        atoms = parse_structure_atoms(_shell_fixture())
        invalid = (
            {"step": float("nan")},
            {"reach": float("inf")},
            {"padding": float("nan")},
            {"max_pockets": 0},
            {"min_points": 0},
        )
        for kwargs in invalid:
            with pytest.raises(DataValidationError):
                scan_pockets(atoms, **kwargs)

    def test_step_bounds_are_enforced(self):
        atoms = parse_structure_atoms(_shell_fixture())
        with pytest.raises(DataValidationError, match="0.25-2.0"):
            scan_pockets(atoms, step=0.1)
        with pytest.raises(DataValidationError, match="0.25-2.0"):
            scan_pockets(atoms, step=2.5)

    def test_the_lattice_guard_refuses_rather_than_stall(self):
        atoms = parse_structure_atoms(_shell_fixture())
        with pytest.raises(DataValidationError, match="lattice"):
            scan_pockets(atoms, step=0.25, reach=1e6)

    def test_the_real_crambin_answers_deterministically(self):
        atoms = parse_structure_atoms(CRAMBIN.read_text())
        pockets = scan_pockets(atoms, step=1.0, padding=4.0)
        assert 1 <= len(pockets) <= 5
        assert [p.pocket_id for p in pockets] == [
            f"pocket-{i + 1}" for i in range(len(pockets))
        ]
        for pocket in pockets:
            assert pocket.atom_coverage.receptor_atoms_total == len(atoms)
            assert pocket.size[0] > 0
        # a crambin-sized protein's largest pocket covers a real atom
        # fraction but never claims the whole structure is one site
        assert 0 < pockets[0].atom_coverage.receptor_atoms_in_box < len(atoms)


class TestCandidateContract:
    def test_as_dict_carries_every_preview_field(self):
        site = site_from_ligand_coordinates(
            [[0.0, 0.0, 0.0], [10.0, 0.0, 0.0]], [], padding=4.0
        )
        payload = site.as_dict()
        assert set(payload) >= {
            "method", "source", "chain", "center", "size", "margin",
            "units", "confidence", "atom_coverage", "notes",
        }
        assert payload["units"] == "angstrom"
        assert payload["center"] == [5.0, 0.0, 0.0]
        assert payload["size"] == [18.0, 8.0, 8.0]
        assert payload["atom_coverage"]["receptor_atoms_total"] == 0

    def test_pocket_fields_ride_only_the_scan(self):
        atoms = parse_structure_atoms(_shell_fixture())
        top = scan_pockets(atoms)[0]
        payload = top.as_dict()
        assert payload["pocket_id"] == "pocket-1"
        assert payload["buried_points"] == top.buried_points
        assert payload["volume_a3"] == pytest.approx(top.volume_a3)
        ligand = site_from_ligand_coordinates([[0.0] * 3], [])
        assert "pocket_id" not in ligand.as_dict()

    def test_coverage_caps_the_lining_residue_ids_but_not_the_count(self):
        atoms = parse_structure_atoms(_shell_fixture())
        top = scan_pockets(atoms)[0]
        coverage = top.atom_coverage
        assert isinstance(coverage, AtomCoverage)
        assert coverage.lining_residues >= len(coverage.lining_residue_ids)
        assert len(coverage.lining_residue_ids) <= 24

    def test_default_padding_is_the_documented_margin(self):
        assert DEFAULT_PADDING == 4.0

    def test_the_lattice_guard_is_exported_and_sane(self):
        assert MAX_LATTICE_CELLS == 12_000_000

    def test_site_candidate_is_frozen(self):
        import dataclasses

        site = site_from_ligand_coordinates([[0.0, 0.0, 0.0]], [])
        with pytest.raises(dataclasses.FrozenInstanceError):
            site.center = (1.0, 2.0, 3.0)  # type: ignore[misc]
