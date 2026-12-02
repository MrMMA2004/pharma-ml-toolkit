"""The SA-Score fragment database -- provenance, SHA-256 pin and runtime
resolution (MASTER_PROMPT part25 Phase 4).

The Ertl-Schuffenhauer score (:mod:`pharmaml.chem.sa_scoring`) needs the
official RDKit ``Contrib/SA_Score/fpscores.pkl.gz`` database -- the gzip
pickle the Contrib ``sascorer.py`` script loads.  This module owns
everything about that *file* so the scorer owns only the *math*:

* **Provenance** (:data:`FSCORES_PROVENANCE`) -- the upstream path, the
  paper, the Contrib authors and the license.  The database ships inside
  the RDKit wheel (BSD-3-Clause; ``rdkit/license.txt``); this package
  redistributes it only as that wheel's own file and never modifies it.
* **The SHA-256 pin** (:data:`KNOWN_FSCORES`) -- the digest of the
  official bytes.  The pickle is unpickled ONLY after the file's digest
  matches a known pin (part25 Phase 4: *"do not unpickle untrusted
  input"*).  A mismatch is a loud :class:`~pharmaml.exceptions.DependencyError`
  that names the digest it saw -- never a silent fallback to a
  complexity-only score or any other degraded algorithm.
* **Runtime resolution** (:func:`locate_fpscores`) -- the file is found
  relative to the ``rdkit`` package itself (``Path(rdkit.__file__)``),
  which is the SAME location in a source checkout, in a PyInstaller
  onedir bundle (where the ``rdkit`` package lands under the bundle's
  private tree) and in the installed Tauri sidecar -- no ``_internal``
  path is ever hardcoded here.  An explicit ``PHARMAML_SA_FSCORES``
  environment override may point at another copy of the official file
  (for bundles whose RDKit tree lacks Contrib); it is digest-verified
  exactly like the wheel's own copy.
* **The build guard** (:func:`build_guard`) -- PyInstaller ships no
  rdkit hook that collects ``Contrib/``, so both packaging specs
  (``packaging/windows/pharmaml.spec`` and ``pharmaml_backend.spec``)
  collect the file explicitly and call :func:`build_guard` first: the
  build FAILS when the file is absent or is not the official bytes
  (part25 Phase 4: *"Build must fail if the expected file is absent;
  silent scientific fallback is forbidden"*).

Examples
--------
>>> from pharmaml.chem.sa_score_data import FSCORES_PROVENANCE, KNOWN_FSCORES
>>> KNOWN_FSCORES[0].size_bytes
3848394
>>> FSCORES_PROVENANCE["license"].startswith("BSD-3-Clause")
True
>>> FSCORES_PROVENANCE["path"]
'Contrib/SA_Score/fpscores.pkl.gz'
"""

from __future__ import annotations

import gzip
import hashlib
import importlib
import os
import pickle
from collections.abc import Iterator, Mapping
from dataclasses import dataclass
from enum import Enum
from pathlib import Path
from typing import Any

from pharmaml.exceptions import DependencyError

__all__ = [
    "FSCORES_BUNDLE_DEST",
    "FSCORES_ENV",
    "FSCORES_PROVENANCE",
    "KNOWN_FSCORES",
    "FPScoresLocation",
    "FPScoresPin",
    "FPScoresSource",
    "build_guard",
    "candidate_paths",
    "fpscores_provenance",
    "load_fragment_table",
    "locate_fpscores",
    "sha256_file",
    "tried_paths",
    "verify_fpscores_file",
]


#: The file's path relative to the ``rdkit`` package directory.
FSCORES_RELPATH = Path("Contrib") / "SA_Score" / "fpscores.pkl.gz"

#: Explicit override: an absolute path to another copy of the OFFICIAL
#: file.  Still digest-verified -- the override changes WHERE the official
#: bytes are read from, never WHAT is unpickled.
FSCORES_ENV = "PHARMAML_SA_FSCORES"

#: How the pickle's rows are shaped (``[[score, bit, bit, ...], ...]``);
#: documented so the flattening below is auditable against sascorer.py.
_ROW_DOC = "list of [score, bit_id, bit_id, ...] rows (sascorer.py format)"


@dataclass(frozen=True)
class FPScoresPin:
    """One known-official digest of ``fpscores.pkl.gz`` with its size."""

    sha256: str
    size_bytes: int
    observed_in: str


#: The official bytes.  The file is platform-independent data (a gzip
#: pickle of ints/floats), so one digest covers every wheel of a given
#: RDKit release line; a release that ever changes the file must extend
#: this tuple in a reviewed change (never loosen the check).
KNOWN_FSCORES: tuple[FPScoresPin, ...] = (
    FPScoresPin(
        sha256="10dcef9340c873e7b987924461b0af5365eb8dd96be607203debe8ddf80c1e73",
        size_bytes=3_848_394,
        observed_in="rdkit 2026.9.1 (PyPI wheel, rdkit-pypi build)",
    ),
)

#: Provenance record every score payload may carry: the data's origin,
#: its license, the method it encodes and the pinned digests.
FSCORES_PROVENANCE: dict[str, Any] = {
    "file": "fpscores.pkl.gz",
    "path": "Contrib/SA_Score/fpscores.pkl.gz",
    "upstream": "https://github.com/rdkit/rdkit/blob/master/Contrib/SA_Score/fpscores.pkl.gz",
    "method": "Ertl & Schuffenhauer, Journal of Cheminformatics 1:8 (2009)",
    "contributors": "Peter Ertl and Greg Landrum (RDKit Contrib/SA_Score)",
    "license": (
        "BSD-3-Clause (RDKit; Copyright 2006-2015 Rational Discovery LLC, "
        "Greg Landrum, Julie Penzotti and others -- rdkit/license.txt)"
    ),
    "distribution": (
        "ships inside the rdkit wheel; packaging/windows/pharmaml.spec and "
        "pharmaml_backend.spec collect it into rdkit/Contrib/SA_Score/"
    ),
    "format": _ROW_DOC,
    "known_sha256": [pin.sha256 for pin in KNOWN_FSCORES],
    "known_size_bytes": [pin.size_bytes for pin in KNOWN_FSCORES],
}


class FPScoresSource(str, Enum):
    """Where the resolved file came from."""

    RDKIT_WHEEL = "rdkit-wheel"
    ENV_OVERRIDE = "env-override"


def rdkit_package_dir() -> Path | None:
    """The installed ``rdkit`` package directory (``None`` when absent).

    Resolved through the module object's ``__file__`` -- the one location
    that is identical in source checkouts and in frozen onedir bundles
    (PyInstaller sets ``__file__`` to the on-disk path the package would
    occupy under the bundle's private tree).
    """
    try:
        module = importlib.import_module("rdkit")
    except Exception:  # noqa: BLE001 - any import failure means "absent"
        return None
    location = getattr(module, "__file__", None)
    if not location:
        return None
    return Path(location).resolve().parent


def candidate_paths(
    *, rdkit_dir: Path | None = None, env: dict[str, str] | None = None
) -> list[tuple[FPScoresSource, Path]]:
    """Every location the resolver will try, in priority order.

    Parameters
    ----------
    rdkit_dir:
        Override the ``rdkit`` package directory (tests pass a fake tree).
    env:
        Override the environment mapping (tests pass ``{}`` or a fake
        ``PHARMAML_SA_FSCORES``).
    """
    mapping: Mapping[str, str] = os.environ if env is None else env
    out: list[tuple[FPScoresSource, Path]] = []
    override = mapping.get(FSCORES_ENV, "").strip()
    if override:
        out.append((FPScoresSource.ENV_OVERRIDE, Path(override).expanduser()))
    base = rdkit_package_dir() if rdkit_dir is None else rdkit_dir
    if base is not None:
        out.append((FPScoresSource.RDKIT_WHEEL, base / FSCORES_RELPATH))
    return out


def tried_paths(**kwargs: Any) -> list[str]:
    """The candidate paths as strings (for error messages)."""
    return [str(path) for _, path in candidate_paths(**kwargs)]


def sha256_file(path: Path, *, chunk: int = 1 << 20) -> str:
    """Streaming SHA-256 of a file (never loads the whole file)."""
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for block in iter(lambda: handle.read(chunk), b""):
            digest.update(block)
    return digest.hexdigest()


@dataclass(frozen=True)
class FPScoresLocation:
    """A resolved ``fpscores.pkl.gz`` with its measured digest.

    ``verified`` is ``True`` exactly when both the digest AND the size
    match one known pin.  Nothing here unpickles anything.
    """

    path: Path
    source: FPScoresSource
    size_bytes: int
    sha256: str
    verified: bool

    @property
    def matched_pin(self) -> FPScoresPin | None:
        for pin in KNOWN_FSCORES:
            if pin.sha256 == self.sha256 and pin.size_bytes == self.size_bytes:
                return pin
        return None

    def as_dict(self) -> dict[str, Any]:
        pin = self.matched_pin
        return {
            "path": str(self.path),
            "source": self.source.value,
            "size_bytes": self.size_bytes,
            "sha256": self.sha256,
            "verified": self.verified,
            "matched_pin": pin.observed_in if pin is not None else None,
        }


def verify_fpscores_file(
    path: Path, source: FPScoresSource = FPScoresSource.RDKIT_WHEEL
) -> FPScoresLocation:
    """Measure a candidate file against the pins (no unpickling)."""
    size = path.stat().st_size
    digest = sha256_file(path)
    verified = any(
        pin.sha256 == digest and pin.size_bytes == size for pin in KNOWN_FSCORES
    )
    return FPScoresLocation(
        path=path, source=source, size_bytes=size, sha256=digest, verified=verified
    )


def locate_fpscores(
    *, rdkit_dir: Path | None = None, env: dict[str, str] | None = None
) -> FPScoresLocation | None:
    """The first existing candidate, measured against the pins.

    Returns ``None`` when no candidate exists -- the caller raises
    :class:`~pharmaml.exceptions.DependencyError` naming every path that
    was tried (:func:`tried_paths`).  A file that exists but is not the
    official bytes is RETURNED with ``verified=False`` so the caller can
    refuse loudly with the digest it saw.
    """
    for source, path in candidate_paths(rdkit_dir=rdkit_dir, env=env):
        if path.is_file():
            return verify_fpscores_file(path, source)
    return None


def _require_verified(location: FPScoresLocation) -> None:
    """Raise unless the location is the official bytes (the ONLY gate
    in front of the unpickle)."""
    if location.verified:
        return
    expected = ", ".join(pin.sha256 for pin in KNOWN_FSCORES)
    raise DependencyError(
        "The SA Score fragment database failed its integrity check and "
        f"will NOT be loaded: '{location.path}' has sha256 "
        f"{location.sha256} ({location.size_bytes} bytes) but the official "
        f"RDKit Contrib/SA_Score/fpscores.pkl.gz is {expected}. Refusing to "
        "unpickle untrusted input; reinstall the full 'rdkit' wheel (or "
        f"point {FSCORES_ENV} at an unmodified official copy)."
    )


def _flatten(rows: Any) -> dict[int, float]:
    """``[[score, bit, bit, ...], ...]`` -> ``{bit: score}`` (sascorer.py)."""
    table: dict[int, float] = {}
    for row in rows:
        score = float(row[0])
        for bit in row[1:]:
            table[int(bit)] = score
    return table


def load_fragment_table(
    location: FPScoresLocation | None = None,
    *,
    rdkit_dir: Path | None = None,
    env: dict[str, str] | None = None,
) -> dict[int, float]:
    """Digest-verify, then unpickle and flatten the fragment model.

    This is the single unpickle site for the database.  The digest is
    checked FIRST (:func:`_require_verified`); a missing file raises
    :class:`~pharmaml.exceptions.DependencyError` naming every path
    tried.
    """
    if location is None:
        location = locate_fpscores(rdkit_dir=rdkit_dir, env=env)
    if location is None:
        raise DependencyError(
            "The RDKit Contrib SA_Score database (Contrib/SA_Score/"
            "fpscores.pkl.gz) was not found. Paths tried: "
            + "; ".join(tried_paths(rdkit_dir=rdkit_dir, env=env))
            + ". Install the full 'rdkit' wheel, or set "
            f"{FSCORES_ENV} to an unmodified official copy of the file."
        )
    _require_verified(location)
    with gzip.open(location.path, "rb") as handle:
        # the ONLY unpickle site: reached only after the SHA-256 gate above
        rows = pickle.load(handle)
    return _flatten(rows)


def fpscores_provenance(
    *, rdkit_dir: Path | None = None, env: dict[str, str] | None = None
) -> dict[str, Any]:
    """Provenance + the live resolution result (for the API/doctor).

    ``located`` is ``None`` when no candidate file exists; a located
    file still carries ``verified`` so the caller reports an untrusted
    file honestly instead of hiding it.
    """
    location = locate_fpscores(rdkit_dir=rdkit_dir, env=env)
    payload = dict(FSCORES_PROVENANCE)
    payload["located"] = location.as_dict() if location is not None else None
    payload["tried_paths"] = tried_paths(rdkit_dir=rdkit_dir, env=env)
    return payload


#: Where the specs place the file INSIDE the bundle: under the rdkit
#: package directory, so ``Path(rdkit.__file__).parent / Contrib/SA_Score``
#: resolves identically in source, frozen and installed trees.
FSCORES_BUNDLE_DEST = "rdkit/Contrib/SA_Score"


def _collect_rows() -> Iterator[tuple[str, str]]:
    """Yield ``(src, dest_dir)`` for the spec data row (build guard).

    The destination is :data:`FSCORES_BUNDLE_DEST` -- exactly what
    ``collect_data_files("rdkit", includes=[...])`` would produce, kept
    here so the guard and the specs share one source of truth.
    """
    base = rdkit_package_dir()
    if base is None:
        return
    path = base / FSCORES_RELPATH
    if path.is_file():
        yield str(path), FSCORES_BUNDLE_DEST


def build_guard() -> list[tuple[str, str]]:
    """Fail the build unless the official database is present and pinned.

    Called at the top of both PyInstaller specs.  Raises ``SystemExit``
    with an actionable message when the file is absent or is not the
    official bytes -- the freeze must never produce a bundle whose SA
    score would die (or silently degrade) at runtime.
    """
    rows = list(_collect_rows())
    if not rows:
        raise SystemExit(
            "BUILD FAILED: the official RDKit Contrib SA_Score database "
            "(rdkit/Contrib/SA_Score/fpscores.pkl.gz) is absent from the "
            "build environment's rdkit. PyInstaller ships no rdkit hook "
            "that collects Contrib/, so the frozen app's SA scoring "
            "would be broken. Install the full 'rdkit' wheel and rebuild."
        )
    src = Path(rows[0][0])
    location = verify_fpscores_file(src)
    if not location.verified:
        raise SystemExit(
            "BUILD FAILED: the RDKit Contrib SA_Score database at "
            f"'{src}' is not the official bytes (sha256 {location.sha256}, "
            f"{location.size_bytes} B; expected "
            f"{', '.join(p.sha256 for p in KNOWN_FSCORES)}). Refusing to "
            "freeze an untrusted or modified fpscores.pkl.gz."
        )
    return rows
