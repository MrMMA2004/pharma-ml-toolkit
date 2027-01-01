/**
 * part25 Phase 6 — the auto-grid pure data lane's contract.
 *
 * The provenance builders (the honest manual default, the auto apply,
 * the DOCKSTRING pick, and the manual-edit downgrade that keeps the
 * run record from claiming an auto source the submitted numbers no
 * longer match), plus the two textarea parsers with their labeled
 * errors — exercised at the unit boundary.
 */
import { describe, expect, it } from "vitest";
import {
  dockstringProvenance,
  GRID_SITE_METHODS,
  manualEditDowngrade,
  manualProvenance,
  parseCoordinatesText,
  parseResiduesText,
  provenanceFromCandidate,
} from "@/services/docking/gridSite";
import type { GridSiteCandidate } from "@/services/docking/client";

function candidate(overrides: Partial<GridSiteCandidate> = {}): GridSiteCandidate {
  return {
    method: "pocket_scan",
    source: "LIGSITE-style burial scan (step 1 A, reach 8 A, 260 receptor atoms)",
    chain: "A",
    center: [1.5, 2.0, 3.0],
    size: [18.0, 20.0, 22.0],
    margin: 4,
    units: "angstrom",
    confidence: 0.65,
    atomCoverage: {
      receptorAtomsTotal: 260,
      receptorAtomsInBox: 118,
      liningResidues: 14,
      liningResidueIds: ["A:12", "A:13"],
    },
    notes: ["the detector's own note"],
    pocketId: "pocket-1",
    buriedPoints: 348,
    volumeA3: 348,
    ...overrides,
  };
}

describe("GRID_SITE_METHODS", () => {
  it("is the master prompt's own four-source list", () => {
    expect(GRID_SITE_METHODS.map((m) => m.id)).toEqual([
      "reference_ligand",
      "ligand_coordinates",
      "selected_residues",
      "pocket_scan",
    ]);
  });

  it("carries a label + description per source (the UI's own picker)", () => {
    for (const method of GRID_SITE_METHODS) {
      expect(method.label.length).toBeGreaterThan(0);
      expect(method.description.length).toBeGreaterThan(20);
    }
  });

  it("never lists a protein centroid", () => {
    const joined = GRID_SITE_METHODS.map((m) => `${m.id} ${m.label}`).join(" ");
    expect(joined.toLowerCase()).not.toContain("centroid");
  });
});

describe("manualProvenance", () => {
  it("is the honest default label", () => {
    const provenance = manualProvenance();
    expect(provenance.method).toBe("manual");
    expect(provenance.source).toBe("the manual grid-box inputs");
    expect(provenance.confidence).toBeUndefined();
    expect(provenance.pocketId).toBeUndefined();
  });
});

describe("manualEditDowngrade", () => {
  it("keeps a manual provenance manual (idempotent)", () => {
    const prior = manualProvenance();
    expect(manualEditDowngrade(prior).method).toBe("manual");
  });

  it("downgrades a null prior to the honest manual default", () => {
    expect(manualEditDowngrade(null).method).toBe("manual");
  });

  it("names the abandoned auto source in the note", () => {
    const downgraded = manualEditDowngrade(
      provenanceFromCandidate(candidate()),
    );
    expect(downgraded.method).toBe("manual");
    expect(downgraded.note).toContain("pocket_scan");
    expect(downgraded.note).toContain("pocket-1");
    expect(downgraded.note).toContain("hand-edited");
  });

  it("downgrades a DOCKSTRING pick the same way", () => {
    const downgraded = manualEditDowngrade(
      dockstringProvenance("F2"),
    );
    expect(downgraded.method).toBe("manual");
    expect(downgraded.note).toContain("dockstring_target");
  });
});

describe("dockstringProvenance", () => {
  it("records the catalog pick as its own method", () => {
    const provenance = dockstringProvenance("1G9V");
    expect(provenance.method).toBe("dockstring_target");
    expect(provenance.source).toContain("1G9V");
  });
});

describe("provenanceFromCandidate", () => {
  it("carries every candidate field the run record wants", () => {
    const provenance = provenanceFromCandidate(candidate());
    expect(provenance.method).toBe("pocket_scan");
    expect(provenance.chain).toBe("A");
    expect(provenance.confidence).toBeCloseTo(0.65);
    expect(provenance.pocketId).toBe("pocket-1");
    expect(provenance.margin).toBe(4);
    expect(provenance.receptorAtomsInBox).toBe(118);
    expect(provenance.note).toContain("pocket-1");
  });

  it("omits the pocket id when the candidate has none", () => {
    const provenance = provenanceFromCandidate(
      candidate({ pocketId: undefined, method: "reference_ligand" }),
    );
    expect(provenance.pocketId).toBeNull();
    expect(provenance.note).not.toContain("(");
  });
});

describe("parseCoordinatesText", () => {
  it("parses whitespace- and comma-separated rows", () => {
    expect(parseCoordinatesText("1.5 2.0 3.5\n2, 3, 4")).toEqual({
      kind: "ok",
      rows: [
        [1.5, 2.0, 3.5],
        [2, 3, 4],
      ],
    });
  });

  it("skips blank lines but keeps the line numbers honest", () => {
    const parsed = parseCoordinatesText("\n1 2 3\n\n4 5 6\n");
    expect(parsed.kind).toBe("ok");
    if (parsed.kind === "ok") {
      expect(parsed.rows).toHaveLength(2);
    }
  });

  it("names the line of a non-finite token", () => {
    const parsed = parseCoordinatesText("1 2 3\n4 abc 6");
    expect(parsed.kind === "error" && parsed.message).toContain("line 2");
    expect(parsed.kind === "error" && parsed.message).toContain("abc");
  });

  it("names the line of a wrong-arity row", () => {
    const parsed = parseCoordinatesText("1 2");
    expect(parsed.kind === "error" && parsed.message).toContain("line 1");
    expect(parsed.kind === "error" && parsed.message).toContain("2 value");
  });

  it("refuses an empty textarea", () => {
    expect(parseCoordinatesText("   \n").kind).toBe("error");
  });
});

describe("parseResiduesText", () => {
  it("parses comma- and space-separated ids", () => {
    expect(parseResiduesText("A:972, A:976 B:1")).toEqual({
      kind: "ok",
      ids: ["A:972", "A:976", "B:1"],
    });
  });

  it("accepts a bare number (the backend resolves or refuses it)", () => {
    expect(parseResiduesText("972")).toEqual({ kind: "ok", ids: ["972"] });
  });

  it("refuses a malformed id with the id named", () => {
    const parsed = parseResiduesText("A:972, nope");
    expect(parsed.kind === "error" && parsed.message).toContain("nope");
  });

  it("refuses an empty input", () => {
    expect(parseResiduesText("").kind).toBe("error");
  });
});
