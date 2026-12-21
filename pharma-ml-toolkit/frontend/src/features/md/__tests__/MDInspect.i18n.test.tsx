import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./mdStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { en, fa, fmt, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r547 — the thirty-rounds firing continuing) — the
 * Molecular Dynamics page-body's Inspect stage lane rides the live
 * locale through the ``mdInspect`` branch: the stage card's title and
 * description, the metric-bundle summary template with its
 * first/last-suffixed row templates, the contact-map & PCA block's
 * title and unavailable fallback, the rmsf curve card with its note,
 * the g(r) card's five-slot header with its normalization note, the
 * dihedral card with its table headers, the `.xvg` stats card, the
 * ANM card, the standalone-PCA card with its preview note and the two
 * chart titles, the H-bond card's six-slot header with its
 * zero-timeline note and pairs empty verdict, the PLIF card with its
 * census headers and honest-zero verdict, the CV card with its COLVAR
 * reveal, the study block's title templates, and the pre-run pointer
 * — while every VALUE stays machine: the analysis names
 * (trajectory-metrics, xvg-stats, enm, pca, hbond, plif, cv, study),
 * the trajectory vocabulary (the rmsd/rmsf/Rg/native-contact series
 * names, the frame/atom counts, the cutoffs in Å and deg, the
 * source-lane tokens), the backend's own route paths (/analyze, /xvg,
 * /enm, /pca, /hbond, /plif, /cv, /study) and metric keys (n_frames,
 * n_atoms, rmsf_max, contact_map.n_pairs, pca.explained_variance_
 * ratio[i], mean/std/cv, the PLIF interaction families), and the
 * chart axis labels — so only the chrome localizes.
 *
 * The English values are the pre-flight literals byte-identical (the
 * frozen anchors — the JSX entities normalized to the rendered
 * characters); the Persian is a real translation under the flight-1
 * rules (RMSD, RMSF, Rg, PCA, ANM, g(r), r_max, `.xvg`, H-bond,
 * salt-bridge, COLVAR, PLUMED, CV, MD-4 stay Latin inside the Persian
 * prose). The stage is read-only, so its interactions are the
 * upstream analysis drives themselves (the lane each card answers)
 * plus the stage-nav rides. Services are mocked at the network
 * boundary only; the page, its state machine, the runtime parsers,
 * and the DOM are the real ones.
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
  PlotlyFigure: (props: {
    readonly data: readonly {
      readonly type?: string;
      readonly name?: string;
      readonly y?: readonly unknown[];
    }[];
    readonly ariaLabel: string;
  }) => (
    <div>
      <div data-testid="plotly-stub" aria-label={props.ariaLabel} />
      <span>{props.ariaLabel}</span>
    </div>
  ),
}));

/** The inline-lane metric bundle the analyze route answers — with the
 *  MD-4 structure blocks (the g(r) curve + one dihedral row) riding
 *  alongside the pre-MD-4 summary keys. */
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
  rdf: {
    r: [0.5, 1.5, 2.5],
    g: [0.0, 1.2, 0.8],
    r_max: 3.0,
    bins: 3,
    n_frames_averaged: 6,
    n_a: 2,
    n_b: 3,
  },
  dihedrals: [
    {
      atoms: [0, 1, 2, 3],
      series: [0.0, 60.0, -120.0, 180.0, 60.0, 0.0],
      histogram: {
        bin_centers: [-165, -135, -105, -75, -45, -15, 15, 45, 75, 105, 135, 165],
        counts: [0, 0, 1, 0, 0, 2, 2, 0, 0, 0, 0, 1],
      },
    },
  ],
};

/** The honest-degrade bundle — the PCA block carries no explained
 *  variance (and no note), so the contact-map & PCA card renders the
 *  dictionary's own unavailable fallback. */
const NULL_PCA_BUNDLE = {
  ...structuredClone(METRIC_BUNDLE),
  pca: {
    method: "pca",
    explained_variance_ratio: null,
    projections: null,
    note: null,
  },
};

/** The roadmap's own fail-first-fixture verdict, as the route answers it. */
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

/** The honest zero verdict: a flat zero timeline and no pair that
 *  ever held a bond under the cutoffs. */
const HBOND_ZERO_ANSWER = {
  ...HBOND_ANSWER,
  hbond: {
    timeline: [0, 0, 0, 0, 0, 0],
    mean: 0,
    min: 0,
    max: 0,
  },
  pairs: [],
  salt_bridges: null,
};

/** The MD-2 demo fixture's verdict, as the route answers it. */
const PLIF_ANSWER = {
  source: "inline",
  n_frames: 6,
  n_atoms: 8,
  n_ligand: 4,
  n_protein: 4,
  interaction_order: [
    "hydrophobic",
    "hbond_donor",
    "hbond_acceptor",
    "ionic",
    "pi_stack",
  ],
  matrix: [
    [0, 1, 0, 1, 1],
    [0, 1, 0, 1, 1],
    [0, 1, 0, 1, 1],
    [0, 0, 0, 1, 0],
    [0, 0, 0, 1, 0],
    [0, 0, 0, 1, 0],
  ],
  counts: [
    [0, 1, 0, 1, 1],
    [0, 1, 0, 1, 1],
    [0, 1, 0, 1, 1],
    [0, 0, 0, 1, 0],
    [0, 0, 0, 1, 0],
    [0, 0, 0, 1, 0],
  ],
  census: [
    {
      ligand: 2,
      protein: 2,
      interaction: "ionic",
      frames: 6,
      occupancy: 1.0,
    },
    {
      ligand: 0,
      protein: 0,
      interaction: "hbond_donor",
      frames: 3,
      occupancy: 0.5,
    },
    {
      ligand: 1,
      protein: 1,
      interaction: "pi_stack",
      frames: 3,
      occupancy: 0.5,
    },
  ],
  totals: {
    hydrophobic: 0,
    hbond_donor: 3,
    hbond_acceptor: 0,
    ionic: 6,
    pi_stack: 3,
  },
};

/** The MD-3 demo fixture's verdict, as the route answers it. */
const CV_ANSWER = {
  source: "inline",
  n_frames: 3,
  n_atoms: 8,
  n_cvs: 2,
  definitions_mode: "plumed",
  table: {
    time: [0.0, 1.0, 2.0],
    names: ["d", "rg"],
    series: [
      [3.0, 1.5],
      [3.2, 1.6],
      [3.4, 1.7],
    ],
    source: "",
  },
  stats: {
    d: { mean: 3.2, std: 0.16, min: 3.0, max: 3.4 },
    rg: { mean: 1.6, std: 0.08, min: 1.5, max: 1.7 },
  },
  colvar:
    "#! FIELDS time d rg\n" +
    "0.000000 3.000000 1.500000\n" +
    "1.000000 3.200000 1.600000\n" +
    "2.000000 3.400000 1.700000\n",
};

/** The ENM route's answer (ten atoms, the paste lane's own sample). */
const ENM_ANSWER = {
  n_atoms: 10,
  cutoff: 13,
  gamma: 1,
  fluctuations: [0.12, 0.15, 0.11, 0.4, 0.42, 0.4, 0.11, 0.14, 0.13, 0.16],
};

/** The standalone-PCA route's answer (four frames, two components). */
const PCA_ANSWER = {
  method: "pca",
  n_frames: 4,
  n_components: 2,
  explained_variance_ratio: [0.62, 0.24],
  projections: [
    [0.1, 0.2],
    [0.4, -0.1],
    [-0.2, 0.5],
    [0.0, 0.0],
  ],
};

/** The `.xvg` route's answer over the page's own editable sample. */
const XVG_ANSWER = {
  source: "paste",
  label: "Backbone RMSD",
  n_points: 11,
  time: [0, 100, 200, 300, 400, 500, 600, 700, 800, 900, 1000],
  values: [0, 0.0821, 0.1543, 0.2077, 0.2411, 0.2638, 0.2812, 0.2976, 0.3104, 0.3189, 0.325],
  stats: { mean: 0.2258, std: 0.1059, cv: 0.4694 },
  moving_average: null,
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

describe("the Inspect stage lane under the live locale (phase 6 r547)", () => {
  it("renders the stage chrome from the dictionary with the honest pre-run pointer", async () => {
    await renderAtStage("Inspect");

    // the chrome rides the dictionary (the English values are the
    // pre-flight literals verbatim)
    expect(screen.getByText(en.mdInspect.title)).toBeInTheDocument();
    expect(screen.getByText(en.mdInspect.description)).toBeInTheDocument();
    // the pre-run pointer rides the dictionary
    expect(screen.getByText(en.mdInspect.emptyState)).toBeInTheDocument();
    // nothing ran — no analysis fired through the stage's lanes
    expect(mdMocks.analyze).not.toHaveBeenCalled();
    expect(mdMocks.hbond).not.toHaveBeenCalled();
  });

  it("drives the trajectory-metrics lane: the bundle, g(r), and dihedral cards ride the dictionary templates with the machine values verbatim", async () => {
    mdMocks.analyze.mockResolvedValue(structuredClone(METRIC_BUNDLE));
    await renderAtStage("Load Topology/Trajectory");

    await loadInlineStack();
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.analyze).toHaveBeenCalledTimes(1);
    });
    // the request rides the backend's own analyze shape — no MD-4
    // include checkboxes checked, the structure selection is null
    const options = mdMocks.analyze.mock.calls[0]![0] as {
      include: readonly string[] | null;
    };
    expect(options.include).toEqual(null);

    await gotoStage("Inspect");
    // the bundle summary template carries the machine source token
    expect(
      await screen.findByText(fmt(en.mdInspect.bundleSummaryTemplate, "inline")),
    ).toBeInTheDocument();
    // the first/last row templates carry the backend's own metric keys
    expect(
      screen.getByText(fmt(en.mdInspect.firstLastRowTemplate, "rmsd")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmt(en.mdInspect.firstLastRowTemplate, "radius_of_gyration"),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmt(en.mdInspect.lastRowTemplate, "native_contact_fraction"),
      ),
    ).toBeInTheDocument();
    // the machine rows render the backend's own keys and counts
    // verbatim (the METRIC_BUNDLE_KEYS map + the entries·max summary)
    expect(screen.getByText("contact_map.n_pairs")).toBeInTheDocument();
    expect(screen.getByText("contact_map.strong_pair_fraction")).toBeInTheDocument();
    expect(screen.getByText("pca.explained_variance_ratio[0]")).toBeInTheDocument();
    expect(screen.getByText("pca.explained_variance_ratio[1]")).toBeInTheDocument();
    expect(screen.getByText("0.6000")).toBeInTheDocument();
    // the engine's own values render twice — once per card (the PCA
    // variance and the contact-map fraction coincide at 0.25)
    expect(screen.getAllByText("0.2500")).toHaveLength(2);
    expect(screen.getByText("6 entries · max 3")).toBeInTheDocument();
    expect(screen.getByText("8 entries · max 0.3000")).toBeInTheDocument();
    // the contact-map & PCA card title rides the dictionary
    expect(screen.getByText(en.mdInspect.contactPcaTitle)).toBeInTheDocument();
    // the rmsf curve card: the title template with the machine count,
    // the note from the dictionary, the machine chart aria label
    expect(
      screen.getByText(fmt(en.mdInspect.rmsfCurveTitleTemplate, "8")),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mdInspect.rmsfCurveNote)).toBeInTheDocument();
    expect(screen.getByText("rmsf versus atom")).toBeInTheDocument();
    // the g(r) card: the five-slot header with the machine values
    expect(
      screen.getByText(
        fmtN(en.mdInspect.rdfTitleTemplate, ["6", "2", "3", "3", "3"]),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mdInspect.rdfNote)).toBeInTheDocument();
    expect(screen.getByText("g(r) versus r (Å)")).toBeInTheDocument();
    // the dihedral card: the title template with the machine count,
    // the three table headers, the machine atom-quartet row
    expect(
      screen.getByText(fmt(en.mdInspect.dihedralTitleTemplate, "1")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mdInspect.dihedralAtomsHeader),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mdInspect.dihedralFirstLastHeader),
    ).toBeInTheDocument();
    expect(screen.getByText(en.mdInspect.dihedralMinMaxHeader)).toBeInTheDocument();
    expect(screen.getByText("0-1-2-3")).toBeInTheDocument();
  });

  it("drives the H-bond demo fixture: the six-slot timeline header, the pair census, and the machine request", async () => {
    mdMocks.hbond.mockResolvedValue(structuredClone(HBOND_ANSWER));
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", { name: "Load the MD-1 demo fixture" }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.hbond).toHaveBeenCalledTimes(1);
    });
    // the request rides the backend's own hbond shape — the
    // fixture's interaction selections and the engine's cutoffs
    const options = mdMocks.hbond.mock.calls[0]![0] as {
      donors: { donor: number; hydrogen: number }[];
      acceptors: number[];
      distanceCutoff: number;
      angleCutoff: number;
      saltBridgeCutoff: number;
    };
    expect(options.donors).toEqual([
      { donor: 0, hydrogen: 1 },
      { donor: 3, hydrogen: 4 },
    ]);
    expect(options.acceptors).toEqual([2, 5]);
    expect(options.distanceCutoff).toEqual(3.5);
    expect(options.angleCutoff).toEqual(130);
    expect(options.saltBridgeCutoff).toEqual(4);

    await gotoStage("Inspect");
    // the six-slot header carries the machine source, counts, and
    // cutoff values verbatim
    expect(
      await screen.findByText(
        fmtN(en.mdInspect.hbondTitleTemplate, [
          "inline",
          "6",
          "8",
          "3.5000",
          "130",
          "4",
        ]),
      ),
    ).toBeInTheDocument();
    // the summary row labels and the pair table headers ride the
    // dictionary (the hbond/salt-bridge tokens stay Latin)
    expect(screen.getByText(en.mdInspect.hbondMeanMinMaxLabel)).toBeInTheDocument();
    expect(screen.getByText("1.5000 / 1 / 2")).toBeInTheDocument();
    expect(screen.getByText(en.mdInspect.saltBridgeMeanLabel)).toBeInTheDocument();
    expect(screen.getByText(en.mdInspect.donorHeader)).toBeInTheDocument();
    expect(screen.getByText(en.mdInspect.acceptorHeader)).toBeInTheDocument();
    expect(screen.getByText(en.mdInspect.framesHeader)).toBeInTheDocument();
    expect(screen.getByText(en.mdInspect.occupancyHeader)).toBeInTheDocument();
    // the machine pair rows: occupancy as a percent, the route's own
    // donor/acceptor/frames values
    const fullRow = screen.getByText("100.0%").closest("tr");
    expect(fullRow?.textContent).toEqual("026100.0%");
    const halfRow = screen.getByText("50.0%").closest("tr");
    expect(halfRow?.textContent).toEqual("35350.0%");
  });

  it("the H-bond lane's honest zero verdicts ride the dictionary with the machine cutoffs", async () => {
    mdMocks.hbond.mockResolvedValue(structuredClone(HBOND_ZERO_ANSWER));
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", { name: "Load the MD-1 demo fixture" }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.hbond).toHaveBeenCalledTimes(1);
    });
    await gotoStage("Inspect");
    // the zero-timeline note template carries the machine cutoffs
    expect(
      await screen.findByText(
        fmtN(en.mdInspect.hbondZeroNoteTemplate, ["3.5000", "130"]),
      ),
    ).toBeInTheDocument();
    // no pair held a bond — the empty verdict from the dictionary
    expect(screen.getByText(en.mdInspect.hbondEmptyState)).toBeInTheDocument();
    // the machine mean row renders the honest zeros
    expect(screen.getByText("0 / 0 / 0")).toBeInTheDocument();
  });

  it("drives the PLIF demo fixture: the four-slot header, the census table, and the machine chips", async () => {
    mdMocks.plif.mockResolvedValue(structuredClone(PLIF_ANSWER));
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", { name: "Load the MD-2 demo fixture" }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.plif).toHaveBeenCalledTimes(1);
    });
    const options = mdMocks.plif.mock.calls[0]![0] as {
      ligand: { index: number; type: string }[];
    };
    expect(options.ligand).toEqual([
      { index: 0, type: "HBD" },
      { index: 1, type: "PI" },
      { index: 4, type: "POS" },
      { index: 6, type: "HYD" },
    ]);

    await gotoStage("Inspect");
    // the four-slot header carries the machine counts and source
    expect(
      await screen.findByText(
        fmtN(en.mdInspect.plifTitleTemplate, ["6", "4", "4", "inline"]),
      ),
    ).toBeInTheDocument();
    // the census table headers ride the dictionary
    expect(screen.getByText(en.mdInspect.plifLigandHeader)).toBeInTheDocument();
    expect(screen.getByText(en.mdInspect.plifProteinHeader)).toBeInTheDocument();
    expect(screen.getByText(en.mdInspect.plifInteractionHeader)).toBeInTheDocument();
    expect(screen.getByText(en.mdInspect.framesHeader)).toBeInTheDocument();
    expect(screen.getByText(en.mdInspect.occupancyHeader)).toBeInTheDocument();
    // the family chips stay machine-composed (the engine's own
    // interaction families, totals, and frame counts verbatim)
    expect(screen.getByText("ionic: 6/6 frames")).toBeInTheDocument();
    expect(screen.getByText("pi_stack: 3/6 frames")).toBeInTheDocument();
    // the census rows stay machine
    expect(screen.getByText("ionic")).toBeInTheDocument();
    const fullRow = screen.getByText("100.0%").closest("tr");
    expect(fullRow?.textContent).toEqual("22ionic6100.0%");
  });

  it("drives the CV demo fixture: the four-slot header and the COLVAR reveal", async () => {
    mdMocks.cv.mockResolvedValue(structuredClone(CV_ANSWER));
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", { name: "Load the MD-3 demo fixture" }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.cv).toHaveBeenCalledTimes(1);
    });
    await gotoStage("Inspect");
    // the four-slot header carries the machine CV count, frames,
    // declarations mode, and source
    expect(
      await screen.findByText(
        fmtN(en.mdInspect.cvTitleTemplate, ["2", "3", "plumed", "inline"]),
      ),
    ).toBeInTheDocument();
    // the COLVAR reveal rides the dictionary (COLVAR/PLUMED/PRINT
    // stay Latin in the Persian prose)
    expect(screen.getByText(en.mdInspect.cvColvarSummary)).toBeInTheDocument();
    // the stats table headers stay machine (the route's own keys)
    const cvTable = screen.getByText("CV").closest("table")!;
    expect(
      within(cvTable).getByText("mean", { exact: true }),
    ).toBeInTheDocument();
    expect(within(cvTable).getByText("std", { exact: true })).toBeInTheDocument();
    expect(within(cvTable).getByText("min", { exact: true })).toBeInTheDocument();
    expect(within(cvTable).getByText("max", { exact: true })).toBeInTheDocument();
    // the machine CV name rows render verbatim
    expect(screen.getByText("d", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("rg", { exact: true })).toBeInTheDocument();
  });

  it("drives the ENM lane: the three-slot header and the table headers", async () => {
    mdMocks.enm.mockResolvedValue(structuredClone(ENM_ANSWER));
    await renderAtStage("Select Analysis");

    await userEvent.click(
      await screen.findByRole("button", {
        name: /Elastic-network ANM fluctuations/,
      }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.enm).toHaveBeenCalledTimes(1);
    });
    await gotoStage("Inspect");
    // the three-slot header carries the machine atom count and the
    // engine's own cutoff/gamma values
    expect(
      await screen.findByText(
        fmtN(en.mdInspect.anmTitleTemplate, ["10", "13", "1"]),
      ),
    ).toBeInTheDocument();
    // the per-atom table headers ride the dictionary
    expect(screen.getByText(en.mdInspect.anmAtomHeader)).toBeInTheDocument();
    expect(
      screen.getByText(en.mdInspect.anmFluctuationHeader),
    ).toBeInTheDocument();
    // the machine fluctuation values render verbatim (0.40 is the
    // engine's own repeated flexible-loop verdict — twice)
    expect(screen.getByText("0.1200")).toBeInTheDocument();
    expect(screen.getAllByText("0.4000")).toHaveLength(2);
  });

  it("drives the standalone-PCA lane: the three-slot header, the preview note, and the two chart titles", async () => {
    mdMocks.pca.mockResolvedValue(structuredClone(PCA_ANSWER));
    await renderAtStage("Load Topology/Trajectory");

    await loadInlineStack();
    await gotoStage("Select Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Standalone trajectory PCA/ }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.pca).toHaveBeenCalledTimes(1);
    });
    await gotoStage("Inspect");
    // the three-slot header carries the machine method token and counts
    expect(
      await screen.findByText(
        fmtN(en.mdInspect.pcaTitleTemplate, ["pca", "4", "2"]),
      ),
    ).toBeInTheDocument();
    // the frame column header rides the dictionary; the component
    // columns stay machine (pc1, pc2)
    expect(screen.getByText(en.mdInspect.pcaFrameHeader)).toBeInTheDocument();
    expect(screen.getByText("pc1")).toBeInTheDocument();
    expect(screen.getByText("pc2")).toBeInTheDocument();
    // the preview note template carries the machine row count and
    // the page's own 200-row preview bound
    expect(
      screen.getByText(
        fmtN(en.mdInspect.pcaPreviewNoteTemplate, ["4", "200"]),
      ),
    ).toBeInTheDocument();
    // the two chart titles ride the dictionary; the figures' own aria
    // labels stay machine
    expect(screen.getByText(en.mdInspect.pcaProjectionTitle)).toBeInTheDocument();
    expect(screen.getByText(en.mdInspect.pcaVarianceTitle)).toBeInTheDocument();
    expect(
      screen.getByText("the trajectory's PC1 versus PC2 projection scatter"),
    ).toBeInTheDocument();
    expect(
      screen.getByText("the PCA explained-variance ratio per component"),
    ).toBeInTheDocument();
  });

  it("drives the `.xvg` lane: the two-slot header and the machine stats rows", async () => {
    mdMocks.xvg.mockResolvedValue(structuredClone(XVG_ANSWER));
    await renderAtStage("Select Analysis");

    await userEvent.click(
      screen.getByRole("button", { name: /series stats \+ moving average/ }),
    );
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );

    await waitFor(() => {
      expect(mdMocks.xvg).toHaveBeenCalledTimes(1);
    });
    await gotoStage("Inspect");
    // the two-slot header carries the machine series label and count
    expect(
      await screen.findByText(
        fmtN(en.mdInspect.xvgTitleTemplate, ["Backbone RMSD", "11"]),
      ),
    ).toBeInTheDocument();
    // the stats row labels stay machine (the route's own stats keys)
    expect(screen.getByText("mean", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("std", { exact: true })).toBeInTheDocument();
    expect(screen.getByText("cv", { exact: true })).toBeInTheDocument();
    // the machine stats values render verbatim
    expect(screen.getByText("0.2258")).toBeInTheDocument();
    expect(screen.getByText("0.1059")).toBeInTheDocument();
    expect(screen.getByText("0.4694")).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine payload stays", async () => {
    mdMocks.analyze.mockResolvedValue(structuredClone(NULL_PCA_BUNDLE));
    await renderAtStage("Load Topology/Trajectory");

    await loadInlineStack();
    await gotoStage("Run Selected Analysis");
    await userEvent.click(
      screen.getByRole("button", { name: /Execute analysis/ }),
    );
    await waitFor(() => {
      expect(mdMocks.analyze).toHaveBeenCalledTimes(1);
    });
    await gotoStage("Inspect");
    // the honest-degrade lane: the unavailable fallback rides the
    // dictionary (the backend note is null, the fallback fires)
    expect(
      await screen.findByText(en.mdInspect.pcaUnavailableFallback),
    ).toBeInTheDocument();
    expect(screen.getByText("pca.method")).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale — the templates render the
    // Persian with the machine values in their slots
    expect(
      screen.getByText(fmt(fa.mdInspect.bundleSummaryTemplate, "inline")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.mdInspect.firstLastRowTemplate, "rmsd")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.mdInspect.lastRowTemplate, "native_contact_fraction")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.mdInspect.rmsfCurveTitleTemplate, "8")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.mdInspect.rmsfCurveNote),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmtN(fa.mdInspect.rdfTitleTemplate, ["6", "2", "3", "3", "3"]),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.mdInspect.dihedralTitleTemplate, "1")),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.mdInspect.contactPcaTitle)).toBeInTheDocument();
    // the honest-degrade fallback rides the Persian (no machine note)
    expect(
      screen.getByText(fa.mdInspect.pcaUnavailableFallback),
    ).toBeInTheDocument();
    // the English chrome is gone
    expect(
      screen.queryByText(fmt(en.mdInspect.bundleSummaryTemplate, "inline")),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.mdInspect.rmsfCurveNote),
    ).not.toBeInTheDocument();
    // every VALUE stays machine: the metric keys, the counts, the
    // entries·max summaries, the machine values in the slots
    expect(screen.getByText("contact_map.n_pairs")).toBeInTheDocument();
    expect(screen.getByText("28")).toBeInTheDocument();
    expect(screen.getByText("6 entries · max 3")).toBeInTheDocument();
    expect(screen.getByText("8 entries · max 0.3000")).toBeInTheDocument();
    expect(screen.getByText("0-1-2-3")).toBeInTheDocument();
    expect(screen.getByText("pca.method")).toBeInTheDocument();
    expect(screen.getByText("rmsf versus atom")).toBeInTheDocument();
    expect(screen.getByText("g(r) versus r (Å)")).toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the lane in Persian from the start: the pre-run pointer and the stage chrome", async () => {
    await renderAtStage();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the stage rail rides the live stage vocabulary — navigate the
    // way a user does, by the Persian nav button
    await gotoStage(fa.stageVocabulary["molecular-dynamics"]["inspect"].label);

    // the stage chrome renders the Persian from the start
    expect(await screen.findByText(fa.mdInspect.title)).toBeInTheDocument();
    expect(screen.getByText(fa.mdInspect.description)).toBeInTheDocument();
    // the pre-run pointer rides the Persian (the stage-four reference
    // stays prose, the pointer localized)
    expect(screen.getByText(fa.mdInspect.emptyState)).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(screen.queryByText(en.mdInspect.title)).not.toBeInTheDocument();
    expect(screen.queryByText(en.mdInspect.emptyState)).not.toBeInTheDocument();
  });
});

describe("the r547 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.mdInspect).sort()).toEqual(
      Object.keys(en.mdInspect).sort(),
    );
    expect(Object.keys(en.mdInspect)).toHaveLength(45);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim, the JSX entities
    // normalized to the rendered characters)
    expect(en.mdInspect.title).toBe("Analysis results");
    expect(en.mdInspect.description).toBe(
      "Every number below is the backend's own verdict — RMSD / RMSF / Rg / native-contact series, the contact-map occupancy summary, the PCA explained variance; the study lane adds its own summary block. Nothing is client-side imputed.",
    );
    expect(en.mdInspect.bundleSummaryTemplate).toBe(
      "metric bundle summary ({0} lane)",
    );
    expect(en.mdInspect.firstLastRowTemplate).toBe("{0} first / last");
    expect(en.mdInspect.rdfTitleTemplate).toBe(
      "g(r) — time-averaged over {0} frames · groups {1}/{2} atoms · {3} bins · r_max {4} Å",
    );
    expect(en.mdInspect.hbondTitleTemplate).toBe(
      "H-bond / salt-bridge timeline — {0} lane · {1} frames × {2} atoms · cutoffs {3} Å / {4} deg / {5} Å",
    );
    expect(en.mdInspect.hbondZeroNoteTemplate).toBe(
      "the engine honestly answers a zero timeline — no donor-acceptor pair satisfies the {0} Å / {1} deg criterion in any frame (the flat zero line is the verdict, never an error)",
    );
    expect(en.mdInspect.xvgTitleTemplate).toBe("`.xvg` series — {0} · {1} points");
    expect(en.mdInspect.cvColvarSummary).toBe(
      "the COLVAR text (PLUMED's own PRINT output)",
    );
    expect(en.mdInspect.studyTitleTemplate).toBe("study “{0}” · seed {1}");
    expect(en.mdInspect.emptyState).toBe("run an analysis first (stage four)");

    // the Latin machine tokens stay Latin inside the LIVE Persian prose
    for (const token of ["RMSD", "RMSF", "Rg", "native-contact", "contact-map", "PCA"]) {
      expect(fa.mdInspect.description).toContain(token);
    }
    for (const token of ["g(r)", "r_max", "bins", "Å"]) {
      expect(fa.mdInspect.rdfTitleTemplate).toContain(token);
    }
    for (const token of ["r_max", "g(r)"]) {
      expect(fa.mdInspect.rdfNote).toContain(token);
    }
    expect(fa.mdInspect.rmsfCurveNote).toContain("N/CA/C");
    expect(fa.mdInspect.xvgTitleTemplate).toContain("`.xvg`");
    expect(fa.mdInspect.anmTitleTemplate).toContain("ANM");
    for (const token of ["H-bond", "salt-bridge", "Å", "deg"]) {
      expect(fa.mdInspect.hbondTitleTemplate).toContain(token);
    }
    expect(fa.mdInspect.hbondMeanMinMaxLabel).toContain("hbond");
    expect(fa.mdInspect.saltBridgeMeanLabel).toContain("salt-bridge");
    for (const token of ["COLVAR", "PLUMED", "PRINT"]) {
      expect(fa.mdInspect.cvColvarSummary).toContain(token);
    }
    expect(fa.mdInspect.cvTitleTemplate).toContain("CV");
    expect(fa.mdInspect.studyRdfTitleTemplate).toContain("MD-4");
    expect(fa.mdInspect.studyDihedralTitle).toContain("MD-4");

    // every multi-slot template carries every positional placeholder in
    // BOTH locales (the Persian reorders freely around them)
    for (const [key, slots] of [
      ["bundleSummaryTemplate", 1],
      ["firstLastRowTemplate", 1],
      ["lastRowTemplate", 1],
      ["rmsfCurveTitleTemplate", 1],
      ["rdfTitleTemplate", 5],
      ["dihedralTitleTemplate", 1],
      ["xvgTitleTemplate", 2],
      ["anmTitleTemplate", 3],
      ["pcaTitleTemplate", 3],
      ["pcaPreviewNoteTemplate", 2],
      ["hbondTitleTemplate", 6],
      ["hbondZeroNoteTemplate", 2],
      ["plifTitleTemplate", 4],
      ["cvTitleTemplate", 4],
      ["studyTitleTemplate", 2],
      ["studyRdfTitleTemplate", 1],
    ] as const) {
      for (let slot = 0; slot < slots; slot += 1) {
        expect(en.mdInspect[key]).toContain(`{${slot}}`);
        expect(fa.mdInspect[key]).toContain(`{${slot}}`);
      }
    }

    // the Persian is real Persian (every value carries Arabic-script
    // characters)
    for (const key of Object.keys(fa.mdInspect)) {
      expect(
        fa.mdInspect[key as keyof typeof fa.mdInspect],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the pre-run pointer)
    expect(fa.mdInspect.emptyState).toBe(
      "اول یک تحلیل را اجرا کنید (مرحلهٔ چهارم)",
    );
  });
});
