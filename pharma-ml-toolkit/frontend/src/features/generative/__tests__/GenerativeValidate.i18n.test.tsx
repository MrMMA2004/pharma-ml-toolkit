import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { gotoStage, renderAtStage } from "./genStageNav";
import type { PriorView, SampleResponse } from "@/services/generative/client";
import { en, fa, fmt } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r552 — the thirty-rounds firing continuing) — the
 * Generative page-body's Validate stage lane rides the live locale
 * through the ``generativeValidate`` branch: the blank-SMILES
 * accounting note (the descriptor request's own contract dropping the
 * blanks before the fire, the backend's own blank-as-invalid verdict),
 * the validate pair with its busy label and the descriptor route note
 * (POST /api/v1/chemistry/descriptors over the working set — the
 * frame's own index is the validity verdict), the job relay's result
 * label, the valid/invalid verdict cards with their count templates
 * and descriptions, the verdict empty state, the MOSES generation
 * metrics card with its description (the honest "not measured", never
 * a fake 1.0), the reference-corpus label with its three options (the
 * inline starting-molecules template included), the compute pair with
 * its busy label, the working-set count note, the novelty
 * not-measured note, the IntDiv truncation note, the property-shifts
 * title with the four table headers, the reference lead with its
 * none-supplied note, and the metrics empty state — while every VALUE
 * stays machine: the MOSES validity/uniqueness/novelty/IntDiv1/
 * scaffold-diversity headline labels (the validity/QED/SA-class
 * vocabulary, together with the property rows' own MW/MolLogP/TPSA/QED
 * names), the SMILES tokens (the verdict lists' own molecule strings,
 * the working-set label the generate stage composed, the reference
 * source line), the backend's own route paths (POST
 * /api/v1/chemistry/descriptors, rdkit_all, chemistry.py), the
 * computed percentages and counts, the reference select's machine
 * values (none/inline/dataset), the aria labels, the
 * descriptor.progress telemetry, the em-dash null readouts, and the
 * property-shift chart's own instrumentation.
 *
 * PROVENANCE (the honest split of r552): the ride (the Validate stage
 * region of GenerativePage.tsx), this twin, and the staged en/fa
 * ``generativeValidate`` branches were authored together by the r552
 * wave-3 session; the main session lands the staged dictionaries and
 * verifies tsc/vitest after the wave merges. The English values are
 * byte-identical to the stage's pre-flight literals (the JSX
 * ``&apos;``/``&quot;`` entities normalized to the rendered
 * characters, the typographic apostrophes kept as typed); the Persian
 * is a real translation under the flight-1 rules (POST
 * /api/v1/chemistry/descriptors, rdkit_all, chemistry.py, MOSES,
 * IntDiv1, SMILES, none, null stay Latin inside the Persian prose).
 * Services are mocked at the network boundary only (the chemistry
 * descriptors mock rides the REAL parseDescriptorFrame through the
 * actual-module spread); the page, its state machines, and the DOM
 * are the real ones. The stage nav rides the shared genStageNav
 * helpers (the number-prefixed nav button, the way a user drives the
 * shell), and the working set is armed the way a user arms it — the
 * prior-sample lane's own train + sample drive, never state
 * injection.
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
  prior_id: "prior-000552",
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
  sample_url: "/api/v1/generative/priors/prior-000552/sample",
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
  prior_id: "prior-000552",
  n_requested: 20,
  n_sampled: 20,
  unique: 5,
  samples: ["CCO", "CCN", "CC(=O)O", "c1ccccc1C", "CC(C)Cc1ccc(O)cc1"],
  representation: "smiles",
  roundtrip: { n_raw: 20, n_decoded: 20, n_rejected: 0, rejected: [] },
  params: { temperature: 1, top_k: null, seed: null, max_length: 120 },
};

/** The sample lane's blank-carrying answer: one blank sampled SMILES
 *  rides the working set (the blank accounting's own drive). */
const SAMPLE_WITH_BLANK: SampleResponse = {
  ...SAMPLE_RESULT,
  n_requested: 3,
  n_sampled: 3,
  unique: 2,
  samples: ["CCO", "", "CCN"],
  roundtrip: { n_raw: 3, n_decoded: 3, n_rejected: 0, rejected: [] },
};

/** The descriptor frame the sync lane answers with (and the job relay
 *  re-serves raw): the index keeps request positions 0-2 — the last
 *  two working-set molecules are the backend's own parse drops. */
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

/** The MOSES audit's no-reference answer: the novelty honestly not
 *  measured, the IntDiv loops flagged truncated, the property rows
 *  carrying generated means only (null reference means stay null). */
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

/** The MOSES audit's inline-reference answer: the novelty measured
 *  against the inline starting molecules, the property rows carrying
 *  both means. */
const METRICS_RESULT_INLINE = {
  ...METRICS_RESULT,
  novel_fraction: 0.667,
  n_novel: 2,
  pairwise_truncated: false,
  property_shifts: [
    { property: "MW", generated_mean: 50.4, reference_mean: 96.13, shift: -45.73 },
    { property: "MolLogP", generated_mean: -0.017, reference_mean: 1.25, shift: -1.267 },
  ],
  reference: { source: "inline", n: 5 },
};

/** The inline corpus the page ships by default (the inline reference
 *  option's count and the metrics request's reference pin). */
const INLINE_CORPUS = ["CCO", "CCN", "CC(=O)O", "c1ccccc1C", "CC(C)Cc1ccc(O)cc1"];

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
  datasetsMocks.list.mockResolvedValue({ datasets: [] });
  datasetsMocks.view.mockResolvedValue(null);
  jobsMocks.result.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** Arm the working set the way a user does: the prior-sample lane's
 *  own train + sample drive (the shipped default method), then the
 *  Validate nav. */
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
      priorId: "prior-000552",
      n: 20,
      temperature: 1,
      topK: null,
      seed: null,
      maxLength: 120,
    });
  });
  await gotoStage("Validate");
}

describe("the Validate stage lane under the live locale (phase 6 r552)", () => {
  it("renders the pre-run chrome from the dictionary with the lane disarmed (no working set)", async () => {
    await renderAtStage("Validate");

    // the validate pair + the route note ride the dictionary
    const button = screen.getByRole("button", {
      name: en.generativeValidate.validateButton,
    });
    expect(button).toBeDisabled();
    expect(screen.getByText(en.generativeValidate.descriptorRouteNote)).toBeInTheDocument();
    // the two empty states ride the dictionary
    expect(screen.getByText(en.generativeValidate.verdictEmptyState)).toBeInTheDocument();
    expect(screen.getByText(en.generativeValidate.metricsEmptyState)).toBeInTheDocument();
    // no blank note — the working set is empty, nothing is fabricated
    expect(
      screen.queryByText(
        fmt(en.generativeValidate.blankCountNoteTemplate, "0"),
      ),
    ).not.toBeInTheDocument();
    // the reference select: the label + the three options ride the
    // dictionary; the values stay machine
    expect(screen.getByText(en.generativeValidate.referenceCorpusLabel)).toBeInTheDocument();
    const referenceSelect = screen.getByLabelText("metrics reference source");
    expect(referenceSelect).toHaveValue("none");
    expect(
      screen.getByText(en.generativeValidate.referenceNoneOption),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmt(en.generativeValidate.referenceInlineOptionTemplate, "5"),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeValidate.referenceDatasetOption),
    ).toBeInTheDocument();
    // the compute pair rides the dictionary, disarmed
    expect(
      screen.getByRole("button", {
        name: en.generativeValidate.computeMetricsButton,
      }),
    ).toBeDisabled();
    // no request fired — the stage never validates un-armed
    expect(chemistryMocks.descriptors).not.toHaveBeenCalled();
    expect(generativeMocks.metrics).not.toHaveBeenCalled();
  });

  it("drives the sync validate lane: the payload pin, the verdict cards, the machine SMILES lists", async () => {
    chemistryMocks.descriptors.mockResolvedValue({
      mode: "sync",
      result: DESCRIPTOR_FRAME,
    });
    await armWorkingSet(SAMPLE_RESULT);

    // the armed idle state: the count note rides the dictionary
    // template with the machine working-set label suffix
    expect(
      screen.getByText(fmt(en.generativeValidate.workingSetCountNote, "5"), {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/20 sampled SMILES off smiles-prior \(sync lane\)/),
    ).toBeInTheDocument();
    // no blank note — this sample carried none
    expect(
      screen.queryByText(/blank sampled SMILES/),
    ).not.toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: en.generativeValidate.validateButton }),
    );
    // the request rides the backend's own descriptors contract — the
    // five working-set SMILES and the rdkit_all descriptor set
    await waitFor(() => {
      expect(chemistryMocks.descriptors).toHaveBeenCalledWith(
        ["CCO", "CCN", "CC(=O)O", "c1ccccc1C", "CC(C)Cc1ccc(O)cc1"],
        { descriptorSet: "rdkit_all" },
      );
    });

    // the verdict cards: the count templates + the descriptions ride
    // the dictionary; the SMILES lists stay machine, verbatim
    expect(
      await screen.findByRole("heading", {
        name: fmt(en.generativeValidate.validCardTitleTemplate, "3"),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeValidate.validCardDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: fmt(en.generativeValidate.invalidCardTitleTemplate, "2"),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeValidate.invalidCardDescription),
    ).toBeInTheDocument();
    for (const smiles of ["CCO", "CCN", "CC(=O)O"]) {
      expect(screen.getByText(smiles)).toBeInTheDocument();
    }
    for (const smiles of ["c1ccccc1C", "CC(C)Cc1ccc(O)cc1"]) {
      expect(screen.getByText(smiles)).toBeInTheDocument();
    }
    // the empty state is gone — the verdict landed
    expect(
      screen.queryByText(en.generativeValidate.verdictEmptyState),
    ).not.toBeInTheDocument();
    // the sync lane never rendered a job relay card
    expect(
      screen.queryByText(en.generativeValidate.descriptorResultLabel, {
        exact: false,
      }),
    ).not.toBeInTheDocument();
    // no descriptor.progress telemetry fabricated either
    expect(screen.queryByText(/descriptor\.progress:/)).not.toBeInTheDocument();
  });

  it("drives the blank-SMILES accounting: the note template, the dropped blank, the invalid lane", async () => {
    chemistryMocks.descriptors.mockResolvedValue({
      mode: "sync",
      result: {
        ...DESCRIPTOR_FRAME,
        shape: [2, 3] as [number, number],
        rows: DESCRIPTOR_FRAME.rows.slice(0, 2),
        index: ["0", "1"],
      },
    });
    await armWorkingSet(SAMPLE_WITH_BLANK);

    // the blank note rides the dictionary template with the machine
    // count; the count note carries the machine label
    expect(
      screen.getByText(fmt(en.generativeValidate.blankCountNoteTemplate, "1")),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fmt(en.generativeValidate.workingSetCountNote, "3"), {
        exact: false,
      }),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: en.generativeValidate.validateButton }),
    );
    // the request drops the blank before the fire (the descriptor
    // request's own contract — the payload pin)
    await waitFor(() => {
      expect(chemistryMocks.descriptors).toHaveBeenCalledWith(
        ["CCO", "CCN"],
        { descriptorSet: "rdkit_all" },
      );
    });

    // the verdict: the blank counts in the invalid lane (the
    // backend's own blank-as-invalid verdict, never hidden)
    expect(
      await screen.findByRole("heading", {
        name: fmt(en.generativeValidate.validCardTitleTemplate, "2"),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: fmt(en.generativeValidate.invalidCardTitleTemplate, "1"),
      }),
    ).toBeInTheDocument();
    // the blank note stays after the run — the accounting is stated
    expect(
      screen.getByText(fmt(en.generativeValidate.blankCountNoteTemplate, "1")),
    ).toBeInTheDocument();
  });

  it("drives the MOSES metrics lane: the reference select, the payload pin, the headline cells, the property-shift table", async () => {
    generativeMocks.metrics.mockResolvedValue(METRICS_RESULT);
    await armWorkingSet(SAMPLE_RESULT);

    // the card rides the dictionary
    expect(
      screen.getByRole("heading", {
        name: en.generativeValidate.metricsCardTitle,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.generativeValidate.metricsCardDescription),
    ).toBeInTheDocument();

    // compute with the default "none" reference
    await userEvent.click(
      screen.getByRole("button", {
        name: en.generativeValidate.computeMetricsButton,
      }),
    );
    // the request rides the backend's own metrics shape — the
    // generated working set, no reference, no dataset
    await waitFor(() => {
      expect(generativeMocks.metrics).toHaveBeenCalledWith({
        generated: ["CCO", "CCN", "CC(=O)O", "c1ccccc1C", "CC(C)Cc1ccc(O)cc1"],
        reference: null,
        datasetId: null,
        column: null,
      });
    });

    // the headline cells: the labels stay the MOSES vocabulary
    // (machine), the values stay machine (the percentages + counts)
    for (const label of [
      "validity",
      "uniqueness",
      "novelty",
      "IntDiv1",
      "scaffold diversity",
    ]) {
      expect(screen.getByText(label)).toBeInTheDocument();
    }
    expect(screen.getByText("60.0% (3/5)")).toBeInTheDocument();
    expect(screen.getByText("100.0% (3/3)")).toBeInTheDocument();
    expect(screen.getByText("0.812")).toBeInTheDocument();
    expect(screen.getByText("0.667 (2 scaffolds)")).toBeInTheDocument();
    // the novelty's honest not-measured note rides the dictionary
    expect(
      screen.getByText(en.generativeValidate.noveltyNotMeasuredNote),
    ).toBeInTheDocument();
    // the IntDiv truncation note rides the dictionary
    expect(
      screen.getByText(en.generativeValidate.pairwiseTruncatedNote),
    ).toBeInTheDocument();

    // the property-shifts title rides the dictionary; the chart's
    // aria stays machine (the chart-instrumentation precedent)
    expect(
      screen.getByText(en.generativeValidate.propertyShiftsTitle),
    ).toBeInTheDocument();
    expect(
      screen
        .getAllByTestId("plotly-stub")
        .filter(
          (node) =>
            node.getAttribute("data-aria-label") ===
            "the MOSES property shifts as generated-versus-reference mean bars",
        ),
    ).toHaveLength(1);

    // the property-shift table: the four headers ride the dictionary;
    // the rows stay machine (the QED/SA-class property names, the
    // three-decimal means, the em-dash null readouts)
    const table = screen.getByRole("table");
    expect(
      within(table).getByText(en.generativeValidate.propertyHeader),
    ).toBeInTheDocument();
    expect(
      within(table).getByText(en.generativeValidate.generatedMeanHeader),
    ).toBeInTheDocument();
    expect(
      within(table).getByText(en.generativeValidate.referenceMeanHeader),
    ).toBeInTheDocument();
    expect(
      within(table).getByText(en.generativeValidate.shiftHeader),
    ).toBeInTheDocument();
    for (const cell of ["MW", "MolLogP", "TPSA", "QED"]) {
      expect(within(table).getByText(cell)).toBeInTheDocument();
    }
    expect(within(table).getByText("50.400")).toBeInTheDocument();
    expect(within(table).getByText("-0.017")).toBeInTheDocument();
    expect(within(table).getAllByText("—").length).toBeGreaterThanOrEqual(8);

    // the reference line: the lead + the none-supplied note ride the
    // dictionary (the engine's own null, never a fake 1.0)
    expect(
      screen.getByText(en.generativeValidate.referenceNoneNote, {
        exact: false,
      }),
    ).toBeInTheDocument();
    // the metrics empty state is gone
    expect(
      screen.queryByText(en.generativeValidate.metricsEmptyState),
    ).not.toBeInTheDocument();
  });

  it("drives the inline reference: the payload pin and the machine reference line", async () => {
    generativeMocks.metrics.mockResolvedValue(METRICS_RESULT_INLINE);
    await armWorkingSet(SAMPLE_RESULT);

    const referenceSelect = screen.getByLabelText("metrics reference source");
    await userEvent.selectOptions(referenceSelect, "inline");
    expect(referenceSelect).toHaveValue("inline");

    await userEvent.click(
      screen.getByRole("button", {
        name: en.generativeValidate.computeMetricsButton,
      }),
    );
    // the request rides the inline starting molecules as the
    // reference corpus
    await waitFor(() => {
      expect(generativeMocks.metrics).toHaveBeenCalledWith({
        generated: ["CCO", "CCN", "CC(=O)O", "c1ccccc1C", "CC(C)Cc1ccc(O)cc1"],
        reference: INLINE_CORPUS,
        datasetId: null,
        column: null,
      });
    });

    // the novelty is measured now — the percentage + counts stay
    // machine; the truncation note honestly absent (the fixture's
    // own flag)
    expect(await screen.findByText("66.7% (2/3)")).toBeInTheDocument();
    expect(
      screen.queryByText(en.generativeValidate.pairwiseTruncatedNote),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.generativeValidate.noveltyNotMeasuredNote),
    ).not.toBeInTheDocument();
    // the reference line stays machine (the source + count the
    // backend reported)
    expect(
      screen.getByText("inline (5 SMILES)", { exact: false }),
    ).toBeInTheDocument();
  });

  it("rides the busy labels from the dictionary while the engines run", async () => {
    chemistryMocks.descriptors.mockImplementation(
      () => new Promise(() => undefined),
    );
    generativeMocks.metrics.mockImplementation(
      () => new Promise(() => undefined),
    );
    await armWorkingSet(SAMPLE_RESULT);

    const validateButton = screen.getByRole("button", {
      name: en.generativeValidate.validateButton,
    });
    await userEvent.click(validateButton);
    // the validate busy label rides the dictionary; the button
    // disarms itself
    expect(
      screen.getByText(en.generativeValidate.validatingBusyLabel),
    ).toBeInTheDocument();
    expect(validateButton).toBeDisabled();

    const computeButton = screen.getByRole("button", {
      name: en.generativeValidate.computeMetricsButton,
    });
    await userEvent.click(computeButton);
    expect(
      screen.getByText(en.generativeValidate.auditingBusyLabel),
    ).toBeInTheDocument();
    expect(computeButton).toBeDisabled();
    // no verdict, no headline — the payloads have not landed
    expect(
      screen.queryByRole("heading", {
        name: fmt(en.generativeValidate.validCardTitleTemplate, "3"),
      }),
    ).not.toBeInTheDocument();
    expect(screen.queryByText("60.0% (3/5)")).not.toBeInTheDocument();
  });

  it("renders the machine error strings verbatim through the shared error banner", async () => {
    chemistryMocks.descriptors.mockRejectedValue(
      new Error("descriptors failed: engine offline"),
    );
    await armWorkingSet(SAMPLE_RESULT);

    await userEvent.click(
      screen.getByRole("button", { name: en.generativeValidate.validateButton }),
    );
    // the backend's own error string stays machine, verbatim
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "Request failed: descriptors failed: engine offline",
    );

    // the dataset reference without a selection is the page's own
    // machine error (the handler's honest guard, never localized)
    const referenceSelect = screen.getByLabelText("metrics reference source");
    await userEvent.selectOptions(referenceSelect, "dataset");
    await userEvent.click(
      screen.getByRole("button", {
        name: en.generativeValidate.computeMetricsButton,
      }),
    );
    const secondAlert = await screen.findAllByRole("alert");
    expect(
      screen.getByText(
        "no dataset selected — pick one in the Define Starting Molecules stage",
      ),
    ).toBeInTheDocument();
    // the metrics request never fired — the guard refused it
    expect(generativeMocks.metrics).not.toHaveBeenCalled();
    expect(secondAlert.length).toBeGreaterThanOrEqual(1);
  });

  it("drives the job-mode relay: the result label rides, the frame relays, the verdict lands", async () => {
    chemistryMocks.descriptors.mockResolvedValue({
      mode: "job",
      job: {
        job_id: "job-r552-desc",
        operation: "chemistry.descriptors",
        category: "chemistry",
        state: "RUNNING",
        progress: 0,
        stage: "queued",
        error: null,
        created_at: "2026-12-02T00:00:00Z",
        started_at: "2026-12-02T00:00:01Z",
        finished_at: null,
        configuration: {},
        result_ready: false,
      },
    });
    jobsMocks.result.mockResolvedValue({ result: DESCRIPTOR_FRAME });
    jobState.snapshots["job-r552-desc"] = {
      view: {
        job_id: "job-r552-desc",
        operation: "chemistry.descriptors",
        category: "chemistry",
        state: "COMPLETED",
        progress: 100,
        stage: "done",
        error: null,
        created_at: "2026-12-02T00:00:00Z",
        started_at: "2026-12-02T00:00:01Z",
        finished_at: "2026-12-02T00:00:10Z",
        configuration: {},
        result_ready: true,
      },
    };
    await armWorkingSet(SAMPLE_RESULT);

    await userEvent.click(
      screen.getByRole("button", { name: en.generativeValidate.validateButton }),
    );
    // the job relay's machine state renders verbatim
    expect(await screen.findByText("COMPLETED")).toBeInTheDocument();
    // the result label rides the dictionary alongside the machine
    // operation
    expect(
      await screen.findByText(en.generativeValidate.descriptorResultLabel, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/chemistry\.descriptors/)).toBeInTheDocument();
    // the relayed frame lands through the REAL parseDescriptorFrame —
    // the verdict cards open
    expect(
      await screen.findByRole("heading", {
        name: fmt(en.generativeValidate.validCardTitleTemplate, "3"),
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("CCO")).toBeInTheDocument();
    // no descriptor.progress telemetry arrived over the mocked
    // stream — the note never fabricates
    expect(screen.queryByText(/descriptor\.progress:/)).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine payload stays", async () => {
    chemistryMocks.descriptors.mockResolvedValue({
      mode: "sync",
      result: DESCRIPTOR_FRAME,
    });
    generativeMocks.metrics.mockResolvedValue(METRICS_RESULT);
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
    await waitFor(() => {
      expect(screen.getByText("60.0% (3/5)")).toBeInTheDocument();
    });

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the chrome follows the live locale
    expect(
      screen.getByRole("button", { name: fa.generativeValidate.validateButton }),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.generativeValidate.descriptorRouteNote)).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: fmt(fa.generativeValidate.validCardTitleTemplate, "3"),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: fmt(fa.generativeValidate.invalidCardTitleTemplate, "2"),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.generativeValidate.validCardDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: fa.generativeValidate.metricsCardTitle,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.generativeValidate.metricsCardDescription),
    ).toBeInTheDocument();
    // the reference select's visible label + options ride the
    // Persian; the machine values stay machine and the aria chrome
    // follows the locale (the r562-591 aria long-tail class)
    expect(screen.getByText(fa.generativeValidate.referenceCorpusLabel)).toBeInTheDocument();
    const referenceSelect = screen.getByLabelText(fa.generativeValidate.referenceSourceAria);
    expect(referenceSelect).toHaveValue("none");
    expect(
      screen.getByText(fa.generativeValidate.referenceNoneOption),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fmt(fa.generativeValidate.referenceInlineOptionTemplate, "5"),
      ),
    ).toBeInTheDocument();
    // the property-shift table headers ride the Persian; the rows and
    // the headline labels/values stay machine
    const table = screen.getByRole("table");
    expect(within(table).getByText(fa.generativeValidate.propertyHeader)).toBeInTheDocument();
    expect(
      within(table).getByText(fa.generativeValidate.generatedMeanHeader),
    ).toBeInTheDocument();
    expect(
      within(table).getByText(fa.generativeValidate.referenceMeanHeader),
    ).toBeInTheDocument();
    expect(within(table).getByText(fa.generativeValidate.shiftHeader)).toBeInTheDocument();
    expect(within(table).getByText("MW")).toBeInTheDocument();
    expect(within(table).getByText("QED")).toBeInTheDocument();
    expect(screen.getByText("validity")).toBeInTheDocument();
    expect(screen.getByText("IntDiv1")).toBeInTheDocument();
    // the headline values + the verdict lists stay machine
    expect(screen.getByText("60.0% (3/5)")).toBeInTheDocument();
    expect(screen.getByText("0.667 (2 scaffolds)")).toBeInTheDocument();
    expect(screen.getByText("CCO")).toBeInTheDocument();
    expect(screen.getByText("c1ccccc1C")).toBeInTheDocument();
    // the novelty + reference notes + the truncation note ride the
    // Persian with the machine tokens kept Latin
    expect(
      screen.getByText(fa.generativeValidate.noveltyNotMeasuredNote),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.generativeValidate.pairwiseTruncatedNote),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.generativeValidate.referenceNoneNote, {
        exact: false,
      }),
    ).toBeInTheDocument();
    // the English chrome is gone
    expect(
      screen.queryByRole("button", {
        name: en.generativeValidate.validateButton,
      }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.generativeValidate.descriptorRouteNote),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.generativeValidate.metricsCardTitle),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the validate lane in Persian from the start: the chrome and the verdict, no English", async () => {
    chemistryMocks.descriptors.mockResolvedValue({
      mode: "sync",
      result: DESCRIPTOR_FRAME,
    });
    generativeMocks.metrics.mockResolvedValue(METRICS_RESULT_INLINE);
    generativeMocks.trainPrior.mockResolvedValue({
      mode: "sync",
      prior: TRAINED_PRIOR,
    });
    generativeMocks.sample.mockResolvedValue(SAMPLE_RESULT);
    await renderAtStage("Select Generation Method");
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    await gotoStage(fa.stageVocabulary["generative-ai"].generate.label);
    await userEvent.click(
      screen.getByRole("button", { name: fa.generativeGenerate.trainPriorButton }),
    );
    await waitFor(() => {
      expect(screen.getByText("smiles-prior")).toBeInTheDocument();
    });
    await userEvent.click(
      screen.getByRole("button", {
        name: fa.generativeGenerate.sampleMoleculesButton,
      }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(
          fmt(
            fa.generativeGenerate.workingSetTemplate,
            "20 sampled SMILES off smiles-prior (sync lane)",
          ),
        ),
      ).toBeInTheDocument();
    });
    await gotoStage(fa.stageVocabulary["generative-ai"].validate.label);

    // the Persian chrome renders from the start
    expect(
      screen.getByRole("button", { name: fa.generativeValidate.validateButton }),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.generativeValidate.descriptorRouteNote)).toBeInTheDocument();
    expect(screen.getByText(fa.generativeValidate.verdictEmptyState)).toBeInTheDocument();
    expect(screen.getByText(fa.generativeValidate.metricsEmptyState)).toBeInTheDocument();
    expect(
      screen.getByText(fmt(fa.generativeValidate.workingSetCountNote, "5"), {
        exact: false,
      }),
    ).toBeInTheDocument();

    // drive the sync validate in Persian
    await userEvent.click(
      screen.getByRole("button", { name: fa.generativeValidate.validateButton }),
    );
    expect(
      await screen.findByRole("heading", {
        name: fmt(fa.generativeValidate.validCardTitleTemplate, "3"),
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("CCO")).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: fmt(fa.generativeValidate.invalidCardTitleTemplate, "2"),
      }),
    ).toBeInTheDocument();

    // drive the metrics in Persian (the inline reference fixture);
    // the select's aria chrome follows the locale
    const referenceSelect = screen.getByLabelText(fa.generativeValidate.referenceSourceAria);
    await userEvent.selectOptions(referenceSelect, "inline");
    await userEvent.click(
      screen.getByRole("button", {
        name: fa.generativeValidate.computeMetricsButton,
      }),
    );
    expect(await screen.findByText("66.7% (2/3)")).toBeInTheDocument();
    expect(
      screen.getByText("inline (5 SMILES)", { exact: false }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.generativeValidate.propertyShiftsTitle),
    ).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByText(fa.generativeValidate.propertyHeader)).toBeInTheDocument();
    expect(within(table).getByText("MW")).toBeInTheDocument();

    // the English chrome never rendered in this drive
    expect(
      screen.queryByText(en.generativeValidate.descriptorRouteNote),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", {
        name: en.generativeValidate.validateButton,
      }),
    ).not.toBeInTheDocument();
  });
});

describe("the r552 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.generativeValidate).sort()).toEqual(
      Object.keys(en.generativeValidate).sort(),
    );
    expect(Object.keys(en.generativeValidate)).toHaveLength(36);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim, the JSX entities
    // normalized to the rendered characters)
    expect(en.generativeValidate.validateButton).toBe(
      "Validate generated molecules",
    );
    expect(en.generativeValidate.validatingBusyLabel).toBe("validating…");
    expect(en.generativeValidate.auditingBusyLabel).toBe("auditing…");
    expect(en.generativeValidate.descriptorResultLabel).toBe(
      "the descriptor frame relay",
    );
    expect(en.generativeValidate.validCardTitleTemplate).toBe("Valid — {0}");
    expect(en.generativeValidate.invalidCardTitleTemplate).toBe("Invalid — {0}");
    expect(en.generativeValidate.referenceCorpusLabel).toBe("reference corpus");
    expect(en.generativeValidate.referenceNoneOption).toBe(
      "none (novelty not measured)",
    );
    expect(en.generativeValidate.referenceInlineOptionTemplate).toBe(
      "the inline starting molecules ({0})",
    );
    expect(en.generativeValidate.noveltyNotMeasuredNote).toBe(
      "not measured (no reference)",
    );
    expect(en.generativeValidate.propertyShiftsTitle).toBe(
      "property shifts — generated vs reference means",
    );
    expect(en.generativeValidate.referenceLead).toBe("the reference:");
    expect(en.generativeValidate.descriptorRouteNote).toBe(
      "POST /api/v1/chemistry/descriptors (rdkit_all) over the working set — the backend drops every SMILES it cannot parse, so the frame's own index is the validity verdict, never a client-side guess",
    );
    expect(en.generativeValidate.metricsCardDescription).toBe(
      "How good the generated set is, the MOSES way — validity, uniqueness, internal diversity, and property shifts against a chosen reference corpus. Novelty needs that reference; without one it renders the honest \"not measured\", never a fake 1.0.",
    );
    expect(en.generativeValidate.blankCountNoteTemplate).toBe(
      "{0} blank sampled SMILES — the descriptor request’s own contract (chemistry.py’s non-empty-string validator) drops them before the request fires; they count in the invalid lane below, the backend’s own blank-as-invalid verdict, never hidden.",
    );
    expect(en.generativeValidate.metricsEmptyState).toBe(
      "The metrics card rides the working set from Generate — validity confirmed against the parse verdict, uniqueness, novelty vs your reference corpus, the internal diversity and the property-shift table.",
    );

    // the machine tokens stay Latin inside the LIVE Persian prose
    for (const token of [
      "POST /api/v1/chemistry/descriptors",
      "rdkit_all",
      "SMILES",
    ]) {
      expect(fa.generativeValidate.descriptorRouteNote).toContain(token);
    }
    expect(fa.generativeValidate.blankCountNoteTemplate).toContain("chemistry.py");
    expect(fa.generativeValidate.blankCountNoteTemplate).toContain("SMILES");
    expect(fa.generativeValidate.blankCountNoteTemplate).toContain("{0}");
    expect(fa.generativeValidate.metricsCardTitle).toContain("MOSES");
    expect(fa.generativeValidate.computeMetricsButton).toContain("MOSES");
    expect(fa.generativeValidate.metricsCardDescription).toContain("MOSES");
    expect(fa.generativeValidate.pairwiseTruncatedNote).toContain("IntDiv");
    expect(fa.generativeValidate.validCardTitleTemplate).toContain("{0}");
    expect(fa.generativeValidate.invalidCardTitleTemplate).toContain("{0}");
    expect(fa.generativeValidate.workingSetCountNote).toContain("{0}");
    expect(fa.generativeValidate.referenceInlineOptionTemplate).toContain("{0}");
    expect(fa.generativeValidate.referenceNoneOption).toContain("none");
    expect(fa.generativeValidate.referenceNoneNote).toContain("null");
    expect(fa.generativeValidate.referenceLead).toContain(":");

    // the Persian is real Persian (every value carries Arabic-script
    // characters)
    for (const key of Object.keys(fa.generativeValidate)) {
      expect(
        fa.generativeValidate[key as keyof typeof fa.generativeValidate],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the shared busy label)
    expect(fa.generativeValidate.validatingBusyLabel).toBe(
      "در حالِ اعتبارسنجی…",
    );
  });
});
