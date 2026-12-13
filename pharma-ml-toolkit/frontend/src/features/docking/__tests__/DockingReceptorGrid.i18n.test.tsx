import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderAtStage } from "./dockStageNav";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { StructureImportResponse } from "@/services/docking/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r545 — the Prepare Receptor + Define Binding
 * Site/Grid stages' lane, the Docking workspace opening, the
 * thirty-rounds firing continuing) — the two mid-opening stages ride
 * the live locale: the receptor stage through the ``dockingReceptor``
 * branch (the Import files card, the rejected-rows toggle composed
 * through countedNoun, the paste card with its format options and the
 * audited bad-residue checkbox, the near-site confirmation block, the
 * report card's empty state) and the grid stage through the absorbed
 * ``dockingBindingSiteGrid`` branch (the manual grid box card with its
 * axis templates, the DOCKSTRING target box card, the auto-grid card
 * with its candidate dl terms — the page wiring the concurrent r545
 * session landed; this twin's dictionary repair makes it typecheck and
 * pins the ride). Every VALUE stays machine — the GRID_SITE_METHODS
 * vocabulary, the target rows and the six-key config text, the report
 * lines and their NEAR-the-site verdicts, the PDBQT/PDB example text,
 * the provenance state, the coverage/confidence numbers, the two
 * sr-only aria-labels ("grid provenance", "auto grid source") the
 * part25 drift guard pins page-local — so only the chrome localizes;
 * the machine tokens (pdbqt, pdb, Meeko, HETATM, DOCKSTRING, POST
 * /api/v1/docking/...) stay Latin inside the Persian prose. Services
 * are mocked at the network boundary only; the page, its state
 * machines, and the DOM are the real ones.
 */

const dockingMocks = vi.hoisted(() => ({
  engines: vi.fn(),
  dockstringTargets: vi.fn(),
  importStructures: vi.fn(),
}));

vi.mock("@/services/docking/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/docking/client")>();
  return {
    ...actual,
    dockingApi: {
      ...actual.dockingApi,
      engines: dockingMocks.engines,
      dockstringTargets: dockingMocks.dockstringTargets,
      importStructures: dockingMocks.importStructures,
    },
  };
});

const jobsMocks = vi.hoisted(() => ({
  status: vi.fn(),
  cancel: vi.fn(),
  list: vi.fn(),
  result: vi.fn(),
}));

vi.mock("@/services/jobs/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/jobs/client")>();
  return {
    ...actual,
    jobsApi: {
      ...actual.jobsApi,
      status: jobsMocks.status,
      cancel: jobsMocks.cancel,
      list: jobsMocks.list,
      result: jobsMocks.result,
    },
  };
});

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: () => <div data-testid="plotly-stub" />,
}));

const artifactsMocks = vi.hoisted(() => ({ download: vi.fn(), list: vi.fn() }));
vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: artifactsMocks.download, list: artifactsMocks.list },
}));

const samplesMocks = vi.hoisted(() => ({ list: vi.fn(), preview: vi.fn(), load: vi.fn() }));
vi.mock("@/services/samples/client", () => ({
  samplesApi: {
    list: samplesMocks.list,
    preview: samplesMocks.preview,
    load: samplesMocks.load,
  },
}));

const systemMocks = vi.hoisted(() => ({ computeDevices: vi.fn() }));
vi.mock("@/services/system/client", () => ({
  systemApi: { computeDevices: systemMocks.computeDevices },
}));

/** The backend's own ligand-import answer: one molecule + two rejects. */
const LIGAND_IMPORT = {
  receptor: null,
  ligand: {
    smiles: ["CCO"],
    names: ["ethanol"],
    n_molecules: 1,
    n_rejected: 2,
    rejected: [
      { row: 3, input: "junk-line-one", reason: "broken_record" },
      { row: 4, input: "junk-line-two", reason: "broken_record" },
    ],
    original_artifact_id: "art-imp-1",
    original_artifact: {
      artifact_id: "art-imp-1",
      kind: "structure",
      filename: "lig.sdf",
      content_type: "chemical/x-mdl-molfile",
      size_bytes: 16,
      sha256: "b".repeat(64),
      created_at: "2026-12-06T00:00:00Z",
      meta: {},
    },
  },
} as unknown as StructureImportResponse;

beforeEach(() => {
  vi.clearAllMocks();
  dockingMocks.engines.mockResolvedValue({
    engines: [],
    platform: "test",
    dockstring: { n_targets: 0, objectives: [] },
  });
  dockingMocks.dockstringTargets.mockResolvedValue({ total: 0, targets: [] });
  jobsMocks.status.mockResolvedValue(null);
  jobsMocks.list.mockResolvedValue({ jobs: [] });
  artifactsMocks.list.mockResolvedValue([]);
  samplesMocks.list.mockResolvedValue({ samples: [] });
  systemMocks.computeDevices.mockRejectedValue(new Error("compute offline"));
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the Prepare Receptor + Define Binding Site/Grid stages under the live locale (phase 6 r545)", () => {
  it("renders the receptor stage's chrome from the dictionary with the machine card standing", async () => {
    await renderAtStage("Prepare Receptor");

    // the Import files card rides the dictionary (the English values
    // are the pre-flight literals verbatim); the drop-zone labels are
    // the page's own props (the zone's composed aria keeps its own
    // component-local chrome)
    expect(
      screen.getByText(en.dockingReceptor.importFilesTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingReceptor.importFilesDescription),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingReceptor.receptorStructureLabel),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingReceptor.ligandStructuresLabel),
    ).toBeInTheDocument();
    // nothing staged — the import action stays honestly disabled
    expect(
      screen.getByRole("button", { name: en.dockingReceptor.importStructuresButton }),
    ).toBeDisabled();
    expect(
      screen.getByText(en.dockingReceptor.importRouteNote),
    ).toHaveTextContent("POST /api/v1/docking/import");

    // the paste card rides the dictionary with the machine fields
    // standing (the PDB example text and the chain example stay
    // verbatim)
    expect(
      screen.getByText(en.dockingReceptor.receptorPdbqtTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingReceptor.receptorPdbqtDescription),
    ).toBeInTheDocument();
    const receptorText = screen.getByLabelText(
      en.dockingReceptor.receptorTextAria,
    );
    expect(receptorText).toBeInTheDocument();
    expect(screen.getByPlaceholderText("A")).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: en.dockingReceptor.receptorFormatAria }),
    ).toHaveValue("pdbqt");
    expect(
      screen.getByText(en.dockingReceptor.formatOptionPdbqt),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingReceptor.formatOptionPdb),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingReceptor.badResiduesCheck),
    ).toBeInTheDocument();
    expect(screen.getByText(en.dockingReceptor.filenameLabel)).toBeInTheDocument();
    // the filename VALUE stays machine (the route's own default)
    expect(screen.getByDisplayValue("receptor.pdbqt")).toBeInTheDocument();
    // the report card's empty state rides the dictionary
    expect(
      screen.getByText(en.dockingReceptor.receptorArtifactTitle),
    ).toBeInTheDocument();
  });

  it("drives the rejected-rows toggle through the countedNoun morphology", async () => {
    dockingMocks.importStructures.mockResolvedValue(LIGAND_IMPORT);
    await renderAtStage("Prepare Receptor");

    // stage a ligand file the way a user does: the zone's hidden input
    await userEvent.upload(
      screen.getByLabelText("ligand structures file"),
      new File(["CCO\njunk-one\njunk-two"], "lig.sdf", { type: "text/plain" }),
    );
    const button = screen.getByRole("button", {
      name: en.dockingReceptor.importStructuresButton,
    });
    await waitFor(() => {
      expect(button).toBeEnabled();
    });
    await userEvent.click(button);

    // the request the service receives stays machine (the multipart
    // File rides verbatim)
    await waitFor(() => {
      expect(dockingMocks.importStructures).toHaveBeenCalledTimes(1);
    });
    // the toggle composes the count + the counted noun (2 > 1 → rows)
    const toggle = await screen.findByRole("button", {
      name: "Show the 2 rejected rows",
    });
    await userEvent.click(toggle);
    // the machine reject rows ride verbatim (the backend's own keys)
    expect(screen.getByText("row 3")).toBeInTheDocument();
    expect(screen.getAllByText(/broken_record/)).toHaveLength(2);
  });

  it("switches to Persian at runtime: the receptor chrome follows, the tokens stay Latin", async () => {
    dockingMocks.importStructures.mockResolvedValue(LIGAND_IMPORT);
    await renderAtStage("Prepare Receptor");
    await userEvent.upload(
      screen.getByLabelText("ligand structures file"),
      new File(["CCO\njunk-one\njunk-two"], "lig.sdf", { type: "text/plain" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.dockingReceptor.importStructuresButton }),
    );
    const toggle = await screen.findByRole("button", {
      name: "Show the 2 rejected rows",
    });

    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the chrome follows the Persian branch
    expect(
      screen.getByText(fa.dockingReceptor.importFilesTitle),
    ).toBeInTheDocument();
    expect(
      screen.queryByText(en.dockingReceptor.importFilesTitle),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(fa.dockingReceptor.receptorPdbqtTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(fa.dockingReceptor.badResiduesCheck),
    ).toBeInTheDocument();
    // the toggle re-composes under the Persian morphology (the singular
    // noun after the numeral — countedNoun's locale-aware half)
    expect(
      screen.getByRole("button", {
        name: `${fa.dockingReceptor.rejectedShowLead} ${fa.dockingReceptor.rejectedRowsTemplate
          .replace("{0}", "2")
          .replace("{1}", fa.dockingReceptor.rejectedRowNoun)}`,
      }),
    ).toBeInTheDocument();
    // the machine tokens stay Latin inside the Persian prose
    expect(screen.getByText(fa.dockingReceptor.importRouteNote)).toHaveTextContent(
      "POST /api/v1/docking/import",
    );
    expect(
      screen.getByText(fa.dockingReceptor.receptorRouteNote),
    ).toHaveTextContent("ReceptorPrepareRequest");
    expect(
      screen.getByText(fa.dockingReceptor.receptorRouteNote),
    ).toHaveTextContent("Meeko");
    // the machine values survive the switch verbatim
    expect(screen.getByDisplayValue("receptor.pdbqt")).toBeInTheDocument();
    expect(toggle).toBeInTheDocument();
  });

  it("renders the grid stage's chrome from the dictionary with the machine vocabulary standing", async () => {
    await renderAtStage("Define Binding Site/Grid");

    // the manual grid box card rides the dictionary; the six axis
    // fields ride the {0} templates (the axis letter the machine slot)
    expect(
      screen.getByText(en.dockingBindingSiteGrid.manualBoxTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingBindingSiteGrid.manualBoxDescription),
    ).toBeInTheDocument();
    for (const axis of ["x", "y", "z"] as const) {
      expect(
        screen.getByText(
          en.dockingBindingSiteGrid.centerAxisLabelTemplate.replace("{0}", axis),
        ),
      ).toBeInTheDocument();
      expect(
        screen.getByText(
          en.dockingBindingSiteGrid.sizeAxisLabelTemplate.replace("{0}", axis),
        ),
      ).toBeInTheDocument();
    }
    expect(
      screen.getByText(en.dockingBindingSiteGrid.provenanceLead),
    ).toBeInTheDocument();
    // the two sr-only aria-labels stay page-local machine literals
    // (the part25 drift guard pins them in the page source)
    expect(
      document.querySelector('[aria-label="grid provenance"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('[aria-label="auto grid source"]'),
    ).not.toBeNull();

    // the DOCKSTRING target box card rides the dictionary with the
    // machine headers standing
    expect(
      screen.getByText(en.dockingBindingSiteGrid.dockstringTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(en.dockingBindingSiteGrid.targetSearchPlaceholder),
    ).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: en.dockingBindingSiteGrid.targetHeader })).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", {
        name: en.dockingBindingSiteGrid.targetCenterHeader,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("columnheader", { name: en.dockingBindingSiteGrid.targetSizeHeader }),
    ).toBeInTheDocument();

    // the auto-grid card rides the dictionary; the four
    // GRID_SITE_METHODS radios stay the service's own machine
    // vocabulary (never localized)
    expect(
      screen.getByText(en.dockingBindingSiteGrid.autoGridTitle),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    expect(
      screen.getByRole("button", { name: en.dockingBindingSiteGrid.previewButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.dockingBindingSiteGrid.needsReceptorNote),
    ).toBeInTheDocument();
  });

  it("drives the grid stage in Persian from the start with the machine vocabulary standing", async () => {
    getSettingsStore().update({ language: "fa" });
    await renderAtStage(
      fa.stageVocabulary["molecular-docking"]["binding-site-grid"].label,
    );

    expect(
      screen.getByText(fa.dockingBindingSiteGrid.manualBoxTitle),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        fa.dockingBindingSiteGrid.centerAxisExplanationTemplate.replace(
          "{0}",
          "x",
        ),
        { exact: false },
      ),
    ).toHaveTextContent("DOCKSTRING");
    expect(
      screen.getByText(
        fa.dockingBindingSiteGrid.sizeAxisExplanationTemplate.replace(
          "{0}",
          "z",
        ),
        { exact: false },
      ),
    ).toHaveTextContent("DOCKSTRING");
    expect(
      screen.queryByText(en.dockingBindingSiteGrid.manualBoxTitle),
    ).not.toBeInTheDocument();
    // the machine vocabulary rides verbatim under the Persian chrome
    expect(screen.getAllByRole("radio")).toHaveLength(4);
    expect(
      screen.getByRole("button", { name: fa.dockingBindingSiteGrid.previewButton }),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(fa.dockingBindingSiteGrid.targetSearchPlaceholder),
    ).toBeInTheDocument();
  });

  it("composes the near-site confirmation body through the {0} template in both locales", async () => {
    // the confirmation gate lives behind the prepare route's own 422 —
    // this twin asserts the template composition in both locales (the
    // {0} slot carries the machine residue list; the page wiring is
    // pinned by the Python consumption guard)
    const { fmt } = await import("@/services/i18n");
    const english = fmt(
      en.dockingReceptor.badResConfirmBodyTemplate,
      "A:976 (3 atoms)",
    );
    expect(english).toBe(
      "The bad-residue fallback would remove residues whose centroid falls inside the stage-4 grid box (A:976 (3 atoms)). Deleting structure inside the docking site changes the physics of every pose scored there.",
    );
    const persian = fmt(
      fa.dockingReceptor.badResConfirmBodyTemplate,
      "A:976 (3 atoms)",
    );
    expect(persian).toContain("A:976 (3 atoms)");
    expect(persian).toContain("مرحلهٔ 4");
  });
});

describe("the r545 dictionaries (the data guards)", () => {
  it("carries the identical key inventory in both locales", () => {
    for (const branch of ["dockingReceptor", "dockingBindingSiteGrid"] as const) {
      expect(Object.keys(fa[branch]).sort()).toEqual(
        Object.keys(en[branch]).sort(),
      );
    }
    // the frozen English anchors (the pre-flight literals verbatim —
    // the JSX &apos;/&ldquo;/&lt; entities normalized to the rendered
    // characters)
    expect(en.dockingReceptor.importStructuresButton).toBe("Import structures");
    expect(en.dockingReceptor.rejectedRowsTemplate).toBe("the {0} rejected {1}");
    expect(en.dockingReceptor.formatOptionPdbqt).toBe(
      "pdbqt — passthrough re-filter",
    );
    expect(en.dockingReceptor.badResiduesCheck).toBe(
      "auto-remove bad residues (audited)",
    );
    expect(en.dockingReceptor.badResConfirmTitle).toBe(
      "Confirm removal near the binding site",
    );
    expect(en.dockingBindingSiteGrid.manualBoxTitle).toBe("Manual grid box");
    expect(en.dockingBindingSiteGrid.centerAxisLabelTemplate).toBe("Center {0}");
    expect(en.dockingBindingSiteGrid.ligandCoordinatesLabel).toBe(
      "Known ligand coordinates — one “x, y, z” row per line (Å, the receptor's frame)",
    );
    expect(en.dockingBindingSiteGrid.siteResiduesLabel).toBe(
      "Site residues — <chain>:<number> ids, comma-separated",
    );
    expect(en.dockingBindingSiteGrid.candidateCavityVolumeTerm).toBe(
      "Cavity volume (Å³)",
    );
    // the machine tokens stay Latin inside the Persian prose
    expect(fa.dockingReceptor.importRouteNote).toContain(
      "POST /api/v1/docking/import",
    );
    expect(fa.dockingReceptor.formatOptionPdb).toContain("Meeko");
    expect(fa.dockingReceptor.badResiduesTooltipPdb).toContain("Meeko");
    expect(fa.dockingReceptor.badResiduesTooltipPdb).toContain("part25");
    expect(fa.dockingBindingSiteGrid.dockstringDescription).toContain("58");
    expect(fa.dockingBindingSiteGrid.referenceLigandLabel).toContain("PDB/PDBQT");
    expect(fa.dockingBindingSiteGrid.siteResiduesLabel).toContain(
      "<chain>:<number>",
    );
    // identical slot sets both locales (the templates)
    for (const [branch, keys] of [
      ["dockingReceptor", ["rejectedRowsTemplate", "badResConfirmBodyTemplate"]],
      [
        "dockingBindingSiteGrid",
        [
          "centerAxisLabelTemplate",
          "centerAxisExplanationTemplate",
          "sizeAxisLabelTemplate",
          "sizeAxisExplanationTemplate",
          "targetFilledTemplate",
          "ambiguityNoteTemplate",
          "noCandidatesTemplate",
          "applyAriaTemplate",
        ],
      ],
    ] as const) {
      for (const key of keys) {
        // the union of key literals cannot index the union of branch
        // types directly (TS7053) — the guarded lookup narrows through
        // the shared string-value shape the templates all share
        const enBranch = en[branch] as Record<string, string>;
        const faBranch = fa[branch] as Record<string, string>;
        expect(enBranch[key]).toContain("{0}");
        expect(faBranch[key]).toContain("{0}");
      }
    }
    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const branch of ["dockingReceptor", "dockingBindingSiteGrid"] as const) {
      for (const [key, value] of Object.entries(fa[branch])) {
        expect(
          /[\u0600-\u06FF]/.test(value),
          `the ${branch}.${key} value is not real Persian`,
        ).toBe(true);
      }
    }
    // one Persian anchor pinned literally per branch
    expect(fa.dockingReceptor.preparingLabel).toBe("در حالِ آماده‌سازی…");
    expect(fa.dockingBindingSiteGrid.previewButton).toBe("پیش‌نمایشِ جعبه");
  });
});
