import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./mlStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 19 — the ML page-body's Preprocess lane, the
 * SECOND workspace of the standing two-workspaces directive
 * continuing) — the lane rides the live locale through the new
 * ``mlPreprocess`` branch: the preprocess toggle's label and the
 * policy note.
 *
 * The English values are byte-identical to the page's pre-flight
 * literals (the JSX `&apos;` entity normalized to the rendered
 * apostrophe); the toggle's VALUE stays machine — the checked state
 * is the payload the route will receive, never localized. The machine
 * tokens (preprocess, train_model) stay Latin inside the Persian
 * prose.
 *
 * Services are mocked at the network boundary only; the page, its
 * subcomponents, their state machines, and the DOM are the real
 * ones.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const mlMocks = vi.hoisted(() => ({
  trained: vi.fn(),
  catalog: vi.fn(),
}));
vi.mock("@/services/ml/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/client")>();
  return {
    ...actual,
    mlApi: {
      ...actual.mlApi,
      trained: mlMocks.trained,
      catalog: mlMocks.catalog,
    },
  };
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({
    snapshot: null,
    cancel: vi.fn(),
    refresh: vi.fn(),
  }),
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

// keeps the plotly bundle out of this lane's render
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
}));

// the overview's demo-data lane rides the samples service — mocked
// at the module boundary so the Overview renders without a network
const samplesMocks = vi.hoisted(() => ({ list: vi.fn(), preview: vi.fn(), load: vi.fn() }));
vi.mock("@/services/samples/client", () => ({
  samplesApi: {
    list: samplesMocks.list,
    preview: samplesMocks.preview,
    load: samplesMocks.load,
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [] });
  datasetsMocks.view.mockReset();
  mlMocks.trained.mockReset().mockResolvedValue({ models: [] });
  // the catalog fetch fires on the dataset selection (task-synced) —
  // the effect chains .then directly, so the mock must resolve
  mlMocks.catalog.mockReset().mockResolvedValue({ models: [] });
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML Preprocess lane under the live locale (phase 6 flight 19)", () => {
  it("renders the toggle's label and the policy note from the dictionary with the machine state standing", async () => {
    await renderAtStage("Preprocess");

    // the label and the note ride the branch (the English values are
    // the pre-flight literals verbatim)
    expect(
      screen.getByText(en.mlPreprocess.checkboxLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mlPreprocess.policyNote),
    ).toBeInTheDocument();

    // the toggle's VALUE stays machine (the shipped default stands)
    const box = screen.getByRole("checkbox");
    expect((box as HTMLInputElement).checked).toBe(true);
  });

  it("switches to Persian at runtime: the label and the note follow, the tokens stay Latin", async () => {
    await renderAtStage("Preprocess");

    // the English forms stand first
    expect(
      screen.getByText(en.mlPreprocess.checkboxLabel),
    ).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });

    // the document-level language follows
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the label and the note re-render from the LIVE dictionary with
    // the canonical machine tokens staying Latin inside the Persian
    const label = screen.getByText(/جای‌گذاری \+ استانداردسازی/);
    expect(label.textContent ?? "").toContain("preprocess");
    const note = screen.getByText(/موتورِ آموزش برآوردگر را درونِ خط‌لوله/);
    expect(note.textContent ?? "").toContain("train_model");
    expect(
      screen.queryByText(en.mlPreprocess.policyNote),
    ).not.toBeInTheDocument();
  });

  it("the toggle's VALUE stays machine: the click flips the state under both locales", async () => {
    await renderAtStage("Preprocess");

    // the machine flip under the English branch
    const box = screen.getByRole("checkbox");
    expect((box as HTMLInputElement).checked).toBe(true);
    await userEvent.click(box);
    expect((box as HTMLInputElement).checked).toBe(false);

    // the runtime switch — the VALUE is locale-independent chrome
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    const persianBox = screen.getByRole("checkbox");
    expect((persianBox as HTMLInputElement).checked).toBe(false);
    await userEvent.click(persianBox);
    expect((persianBox as HTMLInputElement).checked).toBe(true);
  });

  it("renders the lane in Persian from the start through the flight-4 stage vocabulary", async () => {
    // the stage nav itself rides the flight-4 stage vocabulary, so
    // the Persian-labeled button opens the stage
    getSettingsStore().update({ language: "fa" });
    await renderAtStage();
    await userEvent.click(
      screen.getByRole("button", { name: /پیش‌پردازش/ }),
    );
    await waitFor(() => {
      expect(
        screen.getByText(fa.mlPreprocess.checkboxLabel),
      ).toBeInTheDocument();
    });
    expect(
      screen.getByText(fa.mlPreprocess.policyNote),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlPreprocess.checkboxLabel),
    ).not.toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlPreprocess).sort()).toEqual(
      Object.keys(en.mlPreprocess).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.mlPreprocess.checkboxLabel).toBe(
      "preprocess (imputation + standardization inside the fitted pipeline)",
    );
    expect(en.mlPreprocess.policyNote).toBe(
      "On, the train engine wraps the estimator in its own preprocessing pipeline (missing-value imputation and scaling fitted on the training folds only); off, the raw numeric feature matrix goes straight to the estimator — the backend's own train_model policy either way.",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlPreprocess.checkboxLabel).toContain("preprocess");
    expect(fa.mlPreprocess.policyNote).toContain("train_model");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlPreprocess)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
