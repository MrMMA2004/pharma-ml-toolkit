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
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r533 — the thirty-rounds firing continuing) — the ML
 * page's Cleaning/Sampling annex lane (the part25 Phase-14 cards: the
 * auditable cleaning workbench and the survey sampling designer) rides
 * the live locale through the new ``mlCleaningSampling`` branch (the
 * FeatureChips precedent: the component itself binds the dictionary, so
 * the standalone render IS the page's lane): the card titles, the catalog
 * lines' chrome, the chain label with its malformed-JSON error, the
 * buttons with their busy labels, the audit lines' chrome templates, the
 * design select's display names, the n/seed labels, and the draw lines'
 * templates localize. Every VALUE stays machine (the backend's own
 * fit-frame rule and splits note, the per-row reasons, the frozen
 * parameters JSON, the draw's own honesty statement, the counts, and the
 * design ids as request vocabulary). The machine tokens stay Latin inside
 * the Persian prose. Services are mocked at the network boundary only;
 * the component and its DOM are the real ones.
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

// the cleaning/sampling fixtures carry exactly the fields the rendered
// branches read (the backend's own prose fields stay machine verbatim)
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
  mocks.cleaningCatalog.mockReset().mockResolvedValue(CLEANING_CATALOG);
  mocks.samplingCatalog.mockReset().mockResolvedValue(SAMPLING_CATALOG);
  mocks.derived.mockReset().mockResolvedValue([]);
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML Cleaning/Sampling lane under the live locale (phase 6 r533)", () => {
  it("renders the lane chrome from the dictionary with the machine rows standing", async () => {
    mocks.preview.mockResolvedValue(PREVIEW_RUN);
    render(<CleaningSamplingLane />);

    // the cleaning card rides the branch (English = verbatim)
    expect(screen.getByText(en.mlCleaningSampling.cleaningTitle)).toBeInTheDocument();
    expect(screen.getByText(en.mlCleaningSampling.chainLabel)).toBeInTheDocument();
    // the catalog lines ride the async answers — the await keeps the
    // drive honest (the catalog promise lands a tick after the mount)
    expect(
      await screen.findByText(/5 operation kinds · 4 learn from data/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlCleaningSampling.previewButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlCleaningSampling.applyButton }),
    ).toBeInTheDocument();

    // the sampling card rides the branch; the design display names ride it
    expect(screen.getByText(en.mlCleaningSampling.samplingTitle)).toBeInTheDocument();
    expect(
      await screen.findByText(/5 probability designs/),
    ).toBeInTheDocument();
    expect(screen.getByText(/4 non-probability designs/)).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: en.mlCleaningSampling.designSimpleRandom }),
    ).toBeInTheDocument();

    // the backend's own prose stays machine (rendered verbatim)
    expect(
      screen.getByText(/learning operations fit on the training fold/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/the model splits live in pharmaml\.ml\.splits/),
    ).toBeInTheDocument();

    // the dry-run drive: the audit lines' chrome templates with the
    // machine counts, reasons, and frozen parameters standing
    await userEvent.click(
      screen.getByRole("button", { name: en.mlCleaningSampling.previewButton }),
    );
    expect(await screen.findByText(/dry run · fit scope/)).toBeInTheDocument();
    expect(screen.getByText(/1 changed · 2 dropped/)).toBeInTheDocument();
    expect(
      screen.getByText(/row 1: missing: filled logp with median 2\.5/),
    ).toBeInTheDocument();
    expect(screen.getByText(/learned from the fit table/)).toBeInTheDocument();
    expect(screen.getByText(/frozen: \{"logp":2\.5\}/)).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine rows survive", async () => {
    mocks.preview.mockResolvedValue(PREVIEW_RUN);
    render(<CleaningSamplingLane />);
    await userEvent.click(
      screen.getByRole("button", { name: en.mlCleaningSampling.previewButton }),
    );
    expect(await screen.findByText(/dry run · fit scope/)).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the chrome follows the Persian branch
    expect(screen.getByText(fa.mlCleaningSampling.cleaningTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.mlCleaningSampling.samplingTitle)).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlCleaningSampling.cleaningTitle),
    ).not.toBeInTheDocument();

    // the catalog line rides the Persian template with the machine
    // counts standing; the audit line's words ride the Persian branch
    expect(screen.getByText(/گونهٔ عملیات/)).toBeInTheDocument();
    expect(screen.getByText(/اجرایِ خشک · دامنهٔ برازش/)).toBeInTheDocument();
    expect(
      screen.getByText(/1 تغییر‌یافته · 2 حذف‌شده/),
    ).toBeInTheDocument();

    // the per-row reason rides the Persian template with the backend's
    // own prose verbatim; the frozen parameters JSON stays machine
    expect(
      screen.getByText(/ردیف 1: missing: filled logp with median 2\.5/),
    ).toBeInTheDocument();
    expect(screen.getByText(/منجمد: \{"logp":2\.5\}/)).toBeInTheDocument();

    // the backend's own rule and the design display names stay on their
    // own sides (the rule machine, the display names Persian)
    expect(
      screen.getByText(/learning operations fit on the training fold/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("option", { name: fa.mlCleaningSampling.designSimpleRandom }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlCleaningSampling.previewButton }),
    ).toBeInTheDocument();
  });

  it("the busy label, the request vocabulary, and the catalog-failure banner ride their own sides", async () => {
    // the busy label: a pending preview keeps the button on its busy
    // string, and the request carries the machine columns + chain
    let settlePreview!: (view: CleaningRunView) => void;
    mocks.preview.mockImplementation(
      () =>
        new Promise<CleaningRunView>((resolve) => {
          settlePreview = resolve;
        }),
    );
    const pending = render(<CleaningSamplingLane />);
    await pending.findByText(/5 operation kinds/);
    await userEvent.click(
      screen.getByRole("button", { name: en.mlCleaningSampling.previewButton }),
    );
    expect(
      screen.getByText(en.mlCleaningSampling.previewingLabel),
    ).toBeInTheDocument();
    await waitFor(() => {
      expect(mocks.preview).toHaveBeenCalledTimes(1);
    });
    expect(mocks.preview.mock.calls[0]?.[1]).toMatchObject([
      { kind: "missing", params: { columns: ["logp"], strategy: "fill_median" } },
      { kind: "duplicates", params: { subset: ["assay"] } },
      { kind: "outliers", params: { columns: ["logp"] } },
    ]);
    settlePreview(PREVIEW_RUN);
    expect(
      await pending.findByText(/dry run · fit scope/),
    ).toBeInTheDocument();
    pending.unmount();

    // the catalog-failure banner: the lead rides the branch, the
    // backend's own error message stays machine verbatim
    mocks.samplingCatalog.mockReset().mockRejectedValue(
      new Error("the sampling catalog route is down"),
    );
    const failed = render(<CleaningSamplingLane />);
    expect(await failed.findByRole("alert")).toHaveTextContent(
      "the sampling catalog route is down",
    );
    expect(
      failed.getByText(/catalog failed: the sampling catalog route is down/),
    ).toBeInTheDocument();
    failed.unmount();
  });

  it("the apply drive registers the derived dataset; the registry lines ride the templates", async () => {
    mocks.apply.mockResolvedValue(APPLY_RUN);
    mocks.derived.mockResolvedValue(DERIVED);
    render(<CleaningSamplingLane />);
    await screen.findByText(/5 operation kinds/);
    await userEvent.click(
      screen.getByRole("button", { name: en.mlCleaningSampling.applyButton }),
    );
    expect(
      await screen.findByText(/registered derived dataset/),
    ).toBeInTheDocument();
    expect(screen.getByText(/\(missing -> duplicates, 4 rows\)/)).toBeInTheDocument();
    expect(screen.getByText(/4 rows out/)).toBeInTheDocument();
    expect(mocks.apply).toHaveBeenCalledTimes(1);
    // the request's registration names stay machine vocabulary
    expect(mocks.apply.mock.calls[0]?.[2]).toMatchObject({
      sourceName: "lane-demo-source",
    });

    // the derived registry: the title and record lines ride the
    // templates with the machine registry fields standing
    expect(
      screen.getByText(en.mlCleaningSampling.derivedRegistryTitleTemplate.replace(
        "{0}",
        "1",
      )),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/lane-derived-1 — missing -> duplicates · 4 rows · from lane-demo-source/),
    ).toBeInTheDocument();
  });

  it("the sampling half in Persian from the start: the draw templates ride, the honesty statement stays machine", async () => {
    getSettingsStore().update({ language: "fa" });
    mocks.draw.mockResolvedValue(PROBABILITY_DRAW);
    render(<CleaningSamplingLane />);
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(screen.getByText(fa.mlCleaningSampling.samplingTitle)).toBeInTheDocument();
    expect(screen.queryByText(en.mlCleaningSampling.samplingTitle)).not.toBeInTheDocument();

    // the probability draw: the drawn line and the inclusion line ride
    // the Persian templates with the machine numbers standing
    await userEvent.click(
      screen.getByRole("button", { name: fa.mlCleaningSampling.drawButton }),
    );
    expect(await screen.findByText(/4 از 6 ردیف کشیده شد/)).toBeInTheDocument();
    expect(screen.getByText(/ · طرحِ احتمالی/)).toBeInTheDocument();
    expect(
      screen.getByText(/احتمال‌هایِ شمول: 0\.500, 0\.500/),
    ).toBeInTheDocument();
    expect(screen.getByText(/وزن‌ها: 2\.00/)).toBeInTheDocument();
    // the seed label rides the branch's required suffix
    expect(screen.getByText(/بازتولیدپذیر/)).toBeInTheDocument();
    // the draw request keeps the machine vocabulary
    await waitFor(() => {
      expect(mocks.draw).toHaveBeenCalledTimes(1);
    });
    expect(mocks.draw.mock.calls[0]?.[0]).toBe("stratified");
    expect(mocks.draw.mock.calls[0]?.[2]).toMatchObject({
      n: 4,
      seed: 42,
      stratum: "assay",
    });

    // the non-probability draw: the honesty statement paints verbatim
    // (the numbers that do not exist are never invented), the seed
    // rides the unused suffix, and no inclusion line renders
    mocks.draw.mockReset().mockResolvedValue(NON_PROBABILITY_DRAW);
    await userEvent.selectOptions(
      screen.getByLabelText(/طرح/),
      "convenience",
    );
    await userEvent.click(
      screen.getByRole("button", { name: fa.mlCleaningSampling.drawButton }),
    );
    expect(
      await screen.findByText(/A non-probability sample: it is not representative/),
    ).toBeInTheDocument();
    expect(screen.getByText(/به‌کارنرفته/)).toBeInTheDocument();
    // the probability-numbers inclusion line is gone for the
    // non-probability draw — the honest statement replaces it (the
    // catalog description's own "احتمال‌هایِ شمول + وزن‌ها" chrome stays,
    // so the negative image pins the numeric line specifically)
    expect(
      screen.queryByText(/احتمال‌هایِ شمول: 0\.500/),
    ).not.toBeInTheDocument();
    expect(mocks.draw.mock.calls[0]?.[0]).toBe("convenience");
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlCleaningSampling).sort()).toEqual(
      Object.keys(en.mlCleaningSampling).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim)
    expect(en.mlCleaningSampling.cleaningTitle).toBe(
      "Data cleaning (auditable, dry-run first)",
    );
    expect(en.mlCleaningSampling.cleaningCatalogTemplate).toBe(
      "{0} operation kinds · {1} learn from data (fit on the training table, frozen everywhere else)",
    );
    expect(en.mlCleaningSampling.chainMalformed).toBe(
      "the chain JSON is malformed — not applied",
    );
    expect(en.mlCleaningSampling.rowReasonTemplate).toBe("row {0}: {1}");
    expect(en.mlCleaningSampling.derivedRecordTemplate).toBe(
      "{0} — {1} · {2} rows · from {3}",
    );
    expect(en.mlCleaningSampling.samplingTitle).toBe(
      "Sampling designs (probability vs non-probability)",
    );
    expect(en.mlCleaningSampling.drawnLineTemplate).toBe(
      "{0} of {1} rows drawn",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlCleaningSampling.chainLabel).toContain("kind + params");
    expect(fa.mlCleaningSampling.nLabel).toContain("n (");
    expect(fa.mlCleaningSampling.designSimpleRandom).toContain("n از N");
    expect(fa.mlCleaningSampling.designSystematic).toContain("k");
    expect(fa.mlCleaningSampling.catalogFailedTemplate).toContain("{0}");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlCleaningSampling)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
