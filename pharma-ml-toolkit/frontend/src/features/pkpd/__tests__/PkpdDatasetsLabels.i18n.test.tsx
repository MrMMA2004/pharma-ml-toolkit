import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { DatasetsPage } from "@/features/datasets/DatasetsPage";
import { PKPDPage } from "@/features/pkpd/PKPDPage";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r591 — the thirty-rounds firing's closing lane) —
 * the PK/PD and Datasets label residuals ride the live locale:
 *
 *   the PK/PD page — the steady-state card's dosing-interval pair
 *   (label + regimen explanation) through the ``pkpdConfigure``
 *   extension (the tau parameter's own vocabulary — the
 *   superposition tauLabel's steady-state echo, bound from the
 *   Inspect stage the card renders in), the PBPK physiology set's
 *   CLint label, and the sensitivity card's CL/V pair — the three
 *   param+unit labels are genuinely-Latin canonical values, Latin in
 *   BOTH locales the way the r556 jobOptionLabel class pinned;
 *
 *   the Datasets page — the descriptor-generation stage's
 *   fingerprint-card knobs (the Morgan radius pair and the
 *   Fingerprint bits pair, label + schema-anchored §6.4 explanation)
 *   through the ``datasetsDescriptorGeneration`` extension the stage
 *   already owns (the hillLabel/hillExplanation house pattern).
 *
 * Every VALUE stays machine — the tau/CLint/CL/V parameter keys with
 * their L/h/L units, the Morgan engine token, the ECFP4 convention,
 * the q8h/q12h regimen tokens, the kind option tokens, the suggestion
 * numbers, and the routes' own bounds — so only the chrome localizes.
 *
 * PROVENANCE (the honest split of r591): the staged branches and the
 * two page rides were authored by this same concurrent session (agent
 * E, the closing lane); this twin is the verification layer. The
 * English values are byte-identical to the pre-flight literals (the
 * frozen anchors below); the Persian is a real translation under the
 * flight-1 rules (the machine tokens stay Latin inside the Persian
 * prose). Services are mocked at the network boundary only (the mock
 * graphs are the PkpConfigure and DatasetsDescriptorGeneration
 * twins' own); the pages, their state machines, and the DOM are the
 * real ones.
 */

// the PK/PD lane's service mocks (the PkpConfigure twin's graph)
const pkpdMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  sensitivity: vi.fn(),
}));
vi.mock("@/services/pkpd/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/pkpd/client")
  >();
  return {
    ...actual,
    pkpdApi: {
      ...actual.pkpdApi,
      catalog: pkpdMocks.catalog,
      sensitivity: pkpdMocks.sensitivity,
    },
  };
});

// the Datasets lane's service mocks (the DatasetsDescriptorGeneration
// twin's graph — the full surface, because the same mocked module
// feeds the PK/PD page's registered-dataset bridge too)
const datasetsMocks = vi.hoisted(() => ({
  list: vi.fn(),
  upload: vi.fn(),
  view: vi.fn(),
  preview: vi.fn(),
  profile: vi.fn(),
  split: vi.fn(),
  column: vi.fn(),
  remove: vi.fn(),
  endpoint: vi.fn(),
  trash: vi.fn(),
  bulkDelete: vi.fn(),
  bulkRestore: vi.fn(),
  dependencies: vi.fn(),
}));
vi.mock("@/services/datasets/client", () => ({
  datasetsApi: {
    list: datasetsMocks.list,
    upload: datasetsMocks.upload,
    view: datasetsMocks.view,
    preview: datasetsMocks.preview,
    profile: datasetsMocks.profile,
    split: datasetsMocks.split,
    column: datasetsMocks.column,
    remove: datasetsMocks.remove,
    endpoint: datasetsMocks.endpoint,
    trash: datasetsMocks.trash,
    bulkDelete: datasetsMocks.bulkDelete,
    bulkRestore: datasetsMocks.bulkRestore,
    dependencies: datasetsMocks.dependencies,
  },
}));

const chemistryMocks = vi.hoisted(() => ({
  descriptors: vi.fn(),
  fingerprints: vi.fn(),
  standardize: vi.fn(),
  registerFrames: vi.fn(),
  registerFeatureFrames: vi.fn(),
}));
const catalogMocks = vi.hoisted(() => ({ search: vi.fn(), estimate: vi.fn() }));
vi.mock("@/services/chemistry/client", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/services/chemistry/client")
  >();
  return {
    ...actual,
    chemistryApi: {
      descriptors: chemistryMocks.descriptors,
      fingerprints: chemistryMocks.fingerprints,
      standardize: chemistryMocks.standardize,
      registerFrames: chemistryMocks.registerFrames,
      registerFeatureFrames: chemistryMocks.registerFeatureFrames,
    },
    catalogApi: {
      search: catalogMocks.search,
      estimate: catalogMocks.estimate,
    },
  };
});

const artifactsMocks = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("@/services/artifacts/client", () => ({
  artifactsApi: { download: artifactsMocks.download, list: vi.fn(async () => []) },
}));

const jobsMocks = vi.hoisted(() => ({ result: vi.fn() }));
vi.mock("@/services/jobs/client", () => ({
  jobsApi: { result: jobsMocks.result },
}));

const vizMocks = vi.hoisted(() => ({ chem: vi.fn() }));
vi.mock("@/services/visualization/client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/visualization/client")>();
  return { ...actual, vizApi: { ...actual.vizApi, chem: vizMocks.chem } };
});

// the overview's demo-data lane rides the samples service — mocked
// at the module boundary so the Overview renders without a network
const samplesMocks = vi.hoisted(() => ({
  list: vi.fn(),
  preview: vi.fn(),
  load: vi.fn(),
}));
vi.mock("@/services/samples/client", () => ({
  samplesApi: {
    list: samplesMocks.list,
    preview: samplesMocks.preview,
    load: samplesMocks.load,
  },
}));

vi.mock("@/components/charts/PlotlyFigure", () => ({
  PlotlyFigure: (props: { readonly ariaLabel: string }) => (
    <div data-testid="plotly-stub" aria-label={props.ariaLabel} />
  ),
}));

vi.mock("@/services/websocket/client", () => ({
  getEventStream: () => ({
    subscribe: () => () => undefined,
    onStateChange: () => () => undefined,
  }),
}));

vi.mock("@/services/api/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/api/client")>();
  return { ...actual, api: { get: vi.fn(), post: vi.fn() } };
});

vi.mock("@/hooks/useJobTracking", () => ({
  useJob: () => ({ snapshot: null, cancel: vi.fn(), refresh: vi.fn() }),
}));

/** The backend catalog's own machine entries (ids/units/costs verbatim). */
const MOLWT = {
  id: "rdkit.MolWt",
  kind: "descriptor",
  family: "rdkit_2d",
  label: "MolWt",
  description: "Molecular weight (RDDkit docstring)",
  unit: "g/mol",
  cost: "cheap",
  missing_behavior: "row_dropped",
  controls: {},
  engine_family: null,
  apply_route: "descriptors",
  compute_kind: null,
};

const MORGAN_FP = {
  id: "fp.morgan",
  kind: "fingerprint",
  family: "fingerprint",
  label: "Morgan (ECFP-style)",
  description: "Circular-environment fingerprint.",
  unit: null,
  cost: "cheap",
  missing_behavior: "row_dropped",
  controls: {
    radius: { min: 0, max: 6, default: 2 },
    n_bits: { min: 33, max: 16384, default: 2048 },
    counts: { default: false },
    chirality: { default: false },
  },
  engine_family: "ecfp",
  apply_route: "frames",
  compute_kind: "morgan",
};

const CHEMISTRY_CATALOG = { total: 2, entries: [MOLWT, MORGAN_FP] };

const ESTIMATE = {
  columns: 1,
  n_rows: 2,
  estimated_bytes: 2048,
  note: "arithmetic",
};

beforeEach(() => {
  vi.clearAllMocks();
  pkpdMocks.catalog.mockResolvedValue({
    groups: [
      { group: "nca", routes: ["/nca", "/steady-state"], backend: "pk" },
      {
        group: "estimation",
        routes: ["/nlme/fit", "/nlme/diagnostics"],
        backend: "nlme",
      },
    ],
  });
  pkpdMocks.sensitivity.mockReset();
  datasetsMocks.list.mockReset().mockResolvedValue({ datasets: [] });
  datasetsMocks.upload.mockReset();
  datasetsMocks.view.mockReset();
  datasetsMocks.preview.mockReset();
  datasetsMocks.profile.mockReset();
  datasetsMocks.remove.mockReset();
  datasetsMocks.trash.mockReset().mockResolvedValue([]);
  datasetsMocks.bulkDelete.mockReset();
  datasetsMocks.bulkRestore.mockReset();
  datasetsMocks.dependencies.mockReset();
  jobsMocks.result.mockReset();
  chemistryMocks.standardize.mockReset();
  chemistryMocks.registerFrames.mockReset();
  chemistryMocks.registerFeatureFrames.mockReset();
  chemistryMocks.descriptors.mockReset();
  chemistryMocks.fingerprints.mockReset();
  catalogMocks.search.mockReset().mockResolvedValue(CHEMISTRY_CATALOG);
  catalogMocks.estimate.mockReset().mockResolvedValue(ESTIMATE);
  artifactsMocks.download.mockReset();
  datasetsMocks.endpoint.mockReset();
  vizMocks.chem.mockReset();
  datasetsMocks.split.mockReset();
  datasetsMocks.column.mockReset();
  samplesMocks.list.mockReset().mockResolvedValue({ samples: [] });
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

/** The SuggestedValueInput's accessible name carries the unit tail (the
 *  chevron button carries its own aria-label, so the label-text query
 *  would match both — the StageDSuggestedInputs contract: query by the
 *  textbox role with a prefix regex built from the dictionary value). */
function nameRe(value: string): RegExp {
  return new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
}

/** Click a shell nav button by its exact stage-button name ("2 · Non-
 *  Compartmental Analysis", "4 · <the live locale's stage label>"). */
async function gotoNavButton(name: string): Promise<void> {
  await userEvent.click(screen.getByRole("button", { name }));
}

describe("the PK/PD label residuals under the live locale (phase 6 r591)", () => {
  it("renders the dosing-interval pair and the CL/V/CLint labels from the dictionary", async () => {
    render(<PKPDPage />);
    await waitFor(() => {
      expect(pkpdMocks.catalog).toHaveBeenCalled();
    });

    // the steady-state card (the Inspect stage): the dosing-interval
    // label + its regimen explanation ride the dictionary; the
    // machine regimen tokens stay verbatim
    await gotoNavButton("2 · Non-Compartmental Analysis");
    const tauField = screen.getByRole("textbox", {
      name: nameRe(en.pkpdConfigure.ssTauLabel),
    });
    expect(tauField).toHaveValue("12");
    expect(
      screen.getByText(en.pkpdConfigure.ssTauExplanation, { exact: false }),
    ).toBeInTheDocument();
    expect(en.pkpdConfigure.ssTauExplanation).toContain("q8h");
    expect(en.pkpdConfigure.ssTauExplanation).toContain("q12h");

    // the sensitivity card (the Configure Parameters stage): the CL/V
    // pair rides the dictionary — genuinely-Latin canonical values
    await gotoNavButton("4 · Configure Parameters");
    expect(screen.getByLabelText(en.pkpdConfigure.sensClLabel)).toHaveValue(5);
    expect(screen.getByLabelText(en.pkpdConfigure.sensVLabel)).toHaveValue(20);
    expect(en.pkpdConfigure.sensClLabel).toBe("CL (L/h)");
    expect(en.pkpdConfigure.sensVLabel).toBe("V (L)");

    // the PBPK physiology set's CLint label rides the dictionary (the
    // model swap drives the same way a user does)
    await gotoNavButton("3 · Select Model");
    await userEvent.click(
      screen.getByLabelText("Minimal PBPK (5-compartment)"),
    );
    await gotoNavButton("4 · Configure Parameters");
    expect(screen.getByLabelText(en.pkpdConfigure.clintLabel)).toHaveValue(50);
    expect(en.pkpdConfigure.clintLabel).toBe("CLint (L/h)");
  });

  it("switches to Persian at runtime: the dosing-interval prose follows, the param+unit labels stay Latin in both locales", async () => {
    render(<PKPDPage />);
    await waitFor(() => {
      expect(pkpdMocks.catalog).toHaveBeenCalled();
    });

    await gotoNavButton("2 · Non-Compartmental Analysis");
    act(() => {
      getSettingsStore().update({ language: "fa" });
    });

    // the dosing-interval pair rides the Persian with the tau token
    // kept Latin inside the Persian prose
    expect(
      screen.getByRole("textbox", {
        name: nameRe(fa.pkpdConfigure.ssTauLabel),
      }),
    ).toHaveValue("12");
    expect(
      screen.getByText(fa.pkpdConfigure.ssTauExplanation, { exact: false }),
    ).toBeInTheDocument();
    expect(fa.pkpdConfigure.ssTauLabel).toContain("tau");
    // the English pair is gone
    expect(
      screen.queryByRole("textbox", { name: nameRe(en.pkpdConfigure.ssTauLabel) }),
    ).not.toBeInTheDocument();

    // the CL/V/CLint labels are the genuinely-Latin canonical values —
    // Latin in BOTH locales (the r556 jobOptionLabel class), so the
    // Persian rendering keeps them verbatim
    expect(fa.pkpdConfigure.sensClLabel).toBe("CL (L/h)");
    expect(fa.pkpdConfigure.sensVLabel).toBe("V (L)");
    expect(fa.pkpdConfigure.clintLabel).toBe("CLint (L/h)");
    await gotoNavButton(
      `4 · ${fa.stageVocabulary.pkpd.configure.label}`,
    );
    expect(screen.getByLabelText(fa.pkpdConfigure.sensClLabel)).toHaveValue(5);
    expect(screen.getByLabelText(fa.pkpdConfigure.sensVLabel)).toHaveValue(20);

    // the PBPK model's CLint label renders identically under Persian
    // (the select-model stage's radio labels stay the machine English
    // model names; the nav drive rides the shell's Persian label)
    await gotoNavButton(
      `3 · ${fa.stageVocabulary.pkpd["select-model"].label}`,
    );
    await userEvent.click(
      screen.getByLabelText("Minimal PBPK (5-compartment)"),
    );
    await gotoNavButton(
      `4 · ${fa.stageVocabulary.pkpd.configure.label}`,
    );
    expect(screen.getByLabelText(fa.pkpdConfigure.clintLabel)).toHaveValue(50);
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });
});

describe("the Datasets label residuals under the live locale (phase 6 r591)", () => {
  /** Open the direct-input lane the way a user does (two typed lines
   *  arm the chemistry engines and mount the two compute cards). */
  async function renderDirectLane(): Promise<void> {
    render(<DatasetsPage />);
    await userEvent.click(
      screen.getByRole("button", {
        name: /\d+ · Descriptor \/ Fingerprint Generation$/,
      }),
    );
    await waitFor(() => {
      expect(datasetsMocks.list).toHaveBeenCalled();
    });
    await userEvent.selectOptions(
      screen.getByLabelText(en.datasetsDescriptorGeneration.smilesSourceLabel),
      "direct",
    );
    await userEvent.type(
      screen.getByLabelText(en.datasetsDescriptorGeneration.directInputLabel),
      "CCO{enter}{enter}CCC{enter}",
    );
  }

  it("renders the Morgan radius and Fingerprint bits pairs from the dictionary", async () => {
    await renderDirectLane();

    // the fingerprint card's two knobs: the labels ride the
    // dictionary with their schema-anchored §6.4 explanations
    expect(
      screen.getByLabelText(en.datasetsDescriptorGeneration.morganRadiusLabel),
    ).toHaveValue("2");
    expect(
      screen.getByText(en.datasetsDescriptorGeneration.morganRadiusExplanation, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.datasetsDescriptorGeneration.fingerprintBitsLabel),
    ).toHaveValue("2048");
    expect(
      screen.getByText(
        en.datasetsDescriptorGeneration.fingerprintBitsExplanation,
        { exact: false },
      ),
    ).toBeInTheDocument();
    // the machine tokens: the Morgan engine token and the ECFP4
    // convention stay verbatim inside the English pair
    expect(en.datasetsDescriptorGeneration.morganRadiusLabel).toContain("Morgan");
    expect(en.datasetsDescriptorGeneration.morganRadiusExplanation).toContain(
      "ECFP4",
    );

    // the kind select stays machine: the engine's own option tokens
    const kindSelect = screen.getByLabelText("kind");
    for (const option of ["Morgan", "RDKit topological", "Atom pair", "Avalon"]) {
      expect(
        within(kindSelect).getByRole("option", { name: option }),
      ).toBeInTheDocument();
    }
  });

  it("switches to Persian at runtime: the two knob pairs follow, the Morgan token stays Latin", async () => {
    await renderDirectLane();

    act(() => {
      getSettingsStore().update({ language: "fa" });
    });
    // the Morgan radius pair rides the Persian with the engine token
    // kept Latin; the Fingerprint bits pair translates its prose
    expect(
      screen.getByLabelText(fa.datasetsDescriptorGeneration.morganRadiusLabel),
    ).toHaveValue("2");
    expect(
      screen.getByText(fa.datasetsDescriptorGeneration.morganRadiusExplanation, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(fa.datasetsDescriptorGeneration.morganRadiusLabel).toContain("Morgan");
    expect(
      screen.getByLabelText(fa.datasetsDescriptorGeneration.fingerprintBitsLabel),
    ).toHaveValue("2048");
    expect(
      screen.getByText(
        fa.datasetsDescriptorGeneration.fingerprintBitsExplanation,
        { exact: false },
      ),
    ).toBeInTheDocument();
    // the English labels are gone
    expect(
      screen.queryByLabelText(
        en.datasetsDescriptorGeneration.morganRadiusLabel,
      ),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(
        en.datasetsDescriptorGeneration.fingerprintBitsLabel,
      ),
    ).not.toBeInTheDocument();
    // the document-level locale protocol rides the store
    expect(document.documentElement.lang).toBe("fa-IR");
    expect(document.documentElement.dir).toBe("rtl");
  });
});

describe("the r591 label-residual dictionaries (the data guards)", () => {
  it("carries the identical key inventories in both locales after the appends", () => {
    expect(Object.keys(fa.pkpdConfigure).sort()).toEqual(
      Object.keys(en.pkpdConfigure).sort(),
    );
    expect(Object.keys(en.pkpdConfigure)).toHaveLength(60);
    expect(Object.keys(fa.datasetsDescriptorGeneration).sort()).toEqual(
      Object.keys(en.datasetsDescriptorGeneration).sort(),
    );
    expect(Object.keys(en.datasetsDescriptorGeneration)).toHaveLength(64);
  });

  it("pins the frozen English anchors, the Persian prose, and the Latin machine classes", () => {
    // the frozen English anchors (the pre-flight literals verbatim)
    expect(en.pkpdConfigure.ssTauLabel).toBe("Dosing interval (tau)");
    expect(en.pkpdConfigure.ssTauExplanation).toBe(
      "The fixed dosing interval the steady-state interval extrapolates — q8h, q12h, and once-daily are the standard regimens.",
    );
    expect(en.pkpdConfigure.clintLabel).toBe("CLint (L/h)");
    expect(en.pkpdConfigure.sensClLabel).toBe("CL (L/h)");
    expect(en.pkpdConfigure.sensVLabel).toBe("V (L)");
    expect(en.datasetsDescriptorGeneration.morganRadiusLabel).toBe(
      "Morgan radius",
    );
    expect(en.datasetsDescriptorGeneration.morganRadiusExplanation).toBe(
      "The connectivity diameter (in bonds) of each atom environment the Morgan bits encode — radius 2 is the ECFP4 convention; larger radii see rarer substructures. Only the Morgan kind reads it (the other kinds take the width alone).",
    );
    expect(en.datasetsDescriptorGeneration.fingerprintBitsLabel).toBe(
      "Fingerprint bits",
    );
    expect(en.datasetsDescriptorGeneration.fingerprintBitsExplanation).toBe(
      "The vector width — wider vectors collide fewer distinct substructures onto the same bit, at a linear memory cost.",
    );

    // the dosing-interval pair translates its English prose with the
    // tau/q8h/q12h machine tokens kept Latin inside the Persian
    expect(fa.pkpdConfigure.ssTauLabel).toContain("tau");
    expect(fa.pkpdConfigure.ssTauLabel).toMatch(/[\u0600-\u06FF]/);
    expect(fa.pkpdConfigure.ssTauExplanation).toContain("q8h");
    expect(fa.pkpdConfigure.ssTauExplanation).toContain("q12h");
    expect(fa.pkpdConfigure.ssTauExplanation).toMatch(/[\u0600-\u06FF]/);

    // the three PK/PD param+unit labels are the genuinely-Latin
    // canonical values — Latin in BOTH locales (the jobOptionLabel
    // class; the r554 twin's Persian drive pins the same rendering)
    expect(fa.pkpdConfigure.clintLabel).toBe("CLint (L/h)");
    expect(fa.pkpdConfigure.sensClLabel).toBe("CL (L/h)");
    expect(fa.pkpdConfigure.sensVLabel).toBe("V (L)");

    // the Datasets pair: Morgan is the engine token (Latin) while
    // radius/bits translate; the ECFP4 convention stays Latin
    expect(fa.datasetsDescriptorGeneration.morganRadiusLabel).toContain(
      "Morgan",
    );
    expect(fa.datasetsDescriptorGeneration.morganRadiusLabel).toMatch(
      /[\u0600-\u06FF]/,
    );
    expect(fa.datasetsDescriptorGeneration.morganRadiusExplanation).toContain(
      "ECFP4",
    );
    expect(fa.datasetsDescriptorGeneration.morganRadiusExplanation).toMatch(
      /[\u0600-\u06FF]/,
    );
    expect(fa.datasetsDescriptorGeneration.fingerprintBitsLabel).toMatch(
      /[\u0600-\u06FF]/,
    );
    expect(fa.datasetsDescriptorGeneration.fingerprintBitsExplanation).toMatch(
      /[\u0600-\u06FF]/,
    );
  });
});
