import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./genStageNav";
import type { PriorView, SampleResponse } from "@/services/generative/client";
import type { DatasetView } from "@/services/datasets/client";
import { en, fa, fmt } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r576 — the aria-label long tail, the thirty-rounds
 * firing r562-r591) — the Validate stage's aria-label chrome, the
 * SELFIES-robustness annex's two selects, and the Filter stage's two
 * prose placeholders ride the live locale through the
 * ``generativeValidate`` branch:
 *
 * - ``referenceSourceAria`` — the MOSES metrics reference select;
 * - ``headlineMetricsAria`` — the MOSES headline-metrics grid's
 *   group label;
 * - ``propertyShiftsTableAria`` — the MOSES property-shift table;
 * - ``selfiesDatasetAria`` — the SELFIES robustness annex's dataset
 *   select;
 * - ``selfiesSmilesColumnAria`` — the annex's SMILES-column select;
 * - ``lowerBoundPlaceholder`` / ``upperBoundPlaceholder`` — the
 *   Filter stage's min/max inputs' prose placeholders (the Filter
 *   body itself is an un-ridden stage of a later body wave — only
 *   the two PROSE placeholders ride this lane, through the page-top
 *   ``validateStrings`` binding).
 *
 * The r552 flight closed this stage's visible chrome and adjudicated
 * the three validate arias machine page-local hooks; this lane
 * re-adjudicates them dictionary chrome while every VALUE stays
 * machine — the reference select's none/inline/dataset values, the
 * MOSES headline labels (the validity/QED/SA-class vocabulary), the
 * property-shift rows' own MW/MolLogP/TPSA/QED names, the annex's
 * own dataset rows and SMILES column names, the filter region's own
 * labels, and the property-shift chart's aria (the chart-instrument
 * precedent keeps it machine).
 *
 * PROVENANCE (the honest split of r576): the ride (the aria and
 * placeholder attribute swaps inside the Validate stage region, the
 * SELFIES-robustness annex region, and the Filter region's two
 * placeholder inputs of GenerativePage.tsx), this twin, and the
 * staged ``generativeValidate`` key-appends were authored together
 * by the r576 wave-1 GEN-PAGE session; the main session lands the
 * staged dictionaries and verifies tsc/vitest after the wave merges.
 * The English values are byte-identical to the page's pre-flight
 * literals; the Persian is a real translation under the flight-1
 * rules (MOSES, SELFIES, SMILES stay Latin inside the Persian
 * prose). Services are mocked at the network boundary only (the
 * chemistry descriptors mock rides the REAL parseDescriptorFrame
 * through the actual-module spread); the stage nav rides the shared
 * genStageNav helpers, and the working set is armed the way a user
 * arms it — the prior-sample lane's own train + sample drive.
 */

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

const generativeMocks = vi.hoisted(() => ({
  objectives: vi.fn(),
  priors: vi.fn(),
  trainPrior: vi.fn(),
  sample: vi.fn(),
  metrics: vi.fn(),
  optimize: vi.fn(),
}));

vi.mock("@/services/generative/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/generative/client")>();
  return {
    ...actual,
    generativeApi: {
      ...actual.generativeApi,
      objectives: generativeMocks.objectives,
      priors: generativeMocks.priors,
      trainPrior: generativeMocks.trainPrior,
      sample: generativeMocks.sample,
      metrics: generativeMocks.metrics,
      optimize: generativeMocks.optimize,
    },
  };
});

const chemistryMocks = vi.hoisted(() => ({ descriptors: vi.fn() }));

vi.mock("@/services/chemistry/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/chemistry/client")>();
  return {
    ...actual,
    chemistryApi: {
      ...actual.chemistryApi,
      descriptors: chemistryMocks.descriptors,
    },
  };
});

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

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

vi.mock("@/services/artifacts/client", async () => {
  const { createArtifactsClientMock } = await import("@/test/artifactsClientMock");
  return createArtifactsClientMock();
});

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: {
    readonly data: readonly Record<string, unknown>[];
    readonly ariaLabel: string;
  }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
}));

/** The backend's own prior registry row (the train lane's answer's base). */
const REGISTRY_PRIOR: PriorView = {
  prior_id: "prior-000576",
  name: "smiles-prior",
  kind: "SmilesRnn",
  params: {},
  n_train_smiles: 10,
  n_epochs: 8,
  final_loss: 0.7391,
  losses: [0.9, 0.5],
  corpus_source: { source: "inline", n: 10 },
  representation: "smiles",
  created_at: "2026-12-02T00:00:00Z",
  sample_url: "/api/v1/generative/priors/prior-000576/sample",
};

/** The train lane's sync answer (the sample knobs open over it). */
const TRAINED_PRIOR: PriorView = {
  ...REGISTRY_PRIOR,
  n_train_smiles: 5,
  losses: [1.2, 0.98],
  corpus_source: { source: "inline", n: 5 },
};

/** The sample lane's answer: the clean working set (no blanks). */
const SAMPLE_RESULT: SampleResponse = {
  prior_id: "prior-000576",
  n_requested: 20,
  n_sampled: 20,
  unique: 5,
  samples: ["CCO", "CCN", "CC(=O)O", "c1ccccc1C", "CC(C)Cc1ccc(O)cc1"],
  representation: "smiles",
  roundtrip: { n_raw: 20, n_decoded: 20, n_rejected: 0, rejected: [] },
  params: { temperature: 1, top_k: null, seed: null, max_length: 120 },
};

/** The descriptor frame the sync validate lane answers with (its
 *  MolWt/MolLogP columns open the Filter stage's property picks). */
const DESCRIPTOR_FRAME = {
  shape: [3, 3],
  columns: ["SMILES", "MolWt", "MolLogP"],
  rows: [
    ["CCO", 46.07, 0.14],
    ["CCN", 45.08, 0.48],
    ["CC(=O)O", 60.05, -0.67],
  ],
  index: ["0", "1", "2"],
  rejected: [],
};

/** The MOSES audit's no-reference answer (the novelty honestly not
 *  measured, the property rows carrying generated means only). */
const METRICS_RESULT = {
  n_generated: 5,
  n_valid: 3,
  valid_fraction: 0.6,
  n_unique: 3,
  unique_fraction: 1,
  n_novel: 0,
  novel_fraction: 0,
  internal_diversity_1: 0.812,
  internal_diversity_2: 0.874,
  scaffold_diversity: 0.667,
  n_scaffolds: 2,
  pairwise_truncated: true,
  property_shifts: [
    { property: "MW", generated_mean: 50.4, reference_mean: null, shift: null },
    { property: "MolLogP", generated_mean: -0.017, reference_mean: null, shift: null },
    { property: "TPSA", generated_mean: 20.3, reference_mean: null, shift: null },
    { property: "QED", generated_mean: 0.412, reference_mean: null, shift: null },
  ],
  reference: { source: null, n: 0 },
};

/** The registered dataset the annex's selects list verbatim (its own
 *  SMILES column included). */
const ANNEX_DATASET: DatasetView = {
  dataset_id: "ds-000576",
  name: "corpus.csv",
  source_filename: "corpus.csv",
  size_bytes: 512,
  shape: [24, 2],
  columns: ["smiles", "y"],
  target: "y",
  task: "regression",
  n_features: 1,
  feature_names: ["y"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-12-02T00:00:00Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  jobState.snapshots = {};
  generativeMocks.objectives.mockResolvedValue({
    objectives: [
      { kind: "qed", class: "QedObjective", params: {}, description: "quantified drug-likeness (0..1, higher better)" },
    ],
  });
  generativeMocks.priors.mockResolvedValue({ priors: [REGISTRY_PRIOR] });
  generativeMocks.metrics.mockReset();
  chemistryMocks.descriptors.mockReset();
  datasetsMocks.list.mockResolvedValue({ datasets: [ANNEX_DATASET] });
  datasetsMocks.view.mockResolvedValue(null);
  jobsMocks.result.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Arm the working set the way a user does: the prior-sample lane's
 *  own train + sample drive, then the Validate nav. */
async function armWorkingSet(sample: SampleResponse): Promise<void> {
  generativeMocks.trainPrior.mockResolvedValue({
    mode: "sync",
    prior: TRAINED_PRIOR,
  });
  generativeMocks.sample.mockResolvedValue(sample);
  await renderAtStage("Generate");
  await waitFor(() => {
    expect(generativeMocks.objectives).toHaveBeenCalled();
    expect(generativeMocks.priors).toHaveBeenCalled();
  });
  await userEvent.click(
    screen.getByRole("button", {
      name: en.generativeGenerate.trainPriorButton,
    }),
  );
  await waitFor(() => {
    expect(screen.getByText("smiles-prior")).toBeInTheDocument();
  });
  await userEvent.click(
    screen.getByRole("button", {
      name: en.generativeGenerate.sampleMoleculesButton,
    }),
  );
  await waitFor(() => {
    expect(generativeMocks.sample).toHaveBeenCalledWith({
      priorId: "prior-000576",
      n: 20,
      temperature: 1,
      topK: null,
      seed: null,
      maxLength: 120,
    });
  });
  await gotoStage("Validate");
}

describe("the Validate stage aria lane under the live locale (phase 6 r576)", () => {
  it("rides the reference select's aria from the dictionary with the machine values", async () => {
    await armWorkingSet(SAMPLE_RESULT);

    // the reference select carries the dictionary aria (the English
    // value is the pre-flight literal verbatim); the values + the
    // options' machine tokens stay machine
    const referenceSelect = screen.getByLabelText(
      en.generativeValidate.referenceSourceAria,
    );
    expect(referenceSelect).toHaveValue("none");
    expect(
      within(referenceSelect).getByText(
        en.generativeValidate.referenceNoneOption,
      ),
    ).toBeInTheDocument();
    expect(
      within(referenceSelect).getByText(
        fmt(en.generativeValidate.referenceInlineOptionTemplate, "5"),
      ),
    ).toBeInTheDocument();
    expect(
      within(referenceSelect).getByText(
        en.generativeValidate.referenceDatasetOption,
      ),
    ).toBeInTheDocument();
  });

  it("rides the headline grid's and the property-shift table's arias from the dictionary after the audit", async () => {
    generativeMocks.metrics.mockResolvedValue(METRICS_RESULT);
    await armWorkingSet(SAMPLE_RESULT);

    await userEvent.click(
      screen.getByRole("button", {
        name: en.generativeValidate.computeMetricsButton,
      }),
    );
    expect(await screen.findByText("60.0% (3/5)")).toBeInTheDocument();

    // the headline-metrics grid carries the dictionary aria on its
    // group element (the div has no semantic role — the attribute
    // selector, the docking-twin precedent); the MOSES headline
    // labels inside stay machine
    expect(
      document.querySelector(
        `[aria-label="${en.generativeValidate.headlineMetricsAria}"]`,
      ),
    ).not.toBeNull();
    expect(screen.getByText("validity")).toBeInTheDocument();
    expect(screen.getByText("IntDiv1")).toBeInTheDocument();

    // the property-shift table carries the dictionary aria as its
    // accessible name; the rows' own property names stay machine
    const table = screen.getByRole("table", {
      name: en.generativeValidate.propertyShiftsTableAria,
    });
    expect(within(table).getByText("MW")).toBeInTheDocument();
    expect(within(table).getByText("QED")).toBeInTheDocument();
    // the chart's own aria stays machine (the chart-instrument
    // precedent — the r552 adjudication)
    expect(
      screen
        .getAllByTestId("plotly-stub")
        .filter(
          (node) =>
            node.getAttribute("data-aria-label") ===
            "the MOSES property shifts as generated-versus-reference mean bars",
        ),
    ).toHaveLength(1);
  });

  it("rides the Filter stage's two prose placeholders from the dictionary after the validate verdict", async () => {
    chemistryMocks.descriptors.mockResolvedValue({
      mode: "sync",
      result: DESCRIPTOR_FRAME,
    });
    await armWorkingSet(SAMPLE_RESULT);

    await userEvent.click(
      screen.getByRole("button", { name: en.generativeValidate.validateButton }),
    );
    expect(
      await screen.findByRole("heading", {
        name: fmt(en.generativeValidate.validCardTitleTemplate, "3"),
      }),
    ).toBeInTheDocument();
    await gotoStage("Filter");

    // the Filter body itself stays an un-ridden stage (a later body
    // wave owns its labels); ONLY the two prose placeholders ride
    // the dictionary — the min/max inputs' accessible hooks stay
    // the region's own machine labels
    const minInput = screen.getByLabelText("min (blank = none)");
    expect(minInput).toHaveAttribute(
      "placeholder",
      en.generativeValidate.lowerBoundPlaceholder,
    );
    const maxInput = screen.getByLabelText("max (blank = none)");
    expect(maxInput).toHaveAttribute(
      "placeholder",
      en.generativeValidate.upperBoundPlaceholder,
    );
    // the property select's rows stay the frame's own machine column
    // names
    expect(screen.getByText("MolWt")).toBeInTheDocument();

    // the runtime locale switch moves the placeholders; the filter
    // body's own labels stay machine
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(minInput).toHaveAttribute(
      "placeholder",
      fa.generativeValidate.lowerBoundPlaceholder,
    );
    expect(maxInput).toHaveAttribute(
      "placeholder",
      fa.generativeValidate.upperBoundPlaceholder,
    );
    expect(screen.getByLabelText("min (blank = none)")).toBeInTheDocument();
  });

  it("rides the SELFIES robustness annex's two select arias from the dictionary with the machine rows", async () => {
    await renderAtStage();
    await gotoStage("SELFIES robustness — validity under corruption");
    // the registry fetch is async — wait for the annex's dataset rows
    // before the assertions
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });

    // the annex's dataset select carries the dictionary aria; its
    // rows stay the registry's own machine text
    const datasetSelect = await screen.findByLabelText(
      en.generativeValidate.selfiesDatasetAria,
    );
    await waitFor(() => {
      expect(within(datasetSelect).getByText("corpus.csv")).toBeInTheDocument();
    });
    // the annex's SMILES-column select carries the dictionary aria
    const columnSelect = screen.getByLabelText(
      en.generativeValidate.selfiesSmilesColumnAria,
    );
    expect(columnSelect).toHaveValue("");
    // picking the dataset opens its own column rows (machine)
    await userEvent.selectOptions(datasetSelect, "ds-000576");
    expect(within(columnSelect).getByText("smiles")).toBeInTheDocument();
    expect(within(columnSelect).getByText("y")).toBeInTheDocument();

    // the runtime locale switch moves the annex arias; the machine
    // rows stay verbatim
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    expect(
      screen.getByLabelText(fa.generativeValidate.selfiesDatasetAria),
    ).toHaveValue("ds-000576");
    expect(
      screen.getByLabelText(fa.generativeValidate.selfiesSmilesColumnAria),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.generativeValidate.selfiesDatasetAria),
    ).not.toBeInTheDocument();
    expect(within(columnSelect).getByText("smiles")).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the validate arias follow, the machine values stay", async () => {
    generativeMocks.metrics.mockResolvedValue(METRICS_RESULT);
    chemistryMocks.descriptors.mockResolvedValue({
      mode: "sync",
      result: DESCRIPTOR_FRAME,
    });
    await armWorkingSet(SAMPLE_RESULT);

    await userEvent.click(
      screen.getByRole("button", { name: en.generativeValidate.validateButton }),
    );
    expect(
      await screen.findByRole("heading", {
        name: fmt(en.generativeValidate.validCardTitleTemplate, "3"),
      }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", {
        name: en.generativeValidate.computeMetricsButton,
      }),
    );
    expect(await screen.findByText("60.0% (3/5)")).toBeInTheDocument();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the reference select's accessible name follows the Persian;
    // its VALUES stay the machine none/inline/dataset vocabulary
    const referenceSelect = screen.getByLabelText(
      fa.generativeValidate.referenceSourceAria,
    );
    expect(referenceSelect).toHaveValue("none");
    // the headline grid's aria follows the Persian; the MOSES
    // headline labels inside stay machine
    expect(
      document.querySelector(
        `[aria-label="${fa.generativeValidate.headlineMetricsAria}"]`,
      ),
    ).not.toBeNull();
    expect(
      document.querySelector(
        `[aria-label="${en.generativeValidate.headlineMetricsAria}"]`,
      ),
    ).toBeNull();
    expect(screen.getByText("validity")).toBeInTheDocument();
    // the property-shift table's accessible name follows the Persian;
    // the rows' own names stay machine
    const table = screen.getByRole("table", {
      name: fa.generativeValidate.propertyShiftsTableAria,
    });
    expect(within(table).getByText("MW")).toBeInTheDocument();
    // the English arias are gone
    expect(
      screen.queryByLabelText(en.generativeValidate.referenceSourceAria),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("table", {
        name: en.generativeValidate.propertyShiftsTableAria,
      }),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });
});

describe("the r576 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen aria anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.generativeValidate).sort()).toEqual(
      Object.keys(en.generativeValidate).sort(),
    );
    expect(Object.keys(en.generativeValidate)).toHaveLength(36);

    // the frozen English aria anchors and placeholders (the
    // pre-flight literals verbatim)
    expect(en.generativeValidate.referenceSourceAria).toBe(
      "metrics reference source",
    );
    expect(en.generativeValidate.headlineMetricsAria).toBe(
      "moses headline metrics",
    );
    expect(en.generativeValidate.propertyShiftsTableAria).toBe(
      "moses property shifts",
    );
    expect(en.generativeValidate.selfiesDatasetAria).toBe(
      "the SELFIES robustness dataset",
    );
    expect(en.generativeValidate.selfiesSmilesColumnAria).toBe(
      "the SELFIES robustness smiles column",
    );
    expect(en.generativeValidate.lowerBoundPlaceholder).toBe(
      "no lower bound",
    );
    expect(en.generativeValidate.upperBoundPlaceholder).toBe(
      "no upper bound",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.generativeValidate.referenceSourceAria).not.toBe(
      "metrics reference source",
    );
    expect(fa.generativeValidate.headlineMetricsAria).toContain("MOSES");
    expect(fa.generativeValidate.propertyShiftsTableAria).toContain("MOSES");
    expect(fa.generativeValidate.selfiesDatasetAria).toContain("SELFIES");
    expect(fa.generativeValidate.selfiesSmilesColumnAria).toContain("SELFIES");
    expect(fa.generativeValidate.selfiesSmilesColumnAria).toContain("SMILES");

    // the Persian is real Persian (every value carries Arabic-script
    // characters)
    for (const key of Object.keys(fa.generativeValidate)) {
      expect(
        fa.generativeValidate[key as keyof typeof fa.generativeValidate],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian aria anchor pinned literally (the reference select)
    expect(fa.generativeValidate.referenceSourceAria).toBe(
      "منبعِ مرجعِ سنجه‌ها",
    );
  });
});
