# Round 433 — the playground feature-family parity matrix (part26 Phase 6 / R14)

The legacy Tk `playground.py` (retired at round 304, 30,047 lines; the
final version recovered from Git history at `3d64ad86^`) exposed a
**Feature factory** card: 20 playground descriptor/fingerprint families
(~27,700 columns per molecule), plus the opt-in Mordred 3D extension
(213 WHIM/RDF and related descriptors in the packaged version), a
source picker (CSV / pasted SMILES),
a target column, a Top-K cut (default 1000, ranked), and worker
threads. The part26 Phase-6 mandate: recover that schema, build the
parity matrix BEFORE editing, and close the gaps without inventing
unsupported algorithms.

## The two vocabularies (the honest premise)

The retirement kept the ENGINE whole but split the reachable surface:

* **`pharmaml.chem.features.compute_feature_frame`** — the engine the
  playground rode: `FEATURE_FAMILIES` = the 20 playground families plus
  opt-in `mordred_3d`; `DEFAULT_FEATURE_FAMILIES` preserves the legacy
  20-family default. Fixed widths live in `_FAMILY_BITS`; Mordred 3D
  width is discovered from the installed package. `FeatureConfig`
  (families, descriptor subset, `morgan_radius`, `morgan_bits`,
  `as_counts`, `include_chirality`, `n_conformers`, `n_jobs`).
* **`pharmaml.chem.descriptors.compute_fingerprints`** — the
  part25 quick-compute lane (`POST /api/v1/chemistry/fingerprints`,
  `POST /api/v1/chemistry/frames/register`): four kinds only
  (morgan / rdkit / atom_pair / avalon) with per-call
  radius/n_bits/counts/chirality.

The part25 descriptor catalog (`descriptor_catalog.py`) described the
SECOND vocabulary. This round extends it to cover the first — the
playground's own families — and adds the dataset-column route that
reaches the 21-family engine (20 historical defaults plus opt-in
Mordred 3D).

## The matrix (family by family)

Widths: the engine's own `_FAMILY_BITS` == the playground's
`_FEATURE_FAMILY_BITS` for the fixed-width playground families; the
Mordred 3D width is package-discovered (213 in the Windows-pinned
Mordred 1.2.0 build). The parity guard covers both contracts. MACCS
renders 166 selectable keys in the modern catalog —
RDKit's 167-bit vector carries one unused pad bit, the playground's
label said 167).

| # | Playground family (label) | Width | Engine family / prefix | Catalog BEFORE | Catalog AFTER (this round) | Compute lane |
|---|---------------------------|-------|------------------------|----------------|---------------------------|--------------|
| 1 | `descriptors` (RDKit descriptors) | ~200 | `descriptors` / `desc_` | `rdkit.*` (one entry per RDKit 2D descriptor, item 18 exact-column) | unchanged | `/chemistry/descriptors` + `/chemistry/frames/register` + the new route |
| 2 | `atompair_count` (Atom-pair counts 2048) | 2048 | `atompair_count` / `apc_bit_` | `fp.atom_pair` declares "binary bits (no count flavour)" — the count flavour unreachable | `fp.atom_pair` corrected: counts control (engine family `atompair_count`) | quick lane + the new route |
| 3 | `ecfp` (ECFP bits 2048) | 2048 | `ecfp` / `ecfp_bit_` | `fp.morgan` (radius/counts/chirality) | unchanged (covered) | quick lane + the new route |
| 4 | `ecfp3` (ECFP3 radius-3 2048) | 2048 | `ecfp3` / `ecfp3_bit_` | `fp.morgan` radius=3 (covered) | unchanged (covered) | the new route |
| 5 | `avalon_count` (Avalon counts 512) | 512 | `avalon_count` / `avalon_count_` | `fp.avalon` counts control | unchanged (covered) | quick lane + the new route |
| 6 | `rdkit_fingerprint` (RDKit fingerprint 2048) | 2048 | `rdkit_fingerprint` / `rdkit_bit_` | `fp.rdkit` (bits) | unchanged (covered) | quick lane + the new route |
| 7 | `morgan_full` (Morgan full 2048) | 2048 | `morgan_full` / `morgan_full_bit_` | `fp.morgan` (the connectivity-invariant circular family) | unchanged (covered) | the new route |
| 8 | `morgan_scaffold` (Morgan scaffold 2048) | 2048 | `morgan_scaffold` / `morgan_scaffold_bit_` | **MISSING** | **`fp.morgan_scaffold`** (radius/n_bits/chirality; the Murcko-scaffold-scoped circular family) | the new route |
| 9 | `maccs` (MACCS keys 167) | 167 | `maccs` / `maccs_bit_` | `maccs` | unchanged (covered) | quick lane + the new route |
| 10 | `fcfp` (FCFP bits, feature invariants 2048) | 2048 | `fcfp` / `fcfp_bit_` | **MISSING** | **`fp.fcfp`** (radius/n_bits/counts/chirality; Gasteiger feature invariants) | the new route |
| 11 | `fcfp_count` (FCFP counts 2048) | 2048 | `fcfp_count` / `fcfp_count_` | **MISSING** | **`fp.fcfp_count`** | the new route |
| 12 | `topological` (Topological torsion bits 2048) | 2048 | `topological` / `topo_bit_` | **MISSING** | **`fp.topological_torsion`** (n_bits) | the new route |
| 13 | `topological_count` (torsion counts 2048) | 2048 | `topological_count` / `topo_count_` | **MISSING** | **`fp.topological_torsion_count`** | the new route |
| 14 | `rdkit_count` (RDKit path counts 2048) | 2048 | `rdkit_count` / `rdkit_count_` | **MISSING** | **`fp.rdkit_path_counts`** | the new route |
| 15 | `pattern` (Pattern bits 2048) | 2048 | `pattern` / `pattern_bit_` | **MISSING** | **`fp.pattern`** (n_bits) | the new route |
| 16 | `layered` (Layered bits 2048) | 2048 | `layered` / `layered_bit_` | **MISSING** | **`fp.layered`** (n_bits) | the new route |
| 17 | `estate` (E-State counts 79) | 79 | `estate` / `estate_bit_` | **MISSING** | **`fp.estate`** (fixed 79) | the new route |
| 18 | `erg` (ERG reduced graph 315) | 315 | `erg` / `erg_` | **MISSING** | **`fp.erg`** (fixed 315) | the new route |
| 19 | `shape_3d` (RDKit 3D shape descriptors) | 9 | `shape_3d` / `d3d_` | **MISSING** | **`d3.shape_3d`** (fixed 9; `n_conformers` control; expensive; ETKDGv3 + MMFF94s/UFF) | the new route |
| 20 | `mordred_3d` (Mordred WHIM/RDF and related 3D descriptors) | 213* | `mordred_3d` / `mordred3d_` | **MISSING** | **`d3.mordred_3d`** (dynamic width from installed Mordred inventory; `n_conformers` 1–10; expensive; lowest-energy conformer; NaN-preserving failures) | the new route |
| 21 | `rism` (RISM-KH solvation) | 10 | `rism` / `rism_` | **MISSING** | **`solv.rism_kh`** (fixed 10; expensive; capability note: the 3D-RISM-KH solvation descriptors ride the engine's own dependency honesty) | the new route |
| — | Mordred 2D (the modern addition, not in the playground) | 1613* | `mordred.all` entry | `mordred.all` | unchanged | `/chemistry/descriptors` + `/chemistry/frames/register` |
| — | Top-K cut (K default 1000, ranked) | — | `pharmaml.ml.feature_selection` (`FoldAwareTopK` + `top_k_report`: supervised fitted inside folds only; unsupervised = variance/redundancy, labelled) | ML FeatureSelectionLane | unchanged (covered — the fold-aware contract exceeds the playground's flat ranking) | ML lane |

## What this round changes

1. **The catalog**: the existing playground feature families and the
   separate opt-in Mordred 3D family are first-class `CatalogEntry` rows
   (ids above), each declaring its exact
   `engine_family` (the `FEATURE_FAMILIES` name the new route
   validates against), honest controls (only what `FeatureConfig`
   actually supports for that family), cost class, missing behavior,
   and — for all 3D rows — dependency, conformer control and cost notes
   part26 demands ("must not silently disappear").
2. **The estimate lane** (`estimate_selection`): fixed-width families
   answer from engine constants; Mordred 3D resolves the exact installed
   descriptor inventory before estimating columns and float64 memory.
   The Feature Factory estimate and managed registration share the same
   `FeatureConfig.n_conformers` control.
3. **The route**: `POST /api/v1/chemistry/feature-frames/register`
   (the DS-3 mirror over `compute_feature_frame`) — dataset-column
   source, exact-family selection validated against
   `FEATURE_FAMILIES`, the `FeatureConfig` knobs, honest 422s, the
   derived-dataset registration with the
   `derived-feature-frame` provenance block, job/sync modes.
4. **The parity guard test**: every `FEATURE_FAMILIES` name must be
   reachable from the catalog. The twenty historical families remain the
   default, so generic Feature Factory runs do not silently acquire a new
   3D dependency or a larger matrix.
5. **Mordred 3D reproducibility**: the installer pins Mordred 1.2.0; each
   derived dataset records the package version, descriptor count and SHA-256
   of the exact ordered `mordred3d_*` column list. Checkpoint identity also
   includes ordered column names, not only total width.

## Honest limits (part26 §12)

* The four quick-lane kinds (`/chemistry/fingerprints`) stay
  four — the new families ride the feature-frame route only; widening
  the quick lane's kind literal would churn its consumers for no
  scientific gain (the catalog row names its lane).
* `morgan_radius` / `morgan_bits` / `as_counts` / `include_chirality`
  are GLOBAL `FeatureConfig` knobs scoped to the Morgan-style
  families the engine itself scopes them to (its own docstring is the
  contract); per-family overrides would invent engine surface.
* The playground's flat Top-K-with-target ranking is NOT reproduced
  verbatim: the modern lane is the fold-aware `FoldAwareTopK` (the
  part26 rule "supervised ranking must be fitted inside training folds
  only" is a CORRECTION of the playground's leaky flat ranking, and it
  is already shipped).
* RDKit shape, Mordred 3D and 3D-RISM-KH are expensive per-molecule
  computations. Mordred 3D is explicit opt-in; it shares the deterministic
  ETKDGv3 seed-42 / MMFF94s → UFF conformer preparation used by RDKit shape,
  passes the actual selected RDKit conformer id to Mordred, and keeps failed
  3D rows as NaN with per-family failure accounting.
* `213` is the Mordred 1.2.0 3D inventory; the runtime estimate still
  discovers the exact installed inventory rather than hard-coding that width.
  The adjacent Mordred 2D path remains `ignore_3D=True`, and the legacy
  notebook's pre-split feature selection/scaling remains rejected as leakage.

*The Mordred counts marked with an asterisk are package-version-specific
(Mordred 1.2.0, the Windows installer pin).*
