import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { gotoStage, renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r544 — the Select Ligands + Prepare Ligands stages'
 * lane, the Docking workspace opening, the thirty-rounds firing
 * continuing) — the two opening stages ride the live locale through
 * the ``dockingLigands`` branch: the ligand-list card (title,
 * description, the textarea's aria label, the three count badges'
 * templates, the request-cap note) and the ligand PDBQT card (title
 * with its route-bounds description, the ligand picker with its empty
 * option, the name/charge/seed labels, the prepare pair with its busy
 * label, the route note, and the artifact card's empty-state pair with
 * the download action). Every VALUE stays machine — the SMILES lines
 * and the parsed counts inside the badge slots, the artifact identity
 * line, the ethanol/0 example placeholders, and the digest span — so
 * only the chrome localizes; the machine tokens (SMILES, PDBQT, sha256,
 * POST /api/v1/docking/ligand/pdbqt) stay Latin inside the Persian
 * prose. Services are mocked at the network boundary only; the page,
 * its state machines, and the DOM are the real ones.
 */

const dockingMocks = vi.hoisted(() => ({
  engines: vi.fn(),
  dockstringTargets: vi.fn(),
  ligandPdbqt: vi.fn(),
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
      ligandPdbqt: dockingMocks.ligandPdbqt,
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

/** The backend's own ligand PDBQT answer (the machine payload). */
const LIGAND_PDBQT = {
  smiles: "CCO",
  name: "ethanol",
  size_bytes: 96,
  artifact: {
    artifact_id: "art-lig-1",
    kind: "structure",
    filename: "ethanol.pdbqt",
    content_type: "chemical/x-pdbqt",
    size_bytes: 96,
    sha256: "a".repeat(64),
    created_at: "2026-12-06T00:00:00Z",
    meta: {},
  },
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

describe("the Select Ligands + Prepare Ligands stages under the live locale (phase 6 r544)", () => {
  it("renders the two opening stages' chrome from the dictionary with the machine badges standing", async () => {
    await renderAtStage("Select Ligands");

    // the ligand-list card rides the dictionary (the English values
    // are the pre-flight literals verbatim)
    expect(screen.getByText(en.dockingLigands.ligandListTitle)).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingLigands.ligandListDescription),
    ).toBeInTheDocument();
    const textarea = screen.getByLabelText(
      en.dockingLigands.ligandListAria,
    ) as HTMLTextAreaElement;
    expect(textarea.value).toContain("CCO");

    // every VALUE stays machine: the default list parses to 5 rows,
    // 4 unique, 1 duplicate — the badges render the numbers verbatim
    expect(screen.getByText("5 rows")).toBeInTheDocument();
    expect(screen.getByText("4 unique")).toBeInTheDocument();
    expect(screen.getByText("1 duplicates")).toBeInTheDocument();

    await gotoStage("Prepare Ligands");
    expect(
      screen.getByText(en.dockingLigands.ligandPdbqtTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingLigands.ligandPdbqtDescription),
    ).toBeInTheDocument();
    // the first ligand of the default list is pre-selected — the
    // prepare action is armed (the machine select rides the SMILES
    // options)
    expect(
      screen.getByRole("button", { name: en.dockingLigands.prepareLigandButton }),
    ).toBeEnabled();
    // the empty artifact card rides the dictionary
    expect(
      screen.getByText(en.dockingLigands.ligandArtifactTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingLigands.ligandArtifactDescription),
    ).toBeInTheDocument();
    // the example placeholders stay machine (never localized)
    expect(screen.getByPlaceholderText("ethanol")).toBeInTheDocument();
    // no request yet — the lane never fires un-armed
    expect(dockingMocks.ligandPdbqt).not.toHaveBeenCalled();
  });

  it("drives the prepare click: the machine payload leaves, the machine artifact card renders", async () => {
    dockingMocks.ligandPdbqt.mockResolvedValue(LIGAND_PDBQT);
    await renderAtStage("Select Ligands");
    await gotoStage("Prepare Ligands");

    await userEvent.selectOptions(screen.getByRole("combobox"), "CCO");
    const button = screen.getByRole("button", {
      name: en.dockingLigands.prepareLigandButton,
    });
    expect(button).toBeEnabled();
    await userEvent.click(button);

    // the request the service receives stays machine
    expect(dockingMocks.ligandPdbqt).toHaveBeenCalledWith({
      smiles: "CCO",
      name: null,
      charge: null,
      seed: 0,
    });

    // the machine result card: the filename title and the identity
    // line render verbatim (never re-typed)
    expect(await screen.findByText("ethanol.pdbqt")).toBeInTheDocument();
    expect(
      screen.getByText(/CCO · 96 B · a{16}… · artifact art-lig-1/),
    ).toBeInTheDocument();
    // the empty state is gone — the artifact replaced it
    expect(
      screen.queryByText(en.dockingLigands.ligandArtifactTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.dockingLigands.downloadButton }),
    ).toBeInTheDocument();
  });

  it("rides the busy label from the dictionary while the embedding runs", async () => {
    dockingMocks.ligandPdbqt.mockImplementation(
      () => new Promise(() => undefined),
    );
    await renderAtStage("Select Ligands");
    await gotoStage("Prepare Ligands");
    await userEvent.selectOptions(screen.getByRole("combobox"), "CCO");
    const button = screen.getByRole("button", {
      name: en.dockingLigands.prepareLigandButton,
    });

    await userEvent.click(button);
    // the busy label rides the dictionary; the action disarms itself
    expect(screen.getByText(en.dockingLigands.embeddingLabel)).toBeInTheDocument();
    expect(button).toBeDisabled();
    // no artifact yet — the machine payload has not landed
    expect(screen.queryByText("ethanol.pdbqt")).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine tokens stay", async () => {
    await renderAtStage("Select Ligands");
    await gotoStage("Prepare Ligands");

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the chrome follows the Persian branch
    expect(
      screen.getByText(fa.dockingLigands.ligandPdbqtTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.dockingLigands.ligandPdbqtTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(fa.dockingLigands.ligandArtifactTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.dockingLigands.prepareLigandButton }),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.dockingLigands.ligandRouteNote)).toHaveTextContent(
      "POST /api/v1/docking/ligand/pdbqt",
    );
    // the machine values survive the switch verbatim
    expect(screen.getByPlaceholderText("ethanol")).toBeInTheDocument();
    expect(screen.getByPlaceholderText("0")).toBeInTheDocument();
  });

  it("drives both stages in Persian from the start with the machine badges standing", async () => {
    getSettingsStore().update({ language: "fa" });
    await renderAtStage(fa.stageVocabulary["molecular-docking"].ligands.label);

    // the Persian chrome with the machine badges under it
    expect(
      screen.getByText(fa.dockingLigands.ligandListTitle),
    ).toBeInTheDocument();
    expect(screen.getByText("5 ردیف")).toBeInTheDocument();
    expect(screen.getByText("4 یکتا")).toBeInTheDocument();
    expect(screen.getByText("1 تکراری")).toBeInTheDocument();
    // the machine SMILES ride verbatim under the Persian chrome
    const textarea = screen.getByLabelText(
      fa.dockingLigands.ligandListAria,
    ) as HTMLTextAreaElement;
    expect(textarea.value).toContain("CCO");
    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.dockingLigands.ligandListTitle),
    ).not.toBeInTheDocument();

    await gotoStage(fa.stageVocabulary["molecular-docking"].prepare.label);
    expect(
      screen.getByText(fa.dockingLigands.ligandPdbqtDescription),
    ).toHaveTextContent("LigandPdbqtRequest");
    expect(
      screen.getByText(fa.dockingLigands.ligandArtifactDescription),
    ).toHaveTextContent("sha256");
    expect(
      screen.getByRole("button", { name: fa.dockingLigands.prepareLigandButton }),
    ).toBeEnabled();
  });

  it("renders the machine error string verbatim through the shared error banner", async () => {
    dockingMocks.ligandPdbqt.mockRejectedValue(
      new Error("embedding failed: bad molecule"),
    );
    await renderAtStage("Select Ligands");
    await gotoStage("Prepare Ligands");
    await userEvent.selectOptions(screen.getByRole("combobox"), "CCO");
    await userEvent.click(
      screen.getByRole("button", { name: en.dockingLigands.prepareLigandButton }),
    );

    // the backend's own error string stays machine, verbatim
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("embedding failed: bad molecule");
    expect(screen.getByText("embedding failed: bad molecule")).toBeInTheDocument();
  });
});

describe("the r544 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales", () => {
    expect(Object.keys(fa.dockingLigands).sort()).toEqual(
      Object.keys(en.dockingLigands).sort(),
    );
    // the frozen English anchors (the pre-flight literals verbatim)
    expect(en.dockingLigands.ligandListTitle).toBe("Ligand list");
    expect(en.dockingLigands.ligandListAria).toBe("the ligand SMILES list");
    expect(en.dockingLigands.rowsBadgeTemplate).toBe("{0} rows");
    expect(en.dockingLigands.ligandPdbqtDescription).toBe(
      "The `LigandPdbqtRequest` bounds, verbatim from the route (name ≤ 80 chars, charge −10…10, seed 0…2³¹−1).",
    );
    expect(en.dockingLigands.prepareLigandButton).toBe("Prepare ligand PDBQT");
    expect(en.dockingLigands.capNote).toBe(
      "— the route caps the request at 2000 SMILES, its own bound.",
    );
    // the machine tokens stay Latin inside the Persian prose
    expect(fa.dockingLigands.capNote).toContain("SMILES");
    expect(fa.dockingLigands.ligandRouteNote).toContain(
      "POST /api/v1/docking/ligand/pdbqt",
    );
    expect(fa.dockingLigands.ligandPdbqtDescription).toContain(
      "LigandPdbqtRequest",
    );
    expect(fa.dockingLigands.ligandArtifactDescription).toContain("sha256");
    // identical slot sets both locales (the three badge templates)
    for (const key of (
      ["rowsBadgeTemplate", "uniqueBadgeTemplate", "duplicatesBadgeTemplate"] as const
    )) {
      expect(en.dockingLigands[key]).toContain("{0}");
      expect(fa.dockingLigands[key]).toContain("{0}");
    }
    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.dockingLigands)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
    // one Persian anchor pinned literally (the busy label)
    expect(fa.dockingLigands.embeddingLabel).toBe("در حالِ هم‌گذاری…");
  });
});
