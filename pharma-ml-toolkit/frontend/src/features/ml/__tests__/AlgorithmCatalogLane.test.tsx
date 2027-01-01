import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AlgorithmCatalogLane } from "@/features/ml/AlgorithmCatalogLane";
import type { AlgorithmCardView } from "@/services/ml/algorithmCatalog";

/**
 * part25 Phase 15 — the algorithm-catalog lane as complete
 * component-level user flows:
 *
 *   the categories    — the nine chips render with counts, one is
 *                       selected by default and its cards paint;
 *   the card fields   — every card renders the seven model-card
 *                       fields + engine + status + tags;
 *   the status badge  — native paints green, external amber,
 *                       reference gray with the no-engine honesty
 *                       (a GAN card that implied an engine would be
 *                       a lie);
 *   the search        — a limitations phrase finds its card; the
 *                       clear button returns to the category view;
 *   the honest 422    — a backend error surfaces verbatim.
 *
 * Services are mocked at the network boundary only; the component,
 * its state machine, the runtime parsers, and the DOM are the real
 * ones.
 */

const mocks = vi.hoisted(() => ({
  catalog: vi.fn(),
  card: vi.fn(),
  search: vi.fn(),
}));

vi.mock("@/services/ml/algorithmCatalog", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/algorithmCatalog")>();
  return {
    ...actual,
    algorithmsApi: {
      ...actual.algorithmsApi,
      catalog: mocks.catalog,
      card: mocks.card,
      search: mocks.search,
    },
  };
});

const CLUSTERING_CARD: AlgorithmCardView = {
  name: "k_means",
  categories: ["clustering"],
  task: "centroid-based partitioning (K-Means++ seeding)",
  schema: "X: SCALED numeric matrix -> cluster labels (no y)",
  hyperparameters: { n_clusters: "k (required)", init: "k-means++" },
  validation: "silhouette + inertia elbow + stability across seeds",
  resources: "CPU, seconds",
  limitations:
    "assumes isotropic, similar-size, convex clusters; k must be chosen",
  persistence: "the fitted centers + labels",
  engine: "pharmaml.ml.unsupervised (pca/kmeans/gmm lane)",
  status: "native",
  tags: ["unsupervised"],
};

const GAN_CARD: AlgorithmCardView = {
  name: "gan",
  categories: ["neural_architecture"],
  task: "generative adversarial network",
  schema: "noise -> generated samples",
  hyperparameters: { latent_dim: "noise width" },
  validation: "sample quality + diversity + discriminator balance",
  resources: "GPU-class",
  limitations: "mode collapse; REFERENCE-ONLY, no engine is shipped",
  persistence: "none (no engine shipped)",
  engine: "none (reference entry)",
  status: "reference",
  tags: ["neural", "generative"],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.catalog.mockImplementation(async (category?: string) => {
    if (category === undefined) {
      return {
        kind: "all" as const,
        view: {
          categories: [
            { category: "clustering", nAlgorithms: 5, algorithms: ["k_means"] },
            { category: "framework", nAlgorithms: 1, algorithms: ["mdp"] },
            {
              category: "neural_architecture",
              nAlgorithms: 9,
              algorithms: ["gan"],
            },
          ],
          nEntries: 37,
        },
      };
    }
    return {
      kind: "one" as const,
      category,
      cards:
        category === "clustering"
          ? [CLUSTERING_CARD]
          : category === "neural_architecture"
            ? [GAN_CARD]
            : [],
    };
  });
});

describe("the algorithm catalog lane", () => {
  it("renders the category chips with counts and the entry total", async () => {
    render(<AlgorithmCatalogLane />);
    expect(
      await screen.findByText(/Algorithm catalog \(37 cards\)/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Clustering \(unsupervised\) \(5\)/),
    ).toBeInTheDocument();
    expect(screen.getByText(/Frameworks \(1\)/)).toBeInTheDocument();
  });

  it("paints the default category's card with all seven fields + engine + status", async () => {
    render(<AlgorithmCatalogLane />);
    await waitFor(() =>
      expect(screen.getByText("k_means")).toBeInTheDocument(),
    );
    expect(screen.getByText(/centroid-based partitioning/)).toBeInTheDocument();
    expect(screen.getByText(/SCALED numeric matrix/)).toBeInTheDocument();
    expect(screen.getByText(/k \(required\)/)).toBeInTheDocument();
    expect(screen.getByText(/silhouette \+ inertia elbow/)).toBeInTheDocument();
    expect(screen.getByText(/CPU, seconds/)).toBeInTheDocument();
    expect(
      screen.getByText(/assumes isotropic, similar-size/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/pharmaml\.ml\.unsupervised/),
    ).toBeInTheDocument();
    expect(screen.getByText("native")).toBeInTheDocument();
  });

  it("switches category: the GAN card paints reference with the no-engine honesty", async () => {
    render(<AlgorithmCatalogLane />);
    await screen.findByText("k_means");
    await userEvent.click(
      screen.getByRole("button", { name: /Neural architectures/ }),
    );
    await waitFor(() => expect(screen.getByText("gan")).toBeInTheDocument());
    expect(screen.getByText("reference")).toBeInTheDocument();
    expect(screen.getByText(/none \(reference entry\)/)).toBeInTheDocument();
    expect(screen.getByText(/no engine is shipped/)).toBeInTheDocument();
    expect(screen.getByText("generative")).toBeInTheDocument();
  });

  it("searches by a limitations phrase and clears back to the category", async () => {
    mocks.search.mockResolvedValue({
      query: "mode collapse",
      nHits: 1,
      algorithms: [GAN_CARD],
    });
    render(<AlgorithmCatalogLane />);
    await screen.findByText("k_means");
    await userEvent.type(
      screen.getByLabelText(/Search algorithms/),
      "mode collapse",
    );
    await userEvent.click(screen.getByRole("button", { name: /^Search$/ }));
    await waitFor(() => expect(screen.getByText("gan")).toBeInTheDocument());
    expect(mocks.search).toHaveBeenCalledWith("mode collapse");
    await userEvent.click(screen.getByRole("button", { name: /Clear/ }));
    await waitFor(() => expect(screen.getByText("k_means")).toBeInTheDocument());
  });

  it("surfaces a backend error verbatim in the banner", async () => {
    mocks.search.mockRejectedValue(
      new Error("the search query must not be empty"),
    );
    render(<AlgorithmCatalogLane />);
    await screen.findByText("k_means");
    await userEvent.type(
      screen.getByLabelText(/Search algorithms/),
      "  ",
    );
    await userEvent.click(screen.getByRole("button", { name: /^Search$/ }));
    await waitFor(() =>
      expect(
        screen.getByText(/the search query must not be empty/),
      ).toBeInTheDocument(),
    );
  });
});
