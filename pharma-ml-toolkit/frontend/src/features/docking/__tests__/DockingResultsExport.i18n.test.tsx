import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r547 — the Inspect Poses + Analyze Interactions +
 * Visualize + Export stages' lane, the Docking workspace opening, the
 * thirty-rounds firing continuing) — the four closing stages ride the
 * live locale through the ``dockingResultsExport`` branch: the Vina-log
 * card and the poses-vs-control lane, the AutoDock4 DLG card, the
 * contact-atoms card with its editors and the PLIF caption, the RMSD /
 * ligand-efficiency / consensus cards, the Visualize stage with its
 * 3D lane, and the Export stage with its workflow artifacts card.
 * Every VALUE stays machine — the engine-log examples, the
 * mode/affinity/rmsd_ub/rmsd_lb and rank/lowest_energy/mean_energy/
 * num_in_cluster headers, the contact columns, the PLIF matrix
 * headers, the SMILES label, the e.g. 1, 1 example, the artifact
 * identity lines, the digest spans, the bare-route spans, and the
 * csv/tsv/xlsx format tokens — so only the chrome localizes; the
 * machine tokens (Vina, AutoDock4, DLG, PDBQT, PLIF, RMSD, kcal/mol,
 * CSV, sha256, POST /api/v1/...) stay Latin inside the Persian prose.
 * Services are mocked at the network boundary only; the page, its
 * state machines, and the DOM are the real ones.
 */

const dockingMocks = vi.hoisted(() => ({
  engines: vi.fn(),
  dockstringTargets: vi.fn(),
  parseVina: vi.fn(),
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
      parseVina: dockingMocks.parseVina,
    },
  };
});

const jobsMocks = vi.hoisted(() => ({
  status: vi.fn(),
  cancel: vi.fn(),
  list: vi.fn(),
  result: vi.fn(),
}));

vi.mock("@/services/jobs/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/jobs/client")>();
  return {
    ...actual,
    jobsApi: {
      ...actual.jobsApi,
      status: jobsMocks.status,
      cancel: jobsMocks.cancel,
      list: jobsMocks.list,
      result: jobsMocks.result,
    },
  };
});

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

const artifactsMocks = vi.hoisted(() => ({ download: vi.fn(), list: vi.fn() }));
vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: artifactsMocks.download, list: artifactsMocks.list },
}));

const samplesMocks = vi.hoisted(() => ({ list: vi.fn(), preview: vi.fn(), load: vi.fn() }));
vi.mock("@/services/samples/client", () => ({
  samplesApi: {
    list: samplesMocks.list,
    preview: samplesMocks.preview,
    load: samplesMocks.load,
  },
}));

const systemMocks = vi.hoisted(() => ({ computeDevices: vi.fn() }));
vi.mock("@/services/system/client", () => ({
  systemApi: { computeDevices: systemMocks.computeDevices },
}));

/** The backend's own Vina parse answer (the machine payload). */
const VINA_PARSE = {
  n_poses: 2,
  poses: [
    { mode: 1, affinity: -6.3, rmsd_ub: 0, rmsd_lb: 0 },
    { mode: 2, affinity: -5.1, rmsd_ub: 1.8, rmsd_lb: 0.9 },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  dockingMocks.engines.mockResolvedValue({
    engines: [],
    platform: "test",
    dockstring: { n_targets: 0, objectives: [] },
  });
  dockingMocks.dockstringTargets.mockResolvedValue({ total: 0, targets: [] });
  jobsMocks.status.mockResolvedValue(null);
  jobsMocks.list.mockResolvedValue({ jobs: [] });
  artifactsMocks.list.mockResolvedValue([]);
  samplesMocks.list.mockResolvedValue({ samples: [] });
  systemMocks.computeDevices.mockRejectedValue(new Error("compute offline"));
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the Inspect Poses + Analyze Interactions + Visualize + Export stages under the live locale (phase 6 r547)", () => {
  it("renders the Inspect Poses stage's chrome from the dictionary with the machine cards standing", async () => {
    await renderAtStage("Inspect Poses");

    // the two log cards ride the dictionary (the English values are
    // the pre-flight literals verbatim)
    expect(screen.getByText(en.dockingResultsExport.vinaLogTitle)).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingResultsExport.vinaLogDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingResultsExport.dlgLogTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingResultsExport.dlgLogDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("mode | affinity | dist from best mode"),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("CLUSTERING HISTOGRAM"),
    ).toBeInTheDocument();

    // the parse pairs and the sample loaders ride the dictionary
    expect(
      screen.getByRole("button", { name: en.dockingResultsExport.parseVinaButton }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: en.dockingResultsExport.parseDlgButton }),
    ).toBeDisabled();
    expect(
      screen.getAllByRole("button", {
        name: en.dockingResultsExport.loadSampleButton,
      }),
    ).toHaveLength(2);

    // the figure lane rides the dictionary around the machine format
    // tokens
    expect(
      screen.getByText(en.dockingResultsExport.figureFormatLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", {
        name: en.dockingResultsExport.figuresFormatAria,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "PNG" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.dockingResultsExport.energyButton }),
    ).toBeDisabled();
    expect(
      screen.getByText(en.dockingResultsExport.energyRouteNote),
    ).toHaveTextContent("POST /api/v1/docking/figures/energy-distribution");
    // no parse request yet — the lane never fires un-armed
    expect(dockingMocks.parseVina).not.toHaveBeenCalled();
  });

  it("drives the Vina parse: the machine payload renders under the machine headers", async () => {
    dockingMocks.parseVina.mockResolvedValue(VINA_PARSE);
    await renderAtStage("Inspect Poses");
    await userEvent.type(
      screen.getByPlaceholderText("mode | affinity | dist from best mode"),
      "mode | affinity | dist from best mode\n   1       -6.3      0  0",
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.dockingResultsExport.parseVinaButton }),
    );

    // the request the service receives stays machine (the pasted log)
    expect(dockingMocks.parseVina).toHaveBeenCalledWith(
      "mode | affinity | dist from best mode\n   1       -6.3      0  0",
    );

    // the machine report line + the parser's own headers + the values
    expect(
      await screen.findByText(/2 poses parsed/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "mode" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "affinity" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "rmsd_ub" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: "rmsd_lb" }),
    ).toBeInTheDocument();
    expect(screen.getByText("-6.3000")).toBeInTheDocument();
    expect(screen.getByText("1.8000")).toBeInTheDocument();

    // the pose-scores caption rides the dictionary; the chart stub
    // keeps its own machine aria (the component-local lane)
    expect(
      screen.getByText(en.dockingResultsExport.poseScoresCaption),
    ).toBeInTheDocument();
    expect(screen.getAllByTestId("plotly-stub").length).toBeGreaterThan(0);
  });

  it("renders the Analyze Interactions stage's chrome from the dictionary with the machine cards standing", async () => {
    await renderAtStage("Analyze Interactions");

    // the contacts card rides the dictionary with its editors
    expect(
      screen.getByText(en.dockingResultsExport.contactsTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingResultsExport.contactsDescription),
    ).toHaveTextContent("ContactAtomSpec");
    expect(
      screen.getByText(en.dockingResultsExport.ligandAtomsLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: en.dockingResultsExport.parseLigandRowsButton,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: en.dockingResultsExport.contactsButton,
      }),
    ).toBeDisabled();
    expect(
      screen.getByText(en.dockingResultsExport.contactsRouteNote),
    ).toHaveTextContent("POST /api/v1/docking/contacts");

    // the RMSD card rides the dictionary; the bare SMILES label and
    // the bare-route span stay machine (never localized)
    expect(
      screen.getByText(en.dockingResultsExport.rmsdTitle),
    ).toBeInTheDocument();
    expect(screen.getByText("SMILES")).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingResultsExport.rmsdButton),
    ).toBeInTheDocument();
    expect(
      screen.getByText("POST /api/v1/docking/pose-rmsd"),
    ).toBeInTheDocument();

    // the ligand-efficiency + consensus cards ride the dictionary
    expect(
      screen.getByText(en.dockingResultsExport.leTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingResultsExport.useBestButton),
    ).toBeDisabled();
    expect(
      screen.getByRole("columnheader", {
        name: en.dockingResultsExport.consensusHeaderColumn,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", {
        name: en.dockingResultsExport.consensusHeaderInclude,
      }),
    ).toBeInTheDocument();
    expect(screen.getAllByText(en.dockingResultsExport.consensusLowerOption).length).toBeGreaterThan(0);
    expect(screen.getAllByText(en.dockingResultsExport.consensusHigherOption).length).toBeGreaterThan(0);
    expect(screen.getByPlaceholderText("e.g. 1, 1")).toBeInTheDocument();
    expect(
      screen.getByText("POST /api/v1/docking/scoring/ligand-efficiency"),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the interactions chrome follows, the tokens stay Latin", async () => {
    await renderAtStage("Analyze Interactions");

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the chrome follows the Persian branch
    expect(
      screen.getByText(fa.dockingResultsExport.contactsTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.dockingResultsExport.contactsTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fa.dockingResultsExport.contactsButton,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.dockingResultsExport.consensusDescription),
    ).toHaveTextContent("consensus_breakdown");
    expect(
      screen.getByText(fa.dockingResultsExport.consensusWeightsLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.dockingResultsExport.rmsdPosesLabel),
    ).toBeInTheDocument();
    // the machine tokens stay Latin inside the Persian prose; the
    // consensus-weights placeholder follows the locale (the r562-591
    // aria long-tail class)
    expect(screen.getByText("SMILES")).toBeInTheDocument();
    expect(
      screen.getByText("POST /api/v1/docking/pose-rmsd"),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(fa.dockingResultsExport.consensusWeightsPlaceholder),
    ).toBeInTheDocument();
    expect(
      screen.getByText("POST /api/v1/docking/scoring/ligand-efficiency"),
    ).toBeInTheDocument();
  });

  it("drives the three closing stages in Persian from the start with the machine tokens standing", async () => {
    getSettingsStore().update({ language: "fa" });
    await renderAtStage(fa.stageVocabulary["molecular-docking"]["poses"].label);

    // the Persian poses stage: the chrome rides the branch; the parse
    // pairs stay honestly disabled over the empty textareas
    expect(
      screen.getByText(fa.dockingResultsExport.vinaLogTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.dockingResultsExport.vinaLogTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.dockingResultsExport.parseVinaButton }),
    ).toBeDisabled();
    expect(
      screen.getByText(fa.dockingResultsExport.posesControlRouteNote),
    ).toHaveTextContent("POST /api/v1/docking/figures/poses-vs-control");
    expect(
      screen.getByText(fa.dockingResultsExport.dlgLogDescription),
    ).toHaveTextContent("CLUSTERING");

    await gotoStage(fa.stageVocabulary["molecular-docking"]["visualize"].label);
    expect(
      screen.getByRole("button", {
        name: fa.dockingResultsExport.poseFigureButton,
      }),
    ).toBeDisabled();
    expect(
      screen.getByText(fa.dockingResultsExport.figureRouteNote),
    ).toHaveTextContent("POST /api/v1/artifacts/figure");
    expect(
      screen.getByText(fa.dockingResultsExport.poseFigureEmptyNote),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: fa.dockingResultsExport.ligand3dLoadButton,
      }),
    ).toBeDisabled();
    expect(
      screen.getByText(fa.dockingResultsExport.ligand3dEmptyNote),
    ).toHaveTextContent("PDBQT");

    await gotoStage(fa.stageVocabulary["molecular-docking"]["export"].label);
    // the rows select rides the Persian option prose; the format
    // tokens stay machine
    expect(
      screen.getByRole("combobox", { name: fa.dockingResultsExport.exportRowsLabel }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: fa.dockingResultsExport.exportOptionPoses }),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "csv" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.dockingResultsExport.exportButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.dockingResultsExport.exportEmptyNote),
    ).toHaveTextContent("digest");
    // the workflow artifacts card rides the Persian title over the
    // machine workflow id
    expect(
      screen.getByText(fa.dockingResultsExport.artifactsCardTitle),
    ).toBeInTheDocument();
  });

  it("renders the machine error string verbatim through the shared error banner", async () => {
    dockingMocks.parseVina.mockRejectedValue(
      new Error("the pasted log carries no pose table"),
    );
    await renderAtStage("Inspect Poses");
    await userEvent.type(
      screen.getByPlaceholderText("mode | affinity | dist from best mode"),
      "junk",
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.dockingResultsExport.parseVinaButton }),
    );

    // the backend's own error string stays machine, verbatim
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("the pasted log carries no pose table");
  });
});

describe("the r547 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales", () => {
    expect(Object.keys(fa.dockingResultsExport).sort()).toEqual(
      Object.keys(en.dockingResultsExport).sort(),
    );
    // the frozen English anchors (the pre-flight literals verbatim)
    expect(en.dockingResultsExport.parseVinaButton).toBe("Parse Vina log");
    expect(en.dockingResultsExport.parseDlgButton).toBe("Parse DLG log");
    expect(en.dockingResultsExport.loadSampleButton).toBe("Load sample");
    expect(en.dockingResultsExport.poseScoresCaption).toBe(
      "pose scores — affinity per mode (kcal/mol)",
    );
    expect(en.dockingResultsExport.contactsButton).toBe(
      "Compute contacts + PLIF",
    );
    expect(en.dockingResultsExport.consensusLowerOption).toBe(
      "lower is better",
    );
    expect(en.dockingResultsExport.exportButton).toBe("Export rows");
    expect(en.dockingResultsExport.exportRouteTemplate).toBe(
      "POST /api/v1/visualization/table — {0} rows · the backend's own 5000-row cap mirrored client-side",
    );
    expect(en.dockingResultsExport.artifactsCardTitle).toBe(
      "Docking workflow artifacts",
    );
    // the machine tokens stay Latin inside the Persian prose
    expect(fa.dockingResultsExport.vinaLogDescription).toContain("PDBQT");
    expect(fa.dockingResultsExport.dlgLogDescription).toContain("CLUSTERING");
    expect(fa.dockingResultsExport.contactsDescription).toContain(
      "ContactAtomSpec",
    );
    expect(fa.dockingResultsExport.leDescription).toContain(
      "ligand_efficiency",
    );
    expect(fa.dockingResultsExport.consensusDescription).toContain(
      "consensus_breakdown",
    );
    expect(fa.dockingResultsExport.energyRouteNote).toContain(
      "POST /api/v1/docking/figures/energy-distribution",
    );
    expect(fa.dockingResultsExport.exportRouteTemplate).toContain(
      "POST /api/v1/visualization/table",
    );
    // identical slot sets both locales (the one template)
    expect(en.dockingResultsExport.exportRouteTemplate).toContain("{0}");
    expect(fa.dockingResultsExport.exportRouteTemplate).toContain("{0}");
    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.dockingResultsExport)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
    // one Persian anchor pinned literally (the parse button)
    expect(fa.dockingResultsExport.parseVinaButton).toBe("تجزیهٔ گزارشِ Vina");
  });
});
