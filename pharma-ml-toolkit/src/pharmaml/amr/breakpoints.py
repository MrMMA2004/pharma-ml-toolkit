"""The AST/MIC breakpoint interpretation engine — part24 Stage 5.

THE SCIENTIFICALLY CRITICAL MODULE of the AMR workspace. Architecture
per the part24 prompt — a plugin/provider design, never one mixed
lookup table:

* three INDEPENDENT providers (EUCAST / CLSI / FDA-recognized), each
  carrying its own version, effective dates and source footnotes;
* every provider ships its REAL table EMPTY of licensed rows plus a
  clearly-labelled ``synthetic_demo`` seed table so the offline demo
  lane works WITHOUT redistributing licensed breakpoint tables (the
  part24 §4 license gate: EUCAST/CLSI tables are not redistributable
  here; the honest path is the ``load_table`` import lane for
  owner-managed, verified data);
* interpretation is VERSIONED and REPRODUCIBLE: past table versions
  stay registered, so an interpretation made against v15 stays
  byte-reproducible after v16.1 loads (part24 Stage 5: "old
  interpretation must remain reproducible");
* EUCAST ``I`` is *Susceptible, increased exposure* — stored with the
  EUCAST label, NEVER mapped onto CLSI "Intermediate"; CLSI categories
  keep CLSI semantics. No cross-standard fallback, ever: a missing row
  is ``NO_BREAKPOINT``, never "borrowed" from another provider;
* censored MICs (``>``, ``≥``, ``<``, ``≤``) are interpreted against
  the reported bound; when the bound cannot separate the categories the
  result is the explicit honest status ``INSUFFICIENT_DATA``;
* every interpretation carries the full audit trail (raw value +
  operator + unit, standard + version, matched row id + footnote,
  timestamp, software version).

Known-answer status (part24 Stage 13): the tests in
``tests/test_amr_breakpoints.py`` verify the ENGINE's semantics over
the synthetic demo rows and the censoring arithmetic — an independently
reviewed known-answer suite against the OFFICIAL licensed tables is an
explicit acceptance gate before any clinical validation claim, and is
recorded as the honest next action.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timezone

from .models import (
    ASTCategory,
    ASTInterpretation,
    ASTMethod,
    ASTObservation,
    ASTValueUnit,
    BreakpointRow,
    CensoringOperator,
    ProvenanceRecord,
    StandardProvider,
)

#: The software version stamped into every audit trail (kept in lockstep
#: with the package VERSION carrier by test).
SOFTWARE_VERSION = "pharmaml-amr-engine/1 (part24 Stage 5)"

#: The provider's own category wording — the ONLY labels the engine
#: emits, per provider, never translated across systems.
CATEGORY_LABELS: dict[str, dict[ASTCategory, str]] = {
    "EUCAST": {
        ASTCategory.S: "Susceptible, standard dosing regimen",
        ASTCategory.I: "Susceptible, increased exposure",
        ASTCategory.R: "Resistant",
    },
    "CLSI": {
        ASTCategory.S: "Susceptible",
        ASTCategory.I: "Intermediate",
        ASTCategory.R: "Resistant",
    },
    "FDA": {
        ASTCategory.S: "Susceptible",
        ASTCategory.I: "Intermediate",
        ASTCategory.R: "Resistant",
    },
}

# ---------------------------------------------------------------------------
# The provider demo seed tables (SYNTHETIC, clearly labelled)
# ---------------------------------------------------------------------------

_EUCAST_V16_1_PROVENANCE = ProvenanceRecord(
    provider="EUCAST",
    release="Clinical Breakpoint Tables v16.1 (structure reference)",
    version="16.1",
    retrieved_at=date(2026, 12, 2),
    license="EUCAST breakpoint tables are © EUCAST — NOT redistributed here; "
    "these are engine-seeded synthetic demo rows (values are NOT published "
    "breakpoints); import verified licensed data via load_table()",
    attribution="European Committee on Antimicrobial Susceptibility Testing",
    source_url="https://www.eucast.org/bacteria/clinical-breakpoints-and-interpretation/clinical-breakpoint-tables/",
    schema_version="1",
    synthetic_demo=True,
)

_CLSI_M100_ED36_PROVENANCE = ProvenanceRecord(
    provider="CLSI",
    release="M100 Ed36 (structure reference)",
    version="M100-Ed36",
    retrieved_at=date(2026, 12, 2),
    license="CLSI M100 is a paywalled standard — NOT redistributed here; "
    "these are engine-seeded synthetic demo rows (values are NOT published "
    "breakpoints); import verified licensed data via load_table()",
    attribution="Clinical and Laboratory Standards Institute",
    source_url="https://clsi.org/shop/standards/m100/",
    schema_version="1",
    synthetic_demo=True,
)

_FDA_STIC_PROVENANCE = ProvenanceRecord(
    provider="FDA",
    release="Antibacterial Susceptibility Test Interpretive Criteria (STIC)",
    version="2026-11",
    retrieved_at=date(2026, 12, 2),
    license="FDA STIC is US-government public data; the seed rows here are "
    "synthetic demo placeholders — import the verified listing via "
    "load_table() before any production interpretation",
    attribution="U.S. Food and Drug Administration",
    source_url="https://www.fda.gov/drugs/development-resources/antibacterial-susceptibility-test-interpretive-criteria",
    schema_version="1",
    synthetic_demo=True,
)


def _demo_row(
    row_id: str,
    provider: StandardProvider,
    version: str,
    organism_scope: str,
    antimicrobial: str,
    method: ASTMethod,
    unit: ASTValueUnit,
    s_max: float,
    i_min: float,
    i_max: float,
    r_min: float,
    footnote: str,
) -> BreakpointRow:
    return BreakpointRow(
        row_id=row_id,
        provider=provider,
        table_version=version,
        organism_scope=organism_scope,
        antimicrobial=antimicrobial,
        method=method,
        unit=unit,
        susceptible_max=s_max,
        resistant_min=r_min,
        i_min=i_min,
        i_max=i_max,
        effective_from=date(2026, 6, 24) if provider == StandardProvider.EUCAST else date(2026, 1, 26),
        effective_to=None,
        footnote=footnote,
        source_citation="SYNTHETIC DEMO ROW — not a published breakpoint",
        synthetic_demo=True,
    )


#: The synthetic demo seed rows (self-consistent arithmetic the
#: known-answer engine tests pin; every row screams its demo status).
_DEMO_ROWS: tuple[BreakpointRow, ...] = (
    # EUCAST v16.1 (structure reference), MIC rows, mg/L
    _demo_row("demo-eucast-001", StandardProvider.EUCAST, "16.1",
              "Enterobacterales", "ciprofloxacin",
              ASTMethod.BROTH_MICRODILUTION, ASTValueUnit.MG_L,
              0.25, 0.5, 0.5, 1.0, "demo: S ≤0.25, I 0.5, R >0.5 (mg/L)"),
    _demo_row("demo-eucast-002", StandardProvider.EUCAST, "16.1",
              "Enterobacterales", "ceftriaxone",
              ASTMethod.BROTH_MICRODILUTION, ASTValueUnit.MG_L,
              1.0, 2.0, 2.0, 4.0, "demo: S ≤1, I 2, R >2 (mg/L)"),
    _demo_row("demo-eucast-003", StandardProvider.EUCAST, "16.1",
              "Enterobacterales", "meropenem",
              ASTMethod.BROTH_MICRODILUTION, ASTValueUnit.MG_L,
              1.0, 2.0, 4.0, 8.0, "demo: S ≤1, I 2-4, R >4 (mg/L)"),
    _demo_row("demo-eucast-004", StandardProvider.EUCAST, "16.1",
              "Staphylococcus aureus", "vancomycin",
              ASTMethod.BROTH_MICRODILUTION, ASTValueUnit.MG_L,
              2.0, 4.0, 4.0, 8.0, "demo: S ≤2, I 4 (increased exposure), R >4 (mg/L)"),
    _demo_row("demo-eucast-005", StandardProvider.EUCAST, "16.1",
              "Staphylococcus aureus", "cefoxitin",
              ASTMethod.DISK_DIFFUSION, ASTValueUnit.MM,
              22.0, 22.0, 22.0, 22.0,
              "demo zone: S ≥22 mm, R <22 mm (screen agent; no I band)"),
    _demo_row("demo-eucast-006", StandardProvider.EUCAST, "16.1",
              "Enterococcus faecium", "vancomycin",
              ASTMethod.BROTH_MICRODILUTION, ASTValueUnit.MG_L,
              2.0, 4.0, 4.0, 8.0, "demo: S ≤2, I 4, R >4 (mg/L)"),
    _demo_row("demo-eucast-007", StandardProvider.EUCAST, "16.1",
              "Enterococcus faecium", "linezolid",
              ASTMethod.BROTH_MICRODILUTION, ASTValueUnit.MG_L,
              2.0, 4.0, 4.0, 8.0, "demo: S ≤2, I 4, R >4 (mg/L)"),
    _demo_row("demo-eucast-008", StandardProvider.EUCAST, "16.1",
              "Campylobacter jejuni", "erythromycin",
              ASTMethod.DISK_DIFFUSION, ASTValueUnit.MM,
              20.0, 20.0, 20.0, 20.0, "demo zone: S ≥20 mm, R <20 mm (no I band)"),
    _demo_row("demo-eucast-009", StandardProvider.EUCAST, "16.1",
              "Acinetobacter baumannii", "meropenem",
              ASTMethod.BROTH_MICRODILUTION, ASTValueUnit.MG_L,
              2.0, 4.0, 4.0, 8.0, "demo: S ≤2, I 4, R >4 (mg/L)"),
    _demo_row("demo-eucast-010", StandardProvider.EUCAST, "16.1",
              "Pseudomonas aeruginosa", "meropenem",
              ASTMethod.BROTH_MICRODILUTION, ASTValueUnit.MG_L,
              2.0, 4.0, 4.0, 8.0, "demo: S ≤2, I 4, R >4 (mg/L)"),
    _demo_row("demo-eucast-011", StandardProvider.EUCAST, "16.1",
              "Enterobacterales", "gentamicin",
              ASTMethod.BROTH_MICRODILUTION, ASTValueUnit.MG_L,
              2.0, 4.0, 4.0, 8.0, "demo: S ≤2, I 4, R >4 (mg/L)"),
    _demo_row("demo-eucast-012", StandardProvider.EUCAST, "16.1",
              "Enterobacterales", "ampicillin",
              ASTMethod.BROTH_MICRODILUTION, ASTValueUnit.MG_L,
              8.0, 16.0, 16.0, 32.0, "demo: S ≤8, I 16, R >16 (mg/L)"),
    # CLSI M100 Ed36 (structure reference), MIC rows, mg/L
    _demo_row("demo-clsi-001", StandardProvider.CLSI, "M100-Ed36",
              "Enterobacterales", "ceftriaxone",
              ASTMethod.BROTH_MICRODILUTION, ASTValueUnit.MG_L,
              1.0, 2.0, 2.0, 4.0, "demo: S ≤1, I 2, R ≥4 (mg/L) — CLSI semantics"),
    _demo_row("demo-clsi-002", StandardProvider.CLSI, "M100-Ed36",
              "Staphylococcus aureus", "vancomycin",
              ASTMethod.BROTH_MICRODILUTION, ASTValueUnit.MG_L,
              2.0, 4.0, 8.0, 16.0, "demo: S ≤2, I 4-8, R ≥16 (mg/L) — CLSI semantics"),
    _demo_row("demo-clsi-003", StandardProvider.CLSI, "M100-Ed36",
              "Pseudomonas aeruginosa", "meropenem",
              ASTMethod.BROTH_MICRODILUTION, ASTValueUnit.MG_L,
              2.0, 4.0, 4.0, 8.0, "demo: S ≤2, I 4, R ≥8 (mg/L) — CLSI semantics"),
    # FDA STIC (structure reference), MIC rows, mg/L
    _demo_row("demo-fda-001", StandardProvider.FDA, "2026-11",
              "Escherichia coli", "ciprofloxacin",
              ASTMethod.BROTH_MICRODILUTION, ASTValueUnit.MG_L,
              0.25, 0.5, 1.0, 2.0, "demo: S ≤0.25, I 0.5-1, R ≥2 (mg/L) — FDA semantics"),
)


# ---------------------------------------------------------------------------
# The versioned breakpoint table registry
# ---------------------------------------------------------------------------


@dataclass(frozen=True)
class BreakpointTable:
    """One provider's table at one version — immutable once registered."""

    provider: StandardProvider
    version: str
    rows: tuple[BreakpointRow, ...]
    provenance: ProvenanceRecord
    effective_from: date
    effective_to: date | None

    def row_for(
        self, organism_scope: str, antimicrobial: str, method: ASTMethod
    ) -> BreakpointRow | None:
        """Resolve the applicable row: species match first, then group.

        A species-specific row always wins over a group-scoped row; the
        match is on the row's OWN scope — the caller passes the scope
        chain (species name, then its organism_group values).
        """
        chain = [s.strip().lower() for s in organism_scope.split(";") if s.strip()]
        for scope in chain:
            for row in self.rows:
                if (
                    row.organism_scope.strip().lower() == scope
                    and row.antimicrobial.lower() == antimicrobial.lower()
                    and row.method == method
                ):
                    return row
        return None


class BreakpointRegistry:
    """All registered provider tables — the versioned lookup layer."""

    def __init__(self) -> None:
        self._tables: dict[tuple[str, str], BreakpointTable] = {}

    def register(self, table: BreakpointTable) -> None:
        key = (table.provider.value, table.version)
        if key in self._tables:
            # registering the identical version again is idempotent ONLY
            # for byte-identical content — otherwise it's a versioning bug
            existing = self._tables[key]
            if (existing.rows, existing.provenance) == (table.rows, table.provenance):
                return
            raise ValueError(
                f"table {key} already registered with different content — "
                "use a new version string (interpretations must stay reproducible)"
            )
        self._tables[key] = table

    def get(self, provider: StandardProvider, version: str) -> BreakpointTable:
        key = (provider.value, version)
        if key not in self._tables:
            raise KeyError(
                f"no {provider.value} table version {version!r} registered — "
                f"known: {sorted(v for p, v in self._tables if p == provider.value)}"
            )
        return self._tables[key]

    def latest_version(self, provider: StandardProvider) -> str:
        versions = [v for p, v in self._tables if p == provider.value]
        if not versions:
            raise KeyError(f"no tables registered for {provider.value}")
        return max(versions)

    def summary(self) -> list[dict]:
        out = []
        for (prov, ver), table in sorted(self._tables.items()):
            out.append(
                {
                    "provider": prov,
                    "version": ver,
                    "rows": len(table.rows),
                    "synthetic_demo_rows": sum(1 for r in table.rows if r.synthetic_demo),
                    "effective_from": table.effective_from.isoformat(),
                    "effective_to": table.effective_to.isoformat() if table.effective_to else None,
                    "provenance": table.provenance.as_dict(),
                }
            )
        return out


def default_registry() -> BreakpointRegistry:
    """The engine's seed registry: the three providers, demo tables.

    The demo tables are the synthetic, clearly-labelled structure
    references; licensed verified tables load through ``load_table``.
    """
    reg = BreakpointRegistry()
    for provider, version, provenance, eff in (
        (StandardProvider.EUCAST, "16.1", _EUCAST_V16_1_PROVENANCE, date(2026, 6, 24)),
        (StandardProvider.CLSI, "M100-Ed36", _CLSI_M100_ED36_PROVENANCE, date(2026, 1, 26)),
        (StandardProvider.FDA, "2026-11", _FDA_STIC_PROVENANCE, date(2026, 11, 1)),
    ):
        rows = tuple(r for r in _DEMO_ROWS
                     if r.provider == provider and r.table_version == version)
        reg.register(BreakpointTable(
            provider=provider,
            version=version,
            rows=rows,
            provenance=provenance,
            effective_from=eff,
            effective_to=None,
        ))
    return reg


def load_table(
    registry: BreakpointRegistry,
    provider: StandardProvider,
    version: str,
    rows: list[dict],
    provenance: ProvenanceRecord,
    effective_from: date,
    effective_to: date | None = None,
) -> BreakpointTable:
    """The owner-managed import lane for verified licensed tables.

    Every imported row must carry a checksum-bearing provenance record
    (``synthetic_demo=False``) — the license-honest path: the toolkit
    never ships licensed breakpoint content, the owner imports what
    their license permits and the engine versions it.
    """
    if provenance.synthetic_demo:
        raise ValueError(
            "licensed import requires provenance with synthetic_demo=False "
            "and a payload checksum"
        )
    if not provenance.checksum:
        raise ValueError("licensed import requires a provenance checksum")
    parsed: list[BreakpointRow] = []
    for raw in rows:
        raw = dict(raw)
        raw["provider"] = provider
        raw["table_version"] = version
        raw["synthetic_demo"] = False
        raw["source_citation"] = provenance.attribution
        # the import lane accepts the JSON-friendly string forms for the
        # enum fields and coerces them (dates arrive as ISO strings too)
        if isinstance(raw.get("method"), str):
            raw["method"] = ASTMethod(raw["method"])
        if isinstance(raw.get("unit"), str):
            raw["unit"] = ASTValueUnit(raw["unit"])
        if isinstance(raw.get("effective_from"), str):
            raw["effective_from"] = date.fromisoformat(raw["effective_from"])
        if isinstance(raw.get("effective_to"), str):
            raw["effective_to"] = date.fromisoformat(raw["effective_to"])
        parsed.append(BreakpointRow(**raw))
    table = BreakpointTable(
        provider=provider,
        version=version,
        rows=tuple(parsed),
        provenance=provenance,
        effective_from=effective_from,
        effective_to=effective_to,
    )
    registry.register(table)
    return table


# ---------------------------------------------------------------------------
# The interpretation engine
# ---------------------------------------------------------------------------


def interpret(
    observation: ASTObservation,
    organism_scope: str,
    registry: BreakpointRegistry,
    provider: StandardProvider = StandardProvider.EUCAST,
    table_version: str | None = None,
    as_of: datetime | None = None,
) -> ASTInterpretation:
    """Interpret ONE raw observation against ONE provider table.

    ``organism_scope`` is the ';'-joined match chain (species scientific
    name first, then group scopes). The engine:

    1. resolves the table (explicit version, or the provider's latest);
    2. finds the applicable breakpoint row (species > group);
    3. applies the provider's OWN category semantics to the raw value
       (with censoring arithmetic when an operator is present);
    4. returns the audit-trailed interpretation — including the honest
       ``NO_BREAKPOINT`` / ``NOT_APPLICABLE`` / ``INSUFFICIENT_DATA``
       statuses; NEVER a cross-provider fallback.
    """
    version = table_version or registry.latest_version(provider)
    table = registry.get(provider, version)
    now = (as_of or datetime.now(timezone.utc)).isoformat()

    audit_base = {
        "raw_value": observation.value,
        "raw_operator": observation.operator.value,
        "raw_unit": observation.unit.value,
        "method": observation.method.value,
        "standard": provider.value,
        "standard_version": version,
        "interpretation_timestamp": now,
        "software_version": SOFTWARE_VERSION,
        "isolate_id": observation.isolate_id,
        "antimicrobial": observation.antimicrobial,
    }

    row = table.row_for(organism_scope, observation.antimicrobial, observation.method)
    if row is None:
        return ASTInterpretation(
            observation=observation,
            category=ASTCategory.NO_BREAKPOINT,
            category_system=provider.value,
            category_label="No breakpoint",
            table_version=version,
            explanation=(
                f"no {provider.value} v{version} breakpoint row matches "
                f"organism scope {organism_scope!r} x {observation.antimicrobial!r} "
                f"({observation.method.value}) — this is an honest absence, "
                "NOT a fallback to another standard; import the verified "
                "table or use a supported method"
            ),
            audit=audit_base,
        )

    if row.unit != observation.unit:
        return ASTInterpretation(
            observation=observation,
            category=ASTCategory.NOT_APPLICABLE,
            category_system=provider.value,
            category_label="Not applicable",
            table_version=version,
            breakpoint_row_id=row.row_id,
            footnote=row.footnote,
            explanation=(
                f"the matched row is a {row.unit.value} row but the "
                f"observation reports {observation.unit.value} — unit/method "
                "mismatch; the engine never converts units"
            ),
            audit=audit_base,
        )

    category = _categorize(observation, row)
    label = CATEGORY_LABELS[provider.value].get(
        category,
        {
            ASTCategory.INSUFFICIENT_DATA: "Insufficient data — censored value does not separate the categories",
        }.get(category, category.value),
    )
    return ASTInterpretation(
        observation=observation,
        category=category,
        category_system=provider.value,
        category_label=label,
        table_version=version,
        breakpoint_row_id=row.row_id,
        footnote=row.footnote + (" [SYNTHETIC DEMO ROW]" if row.synthetic_demo else ""),
        explanation=_explain(observation, row, category),
        audit={
            **audit_base,
            "breakpoint_row_id": row.row_id,
            "row_footnote": row.footnote,
            "row_synthetic_demo": row.synthetic_demo,
        },
    )


def _categorize(obs: ASTObservation, row: BreakpointRow) -> ASTCategory:
    """The category arithmetic — provider-scoped, censoring-aware.

    MIC rows (mg/L, ascending): S when value ≤ susceptible_max; R when
    value ≥ resistant_min; I when the value sits inside the I band
    [i_min, i_max] (a single-dilution band has i_min == i_max — a
    legitimate EUCAST shape); a value in a genuine gap between the
    bands (off the dilution ladder) is the honest INSUFFICIENT_DATA.
    Zone rows (mm, inverted): S when zone ≥ susceptible_max; R when
    zone ≤ resistant_min; I between.

    Censoring (MIC only — zones never carry operators):
    * ``>`` / ``≥`` b: the true MIC is at/above b — R when b reaches the
      R threshold; S/I impossible to guarantee → INSUFFICIENT_DATA when
      b sits at/below the I band;
    * ``<`` / ``≤`` b: the true MIC is at/below b — S when b ≤
      susceptible_max; otherwise INSUFFICIENT_DATA (the true value could
      still fall in I or R territory).
    """
    is_zone = row.unit == ASTValueUnit.MM
    op = obs.operator

    if op == CensoringOperator.NONE:
        v = obs.value
        if is_zone:
            if v >= row.susceptible_max:
                return ASTCategory.S
            if v <= row.resistant_min:
                return ASTCategory.R
            if row.i_min <= v <= row.i_max:
                return ASTCategory.I
            return ASTCategory.INSUFFICIENT_DATA
        # MIC, ascending
        if v <= row.susceptible_max:
            return ASTCategory.S
        if v >= row.resistant_min:
            return ASTCategory.R
        if row.i_min <= v <= row.i_max:
            return ASTCategory.I
        return ASTCategory.INSUFFICIENT_DATA

    if is_zone:
        # validated impossible upstream — total function anyway
        return ASTCategory.NOT_APPLICABLE

    b = obs.value
    if op in (CensoringOperator.GT, CensoringOperator.GE):
        if b >= row.resistant_min:
            return ASTCategory.R
        # the true value exceeds b — could still be I or R
        return ASTCategory.INSUFFICIENT_DATA
    # LT / LE: the true value is at/below b
    if b <= row.susceptible_max:
        return ASTCategory.S
    return ASTCategory.INSUFFICIENT_DATA


def _explain(obs: ASTObservation, row: BreakpointRow, category: ASTCategory) -> str:
    op = obs.operator.value
    val = f"{op}{obs.value:g}" if op else f"{obs.value:g}"
    band = (
        f"S ≥{row.susceptible_max:g} mm, R ≤{row.resistant_min:g} mm"
        if row.unit == ASTValueUnit.MM
        else f"S ≤{row.susceptible_max:g}, I {row.i_min:g}-{row.i_max:g}, "
             f"R ≥{row.resistant_min:g} (mg/L)"
    )
    if category == ASTCategory.INSUFFICIENT_DATA:
        return (
            f"reported {val} {row.unit.value} (censored) does not separate "
            f"the categories for row {row.row_id} ({band}); report an "
            "uncensored dilution result"
        )
    return (
        f"reported {val} {row.unit.value} against {row.provider.value} "
        f"v{row.table_version} row {row.row_id} ({band}) → {category.value}"
    )
