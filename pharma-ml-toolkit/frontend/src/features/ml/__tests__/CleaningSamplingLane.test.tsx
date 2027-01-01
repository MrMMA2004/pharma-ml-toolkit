import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CleaningSamplingLane } from "@/features/ml/CleaningSamplingLane";
import type {
  CleaningCatalogView,
  CleaningRunView,
  DerivedDatasetView,
  SamplingCatalogView,
  SamplingDrawView,
} from "@/services/ml/dataCleaning";

/**
 * part25 Phase 14 — the cleaning + sampling lane as complete
 * component-level user flows:
 *
 *   the catalog        — the nine kinds render with the learning
 *                        flags; the fit-frame rule paints;
 *   the preview        — the dry run renders the per-op audit
 *                        (changed/dropped counts + the per-row
 *                        reasons + the frozen learned parameters)
 *                        and withholds the frame;
 *   the apply          — the registered derived dataset renders
 *                        (name, op chain, rows);
 *   the undo           — the replay renders the shortened chain;
 *   the honest 422     — a backend validation error surfaces
 *                        verbatim in the banner, never swallowed;
 *   the sampling draw  — a probability design paints its inclusion
 *                        probabilities and weights; a non-probability
 *                        design paints the not-representative
 *                        statement instead (the numbers that do not
 *                        exist are never invented);
 *   the splits note    — the sampling-vs-splits separation paints.
 *
 * Services are mocked at the network boundary only; the component,
 * its state machine, the runtime parsers, and the DOM are the real
 * ones.
 */

const mocks = vi.hoisted(() => ({
  cleaningCatalog: vi.fn(),
  preview: vi.fn(),
  apply: vi.fn(),
  undo: vi.fn(),
  derived: vi.fn(),
  samplingCatalog: vi.fn(),
  draw: vi.fn(),
}));

vi.mock("@/services/ml/dataCleaning", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/dataCleaning")>();
  return {
    ...actual,
    cleaningApi: {
      ...actual.cleaningApi,
      catalog: mocks.cleaningCatalog,
      preview: mocks.preview,
      apply: mocks.apply,
      undo: mocks.undo,
      derived: mocks.derived,
    },
    samplingApi: {
      ...actual.samplingApi,
      catalog: mocks.samplingCatalog,
      draw: mocks.draw,
    },
  };
});

const CLEANING_CATALOG: CleaningCatalogView = {
  kinds: [
    { kind: "rename", description: "rename columns", params: { mapping: "dict" }, learning: false },
    { kind: "duplicates", description: "drop duplicates", params: { keep: "first" }, learning: false },
    { kind: "missing", description: "handle nulls", params: { strategy: "drop_rows" }, learning: true },
    { kind: "outliers", description: "fence outliers", params: { method: "iqr" }, learning: true },
    { kind: "scale", description: "scale a score", params: { method: "zscore" }, learning: true },
  ],
  learningKinds: ["dummy", "missing", "outliers", "scale"],
  fitFrameRule: "learning operations fit on the training fold",
  dryRunRule: "the audit without the artifact",
  undoRule: "a deterministic replay",
};

const PREVIEW_RUN: CleaningRunView = {
  dryRun: true,
  sourceName: "preview",
  fitScope: "provided-frame",
  nChanged: 1,
  nDropped: 2,
  reports: [
    {
      kind: "missing",
      nChanged: 1,
      nDropped: 0,
      changedRows: [1],
      droppedRows: [],
      reasons: { "1": "missing: filled logp with median 2.5 (fit frame)" },
      fitParams: { logp: 2.5 },
      notes: [],
    },
    {
      kind: "duplicates",
      nChanged: 0,
      nDropped: 2,
      changedRows: [],
      droppedRows: [1, 3],
      reasons: { "1": "duplicate of row 0 (subset=['assay'], keep='first')" },
      fitParams: null,
      notes: [],
    },
  ],
  nRows: null,
  columns: null,
  registration: null,
};

const APPLY_RUN: CleaningRunView = {
  dryRun: false,
  sourceName: "lane-demo-source",
  fitScope: "provided-frame",
  nChanged: 1,
  nDropped: 2,
  reports: PREVIEW_RUN.reports,
  nRows: 4,
  columns: { cmpd: ["C01", "C03", "C05", "C06"] },
  registration: {
    name: "lane-derived-1",
    operations: ["missing", "duplicates"],
    nRows: 4,
  },
};

const UNDO_RUN: CleaningRunView = {
  dryRun: false,
  sourceName: "source",
  fitScope: "undo(-1)",
  nChanged: 1,
  nDropped: 0,
  reports: [
    {
      kind: "missing",
      nChanged: 1,
      nDropped: 0,
      changedRows: [1],
      droppedRows: [],
      reasons: { "1": "missing: filled logp with median 2.5 (fit frame)" },
      fitParams: { logp: 2.5 },
      notes: [],
    },
  ],
  nRows: 6,
  columns: null,
  registration: null,
};

const DERIVED: DerivedDatasetView[] = [
  {
    name: "lane-derived-1",
    sourceName: "lane-demo-source",
    sourceFingerprint: "abc123",
    operations: ["missing", "duplicates"],
    nRows: 4,
    nColumns: 4,
    fitScope: "provided-frame",
  },
];

const SAMPLING_CATALOG: SamplingCatalogView = {
  probability: ["simple_random", "systematic", "stratified", "cluster", "multistage"],
  nonProbability: ["convenience", "snowball", "quota", "purposive"],
  designs: {
    stratified: {
      design: "stratified", probability: true, representative: true,
      params: { stratum: "str (required)" },
      inclusion: "pi = n_h/N_h",
    },
    convenience: {
      design: "convenience", probability: false, representative: false,
      params: { n: "int" },
      inclusion: "none exist",
    },
  },
  splitsNote:
    "Sampling describes a population; the model splits live in pharmaml.ml.splits.",
  honestyRule: "a non-probability sample is never reported representative",
};

const PROBABILITY_DRAW: SamplingDrawView = {
  design: "stratified",
  probability: true,
  representative: true,
  statement: "A probability sample under the stratified design.",
  seed: 42,
  nPopulation: 6,
  nSample: 4,
  inclusionProb: [0.5, 0.5, 1.0, 1.0],
  weight: [2.0, 2.0, 1.0, 1.0],
  columns: { cmpd: ["C01", "C03", "C05", "C06"] },
};

const NON_PROBABILITY_DRAW: SamplingDrawView = {
  design: "convenience",
  probability: false,
  representative: false,
  statement:
    "A non-probability sample: it is not representative of the population.",
  seed: null,
  nPopulation: 6,
  nSample: 2,
  inclusionProb: null,
  weight: null,
  columns: { cmpd: ["C01", "C02"] },
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cleaningCatalog.mockResolvedValue(CLEANING_CATALOG);
  mocks.samplingCatalog.mockResolvedValue(SAMPLING_CATALOG);
  mocks.derived.mockResolvedValue([]);
});

describe("the cleaning workbench", () => {
  it("renders the catalog: the kinds, the learning flags, the fit rule", async () => {
    render(<CleaningSamplingLane />);
    expect(
      await screen.findByText(/5 operation kinds/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/4 learn from data/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/learning operations fit on the training fold/),
    ).toBeInTheDocument();
  });

  it("previews: the dry-run audit with per-row reasons and frozen params", async () => {
    mocks.preview.mockResolvedValue(PREVIEW_RUN);
    render(<CleaningSamplingLane />);
    await screen.findByText(/5 operation kinds/);
    await userEvent.click(
      screen.getByRole("button", { name: /Preview \(dry run\)/ }),
    );
    await waitFor(() =>
      expect(screen.getByText(/dry run · fit scope/)).toBeInTheDocument(),
    );
    expect(screen.getByText(/1 changed · 2 dropped/)).toBeInTheDocument();
    expect(
      screen.getByText(/missing: filled logp with median 2\.5/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/duplicate of row 0/),
    ).toBeInTheDocument();
    expect(screen.getByText(/frozen: /)).toBeInTheDocument();
    expect(mocks.preview).toHaveBeenCalledTimes(1);
  });

  it("applies + registers the derived dataset", async () => {
    mocks.apply.mockResolvedValue(APPLY_RUN);
    mocks.derived.mockResolvedValue(DERIVED);
    render(<CleaningSamplingLane />);
    await screen.findByText(/5 operation kinds/);
    await userEvent.click(
      screen.getByRole("button", { name: /Apply \+ register derived/ }),
    );
    await waitFor(() =>
      expect(
        screen.getByText(/registered derived dataset/),
      ).toBeInTheDocument(),
    );
    // the name paints twice: the registration line + the registry list
    expect(screen.getAllByText(/lane-derived-1/).length).toBe(2);
    expect(screen.getByText(/4 rows out/)).toBeInTheDocument();
    expect(mocks.apply).toHaveBeenCalledTimes(1);
  });

  it("undoes the last step (the replay renders the shortened chain)", async () => {
    mocks.undo.mockResolvedValue(UNDO_RUN);
    render(<CleaningSamplingLane />);
    await screen.findByText(/5 operation kinds/);
    await userEvent.click(
      screen.getByRole("button", { name: /Undo last step/ }),
    );
    await waitFor(() =>
      expect(screen.getByText(/undo\(-1\)/)).toBeInTheDocument(),
    );
    expect(mocks.undo).toHaveBeenCalledTimes(1);
  });

  it("surfaces a backend 422 verbatim in the banner", async () => {
    mocks.preview.mockRejectedValue(
      new Error("unknown cleaning op kind 'explode'"),
    );
    render(<CleaningSamplingLane />);
    await screen.findByText(/5 operation kinds/);
    await userEvent.click(
      screen.getByRole("button", { name: /Preview \(dry run\)/ }),
    );
    await waitFor(() =>
      expect(
        screen.getByText(/unknown cleaning op kind 'explode'/),
      ).toBeInTheDocument(),
    );
  });
});

describe("the sampling designer", () => {
  it("renders the designs split: 5 probability + 4 non-probability + the splits note", async () => {
    render(<CleaningSamplingLane />);
    expect(
      await screen.findByText(/5 probability designs/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/4 non-probability designs/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/the model splits live in pharmaml\.ml\.splits/),
    ).toBeInTheDocument();
  });

  it("draws a probability design: probabilities + weights paint", async () => {
    mocks.draw.mockResolvedValue(PROBABILITY_DRAW);
    render(<CleaningSamplingLane />);
    await screen.findByText(/5 probability designs/);
    await userEvent.click(screen.getByRole("button", { name: /Draw sample/ }));
    await waitFor(() =>
      expect(screen.getAllByText(/probability design/).length).toBeGreaterThan(
        1,
      ),
    );
    expect(
      screen.getByText(/inclusion probabilities: 0\.500, 0\.500/),
    ).toBeInTheDocument();
    expect(screen.getByText(/weights: 2\.00, 2\.00/)).toBeInTheDocument();
  });

  it("draws a non-probability design: the honesty statement paints, no fabricated numbers", async () => {
    mocks.draw.mockResolvedValue(NON_PROBABILITY_DRAW);
    render(<CleaningSamplingLane />);
    await screen.findByText(/5 probability designs/);
    await userEvent.selectOptions(
      screen.getByLabelText(/Design/),
      "convenience",
    );
    await userEvent.click(screen.getByRole("button", { name: /Draw sample/ }));
    await waitFor(() =>
      expect(
        screen.getAllByText(/non-probability design/).length,
      ).toBeGreaterThan(1),
    );
    expect(
      screen.getByText(/not representative of the population/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/inclusion probabilities:/)).toBeNull();
    expect(screen.getByText(/\(unused\)/)).toBeInTheDocument();
  });
});
