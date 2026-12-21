import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./mdStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { en, fa, fmt, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r549 — the thirty-rounds firing continuing) — the
 * Molecular Dynamics page-body's Load Topology/Trajectory stage lane
 * rides the live locale through the ``mdLoadTopology`` branch: the
 * trajectory-source card (its title and its three-route description),
 * the three source chips (the seeded demo, the inline coordinate
 * stack, the MD-5 trajectory file), the synthetic lane's five
 * generator fields (the four SuggestedValueInput labels with their
 * explanations, the seed paste with its machine range, and the
 * flexible-residues selection with its "e.g." placeholder), the MD-5
 * file lane (its honest-degrade note, the topology/trajectory file
 * pair with their span labels and aria labels, the Load-and-analyze
 * button with its busy label, and the three-slot session-trajectory
 * template), the inline lane (the coordinate-stack textarea
 * placeholder and the masses paste label), the `.xvg` series lane
 * with its moving-average window, the Load & validate button, the
 * Load samples button, and the loaded-template prefix — while every
 * VALUE stays machine: the topology/trajectory formats (.pdb / .gro /
 * .psf / .tpr / .xtc / .dcd / .trr), the QC vocabulary (the seed
 * range, the engine's own suggestion numbers and defaults, the
 * sample pastes), the backend's own route paths (POST
 * /api/v1/md/synthetic, /analyze, /xvg, /api/v1/md/load, and the
 * /api/v1/system/diagnostics probe) and request keys (the multipart
 * topology/trajectory pair, the session trajectory_id with its
 * frame/atom counts), the loaded shape compositions, and the page's
 * own handler verdicts — so only the chrome localizes.
 *
 * The English values are the pre-flight literals byte-identical (the
 * frozen anchors — the JSX entities normalized to the rendered
 * characters); the Persian is a real translation under the flight-1
 * rules (`.xvg`, MD-5, .pdb / .gro / .psf / .tpr, .xtc / .dcd /
 * .trr, MDAnalysis, 64 MiB, 415, 422, hbond / PLIF / CV, x y z,
 * x/y/z, N, CA, C, Å, rad stay Latin inside the Persian prose). The
 * stage's interactions are the source-lane drives themselves: the
 * three chips swap the bodies, the Load & validate button pins the
 * machine shape compositions, the Load samples button restores the
 * machine pastes, and the file lane's multipart drive pins the
 * request payload with its busy label. Services are mocked at the
 * network boundary only; the page, its state machine, the runtime
 * parsers, and the DOM are the real ones.
 */

const mdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  loadTrajectory: vi.fn(),
}));

vi.mock("@/services/md/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/md/client")>();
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

const samplesMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/samples/client", () => ({
  samplesApi: { list: samplesMocks.list },
}));

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { status: vi.fn(), cancel: vi.fn(), list: vi.fn(), result: vi.fn() },
}));

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" aria-label={props.ariaLabel} />
  ),
}));

/** The load answer, as the route shapes it (a two-frame crambin-like
 *  pair — the meta block the session line reads plus the bundle keys
 *  the page's later stages type; this twin never leaves stage one). */
const LOAD_ANSWER = {
  trajectory_id: "mdtraj-1a2b3c4d5e6f",
  meta: {
    topology: "1crn.pdb",
    trajectory: "run.xtc",
    n_frames: 2,
    n_atoms: 327,
  },
  mdanalysis: true,
  time_axis: null,
  source_artifacts: {},
  n_frames: 2,
  n_atoms: 327,
  rmsd: [0, 0.12],
  rmsf: Array.from({ length: 327 }, () => 0.5),
  radius_of_gyration: [9.2, 9.3],
  native_contact_fraction: [1, 0.95],
  contact_map: {
    n_pairs: 53301,
    strong_pairs: 2669,
    strong_pair_fraction: 0.0501,
  },
  pca: {
    method: null,
    explained_variance_ratio: null,
    projections: null,
    note: null,
  },
};

beforeEach(() => {
  vi.clearAllMocks();
  samplesMocks.list.mockResolvedValue({ samples: [] });
  mdMocks.catalog.mockResolvedValue({
    groups: [
      {
        group: "trajectory",
        routes: ["/synthetic", "/analyze"],
        backend: "pharmaml.md.trajectory + pharmaml.md.metrics",
      },
      {
        group: "interactions",
        routes: ["/hbond", "/plif"],
        backend: "pharmaml.md.hbond + pharmaml.md.plif",
      },
      {
        group: "collective-variables",
        routes: ["/cv"],
        backend: "pharmaml.md.cv",
      },
      { group: "xvg", routes: ["/xvg"], backend: "pharmaml.md.xvg" },
      { group: "enm", routes: ["/enm"], backend: "pharmaml.md.enm" },
      { group: "dimred", routes: ["/pca"], backend: "pharmaml.md.dimred" },
      { group: "study", routes: ["/study"], backend: "the md study job" },
    ],
  });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the Load Topology/Trajectory stage lane under the live locale (phase 6 r549)", () => {
  it("renders the stage chrome from the dictionary with the synthetic lane's machine defaults", async () => {
    await renderAtStage("Load Topology/Trajectory");

    // the card's chrome rides the dictionary (the English values are
    // the pre-flight literals verbatim — the description carries the
    // machine route paths inline)
    expect(screen.getByText(en.mdLoadTopology.title)).toBeInTheDocument();
    expect(screen.getByText(en.mdLoadTopology.description)).toBeInTheDocument();
    // the three source chips ride the dictionary
    for (const label of [
      en.mdLoadTopology.sourceSyntheticLabel,
      en.mdLoadTopology.sourceInlineLabel,
      en.mdLoadTopology.sourceFileLabel,
    ]) {
      expect(screen.getByRole("button", { name: label })).toBeInTheDocument();
    }
    // the synthetic lane (the page's default source): the four
    // SuggestedValueInput labels with their explanations, the seed
    // paste label, and the flexible-residues selection
    expect(screen.getByText(en.mdLoadTopology.framesLabel)).toBeInTheDocument();
    // (the SuggestedValueInput appends the range/default suffix to the
    // explanation <p>, so the needle rides the distinctive prefix —
    // the MLSplitCV twin's regex convention)
    expect(
      screen.getByText(/Conformers the seeded generator emits/),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mdLoadTopology.residuesLabel)).toBeInTheDocument();
    expect(
      screen.getByText(/Chain length of the synthetic helix/),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mdLoadTopology.noiseLabel)).toBeInTheDocument();
    expect(
      screen.getByText(/Per-atom Gaussian positional noise/),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mdLoadTopology.driftLabel)).toBeInTheDocument();
    expect(
      screen.getByText(/Rigid-body rotation about z accumulated per frame/),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mdLoadTopology.seedLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mdLoadTopology.flexibleLabel)).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(en.mdLoadTopology.flexiblePlaceholder),
    ).toBeInTheDocument();
    // the `.xvg` series lane rides the dictionary
    expect(screen.getByText(en.mdLoadTopology.xvgLaneTitle)).toBeInTheDocument();
    expect(screen.getByText(en.mdLoadTopology.windowLabel)).toBeInTheDocument();
    expect(
      screen.getByText(/Centered moving average over the pasted series/),
    ).toBeInTheDocument();
    // the two stage-level buttons ride the dictionary
    expect(
      screen.getByRole("button", { name: en.mdLoadTopology.loadValidateButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mdLoadTopology.loadSamplesButton }),
    ).toBeInTheDocument();

    // every VALUE stays machine: the engine's own generator defaults
    // pre-fill the fields (the (?!:) lookahead keeps each field's own
    // label, never the suggested-values chevron's aria-label)
    expect(screen.getByLabelText(/^Frames(?!:)/)).toHaveValue("80");
    expect(screen.getByLabelText(/^Residues(?!:)/)).toHaveValue("12");
    expect(screen.getByLabelText(/^Thermal noise(?!:)/)).toHaveValue("0.25");
    expect(screen.getByLabelText(/^Rotational drift(?!:)/)).toHaveValue("0.05");
    expect(screen.getByLabelText(en.mdLoadTopology.seedLabel)).toHaveValue("7");
    expect(
      screen.getByLabelText(/^Moving-average window(?!:)/),
    ).toHaveValue("3");
    // the seed range rides the machine label verbatim
    expect(en.mdLoadTopology.seedLabel).toBe("seed (0…2³¹−1)");
    // the xvg textarea carries the machine GROMACS sample placeholder
    // (the attribute-level pin — the exact multi-line contract)
    const xvg = screen.getByPlaceholderText(/# GROMACS/);
    expect(xvg).toHaveAttribute(
      "placeholder",
      '# GROMACS\n@ s0 legend "RMSD"\n0.0 0.05\n…',
    );
    // the file lane never rendered (the synthetic chip is the default)
    expect(screen.queryByText(en.mdLoadTopology.fileNote)).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.mdLoadTopology.topologyFileAria),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByPlaceholderText(/blank line = next frame/),
    ).not.toBeInTheDocument();
    // nothing loaded yet — the loaded prefix never mounted
    expect(screen.queryByText(/^loaded: /)).not.toBeInTheDocument();
  });

  it("the source chips swap the lanes: the inline stack and the MD-5 file lane ride the dictionary", async () => {
    await renderAtStage("Load Topology/Trajectory");

    // the inline chip: the coordinate-stack textarea with its
    // dictionary placeholder, and the masses paste with its machine
    // example placeholder
    await userEvent.click(
      screen.getByRole("button", { name: en.mdLoadTopology.sourceInlineLabel }),
    );
    const coords = screen.getByPlaceholderText(/blank line = next frame/);
    expect(coords).toHaveAttribute(
      "placeholder",
      en.mdLoadTopology.coordsPlaceholder,
    );
    expect(screen.getByText(en.mdLoadTopology.massesLabel)).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mdLoadTopology.massesLabel),
    ).toHaveAttribute("placeholder", "12.0 12.0 14.0 14.0 …");
    // the synthetic lane's generator fields left the stage
    expect(screen.queryByLabelText(/^Frames(?!:)/)).not.toBeInTheDocument();

    // the file chip: the honest-degrade note rides the dictionary
    // (the machine route paths and formats ride inside it)
    await userEvent.click(
      screen.getByRole("button", { name: en.mdLoadTopology.sourceFileLabel }),
    );
    expect(screen.getByText(en.mdLoadTopology.fileNote)).toBeInTheDocument();
    // the two file inputs: span labels + aria labels from the
    // dictionary, the accept whitelists machine
    expect(screen.getByText(en.mdLoadTopology.topologyFileLabel)).toBeInTheDocument();
    const topologyInput = screen.getByLabelText(
      en.mdLoadTopology.topologyFileAria,
    );
    expect(topologyInput).toHaveAttribute("accept", ".pdb,.gro,.psf,.tpr");
    expect(
      screen.getByText(en.mdLoadTopology.trajectoryFileLabel),
    ).toBeInTheDocument();
    const trajectoryInput = screen.getByLabelText(
      en.mdLoadTopology.trajectoryFileAria,
    );
    expect(trajectoryInput).toHaveAttribute("accept", ".xtc,.dcd,.trr,.pdb");
    // the Load-and-analyze button rides the dictionary; the inline
    // textarea left with its lane
    expect(
      screen.getByRole("button", { name: en.mdLoadTopology.uploadButton }),
    ).toBeInTheDocument();
    expect(
      screen.queryByPlaceholderText(/blank line = next frame/),
    ).not.toBeInTheDocument();
  });

  it("drives Load & validate on both lanes: the loaded template carries the machine shape compositions", async () => {
    await renderAtStage("Load Topology/Trajectory");

    // the seeded demo lane (the page's default source): the machine
    // shape the generator's own defaults compose
    await userEvent.click(
      screen.getByRole("button", { name: en.mdLoadTopology.loadValidateButton }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(
          fmt(
            en.mdLoadTopology.loadedTemplate,
            "the seeded demo trajectory — 80 frames over 12 residues (flexible: none)",
          ),
        ),
      ).toBeInTheDocument();
    });

    // the inline lane: the page's own editable sample (three frames
    // of four atoms, one x/y/z triple per line)
    await userEvent.click(
      screen.getByRole("button", { name: en.mdLoadTopology.sourceInlineLabel }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.mdLoadTopology.loadValidateButton }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(
          fmt(en.mdLoadTopology.loadedTemplate, "3 frames × 4 atoms × 3 coordinates"),
        ),
      ).toBeInTheDocument();
    });
    // the honest error banner never fired — both lanes validated
    expect(
      screen.queryByText(/choose a trajectory file first/i),
    ).not.toBeInTheDocument();
  });

  it("drives the Load samples button: the machine sample pastes return", async () => {
    await renderAtStage("Load Topology/Trajectory");

    await userEvent.click(
      screen.getByRole("button", { name: en.mdLoadTopology.sourceInlineLabel }),
    );
    // clear the pastes — the placeholder is the only content left
    const coords = screen.getByPlaceholderText(/blank line = next frame/);
    const xvg = screen.getByPlaceholderText(/# GROMACS/);
    await userEvent.clear(coords);
    await userEvent.clear(xvg);
    expect(coords).toHaveDisplayValue("");

    await userEvent.click(
      screen.getByRole("button", { name: en.mdLoadTopology.loadSamplesButton }),
    );
    // the machine coordinate paste returns verbatim (the r288
    // grammar: one x/y/z triple per line, blank lines between frames)
    expect(coords).toHaveDisplayValue(/^0\.0\s+0\.0\s+0\.0/);
    // the machine GROMACS sample returns on the same drive
    expect(xvg).toHaveDisplayValue(/# GROMACS 2026 — Backbone RMSD/);
  });

  it("drives the MD-5 file lane: the multipart request pins and the session template", async () => {
    mdMocks.loadTrajectory.mockResolvedValue(structuredClone(LOAD_ANSWER));
    await renderAtStage("Load Topology/Trajectory");

    await userEvent.click(
      screen.getByRole("button", { name: en.mdLoadTopology.sourceFileLabel }),
    );
    const topologyInput = screen.getByLabelText(
      en.mdLoadTopology.topologyFileAria,
    ) as HTMLInputElement;
    const trajectoryInput = screen.getByLabelText(
      en.mdLoadTopology.trajectoryFileAria,
    ) as HTMLInputElement;
    const pdb = new File(["ATOM      1  N   MET A   1"], "1crn.pdb", {
      type: "chemical/x-pdb",
    });
    const xtc = new File([new Uint8Array([1, 2, 3])], "run.xtc", {
      type: "application/octet-stream",
    });
    await userEvent.upload(topologyInput, pdb);
    await userEvent.upload(trajectoryInput, xtc);
    expect(topologyInput.files?.[0]).toBe(pdb);
    expect(trajectoryInput.files?.[0]).toBe(xtc);

    await userEvent.click(
      screen.getByRole("button", { name: en.mdLoadTopology.uploadButton }),
    );
    await waitFor(() => {
      expect(mdMocks.loadTrajectory).toHaveBeenCalledTimes(1);
    });
    // the request rides the backend's own multipart shape — BOTH
    // File objects (the route's own file-pair rule)
    const options = mdMocks.loadTrajectory.mock.calls[0]![0] as {
      topology: File | null;
      trajectory: File | null;
    };
    expect(options.topology).toBe(pdb);
    expect(options.trajectory).toBe(xtc);
    // the session template carries the machine trajectory id and the
    // frame/atom counts verbatim in its slots
    expect(
      await screen.findByText(
        fmtN(en.mdLoadTopology.uploadResultTemplate, [
          "mdtraj-1a2b3c4d5e6f",
          "2",
          "327",
        ]),
      ),
    ).toBeInTheDocument();
    // the machine provenance shape composes the loaded prefix too
    expect(
      screen.getByText(
        fmt(
          en.mdLoadTopology.loadedTemplate,
          "2 frame(s) x 327 atoms from 1crn.pdb + run.xtc",
        ),
      ),
    ).toBeInTheDocument();
  });

  it("the no-file pre-flight refuses locally and the busy label rides the dictionary", async () => {
    await renderAtStage("Load Topology/Trajectory");

    await userEvent.click(
      screen.getByRole("button", { name: en.mdLoadTopology.sourceFileLabel }),
    );
    // the handler's own machine verdict — no request fired (the
    // page-local literal owns the message, it never rides the branch)
    await userEvent.click(
      screen.getByRole("button", { name: en.mdLoadTopology.uploadButton }),
    );
    expect(mdMocks.loadTrajectory).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        "choose a trajectory file first (a multi-model .pdb, or a topology + trajectory pair)",
      ),
    ).toBeInTheDocument();

    // the multipart drive hangs: the busy label rides the dictionary
    // and the button disables for the drive's length
    mdMocks.loadTrajectory.mockReturnValue(new Promise(() => {}));
    const topologyInput = screen.getByLabelText(
      en.mdLoadTopology.topologyFileAria,
    );
    await userEvent.upload(
      topologyInput,
      new File(["ATOM"], "protein.pdb", { type: "chemical/x-pdb" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.mdLoadTopology.uploadButton }),
    );
    expect(
      await screen.findByText(en.mdLoadTopology.uploadBusyLabel),
    ).toBeInTheDocument();
    expect(mdMocks.loadTrajectory).toHaveBeenCalledTimes(1);
    expect(
      screen.getByRole("button", { name: en.mdLoadTopology.uploadBusyLabel }),
    ).toBeDisabled();
  });

  it("switches to Persian at runtime: the chrome follows, the machine values stay", async () => {
    await renderAtStage("Load Topology/Trajectory");
    // the English chrome rendered first (the drive's precondition)
    expect(screen.getByText(en.mdLoadTopology.title)).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the card and the synthetic lane ride the Persian
    expect(screen.getByText(fa.mdLoadTopology.title)).toBeInTheDocument();
    expect(screen.getByText(fa.mdLoadTopology.description)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mdLoadTopology.sourceSyntheticLabel }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.mdLoadTopology.framesLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/همشکل‌هایی که مولدِ بذرگذاری‌شده برمی‌آورد/),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.mdLoadTopology.seedLabel)).toBeInTheDocument();
    expect(
      screen.getByText(fa.mdLoadTopology.xvgLaneTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mdLoadTopology.loadValidateButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mdLoadTopology.loadSamplesButton }),
    ).toBeInTheDocument();
    // the file lane rides the Persian: the honest-degrade note, the
    // file pair labels and aria labels, the accept whitelists machine
    await userEvent.click(
      screen.getByRole("button", { name: fa.mdLoadTopology.sourceFileLabel }),
    );
    expect(screen.getByText(fa.mdLoadTopology.fileNote)).toBeInTheDocument();
    expect(
      screen.getByText(fa.mdLoadTopology.topologyFileLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.mdLoadTopology.trajectoryFileLabel),
    ).toBeInTheDocument();
    const topologyInput = screen.getByLabelText(
      fa.mdLoadTopology.topologyFileAria,
    );
    expect(topologyInput).toHaveAttribute("accept", ".pdb,.gro,.psf,.tpr");
    expect(
      screen.getByLabelText(fa.mdLoadTopology.trajectoryFileAria),
    ).toHaveAttribute("accept", ".xtc,.dcd,.trr,.pdb");
    expect(
      screen.getByRole("button", { name: fa.mdLoadTopology.uploadButton }),
    ).toBeInTheDocument();

    // back on the synthetic lane, every VALUE stays machine: the
    // engine's own generator defaults and the seed paste
    await userEvent.click(
      screen.getByRole("button", { name: fa.mdLoadTopology.sourceSyntheticLabel }),
    );
    expect(screen.getByLabelText(fa.mdLoadTopology.framesLabel)).toHaveValue("80");
    expect(screen.getByLabelText(fa.mdLoadTopology.residuesLabel)).toHaveValue(
      "12",
    );
    // the unit-carrying labels match by prefix (the accessible name
    // carries the machine unit span; the (?!:) lookahead keeps each
    // field's own label, never the suggested-values chevron)
    expect(
      screen.getByLabelText(new RegExp(`^${fa.mdLoadTopology.noiseLabel}(?!:)`)),
    ).toHaveValue("0.25");
    expect(
      screen.getByLabelText(new RegExp(`^${fa.mdLoadTopology.driftLabel}(?!:)`)),
    ).toHaveValue("0.05");
    expect(screen.getByLabelText(fa.mdLoadTopology.seedLabel)).toHaveValue("7");
    expect(screen.getByLabelText(fa.mdLoadTopology.windowLabel)).toHaveValue("3");
    // the machine GROMACS sample paste still fills the xvg textarea
    expect(
      screen.getByPlaceholderText(/# GROMACS/),
    ).toHaveDisplayValue(/# GROMACS 2026 — Backbone RMSD/);
    // the English chrome is gone
    expect(screen.queryByText(en.mdLoadTopology.title)).not.toBeInTheDocument();
    expect(screen.queryByText(en.mdLoadTopology.framesLabel)).not.toBeInTheDocument();
    expect(screen.queryByText(en.mdLoadTopology.fileNote)).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the lane in Persian from the start: the stage chrome renders the Persian", async () => {
    await renderAtStage();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the stage rail rides the live stage vocabulary — navigate the
    // way a user does, by the Persian nav button
    await gotoStage(
      fa.stageVocabulary["molecular-dynamics"]["load-topology-trajectory"].label,
    );

    // the stage chrome renders the Persian from the start
    expect(await screen.findByText(fa.mdLoadTopology.title)).toBeInTheDocument();
    expect(screen.getByText(fa.mdLoadTopology.description)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mdLoadTopology.sourceSyntheticLabel }),
    ).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(screen.queryByText(en.mdLoadTopology.title)).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.mdLoadTopology.description),
    ).not.toBeInTheDocument();
  });
});

describe("the r549 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.mdLoadTopology).sort()).toEqual(
      Object.keys(en.mdLoadTopology).sort(),
    );
    expect(Object.keys(en.mdLoadTopology)).toHaveLength(35);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim, the JSX entities
    // normalized to the rendered characters)
    expect(en.mdLoadTopology.title).toBe("Trajectory source");
    expect(en.mdLoadTopology.description).toBe(
      "One trajectory source feeds every analysis lane below — pick the seeded demo to explore, an inline stack or `.xvg` paste for exact control, or a real trajectory file (MD-5). POST /api/v1/md/synthetic reads the seeded demo trajectory; POST /api/v1/md/analyze reads the inline `frames x atoms x 3` stack (one x/y/z triple per line, a blank line between frames); POST /api/v1/md/xvg reads the pasted `.xvg` text — the backend's own parsers stay the authority.",
    );
    expect(en.mdLoadTopology.sourceSyntheticLabel).toBe(
      "Seeded demo trajectory",
    );
    expect(en.mdLoadTopology.sourceInlineLabel).toBe("Inline coordinate stack");
    expect(en.mdLoadTopology.sourceFileLabel).toBe("Trajectory file (MD-5)");
    expect(en.mdLoadTopology.seedLabel).toBe("seed (0…2³¹−1)");
    expect(en.mdLoadTopology.framesExplanation).toBe(
      "Conformers the seeded generator emits — an alpha-helix with a flexible loop, per-frame drift, thermal noise.",
    );
    expect(en.mdLoadTopology.flexibleLabel).toBe(
      "flexible residues (optional, comma/space separated)",
    );
    expect(en.mdLoadTopology.flexiblePlaceholder).toBe("e.g. 4, 5, 6");
    expect(en.mdLoadTopology.fileNote).toBe(
      "POST /api/v1/md/load (MD-5): a multi-model .pdb alone, or an .xtc / .dcd / .trr WITH its topology file (.pdb / .gro / .psf / .tpr) — decoded server-side by the OPTIONAL MDAnalysis wheel (the datasets lane's own 64 MiB cap and the 415 whitelist rule). Without the wheel the lane answers the honest 422 with the pip hint — never a silent failure; the probe rides /api/v1/system/diagnostics.",
    );
    expect(en.mdLoadTopology.topologyFileAria).toBe(
      "the trajectory topology file",
    );
    expect(en.mdLoadTopology.trajectoryFileLabel).toBe(
      "trajectory file (optional for a multi-model .pdb)",
    );
    expect(en.mdLoadTopology.trajectoryFileAria).toBe(
      "the trajectory coordinate file",
    );
    expect(en.mdLoadTopology.uploadButton).toBe("Load and analyze");
    expect(en.mdLoadTopology.uploadBusyLabel).toBe("loading…");
    expect(en.mdLoadTopology.uploadResultTemplate).toBe(
      "session trajectory {0} · {1} frame(s) · {2} atoms — the hbond / PLIF / CV lanes re-analyze it via the file source (stage four)",
    );
    expect(en.mdLoadTopology.coordsPlaceholder).toBe(
      "x y z\nx y z\n\n(blank line = next frame)",
    );
    expect(en.mdLoadTopology.massesLabel).toBe(
      "masses (optional, one per atom, space/comma separated)",
    );
    expect(en.mdLoadTopology.xvgLaneTitle).toBe(
      "The `.xvg` series lane (stages four and six both read it)",
    );
    expect(en.mdLoadTopology.windowExplanation).toBe(
      "Centered moving average over the pasted series (the engine's own smoother); window 1 keeps the raw values.",
    );
    expect(en.mdLoadTopology.loadValidateButton).toBe("Load & validate");
    expect(en.mdLoadTopology.loadSamplesButton).toBe("Load samples");
    expect(en.mdLoadTopology.loadedTemplate).toBe("loaded: {0}");

    // the Latin machine tokens stay Latin inside the LIVE Persian prose
    for (const token of [
      "POST /api/v1/md/synthetic",
      "POST /api/v1/md/analyze",
      "POST /api/v1/md/xvg",
      "`frames x atoms x 3`",
      "x/y/z",
      "`.xvg`",
      "MD-5",
    ]) {
      expect(fa.mdLoadTopology.description).toContain(token);
    }
    for (const token of [
      "POST /api/v1/md/load",
      "MD-5",
      ".pdb",
      ".xtc / .dcd / .trr",
      ".pdb / .gro / .psf / .tpr",
      "MDAnalysis",
      "64 MiB",
      "415",
      "422",
      "pip",
      "/api/v1/system/diagnostics",
    ]) {
      expect(fa.mdLoadTopology.fileNote).toContain(token);
    }
    expect(fa.mdLoadTopology.seedLabel).toContain("0…2³¹−1");
    expect(fa.mdLoadTopology.sourceFileLabel).toContain("MD-5");
    expect(fa.mdLoadTopology.residuesExplanation).toContain("N, CA, C");
    expect(fa.mdLoadTopology.noiseExplanation).toContain("Å");
    expect(fa.mdLoadTopology.driftExplanation).toContain("z");
    expect(fa.mdLoadTopology.flexiblePlaceholder).toContain("4, 5, 6");
    expect(fa.mdLoadTopology.uploadResultTemplate).toContain("hbond / PLIF / CV");
    expect(fa.mdLoadTopology.xvgLaneTitle).toContain("`.xvg`");
    expect(fa.mdLoadTopology.coordsPlaceholder).toContain("x y z");
    expect(fa.mdLoadTopology.topologyFileAria).toContain("مسیر");
    expect(fa.mdLoadTopology.trajectoryFileLabel).toContain(".pdb");

    // every multi-slot template carries every positional placeholder in
    // BOTH locales (the Persian reorders freely around them)
    for (const [key, slots] of [
      ["uploadResultTemplate", 3],
      ["loadedTemplate", 1],
    ] as const) {
      for (let slot = 0; slot < slots; slot += 1) {
        expect(en.mdLoadTopology[key]).toContain(`{${slot}}`);
        expect(fa.mdLoadTopology[key]).toContain(`{${slot}}`);
      }
    }

    // the Persian is real Persian (every value carries Arabic-script
    // characters)
    for (const key of Object.keys(fa.mdLoadTopology)) {
      expect(
        fa.mdLoadTopology[key as keyof typeof fa.mdLoadTopology],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.mdLoadTopology.uploadBusyLabel).toBe("در حالِ بارگیری…");
  });
});
