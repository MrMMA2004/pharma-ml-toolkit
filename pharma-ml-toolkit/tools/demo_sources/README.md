# Immutable demo source assets

These files are build-time inputs for `tools/build_example_data.py`. They are
not packed into the GUI; the builder verifies their SHA-256 and writes the
runtime copies under `examples/data/`.

| File | Origin and provenance |
| --- | --- |
| `lysozyme_1aki.pdbqt` | Prepared once with `pharmaml.docking.receptor.prepare_protein` from `examples/data/lysozyme_1aki_clean.pdb` (chain A), Meeko 0.9.0 / RDKit 2026.09.3: 1,262 atoms, AD4 types. File size 100,960 B. |
| `aspirin_docked_1aki_vina.pdbqt` | Real AutoDock Vina 1.2.7 run (Python bindings, `sf_name="vina"`, `cpu=1`, `seed=42`, `exhaustiveness=8`, `n_poses=9`) over the receptor above and `examples/data/aspirin_demo_ligand.pdbqt`; box centre `[20.8, 30.19, 2.12]` Å, size `[22, 22, 22]` Å. Top pose -5.204 kcal/mol. Scientific result, not experimental binding data. |
| `ibuprofen_demo_ligand.pdbqt`, `naproxen_demo_ligand.pdbqt`, `paracetamol_demo_ligand.pdbqt`, `caffeine_demo_ligand.pdbqt` | Generated once with `pharmaml.docking.preparation.smiles_to_pdbqt` (RDKit ETKDG + Meeko, seed 0). Immutable because charges/atom types are version-sensitive. |
| `delaney.csv` | Delaney (2004) ESOL measured aqueous solubility data, from `PatWalters/solubility` (`delaney.csv`, commit `master`, MIT License, Copyright 2018 Patrick Walters). 1,144 rows, 60,034 B, SHA-256 `c12da8da…`. Original paper: J. S. Delaney, *J. Chem. Inf. Comput. Sci.* 44 (2004) 1000–1005, doi:10.1021/ci034243x. The builder normalises CRLF and column names; values are unchanged. |

The builder rejects a source file whose size or SHA-256 differs from its pin.
