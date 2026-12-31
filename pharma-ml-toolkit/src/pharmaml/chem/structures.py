"""Bounded molecular structure conversion for local Studio workflows.

The public entry point converts small SMILES batches to canonical SMILES,
canonical tautomers or deterministic ETKDGv3 multi-conformer SDF. RDKit
remains optional and invalid input rows remain visible.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Literal, Sequence

from pharmaml.chem.standardize import canonicalize_tautomer, require_rdkit_standardize
from pharmaml.exceptions import DataValidationError, DependencyError

StructureOutput = Literal["smiles", "tautomer", "sdf3d"]
_MAX_INPUTS = 30
_MAX_MODELS = 30
_MAX_SMILES_LENGTH = 4096
_MAX_NAME_LENGTH = 128
_MAX_OUTPUT_BYTES = 8 * 1024 * 1024


@dataclass(frozen=True, slots=True)
class StructureConversionReport:
    """Row-preserving summary of a bounded structure conversion."""

    output: StructureOutput
    rows: list[dict[str, Any]]
    output_text: str
    n_input: int
    n_valid: int
    n_models: int
    notes: list[str]
    rdkit_version: str


def convert_structures(
    smiles: Sequence[str],
    *,
    names: Sequence[str] | None = None,
    output: StructureOutput = "smiles",
    num_confs: int = 3,
    canonicalize: bool = True,
    seed: int = 0xF00D,
) -> StructureConversionReport:
    """Convert at most 30 SMILES to canonical SMILES, tautomers or 3D SDF.

    For SDF output each valid input receives up to num_confs ETKDGv3
    conformers; the aggregate SDF is bounded to 30 models. MMFF is preferred,
    with UFF as a best-effort fallback. Input and embedding failures remain
    visible per row and are never silently counted as successful models.
    """
    if output not in ("smiles", "tautomer", "sdf3d"):
        raise DataValidationError("output must be 'smiles', 'tautomer' or 'sdf3d'")
    if not isinstance(smiles, Sequence) or isinstance(smiles, (str, bytes)):
        raise DataValidationError("smiles must be a sequence of strings")
    if not 1 <= len(smiles) <= _MAX_INPUTS:
        raise DataValidationError(f"Pass between 1 and {_MAX_INPUTS} SMILES strings.")
    if names is not None and len(names) != len(smiles):
        raise DataValidationError("names must contain exactly one value per SMILES row.")
    if not isinstance(num_confs, int) or isinstance(num_confs, bool) or not 1 <= num_confs <= 20:
        raise DataValidationError("num_confs must be an integer from 1 to 20.")
    if not isinstance(seed, int) or isinstance(seed, bool) or not 0 <= seed <= 2_147_483_647:
        raise DataValidationError("seed must be an integer from 0 to 2,147,483,647.")

    clean_smiles: list[str] = []
    clean_names: list[str] = []
    for index, raw in enumerate(smiles):
        if not isinstance(raw, str) or not raw.strip():
            raise DataValidationError(f"SMILES row {index + 1} must be a non-empty string.")
        value = raw.strip()
        if len(value) > _MAX_SMILES_LENGTH:
            raise DataValidationError(
                f"SMILES row {index + 1} exceeds {_MAX_SMILES_LENGTH} characters."
            )
        clean_smiles.append(value)
        raw_name = names[index] if names is not None else ""
        name = str(raw_name).strip() if raw_name is not None else ""
        if len(name) > _MAX_NAME_LENGTH:
            raise DataValidationError(
                f"Molecule name at row {index + 1} exceeds {_MAX_NAME_LENGTH} characters."
            )
        if any(ord(char) < 32 for char in name):
            raise DataValidationError(
                f"Molecule name at row {index + 1} contains a control character."
            )
        clean_names.append(name or f"mol_{index + 1}")

    Chem = require_rdkit_standardize()
    try:
        from rdkit import rdBase
    except ImportError as exc:  # pragma: no cover - paired with RDKit import guard
        raise DependencyError("RDKit is required for structure conversion.") from exc

    AllChem = None
    if output == "sdf3d":
        try:
            from rdkit.Chem import AllChem as _AllChem
        except ImportError as exc:  # pragma: no cover - packaged RDKit ships AllChem
            raise DependencyError("RDKit AllChem is required for 3D SDF generation.") from exc
        AllChem = _AllChem

    rows: list[dict[str, Any]] = []
    output_parts: list[str] = []
    output_bytes = 0
    notes: list[str] = []
    n_valid = 0
    n_models = 0

    for index, (raw_smiles, name) in enumerate(zip(clean_smiles, clean_names)):
        row: dict[str, Any] = {
            "index": index,
            "name": name,
            "input": raw_smiles,
            "output": None,
            "ok": False,
            "error": None,
            "conformers": 0,
            "atoms": 0,
        }
        mol = Chem.MolFromSmiles(raw_smiles)
        if mol is None:
            row["error"] = f"RDKit could not parse SMILES at row {index + 1}."
            rows.append(row)
            continue

        n_valid += 1
        canonical_smiles = Chem.MolToSmiles(mol)
        if output == "smiles":
            row["output"] = canonical_smiles
            row["ok"] = True
            record = f"{canonical_smiles}\t{name}"
            record_size = len(record.encode("utf-8")) + (1 if output_parts else 0)
            if output_bytes + record_size > _MAX_OUTPUT_BYTES:
                raise DataValidationError("The generated structure file exceeds the 8 MiB limit.")
            output_parts.append(record)
            output_bytes += record_size
            rows.append(row)
            continue

        if output == "tautomer":
            try:
                canonical = canonicalize_tautomer(canonical_smiles)
            except (DataValidationError, DependencyError) as exc:
                row["error"] = str(exc)
                n_valid -= 1
                rows.append(row)
                continue
            row["output"] = canonical
            row["ok"] = True
            record = f"{canonical}\t{name}"
            record_size = len(record.encode("utf-8")) + (1 if output_parts else 0)
            if output_bytes + record_size > _MAX_OUTPUT_BYTES:
                raise DataValidationError("The generated structure file exceeds the 8 MiB limit.")
            output_parts.append(record)
            output_bytes += record_size
            rows.append(row)
            continue

        assert AllChem is not None
        if n_models >= _MAX_MODELS:
            row["error"] = f"The aggregate SDF limit of {_MAX_MODELS} models was reached."
            n_valid -= 1
            rows.append(row)
            continue
        try:
            working_smiles = canonical_smiles
            if canonicalize:
                working_smiles = canonicalize_tautomer(working_smiles)
            work = Chem.MolFromSmiles(working_smiles)
            if work is None:
                raise DataValidationError("Canonicalized SMILES could not be parsed by RDKit.")
            if work.GetNumHeavyAtoms() > 500:
                raise DataValidationError(
                    "A molecule exceeds the 500-heavy-atom structure-generation limit."
                )
            work = Chem.AddHs(work)
            params = AllChem.ETKDGv3()
            params.randomSeed = (seed + index) % 2_147_483_647
            requested = min(num_confs, _MAX_MODELS - n_models)
            conformer_ids = list(
                AllChem.EmbedMultipleConfs(work, numConfs=requested, params=params)
            )
            if not conformer_ids:
                raise DataValidationError("RDKit could not embed a 3D conformer.")
            optimized = False
            try:
                mmff_status = AllChem.MMFFOptimizeMoleculeConfs(work, maxIters=200)
                optimized = bool(mmff_status) and all(
                    int(status) == 0 for status, _energy in mmff_status
                )
            except Exception:  # noqa: BLE001 - UFF is the documented fallback
                optimized = False
            if not optimized:
                try:
                    uff_status = AllChem.UFFOptimizeMoleculeConfs(work, maxIters=200)
                    optimized = bool(uff_status) and all(
                        int(status) == 0 for status, _energy in uff_status
                    )
                    if not optimized:
                        notes.append(
                            f"UFF did not converge for every conformer at row {index + 1}."
                        )
                except Exception as exc:  # noqa: BLE001 - retain embedded conformers
                    notes.append(f"UFF optimization failed for row {index + 1}: {exc}")
            if not optimized:
                notes.append(
                    f"Row {index + 1} conformers were embedded but not all force-field optimized."
                )
            record_blocks: list[str] = []
            for conformer_number, conformer_id in enumerate(conformer_ids, start=1):
                work.SetProp("_Name", f"{name}_conf{conformer_number}")
                record_blocks.append(
                    Chem.MolToMolBlock(work, confId=int(conformer_id)).rstrip()
                    + "\n$$"
                )
            record_bytes = sum(len(block.encode("utf-8")) for block in record_blocks)
            record_bytes += max(0, len(record_blocks) - 1)
            if output_bytes + (1 if output_parts else 0) + record_bytes > _MAX_OUTPUT_BYTES:
                raise DataValidationError("The generated structure file exceeds the 8 MiB limit.")
            output_parts.extend(record_blocks)
            output_bytes += record_bytes + (1 if output_parts[:-len(record_blocks)] else 0)
            written = len(record_blocks)
            n_models += written
            row["conformers"] = written
            row["atoms"] = int(work.GetNumAtoms())
            row["output"] = f"{written} conformer(s), {row['atoms']} atoms"
            row["ok"] = True
        except (DataValidationError, DependencyError) as exc:
            n_valid -= 1
            row["error"] = str(exc)
        except Exception as exc:  # noqa: BLE001 - RDKit may raise Boost exceptions
            n_valid -= 1
            row["error"] = f"3D generation failed: {exc}"
        rows.append(row)

    if not any(row["ok"] for row in rows):
        raise DataValidationError(
            "No molecules could be converted. Check the row-level SMILES errors."
        )
    output_text = "\n".join(output_parts).rstrip() + "\n"
    return StructureConversionReport(
        output=output,
        rows=rows,
        output_text=output_text,
        n_input=len(clean_smiles),
        n_valid=n_valid,
        n_models=n_models,
        notes=notes,
        rdkit_version=str(rdBase.rdkitVersion),
    )


__all__ = ["StructureConversionReport", "StructureOutput", "convert_structures"]
