/**
 * part25 Phase 6 — the auto-grid lane's pure data helpers: the
 * provenance builders (auto candidate / DOCKSTRING target / the honest
 * manual default + the manual-edit downgrade), and the two textarea
 * parsers (ligand coordinates, residue ids) with labeled errors and
 * never a silent guess.
 *
 * The pinned rules this module carries:
 *
 * * "Never call the protein centroid a binding site for an arbitrary
 *   apo PDB" — there is NO centroid builder here; the four valid
 *   sources are the master prompt's own list and nothing else.
 * * "Preserve the manual override, the ambiguity confirmation, the
 *   GridBoxViewer sync and the run provenance" — applying a candidate
 *   only fills the six manual numbers (the viewer consumes the same
 *   state, so it can never drift); every manual edit afterwards
 *   downgrades the provenance to the honest `manual` label, so the
 *   run record never claims an auto source the submitted numbers no
 *   longer match.
 * * Every confidence number renders beside its derivation (the
 *   candidate's own notes carry the formula — the UI shows them
 *   verbatim).
 */

import type {
  GridProvenanceFields,
  GridSiteCandidate,
} from "@/services/docking/client";

/** The four valid auto sources (the master prompt's own list). */
export const GRID_SITE_METHODS: readonly {
  readonly id: "reference_ligand" | "ligand_coordinates" | "selected_residues" | "pocket_scan";
  readonly label: string;
  readonly description: string;
}[] = [
  {
    id: "reference_ligand",
    label: "Co-crystal / reference ligand",
    description:
      "The experimental position of a bound ligand (paste its PDB/PDBQT records) — the strongest geometric evidence a box can have.",
  },
  {
    id: "ligand_coordinates",
    label: "Known ligand coordinates",
    description:
      "A ligand position known by other means (a paper, another tool) as x, y, z rows in Å, the receptor's own coordinate frame.",
  },
  {
    id: "selected_residues",
    label: "Selected residues",
    description:
      "A curated site selection (catalytic or binding residues) as <chain>:<number> ids, e.g. A:972 — the box encloses their atoms.",
  },
  {
    id: "pocket_scan",
    label: "Pocket scan (documented detector)",
    description:
      "A LIGSITE-style geometric cavity scan for apo structures with no ligand evidence — it sees enclosed cavities only, never the centroid.",
  },
];

/** The padding bounds the route's own model declares (Å). */
export const PADDING_MIN_ANGSTROM = 0;
export const PADDING_MAX_ANGSTROM = 30;

/** The pocket-scan knob bounds the route's own model declares. */
export const SCAN_STEP_MIN_ANGSTROM = 0.25;
export const SCAN_STEP_MAX_ANGSTROM = 2;
export const MAX_POCKETS_MIN = 1;
export const MAX_POCKETS_MAX = 10;

/** The pinned manual provenance label (the honest default). */
export const MANUAL_PROVENANCE_METHOD = "manual";

/**
 * The honest default: no auto source applied — the six hand-set
 * numbers (the stage-4 defaults or the user's own edits).
 */
export function manualProvenance(
  note: string = "the hand-set stage-4 grid numbers",
): GridProvenanceFields {
  return {
    method: MANUAL_PROVENANCE_METHOD,
    source: "the manual grid-box inputs",
    note,
  };
}

/**
 * The provenance recorded when a manual edit follows an auto apply:
 * the numbers no longer match the auto source, and the run record
 * must not claim they do.
 */
export function manualEditDowngrade(
  prior: GridProvenanceFields | null,
): GridProvenanceFields {
  if (prior === null || prior.method === MANUAL_PROVENANCE_METHOD) {
    return manualProvenance();
  }
  return manualProvenance(
    `hand-edited after applying a ${prior.method} candidate ` +
      `(${prior.pocketId ?? prior.source}) — the submitted numbers are the ` +
      "manual ones",
  );
}

/** The DOCKSTRING target's own box provenance (the catalog lane). */
export function dockstringProvenance(name: string): GridProvenanceFields {
  return {
    method: "dockstring_target",
    source: `the DOCKSTRING target ${name}'s own box`,
    note: "loaded from the 58-target catalog (stage 4)",
  };
}

/** The provenance of an applied auto-grid candidate. */
export function provenanceFromCandidate(
  candidate: GridSiteCandidate,
): GridProvenanceFields {
  return {
    method: candidate.method,
    source: candidate.source,
    chain: candidate.chain,
    confidence: candidate.confidence,
    pocketId: candidate.pocketId ?? null,
    margin: candidate.margin,
    receptorAtomsInBox: candidate.atomCoverage.receptorAtomsInBox,
    note:
      `applied from the stage-4 auto-grid preview` +
      (candidate.pocketId !== undefined ? ` (${candidate.pocketId})` : ""),
  };
}

/** Fixed two-decimal formatting for the preview readouts. */
export function formatSiteNumber(value: number): string {
  return Number.isFinite(value) ? value.toFixed(2) : "—";
}

/** The confidence readout beside its nature (a documented heuristic). */
export function confidenceReadout(candidate: GridSiteCandidate): string {
  return `${candidate.confidence.toFixed(2)} (a documented evidence-ranking heuristic, not a validated probability)`;
}

export type CoordinateParseIssue =
  | { readonly kind: "ok"; readonly rows: readonly (readonly number[])[] }
  | { readonly kind: "error"; readonly message: string };

/**
 * Parse the coordinates textarea: one `x, y, z` row per line
 * (whitespace- or comma-separated), each exactly three finite numbers.
 * A malformed row is a labeled error naming the line — never a silent
 * guess.
 */
export function parseCoordinatesText(text: string): CoordinateParseIssue {
  const rows: (readonly number[])[] = [];
  const lines = text.split("\n");
  for (const [i, rawLine] of lines.entries()) {
    const line = rawLine.trim();
    if (line === "") {
      continue;
    }
    const tokens = line
      .split(/[\s,]+/)
      .filter((token) => token !== "");
    const values: number[] = [];
    for (const token of tokens) {
      const value = Number(token);
      if (!Number.isFinite(value)) {
        return {
          kind: "error",
          message: `line ${i + 1}: '${token}' is not a finite number`,
        };
      }
      values.push(value);
    }
    if (values.length !== 3) {
      return {
        kind: "error",
        message: `line ${i + 1}: expected x, y, z (got ${values.length} value${values.length === 1 ? "" : "s"})`,
      };
    }
    rows.push(values);
  }
  if (rows.length === 0) {
    return {
      kind: "error",
      message: "no coordinate rows — paste one 'x, y, z' row per line",
    };
  }
  return { kind: "ok", rows };
}

export type ResidueParseIssue =
  | { readonly kind: "ok"; readonly ids: readonly string[] }
  | { readonly kind: "error"; readonly message: string };

/**
 * Parse the residue-id input: comma- or whitespace-separated
 * `<chain>:<number>` ids (e.g. `A:972, A:976`).  A malformed id is a
 * labeled error — the chain-qualification ambiguity is the backend's
 * own typed refusal to surface, never resolved client-side.
 */
export function parseResiduesText(text: string): ResidueParseIssue {
  const ids = text
    .split(/[\s,;]+/)
    .filter((token) => token !== "");
  if (ids.length === 0) {
    return {
      kind: "error",
      message: "no residue ids — enter them as <chain>:<number>, e.g. A:972",
    };
  }
  for (const id of ids) {
    if (!/^[A-Za-z]?:\d+$|^\d+$/.test(id)) {
      return {
        kind: "error",
        message: `'${id}' is not <chain>:<number> (e.g. A:972)`,
      };
    }
  }
  return { kind: "ok", ids };
}
