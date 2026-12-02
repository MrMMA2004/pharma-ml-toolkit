"""part25 Phase 5 -- the ``allow_bad_res`` lane end to end at the engine.

The reference fixture is the real 1CRN crambin with five residues
BROKEN the way real structures break (truncated records the templates
cannot match) and renumbered to the identifiers of the original user
report: ``A:972, A:973, A:976, A:992, A:1014``.  The strict default
names them; the opt-in fallback removes them with a full audit
(per-residue atom counts); the binding-site check flags proximity; the
original file is never modified.
"""

from __future__ import annotations

import math
from pathlib import Path

import pytest

from pharmaml.docking.receptor import _parse_resseq_key, prepare_protein
from pharmaml.exceptions import DataValidationError, DockingError

pytest.importorskip("rdkit")
pytest.importorskip("meeko")

CRAMBIN = Path(__file__).parent / "data" / "1crn.pdb"

#: (residue id, atom records kept) -- 972/973 truncated to a single
#: atom, the other three to three atoms, so the per-residue accounting
#: is NOT a uniform count.
BROKEN = (("A:972", 1), ("A:973", 1), ("A:976", 3), ("A:992", 3), ("A:1014", 3))
TARGET_SEQ = {"A:972": 972, "A:973": 973, "A:976": 976, "A:992": 992, "A:1014": 1014}


def _broken_crambin(tmp_path: Path) -> tuple[Path, dict[str, tuple[float, float, float]]]:
    """1CRN with the first five residues truncated + renumbered.

    Returns the written PDB and each broken residue's centroid
    (computed from the kept records, so the proximity tests need no
    hardcoded coordinates).
    """
    atoms = [l for l in CRAMBIN.read_text().splitlines() if l.startswith(("ATOM", "HETATM"))]
    groups: dict[tuple[str, str, str], list[str]] = {}
    order: list[tuple[str, str, str]] = []
    for line in atoms:
        key = _parse_resseq_key(line)
        if key not in groups:
            groups[key] = []
            order.append(key)
        groups[key].append(line)
    out: list[str] = []
    centroids: dict[str, tuple[float, float, float]] = {}
    for index, key in enumerate(order):
        records = groups[key]
        if index < len(BROKEN):
            rid, keep = BROKEN[index]
            resseq = TARGET_SEQ[rid]
            kept = records[:keep]
            for line in kept:
                out.append(line[:22] + f"{resseq:4d}" + line[26:])
            pts = [
                (float(l[30:38]), float(l[38:46]), float(l[46:54])) for l in kept
            ]
            centroids[rid] = tuple(  # type: ignore[assignment]
                sum(c) / len(c) for c in zip(*pts)
            )
        else:
            out.extend(records)
    src = tmp_path / "broken.pdb"
    src.write_text("\n".join(out) + "\nTER\nEND\n", encoding="utf-8")
    return src, centroids


@pytest.fixture()
def broken(tmp_path: Path) -> tuple[Path, dict[str, tuple[float, float, float]]]:
    return _broken_crambin(tmp_path)


class TestStrictDefault:
    def test_strict_names_every_broken_residue(self, broken) -> None:
        src, _ = broken
        with pytest.raises(DockingError) as excinfo:
            prepare_protein(src, src.parent / "out.pdbqt")
        message = str(excinfo.value)
        for rid, _count in BROKEN:
            assert rid in message, f"{rid} missing from the strict refusal"

    def test_the_default_is_off(self, broken) -> None:
        """part25 Phase 5: opt-in and OFF by default -- no kwargs."""
        src, _ = broken
        with pytest.raises(DockingError):
            prepare_protein(src, src.parent / "out.pdbqt")


class TestOptInRemoval:
    def test_ids_and_per_residue_atom_counts(self, broken) -> None:
        src, _ = broken
        report = prepare_protein(
            src, src.parent / "out.pdbqt", allow_bad_res=True
        )
        assert report.bad_residue_ids == [rid for rid, _ in BROKEN]
        assert report.bad_residues_removed == 5
        assert report.bad_residue_atoms == {rid: n for rid, n in BROKEN}
        # the receptor itself built from the 41 intact residues
        assert report.output_atoms > 0
        assert report.residues == 46 - 5

    def test_the_audit_rides_as_dict_and_str(self, broken) -> None:
        src, _ = broken
        report = prepare_protein(
            src, src.parent / "out.pdbqt", allow_bad_res=True
        )
        payload = report.as_dict()
        assert payload["bad_residue_ids"] == [rid for rid, _ in BROKEN]
        assert payload["bad_residue_atoms"]["A:976"] == 3
        assert payload["bad_residues_near_site"] == []
        text = str(report)
        assert "A:1014(3 atoms)" in text
        assert any("allow_bad_res" in note for note in report.notes)

    def test_the_clean_receptor_is_separate_and_source_untouched(self, broken) -> None:
        src, _ = broken
        before = src.read_bytes()
        report = prepare_protein(
            src, src.parent / "cleaned.pdbqt", allow_bad_res=True
        )
        assert report.output_pdbqt.name == "cleaned.pdbqt"
        assert report.output_pdbqt != src
        assert src.read_bytes() == before  # never overwritten
        assert report.output_pdbqt.is_file()

    def test_clean_receptor_lacks_the_broken_records(self, broken) -> None:
        src, _ = broken
        report = prepare_protein(
            src, src.parent / "out.pdbqt", allow_bad_res=True
        )
        text = report.output_pdbqt.read_text(encoding="utf-8")
        # the resseq COLUMN of every ATOM record, never a blind
        # substring scan (coordinates can legitimately carry 972)
        columns = {
            line[22:26].strip()
            for line in text.splitlines()
            if line.startswith("ATOM")
        }
        for resseq in TARGET_SEQ.values():
            assert str(resseq) not in columns, (
                f"a record of the removed residue {resseq} survived"
            )


class TestBindingSiteProximity:
    def test_near_site_flag_and_warning_note(self, broken) -> None:
        src, centroids = broken
        # a tight site around A:972's own centroid
        cx, cy, cz = centroids["A:972"]
        report = prepare_protein(
            src,
            src.parent / "out.pdbqt",
            allow_bad_res=True,
            binding_site=(cx, cy, cz, 1.5),
        )
        assert "A:972" in report.bad_residues_near_site
        assert "A:1014" not in report.bad_residues_near_site
        warnings = [n for n in report.notes if n.startswith("WARNING")]
        assert warnings and "A:972" in warnings[0]

    def test_far_site_flags_nothing(self, broken) -> None:
        src, _ = broken
        report = prepare_protein(
            src,
            src.parent / "out.pdbqt",
            allow_bad_res=True,
            binding_site=(999.0, 999.0, 999.0, 10.0),
        )
        assert report.bad_residues_near_site == []
        assert not any(n.startswith("WARNING") for n in report.notes)

    def test_no_site_means_no_proximity_check(self, broken) -> None:
        src, _ = broken
        report = prepare_protein(
            src, src.parent / "out.pdbqt", allow_bad_res=True
        )
        assert report.bad_residues_near_site == []

    @pytest.mark.parametrize(
        "site",
        [
            (1.0, 2.0, 3.0),            # wrong arity
            (1.0, 2.0, 3.0, 0.0),       # zero radius
            (1.0, 2.0, 3.0, -5.0),      # negative radius
            (float("nan"), 0.0, 0.0, 5.0),  # non-finite coordinate
        ],
    )
    def test_invalid_sites_are_typed_refusals(self, broken, site) -> None:
        src, _ = broken
        with pytest.raises(DataValidationError):
            prepare_protein(
                src, src.parent / "out.pdbqt", allow_bad_res=True, binding_site=site
            )


class TestCentroidMath:
    def test_residue_centroid_of_known_records(self) -> None:
        from pharmaml.docking.receptor import _residue_centroid

        lines = [
            "ATOM      1  N   ALA A 972       1.000   3.000   5.000  1.00  0.00           N",
            "ATOM      2  CA  ALA A 972       3.000   7.000  11.000  1.00  0.00           C",
        ]
        centroid = _residue_centroid(lines)
        assert centroid is not None
        assert math.isclose(centroid[0], 2.0)
        assert math.isclose(centroid[1], 5.0)
        assert math.isclose(centroid[2], 8.0)

    def test_residue_centroid_of_unparseable_records_is_none(self) -> None:
        from pharmaml.docking.receptor import _residue_centroid

        assert _residue_centroid(["ATOM no coordinates here"]) is None
