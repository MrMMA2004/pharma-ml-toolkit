---
name: cheminformatics-validation
description: "Use when validating SMILES, RDKit sanitization, descriptors, fingerprints, duplicate or normalized structures, stereochemistry, scaffolds, or chemical data quality in PharmaML. Covers explicit reporting of invalid molecules. Do not use for pure PK/PD math without chemical structures or for UI-only work."
license: MIT
compatibility: "PharmaML repository; Python 3.10+; uses repository tools and optional science dependencies"
metadata:
  source: pharma-ml-custom
  category: scientific
  version: "1.0.0"
  owner: pharma-ml-engineering
---

# Cheminformatics Validation

Chemical records are scientific data. Invalid records must be counted and
explained, never silently dropped.

## Repository Anchors

- Standardization/validation: `pharmaml/chem/standardize.py`,
  `chem/structure.py`, `chem/converters.py`, `chem/csv_standardize.py`.
- Descriptors/features: `chem/descriptors.py`, `chem/features.py`,
  `chem/featurize.py`, `chem/descriptor_catalog.py`, `chem/_molgraph_*.py`.
- Similarity/scaffolds/quality: `chem/similarity.py`, `chem/sa_scoring.py`,
  `chem/sa_score_data.py`, `chem/selfies_codec.py`.
- API: `pharmaml/api/routes/chemistry.py`; demo data under
  `pharma-ml-toolkit/examples/data/` and `data/`.
- Tests: `tests/test_descriptors.py`, `tests/test_property_smiles.py`,
  `tests/test_descriptor_catalog.py`, `tests/test_descriptor_batch_resumability.py`.

## Procedure

1. Parse every input with RDKit (`Chem.MolFromSmiles`) inside a guarded call.
   Count invalid strings and report row/sample ID plus the SMILES and reason.
2. Sanitize and normalize with the project's standardizer. Record every
   normalization change and do not hide salts/stereo changes.
3. Check duplicate structures by canonical isomeric and non-isomeric SMILES.
   Report duplicate counts separately from invalid counts.
4. Handle stereochemistry explicitly: preserve defined stereo, flag undefined
   chiral centers when stereo matters, and never invent stereochemistry.
5. Generate descriptors/fingerprints only after validation. Check feature
   names, dimensions, missing-value policy, and that fingerprint radius/bits
   match the model's training configuration.
6. Validate scaffold assignment on valid molecules; report unassigned records.
7. Test edge cases: empty input, invalid SMILES, salts, charged atoms,
   isotopes, disconnected fragments, single atoms, and duplicate rows.
8. Keep RDKit optional: lazy import and return the project's `DependencyError`
   when RDKit is absent.

## Required Output

- Input count, valid count, invalid count with reasons, duplicate count.
- Normalization and stereo summary.
- Descriptor/fingerprint configuration and consistency check.
- Commands run and pass/fail/skip results.

## Verification

- Focused chemistry tests pass when RDKit is installed; otherwise record the
  exact skip reason.
- Invalid rows are accounted for by number and reason in the result.
