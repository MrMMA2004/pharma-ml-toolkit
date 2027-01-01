import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./mdStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r548 — the thirty-rounds firing continuing) — the
 * Molecular Dynamics page-body's Select Analysis stage lane rides the
 * live locale through the ``mdSelectAnalysis`` branch: the analysis
 * catalog card (its title, its GET /api/v1/md/catalog description, the
 * loading state, and the eight analysis-selection buttons), the
 * enm/pca/study configuration bodies (the SuggestedValueInput labels
 * with their explanations, the ENM coordinate paste placeholder, the
 * study title label and the job/sync mode pair), the MD-1 H-bond /
 * salt-bridge selections card (its description, the two timeline
 * checkboxes, the four typed-selection labels with their aria labels
 * and placeholders, the three cutoff fields, the demo-fixture note and
 * the unchecked-verdict note), the MD-2 PLIF card, the MD-3 CV
 * declarations card (its code-token-split description, the plumed/
 * structured mode pair, the two textareas), and the MD-4
 * structure-selections card (its code-token-split description, the
 * include checkboxes, the group/bins fields, the dihedral-quadruples
 * paste, and the normalization note) — while every VALUE stays
 * machine: the analysis names (trajectory-metrics, xvg-stats, enm,
 * pca, hbond, plif, cv, study), the trajectory vocabulary (the
 * donor:hydrogen / index:TYPE / charged-atom selections, the cutoff
 * numbers, the sample coordinate paste), the backend's own route
 * paths (GET /api/v1/md/catalog, POST /api/v1/md/hbond, /plif, /cv,
 * /analyze) and request keys (include, rdf, dihedrals,
 * radial_distribution_function, md/cv, plumed.dat), the catalog's own
 * group/routes/backend rows, the JSON spec example, and the backend
 * error strings — so only the chrome localizes.
 *
 * The English values are the pre-flight literals byte-identical (the
 * frozen anchors — the JSX entities normalized to the rendered
 * characters; the two code-interleaved descriptions split around their
 * machine <code> tokens with each segment's own leading/trailing
 * spaces); the Persian is a real translation under the flight-1 rules
 * (RMSD/RMSF/Rg/Q/PCA, `.xvg`, ANM, H-bond, salt-bridge, PLIF,
 * PLUMED, CV, gmx hbond, donor:hydrogen, index:TYPE, HBD/HBA/HYD/
 * POS/NEG/PI, g(r), r_max, Cα, kT/γ, Å, MD-1/2/3/4 stay Latin inside
 * the Persian prose). The stage's interactions are the selection
 * drives themselves: the analysis-key buttons swap the configuration
 * bodies, the two CV mode buttons swap the textareas, the include
 * checkboxes enable the MD-4 fields, the demo-fixture buttons fill
 * the machine selections, and the Execute stage's requests pin the
 * machine payloads this stage configured. Services are mocked at the
 * network boundary only; the page, its state machine, the runtime
 * parsers, and the DOM are the real ones.
 */

const mdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  analyze: vi.fn(),
  hbond: vi.fn(),
  plif: vi.fn(),
  cv: vi.fn(),
  enm: vi.fn(),
  pca: vi.fn(),
  xvg: vi.fn(),
  study: vi.fn(),
}));

vi.mock("@/services/md/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/md/client")>();
  return {
    ...actual,
    mdApi: {
      ...actual.mdApi,
      catalog: mdMocks.catalog,
      analyze: mdMocks.analyze,
      hbond: mdMocks.hbond,
      plif: mdMocks.plif,
      cv: mdMocks.cv,
      enm: mdMocks.enm,
      pca: mdMocks.pca,
      xvg: mdMocks.xvg,
      study: mdMocks.study,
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

/** The analyze route's inline-lane metric bundle (the r547 twin's own
 *  shape — enough for the promise to resolve and the page to store the
 *  view; the Inspect stage never renders in this twin's drives). */
const METRIC_BUNDLE = {
  source: "inline",
  n_frames: 6,
  n_atoms: 8,
  rmsd: [0, 1, 2, 3, 2, 1],
  rmsf: [0.1, 0.2, 0.3, 0.2, 0.1, 0.2, 0.3, 0.1],
  radius_of_gyration: [1, 1.1, 1.2, 1.2, 1.1, 1.0],
  native_contact_fraction: [1, 0.9, 0.8, 0.8, 0.9, 1],
  contact_map: { n_pairs: 28, strong_pairs: 7, strong_pair_fraction: 0.25 },
  pca: {
    method: "pca",
    explained_variance_ratio: [0.6, 0.25],
    projections: [
      [0, 0], [1, 1], [2, 0.5], [3, 0.2], [2, 0.1], [1, 0],
    ],
  },
};

/** The MD-1 fixture's verdict, as the route answers it (the same
 *  fail-first shape the r547 twin drove). */
const HBOND_ANSWER = {
  source: "inline",
  n_frames: 6,
  n_atoms: 8,
  distance_cutoff: 3.5,
  angle_cutoff: 130.0,
  salt_bridge_cutoff: 4.0,
  hbond: {
    timeline: [2.0, 2.0, 2.0, 1.0, 1.0, 1.0],
    mean: 1.5,
    min: 1.0,
    max: 2.0,
  },
  pairs: [
    { donor: 0, acceptor: 2, frames: 6, occupancy: 1.0 },
    { donor: 3, acceptor: 5, frames: 3, occupancy: 0.5 },
  ],
  salt_bridges: { timeline: [1.0, 1.0, 1.0, 1.0, 1.0, 1.0], mean: 1.0 },
};

/** The ENM route's answer (ten atoms, the paste lane's own sample). */
const ENM_ANSWER = {
  n_atoms: 10,
  cutoff: 13,
  gamma: 1,
  fluctuations: [0.12, 0.15, 0.11, 0.4, 0.42, 0.4, 0.11, 0.14, 0.13, 0.16],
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

/** Load + validate the inline stack through the page's own stages
 *  (the inline source lane first — the page defaults to synthetic). */
async function loadInlineStack() {
  await userEvent.click(
    await screen.findByRole("button", {
      name: "Inline coordinate stack",
    }),
  );
  await userEvent.click(
    screen.getByRole("button", { name: /Load & validate/ }),
  );
  await waitFor(() => {
    expect(screen.getByText(/loaded: \d+ frames/)).toBeInTheDocument();
  });
}

describe("the Select Analysis stage lane under the live locale (phase 6 r548)", () => {
  it("renders the catalog card from the dictionary with the machine rows verbatim and the eight analysis buttons", async () => {
    await renderAtStage("Select Analysis");

    // the catalog card's chrome rides the dictionary (the English
    // values are the pre-flight literals verbatim)
    expect(en.mdSelectAnalysis.catalogTitle).toBe("Analysis catalog");
    expect(screen.getByText(en.mdSelectAnalysis.catalogTitle)).toBeInTheDocument();
    expect(
      screen.getByText(en.mdSelectAnalysis.catalogDescription),
    ).toBeInTheDocument();
    // the eight analysis-selection buttons ride the dictionary while
    // their machine keys stay the page's own AnalysisKey union
    for (const label of [
      en.mdSelectAnalysis.analysisTrajectoryMetricsLabel,
      en.mdSelectAnalysis.analysisXvgStatsLabel,
      en.mdSelectAnalysis.analysisEnmLabel,
      en.mdSelectAnalysis.analysisPcaLabel,
      en.mdSelectAnalysis.analysisHbondLabel,
      en.mdSelectAnalysis.analysisPlifLabel,
      en.mdSelectAnalysis.analysisCvLabel,
      en.mdSelectAnalysis.analysisStudyLabel,
    ]) {
      expect(
        screen.getByRole("button", { name: label }),
      ).toBeInTheDocument();
    }
    // the machine catalog rides verbatim: the backend's own column
    // names and the route's own group rows
    const table = screen.getByRole("table");
    for (const header of ["group", "routes", "backend"]) {
      expect(within(table).getByText(header, { exact: true })).toBeInTheDocument();
    }
    expect(within(table).getByText("trajectory")).toBeInTheDocument();
    expect(within(table).getByText("/synthetic, /analyze")).toBeInTheDocument();
    expect(
      within(table).getByText("pharmaml.md.trajectory + pharmaml.md.metrics"),
    ).toBeInTheDocument();
    expect(within(table).getByText("the md study job")).toBeInTheDocument();
    // the MD-4 structure card renders for the default trajectory-
    // metrics analysis key (both cards present at once)
    expect(
      screen.getByText(en.mdSelectAnalysis.structureCardTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mdSelectAnalysis.hbondCardTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mdSelectAnalysis.plifCardTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mdSelectAnalysis.cvCardTitle, {
        selector: "h3",
      }),
    ).toBeInTheDocument();
  });

  it("rides the loading state from the dictionary while the catalog promise is pending", async () => {
    mdMocks.catalog.mockReturnValue(new Promise(() => {}));
    await renderAtStage("Select Analysis");

    expect(
      await screen.findByText(en.mdSelectAnalysis.catalogLoading),
    ).toBeInTheDocument();
    // the machine table never rendered — the promise never landed
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("surfaces the backend's own error string verbatim when the catalog route fails", async () => {
    mdMocks.catalog.mockRejectedValue(
      new Error("the catalog route refused the GET"),
    );
    await renderAtStage("Select Analysis");

    // the machine error rides the banner verbatim, never localized
    expect(
      await screen.findByText("the catalog route refused the GET"),
    ).toBeInTheDocument();
    // the loading pointer stays up alongside it (catalog is null)
    expect(
      screen.getByText(en.mdSelectAnalysis.catalogLoading),
    ).toBeInTheDocument();
  });

  it("renders the H-bond / salt-bridge card from the dictionary with the machine selections and cutoffs verbatim", async () => {
    await renderAtStage("Select Analysis");

    // the card chrome rides the dictionary (the description carries
    // the machine route path and request vocabulary inline)
    expect(
      screen.getByText(en.mdSelectAnalysis.hbondCardDescription),
    ).toBeInTheDocument();
    // the timeline checkboxes: label + aria ride the dictionary
    expect(
      screen.getByLabelText(en.mdSelectAnalysis.hbondTimelineCheckAria),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mdSelectAnalysis.hbondTimelineCheckLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mdSelectAnalysis.saltTimelineCheckAria),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mdSelectAnalysis.saltTimelineCheckLabel),
    ).toBeInTheDocument();
    // the four typed-selection inputs: the hint labels, the aria
    // labels, and the "e.g." placeholders ride the dictionary; the
    // machine selection values ride the page's own defaults verbatim
    expect(
      screen.getByText(en.mdSelectAnalysis.hbondDonorsLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mdSelectAnalysis.hbondDonorsAria),
    ).toHaveValue("0:1, 3:4");
    expect(screen.getByLabelText(en.mdSelectAnalysis.hbondAcceptorsAria)).toHaveValue(
      "2, 5",
    );
    expect(screen.getByLabelText(en.mdSelectAnalysis.saltPositiveAria)).toHaveValue(
      "6",
    );
    expect(screen.getByLabelText(en.mdSelectAnalysis.saltNegativeAria)).toHaveValue(
      "7",
    );
    // the engine's own cutoffs pre-fill the three fields (the
    // (?!:) lookahead keeps the field's own label, never the
    // suggested-values chevron's aria-label)
    expect(
      screen.getByLabelText(/^H-bond distance cutoff(?!:)/),
    ).toHaveValue("3.5");
    expect(screen.getByLabelText(/^H-bond angle cutoff(?!:)/)).toHaveValue("130");
    expect(
      screen.getByLabelText(/^Salt-bridge distance cutoff(?!:)/),
    ).toHaveValue("4");
    // the demo note and the unchecked-verdict note ride the
    // dictionary (the machine timeline expectation rides inside)
    expect(screen.getByText(en.mdSelectAnalysis.hbondDemoNote)).toBeInTheDocument();
    expect(
      screen.getByText(en.mdSelectAnalysis.hbondUncheckedNote),
    ).toBeInTheDocument();
  });

  it("renders the PLIF and CV cards from the dictionary and the CV mode buttons swap the machine textareas", async () => {
    await renderAtStage("Select Analysis");

    // the PLIF card: description, both typed-selection labels, the
    // machine ProLIF defaults in the inputs
    expect(
      screen.getByText(en.mdSelectAnalysis.plifCardDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mdSelectAnalysis.plifLigandLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mdSelectAnalysis.plifLigandAria),
    ).toHaveValue("0:HBD, 1:PI, 2:POS, 3:HYD");
    expect(screen.getByLabelText(en.mdSelectAnalysis.plifProteinAria)).toHaveValue(
      "0:HBA, 1:PI, 2:NEG, 3:HYD",
    );
    expect(screen.getByText(en.mdSelectAnalysis.plifDemoNote)).toBeInTheDocument();
    expect(
      screen.getByText(en.mdSelectAnalysis.plifAnswerNote),
    ).toBeInTheDocument();
    // the CV card: the code-token-split description renders the
    // machine md/cv and plumed.dat tokens between its segments
    expect(
      screen.getByText(en.mdSelectAnalysis.cvDescriptionLead, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mdSelectAnalysis.cvDescriptionMid, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("md/cv", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("plumed.dat", { exact: true })).toBeInTheDocument();
    // the plumed textarea rides the dictionary aria + placeholder
    expect(
      screen.getByLabelText(en.mdSelectAnalysis.cvDefinitionsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(en.mdSelectAnalysis.cvDefinitionsPlaceholder),
    ).toBeInTheDocument();
    // the mode swap: the structured textarea carries the dictionary
    // aria with the MACHINE JSON example placeholder verbatim
    await userEvent.click(
      screen.getByRole("button", {
        name: en.mdSelectAnalysis.cvModeStructuredLabel,
      }),
    );
    const specs = screen.getByLabelText(en.mdSelectAnalysis.cvSpecsAria);
    expect(specs).toBeInTheDocument();
    // the machine JSON example placeholder rides verbatim (the
    // attribute-level pin — jest-dom carries no placeholder matcher)
    expect(specs).toHaveAttribute(
      "placeholder",
      '[{"name": "d", "action": "DISTANCE", "atoms": [0, 1]}]',
    );
    // and back: the plumed textarea returns
    await userEvent.click(
      screen.getByRole("button", {
        name: en.mdSelectAnalysis.cvModePlumedLabel,
      }),
    );
    expect(
      screen.getByLabelText(en.mdSelectAnalysis.cvDefinitionsAria),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(en.mdSelectAnalysis.cvSpecsAria)).not.toBeInTheDocument();
    expect(screen.getByText(en.mdSelectAnalysis.cvDemoNote)).toBeInTheDocument();
  });

  it("the analysis-key buttons swap the enm/pca/study configuration bodies from the dictionary", async () => {
    await renderAtStage("Select Analysis");

    // the ENM body: the coordinate paste placeholder, the two
    // SuggestedValueInput labels with the engine's own defaults
    await userEvent.click(
      screen.getByRole("button", {
        name: en.mdSelectAnalysis.analysisEnmLabel,
      }),
    );
    expect(
      screen.getByPlaceholderText(en.mdSelectAnalysis.enmCoordsPlaceholder),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/^Cutoff distance(?!:)/)).toHaveValue("13");
    expect(
      screen.getByLabelText(en.mdSelectAnalysis.enmGammaLabel),
    ).toHaveValue("1");
    // the structure selections card left with the enm key
    expect(
      screen.queryByText(en.mdSelectAnalysis.structureCardTitle),
    ).not.toBeInTheDocument();

    // the PCA body: the component count at the engine's own default
    await userEvent.click(
      screen.getByRole("button", {
        name: en.mdSelectAnalysis.analysisPcaLabel,
      }),
    );
    expect(
      screen.getByLabelText(en.mdSelectAnalysis.pcaComponentsLabel),
    ).toHaveValue("2");
    expect(
      screen.queryByPlaceholderText(en.mdSelectAnalysis.enmCoordsPlaceholder),
    ).not.toBeInTheDocument();

    // the study body: the title field with the machine default and
    // the job/sync mode pair from the dictionary
    await userEvent.click(
      screen.getByRole("button", {
        name: en.mdSelectAnalysis.analysisStudyLabel,
      }),
    );
    expect(
      screen.getByText(en.mdSelectAnalysis.studyTitleLabel),
    ).toBeInTheDocument();
    // the study title input carries the machine default verbatim
    expect(
      screen.getByLabelText(en.mdSelectAnalysis.studyTitleLabel),
    ).toHaveValue("MD study");
    expect(
      screen.getByRole("button", { name: en.mdSelectAnalysis.studyModeJobLabel }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: en.mdSelectAnalysis.studyModeSyncLabel,
      }),
    ).toBeInTheDocument();
    // the mode buttons are clickable lanes (the sync toggle drive)
    await userEvent.click(
      screen.getByRole("button", {
        name: en.mdSelectAnalysis.studyModeSyncLabel,
      }),
    );
    // the structure selections card returned with the study key
    expect(
      screen.getByText(en.mdSelectAnalysis.structureCardTitle),
    ).toBeInTheDocument();
  });

  it("drives the MD-4 include checkboxes: the group fields enable and the dihedral-quadruples paste appears", async () => {
    await renderAtStage("Select Analysis");

    // the code-token-split description renders the machine request
    // keys between its dictionary segments
    for (const token of ["include", "rdf", "radial_distribution_function"]) {
      expect(screen.getByText(token, { exact: true })).toBeInTheDocument();
    }
    // the checkboxes start unchecked: the group inputs disabled
    const rdfBox = screen.getByLabelText(en.mdSelectAnalysis.rdfIncludeCheckAria);
    expect(rdfBox).not.toBeChecked();
    await userEvent.click(rdfBox);
    const groupA = screen.getByLabelText(en.mdSelectAnalysis.rdfGroupAAria);
    const groupB = screen.getByLabelText(en.mdSelectAnalysis.rdfGroupBAria);
    expect(groupA).toBeEnabled();
    expect(groupB).toBeEnabled();
    expect(groupA).toHaveValue("0, 1, 2");
    expect(groupB).toHaveValue("3, 4, 5");
    // the three bins/r_max fields carry the engine's own defaults
    expect(screen.getByLabelText(/^g\(r\) r_max(?!:)/)).toHaveValue("10");
    expect(screen.getByLabelText(en.mdSelectAnalysis.rdfBinsLabel)).toHaveValue("50");
    // the dihedral lane: the quadruples paste appears with its
    // machine index example verbatim
    const dihedralBox = screen.getByLabelText(
      en.mdSelectAnalysis.dihedralsIncludeCheckAria,
    );
    await userEvent.click(dihedralBox);
    const quadruples = screen.getByLabelText(
      en.mdSelectAnalysis.dihedralQuadruplesAria,
    );
    expect(quadruples).toBeInTheDocument();
    expect(quadruples).toHaveAttribute("placeholder", "0, 1, 2, 3");
    expect(
      screen.getByText(en.mdSelectAnalysis.rdfNormalizationNote),
    ).toBeInTheDocument();
  });

  it("drives the MD-1 demo fixture: the machine selections fill, then the Execute request carries them", async () => {
    mdMocks.hbond.mockResolvedValue(structuredClone(HBOND_ANSWER));
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", {
        name: en.mdSelectAnalysis.hbondDemoButton,
      }),
    );
    // the fixture filled the lane's own machine selections verbatim
    expect(
      screen.getByLabelText(en.mdSelectAnalysis.hbondDonorsAria),
    ).toHaveValue("0:1, 3:4");
    expect(screen.getByLabelText(en.mdSelectAnalysis.hbondAcceptorsAria)).toHaveValue(
      "2, 5",
    );
    expect(screen.getByLabelText(en.mdSelectAnalysis.saltPositiveAria)).toHaveValue(
      "6",
    );
    expect(screen.getByLabelText(en.mdSelectAnalysis.saltNegativeAria)).toHaveValue(
      "7",
    );
    // the fixture switched the analysis key to hbond — the MD-4
    // structure card left the stage
    expect(
      screen.queryByText(en.mdSelectAnalysis.structureCardTitle),
    ).not.toBeInTheDocument();

    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );
    await waitFor(() => {
      expect(mdMocks.hbond).toHaveBeenCalledTimes(1);
    });
    // the request rides the backend's own hbond shape — the fixture's
    // interaction selections and the engine's own cutoffs
    const options = mdMocks.hbond.mock.calls[0]![0] as {
      donors: { donor: number; hydrogen: number }[];
      acceptors: number[];
      positive: number[] | null;
      negative: number[] | null;
      distanceCutoff: number;
      angleCutoff: number;
      saltBridgeCutoff: number;
    };
    expect(options.donors).toEqual([
      { donor: 0, hydrogen: 1 },
      { donor: 3, hydrogen: 4 },
    ]);
    expect(options.acceptors).toEqual([2, 5]);
    expect(options.positive).toEqual([6]);
    expect(options.negative).toEqual([7]);
    expect(options.distanceCutoff).toEqual(3.5);
    expect(options.angleCutoff).toEqual(130);
    expect(options.saltBridgeCutoff).toEqual(4);
  });

  it("drives the ENM configuration body: the Execute request carries the machine cutoff and gamma", async () => {
    mdMocks.enm.mockResolvedValue(structuredClone(ENM_ANSWER));
    await renderAtStage("Select Analysis");

    await userEvent.click(
      screen.getByRole("button", {
        name: en.mdSelectAnalysis.analysisEnmLabel,
      }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );
    await waitFor(() => {
      expect(mdMocks.enm).toHaveBeenCalledTimes(1);
    });
    // the request carries the paste lane's own ten-atom sample, the
    // engine's own cutoff and gamma defaults — machine verbatim
    const options = mdMocks.enm.mock.calls[0]![0] as {
      coords: readonly (readonly number[])[];
      cutoff: number;
      gamma: number;
    };
    expect(options.coords).toHaveLength(10);
    expect(options.coords[0]).toEqual([12.045, 1.209, 1.542]);
    expect(options.cutoff).toEqual(13);
    expect(options.gamma).toEqual(1);
  });

  it("drives the MD-4 includes: the Execute request carries the machine rdf/dihedrals selections", async () => {
    mdMocks.analyze.mockResolvedValue(structuredClone(METRIC_BUNDLE));
    await renderAtStage("Load Topology/Trajectory");

    await loadInlineStack();
    await gotoStage("Select Analysis");
    // both structure lanes on: the groups, bins, and quadruples the
    // page's own defaults carry
    await userEvent.click(
      screen.getByLabelText(en.mdSelectAnalysis.rdfIncludeCheckAria),
    );
    await userEvent.click(
      screen.getByLabelText(en.mdSelectAnalysis.dihedralsIncludeCheckAria),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );
    await waitFor(() => {
      expect(mdMocks.analyze).toHaveBeenCalledTimes(1);
    });
    // the request rides the backend's own include vocabulary — the
    // two lanes and every configured number machine-verbatim
    const options = mdMocks.analyze.mock.calls[0]![0] as {
      include: readonly string[];
      rdfA: readonly number[];
      rdfB: readonly number[];
      rdfRMax: number;
      rdfBins: number;
      dihedrals: readonly (readonly number[])[];
      dihedralBins: number;
    };
    expect(options.include).toEqual(["rdf", "dihedrals"]);
    expect(options.rdfA).toEqual([0, 1, 2]);
    expect(options.rdfB).toEqual([3, 4, 5]);
    expect(options.rdfRMax).toEqual(10);
    expect(options.rdfBins).toEqual(50);
    expect(options.dihedrals).toEqual([[0, 1, 2, 3]]);
    expect(options.dihedralBins).toEqual(36);
  });

  it("switches to Persian at runtime: the chrome follows, the machine values stay", async () => {
    await renderAtStage("Select Analysis");
    // the English chrome rendered first (the drive's precondition)
    expect(screen.getByText(en.mdSelectAnalysis.catalogTitle)).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the catalog card and the four MD cards ride the Persian
    expect(
      screen.getByText(fa.mdSelectAnalysis.catalogTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.mdSelectAnalysis.catalogDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.mdSelectAnalysis.hbondCardTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.mdSelectAnalysis.plifCardTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.mdSelectAnalysis.cvCardTitle, {
        selector: "h3",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.mdSelectAnalysis.structureCardTitle),
    ).toBeInTheDocument();
    // the analysis buttons ride the Persian with their machine tokens
    expect(
      screen.getByRole("button", {
        name: fa.mdSelectAnalysis.analysisEnmLabel,
      }),
    ).toBeInTheDocument();
    // the field labels ride the Persian (the span-wrapped hints and
    // the unit-free SuggestedValueInput labels textContent-exact)
    expect(
      screen.getByText(fa.mdSelectAnalysis.hbondDonorsLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mdSelectAnalysis.hbondDonorsAria),
    ).toHaveValue("0:1, 3:4");
    // the unit-free bins label rides the Persian textContent-exact
    expect(
      screen.getByText(fa.mdSelectAnalysis.rdfBinsLabel),
    ).toBeInTheDocument();
    // every VALUE stays machine: the catalog rows, the selections in
    // the inputs, the engine's own cutoffs, the request tokens
    const table = screen.getByRole("table");
    expect(within(table).getByText("trajectory")).toBeInTheDocument();
    expect(within(table).getByText("/synthetic, /analyze")).toBeInTheDocument();
    expect(screen.getByDisplayValue("0:1, 3:4")).toBeInTheDocument();
    expect(screen.getByDisplayValue("2, 5")).toBeInTheDocument();
    expect(screen.getByDisplayValue("3.5")).toBeInTheDocument();
    expect(screen.getByDisplayValue("130")).toBeInTheDocument();
    expect(screen.getByDisplayValue("4")).toBeInTheDocument();
    expect(screen.getByText("group", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("backend", { exact: true })).toBeInTheDocument();
    // the English chrome is gone
    expect(
      screen.queryByText(en.mdSelectAnalysis.catalogTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.mdSelectAnalysis.hbondDonorsLabel),
    ).not.toBeInTheDocument();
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
      fa.stageVocabulary["molecular-dynamics"]["select-analysis"].label,
    );

    // the stage chrome renders the Persian from the start
    expect(
      await screen.findByText(fa.mdSelectAnalysis.catalogTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.mdSelectAnalysis.catalogDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.mdSelectAnalysis.hbondCardTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.mdSelectAnalysis.hbondUncheckedNote),
    ).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.mdSelectAnalysis.catalogTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.mdSelectAnalysis.hbondCardTitle),
    ).not.toBeInTheDocument();
  });
});

describe("the r548 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.mdSelectAnalysis).sort()).toEqual(
      Object.keys(en.mdSelectAnalysis).sort(),
    );
    expect(Object.keys(en.mdSelectAnalysis)).toHaveLength(93);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim, the JSX entities
    // normalized to the rendered characters)
    expect(en.mdSelectAnalysis.catalogTitle).toBe("Analysis catalog");
    expect(en.mdSelectAnalysis.catalogDescription).toBe(
      "GET /api/v1/md/catalog — six groups, each row naming the backend functions it wraps; the selection below only picks which of THOSE routes the Execute stage calls.",
    );
    expect(en.mdSelectAnalysis.catalogLoading).toBe("loading the catalog…");
    expect(en.mdSelectAnalysis.analysisTrajectoryMetricsLabel).toBe(
      "Trajectory metrics (RMSD/RMSF/Rg/Q/PCA)",
    );
    expect(en.mdSelectAnalysis.analysisXvgStatsLabel).toBe(
      "`.xvg` series stats + moving average",
    );
    expect(en.mdSelectAnalysis.hbondDonorsPlaceholder).toBe("e.g. 0:1, 3:4");
    expect(en.mdSelectAnalysis.hbondCardDescription).toBe(
      "POST /api/v1/md/hbond — the REAL `gmx hbond` criterion (the donor–acceptor distance + the angle at the hydrogen) per frame over the SAME trajectory source stage one loaded: the donor pairs as `donor:hydrogen`, the acceptor indices, the charged-atom lists for the salt lane (both or neither), and the three cutoffs at the engine's own defaults. The index ranges and the donor≠hydrogen rule stay the engine's own honest 422s — surfaced verbatim.",
    );
    expect(en.mdSelectAnalysis.hbondDemoNote).toBe(
      "the roadmap's fail-first fixture rides the inline source: six frames of eight atoms — the persistent triple (0/1/2), the decaying triple (3/4/5), the salt pair (6/7); expected timeline [2, 2, 2, 1, 1, 1]",
    );
    expect(en.mdSelectAnalysis.studyModeJobLabel).toBe("Managed job (default)");
    expect(en.mdSelectAnalysis.studyModeSyncLabel).toBe("Synchronous");
    expect(en.mdSelectAnalysis.cvDescriptionLead).toBe(
      "POST /api/v1/md/cv — the REAL ",
    );
    expect(en.mdSelectAnalysis.cvDescriptionMid).toBe(
      " engine over the SAME trajectory source stage one loaded: the CVs come EITHER as a pasted ",
    );
    expect(en.mdSelectAnalysis.structureDescriptionLead).toBe("MD-4 — the ");
    expect(en.mdSelectAnalysis.structureDescriptionTail).toBe(
      " the per-dihedral series + histogram (the REAL praxeolitic dihedral engine). Both unchecked keeps the answer byte-identical to the pre-MD-4 bundle — the roadmap's own regression clause.",
    );
    expect(en.mdSelectAnalysis.rdfRMaxLabel).toBe("g(r) r_max");
    expect(en.mdSelectAnalysis.dihedralBinsExplanation).toBe(
      "Histogram bins over the −180°…180° torsion range; 36 bins gives 10° per bin.",
    );

    // the Latin machine tokens stay Latin inside the LIVE Persian prose
    expect(fa.mdSelectAnalysis.catalogDescription).toContain(
      "GET /api/v1/md/catalog",
    );
    for (const token of ["RMSD/RMSF/Rg/Q/PCA"]) {
      expect(fa.mdSelectAnalysis.analysisTrajectoryMetricsLabel).toContain(token);
    }
    expect(fa.mdSelectAnalysis.analysisXvgStatsLabel).toContain("`.xvg`");
    expect(fa.mdSelectAnalysis.analysisEnmLabel).toContain("ANM");
    expect(fa.mdSelectAnalysis.analysisPcaLabel).toContain("PCA");
    expect(fa.mdSelectAnalysis.analysisPlifLabel).toContain("PLIF");
    expect(fa.mdSelectAnalysis.analysisCvLabel).toContain("PLUMED");
    for (const token of ["POST /api/v1/md/hbond", "gmx hbond", "donor:hydrogen"]) {
      expect(fa.mdSelectAnalysis.hbondCardDescription).toContain(token);
    }
    expect(fa.mdSelectAnalysis.hbondTimelineCheckLabel).toContain("H-bond");
    expect(fa.mdSelectAnalysis.saltTimelineCheckLabel).toContain("salt-bridge");
    expect(fa.mdSelectAnalysis.hbondDonorsLabel).toContain("donor:hydrogen");
    expect(fa.mdSelectAnalysis.hbondDistanceCutoffExplanation).toContain(
      "gmx hbond",
    );
    expect(fa.mdSelectAnalysis.plifCardDescription).toContain(
      "HBD/HBA/HYD/POS/NEG/PI",
    );
    expect(fa.mdSelectAnalysis.plifLigandLabel).toContain("index:TYPE");
    expect(fa.mdSelectAnalysis.plifLigandPlaceholder).toContain("0:HBD");
    expect(fa.mdSelectAnalysis.cvCardTitle).toContain("PLUMED");
    expect(fa.mdSelectAnalysis.cvDescriptionLead).toContain("POST /api/v1/md/cv");
    expect(fa.mdSelectAnalysis.cvModePlumedLabel).toContain("PLUMED");
    expect(fa.mdSelectAnalysis.cvModeStructuredLabel).toContain("JSON");
    expect(fa.mdSelectAnalysis.cvDefinitionsPlaceholder).toContain(
      "label: ACTION KEY=VALUE",
    );
    expect(fa.mdSelectAnalysis.cvDemoNote).toContain("CVTable");
    expect(fa.mdSelectAnalysis.cvDemoNote).toContain("COLVAR");
    expect(fa.mdSelectAnalysis.structureCardTitle).toContain("g(r)");
    expect(fa.mdSelectAnalysis.structureCardTitle).toContain("dihedrals");
    expect(fa.mdSelectAnalysis.structureDescriptionLead).toContain("MD-4");
    expect(fa.mdSelectAnalysis.structureDescriptionMid1).toContain(
      "POST /api/v1/md/analyze",
    );
    expect(fa.mdSelectAnalysis.structureDescriptionMid2).toContain("g(r)");
    expect(fa.mdSelectAnalysis.structureDescriptionMid3).toContain("gmx rdf");
    expect(fa.mdSelectAnalysis.structureDescriptionTail).toContain("praxeolitic");
    expect(fa.mdSelectAnalysis.structureDescriptionTail).toContain("MD-4");
    expect(fa.mdSelectAnalysis.rdfRMaxLabel).toContain("r_max");
    expect(fa.mdSelectAnalysis.rdfBinsExplanation).toContain("r_max");
    expect(fa.mdSelectAnalysis.rdfNormalizationNote).toContain("r_max");
    expect(fa.mdSelectAnalysis.rdfNormalizationNote).toContain("V_sphere/V_box");
    expect(fa.mdSelectAnalysis.enmCutoffExplanation).toContain("ProDy");
    expect(fa.mdSelectAnalysis.enmGammaExplanation).toContain("kT/γ");
    expect(fa.mdSelectAnalysis.pcaComponentsExplanation).toContain("PC1 × PC2");
    expect(fa.mdSelectAnalysis.studyModeJobLabel).toContain("پیش‌فرض");
    expect(fa.mdSelectAnalysis.hbondDemoNote).toContain("[2, 2, 2, 1, 1, 1]");

    // the Persian is real Persian (every value carries Arabic-script
    // characters)
    for (const key of Object.keys(fa.mdSelectAnalysis)) {
      expect(
        fa.mdSelectAnalysis[key as keyof typeof fa.mdSelectAnalysis],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the loading state)
    expect(fa.mdSelectAnalysis.catalogLoading).toBe(
      "در حالِ بارگیریِ کاتالوگ…",
    );
  });
});
