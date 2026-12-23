import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./vizStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { en, fa, fmtN } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r591 — the thirty-rounds firing's closing lane) —
 * the Visualization page-body's Choose Visualization stage lane rides
 * the live locale through the ``vizChoose`` branch: the plot-families
 * card's title with its inventory description, the family table's
 * three headers, the palette/export-formats/report-themes note as the
 * three-slot template over the machine joins, the honest loading
 * state, the four family-selection buttons, and the four families'
 * §6.4 one-liners (the module-frozen FAMILY_NOTES const flattened
 * into the branch — the statKindNotes precedent) — while every VALUE
 * stays machine: the catalog's own rows (the family names, the
 * kinds/formats joins, the backend module paths), the palette /
 * export-format / report-theme vocabularies the backend answers, the
 * family keys (stat/interactive/table/report), and the chart kind
 * vocabulary inside the selection buttons — so only the chrome
 * localizes.
 *
 * PROVENANCE (the honest split of r591): the ``vizChoose`` branch and
 * the page ride were staged by this same concurrent authoring session
 * (agent E, the closing lane of the thirty-rounds firing); this twin
 * is the lane's verification layer. The English values are
 * byte-identical to the stage's pre-flight literals (the JSX
 * `&apos;` entities and the multi-line prose normalized to the
 * rendered characters — the frozen anchors below); the Persian is a
 * real translation under the flight-1 rules (the machine tokens stay
 * Latin inside the Persian prose). Services are mocked at the network
 * boundary only; the page, its state machines, the stage-gated
 * render, and the DOM are the real ones. The neighbor stages' chrome
 * rides its sibling lanes (vizVariables/vizInspect/vizCompare) and
 * stays byte-stable English here.
 */

vi.mock("@/components/demo/DemoDataSection", () => ({
  DemoDataSection: () => <section aria-label="demo data stub" />,
}));

// the plotly preview is stubbed at the component boundary (the
// VizInspect twin's own pattern) — the choose stage never mounts it,
// but the stub keeps any accidental mount off the network
vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" aria-label={props.ariaLabel} />
  ),
}));

const artifactsMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/artifacts/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/artifacts/client")>();
  return {
    ...actual,
    artifactsApi: { ...actual.artifactsApi, list: artifactsMocks.list },
  };
});

const datasetsMocks = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: { list: datasetsMocks.list },
}));

const vizMocks = vi.hoisted(() => ({ catalog: vi.fn() }));
vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return {
    ...actual,
    vizApi: { ...actual.vizApi, catalog: vizMocks.catalog },
  };
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({ snapshot: null, cancel: vi.fn(), refresh: vi.fn() }),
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
  return {
    ...actual,
    api: { get: vi.fn(), post: vi.fn(), put: vi.fn(), delete: vi.fn() },
  };
});

/** The backend's own catalog (the VizInspect twin's fixture, with a
 *  real palette so the three-slot note template fills meaningfully). */
const CATALOG = {
  families: [
    {
      family: "stat",
      kinds: ["box", "histogram", "ecdf", "regression", "clustermap", "pairgrid"],
      formats: ["PNG", "SVG"],
      backend: "pharmaml.viz.statplots",
    },
    {
      family: "interactive",
      kinds: ["traces (scatter|bar|heatmap)", "express (scatter|line|bar|histogram)"],
      formats: ["html"],
      backend: "pharmaml.viz.interactive",
    },
    {
      family: "table",
      kinds: ["csv", "tsv", "xlsx", "md", "json", "html"],
      formats: ["csv", "tsv", "xlsx", "md", "json", "html"],
      backend: "pharmaml.viz.tables",
    },
    {
      family: "report",
      kinds: ["metrics", "tables", "stat"],
      formats: ["html"],
      backend: "pharmaml.viz.reports",
    },
  ],
  palette: ["teal", "amber"],
  export_formats: ["csv"],
  report_themes: ["auto"],
};

beforeEach(() => {
  vi.clearAllMocks();
  vizMocks.catalog.mockReset().mockResolvedValue(CATALOG);
  artifactsMocks.list.mockReset().mockResolvedValue([]);
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the Choose Visualization stage lane under the live locale (phase 6 r591)", () => {
  it("renders the plot-families card's chrome from the dictionary with the machine catalog rows", async () => {
    await renderAtStage("Choose Visualization");
    await waitFor(() => {
      expect(vizMocks.catalog).toHaveBeenCalled();
    });

    // the card's title and description ride the dictionary (the
    // English values are the pre-flight literals verbatim)
    expect(screen.getByText(en.vizChoose.title)).toBeInTheDocument();
    expect(screen.getByText(en.vizChoose.description)).toBeInTheDocument();

    // the family table's three headers ride the dictionary
    expect(
      screen.getByRole("columnheader", { name: en.vizChoose.headerFamily }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: en.vizChoose.headerKindsFormats }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: en.vizChoose.headerBackend }),
    ).toBeInTheDocument();

    // the catalog's own rows stay machine: the family names, the
    // kinds/formats joins, and the backend module paths verbatim
    expect(screen.getByText("stat")).toBeInTheDocument();
    expect(screen.getByText("interactive")).toBeInTheDocument();
    expect(
      screen.getByText("traces (scatter|bar|heatmap), express (scatter|line|bar|histogram)"),
    ).toBeInTheDocument();
    expect(screen.getByText("pharmaml.viz.statplots")).toBeInTheDocument();
    expect(screen.getByText("pharmaml.viz.tables")).toBeInTheDocument();

    // the palette note rides the three-slot template over the
    // machine joins the backend answered
    expect(
      screen.getByText(
        fmtN(en.vizChoose.catalogNoteTemplate, ["teal, amber", "csv", "auto"]),
      ),
    ).toBeInTheDocument();

    // the four family-selection buttons ride the dictionary with the
    // machine kind vocabulary inside the labels
    const familyOptions = [
      "familyStatOption",
      "familyInteractiveOption",
      "familyTableOption",
      "familyReportOption",
    ] as const;
    for (const option of familyOptions) {
      expect(
        screen.getByRole("button", { name: en.vizChoose[option] }),
      ).toBeInTheDocument();
    }
    expect(en.vizChoose.familyStatOption).toContain("box / histogram / ecdf");

    // the default family's §6.4 one-liner rides the dictionary; the
    // picked family swaps it (the module-frozen FAMILY_NOTES const's
    // table entry now rides the branch)
    expect(screen.getByText(en.vizChoose.familyNoteStat)).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: en.vizChoose.familyTableOption }),
    );
    expect(screen.getByText(en.vizChoose.familyNoteTable)).toBeInTheDocument();
    expect(
      screen.queryByText(en.vizChoose.familyNoteStat),
    ).not.toBeInTheDocument();
  });

  it("renders the honest loading state while the catalog is in flight", async () => {
    vizMocks.catalog.mockImplementation(() => new Promise(() => undefined));
    await renderAtStage("Choose Visualization");

    // the loading label rides the dictionary; the family table never
    // mounted (no machine rows rendered)
    expect(screen.getByText(en.vizChoose.loadingLabel)).toBeInTheDocument();
    expect(screen.queryByText("pharmaml.viz.statplots")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("columnheader", { name: en.vizChoose.headerFamily }),
    ).not.toBeInTheDocument();
  });

  it("switches to Persian at runtime: the card's chrome follows, the machine catalog stays", async () => {
    await renderAtStage("Choose Visualization");
    await waitFor(() => {
      expect(vizMocks.catalog).toHaveBeenCalled();
    });

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the card's title and description ride the Persian
    expect(screen.getByText(fa.vizChoose.title)).toBeInTheDocument();
    expect(screen.getByText(fa.vizChoose.description)).toBeInTheDocument();

    // the three table headers ride the Persian
    expect(
      screen.getByRole("columnheader", { name: fa.vizChoose.headerFamily }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: fa.vizChoose.headerBackend }),
    ).toBeInTheDocument();

    // every VALUE stays machine: the catalog's own rows verbatim,
    // and the palette note rides the Persian template over the same
    // machine joins
    expect(screen.getByText("stat")).toBeInTheDocument();
    expect(screen.getByText("pharmaml.viz.statplots")).toBeInTheDocument();
    expect(
      screen.getByText(
        fmtN(fa.vizChoose.catalogNoteTemplate, ["teal, amber", "csv", "auto"]),
      ),
    ).toBeInTheDocument();

    // the family buttons and the default note ride the Persian with
    // the kind vocabulary kept Latin inside the Persian prose
    expect(
      screen.getByRole("button", { name: fa.vizChoose.familyStatOption }),
    ).toBeInTheDocument();
    expect(fa.vizChoose.familyStatOption).toContain("box / histogram / ecdf");
    expect(screen.getByText(fa.vizChoose.familyNoteStat)).toBeInTheDocument();

    // the English chrome is gone
    expect(screen.queryByText(en.vizChoose.title)).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: en.vizChoose.familyTableOption }),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });

  it("drives the whole lane in Persian from the start: the chrome, the selection, the note", async () => {
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the stage-nav drive rides the shell's own Persian stage label
    await renderAtStage(
      fa.stageVocabulary.visualization["choose-visualization"].label,
    );

    // the Persian card: title, headers, and the default family's note
    expect(await screen.findByText(fa.vizChoose.title)).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: fa.vizChoose.headerFamily }),
    ).toBeInTheDocument();
    expect(screen.getByText(fa.vizChoose.familyNoteStat)).toBeInTheDocument();

    // the Persian family selection swaps the note
    await userEvent.click(
      screen.getByRole("button", { name: fa.vizChoose.familyReportOption }),
    );
    expect(screen.getByText(fa.vizChoose.familyNoteReport)).toBeInTheDocument();
    // the machine catalog rows survive the whole drive verbatim
    expect(screen.getByText("pharmaml.viz.reports")).toBeInTheDocument();

    // the English chrome never rendered in this drive
    expect(screen.queryByText(en.vizChoose.title)).not.toBeInTheDocument();
    expect(
      screen.queryByText(en.vizChoose.familyNoteStat),
    ).not.toBeInTheDocument();
  });
});

describe("the r591 vizChoose dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales with the frozen anchors and the Latin machine tokens", () => {
    expect(Object.keys(fa.vizChoose).sort()).toEqual(
      Object.keys(en.vizChoose).sort(),
    );
    expect(Object.keys(en.vizChoose)).toHaveLength(19);

    // the frozen English anchors (the LIVE en values, exact string
    // equality — the pre-flight literals verbatim, the JSX entities
    // and multi-line prose normalized to the rendered characters)
    expect(en.vizChoose.title).toBe("The plot families");
    expect(en.vizChoose.description).toBe(
      "The backend's own inventory, each row naming the module it wraps — never a client-side guess. The selection below offers this workspace's general-purpose families only; the workflow-specific rows — chem-figures, pharma-figures, md-series — render in the workspaces that own them (Datasets, PK/PD, MD).",
    );
    expect(en.vizChoose.headerFamily).toBe("family");
    expect(en.vizChoose.headerKindsFormats).toBe("kinds / formats");
    expect(en.vizChoose.headerBackend).toBe("backend");
    expect(en.vizChoose.headerOwner).toBe("owner");
    expect(en.vizChoose.headerPrerequisite).toBe("prerequisite");
    expect(en.vizChoose.headerEndpoint).toBe("api / plot function");
    expect(en.vizChoose.headerCost).toBe("cost");
    expect(en.vizChoose.catalogNoteTemplate).toBe(
      "palette: {0} · export formats: {1} · report themes: {2}",
    );
    expect(en.vizChoose.loadingLabel).toBe("loading the catalog…");
    expect(en.vizChoose.familyStatOption).toBe(
      "Statplots (box / histogram / ecdf / regression / clustermap / pairgrid)",
    );
    expect(en.vizChoose.familyInteractiveOption).toBe(
      "Interactive figure (traces / express → offline HTML)",
    );
    expect(en.vizChoose.familyTableOption).toBe("Table export");
    expect(en.vizChoose.familyReportOption).toBe("HTML report (managed job)");
    expect(en.vizChoose.familyNoteStat).toBe(
      "Descriptive-statistics figures (the matplotlib statplots engine) over pasted values, a pasted matrix or a registered dataset column; the computed stats dict echoes beside the figure.",
    );
    expect(en.vizChoose.familyNoteInteractive).toBe(
      "A self-contained offline HTML figure (Plotly) built from pasted traces or a registered dataset — hover, zoom and pan keep working outside the app.",
    );
    expect(en.vizChoose.familyNoteTable).toBe(
      "Writes the pasted x/y series as a real table artifact (CSV / TSV / XLSX / Markdown / JSON / HTML), registered like every other output.",
    );
    expect(en.vizChoose.familyNoteReport).toBe(
      "Assembles the session's metrics, tables and the stat figure into one self-contained HTML report — the reproducible record of a run.",
    );

    // the Latin machine tokens stay Latin inside the LIVE Persian
    // prose (the workflow-family tokens, the workspace names, the
    // kind vocabulary, the engine names, and the export formats)
    expect(fa.vizChoose.description).toContain("عرضه می‌کند");

    expect(fa.vizChoose.description).toContain("chem-figures");
    expect(fa.vizChoose.description).toContain("pharma-figures");
    expect(fa.vizChoose.description).toContain("md-series");
    expect(fa.vizChoose.description).toContain("Datasets");
    expect(fa.vizChoose.description).toContain("PK/PD");
    expect(fa.vizChoose.familyStatOption).toContain("box / histogram / ecdf");
    expect(fa.vizChoose.familyInteractiveOption).toContain("traces / express");
    expect(fa.vizChoose.familyInteractiveOption).toContain("HTML");
    expect(fa.vizChoose.familyReportOption).toContain("HTML");
    expect(fa.vizChoose.familyNoteStat).toContain("matplotlib");
    expect(fa.vizChoose.familyNoteInteractive).toContain("Plotly");
    expect(fa.vizChoose.familyNoteTable).toContain(
      "CSV / TSV / XLSX / Markdown / JSON / HTML",
    );

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const key of Object.keys(fa.vizChoose)) {
      expect(
        fa.vizChoose[key as keyof typeof fa.vizChoose],
      ).toMatch(/[\u0600-\u06FF]/);
    }
    // one Persian anchor pinned literally (the card's title)
    expect(fa.vizChoose.title).toBe("خانواده‌هایِ نمودار");
  });
});
