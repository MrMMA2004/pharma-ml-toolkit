import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { VisualizationPage } from "@/features/visualization/VisualizationPage";
import type { ArtifactView } from "@/services/artifacts/client";

/**
 * part23 Stage D §6.2/§6.3/§6.4 — the Visualization workspace's
 * scientific-explanation and Mineral-width lanes as a component-level
 * flow:
 *
 *   §6.2 the width   — the main container is max-w-screen-2xl with
 *                      the fluid padding (px-4 sm:px-6 lg:px-8), and
 *                      the artifact gallery renders as a responsive
 *                      1/2/3-column grid (source-text assertions, the
 *                      same boundary the width guard rides: vitest
 *                      stubs style imports, so the compiled class is
 *                      only verifiable in the source);
 *   §6.4 the kinds   — each statplots kind carries its one-line
 *                      scientific explanation, swapped with the kind
 *                      chip;
 *   §6.4 the families— each of the four general-purpose families
 *                      carries its one-liner under the selector, and
 *                      the stage-one source card states the registry's
 *                      sha256 provenance;
 *   §6.3 the knobs   — whis / n_boot / seed ride the shared
 *                      SuggestedValueInput: label + explanation +
 *                      range hint render, the suggestion list opens,
 *                      a picked suggestion lands in the field.
 *
 * Services are mocked at the network boundary only; the component,
 * its state machine, and the DOM are the real ones.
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

const vizMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  stat: vi.fn(),
  interactive: vi.fn(),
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
      interactive: vizMocks.interactive,
      exportTable: vizMocks.exportTable,
      report: vizMocks.report,
    },
  };
});

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/datasets/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/datasets/client")>();
  return {
    ...actual,
    datasetsApi: {
      ...actual.datasetsApi,
      list: datasetsMocks.list,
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

vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: vi.fn() },
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

// the raw REST client — stubbed so no accidental fetch ever leaves
vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() } };
});

const CATALOG = {
  families: [
    {
      family: "stat",
      kinds: ["histogram"],
      formats: ["PNG", "SVG"],
      backend: "matplotlib",
    },
  ],
  palette: [],
  export_formats: ["csv"],
  report_themes: ["auto"],
};

const artifact = (overrides: Partial<ArtifactView> = {}): ArtifactView => ({
  artifact_id: "art-0001",
  kind: "figure",
  filename: "solubility-histogram.png",
  content_type: "image/png",
  size_bytes: 2048,
  sha256: "a".repeat(64),
  created_at: "2026-11-25T09:00:00Z",
  meta: { engine: "matplotlib" },
  provenance: {},
  download_url: "/api/v1/artifacts/art-0001/download",
  ...overrides,
});

function readSource(specifier: string): string {
  return readFileSync(fileURLToPath(new URL(specifier, import.meta.url)), "utf8");
}

describe("part23 Stage D — the Visualization workspace's width and explanations", () => {
  beforeEach(() => {
    artifactsMocks.list.mockReset();
    vizMocks.catalog.mockReset();
    datasetsMocks.list.mockReset();
    artifactsMocks.list.mockResolvedValue([artifact()]);
    vizMocks.catalog.mockResolvedValue(CATALOG);
    datasetsMocks.list.mockResolvedValue({ datasets: [] });
  });

  // §6.2 — the Mineral width and the responsive gallery (the
  // source-text boundary the stage-D width guard rides)
  it("the main container is max-w-screen-2xl with fluid padding, never max-w-5xl/7xl", () => {
    const source = readSource("../VisualizationPage.tsx");
    expect(
      source.includes("max-w-screen-2xl px-4 pb-16 sm:px-6 lg:px-8"),
      "part23 Stage D §6.2: the main container must be max-w-screen-2xl with the fluid padding px-4 sm:px-6 lg:px-8",
    ).toBe(true);
    expect(
      source.includes("max-w-5xl") || source.includes("max-w-7xl"),
      "part23 Stage D §6.2: the old narrow main containers must be gone",
    ).toBe(false);
  });

  it("the artifact gallery is a responsive 1/2/3-column grid", () => {
    const source = readSource("../VisualizationPage.tsx");
    expect(
      source.includes("md:grid-cols-2 xl:grid-cols-3"),
      "part23 Stage D §6.2: the session artifact gallery must use the responsive grid (1 → 2 → 3 columns)",
    ).toBe(true);
  });

  it("the rendered root carries the widened container classes", async () => {
    const { container } = render(<VisualizationPage />);
    expect(container.firstChild).toHaveClass(
      "mx-auto",
      "max-w-screen-2xl",
      "sm:px-6",
      "lg:px-8",
    );
    await screen.findByText("solubility-histogram.png");
  });

  // §6.4 — the registry's provenance line (the artifact gallery)
  it("the stage-one source card states the sha256 provenance of the registry", async () => {
    render(<VisualizationPage />);
    expect(
      await screen.findByText(/content-addressed by its sha256 digest/),
    ).toBeInTheDocument();
  });

  // §6.4 — the four families' one-liners
  it("each selected family carries its one-line scientific explanation", async () => {
    render(<VisualizationPage />);
    // the default family (stat)
    expect(
      await screen.findByText(/Descriptive-statistics figures/),
    ).toBeInTheDocument();

    // switching the family swaps the one-liner
    await userEvent.click(screen.getByRole("button", { name: "Table export" }));
    expect(
      screen.getByText(/a real table artifact/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/Descriptive-statistics figures/)).toBeNull();
  });

  // §6.4 — the statplots kinds' one-liners
  it("each statplots kind carries its one-line scientific explanation", async () => {
    render(<VisualizationPage />);
    // the default kind (histogram)
    expect(
      screen.getByText(/expose distribution shape/),
    ).toBeInTheDocument();

    // switching the kind swaps the note
    await userEvent.click(screen.getByRole("button", { name: "clustermap" }));
    expect(
      screen.getByText(/Hierarchically clusters the matrix rows/),
    ).toBeInTheDocument();
    expect(screen.queryByText(/expose distribution shape/)).toBeNull();
  });

  // §6.3/§6.4 — the scalar knobs ride the shared SuggestedValueInput
  it("whis / n_boot / seed ride the SuggestedValueInput with their range hints", async () => {
    render(<VisualizationPage />);
    const whis = screen.getByLabelText("whis (whisker span)");
    expect(whis).toHaveValue("1.5");
    // the §6.4 explanation + the mirrored route bound render inline
    expect(screen.getByText(/Tukey fences at q1\/q3/)).toBeInTheDocument();
    expect(screen.getByText(/maximum 10/)).toBeInTheDocument();

    expect(screen.getByLabelText("n_boot (bootstrap replicates)")).toHaveValue("200");
    expect(screen.getByText(/percentile-bootstrap confidence band/)).toBeInTheDocument();
    expect(screen.getByText(/valid range 0–2000/)).toBeInTheDocument();

    expect(screen.getByLabelText("seed")).toHaveValue("0");
    expect(screen.getByText(/reproduce exactly across runs/)).toBeInTheDocument();
  });

  it("a picked suggestion lands in the whis field (the editable combo-box)", async () => {
    render(<VisualizationPage />);
    await userEvent.click(
      screen.getByRole("button", { name: "whis (whisker span): show suggested values" }),
    );
    await userEvent.click(screen.getByRole("option", { name: "2" }));
    expect(screen.getByLabelText("whis (whisker span)")).toHaveValue("2");
  });

  // §6.4 — bins is the one scalar that cannot ride the numeric
  // component (int | "auto"); it keeps its raw input WITH its line
  it("bins keeps its raw input with its own explanation line", () => {
    render(<VisualizationPage />);
    const bins = screen.getByLabelText(/bins \(auto or int\)/, {
      selector: "input",
    });
    expect(bins).toHaveValue("auto");
    expect(
      screen.getByText(/max\(Freedman–Diaconis, Sturges\) rule/),
    ).toBeInTheDocument();
  });
});
