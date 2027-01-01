import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AlgorithmCatalogLane } from "@/features/ml/AlgorithmCatalogLane";
import type {
  AlgorithmCardView,
  AlgorithmCategoryView,
} from "@/services/ml/algorithmCatalog";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r534 — the ML page-body's Algorithm Catalog lane, the
 * thirty-rounds firing continuing) — the lane rides the live locale
 * through the new ``mlAlgorithmCatalog`` branch (the FeatureChips
 * precedent: the component itself binds the dictionary, so the
 * standalone render IS the page's lane): the catalog card's title
 * template with its policy note, the category chips' display labels,
 * the search chrome (the placeholder, the buttons, the busy labels),
 * the catalog-failure banner lead, the empty-query pointer, and the
 * model card's eight field labels localize. Every VALUE stays machine
 * (the catalog's own entry names, the status vocabulary, the tags,
 * the hyperparameter names, the whole card prose, the machine
 * category keys riding ?category=, the typed search query, the
 * backend's own error strings). The machine tokens stay Latin inside
 * the Persian prose. Services are mocked at the network boundary
 * only; the component and its DOM are the real ones.
 */

const catalogMocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  search: vi.fn(),
}));

vi.mock("@/services/ml/algorithmCatalog", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/algorithmCatalog")>();
  return {
    ...actual,
    algorithmsApi: {
      ...actual.algorithmsApi,
      catalog: catalogMocks.catalog,
      search: catalogMocks.search,
    },
  };
});

// the catalog round-trip fixtures carry exactly the fields the lane
// reads (the card prose is the host's own English — machine rows,
// never localized: a native card, a REFERENCE card painting its
// no-engine honesty, and the t-SNE visualization-not-classifier card)
const CATEGORIES: AlgorithmCategoryView[] = [
  { category: "clustering", nAlgorithms: 5, algorithms: ["DBSCAN", "GAN"] },
  {
    category: "supervised_classification",
    nAlgorithms: 5,
    algorithms: ["LogisticRegression"],
  },
  {
    category: "dimensionality_reduction",
    nAlgorithms: 2,
    algorithms: ["PCA"],
  },
  { category: "framework", nAlgorithms: 1, algorithms: ["MDP"] },
];

const DBSCAN_CARD = {
  name: "DBSCAN",
  categories: ["clustering"],
  task: "clustering",
  schema: '{"dataset_id": str, "eps": float|null, "min_samples": int}',
  hyperparameters: {
    eps: "the neighborhood radius (blank = the k-distance estimate)",
    min_samples: "the core-point density floor",
  },
  validation: "noise report; silhouette only where k >= 2",
  resources: "sklearn.neighbors",
  limitations: "no k; noise rows labelled -1",
  persistence: "joblib through the save_model lane",
  engine: "sklearn.cluster.DBSCAN",
  status: "native",
  tags: ["density", "noise"],
} as unknown as AlgorithmCardView;

const GAN_CARD = {
  name: "GAN",
  categories: ["clustering"],
  task: "clustering",
  schema: '{"generator": network, "discriminator": network}',
  hyperparameters: { epochs: "the adversarial round count" },
  validation: "none (a fitted GAN is never claimed)",
  resources: "torch (reference only)",
  limitations: "reference entry — no fitted model",
  persistence: "none",
  engine: "none (reference entry — ships no engine)",
  status: "reference",
  tags: ["adversarial"],
} as unknown as AlgorithmCardView;

const TSNE_CARD = {
  name: "t-SNE",
  categories: ["dimensionality_reduction"],
  task: "visualization (not a classifier)",
  schema: '{"n_components": int, "perplexity": float}',
  hyperparameters: { perplexity: "the neighbor-bandwidth prior" },
  validation: "visualization quality, no accuracy claim",
  resources: "sklearn.manifold",
  limitations: "a visualization method, never a classifier",
  persistence: "joblib through the save_model lane",
  engine: "sklearn.manifold.TSNE",
  status: "external",
  tags: ["embedding", "visualization"],
} as unknown as AlgorithmCardView;

const MDP_CARD = {
  name: "MDP",
  categories: ["framework"],
  task: "framework (not an estimator)",
  schema: '{"states": int, "actions": int}',
  hyperparameters: { gamma: "the discount factor" },
  validation: "none (a framework, never a fitted model)",
  resources: "numpy",
  limitations: "the FRAMEWORK it is",
  persistence: "none",
  engine: "none (reference entry — ships no engine)",
  status: "reference",
  tags: ["planning"],
} as unknown as AlgorithmCardView;

const ALL_CATALOG = {
  kind: "all",
  view: { categories: CATEGORIES, nEntries: 13 },
};
const CLUSTERING_ANSWER = {
  kind: "one",
  category: "clustering",
  cards: [DBSCAN_CARD, GAN_CARD],
};
const FRAMEWORK_ANSWER = {
  kind: "one",
  category: "framework",
  cards: [MDP_CARD],
};

beforeEach(() => {
  vi.clearAllMocks();
  catalogMocks.catalog.mockReset();
  catalogMocks.search.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
  catalogMocks.catalog.mockImplementation((category?: string) =>
    Promise.resolve(
      category === "framework"
        ? FRAMEWORK_ANSWER
        : category
          ? CLUSTERING_ANSWER
          : ALL_CATALOG,
    ),
  );
});

describe("the ML Algorithm Catalog lane under the live locale (r534)", () => {
  it("renders the lane chrome from the dictionary with the machine card rows standing", async () => {
    render(<AlgorithmCatalogLane />);

    // the header rides the branch (English = verbatim): the title
    // template with the machine count, the policy note, the
    // placeholder, and the Search button (the count and the chips
    // land with the catalog round trip)
    expect(
      await screen.findByText("Algorithm catalog (13 cards)"),
    ).toBeInTheDocument();
    expect(
      screen.getByText(en.mlAlgorithmCatalog.headerNote),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(en.mlAlgorithmCatalog.searchPlaceholder),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlAlgorithmCatalog.searchButton }),
    ).toBeInTheDocument();

    // the category chips ride the branch with the machine counts
    expect(
      screen.getByRole("button", { name: /Clustering \(unsupervised\) \(5\)/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Dimensionality reduction \(2\)/ }),
    ).toBeInTheDocument();
    // the default clustering drive fired with the machine key
    await waitFor(() => {
      expect(catalogMocks.catalog).toHaveBeenCalledWith("clustering");
    });
    expect(await screen.findByText("DBSCAN")).toBeInTheDocument();

    // the model-card field labels ride the branch (one set per card)
    for (const label of [
      en.mlAlgorithmCatalog.fieldTask,
      en.mlAlgorithmCatalog.fieldSchema,
      en.mlAlgorithmCatalog.fieldHyperparameters,
      en.mlAlgorithmCatalog.fieldValidation,
      en.mlAlgorithmCatalog.fieldResources,
      en.mlAlgorithmCatalog.fieldLimitations,
      en.mlAlgorithmCatalog.fieldPersistence,
      en.mlAlgorithmCatalog.fieldEngine,
    ]) {
      expect(screen.getAllByText(label).length).toBe(2);
    }

    // the machine rows stand: the entry names, the status vocabulary,
    // the tags, the hyperparameter names, and the whole card prose
    // verbatim (the reference card's no-engine honesty included)
    expect(screen.getByText("DBSCAN")).toBeInTheDocument();
    expect(screen.getByText("GAN")).toBeInTheDocument();
    expect(screen.getByText("native")).toBeInTheDocument();
    expect(screen.getByText("reference")).toBeInTheDocument();
    expect(screen.getByText("density")).toBeInTheDocument();
    expect(screen.getByText("eps")).toBeInTheDocument();
    expect(
      screen.getByText(/none \(reference entry — ships no engine\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/the neighborhood radius \(blank = the k-distance estimate\)/),
    ).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the machine rows and the aria-labels survive", async () => {
    render(<AlgorithmCatalogLane />);
    expect(
      await screen.findByText("Algorithm catalog (13 cards)"),
    ).toBeInTheDocument();
    expect(await screen.findByText("DBSCAN")).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the chrome follows the Persian branch: the title template with
    // the machine count, the chip labels, the field labels, the
    // placeholder, and the Search button
    expect(
      screen.getByText("کاتالوگِ الگوریتم‌ها (13 کارت)"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Algorithm catalog (13 cards)"),
    ).not.toBeInTheDocument();
    // the Persian chip label follows (with the machine count)
    expect(
      screen.getByRole("button", { name: /خوشه‌بندی \(بدون‌نظارت\) \(5\)/ }),
    ).toBeInTheDocument();
    expect(
      screen.getByPlaceholderText(fa.mlAlgorithmCatalog.searchPlaceholder),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(fa.mlAlgorithmCatalog.fieldTask).length,
    ).toBe(2);
    expect(
      screen.getByRole("button", { name: fa.mlAlgorithmCatalog.searchButton }),
    ).toBeInTheDocument();

    // the machine rows survive: the entry names, the status chips,
    // the engine strings, the hyperparameter names
    expect(screen.getByText("DBSCAN")).toBeInTheDocument();
    expect(screen.getByText("native")).toBeInTheDocument();
    expect(screen.getByText("reference")).toBeInTheDocument();
    expect(
      screen.getByText(/none \(reference entry — ships no engine\)/),
    ).toBeInTheDocument();
    expect(screen.getByText("eps")).toBeInTheDocument();

    // the aria chrome follows the locale too (the r562-591 aria
    // long-tail class — the r529 discipline superseded)
    expect(
      screen.getByRole("region", {
        name: fa.mlAlgorithmCatalog.laneSectionAria,
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: fa.mlAlgorithmCatalog.searchInputAria }),
    ).toBeInTheDocument();
  });

  it("the search drive: the empty-query pointer rides the branch, the busy label shows, the request vocabulary stays machine", async () => {
    render(<AlgorithmCatalogLane />);
    // the initial category drive settles before the search chrome is
    // clickable (the mount's own busy window)
    expect(await screen.findByText("DBSCAN")).toBeInTheDocument();

    // the gating pointer: an empty query never leaves the page
    await userEvent.click(
      screen.getByRole("button", { name: en.mlAlgorithmCatalog.searchButton }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      en.mlAlgorithmCatalog.needQuery,
    );
    expect(catalogMocks.search).not.toHaveBeenCalled();

    // the search itself: a deferred answer holds the busy label up
    let releaseSearch!: (view: {
      query: string;
      nHits: number;
      algorithms: AlgorithmCardView[];
    }) => void;
    catalogMocks.search.mockImplementation(
      () =>
        new Promise((resolve) => {
          releaseSearch = resolve;
        }),
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: "Search algorithms" }),
      "visualization",
    );
    await userEvent.click(
      screen.getByRole("button", { name: en.mlAlgorithmCatalog.searchButton }),
    );
    // the request vocabulary stays machine (the typed query verbatim)
    expect(catalogMocks.search).toHaveBeenCalledWith("visualization");
    expect(
      screen.getByRole("button", {
        name: en.mlAlgorithmCatalog.searchingLabel,
      }),
    ).toBeDisabled();

    releaseSearch({ query: "visualization", nHits: 1, algorithms: [TSNE_CARD] });
    // the hit renders machine-side: the entry name, the external
    // status, the visualization-not-classifier prose
    expect(await screen.findByText("t-SNE")).toBeInTheDocument();
    expect(screen.getByText("external")).toBeInTheDocument();
    expect(
      screen.getByText(/a visualization method, never a classifier/),
    ).toBeInTheDocument();

    // the clear drive returns to the category cards
    await userEvent.click(
      screen.getByRole("button", { name: en.mlAlgorithmCatalog.clearButton }),
    );
    expect(screen.queryByText("t-SNE")).not.toBeInTheDocument();
    expect(screen.getByText("DBSCAN")).toBeInTheDocument();

    // under Persian the busy label rides the branch too: the runtime
    // switch re-renders the search chrome before the next click, and
    // the typed query still leaves machine-side verbatim
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    let releasePersian!: (view: {
      query: string;
      nHits: number;
      algorithms: AlgorithmCardView[];
    }) => void;
    catalogMocks.search.mockReset();
    catalogMocks.search.mockImplementation(
      () =>
        new Promise((resolve) => {
          releasePersian = resolve;
        }),
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: fa.mlAlgorithmCatalog.searchInputAria }),
      "mode collapse",
    );
    await userEvent.click(
      screen.getByRole("button", { name: fa.mlAlgorithmCatalog.searchButton }),
    );
    expect(catalogMocks.search).toHaveBeenCalledWith("mode collapse");
    expect(
      screen.getByRole("button", { name: fa.mlAlgorithmCatalog.searchingLabel }),
    ).toBeDisabled();
    releasePersian({ query: "mode collapse", nHits: 1, algorithms: [MDP_CARD] });
    expect(await screen.findByText("MDP")).toBeInTheDocument();
  });

  it("renders Persian from the start: the category drive sends the machine key, the busy label rides the branch", async () => {
    getSettingsStore().update({ language: "fa" });
    let releaseFramework!: (value: typeof FRAMEWORK_ANSWER) => void;
    catalogMocks.catalog.mockImplementation((category?: string) => {
      if (category === "framework") {
        return new Promise((resolve) => {
          releaseFramework = resolve;
        });
      }
      return Promise.resolve(category ? CLUSTERING_ANSWER : ALL_CATALOG);
    });
    render(<AlgorithmCatalogLane />);

    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(
      await screen.findByText("کاتالوگِ الگوریتم‌ها (13 کارت)"),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Algorithm catalog (13 cards)"),
    ).not.toBeInTheDocument();

    // the Persian category chip click sends the MACHINE key (the
    // request vocabulary, never the label)
    await userEvent.click(
      screen.getByRole("button", { name: /چارچوب‌ها \(1\)/ }),
    );
    expect(catalogMocks.catalog).toHaveBeenLastCalledWith("framework");
    // the busy label rides the Persian branch while the answer pends
    expect(
      await screen.findByText(fa.mlAlgorithmCatalog.loadingCategoryLabel),
    ).toBeInTheDocument();
    releaseFramework(FRAMEWORK_ANSWER);
    expect(await screen.findByText("MDP")).toBeInTheDocument();
    expect(
      screen.getByText(/none \(reference entry — ships no engine\)/),
    ).toBeInTheDocument();
    expect(
      screen.getAllByText(fa.mlAlgorithmCatalog.fieldTask).length,
    ).toBe(1);
  });

  it("the catalog-failure banner: the Persian lead with the backend's own error string verbatim", async () => {
    getSettingsStore().update({ language: "fa" });
    catalogMocks.catalog.mockReset();
    catalogMocks.catalog.mockRejectedValue(
      new Error("503: the algorithm registry is rebuilding"),
    );
    render(<AlgorithmCatalogLane />);

    // the banner rides the Persian template with the machine error
    // verbatim (never localized); the clustering drive's own banner
    // carries the same machine string alone
    expect(
      await screen.findByText(
        /کاتالوگ شکست خورد: 503: the algorithm registry is rebuilding/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText("503: the algorithm registry is rebuilding"),
    ).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlAlgorithmCatalog).sort()).toEqual(
      Object.keys(en.mlAlgorithmCatalog).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the JSX entities normalized to the rendered characters)
    expect(en.mlAlgorithmCatalog.titleTemplate).toBe(
      "Algorithm catalog ({0} cards)",
    );
    expect(en.mlAlgorithmCatalog.headerNote).toBe(
      "Every requested algorithm categorised and carded — the seven " +
        "model-card fields plus the engine audit (native / external / " +
        "reference: a reference card ships no engine and says so).",
    );
    expect(en.mlAlgorithmCatalog.searchPlaceholder).toBe(
      "search name, task, engine, limitations — e.g. visualization, mode collapse",
    );
    expect(en.mlAlgorithmCatalog.categoryClustering).toBe(
      "Clustering (unsupervised)",
    );
    expect(en.mlAlgorithmCatalog.needQuery).toBe(
      "the search query must not be empty",
    );
    expect(en.mlAlgorithmCatalog.loadingCategoryLabel).toBe(
      "loading the category…",
    );
    expect(en.mlAlgorithmCatalog.fieldTask).toBe("Task:");
    expect(en.mlAlgorithmCatalog.fieldHyperparameters).toBe("Hyperparameters");

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlAlgorithmCatalog.headerNote).toContain(
      "native / external / reference",
    );
    expect(fa.mlAlgorithmCatalog.searchPlaceholder).toContain("visualization");
    expect(fa.mlAlgorithmCatalog.searchPlaceholder).toContain("mode collapse");
    expect(fa.mlAlgorithmCatalog.titleTemplate).toContain("{0}");
    expect(fa.mlAlgorithmCatalog.catalogFailedTemplate).toContain("{0}");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlAlgorithmCatalog)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
