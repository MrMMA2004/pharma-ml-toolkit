import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r584 — the aria/placeholder long tail, the
 * thirty-rounds firing r562-r591) — the Docking page's residual
 * hard-coded aria/placeholder chrome rides the live locale through
 * the page's two existing branches:
 *
 * ``dockingBindingSiteGrid`` (the bindingSiteStrings binding):
 * - ``gridProvenanceAria`` — the provenance readout's sr-only aria
 *   (the pre-flight literal "grid provenance"; the r544 lane's
 *   page-local machine adjudication re-judged dictionary chrome by
 *   this tail lane);
 * - ``autoGridSourceAria`` — the auto-grid picker's radiogroup aria
 *   (the pre-flight literal "auto grid source", same adjudication).
 *
 * ``dockingResultsExport`` (the resultsExportStrings binding):
 * - ``consensusWeightsPlaceholder`` — the consensus-weights input's
 *   placeholder (the pre-flight literal "e.g. 1, 1" — the
 *   auditTrail precedent: the "e.g." PROSE rode, the "1, 1" VALUE
 *   tokens stay machine inside the Persian).
 *
 * The tail's seven placeholder judgments, adjudicated honestly:
 * - "ethanol" (the ligand-name VALUE example) — MACHINE, untouched;
 * - "REMARK  Name = receptor&#10;ATOM      1  CA  ALA A   1 ..." (the
 *   PDBQT payload VALUE the parser reads) — MACHINE;
 * - "A" (the chain VALUE) — MACHINE;
 * - "A:972, A:976, A:992" (the residue-selection VALUE) — MACHINE;
 * - "mode | affinity | dist from best mode" (the Vina log's OWN
 *   table-header line — the verbatim line the route's parser reads,
 *   no prose component to translate) — MACHINE;
 * - "CLUSTERING HISTOGRAM" (the DLG file's OWN section header) —
 *   MACHINE;
 * - "e.g. 1, 1" (prose + VALUE tokens) — CHROME, rode.
 *
 * PROVENANCE (the honest split of r584): the ride (the three
 * attribute swaps inside the Define Binding Site/Grid and Analyze
 * Interactions stage regions of DockingPage.tsx), this twin, and the
 * staged key-appends were authored by the r584 DOCKING-TAIL session;
 * the main session lands the staged dictionaries and verifies
 * tsc/vitest after the wave merges. The English values are
 * byte-identical to the page's pre-flight literals; the Persian is a
 * real translation under the flight-1 rules (the GRID_SITE_METHODS
 * four-source vocabulary, the residue/coordinate VALUE examples, the
 * engine-log lines, and the "1, 1" tokens stay machine). Services
 * are mocked at the network boundary only; the page, its state
 * machines, and the DOM are the real ones.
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
  const actual =
    await importOriginal<typeof import("@/services/jobs/client")>();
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

describe("the docking tail aria/placeholder lane under the live locale (phase 6 r584)", () => {
  it("rides the binding-site stage's two sr-only arias from the dictionary with the machine vocabulary standing", async () => {
    await renderAtStage("Define Binding Site/Grid");
    await waitFor(() => {
      expect(dockingMocks.engines).toHaveBeenCalled();
    });

    // the provenance readout carries the dictionary aria (the
    // pre-flight literal verbatim); its visible lead rides the
    // branch; the machine provenance state stands
    const provenance = document.querySelector(
      `p[aria-label="${en.dockingBindingSiteGrid.gridProvenanceAria}"]`,
    );
    expect(provenance).not.toBeNull();
    expect(provenance).toHaveTextContent(
      en.dockingBindingSiteGrid.provenanceLead,
    );
    expect(provenance).toHaveTextContent("manual");
    expect(provenance).toHaveTextContent("the manual grid-box inputs");

    // the auto-grid picker's radiogroup carries the dictionary aria
    // over the machine GRID_SITE_METHODS vocabulary
    const group = screen.getByRole("radiogroup", {
      name: en.dockingBindingSiteGrid.autoGridSourceAria,
    });
    for (const label of [
      "Co-crystal / reference ligand",
      "Known ligand coordinates",
      "Selected residues",
      "Pocket scan (documented detector)",
    ]) {
      expect(within(group).getByText(label)).toBeInTheDocument();
    }

    // the region's VALUE placeholder judgments stay machine: the
    // residue-selection example (revealed by its own machine radio)
    // and the coordinate example (its own radio) — verbatim
    await userEvent.click(within(group).getByText("Selected residues"));
    expect(
      screen.getByPlaceholderText("A:972, A:976, A:992"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingBindingSiteGrid.siteResiduesLabel),
    ).toBeInTheDocument();
    await userEvent.click(screen.getByText("Known ligand coordinates"));
    const coordsArea = screen.getByLabelText(
      en.dockingBindingSiteGrid.ligandCoordinatesLabel,
    ) as HTMLTextAreaElement;
    expect(coordsArea.placeholder).toContain("1.5 2.0 3.5");
  });

  it("keeps the five VALUE placeholders machine across the prepare, receptor and poses stages", async () => {
    await renderAtStage("Prepare Ligands");
    // the ligand-name example is a VALUE (the route's own default
    // naming lane) — machine verbatim
    expect(screen.getByPlaceholderText("ethanol")).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.dockingLigands.nameLabel),
    ).toBeInTheDocument();

    await gotoStage("Prepare Receptor");
    // the PDBQT payload example stays byte-exact (the &#10; entity is
    // the rendered newline) and the chain example stays machine
    const receptorTextarea = screen.getByLabelText(
      en.dockingReceptor.receptorTextAria,
    );
    expect(receptorTextarea).toHaveAttribute(
      "placeholder",
      "REMARK  Name = receptor\nATOM      1  CA  ALA A   1 ...",
    );
    expect(screen.getByPlaceholderText("A")).toBeInTheDocument();

    await gotoStage("Inspect Poses");
    // the two engine-log placeholders are the engines' OWN output
    // lines (the verbatim anchors the server-side parsers read) —
    // machine verbatim, never localized
    expect(
      screen.getByPlaceholderText("mode | affinity | dist from best mode"),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("CLUSTERING HISTOGRAM"),
    ).toBeInTheDocument();
  });

  it("rides the consensus-weights placeholder from the dictionary with the machine columns standing", async () => {
    await renderAtStage("Analyze Interactions");

    // the weights input's placeholder is PROSE + VALUE tokens (the
    // auditTrail precedent) — the "e.g." instruction rode the
    // dictionary, the "1, 1" example tokens ride inside it machine
    const weights = screen.getByLabelText(
      en.dockingResultsExport.consensusWeightsLabel,
    );
    expect(weights).toHaveAttribute(
      "placeholder",
      en.dockingResultsExport.consensusWeightsPlaceholder,
    );
    expect(weights).toHaveAttribute("placeholder", "e.g. 1, 1");

    // the consensus table rides the dictionary headers over the
    // parser's own machine columns (the POSE_COLUMNS vocabulary)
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
    expect(
      screen.getByRole("columnheader", {
        name: en.dockingResultsExport.consensusHeaderDirection,
      }),
    ).toBeInTheDocument();
    for (const column of ["mode", "affinity", "rmsd_ub", "rmsd_lb"]) {
      expect(screen.getByText(column)).toBeInTheDocument();
    }
  });

  it("switches to Persian at runtime: the two arias follow, the machine placeholders stay", async () => {
    await renderAtStage("Define Binding Site/Grid");
    await waitFor(() => {
      expect(dockingMocks.engines).toHaveBeenCalled();
    });

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the two sr-only arias follow the Persian branch
    const provenance = document.querySelector(
      `p[aria-label="${fa.dockingBindingSiteGrid.gridProvenanceAria}"]`,
    );
    expect(provenance).not.toBeNull();
    expect(provenance).toHaveTextContent(
      fa.dockingBindingSiteGrid.provenanceLead,
    );
    expect(
      document.querySelector(
        `p[aria-label="${en.dockingBindingSiteGrid.gridProvenanceAria}"]`,
      ),
    ).toBeNull();
    const group = screen.getByRole("radiogroup", {
      name: fa.dockingBindingSiteGrid.autoGridSourceAria,
    });
    expect(
      screen.queryByRole("radiogroup", {
        name: en.dockingBindingSiteGrid.autoGridSourceAria,
      }),
    ).not.toBeInTheDocument();
    // the four-source machine vocabulary stays verbatim under the
    // Persian chrome; the residue-selection VALUE example too
    expect(
      within(group).getByText("Pocket scan (documented detector)"),
    ).toBeInTheDocument();
    await userEvent.click(within(group).getByText("Selected residues"));
    expect(
      screen.getByPlaceholderText("A:972, A:976, A:992"),
    ).toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole tail in Persian from the start: the arias and the weights prose follow, the machine VALUES stay", async () => {
    getSettingsStore().update({ language: "fa" });
    await renderAtStage(
      fa.stageVocabulary["molecular-docking"]["binding-site-grid"].label,
    );
    expect(
      document.querySelector(
        `p[aria-label="${fa.dockingBindingSiteGrid.gridProvenanceAria}"]`,
      ),
    ).not.toBeNull();
    expect(
      screen.getByRole("radiogroup", {
        name: fa.dockingBindingSiteGrid.autoGridSourceAria,
      }),
    ).toBeInTheDocument();

    // the machine VALUE placeholders stay verbatim under the Persian
    // chrome (the honest adjudications of this lane)
    await gotoStage(fa.stageVocabulary["molecular-docking"]["prepare"].label);
    expect(screen.getByPlaceholderText("ethanol")).toBeInTheDocument();
    await gotoStage(fa.stageVocabulary["molecular-docking"]["receptor"].label);
    const faReceptorArea = screen.getByLabelText(
      fa.dockingReceptor.receptorTextAria,
    ) as HTMLTextAreaElement;
    expect(faReceptorArea.placeholder).toContain("REMARK  Name = receptor");
    expect(screen.getByPlaceholderText("A")).toBeInTheDocument();
    await gotoStage(fa.stageVocabulary["molecular-docking"]["poses"].label);
    expect(
      screen.getByPlaceholderText("mode | affinity | dist from best mode"),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText("CLUSTERING HISTOGRAM"),
    ).toBeInTheDocument();

    // the weights placeholder follows the Persian prose with the
    // machine "1, 1" tokens riding inside it
    await gotoStage(
      fa.stageVocabulary["molecular-docking"]["interactions"].label,
    );
    const weights = screen.getByLabelText(
      fa.dockingResultsExport.consensusWeightsLabel,
    );
    expect(weights).toHaveAttribute(
      "placeholder",
      fa.dockingResultsExport.consensusWeightsPlaceholder,
    );
    expect(weights).toHaveAttribute("placeholder", "مثلاً 1, 1");
    // the parser's own machine columns still render under the
    // Persian chrome
    for (const column of ["mode", "affinity", "rmsd_ub", "rmsd_lb"]) {
      expect(screen.getByText(column)).toBeInTheDocument();
    }
  });
});

describe("the r584 dictionaries (the data guards)", () => {
  it("carries the identical key inventories in both locales with the frozen tail anchors", () => {
    expect(Object.keys(fa.dockingBindingSiteGrid).sort()).toEqual(
      Object.keys(en.dockingBindingSiteGrid).sort(),
    );
    expect(Object.keys(en.dockingBindingSiteGrid)).toHaveLength(50);
    expect(Object.keys(fa.dockingResultsExport).sort()).toEqual(
      Object.keys(en.dockingResultsExport).sort(),
    );
    // trued r754: the chart-gui absorption's docking figure lanes added
    // four keys to the results-export dictionary (84 at the r753 close)
    expect(Object.keys(en.dockingResultsExport)).toHaveLength(88);

    // the frozen English anchors (the pre-flight literals verbatim)
    expect(en.dockingBindingSiteGrid.gridProvenanceAria).toBe(
      "grid provenance",
    );
    expect(en.dockingBindingSiteGrid.autoGridSourceAria).toBe(
      "auto grid source",
    );
    expect(en.dockingResultsExport.consensusWeightsPlaceholder).toBe(
      "e.g. 1, 1",
    );

    // the Persian arias are real Persian in the branch's own
    // register; the weights placeholder keeps the machine value
    // tokens Latin inside the Persian prose
    expect(fa.dockingBindingSiteGrid.gridProvenanceAria).toContain(
      "تبارشناسی",
    );
    expect(fa.dockingBindingSiteGrid.autoGridSourceAria).toContain("خودکار");
    expect(fa.dockingResultsExport.consensusWeightsPlaceholder).toContain(
      "1, 1",
    );
    expect(fa.dockingResultsExport.consensusWeightsPlaceholder).not.toBe(
      "e.g. 1, 1",
    );

    // one Persian anchor pinned literally per branch
    expect(fa.dockingBindingSiteGrid.gridProvenanceAria).toBe(
      "تبارشناسیِ شبکه",
    );
    expect(fa.dockingResultsExport.consensusWeightsPlaceholder).toBe(
      "مثلاً 1, 1",
    );
  });
});
