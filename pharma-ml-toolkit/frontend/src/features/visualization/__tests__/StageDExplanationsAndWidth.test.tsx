import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { renderAtStage } from "./vizStageNav";
import type { ArtifactView } from "@/services/artifacts/client";

/**
 * part23 Stage D §6.2/§6.3/§6.4 — the Visualization workspace's
 * scientific-explanation and Mineral-width lanes as a component-level
 * flow:
 *
 *   §6.2 the width   — the shared WorkflowShell owns the main
 *                      container at r458 (the shell-rider shape: the
 *                      page dropped its own container when it mounted
 *                      the shell, so the width guard rides the SHELL's
 *                      source — the r455/r456/r457 precedent — while
 *                      the page source must stay container-free), and
 *                      the artifact gallery keeps its responsive
 *                      1/2/3-column grid (source-text assertions, the
 *                      same boundary the width guard rides: vitest
 *                      stubs style imports, so the compiled class is
 *                      only verifiable in the source);
 *   §6.4 the kinds   — each statplots kind carries its one-line
 *                      scientific explanation, swapped with the kind
 *                      chip (the Variables stage);
 *   §6.4 the families— each of the four general-purpose families
 *                      carries its one-liner under the selector (the
 *                      Choose Visualization stage), and the
 *                      select-source card states the registry's
 *                      sha256 provenance;
 *   §6.3 the knobs   — whis / n_boot / seed ride the shared
 *                      SuggestedValueInput: label + explanation +
 *                      range hint render, the suggestion list opens,
 *                      a picked suggestion lands in the field.
 *
 * part27 Phase 5 (r458) — the multi-stage walkthrough shape: each
 * lane's drive opens its owning stage first (the number-prefixed nav
 * button, the vizStageNav helper).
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

  // §6.2 — the Mineral width rides the SHELL (the r458 shell-rider
  // shape: the page mounted the WorkflowShell and dropped its own
  // container; the shell's source is the width carrier now, and the
  // page's own source must never grow a container back)
  it("the shared shell carries the max-w-screen-2xl width with fluid padding, never max-w-5xl/7xl", () => {
    const shellSource = readSource("../../../components/workflow/WorkflowShell.tsx");
    expect(
      shellSource.includes(
        "mx-auto max-w-screen-2xl px-4 py-8 sm:px-6 lg:px-8",
      ),
      "part23 Stage D §6.2 (the r458 shell-rider shape): the shared WorkflowShell must carry the max-w-screen-2xl container with the fluid padding px-4 sm:px-6 lg:px-8",
    ).toBe(true);
    const pageSource = readSource("../VisualizationPage.tsx");
    expect(
      pageSource.includes("max-w-5xl") || pageSource.includes("max-w-7xl") || pageSource.includes("max-w-screen-2xl"),
      "part23 Stage D §6.2: the page must ride the shell's container — no page-local container may return",
    ).toBe(false);
  });

  it("the artifact gallery is a responsive 1/2/3-column grid", () => {
    const source = readSource("../VisualizationPage.tsx");
    expect(
      source.includes("md:grid-cols-2 xl:grid-cols-3"),
      "part23 Stage D §6.2: the session artifact gallery must use the responsive grid (1 → 2 → 3 columns)",
    ).toBe(true);
  });

  it("the rendered root carries the widened container classes (the shell's own root)", async () => {
    const { container } = await renderAtStage();
    expect(container.firstChild).toHaveClass(
      "mx-auto",
      "max-w-screen-2xl",
      "sm:px-6",
      "lg:px-8",
    );
    // the Overview's own registry cards render under that root (the
    // gallery rows themselves live on the select-source stage now)
    expect(
      screen.getByRole("heading", { name: "Select Dataset/Analysis Result" }),
    ).toBeInTheDocument();
  });

  // §6.4 — the registry's provenance line (the artifact gallery —
  // the select-source stage)
  it("the stage-one source card states the sha256 provenance of the registry", async () => {
    await renderAtStage("Select Dataset/Analysis Result");
    expect(
      await screen.findByText(/content-addressed by its sha256 digest/),
    ).toBeInTheDocument();
  });

  // §6.4 — the four families' one-liners (the Choose Visualization
  // stage — the family chips live there)
  it("each selected family carries its one-line scientific explanation", async () => {
    await renderAtStage("Choose Visualization");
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

  // §6.4 — the statplots kinds' one-liners (the Variables stage —
  // the kind chips live there)
  it("each statplots kind carries its one-line scientific explanation", async () => {
    await renderAtStage("Variables");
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
  // (the Variables stage)
  it("whis / n_boot / seed ride the SuggestedValueInput with their range hints", async () => {
    await renderAtStage("Variables");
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
    await renderAtStage("Variables");
    await userEvent.click(
      screen.getByRole("button", { name: "whis (whisker span): show suggested values" }),
    );
    await userEvent.click(screen.getByRole("option", { name: "2" }));
    expect(screen.getByLabelText("whis (whisker span)")).toHaveValue("2");
  });

  // §6.4 — bins is the one scalar that cannot ride the numeric
  // component (int | "auto"); it keeps its raw input WITH its line
  it("bins keeps its raw input with its own explanation line", async () => {
    await renderAtStage("Variables");
    const bins = screen.getByLabelText(/bins \(auto or int\)/, {
      selector: "input",
    });
    expect(bins).toHaveValue("auto");
    expect(
      screen.getByText(/max\(Freedman–Diaconis, Sturges\) rule/),
    ).toBeInTheDocument();
  });
});
