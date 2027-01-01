import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { demoMdTextTarget } from "@/features/md/MDPage";
import { renderAtStage } from "./mdStageNav";

/**
 * MD-5 (the roadmap's row 41) — the real-trajectory upload lane of
 * the Molecular Dynamics workspace, as a component-level user flow
 * over the full MDPage mount:
 *
 *   the chip        — stage one carries the third source chip
 *                     ("Trajectory file (MD-5)") beside the seeded
 *                     demo and the inline stack; selecting it reveals
 *                     the topology + trajectory file inputs and the
 *                     honest-degrade note (the OPTIONAL MDAnalysis
 *                     wheel, the 64 MiB cap, the 415 whitelist, the
 *                     pip hint instead of a silent failure);
 *   the payload     — the Load & analyze button fires
 *                     `mdApi.loadTrajectory` with BOTH chosen File
 *                     objects (the multipart pair the route's
 *                     file-pair rule expects) and renders the
 *                     session-trajectory meta line (the mdtraj- id +
 *                     the frame/atom counts the hbond / PLIF / CV
 *                     lanes re-analyze);
 *   the honest 422  — the wheel-absent refusal surfaces verbatim
 *                     through the stage-one banner.
 *
 * Services are mocked at the network boundary only (the
 * HbondTimelineCard convention); the page component, its state
 * machine, and the DOM are the real ones.
 */

const mdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  loadTrajectory: vi.fn(),
}));

vi.mock("@/services/md/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/md/client")
  >();
  // the REAL parsers and bounds ride the page under test; only the
  // network boundary is faked
  return {
    ...actual,
    mdApi: {
      ...actual.mdApi,
      catalog: mdMocks.catalog,
      loadTrajectory: mdMocks.loadTrajectory,
    },
  };
});

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

const samplesMocks = vi.hoisted(() => ({ list: vi.fn(), load: vi.fn() }));
vi.mock("@/services/samples/client", () => ({
  samplesApi: { list: samplesMocks.list, load: samplesMocks.load },
}));

/** The load answer, as the route shapes it (crambin's own counts). */
const LOAD_ANSWER = {
  trajectory_id: "mdtraj-1a2b3c4d5e6f",
  meta: {
    topology: "1crn.pdb",
    trajectory: null,
    n_frames: 1,
    n_atoms: 327,
  },
  mdanalysis: true,
  time_axis: null,
  source_artifacts: {},
  n_frames: 1,
  n_atoms: 327,
  rmsd: [0],
  rmsf: Array.from({ length: 327 }, () => 0.5),
  radius_of_gyration: [9.2],
  native_contact_fraction: [1],
  contact_map: {
    n_pairs: 53301,
    strong_pairs: 2669,
    strong_pair_fraction: 0.0501,
  },
  pca: {
    method: null,
    explained_variance_ratio: null,
    projections: null,
    note: "PCA needs at least two frames -- the uploaded file carries one",
  },
};

async function selectFileChip(user: ReturnType<typeof userEvent.setup>) {
  // wait for the page mount first (the catalog resolves async — the
  // HbondTimelineCard convention)
  await screen.findByRole("button", { name: "Seeded demo trajectory" });
  await user.click(screen.getByRole("button", { name: "Trajectory file (MD-5)" }));
}

beforeEach(() => {
  vi.clearAllMocks();
  mdMocks.catalog.mockResolvedValue({
    groups: [
      {
        group: "metrics",
        routes: ["/synthetic", "/analyze"],
        backend: "pharmaml.md.metrics",
      },
    ],
  });
  samplesMocks.list.mockResolvedValue({ samples: [] });
});

describe("MDPage — demo file routing", () => {
  function demoSample(sampleId: string, filename: string, fileType: string) {
    return {
      sample_id: sampleId,
      title: sampleId,
      filename,
      kind: "text_file" as const,
      file_type: fileType,
      series_columns: null,
      library_columns: null,
      description: "demo",
      scientific_context: "synthetic demo",
      workflows: ["molecular-dynamics"],
      target: null,
      task: null,
      size_bytes: 100,
      sha256: "a".repeat(64),
      available: true,
      cleanup: "nothing registered",
    };
  }

  it("classifies MD demo samples without misrouting other PDBs", () => {
    expect(demoMdTextTarget({ sample_id: "md-demo-topology", file_type: "pdb" })).toBe("topology");
    expect(demoMdTextTarget({ sample_id: "md-demo-trajectory", file_type: "pdb" })).toBe("trajectory");
    expect(demoMdTextTarget({ sample_id: "md-demo-colvar", file_type: "xvg" })).toBe("xvg");
    expect(demoMdTextTarget({ sample_id: "lysozyme-receptor-clean", file_type: "pdb" })).toBe("copy");
  });

  it("loads the MD demo trajectory into the real-file lane", async () => {
    const sample = demoSample("md-demo-trajectory", "md_demo_trajectory.pdb", "pdb");
    samplesMocks.list.mockResolvedValue({ samples: [sample] });
    samplesMocks.load.mockResolvedValue({
      mode: "sync",
      kind: "text_file",
      sample_id: sample.sample_id,
      filename: sample.filename,
      file_type: "pdb",
      size_bytes: 100,
      sha256: sample.sha256,
      content: "MODEL        1\nENDMDL\nEND\n",
      n_lines: 3,
      truncated: false,
    });
    mdMocks.loadTrajectory.mockResolvedValue(LOAD_ANSWER);
    const user = userEvent.setup();
    await renderAtStage();
    await user.click(await screen.findByRole("button", { name: "Load demo" }));
    await user.click(screen.getByRole("button", { name: "Confirm load" }));
    await screen.findByText(/delivered .* of pdb content/i);
    await user.click(
      screen.getByRole("button", { name: /\d+ · Load Topology\/Trajectory$/ }),
    );
    await user.click(screen.getByRole("button", { name: /Load and analyze/ }));
    await screen.findByText(/session trajectory mdtraj-1a2b3c4d5e6f/);
    const options = mdMocks.loadTrajectory.mock.calls[0]![0]!;
    expect(options.trajectory?.name).toBe("md_demo_trajectory.pdb");
    expect(options.topology).toBeNull();
  });
});

describe("MDPage — the MD-5 trajectory file lane", () => {
  it("carries the file chip, the honest-degrade note, and fires the multipart pair", async () => {
    const user = userEvent.setup();
    mdMocks.loadTrajectory.mockResolvedValue(LOAD_ANSWER);
    await renderAtStage("Load Topology/Trajectory");

    await selectFileChip(user);
    // the honest-degrade note states the lane's own contract
    expect(
      screen.getByText(/POST \/api\/v1\/md\/load \(MD-5\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/without the wheel the lane answers/i),
    ).toBeInTheDocument();

    const topologyInput = screen.getByLabelText(
      "the trajectory topology file",
    ) as HTMLInputElement;
    const trajectoryInput = screen.getByLabelText(
      "the trajectory coordinate file",
    ) as HTMLInputElement;
    const pdb = new File(["ATOM      1  N   MET A   1"], "1crn.pdb", {
      type: "chemical/x-pdb",
    });
    const xtc = new File([new Uint8Array([1, 2, 3])], "run.xtc", {
      type: "application/octet-stream",
    });
    await user.upload(topologyInput, pdb);
    await user.upload(trajectoryInput, xtc);
    expect(topologyInput.files?.[0]).toBe(pdb);
    expect(trajectoryInput.files?.[0]).toBe(xtc);

    await user.click(screen.getByRole("button", { name: /Load and analyze/ }));
    await screen.findByText(/session trajectory mdtraj-1a2b3c4d5e6f/);
    expect(mdMocks.loadTrajectory).toHaveBeenCalledTimes(1);
    const options = mdMocks.loadTrajectory.mock.calls[0]![0]!;
    expect(options.topology).toBe(pdb);
    expect(options.trajectory).toBe(xtc);
    // the meta line carries the frame/atom counts the other lanes ride
    expect(screen.getByText(/1 frame\(s\) · 327 atoms/)).toBeInTheDocument();
  });

  it("refuses the no-file click locally and surfaces the honest 422 verbatim", async () => {
    const user = userEvent.setup();
    await renderAtStage("Load Topology/Trajectory");

    await selectFileChip(user);
    // the pre-flight: no file chosen — the click never fires the request
    await user.click(screen.getByRole("button", { name: /Load and analyze/ }));
    expect(mdMocks.loadTrajectory).not.toHaveBeenCalled();
    expect(
      screen.getByText(/choose a trajectory file first/i),
    ).toBeInTheDocument();

    // the wheel-absent refusal rides the same banner, verbatim
    mdMocks.loadTrajectory.mockRejectedValue(
      new Error(
        "MDAnalysis is required to read real trajectory files (.xtc / .dcd / " +
          "multi-model .pdb) but is not installed — install the optional " +
          "wheel with `pip install MDAnalysis`",
      ),
    );
    const topologyInput = screen.getByLabelText(
      "the trajectory topology file",
    ) as HTMLInputElement;
    await user.upload(
      topologyInput,
      new File(["ATOM"], "protein.pdb", { type: "chemical/x-pdb" }),
    );
    await user.click(screen.getByRole("button", { name: /Load and analyze/ }));
    const banner = await screen.findByText(/MDAnalysis is required/);
    expect(banner).toBeInTheDocument();
    expect(screen.getByText(/pip install MDAnalysis/)).toBeInTheDocument();
    expect(mdMocks.loadTrajectory).toHaveBeenCalledTimes(1);
  });
});
