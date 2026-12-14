import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PKPDPage } from "@/features/pkpd/PKPDPage";
import { MDPage } from "@/features/md/MDPage";
import { GenerativePage } from "@/features/generative/GenerativePage";
import { gotoStage as gotoMdStage } from "@/features/md/__tests__/mdStageNav";
import { gotoStage as gotoGenStage } from "@/features/generative/__tests__/genStageNav";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";
import type { DatasetView } from "@/services/datasets/client";
import type { FeaturePriorView, FeatureSampleResponse } from "@/services/generative/client";

/**
 * part27 Phase 6 (r583 — the thirty-rounds firing continuing, the
 * wave-3 page-tails lane over PK/PD + Molecular Dynamics + Generative) —
 * the three pages' residual page-local tails ride the live locale:
 *
 *   PK/PD        — the Import stage's registered-dataset bridge arias
 *                  through the ``pkpdDiagnostics`` branch
 *                  (bridgeDatasetAria / bridgeTimeColumnAria /
 *                  bridgeConcColumnAria — the page's first-bound entry
 *                  lane, the NCA verdicts the bridge feeds), and the
 *                  Export stage's workflow-artifacts card title through
 *                  the ``pkpdFit`` branch (artifactsCardTitle — the
 *                  export lane exports the fit stage's curve rows /
 *                  PBPK frame / PD table);
 *   MD           — the Validate stage's trajectory-playback title
 *                  through the ``mdLoadTopology`` branch
 *                  (trajectory3dTitle — the stage-one lane whose loaded
 *                  stack the view plays back), and the Export stage's
 *                  artifacts-card title through the ``mdInspect``
 *                  branch (artifactsCardTitle — the export exports the
 *                  Inspect stage's analysis rows);
 *   Generative   — the feature-space sample card's artifacts-card
 *                  title through the ``generativeGenerate`` branch
 *                  (artifactsCardTitle — the GAN/diffusion sample view
 *                  is the feature-space counterpart of the generate
 *                  lane's sampler verdicts).
 *
 * The English values are byte-identical to the pages' pre-flight
 * literals; the Persian is a real translation under the flight-1 rules
 * (the machine tokens — PK/PD, 3D, and the dataset's own column names
 * — stay Latin inside the Persian prose). Machine VALUES stay machine:
 * the registry's own rows (the dataset name · shape · columns), the
 * dataset's own column names (time / conc / dose), the ODE NCA
 * column's "C2" placeholder, the export format tokens (csv / tsv /
 * xlsx / md / json / html), the prior ids and the parity-report
 * numbers. Services are mocked at the network boundary only; the
 * pages, their state machines, and the DOM are the real ones. The
 * stage drives are the users' own: the shell's number-prefixed nav
 * buttons under the live stageVocabulary labels, the bridge selects,
 * the Load & validate button, and the GAN train/sample pair.
 */

// ------------------------------------------------------------------
// the shared service-mock graph (one file, three pages — the mocks
// apply per file, so every page the helpers render rides the same
// network boundary)
// ------------------------------------------------------------------

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  column: vi.fn(),
}));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: {
    list: datasetsMocks.list,
    view: datasetsMocks.view,
    column: datasetsMocks.column,
  },
}));

const pkpdMocks = vi.hoisted(() => ({ catalog: vi.fn() }));
vi.mock("@/services/pkpd/client", async (importOriginal) => {
  // the real module keeps its types + validators; only the mounted
  // catalog call every page mount consumes is mocked
  const actual = await importOriginal<
    typeof import("@/services/pkpd/client")
  >();
  return {
    ...actual,
    pkpdApi: { ...actual.pkpdApi, catalog: pkpdMocks.catalog },
  };
});

const mdMocks = vi.hoisted(() => ({ catalog: vi.fn() }));
vi.mock("@/services/md/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/md/client")
  >();
  return {
    ...actual,
    mdApi: { ...actual.mdApi, catalog: mdMocks.catalog },
  };
});

const generativeMocks = vi.hoisted(() => ({
  objectives: vi.fn(),
  priors: vi.fn(),
  ganTrain: vi.fn(),
  ganSample: vi.fn(),
}));
vi.mock("@/services/generative/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/generative/client")
  >();
  return {
    ...actual,
    generativeApi: {
      ...actual.generativeApi,
      objectives: generativeMocks.objectives,
      priors: generativeMocks.priors,
      ganTrain: generativeMocks.ganTrain,
      ganSample: generativeMocks.ganSample,
    },
  };
});

const samplesMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/samples/client", () => ({
  samplesApi: { list: samplesMocks.list },
}));

const jobsMocks = vi.hoisted(() => ({
  status: vi.fn(),
  cancel: vi.fn(),
  list: vi.fn(),
  result: vi.fn(),
}));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: {
    status: jobsMocks.status,
    cancel: jobsMocks.cancel,
    list: jobsMocks.list,
    result: jobsMocks.result,
  },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

const artifactsMocks = vi.hoisted(() => ({ list: vi.fn(), download: vi.fn() }));
vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: {
    list: artifactsMocks.list,
    download: artifactsMocks.download,
  },
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

// ------------------------------------------------------------------
// the fixtures (the routes' own contracts, trimmed to the fields the
// drives actually read)
// ------------------------------------------------------------------

/** The registered dataset every drive selects (the registry row, the
 *  bridge columns, the feature-space training matrix's owner). */
const DATASET_VIEW: DatasetView = {
  dataset_id: "ds-1",
  name: "demo",
  source_filename: "demo.csv",
  size_bytes: 2048,
  shape: [5, 3],
  columns: ["time", "conc", "dose"],
  target: null,
  task: null,
  n_features: 2,
  feature_names: ["time", "conc"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

/** The feature-space GAN prior the sync train lane answers (the
 *  parsed view the page's relay consumes). */
const GAN_PRIOR_PARSED: FeaturePriorView = {
  priorId: "prior-ganaa000111",
  name: "feature-gan",
  kind: "feature_gan",
  params: { latent_dim: 8, epochs: 40 },
  nTrainRows: 60,
  nEpochs: 40,
  finalLoss: 0.65,
  finalDLoss: 0.7,
  losses: [1.1, 0.8, 0.65],
  datasetSource: "dataset:ds-1",
  createdAt: "2026-11-28T00:00:00Z",
  sampleUrl: "/api/v1/generative/gan/sample",
  molecular: false,
  note: "feature-space generative model — synthetic feature rows, NOT molecules (the SMILES lanes own molecular generation)",
};

/** The GAN sample answer: the rows count + the honest parity report. */
const GAN_SAMPLE_RESULT: FeatureSampleResponse = {
  priorId: "prior-ganaa000111",
  nRequested: 24,
  nSampled: 24,
  rows: [
    [1.0, 2.0],
    [0.5, 1.5],
  ],
  quality: {
    nRef: 60,
    meanDelta: [0.1, 0.2],
    stdDelta: [0.05, 0.1],
    corrL1: 0.12,
  },
  seed: 0,
  note: "synthetic feature rows — a distributional parity report, not real data; feature-space generation, not molecules",
};

beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();

  pkpdMocks.catalog.mockResolvedValue({
    groups: [
      {
        group: "nca",
        routes: ["/api/v1/pkpd/nca"],
        backend: "nca_summary",
      },
    ],
  });
  mdMocks.catalog.mockResolvedValue({ groups: [] });
  samplesMocks.list.mockResolvedValue({ samples: [] });
  datasetsMocks.list.mockResolvedValue({ datasets: [DATASET_VIEW] });
  datasetsMocks.view.mockResolvedValue(DATASET_VIEW);
  artifactsMocks.list.mockResolvedValue([]);
  generativeMocks.objectives.mockResolvedValue({
    objectives: [
      {
        kind: "qed",
        class: "QedObjective",
        params: {},
        description: "quantified drug-likeness (0..1, higher better)",
      },
    ],
  });
  generativeMocks.priors.mockResolvedValue({ priors: [] });
});

// ------------------------------------------------------------------
// the PK/PD tails: the import-bridge arias + the export artifacts title
// ------------------------------------------------------------------

describe("the PK/PD page tails under the live locale (wave 3, r583)", () => {
  it("renders the import-bridge arias and the export artifacts title from the dictionary with the machine values verbatim", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "1 · Import Data" }),
    );

    // the three bridge arias come from the dictionary (the English
    // values are the pre-flight literals verbatim)
    const datasetSelect = screen.getByLabelText(
      en.pkpdDiagnostics.bridgeDatasetAria,
    );
    expect(datasetSelect).toBeInTheDocument();

    // the registry's own machine rows ride the options verbatim
    expect(
      await screen.findByRole("option", {
        name: "demo · 5 rows · 3 columns",
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "select a registered dataset…" }),
    ).toBeInTheDocument();

    // selecting the dataset opens the column pair — both arias from
    // the dictionary, the dataset's own column names machine-verbatim
    await userEvent.selectOptions(datasetSelect, "ds-1");
    const timeSelect = await screen.findByLabelText(
      en.pkpdDiagnostics.bridgeTimeColumnAria,
    );
    expect(
      screen.getByLabelText(en.pkpdDiagnostics.bridgeConcColumnAria),
    ).toBeInTheDocument();
    expect(
      Array.from((timeSelect as HTMLSelectElement).options).map(
        (option) => option.value,
      ),
    ).toEqual(["", "time", "conc", "dose"]);

    // the Export stage's artifacts card rides the dictionary (the
    // r577 card chrome below it + this page-passed title now both
    // follow the locale)
    await userEvent.click(
      screen.getByRole("button", { name: "8 · Export" }),
    );
    expect(
      await screen.findByRole("heading", {
        name: en.pkpdFit.artifactsCardTitle,
      }),
    ).toBeInTheDocument();
    // the export lane's own format tokens stay machine VALUES
    for (const format of ["csv", "tsv", "xlsx", "md", "json", "html"]) {
      expect(
        screen.getByRole("option", { name: format }),
      ).toBeInTheDocument();
    }

    // the Fit stage's ODE NCA-column placeholder stays the machine
    // VALUE "C2" — never a dictionary key (the r555 lane's pin)
    await userEvent.click(
      screen.getByRole("button", { name: "5 · Fit/Simulate" }),
    );
    expect(screen.getByPlaceholderText("C2")).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the three arias follow, the artifacts title follows, the machine values stay", async () => {
    render(<PKPDPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "1 · Import Data" }),
    );
    // the English arias stand first (the switch is live, not initial)
    expect(
      screen.getByLabelText(en.pkpdDiagnostics.bridgeDatasetAria),
    ).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the three arias follow the live locale
    const datasetSelect = screen.getByLabelText(
      fa.pkpdDiagnostics.bridgeDatasetAria,
    );
    expect(datasetSelect).toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.pkpdDiagnostics.bridgeDatasetAria),
    ).not.toBeInTheDocument();

    // the column pair opens under the Persian arias with the dataset's
    // own column names machine-verbatim
    await userEvent.selectOptions(datasetSelect, "ds-1");
    expect(
      await screen.findByLabelText(fa.pkpdDiagnostics.bridgeTimeColumnAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.pkpdDiagnostics.bridgeConcColumnAria),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: "demo · 5 rows · 3 columns" }),
    ).toBeInTheDocument();

    // the Export stage's artifacts title follows the live locale
    await userEvent.click(
      screen.getByRole("button", {
        name: `8 · ${fa.stageVocabulary.pkpd.export.label}`,
      }),
    );
    expect(
      await screen.findByRole("heading", {
        name: fa.pkpdFit.artifactsCardTitle,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", {
        name: en.pkpdFit.artifactsCardTitle,
      }),
    ).not.toBeInTheDocument();

    // the machine VALUES stay machine under the Persian chrome
    await userEvent.click(
      screen.getByRole("button", {
        name: `5 · ${fa.stageVocabulary.pkpd.fit.label}`,
      }),
    );
    expect(screen.getByPlaceholderText("C2")).toBeInTheDocument();

    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });
});

// ------------------------------------------------------------------
// the MD tails: the trajectory-playback title + the export artifacts title
// ------------------------------------------------------------------

describe("the Molecular Dynamics page tails under the live locale (wave 3, r583)", () => {
  it("renders the trajectory-playback title and the export artifacts title from the dictionary with the machine values verbatim", async () => {
    render(<MDPage />);
    await gotoMdStage("Load Topology/Trajectory");

    // the inline coordinate stack rides the load lane — the chip's
    // own dictionary label, then the seeded sample pastes as the
    // machine textarea bodies
    await userEvent.click(
      screen.getByRole("button", {
        name: en.mdLoadTopology.sourceInlineLabel,
      }),
    );
    await userEvent.click(
      screen.getByRole("button", {
        name: en.mdLoadTopology.loadValidateButton,
      }),
    );

    // the Validate stage's playback card rides the dictionary
    await gotoMdStage("Validate");
    expect(
      screen.getByRole("heading", {
        name: en.mdLoadTopology.trajectory3dTitle,
      }),
    ).toBeInTheDocument();

    // the Export stage's artifacts card rides the dictionary
    await gotoMdStage("Export");
    expect(
      await screen.findByRole("heading", {
        name: en.mdInspect.artifactsCardTitle,
      }),
    ).toBeInTheDocument();
    // the export lane's own format tokens stay machine VALUES
    for (const format of ["csv", "tsv", "xlsx", "md", "json", "html"]) {
      expect(
        screen.getByRole("button", { name: format }),
      ).toBeInTheDocument();
    }
  });

  it("switches to Persian at runtime: the playback title follows, the artifacts title follows, the machine values stay", async () => {
    render(<MDPage />);
    await gotoMdStage("Load Topology/Trajectory");
    await userEvent.click(
      screen.getByRole("button", {
        name: en.mdLoadTopology.sourceInlineLabel,
      }),
    );
    await userEvent.click(
      screen.getByRole("button", {
        name: en.mdLoadTopology.loadValidateButton,
      }),
    );
    await gotoMdStage("Validate");
    // the English title stands first (the switch is live, not initial)
    expect(
      screen.getByRole("heading", {
        name: en.mdLoadTopology.trajectory3dTitle,
      }),
    ).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the playback title follows the live locale (the 3D machine token
    // stays Latin inside the Persian value)
    expect(
      screen.getByRole("heading", {
        name: fa.mdLoadTopology.trajectory3dTitle,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", {
        name: en.mdLoadTopology.trajectory3dTitle,
      }),
    ).not.toBeInTheDocument();

    // the Export stage's artifacts title follows the live locale
    await gotoMdStage(
      fa.stageVocabulary["molecular-dynamics"].export.label,
    );
    expect(
      await screen.findByRole("heading", {
        name: fa.mdInspect.artifactsCardTitle,
      }),
    ).toBeInTheDocument();
    // the export lane's own format tokens stay machine VALUES
    for (const format of ["csv", "tsv", "xlsx", "md", "json", "html"]) {
      expect(
        screen.getByRole("button", { name: format }),
      ).toBeInTheDocument();
    }

    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });
});

// ------------------------------------------------------------------
// the Generative tail: the feature-space sample card's artifacts title
// ------------------------------------------------------------------

describe("the Generative page tail under the live locale (wave 3, r583)", () => {
  it("renders the feature-space sample card's artifacts title from the dictionary with the machine parity report verbatim", async () => {
    generativeMocks.ganTrain.mockResolvedValue({
      mode: "sync",
      prior: GAN_PRIOR_PARSED,
    });
    generativeMocks.ganSample.mockResolvedValue(GAN_SAMPLE_RESULT);

    // the user's own drive: select the dataset in the starting-
    // molecules registry, open the feature-space annex, train the GAN
    // (sync lane), then sample rows
    render(<GenerativePage />);
    await gotoGenStage("Define Starting Molecules");
    const nameCell = await screen.findByRole("cell", { name: "demo" });
    await userEvent.click(nameCell.closest("tr") as HTMLElement);
    await gotoGenStage(
      "Feature-space GAN & diffusion — the generative model lanes",
    );
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });

    const trainButton = await screen.findByRole("button", {
      name: "Train the feature GAN",
    });
    await waitFor(() => expect(trainButton).toBeEnabled());
    await userEvent.click(trainButton);

    const sampleButton = await screen.findByRole("button", {
      name: "Sample rows",
    });
    await waitFor(() => expect(sampleButton).toBeEnabled());
    await userEvent.click(sampleButton);
    await waitFor(() => {
      expect(generativeMocks.ganSample).toHaveBeenCalledTimes(1);
    });

    // the machine parity report renders verbatim: the sampled rows,
    // the reference rows, the corr L1, the engine's own note
    expect(
      await screen.findByText(/24 synthetic rows · 60 reference rows/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/corr L1 0\.120/i)).toBeInTheDocument();
    expect(screen.getByText(/not real data/i)).toBeInTheDocument();

    // the sample card's artifacts title rides the dictionary (the
    // r577 card chrome below it + this page-passed title now both
    // follow the locale)
    expect(
      screen.getByRole("heading", {
        name: en.generativeGenerate.artifactsCardTitle,
      }),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the artifacts title follows, the parity report stays machine", async () => {
    generativeMocks.ganTrain.mockResolvedValue({
      mode: "sync",
      prior: GAN_PRIOR_PARSED,
    });
    generativeMocks.ganSample.mockResolvedValue(GAN_SAMPLE_RESULT);

    render(<GenerativePage />);
    await gotoGenStage("Define Starting Molecules");
    const nameCell = await screen.findByRole("cell", { name: "demo" });
    await userEvent.click(nameCell.closest("tr") as HTMLElement);
    await gotoGenStage(
      "Feature-space GAN & diffusion — the generative model lanes",
    );
    await waitFor(() => {
      expect(datasetsMocks.view).toHaveBeenCalledWith("ds-1");
    });
    const trainButton = await screen.findByRole("button", {
      name: "Train the feature GAN",
    });
    await waitFor(() => expect(trainButton).toBeEnabled());
    await userEvent.click(trainButton);
    const sampleButton = await screen.findByRole("button", {
      name: "Sample rows",
    });
    await waitFor(() => expect(sampleButton).toBeEnabled());
    await userEvent.click(sampleButton);
    expect(
      await screen.findByRole("heading", {
        name: en.generativeGenerate.artifactsCardTitle,
      }),
    ).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the artifacts title follows the live locale
    expect(
      screen.getByRole("heading", {
        name: fa.generativeGenerate.artifactsCardTitle,
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("heading", {
        name: en.generativeGenerate.artifactsCardTitle,
      }),
    ).not.toBeInTheDocument();

    // the machine parity report stays machine (the sampled numbers,
    // the reference count, the corr L1, the engine's own note)
    expect(
      screen.getByText(/24 synthetic rows · 60 reference rows/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/corr L1 0\.120/i)).toBeInTheDocument();

    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });
});

// ------------------------------------------------------------------
// the data guard: the five extended branches stay key-for-key
// ------------------------------------------------------------------

describe("the r583 tail branches' key inventories across the locales (the data guard)", () => {
  it("keeps the five branches' flat key inventories identical between the English and Persian dictionaries", () => {
    expect(Object.keys(fa.pkpdDiagnostics)).toEqual(
      Object.keys(en.pkpdDiagnostics),
    );
    expect(Object.keys(fa.pkpdFit)).toEqual(Object.keys(en.pkpdFit));
    expect(Object.keys(fa.mdLoadTopology)).toEqual(
      Object.keys(en.mdLoadTopology),
    );
    expect(Object.keys(fa.mdInspect)).toEqual(Object.keys(en.mdInspect));
    expect(Object.keys(fa.generativeGenerate)).toEqual(
      Object.keys(en.generativeGenerate),
    );
  });
});
