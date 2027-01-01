import { describe, expect, it } from "vitest";

import { parsePoseRmsdResponse } from "@/services/docking/client";

const REPORT = {
  rmsd_mean: 1,
  rmsd_median: 1,
  rmsd_below_2_fraction: 0.5,
  rmsd_below_5_fraction: 1,
  rmsd_p25: 0.5,
  rmsd_p75: 1.5,
  best_rmsd: 0,
  centroid_mean: 1,
  centroid_below_2_fraction: 0.5,
  min_intra_distance_min: 1.5,
  self_clash_fraction: 0,
  clusters: [[0, 1]],
  cluster_threshold: 2,
  summary: "2 poses; pose clusters: 1",
};

describe("parsePoseRmsdResponse", () => {
  it("preserves raw per-pose RMSDs and narrows the complete scientific evaluation", () => {
    const parsed = parsePoseRmsdResponse({
      smiles: "CCO",
      n_atoms: 3,
      n_poses: 2,
      rmsd: [0, 2],
      evaluation: REPORT,
    }, "pose RMSD");
    expect(parsed.rmsd).toEqual([0, 2]);
    expect(parsed.evaluation).toEqual(REPORT);
    expect(parsed.evaluation?.clusters).toEqual([[0, 1]]);
  });

  it("accepts the compatibility response for a single-atom ligand", () => {
    const parsed = parsePoseRmsdResponse({
      smiles: "[He]",
      n_atoms: 1,
      n_poses: 1,
      rmsd: [0],
      evaluation: null,
    }, "pose RMSD");
    expect(parsed.rmsd).toEqual([0]);
    expect(parsed.evaluation).toBeNull();
  });

  it("rejects a cluster partition that omits a pose", () => {
    expect(() => parsePoseRmsdResponse({
      smiles: "CCO",
      n_atoms: 3,
      n_poses: 2,
      rmsd: [0, 2],
      evaluation: { ...REPORT, clusters: [[0]] },
    }, "pose RMSD")).toThrow(/partition all pose indices/);
  });

  it("rejects summary metrics that do not agree with the raw pose count", () => {
    // trued r785: the tanimoto absorption relaxed the mean-vs-IQR
    // invariant (a skewed ensemble's mean may legitimately fall outside
    // the IQR) -- the retained invariant is best <= mean
    expect(() => parsePoseRmsdResponse({
      smiles: "CCO",
      n_atoms: 3,
      n_poses: 2,
      rmsd: [0, 2],
      evaluation: { ...REPORT, best_rmsd: 2 },
    }, "pose RMSD")).toThrow(/inconsistent RMSD summary/);
  });

  it("accepts a valid skewed RMSD distribution whose mean is outside the IQR", () => {
    const parsed = parsePoseRmsdResponse({
      smiles: "CCO",
      n_atoms: 3,
      n_poses: 5,
      rmsd: [0, 0, 0, 0, 10],
      evaluation: {
        ...REPORT,
        rmsd_mean: 2,
        rmsd_median: 0,
        rmsd_below_2_fraction: 0.8,
        rmsd_below_5_fraction: 0.8,
        rmsd_p25: 0,
        rmsd_p75: 0,
        best_rmsd: 0,
        clusters: [[0, 1, 2, 3, 4]],
      },
    }, "pose RMSD");
    expect(parsed.evaluation?.rmsd_mean).toBe(2);
    expect(parsed.evaluation?.rmsd_p75).toBe(0);
  });

  it("does not accept a missing evaluation object for a multi-atom ligand", () => {
    expect(() => parsePoseRmsdResponse({
      smiles: "CCO",
      n_atoms: 3,
      n_poses: 2,
      rmsd: [0, 2],
    }, "pose RMSD")).toThrow(/evaluation/);
  });
});
