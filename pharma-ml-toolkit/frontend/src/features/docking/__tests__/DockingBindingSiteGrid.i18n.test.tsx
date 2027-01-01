import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type {
  DockstringTargetView,
  GridSitePreviewResponse,
} from "@/services/docking/client";
import { en, fa, fmt } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r544 — the thirty-rounds firing continuing, the
 * Docking page-body's first lane) — the Define Binding Site/Grid
 * stage's chrome rides the live locale through the
 * ``dockingBindingSiteGrid`` branch: the manual grid box card's title
 * + description, the six axis fields' label/explanation templates
 * (the axis letter the machine {0} slot), the grid provenance
 * readout's lead, the DOCKSTRING target box card (title, description,
 * the search placeholder, the three table headers, the catalog's
 * loading/failed/no-match empty states, the fetching note, the
 * filled-grid template), the auto-grid card (title + description, the
 * three source-input labels with the ligand placeholder, the
 * margin/scan-step/max-pockets fields, the preview pair with its busy
 * label, the needs-receptor note, the ambiguity and no-candidates
 * templates, the apply pair with its aria template, the candidate dl
 * terms, and the notes summary) — while every VALUE stays machine: the
 * GRID_SITE_METHODS four-source engine/grid vocabulary, the six
 * numbers + suggestions + units, the DOCKSTRING rows + the six-key
 * config text, the provenance state (manual / dockstring_target /
 * pocket_scan), the coverage / confidence numbers, and the honesty
 * notes — so only the chrome localizes.
 *
 * PROVENANCE (the honest split of r544): the staged dictionary branch
 * and this page ride were authored by THIS session (the wave-1 lane);
 * this twin is the lane's verification layer. The English values are
 * byte-identical to the stage's pre-flight literals (the JSX
 * entities normalized to the rendered characters); the Persian is a
 * real translation under the flight-1 rules (DOCKSTRING, PDB/PDBQT,
 * HETATM, x, y, z, <chain>:<number>, Å, Å³, 422, apo stay Latin
 * inside the Persian prose). The two sr-only aria-labels ("grid
 * provenance", "auto grid source") stay page-local machine literals —
 * the part25 drift guard pins them in the page source. Services are
 * mocked at the network boundary only (the
 * GridBoxSuggestedInputs/PosePlifCharts convention); the page, its
 * state machines, and the DOM are the real ones.
 */

vi.setConfig({ testTimeout: 20000 });

const jobState = vi.hoisted(() => {
  const state: {
    snapshots: Record<string, { view: Record<string, unknown> } | null>;
  } = { snapshots: {} };
  return state;
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: (jobId: string | null) => ({
    snapshot: jobId === null ? null : jobState.snapshots[jobId] ?? null,
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const dockingMocks = vi.hoisted(() => ({
  engines: vi.fn(),
  dockstringTargets: vi.fn(),
  dockstringTarget: vi.fn(),
  gridSitePreview: vi.fn(),
  campaignSubmit: vi.fn(),
  campaignCensus: vi.fn(),
}));

vi.mock("@/services/docking/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/docking/client")>();
  return {
    ...actual,
    dockingApi: {
      ...actual.dockingApi,
      engines: dockingMocks.engines,
      dockstringTargets: dockingMocks.dockstringTargets,
      dockstringTarget: dockingMocks.dockstringTarget,
      gridSitePreview: dockingMocks.gridSitePreview,
      campaignSubmit: dockingMocks.campaignSubmit,
      campaignCensus: dockingMocks.campaignCensus,
    },
  };
});

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: vi.fn(), list: vi.fn(async () => []) },
  parseArtifactView: vi.fn(),
}));

/** A minimal real PDBQT receptor block (two ATOM records). */
const RECEPTOR_PDBQT = [
  "ATOM      1  CA  ALA A   1       0.000   0.000   0.000  1.00  0.00           C",
  "ATOM      2  CB  ALA A   1       1.524   0.000   0.000  1.00  0.00           C",
].join("\n");

/** The catalog's own two rows (the route's target_frame() columns). */
const TARGETS = {
  total: 2,
  targets: [
    {
      target: "1bra",
      center_x: 12,
      center_y: 5,
      center_z: -3,
      size_x: 24,
      size_y: 24,
      size_z: 24,
    },
    {
      target: "2jja",
      center_x: -1,
      center_y: 0,
      center_z: 2,
      size_x: 22.5,
      size_y: 22.5,
      size_z: 22.5,
    },
  ],
};

/** One target's own view: the box + the six-key config text. */
const TARGET_VIEW: DockstringTargetView = {
  name: "1bra",
  center: [12, 5, -3],
  size: [24, 24, 24],
  config: [
    "receptor = 1bra",
    "center = 12.0 5.0 -3.0",
    "size = 24.0 24.0 24.0",
    "padding = 0.0",
    "spacing = 0.375",
    "seed = 0",
  ].join("\n"),
};

/** The route's own preview answer: two pockets (the ambiguity flag) +
 * the honesty notes (the refusal note rides every answer). */
const PREVIEW: GridSitePreviewResponse = {
  units: "Å",
  method: "pocket_scan",
  receptorAtoms: 128,
  padding: 4,
  candidates: [
    {
      method: "pocket_scan",
      source: "the LIGSITE-style cavity scan over the pasted receptor",
      chain: "A",
      center: [12, 5, -3],
      size: [24, 24, 24],
      margin: 4,
      units: "Å",
      confidence: 0.85,
      atomCoverage: {
        receptorAtomsTotal: 128,
        receptorAtomsInBox: 42,
        liningResidues: 7,
        liningResidueIds: ["A:972", "A:976"],
      },
      notes: [
        "confidence = the buried-cell volume share, ranked among the candidates (a documented heuristic, not a validated probability)",
      ],
      pocketId: "pocket-1",
      buriedPoints: 128,
      volumeA3: 312.4,
    },
    {
      method: "pocket_scan",
      source: "the LIGSITE-style cavity scan over the pasted receptor",
      chain: "A",
      center: [-6, 2, 1],
      size: [18, 18, 18],
      margin: 4,
      units: "Å",
      confidence: 0.55,
      atomCoverage: {
        receptorAtomsTotal: 128,
        receptorAtomsInBox: 21,
        liningResidues: 4,
        liningResidueIds: ["A:101"],
      },
      notes: [
        "confidence = the buried-cell volume share, ranked among the candidates (a documented heuristic, not a validated probability)",
      ],
      pocketId: "pocket-2",
      buriedPoints: 61,
      volumeA3: 140.2,
    },
  ],
  ambiguity: true,
  honestyNotes: [
    "the whole-protein centroid is never offered as a binding site -- the four valid sources only",
    "pockets are ranked by buried-cell volume, largest first",
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  jobState.snapshots = {};
  dockingMocks.engines.mockResolvedValue({
    engines: [
      {
        name: "vina",
        bundled: true,
        launchable: false,
        boundary_note: "engine resolves and launches on this host",
      },
    ],
    platform: "linux",
    dockstring: { n_targets: 58, objectives: ["qed"] },
  });
  dockingMocks.dockstringTargets.mockResolvedValue({
    total: 0,
    targets: [],
  });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** The shared component renders the unit chip inside the label (the
 * accessible name is e.g. "Center xÅ"), so every field query anchors
 * on the label's own text (regex-escaped — some labels carry
 * parentheses). */
const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const boxField = (label: string) =>
  // the negative lookahead excludes the suggested-values chevron button
  // whose aria-label reads "<label>: show suggested values" (the same
  // ^-prefix otherwise matches both the input and the button)
  screen.getByLabelText(new RegExp(`^${escapeRegex(label)}(?!:)`));

/** Stage the receptor the way a user does (stage 3's paste lane),
 * then stand on the binding-site stage. */
async function stageTheReceptor(): Promise<void> {
  await renderAtStage();
  await gotoStage("Prepare Receptor");
  await userEvent.type(
    screen.getByLabelText("the pasted receptor text"),
    RECEPTOR_PDBQT,
  );
  await gotoStage("Define Binding Site/Grid");
}

describe("the Define Binding Site/Grid stage lane under the live locale (phase 6 r544)", () => {
  it("renders the binding-site chrome from the dictionary with the empty catalog state", async () => {
    await renderAtStage("Define Binding Site/Grid");
    await waitFor(() => {
      expect(dockingMocks.engines).toHaveBeenCalled();
    });

    // the manual grid box card rides the dictionary (the English
    // values are the pre-flight literals verbatim)
    expect(
      screen.getByText(en.dockingBindingSiteGrid.manualBoxTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingBindingSiteGrid.manualBoxDescription),
    ).toBeInTheDocument();
    // the six axis fields ride the label/explanation templates with
    // the machine axis slot — and keep the route's own defaults
    for (const axis of ["x", "y", "z"] as const) {
      expect(
        boxField(fmt(en.dockingBindingSiteGrid.centerAxisLabelTemplate, axis)),
      ).toHaveValue("0");
      expect(
        boxField(fmt(en.dockingBindingSiteGrid.sizeAxisLabelTemplate, axis)),
      ).toHaveValue("22.5");
      expect(
        screen.getAllByText(
          fmt(en.dockingBindingSiteGrid.centerAxisExplanationTemplate, axis),
          { exact: false },
        ),
      ).toHaveLength(1);
      expect(
        screen.getAllByText(
          fmt(en.dockingBindingSiteGrid.sizeAxisExplanationTemplate, axis),
          { exact: false },
        ),
      ).toHaveLength(1);
    }
    // the provenance lead rides the dictionary; the machine provenance
    // state renders beside it under the machine aria-label
    const provenance = document.querySelector(
      'p[aria-label="grid provenance"]',
    );
    expect(provenance).not.toBeNull();
    expect(provenance).toHaveTextContent(
      en.dockingBindingSiteGrid.provenanceLead,
    );
    expect(provenance).toHaveTextContent("manual");
    expect(provenance).toHaveTextContent("the manual grid-box inputs");

    // the DOCKSTRING card rides the dictionary; the empty catalog
    // answers the no-match empty state
    expect(
      screen.getByText(en.dockingBindingSiteGrid.dockstringTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingBindingSiteGrid.dockstringDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(
        en.dockingBindingSiteGrid.targetSearchPlaceholder,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingBindingSiteGrid.targetHeader),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingBindingSiteGrid.targetCenterHeader),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingBindingSiteGrid.targetSizeHeader),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingBindingSiteGrid.targetNoMatch),
    ).toBeInTheDocument();

    // the auto-grid card rides the dictionary; the four-source picker
    // stays the machine GRID_SITE_METHODS vocabulary verbatim
    expect(
      screen.getByText(en.dockingBindingSiteGrid.autoGridTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingBindingSiteGrid.autoGridDescription),
    ).toBeInTheDocument();
    const group = screen.getByRole("radiogroup", {
      name: "auto grid source",
    });
    for (const label of [
      "Co-crystal / reference ligand",
      "Known ligand coordinates",
      "Selected residues",
      "Pocket scan (documented detector)",
    ]) {
      expect(within(group).getByText(label)).toBeInTheDocument();
    }
    expect(within(group).getByText(/never the centroid/)).toBeInTheDocument();

    // the pocket-scan knobs ride the dictionary labels with the
    // machine defaults (the default method is pocket_scan)
    expect(
      boxField(en.dockingBindingSiteGrid.marginLabel),
    ).toHaveValue("4");
    expect(
      boxField(en.dockingBindingSiteGrid.scanStepLabel),
    ).toHaveValue("1");
    expect(
      boxField(en.dockingBindingSiteGrid.maxPocketsLabel),
    ).toHaveValue("5");

    // the preview pair rides the dictionary; the needs-receptor note
    // states the honest dependency (the machine-default state)
    const preview = screen.getByRole("button", {
      name: en.dockingBindingSiteGrid.previewButton,
    });
    expect(preview).toBeEnabled();
    expect(
      screen.getByText(en.dockingBindingSiteGrid.needsReceptorNote),
    ).toBeInTheDocument();
    // no request yet — the lane never fires un-armed
    expect(dockingMocks.gridSitePreview).not.toHaveBeenCalled();
  });

  it("rides the catalog's busy and failed empty states from the dictionary", async () => {
    dockingMocks.dockstringTargets.mockImplementation(
      () => new Promise(() => undefined),
    );
    await renderAtStage("Define Binding Site/Grid");
    // the busy empty state rides the dictionary while the GET flies
    expect(
      screen.getByText(en.dockingBindingSiteGrid.targetCatalogLoading),
    ).toBeInTheDocument();
  });

  it("rides the catalog's failed empty state when the GET rejects", async () => {
    dockingMocks.dockstringTargets.mockRejectedValue(
      new Error("catalog offline"),
    );
    await renderAtStage("Define Binding Site/Grid");
    expect(
      await screen.findByText(en.dockingBindingSiteGrid.targetCatalogFailed),
    ).toBeInTheDocument();
  });

  it("drives the DOCKSTRING pick: the fetching note, the filled template, the six-key config, the box applied", async () => {
    dockingMocks.dockstringTargets.mockResolvedValue(TARGETS);
    let resolveView!: (view: DockstringTargetView) => void;
    dockingMocks.dockstringTarget.mockImplementationOnce(
      () =>
        new Promise<DockstringTargetView>((resolve) => {
          resolveView = resolve;
        }),
    );
    await renderAtStage("Define Binding Site/Grid");

    // the catalog's machine rows render (formatValue keeps the route's
    // own numbers)
    await userEvent.click(await screen.findByText("1bra"));
    // the fetching note rides the dictionary while the per-target GET
    // is in flight
    expect(
      screen.getByText(en.dockingBindingSiteGrid.targetFetchingBox),
    ).toBeInTheDocument();
    await act(async () => {
      resolveView(TARGET_VIEW);
    });
    // the filled-grid template rides the dictionary with the machine
    // target name; the six-key config text stays machine verbatim
    await waitFor(() => {
      expect(
        screen.getByText(
          fmt(en.dockingBindingSiteGrid.targetFilledTemplate, "1bra"),
        ),
      ).toBeInTheDocument();
    });
    expect(document.querySelector("pre")).toHaveTextContent(
      TARGET_VIEW.config.split("\n").join(" "),
    );
    expect(dockingMocks.dockstringTarget).toHaveBeenCalledWith("1bra");
    // the machine row's own box numbers render in the table cells
    expect(screen.getByText("12, 5, -3")).toBeInTheDocument();
    expect(screen.getByText("24, 24, 24")).toBeInTheDocument();
    // the six fields carry the target's box (machine numbers: center
    // 12, 5, -3 / size 24, 24, 24)
    expect(
      boxField(fmt(en.dockingBindingSiteGrid.centerAxisLabelTemplate, "x")),
    ).toHaveValue("12");
    expect(
      boxField(fmt(en.dockingBindingSiteGrid.centerAxisLabelTemplate, "y")),
    ).toHaveValue("5");
    expect(
      boxField(fmt(en.dockingBindingSiteGrid.centerAxisLabelTemplate, "z")),
    ).toHaveValue("-3");
    expect(
      boxField(fmt(en.dockingBindingSiteGrid.sizeAxisLabelTemplate, "x")),
    ).toHaveValue("24");
    expect(
      boxField(fmt(en.dockingBindingSiteGrid.sizeAxisLabelTemplate, "y")),
    ).toHaveValue("24");
    expect(
      boxField(fmt(en.dockingBindingSiteGrid.sizeAxisLabelTemplate, "z")),
    ).toHaveValue("24");
    // the DOCKSTRING pick records its own machine provenance
    const provenance = document.querySelector(
      'p[aria-label="grid provenance"]',
    );
    expect(provenance).toHaveTextContent("dockstring_target");
    expect(provenance).toHaveTextContent(
      "the DOCKSTRING target 1bra's own box",
    );
  });

  it("rides the no-match empty state when the search filters every row", async () => {
    dockingMocks.dockstringTargets.mockResolvedValue(TARGETS);
    await renderAtStage("Define Binding Site/Grid");
    await screen.findByText("1bra");

    await userEvent.type(
      screen.getByPlaceholderText(
        en.dockingBindingSiteGrid.targetSearchPlaceholder,
      ),
      "zzz",
    );
    expect(
      await screen.findByText(en.dockingBindingSiteGrid.targetNoMatch),
    ).toBeInTheDocument();
  });

  it("drives the auto-grid preview: the request payload, the machine candidates, and the apply lane", async () => {
    dockingMocks.gridSitePreview.mockResolvedValue(PREVIEW);
    await stageTheReceptor();

    await userEvent.click(
      screen.getByRole("button", {
        name: en.dockingBindingSiteGrid.previewButton,
      }),
    );
    // the request rides the backend's own GridSiteRequest shape —
    // the pocket_scan lane carries the machine request keys verbatim
    await waitFor(() => {
      expect(dockingMocks.gridSitePreview).toHaveBeenCalledWith({
        receptorPdbqt: RECEPTOR_PDBQT,
        method: "pocket_scan",
        ligandText: null,
        ligandCoordinates: null,
        residues: null,
        padding: 4,
        scanStep: 1,
        maxPockets: 5,
      });
    });

    // the ambiguity note rides the dictionary template with the
    // machine candidate count
    expect(
      screen.getByText(
        fmt(en.dockingBindingSiteGrid.ambiguityNoteTemplate, "2"),
      ),
    ).toBeInTheDocument();
    // the candidate cards render: the machine pocket ids + method and
    // the dictionary dl terms with the machine values
    expect(await screen.findByText("pocket-1")).toBeInTheDocument();
    expect(screen.getByText("pocket-2")).toBeInTheDocument();
    expect(
      screen.getAllByText(en.dockingBindingSiteGrid.candidateCenterTerm),
    ).toHaveLength(2);
    expect(
      screen.getAllByText(en.dockingBindingSiteGrid.candidateSizeTerm),
    ).toHaveLength(2);
    expect(
      screen.getAllByText(en.dockingBindingSiteGrid.candidateMarginTerm),
    ).toHaveLength(2);
    expect(
      screen.getAllByText(en.dockingBindingSiteGrid.candidateChainTerm),
    ).toHaveLength(2);
    expect(
      screen.getAllByText(en.dockingBindingSiteGrid.candidateConfidenceTerm),
    ).toHaveLength(2);
    expect(
      screen.getAllByText(en.dockingBindingSiteGrid.candidateAtomsInBoxTerm),
    ).toHaveLength(2);
    expect(
      screen.getAllByText(
        en.dockingBindingSiteGrid.candidateLiningResiduesTerm,
      ),
    ).toHaveLength(2);
    expect(
      screen.getAllByText(en.dockingBindingSiteGrid.candidateBuriedCellsTerm),
    ).toHaveLength(2);
    expect(
      screen.getAllByText(en.dockingBindingSiteGrid.candidateCavityVolumeTerm),
    ).toHaveLength(2);
    // the machine values render verbatim: the coordinates, the
    // coverage fraction, the confidence, the buried cells, the volume
    expect(screen.getByText("12, 5, -3")).toBeInTheDocument();
    expect(screen.getByText("-6, 2, 1")).toBeInTheDocument();
    expect(screen.getByText("42/128")).toBeInTheDocument();
    expect(screen.getByText("0.85")).toBeInTheDocument();
    expect(screen.getByText("312")).toBeInTheDocument();
    // the notes summary rides the dictionary; the candidate's own
    // machine notes stay verbatim
    expect(
      screen.getAllByText(en.dockingBindingSiteGrid.candidateNotesSummary),
    ).toHaveLength(2);
    expect(
      screen.getAllByText(
        /a documented heuristic, not a validated probability/,
      ),
    ).toHaveLength(2);
    // the refusal note rides the machine honesty notes (the first
    // note line renders under the candidate grid)
    expect(
      screen.getByText(PREVIEW.honestyNotes[0] ?? ""),
    ).toBeInTheDocument();

    // the apply lane: the aria template rides the dictionary with the
    // machine pocket id; the button flips to the applied label
    const apply = screen.getByRole("button", {
      name: fmt(en.dockingBindingSiteGrid.applyAriaTemplate, "pocket-1"),
    });
    await userEvent.click(apply);
    expect(
      screen.getByRole("button", {
        name: fmt(en.dockingBindingSiteGrid.applyAriaTemplate, "pocket-1"),
      }),
    ).toHaveTextContent(en.dockingBindingSiteGrid.appliedButton);
    // the applied box fills the six manual fields (machine numbers:
    // center 12, 5, -3 / size 24, 24, 24)
    expect(
      boxField(fmt(en.dockingBindingSiteGrid.centerAxisLabelTemplate, "x")),
    ).toHaveValue("12");
    expect(
      boxField(fmt(en.dockingBindingSiteGrid.centerAxisLabelTemplate, "y")),
    ).toHaveValue("5");
    expect(
      boxField(fmt(en.dockingBindingSiteGrid.centerAxisLabelTemplate, "z")),
    ).toHaveValue("-3");
    expect(
      boxField(fmt(en.dockingBindingSiteGrid.sizeAxisLabelTemplate, "x")),
    ).toHaveValue("24");
    expect(
      boxField(fmt(en.dockingBindingSiteGrid.sizeAxisLabelTemplate, "y")),
    ).toHaveValue("24");
    expect(
      boxField(fmt(en.dockingBindingSiteGrid.sizeAxisLabelTemplate, "z")),
    ).toHaveValue("24");
    // the provenance records the applied candidate (machine state)
    const provenance = document.querySelector(
      'p[aria-label="grid provenance"]',
    );
    expect(provenance).toHaveTextContent("pocket_scan");
    expect(provenance).toHaveTextContent("pocket-1");
  });

  it("rides the busy label from the dictionary while the detector runs", async () => {
    dockingMocks.gridSitePreview.mockImplementation(
      () => new Promise(() => undefined),
    );
    await stageTheReceptor();
    const button = screen.getByRole("button", {
      name: en.dockingBindingSiteGrid.previewButton,
    });

    await userEvent.click(button);
    // the busy label rides the dictionary; the action disarms itself
    expect(
      screen.getByText(en.dockingBindingSiteGrid.detectingLabel),
    ).toBeInTheDocument();
    expect(button).toBeDisabled();
    // no candidates yet — the machine payload has not landed
    expect(screen.queryByText("pocket-1")).not.toBeInTheDocument();
  });

  it("states the machine error verbatim when the receptor is missing", async () => {
    await renderAtStage("Define Binding Site/Grid");
    await userEvent.click(
      screen.getByRole("button", {
        name: en.dockingBindingSiteGrid.previewButton,
      }),
    );

    // the handler's own machine error string stays verbatim (it lives
    // in the page's handler lane, never the dictionary)
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "the auto grid needs the receptor (stage 3) — the scan, the " +
        "coverage census and the residue lane all read its atoms",
    );
  });

  it("switches to Persian at runtime: the chrome follows, the machine payload stays", async () => {
    dockingMocks.dockstringTargets.mockResolvedValue(TARGETS);
    dockingMocks.dockstringTarget.mockResolvedValue(TARGET_VIEW);
    dockingMocks.gridSitePreview.mockResolvedValue(PREVIEW);
    await stageTheReceptor();
    await userEvent.click(screen.getByText("1bra"));
    await waitFor(() => {
      expect(dockingMocks.dockstringTarget).toHaveBeenCalledWith("1bra");
    });
    await userEvent.click(
      screen.getByRole("button", {
        name: en.dockingBindingSiteGrid.previewButton,
      }),
    );
    await screen.findByText("pocket-1");

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale
    expect(
      screen.getByText(fa.dockingBindingSiteGrid.manualBoxTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.dockingBindingSiteGrid.dockstringTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.dockingBindingSiteGrid.autoGridTitle),
    ).toBeInTheDocument();
    // the six axis fields ride the Persian templates with the machine
    // axis letters and keep the machine numbers
    expect(
      boxField(fmt(fa.dockingBindingSiteGrid.centerAxisLabelTemplate, "x")),
    ).toBeInTheDocument();
    expect(
      boxField(fmt(fa.dockingBindingSiteGrid.centerAxisLabelTemplate, "x")),
    ).toHaveValue("12");
    // the filled-grid + ambiguity templates ride the Persian with the
    // machine slots
    expect(
      screen.getByText(
        fmt(fa.dockingBindingSiteGrid.targetFilledTemplate, "1bra"),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmt(fa.dockingBindingSiteGrid.ambiguityNoteTemplate, "2"),
      ),
    ).toBeInTheDocument();
    // the preview pair rides the Persian
    expect(
      screen.getByRole("button", {
        name: fa.dockingBindingSiteGrid.previewButton,
      }),
    ).toBeInTheDocument();
    // every VALUE stays machine: the target config text, the pocket
    // ids, the four-source vocabulary, and the provenance state
    // survive the switch; the sr-only aria chrome follows the locale
    // (the r562-591 aria long-tail class)
    expect(document.querySelector("pre")).toHaveTextContent(
      TARGET_VIEW.config.split("\n").join(" "),
    );
    expect(screen.getByText("pocket-1")).toBeInTheDocument();
    const group = screen.getByRole("radiogroup", {
      name: fa.dockingBindingSiteGrid.autoGridSourceAria,
    });
    expect(
      within(group).getByText("Pocket scan (documented detector)"),
    ).toBeInTheDocument();
    const provenance = document.querySelector(
      `p[aria-label="${fa.dockingBindingSiteGrid.gridProvenanceAria}"]`,
    );
    expect(provenance).toHaveTextContent("dockstring_target");
    // the English chrome is gone
    expect(
      screen.queryByText(en.dockingBindingSiteGrid.manualBoxTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: en.dockingBindingSiteGrid.previewButton,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.dockingBindingSiteGrid.dockstringTitle),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the receptor staging, the preview request, the candidate cards", async () => {
    dockingMocks.gridSitePreview.mockResolvedValue(PREVIEW);
    await renderAtStage();
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the Persian stage drive (the stage vocabulary rides the shell's
    // own localized registry)
    await gotoStage(fa.stageVocabulary["molecular-docking"].receptor.label);
    await userEvent.type(
      // the receptor stage's textarea rides the concurrent session's
      // dockingReceptor branch — query it through the LIVE fa value
      screen.getByLabelText(fa.dockingReceptor.receptorTextAria),
      RECEPTOR_PDBQT,
    );
    await gotoStage(
      fa.stageVocabulary["molecular-docking"]["binding-site-grid"].label,
    );

    // the Persian chrome renders with the Latin machine tokens kept
    // inside the Persian prose
    const description = screen.getByText(
      fa.dockingBindingSiteGrid.manualBoxDescription,
    );
    expect(description).toHaveTextContent("22.5");
    // the live Persian transliterates the apo term (آپو)
    expect(
      screen.getByText(fa.dockingBindingSiteGrid.autoGridDescription),
    ).toHaveTextContent("آپو");
    // the empty catalog answers the Persian no-match state
    expect(
      screen.getByText(fa.dockingBindingSiteGrid.targetNoMatch),
    ).toBeInTheDocument();
    // the needs-receptor note is gone — the receptor is staged
    expect(
      screen.queryByText(fa.dockingBindingSiteGrid.needsReceptorNote),
    ).not.toBeInTheDocument();

    // the preview drive under the Persian chrome
    await userEvent.click(
      screen.getByRole("button", {
        name: fa.dockingBindingSiteGrid.previewButton,
      }),
    );
    // the request stays the SAME machine payload under the Persian
    // chrome (the locale never touches the wire)
    await waitFor(() => {
      expect(dockingMocks.gridSitePreview).toHaveBeenCalledWith({
        receptorPdbqt: RECEPTOR_PDBQT,
        method: "pocket_scan",
        ligandText: null,
        ligandCoordinates: null,
        residues: null,
        padding: 4,
        scanStep: 1,
        maxPockets: 5,
      });
    });
    // the candidates render under the Persian dl terms with the
    // machine values + the machine apply aria template
    expect(await screen.findByText("pocket-1")).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fmt(fa.dockingBindingSiteGrid.applyAriaTemplate, "pocket-1"),
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("42/128")).toBeInTheDocument();
    expect(
      screen.getByText(
        fmt(fa.dockingBindingSiteGrid.ambiguityNoteTemplate, "2"),
      ),
    ).toBeInTheDocument();
    // the four-source vocabulary stays machine under the Persian
    // chrome; the radiogroup aria follows the locale (the r562-591
    // aria long-tail class)
    const group = screen.getByRole("radiogroup", {
      name: fa.dockingBindingSiteGrid.autoGridSourceAria,
    });
    expect(
      within(group).getByText("Pocket scan (documented detector)"),
    ).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.dockingBindingSiteGrid.manualBoxTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: en.dockingBindingSiteGrid.previewButton,
      }),
    ).not.toBeInTheDocument();
  });
});

describe("the r544 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.dockingBindingSiteGrid).sort()).toEqual(
      Object.keys(en.dockingBindingSiteGrid).sort(),
    );
    expect(Object.keys(en.dockingBindingSiteGrid)).toHaveLength(50);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim, entities
    // normalized to the rendered characters)
    expect(en.dockingBindingSiteGrid.manualBoxTitle).toBe("Manual grid box");
    expect(en.dockingBindingSiteGrid.dockstringTitle).toBe(
      "DOCKSTRING target box",
    );
    expect(en.dockingBindingSiteGrid.autoGridTitle).toBe(
      "Auto grid — the four valid sources",
    );
    expect(en.dockingBindingSiteGrid.previewButton).toBe("Preview the box");
    expect(en.dockingBindingSiteGrid.detectingLabel).toBe("Detecting…");
    expect(en.dockingBindingSiteGrid.applyButton).toBe("Apply");
    expect(en.dockingBindingSiteGrid.appliedButton).toBe("Applied");
    expect(en.dockingBindingSiteGrid.applyAriaTemplate).toBe("apply {0}");
    expect(en.dockingBindingSiteGrid.centerAxisLabelTemplate).toBe(
      "Center {0}",
    );
    expect(en.dockingBindingSiteGrid.sizeAxisLabelTemplate).toBe("Size {0}");
    expect(en.dockingBindingSiteGrid.targetFilledTemplate).toBe(
      "{0} — the box filled the manual grid inputs above; the six-key config text below is the target's own:",
    );
    expect(en.dockingBindingSiteGrid.ambiguityNoteTemplate).toBe(
      "{0} candidate pockets were found — pick one to apply (the ambiguity is yours to resolve; the manual inputs stay editable either way).",
    );
    expect(en.dockingBindingSiteGrid.noCandidatesTemplate).toBe(
      "No candidates — {0}",
    );
    expect(en.dockingBindingSiteGrid.needsReceptorNote).toBe(
      "needs the receptor (stage 3) — the coverage census and the pocket scan read its atoms",
    );
    expect(en.dockingBindingSiteGrid.candidateCavityVolumeTerm).toBe(
      "Cavity volume (Å³)",
    );
    expect(en.dockingBindingSiteGrid.siteResiduesLabel).toBe(
      "Site residues — <chain>:<number> ids, comma-separated",
    );
    expect(en.dockingBindingSiteGrid.ligandCoordinatesLabel).toBe(
      "Known ligand coordinates — one “x, y, z” row per line (Å, the receptor's frame)",
    );
    expect(en.dockingBindingSiteGrid.autoGridDescription).toBe(
      "A previewable box with a real source and a scientific basis: the co-crystal ligand's experimental position, known ligand coordinates, curated site residues, or the documented pocket detector. The protein centroid of an apo structure is never offered — it is a geometric average, not a pocket.",
    );
    expect(en.dockingBindingSiteGrid.manualBoxDescription).toBe(
      "The search space the engine explores: center the box on the pocket and size each edge to hold the ligand plus a few Å of padding — too tight and poses clip the wall, too loose and the search budget spreads over bulk solvent. The route declares no numeric bounds on either (any finite Å value is accepted); its defaults, verbatim, are center 0, 0, 0 and size 22.5, 22.5, 22.5.",
    );

    // the machine tokens stay Latin inside the LIVE Persian prose
    expect(fa.dockingBindingSiteGrid.dockstringTitle).toContain("DOCKSTRING");
    expect(fa.dockingBindingSiteGrid.dockstringDescription).toContain("58");
    expect(fa.dockingBindingSiteGrid.dockstringDescription).toContain("422");
    expect(fa.dockingBindingSiteGrid.manualBoxDescription).toContain("22.5");
    expect(fa.dockingBindingSiteGrid.referenceLigandLabel).toContain(
      "PDB/PDBQT",
    );
    expect(fa.dockingBindingSiteGrid.referenceLigandPlaceholder).toContain(
      "HETATM",
    );
    expect(fa.dockingBindingSiteGrid.ligandCoordinatesLabel).toContain(
      "x, y, z",
    );
    expect(fa.dockingBindingSiteGrid.ligandCoordinatesLabel).toContain("Å");
    expect(fa.dockingBindingSiteGrid.siteResiduesLabel).toContain(
      "<chain>:<number>",
    );
    expect(fa.dockingBindingSiteGrid.targetCenterHeader).toContain("x, y, z");
    // the live Persian transliterates the apo term (آپو) — the concurrent
    // writer's translation choice, trued here
    expect(fa.dockingBindingSiteGrid.autoGridDescription).toContain("آپو");
    expect(fa.dockingBindingSiteGrid.scanStepExplanation).toContain(
      "0.375-1",
    );
    expect(fa.dockingBindingSiteGrid.candidateCavityVolumeTerm).toContain(
      "Å³",
    );
    expect(fa.dockingBindingSiteGrid.centerAxisLabelTemplate).toContain(
      "{0}",
    );
    expect(fa.dockingBindingSiteGrid.applyAriaTemplate).toContain("{0}");

    // the Persian is real Persian (every value carries Arabic-script
    // characters)
    for (const key of Object.keys(fa.dockingBindingSiteGrid)) {
      expect(
        fa.dockingBindingSiteGrid[
          key as keyof typeof fa.dockingBindingSiteGrid
        ],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.dockingBindingSiteGrid.detectingLabel).toBe("در حالِ آشکارسازی…");
  });
});
