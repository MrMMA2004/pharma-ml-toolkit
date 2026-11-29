import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { VisualizationPage } from "@/features/visualization/VisualizationPage";
import type { ArtifactView } from "@/services/artifacts/client";

/**
 * The VIZ-3 chem figure families (the roadmap's row 36) — the
 * family-chip and catalog-row clauses as a component-level flow:
 *
 *   the family chip  — the Configure stage gains the Chem figures
 *                      family with its four REAL kind chips
 *                      (descriptor-distributions / similarity-heatmap /
 *                      table-comparison / selfies-robustness);
 *   the catalog row  — the stage-two inventory renders the
 *                      chem-figures family naming the backend module
 *                      it wraps;
 *   the generate     — dataset + smiles column ride the typed client
 *                      (the payload carries the route's own fields);
 *   the pre-flight   — no dataset picked is the page's own labeled
 *                      error, never a request.
 *
 * Services are mocked at the network boundary only.
 */

const artifactsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  delete: vi.fn(),
  download: vi.fn(),
}));
vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/artifacts/client")>();
  return {
    ...actual,
    artifactsApi: {
      ...actual.artifactsApi,
      list: artifactsMocks.list,
      view: artifactsMocks.view,
      delete: artifactsMocks.delete,
      download: artifactsMocks.download,
    },
  };
});

const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  view: vi.fn(),
  column: vi.fn(),
}));
vi.mock("@/services/datasets/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/datasets/client")>();
  return {
    ...actual,
    datasetsApi: {
      ...actual.datasetsApi,
      list: datasetsMocks.list,
      view: datasetsMocks.view,
      column: datasetsMocks.column,
    },
  };
});

const vizMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  stat: vi.fn(),
  chem: vi.fn(),
  concentrationProfile: vi.fn(),
  doseAccumulation: vi.fn(),
  mdSeries: vi.fn(),
  exportTable: vi.fn(),
  report: vi.fn(),
}));
vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return {
    ...actual,
    vizApi: {
      ...actual.vizApi,
      catalog: vizMocks.catalog,
      stat: vizMocks.stat,
      chem: vizMocks.chem,
      concentrationProfile: vizMocks.concentrationProfile,
      doseAccumulation: vizMocks.doseAccumulation,
      mdSeries: vizMocks.mdSeries,
      exportTable: vizMocks.exportTable,
      report: vizMocks.report,
    },
  };
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({ snapshot: null, cancel: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: vi.fn() },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({ subscribe: () => () => undefined }),
}));

// the plotly chunk is stubbed at the component boundary (the md/dl
// tests' own pattern) — the chem lane's own figures render through it
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" aria-label={props.ariaLabel} />
  ),
}));

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return {
    ...actual,
    api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  };
});

const CATALOG = {
  families: [
    {
      family: "stat",
      kinds: ["box", "histogram", "ecdf", "regression", "clustermap", "pairgrid"],
      formats: ["PNG", "SVG"],
      backend: "pharmaml.viz.statplots",
    },
    {
      family: "chem-figures",
      kinds: [
        "descriptor-distributions",
        "similarity-heatmap",
        "table-comparison",
        "selfies-robustness",
      ],
      formats: ["PNG", "SVG"],
      backend: "pharmaml.viz.chem_plots",
    },
  ],
  palette: [],
  export_formats: ["csv"],
  report_themes: ["auto"],
};

const DATASET = {
  dataset_id: "ds-test-0001",
  name: "mols",
  source_filename: "mols.csv",
  size_bytes: 256,
  shape: [8, 4] as [number, number],
  columns: ["mol_id", "smiles", "MW", "logP"],
  target: "MW",
  task: "regression",
  n_features: 2,
  feature_names: ["MW", "logP"],
  classes: null,
  class_counts: null,
  dropped_columns: [],
  categorical_columns: [],
};

const artifact = (overrides: Partial<ArtifactView> = {}): ArtifactView => ({
  artifact_id: "art-0200",
  kind: "figure",
  filename: "chem-similarity-heatmap.png",
  content_type: "image/png",
  size_bytes: 8192,
  sha256: "d".repeat(64),
  created_at: "2026-11-30T10:00:00Z",
  meta: { kind: "similarity-heatmap", n_valid_molecules: 8 },
  download_url: "/api/v1/artifacts/art-0200/download",
  ...overrides,
});

async function setup() {
  const user = userEvent.setup();
  render(<VisualizationPage />);
  await screen.findByRole("button", { name: /Load & validate/ });
  return user;
}

describe("the VIZ-3 chem figure families", () => {
  beforeEach(() => {
    artifactsMocks.list.mockReset();
    artifactsMocks.view.mockReset();
    artifactsMocks.delete.mockReset();
    artifactsMocks.download.mockReset();
    datasetsMocks.list.mockReset();
    datasetsMocks.view.mockReset();
    datasetsMocks.column.mockReset();
    vizMocks.catalog.mockReset();
    vizMocks.chem.mockReset();
    artifactsMocks.list.mockResolvedValue([]);
    datasetsMocks.list.mockResolvedValue({ datasets: [DATASET] });
    vizMocks.catalog.mockResolvedValue(CATALOG);
    vizMocks.chem.mockResolvedValue({
      artifact: artifact(),
      kind: "similarity-heatmap",
      dataset_id: "ds-test-0001",
      n_valid_molecules: 8,
      molecule_cap: 64,
      dataset_a: null,
      dataset_b: null,
      id_column: null,
      pool_size: null,
    });
  });

  it("the catalog inventory renders the chem-figures row", async () => {
    await setup();
    expect(await screen.findByText("chem-figures")).toBeInTheDocument();
    expect(screen.getByText("pharmaml.viz.chem_plots")).toBeInTheDocument();
  });

  it("the family chip opens the four kind chips and the dataset picker", async () => {
    const user = await setup();
    await user.click(
      screen.getByRole("button", {
        name: /Chem figures \(descriptors \/ similarity/,
      }),
    );
    for (const kind of [
      "descriptor-distributions",
      "similarity-heatmap",
      "table-comparison",
      "selfies-robustness",
    ]) {
      expect(screen.getByRole("button", { name: kind })).toBeInTheDocument();
    }
    expect(screen.getByText(/— pick a registered dataset —/)).toBeInTheDocument();
  });

  it("the similarity-heatmap generate rides dataset + smiles column", async () => {
    const user = await setup();
    await user.click(
      screen.getByRole("button", {
        name: /Chem figures \(descriptors \/ similarity/,
      }),
    );
    await user.click(screen.getByRole("button", { name: "similarity-heatmap" }));
    // the dataset select is the first combobox
    const select = screen.getAllByRole("combobox")[0]!;
    await user.selectOptions(select, "ds-test-0001");
    await user.type(screen.getByLabelText(/smiles column/), "smiles");
    await user.click(screen.getByRole("button", { name: "Generate" }));
    await waitFor(() => expect(vizMocks.chem).toHaveBeenCalledTimes(1));
    const payload = vizMocks.chem.mock.calls[0]?.[0];
    expect(payload.kind).toBe("similarity-heatmap");
    expect(payload.datasetId).toBe("ds-test-0001");
    expect(payload.smilesColumn).toBe("smiles");
    expect(
      await screen.findByText(/similarity-heatmap — dataset ds-test-0001/),
    ).toBeInTheDocument();
  });

  it("no dataset picked is the page's own labeled error, never a request", async () => {
    const user = await setup();
    await user.click(
      screen.getByRole("button", {
        name: /Chem figures \(descriptors \/ similarity/,
      }),
    );
    await user.click(screen.getByRole("button", { name: "Generate" }));
    expect(
      await screen.findByText(/chem: pick a registered dataset first/),
    ).toBeInTheDocument();
    expect(vizMocks.chem).not.toHaveBeenCalled();
  });
});
