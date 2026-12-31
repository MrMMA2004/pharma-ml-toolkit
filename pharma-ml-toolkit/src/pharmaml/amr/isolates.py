"""The isolate registry — part24 module 2 (Stage 4).

An in-memory, thread-safe registry with:

* stable IDs (``ISO-000001``-style, monotonic per session — the demo
  lane; the documented persistence lane is a next-batch item);
* validation that the organism exists in the taxonomy catalog;
* DUPLICATE DETECTION over the natural key (tax_id + specimen kind +
  source site + subject + collection date). The registry FLAGS
  duplicates — it NEVER silently merges them (part24 Stage 4);
* a deterministic, clearly-labelled synthetic demo cohort generator for
  tests and the demo mode (part24 Stage 4: "deterministic seed/sample
  datasets ... clearly label synthetic examples").
"""

from __future__ import annotations

import threading

from .models import Isolate, Specimen
from .taxonomy import get_organism


class IsolateRegistryError(ValueError):
    def __init__(self, reason: str):
        super().__init__(reason)
        self.reason = reason


class IsolateRegistry:
    """The session registry — one instance rides the API store."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._isolates: dict[str, Isolate] = {}
        self._seq = 0

    # -- registration -----------------------------------------------------

    def register(
        self,
        tax_id: int,
        specimen: Specimen,
        subject_label: str = "",
        lab_id: str = "",
        accession: str = "",
        genome_assembly: str = "",
        isolate_id: str = "",
    ) -> tuple[Isolate, bool]:
        """Register one isolate.

        Returns ``(isolate, duplicate_flagged)`` — the flag is True when
        an earlier registration shares the natural key; BOTH records
        stay in the registry (no silent merge).
        """
        organism = get_organism(tax_id)
        if organism is None:
            raise IsolateRegistryError(
                f"unknown tax_id {tax_id} — register only catalog organisms "
                "(sync the taxonomy catalog first)"
            )
        with self._lock:
            duplicate = any(
                iso.duplicate_key()
                == (tax_id, specimen.kind, specimen.source_site,
                    subject_label, specimen.collected_at)
                for iso in self._isolates.values()
            )
            if isolate_id:
                if isolate_id in self._isolates:
                    raise IsolateRegistryError(
                        f"isolate_id {isolate_id!r} already registered"
                    )
            else:
                self._seq += 1
                isolate_id = f"ISO-{self._seq:06d}"
            iso = Isolate(
                isolate_id=isolate_id,
                tax_id=tax_id,
                specimen=specimen,
                subject_label=subject_label,
                lab_id=lab_id,
                accession=accession,
                genome_assembly=genome_assembly,
            )
            self._isolates[isolate_id] = iso
            return iso, duplicate

    # -- queries ----------------------------------------------------------

    def get(self, isolate_id: str) -> Isolate | None:
        with self._lock:
            return self._isolates.get(isolate_id)

    def list(self, tax_id: int | None = None) -> tuple[Isolate, ...]:
        with self._lock:
            rows = list(self._isolates.values())
        if tax_id is not None:
            rows = [r for r in rows if r.tax_id == tax_id]
        return tuple(rows)

    def __len__(self) -> int:
        with self._lock:
            return len(self._isolates)

    def clear(self) -> None:
        with self._lock:
            self._isolates.clear()
            self._seq = 0

    # -- the deterministic synthetic demo cohort ---------------------------

    def load_demo_cohort(self) -> dict:
        """Load the clearly-labelled SYNTHETIC demo cohort.

        Deterministic (fixed IDs/content, no RNG) so tests and the demo
        mode are reproducible. Every row's ``lab_id`` carries the
        ``synthetic-demo`` marker and the returned summary says it in
        plain words.
        """
        # (tax_id, specimen kind, site, subject, collection date)
        from datetime import date as _date

        demo_rows: tuple[tuple[int, str, str, str, _date], ...] = (
            (562, "urine", "catheter", "SUBJ-A01", _date(2026, 3, 2)),
            (562, "urine", "catheter", "SUBJ-A02", _date(2026, 3, 9)),
            (562, "blood culture", "peripheral", "SUBJ-A03", _date(2026, 3, 14)),
            (573, "blood culture", "peripheral", "SUBJ-B01", _date(2026, 3, 5)),
            (573, "respiratory", "sputum", "SUBJ-B02", _date(2026, 3, 11)),
            (470, "respiratory", "ETT aspirate", "SUBJ-C01", _date(2026, 3, 7)),
            (287, "respiratory", "bronchoalveolar lavage", "SUBJ-D01", _date(2026, 3, 8)),
            (1280, "wound", "surgical site", "SUBJ-E01", _date(2026, 3, 3)),
            (1280, "blood culture", "peripheral", "SUBJ-E02", _date(2026, 3, 18)),
            (1372, "rectal swab", "screening", "SUBJ-F01", _date(2026, 3, 12)),
            (1313, "respiratory", "sputum", "SUBJ-G01", _date(2026, 3, 15)),
            (197, "stool", "rectal swab", "SUBJ-H01", _date(2026, 3, 20)),
        )
        n_new = 0
        for tax_id, kind, site, subj, day in demo_rows:
            self.register(
                tax_id=tax_id,
                specimen=Specimen(kind=kind, source_site=site,
                                  collected_at=day, geography="demo region"),
                subject_label=subj,
                lab_id="synthetic-demo",
            )
            n_new += 1
        return {
            "loaded": n_new,
            "synthetic": True,
            "note": (
                "SYNTHETIC demo cohort — deterministic, clearly labelled, "
                "for tests/demo mode only; no real patient or laboratory data."
            ),
        }


#: The demo AST panel keyed by isolate id suffix → the deterministic
#: observations used by the demo lane and the known-answer tests. The
#: values are chosen so every interpretation status the engine can emit
#: (S/I/R/NO_BREAKPOINT/censored INSUFFICIENT_DATA) is exercised.
DEMO_AST_PANEL: tuple[tuple[str, str, str, str, str], ...] = (
    # (isolate_id, antimicrobial, method, reported value, unit)
    ("ISO-000001", "ciprofloxacin", "broth_microdilution", "0.06", "mg/L"),
    ("ISO-000001", "ceftriaxone", "broth_microdilution", "0.25", "mg/L"),
    ("ISO-000002", "ceftriaxone", "broth_microdilution", "> 64", "mg/L"),
    ("ISO-000002", "meropenem", "broth_microdilution", "0.5", "mg/L"),
    ("ISO-000003", "meropenem", "broth_microdilution", "16", "mg/L"),
    ("ISO-000004", "meropenem", "broth_microdilution", "> 16", "mg/L"),
    ("ISO-000004", "ciprofloxacin", "broth_microdilution", "≤ 0.25", "mg/L"),
    ("ISO-000005", "ciprofloxacin", "disk_diffusion", "18", "mm"),
    ("ISO-000005", "ceftriaxone", "disk_diffusion", "24", "mm"),
    ("ISO-000008", "cefoxitin", "disk_diffusion", "21", "mm"),
    ("ISO-000008", "vancomycin", "broth_microdilution", "1", "mg/L"),
    ("ISO-000008", "oxacillin", "broth_microdilution", "8", "mg/L"),
    ("ISO-000010", "vancomycin", "broth_microdilution", "> 32", "mg/L"),
    ("ISO-000010", "linezolid", "broth_microdilution", "2", "mg/L"),
    ("ISO-000012", "ciprofloxacin", "broth_microdilution", "32", "mg/L"),
    ("ISO-000012", "erythromycin", "disk_diffusion", "6", "mm"),
)

#: Extended synthetic demo panel for the shipped ``amr_demo_cohort_extended.csv``
#: catalog fixture (part37). The core 16-row ``DEMO_AST_PANEL`` above stays
#: byte-identical for the /amr/isolates/demo-cohort lane and its tests; this
#: adds 10 interpreted cells that cover more of the same synthetic isolates
#: (A. baumannii, P. aeruginosa, a second S. aureus) and more antimicrobials.
EXTENDED_DEMO_AST_PANEL: tuple[tuple[str, str, str, str, str], ...] = (
    *DEMO_AST_PANEL,
    ("ISO-000001", "ampicillin", "broth_microdilution", "8", "mg/L"),
    ("ISO-000002", "ampicillin", "broth_microdilution", "8", "mg/L"),
    ("ISO-000003", "gentamicin", "broth_microdilution", "1", "mg/L"),
    ("ISO-000004", "gentamicin", "broth_microdilution", "1", "mg/L"),
    ("ISO-000005", "ceftriaxone", "broth_microdilution", "1", "mg/L"),
    ("ISO-000006", "meropenem", "broth_microdilution", "64", "mg/L"),
    ("ISO-000007", "meropenem", "broth_microdilution", "64", "mg/L"),
    ("ISO-000009", "vancomycin", "broth_microdilution", "1", "mg/L"),
    ("ISO-000010", "linezolid", "broth_microdilution", "1", "mg/L"),
    ("ISO-000011", "ceftriaxone", "broth_microdilution", "1", "mg/L"),
)
