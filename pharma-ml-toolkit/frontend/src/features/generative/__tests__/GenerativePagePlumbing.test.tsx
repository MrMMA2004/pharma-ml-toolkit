import { render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { GenerativePage } from "@/features/generative/GenerativePage";
import type { DatasetView } from "@/services/datasets/client";

/**
 * part27 Phase 5 (r448) — the Generative AI workspace rides the
 * shared WorkflowShell: this suite pins the shell mount (the boundary
 * banner, the twelve-lane stage rail, the overviewExtra content that
 * must survive the migration) and the global-search stage-request
 * plumbing (the exact-section pair honored once, a non-stage id
 * degrading to the Overview, the nonce re-fire) — the r447 DLPage
 * pattern carried to the fifth migrated workspace.
 *
 * Services are mocked at the network boundary only; the page
 * component, its state machine, the shell and the DOM are real.
 */

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn(), view: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list, view: datasetsMocks.view },
}));

const generativeMocks = vi.hoisted(() => ({
  objectives: vi.fn(),
  priors: vi.fn(),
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

vi.mock("@/services/chemistry/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/chemistry/client")>();
  return {
    ...actual,
    chemistryApi: { ...actual.chemistryApi, descriptors: vi.fn() },
  };
});

vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return {
    ...actual,
    vizApi: { ...actual.vizApi, chem: vi.fn(), table: vi.fn() },
  };
});

// keeps the plotly bundle out of this lane's render
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" data-aria-label={props.ariaLabel} />
  ),
}));

const DATASET: DatasetView = {
  dataset_id: "ds-1",
  name: "corpus.csv",
  source_filename: "corpus.csv",
  size_bytes: 512,
  shape: [24, 3],
  columns: ["smiles", "y"],
  target: "y",
  task: "regression",
  n_features: 2,
  feature_names: ["smiles", "y"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: [],
  summary: {},
  created_at: "2026-11-28T00:00:00Z",
};

beforeEach(() => {
  vi.clearAllMocks();
  datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
  datasetsMocks.view.mockResolvedValue(DATASET);
  generativeMocks.objectives.mockResolvedValue({ objectives: [] });
  generativeMocks.priors.mockResolvedValue({ priors: [] });
});

describe("the Generative AI shell mount (part27 Phase 5, r448)", () => {
  it("renders the boundary banner, the stage rail, and the overview content that survives the migration", async () => {
    render(<GenerativePage />);

    // the research boundary banner rides the shell on every stage
    expect(
      screen.getByText(/Research hypothesis generation only/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/never use these outputs for clinical or regulatory decisions/i),
    ).toBeInTheDocument();

    // the stage rail: Overview + the twelve number-prefixed lanes
    // (the first, a mid-sequence lane, the last numbered stage, and
    // the last annex)
    for (const label of [
      "Overview",
      "1 · Select Generation Method",
      "6 · Calculate Properties",
      "10 · Export",
      "12 · Feature-space GAN & diffusion — the generative model lanes",
    ]) {
      expect(
        screen.getByRole("button", { name: label }),
      ).toBeInTheDocument();
    }

    // the registry cards render the trued stage vocabulary (the r442
    // draft's label forks are gone: Select Generation Method, Define
    // Starting Molecules, Configure Constraints/Objectives, Calculate
    // Properties — and the two annex lanes that lived unregistered
    // since r441 carry cards now)
    expect(
      screen.getByRole("heading", { name: "Select Generation Method" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Define Starting Molecules" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Configure Constraints/Objectives" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", { name: "Calculate Properties" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("heading", {
        name: "SELFIES robustness — validity under corruption",
      }),
    ).toBeInTheDocument();

    // the overviewExtra slot: the demo-data entry point + the page's
    // own §11.4 orientation, verbatim from the pre-migration header
    // (dropping real overview content was never an option)
    expect(
      screen.getByRole("heading", { name: "Demo data" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/The §11.4 workflow on the REAL backend/i),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/ranked, visualized, and exported as artifacts/i),
    ).toBeInTheDocument();

    // the catalog + registry fetches fired on mount
    await waitFor(() =>
      expect(generativeMocks.objectives).toHaveBeenCalled(),
    );
    await waitFor(() => expect(datasetsMocks.list).toHaveBeenCalled());
    await waitFor(() => expect(generativeMocks.priors).toHaveBeenCalled());
  });
});

describe("the global-search stage-request plumbing (part27 Phase 5, r448)", () => {
  it("routes a known stage id to that exact stage and consumes the request once", async () => {
    const onConsumed = vi.fn();
    render(
      <GenerativePage
        stageRequest={{ stageId: "select-method", nonce: 1 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // the Select Generation Method stage is active: the nav button
    // carries aria-current and the stage's own content renders (the
    // four honest method cards, led by the RNN prior + sample lane)
    expect(
      screen.getByRole("button", { name: "1 · Select Generation Method" }),
    ).toHaveAttribute("aria-current", "step");
    expect(
      await screen.findAllByText("RNN prior + sample"),
    ).not.toHaveLength(0);
    expect(onConsumed).toHaveBeenCalledTimes(1);
  });

  it("degrades a non-stage id to the Overview — never a wrong-section jump", async () => {
    const onConsumed = vi.fn();
    render(
      <GenerativePage
        stageRequest={{ stageId: "prior-sample", nonce: 2 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    // "prior-sample" is a GENERATION-METHOD lane id (the method card
    // in stage one), never a stage id — a plausible confusion the
    // registry guard must not honor: the Overview stands
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    await waitFor(() => expect(onConsumed).toHaveBeenCalledTimes(1));
  });

  it("a null request is a no-op (no consumption, overview stands)", () => {
    const onConsumed = vi.fn();
    render(
      <GenerativePage stageRequest={null} onStageRequestConsumed={onConsumed} />,
    );
    expect(
      screen.getByRole("button", { name: "Overview" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).not.toHaveBeenCalled();
  });

  it("repeated requests to the same stage re-fire through the nonce", async () => {
    const onConsumed = vi.fn();
    const view = render(
      <GenerativePage
        stageRequest={{ stageId: "export", nonce: 3 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: "10 · Export" }),
    ).toHaveAttribute("aria-current", "step");
    // the export stage's own content renders (the ranked-table lane's
    // export button, honestly idle until a working set exists)
    expect(
      screen.getByRole("button", { name: /Export ranked table/i }),
    ).toBeInTheDocument();
    // a second request with the same stage id but a new nonce re-routes
    // (the user navigated away in between; the pair re-consumes)
    view.rerender(
      <GenerativePage
        stageRequest={{ stageId: "export", nonce: 4 }}
        onStageRequestConsumed={onConsumed}
      />,
    );
    expect(
      screen.getByRole("button", { name: "10 · Export" }),
    ).toHaveAttribute("aria-current", "step");
    expect(onConsumed).toHaveBeenCalledTimes(2);
  });
});
