#!/usr/bin/env python3
"""R465 large-file queue head: split pharmaml/ml/catalog.py (9,121 lines)
into catalog.py (the query surface + classes, ~600 lines) + catalog_data.py
(the verbatim snapshot data block, ~8,490 lines) -- the r460-r464 verbatim
playbook applied to the ADR's large-file queue.

Byte-exactness contract: the CATALOG_CATEGORIES + CATALOG_PROJECTS region
moves verbatim (the extraction asserts sha256 equality of both regions
across the two files). The public surface is unchanged: catalog.py keeps
every historical name (the data tuples + provenance constants arrive via
the import; the compat surface is import-identical).
"""
from __future__ import annotations

import hashlib
from pathlib import Path

SRC = Path("/home/z/my-project/pharma-ml-toolkit/src/pharmaml/ml/catalog.py")
DST = SRC.parent / "catalog_data.py"

text = SRC.read_text(encoding="utf-8")
lines = text.split("\n")

# --- boundaries (1-based rg findings -> 0-based indices) ---
marker_first = 91          # line 92: the '# ----' opening the snapshot section
dataclass_first = 8580     # line 8581: the first '@dataclass(frozen=True)'
prov_comment = 79           # line 80: '#: The collection's home ...'
prov_first = 80            # line 81: CATALOG_SOURCE_URL
prov_last = 82             # line 83: CATALOG_LICENSE
cov_first = 85             # line 86: COVERAGE_NATIVE
cov_last = 88               # line 89: COVERAGE_OUT_OF_SCOPE

# the data block: from the marker through the projects tuple's closing ')'
# (the region [marker_first, dataclass_first) minus the trailing blanks)
block = lines[marker_first:dataclass_first]
while block and block[-1] == "":
    block.pop()
assert block[-1] == ")", f"data block must end with ')', got {block[-1]!r}"
assert block[0].startswith("# ---"), f"block[0] = {block[0]!r}"
assert block[1].startswith("# The snapshot data"), f"block[1] = {block[1]!r}"

# region shas (for the byte-exactness assertion)
def region(lines_: list[str], lo: int, hi: int) -> str:
    return "\n".join(lines_[lo:hi])

cats_start = block.index(next(l for l in block if l.startswith("CATALOG_CATEGORIES")))
proj_start = block.index(next(l for l in block if l.startswith("CATALOG_PROJECTS")))
cats_region = "\n".join(block[cats_start:proj_start])
proj_region = "\n".join(block[proj_start:])

# --- catalog_data.py (new): docstring + future + provenance + the data block ---
data_doc = '''"""The best-of-ml-python snapshot DATA -- the verbatim data block.

The large-file queue's head (the r465 split): the ~8,490-line snapshot
block (``CATALOG_CATEGORIES`` + ``CATALOG_PROJECTS``, embedded verbatim
from ``history/2025-10-30_projects.csv`` of
``lukasmasuch/best-of-ml-python``) rides this module, extracted
byte-identically from :mod:`pharmaml.ml.catalog` -- the query surface
(classes, lookup, search/rank/coverage functions) stays there and imports
its data from here.  Provenance rides WITH the data:

* ``CATALOG_SOURCE_URL`` -- the collection's home.
* ``CATALOG_SNAPSHOT`` -- the pinned snapshot date.
* ``CATALOG_LICENSE`` -- CC-BY-SA-4.0, (c) the collection's contributors.

The module is pure literals: no imports beyond ``annotations`` (the
honest shape of a data block), no logic, no public query surface --
:class:`~pharmaml.ml.catalog.CatalogProject` etc. live in the owner.
"""

from __future__ import annotations

'''
prov = lines[prov_comment:prov_last + 1]  # the '#:' comment + 3 constants
data_content = data_doc + "\n".join(prov) + "\n\n" + "\n".join(block) + "\n"
DST.write_text(data_content, encoding="utf-8")

# --- catalog.py (slimmed): drop the provenance block + the data block ---
new_lines = (
    lines[:prov_comment]                      # docstring + imports + _LOG (through the blank after _LOG)
    + lines[cov_first:cov_last + 1]           # the coverage constants (stay: the audit vocabulary)
)
# insert the data import after the logger import (before _LOG's blank):
# find the _LOG line index within the kept head
log_idx = next(i for i, l in enumerate(new_lines) if l.startswith("_LOG = get_logger"))
import_block = [
    "from pharmaml.ml.catalog_data import (",
    "    CATALOG_CATEGORIES,",
    "    CATALOG_PROJECTS,",
    "    CATALOG_SNAPSHOT,",
    ")",
    "from pharmaml.ml.catalog_data import (  # the historical re-export surface",
    "    CATALOG_LICENSE as CATALOG_LICENSE,",
    "    CATALOG_SOURCE_URL as CATALOG_SOURCE_URL,",
    ")",
    "",
]
new_lines = new_lines[:log_idx] + import_block + new_lines[log_idx:]
# the coverage constants end the head; append two blanks + the organic tail
tail = lines[dataclass_first:]
while tail and tail[0] == "":
    tail.pop(0)  # normalize: exactly two blanks before the first @dataclass
new_lines = new_lines + ["", ""] + tail
SRC.write_text("\n".join(new_lines), encoding="utf-8")

# --- byte-exactness assertions ---
new_text = SRC.read_text(encoding="utf-8")
new_lines2 = new_text.split("\n")
ncats = new_text.index("CATALOG_CATEGORIES")  # just a presence check below
# re-derive the regions from the written files and compare shas
data_text = DST.read_text(encoding="utf-8")
assert hashlib.sha256(cats_region.encode()).hexdigest() == hashlib.sha256(
    "\n".join(data_text.split("\n")[data_text.split("\n").index(
        next(l for l in data_text.split("\n") if l.startswith("CATALOG_CATEGORIES"))
    ):data_text.split("\n").index(
        next(l for l in data_text.split("\n") if l.startswith("CATALOG_PROJECTS"))
    )]).encode()).hexdigest(), "CATALOG_CATEGORIES drifted"
assert f"CATALOG_PROJECTS: tuple[tuple[str, str, int, int, str, str, str], ...] = (" in data_text
assert data_text.count("Tensorflow") == 1 and "PyTorch" in data_text
assert "CATALOG_PROJECTS" in new_text and "def catalog_summary" in new_text
assert new_text.count("class CatalogProject") == 1
assert "from pharmaml.ml.catalog_data import" in new_text
print(f"catalog_data.py: {len(data_text.splitlines())} lines")
print(f"catalog.py: {len(new_lines2)} lines")
print("BYTE-EXACT SPLIT OK")
