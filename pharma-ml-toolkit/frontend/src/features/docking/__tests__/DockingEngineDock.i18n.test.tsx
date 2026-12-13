import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r546 — the Configure Engine + Run Docking stages'
 * lane, the Docking workspace opening, the thirty-rounds firing
 * continuing) — the two mid-workflow stages ride the live locale
 * through the ``dockingEngineDock`` branch: the engine catalog table
 * with its five column headers and its loading/empty states, the
 * benchmark objective evaluator card, the no-engine boundary note, the
 * docking-parameters card (the engine/mode labels with their
 * prose-bearing options, the spacing field with its suggested lead and
 * the npts note, the five SuggestedValueInput fields with their
 * explanations, the dock pair with its busy label, the
 * spacing-blocked pointer, the job-mode honesty paragraph, the relay
 * label, the progress empty note, the needs-inputs pointer), and the
 * durable-campaign card (title, description, the id label + aria, the
 * ligand-blocks label split around the machine marker span, the
 * skip-existing checkbox, the submit/census pair, the heuristic note).
 * Every VALUE stays machine — the engine names + boundary notes, the
 * vina/autodock4 and job/sync option tokens, the yes/no cells, the
 * platform · DOCKSTRING · objectives line, the box/route report
 * lines, the job.progress envelope line, the census and result lines,
 * the campaign table headers, the sample campaign marker, the spacing
 * validator's messages, and the request payloads — so only the chrome
 * localizes; the machine tokens (vina, autodock4, job, sync,
 * DOCKSTRING, run_vina_batch, campaign_id, kcal/mol, npts, POST
 * /api/v1/docking/...) stay Latin inside the Persian prose. Services
 * are mocked at the network boundary only; the page, its state
 * machines, and the DOM are the real ones.
 */

const dockingMocks = vi.hoisted(() => ({
  engines: vi.fn(),
  dockstringTargets: vi.fn(),
  dock: vi.fn(),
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
      dock: dockingMocks.dock,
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

/** One un-launchable engine — the catalog's own honest verdict. */
const ENGINE_ROW = {
  name: "autodock4",
  bundled: false,
  binary: null,
  launchable: false,
  boundary_note: "not bundled on this host",
};

beforeEach(() => {
  vi.clearAllMocks();
  dockingMocks.engines.mockResolvedValue({
    engines: [ENGINE_ROW],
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

describe("the Configure Engine + Run Docking stages under the live locale (phase 6 r546)", () => {
  it("renders the engine stage's chrome from the dictionary with the machine cells standing", async () => {
    await renderAtStage("Configure Engine");

    // the catalog's five headers ride the dictionary
    expect(
      screen.getByRole("columnheader", { name: en.dockingEngineDock.headerEngine }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", {
        name: en.dockingEngineDock.headerBundled,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", {
        name: en.dockingEngineDock.headerBoundaryNote,
      }),
    ).toBeInTheDocument();

    // every VALUE stays machine: the engine name, the yes/no verdicts,
    // the em-dash binary fallback, and the route's own boundary note
    expect(screen.getByText("autodock4")).toBeInTheDocument();
    expect(screen.getByText(ENGINE_ROW.boundary_note)).toBeInTheDocument();
    expect(screen.getAllByText("no")).toHaveLength(2);

    // the benchmark objective card rides the dictionary
    expect(
      screen.getByText(en.dockingEngineDock.objectiveTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingEngineDock.objectiveScoresLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: en.dockingEngineDock.objectiveButton,
      }),
    ).toBeDisabled();
    expect(
      screen.getByText(en.dockingEngineDock.objectiveRouteNote),
    ).toHaveTextContent("POST /api/v1/docking/dockstring/objective");
    // no objective request yet — the lane never fires un-armed
    expect(dockingMocks.dock).not.toHaveBeenCalled();
  });

  it("renders the dock stage's chrome, drives a sync submit, and keeps the payload + rows machine", async () => {
    dockingMocks.dock.mockResolvedValue({
      mode: "sync",
      n_ligands: 1,
      n_ok: 1,
      n_failed: 0,
      rows: [{ ligand: "CCO", affinity: -6.3 }],
    });
    // the r450 multi-stage carry walk: stage 1's list + stage 3's
    // receptor text, then submit stage 6 — exactly the user's path
    await renderAtStage("Select Ligands");
    const ligandBox = screen.getByLabelText(
      en.dockingLigands.ligandListAria,
    ) as HTMLTextAreaElement;
    await userEvent.clear(ligandBox);
    await userEvent.type(ligandBox, "CCO");
    await gotoStage("Prepare Receptor");
    await userEvent.type(
      screen.getByLabelText(en.dockingReceptor.receptorTextAria),
      "ATOM      1  CA  ALA A   1      1.000  2.000  3.000",
    );
    await gotoStage("Run Docking");

    // the docking-parameters card rides the dictionary
    expect(
      screen.getByText(en.dockingEngineDock.dockParamsTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingEngineDock.dockParamsDescription),
    ).toBeInTheDocument();
    // the engine/mode option tokens stay machine; the prose-bearing
    // mode options ride the dictionary
    expect(screen.getByRole("option", { name: "vina" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "autodock4" })).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingEngineDock.modeOptionJob),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingEngineDock.spacingLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.dockingEngineDock.spacingAria),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingEngineDock.nptsNote),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingEngineDock.exhaustivenessLabel),
    ).toBeInTheDocument();

    // switch to the sync mode and submit
    await userEvent.selectOptions(
      screen.getByRole("combobox", { name: en.dockingEngineDock.modeLabel }),
      "sync",
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.dockingEngineDock.dockButton }),
    );

    // the request the service receives stays machine (the box, the
    // engine token, the depth knobs, the sync mode token)
    await waitFor(() => {
      expect(dockingMocks.dock).toHaveBeenCalledTimes(1);
    });
    expect(dockingMocks.dock.mock.calls[0]?.[0]).toEqual(
      expect.objectContaining({
        smiles: ["CCO"],
        receptorPdbqt: "ATOM      1  CA  ALA A   1      1.000  2.000  3.000",
        engine: "vina",
        center: [0, 0, 0],
        size: [22.5, 22.5, 22.5],
        exhaustiveness: 8,
        mode: "sync",
      }),
    );

    // the machine rows render verbatim under the machine report line
    expect(
      await screen.findByText(/1 ligands · 1 ok · 0 failed/),
    ).toBeInTheDocument();
    expect(screen.getByText("CCO")).toBeInTheDocument();
    expect(screen.getByText("-6.3000")).toBeInTheDocument();

    // the campaign card rides the dictionary around the machine
    // marker span
    expect(
      screen.getByText(en.dockingEngineDock.campaignTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingEngineDock.campaignDescription),
    ).toHaveTextContent("POST /api/v1/docking/campaign");
    expect(
      screen.getByText(en.dockingEngineDock.campaignDescription),
    ).toHaveTextContent("run_vina_batch");
    expect(
      screen.getByLabelText(en.dockingEngineDock.campaignLigandsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.dockingEngineDock.campaignButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: en.dockingEngineDock.campaignCensusButton,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("=== name ==="),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the dock chrome follows, the tokens stay Latin", async () => {
    await renderAtStage("Run Docking");

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the chrome follows the Persian branch
    expect(
      screen.getByText(fa.dockingEngineDock.dockParamsTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.dockingEngineDock.dockParamsTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.dockingEngineDock.dockButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.dockingEngineDock.jobModeNote),
    ).toHaveTextContent("COMPLETED");
    expect(
      screen.getByText(fa.dockingEngineDock.jobModeNote),
    ).toHaveTextContent("job.progress");
    expect(
      screen.getByText(fa.dockingEngineDock.campaignNote),
    ).toHaveTextContent("Vina");
    // the machine tokens stay Latin inside the Persian prose
    expect(screen.getByRole("option", { name: "vina" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "autodock4" })).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: fa.dockingEngineDock.modeOptionJob }),
    ).toBeInTheDocument();
    // the honest no-engine note rides the Persian branch over the
    // un-launchable catalog
    expect(
      screen.getByText(fa.dockingEngineDock.noEngineLead),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.dockingEngineDock.noEngineBody),
    ).toHaveTextContent("422");
    // the machine values survive the switch verbatim
    expect(screen.getByText("=== name ===")).toBeInTheDocument();
  });

  it("drives both stages in Persian from the start with the machine cells standing", async () => {
    getSettingsStore().update({ language: "fa" });
    await renderAtStage(
      fa.stageVocabulary["molecular-docking"]["engine"].label,
    );

    // the Persian engine stage: the headers, the objective pair, the
    // machine engine row under them
    expect(
      screen.getByText(fa.dockingEngineDock.objectiveTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: fa.dockingEngineDock.headerEngine }),
    ).toBeInTheDocument();
    expect(screen.getByText("autodock4")).toBeInTheDocument();
    expect(screen.getByText(ENGINE_ROW.boundary_note)).toBeInTheDocument();
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.dockingEngineDock.objectiveTitle),
    ).not.toBeInTheDocument();

    await gotoStage(fa.stageVocabulary["molecular-docking"]["dock"].label);
    expect(
      screen.getByText(fa.dockingEngineDock.dockNeedsNote),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.dockingEngineDock.dockButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.dockingEngineDock.campaignButton }),
    ).toBeInTheDocument();
  });

  it("renders the machine error string verbatim through the shared error banner", async () => {
    await renderAtStage("Select Ligands");
    await gotoStage("Prepare Receptor");
    await userEvent.type(
      screen.getByLabelText(en.dockingReceptor.receptorTextAria),
      "ATOM      1  CA  ALA A   1      1.000  2.000  3.000",
    );
    await gotoStage("Run Docking");
    dockingMocks.dock.mockRejectedValue(
      new Error("no docking engine is launchable on this host"),
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.dockingEngineDock.dockButton }),
    );

    // the backend's own error string stays machine, verbatim
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "no docking engine is launchable on this host",
    );
  });
});

describe("the r546 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales", () => {
    expect(Object.keys(fa.dockingEngineDock).sort()).toEqual(
      Object.keys(en.dockingEngineDock).sort(),
    );
    // the frozen English anchors (the pre-flight literals verbatim)
    expect(en.dockingEngineDock.dockParamsTitle).toBe("Docking parameters");
    expect(en.dockingEngineDock.modeOptionJob).toBe("job (tracked)");
    expect(en.dockingEngineDock.modeOptionSync).toBe("sync (direct answer)");
    expect(en.dockingEngineDock.spacingLabel).toBe(
      "spacing (Å) — AutoDock4 grids",
    );
    expect(en.dockingEngineDock.dockButton).toBe("Dock ligands");
    expect(en.dockingEngineDock.campaignButton).toBe("Run the campaign");
    expect(en.dockingEngineDock.campaignCensusButton).toBe("read the census");
    expect(en.dockingEngineDock.spacingSetTitleTemplate).toBe(
      "set spacing to {0} Å",
    );
    // the machine tokens stay Latin inside the Persian prose
    expect(fa.dockingEngineDock.dockParamsDescription).toContain("kcal/mol");
    expect(fa.dockingEngineDock.dockParamsDescription).toContain("AutoDock4");
    expect(fa.dockingEngineDock.nptsNote).toContain("npts");
    expect(fa.dockingEngineDock.jobModeNote).toContain("job.progress");
    expect(fa.dockingEngineDock.campaignDescription).toContain(
      "POST /api/v1/docking/campaign",
    );
    expect(fa.dockingEngineDock.campaignDescription).toContain(
      "run_vina_batch",
    );
    expect(fa.dockingEngineDock.campaignDescription).toContain("campaign_id");
    // identical slot sets both locales (the one template)
    expect(en.dockingEngineDock.spacingSetTitleTemplate).toContain("{0}");
    expect(fa.dockingEngineDock.spacingSetTitleTemplate).toContain("{0}");
    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.dockingEngineDock)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
    // one Persian anchor pinned literally (the dock button)
    expect(fa.dockingEngineDock.dockButton).toBe("اتصالِ لیگاندها");
  });
});
