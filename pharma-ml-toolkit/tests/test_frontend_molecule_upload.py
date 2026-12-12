"""The DS-4 molecule-ingestion drift guard (the roadmap's row 23).

The lane spans three sources that must never drift apart:

* the route -- ``routes/datasets.py``'s upload lane: the molecule
  families (``.sdf`` / ``.sdf.gz`` / ``.mol`` / ``.smi``) admitted
  through the REAL converters (``sdf_to_table`` / ``smi_to_csv``),
  converted to the tabular form first, then registered through the
  SAME ``load_dataset`` + ``store.register`` path every table upload
  takes -- with the ingestion accounting riding ``derived`` (never a
  silent record drop), and the 415 gate STAYING for unknown suffixes;
* the page -- ``features/datasets/DatasetsPage.tsx``'s Import stage:
  the accept list + the label update honestly (the conversion path is
  stated, not implied);
* the API + vitest pairs -- ``tests/api/test_datasets_molecules.py``
  and the page pair's DS-4 clause in ``DatasetsPage.test.tsx``.
"""

from __future__ import annotations

from pathlib import Path

REPO = Path(__file__).resolve().parent.parent
ROUTE = REPO / "src" / "pharmaml" / "api" / "routes" / "datasets.py"
PAGE = REPO / "frontend" / "src" / "features" / "datasets" / "DatasetsPage.tsx"
API_TESTS = REPO / "tests" / "api" / "test_datasets_molecules.py"
VITEST_PAGE = (
    REPO / "frontend" / "src" / "features" / "datasets" / "__tests__"
    / "DatasetsPage.test.tsx"
)


def test_the_route_admits_the_molecule_families_through_the_converters() -> None:
    """The upload lane rides sdf_to_table / smi_to_csv, never a copy."""
    src = ROUTE.read_text(encoding="utf-8")
    assert "MOLECULE_UPLOAD_FORMATS" in src
    assert 'MOLECULE_UPLOAD_FORMATS = {"sdf", "mol", "smi"}' in src.replace(
        " ", ""
    ) or 'MOLECULE_UPLOAD_FORMATS = {"sdf", "mol", "smi"}' in src
    # the REAL converters are imported and used, not re-implemented
    # (r388 DS-5: the import line grew the prepare_pic50_dataset engine
    # from the same module — the endpoint lane's own ride)
    assert (
        "from pharmaml.chem.converters import prepare_pic50_dataset, "
        "sdf_to_table, smi_to_csv" in src
    ) or "from pharmaml.chem.converters import sdf_to_table, smi_to_csv" in src
    assert "sdf_to_table(source)" in src
    assert "smi_to_csv(path, smi_csv)" in src
    # the gzipped SDF lane (a double suffix)
    assert "sdf-gz" in src and "gzip.open" in src
    # the SAME registration path: the molecule branch still rides
    # load_dataset + store.register
    assert "derived=derived" in src


def test_the_415_stays_and_the_accounting_rides_derived() -> None:
    """Unknown suffixes still 415; drops are counted, never silent."""
    src = ROUTE.read_text(encoding="utf-8")
    assert "415" in src
    assert "plus molecule files .sdf / .sdf.gz / .mol / .smi" in src
    assert '"kind": "molecule-ingestion"' in src
    assert '"records_total"' in src and '"records_dropped"' in src
    # the .smi honesty: lines are not validated as SMILES at ingest
    assert "not validated as SMILES at ingest" in src.replace("'", "").replace(
        "validated at use", "validated at use"
    ) or "validated as SMILES" in src


def test_the_page_updates_the_import_stage_honestly() -> None:
    """The accept list + the label name the molecule families."""
    src = PAGE.read_text(encoding="utf-8")
    assert (
        'const ACCEPTED_SUFFIXES = ".csv,.tsv,.txt,.xlsx,.xls,.xlsm,.sdf,.mol,.smi,.gz"'
        in src
    ), "the Import stage's accept list dropped the molecule families"
    # (part27 flight 13) the file label and the engine parse note moved
    # into the ``datasetsImport`` dictionary branch (the frozen anchors
    # pinned in test_frontend_i18n's flight-13 guards, with the Latin
    # engine tokens kept Latin inside the Persian prose); the page now
    # renders them through the live-locale lookups — the pins true to
    # the lookup sites, the dictionary carries the literals
    assert "strings.fileLabel" in src, "the file label left the dictionary lookup"
    assert "strings.parseNote" in src, "the parse note left the dictionary lookup"
    # the conversion path stays stated through the dictionary's frozen
    # anchor (en.ts carries the tokens verbatim)
    dictionary = (REPO / "frontend" / "src" / "services" / "i18n" / "en.ts").read_text(
        encoding="utf-8"
    )
    assert "CSV / TSV / TXT / XLSX / SDF / MOL / SMI file" in dictionary
    assert "sdf_to_table / smi_to_csv" in dictionary
    assert "never silently dropped" in dictionary


def test_the_api_and_vitest_pairs_exist() -> None:
    """The lane's own test pairs stay in the tree."""
    api = API_TESTS.read_text(encoding="utf-8")
    assert "round_trips_into_a_queryable_dataset" in api
    assert "test_the_415_stays_for_unknown_suffixes" in api
    assert "records_dropped" in api
    vitest = VITEST_PAGE.read_text(encoding="utf-8")
    assert "accepts the molecule file families honestly" in vitest
    assert "CSV / TSV / TXT / XLSX / SDF / MOL / SMI file" in vitest
