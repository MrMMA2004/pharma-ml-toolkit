import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { UnsupervisedLearningLane } from "@/features/ml/UnsupervisedLearningLane";
import type { DatasetView } from "@/services/datasets/client";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (r587 — the ML page's Unsupervised Learning ARIA lane,
 * the thirty-rounds aria-label firing) — the clustering card's seven
 * aria-labelled controls ride the live locale through the
 * ``mlUnsupervised`` branch: the method select (``clusteringMethodAria``),
 * the k-means k input (``kmeansKAria``), the GMM components/covariance/
 * criterion trio (``gmmComponentsAria``, ``gmmCovarianceTypeAria``,
 * ``gmmCriterionAria``), the hierarchical linkage select
 * (``hierarchicalLinkageAria``), and the PCA sibling's components input
 * (``pcaComponentsAria``).
 *
 * The English values are byte-identical to the lane's pre-flight aria
 * literals; every VALUE stays machine — the method/covariance/criterion/
 * linkage option tokens, the numeric inputs' fallback placeholders
 * ("auto" — the route's own auto word, the contamination request
 * literally carries it; "scan"/"sweep" — the route's own policy words,
 * the answer's own scan table), and the request vocabulary (the blank k
 * riding null). The machine tokens (k-means, GMM, PCA) stay Latin inside
 * the Persian aria prose.
 *
 * Services are mocked at the network boundary only; the component and
 * its DOM are the real ones (the component binds the dictionary itself,
 * so the standalone render IS the page's lane).
 */

const unsupervisedMocks = vi.hoisted(() => ({
  cluster: vi.fn(),
  anomaly: vi.fn(),
  pca: vi.fn(),
  methods: vi.fn(),
}));

vi.mock("@/services/ml/unsupervised", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/services/ml/unsupervised")>();
  return {
    ...actual,
    unsupervisedApi: {
      ...actual.unsupervisedApi,
      cluster: unsupervisedMocks.cluster,
      anomaly: unsupervisedMocks.anomaly,
      pca: unsupervisedMocks.pca,
      methods: unsupervisedMocks.methods,
    },
    reinforceApi: actual.reinforceApi,
  };
});

const DATASET: DatasetView = {
  dataset_id: "ds-aria", name: "blobs.csv", shape: [163, 2],
  columns: ["x", "y"], feature_names: ["x", "y"],
} as unknown as DatasetView;

beforeEach(() => {
  vi.clearAllMocks();
  unsupervisedMocks.cluster.mockReset();
  unsupervisedMocks.anomaly.mockReset();
  unsupervisedMocks.pca.mockReset();
  window.localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  getSettingsStore().reset();
  window.localStorage.clear();
});

describe("the ML Unsupervised Learning ARIA lane under the live locale (r587)", () => {
  it("renders the seven aria names from the dictionary with the machine knobs standing", async () => {
    unsupervisedMocks.cluster.mockResolvedValue({ job: { job_id: "job-aria" } });
    render(<UnsupervisedLearningLane selected={DATASET} />);

    // the two always-mounted controls: the method select and the PCA
    // components input carry their accessible names from the branch
    // (the pre-flight aria literals, byte-identical)
    expect(
      screen.getByLabelText(en.mlUnsupervised.clusteringMethodAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlUnsupervised.pcaComponentsAria),
    ).toBeInTheDocument();

    // the fallback placeholders stay MACHINE (the route's own auto/
    // scan/sweep vocabulary — never localized): eps, PCA components and
    // contamination all show the auto word at the dbscan default
    expect(screen.getAllByPlaceholderText("auto").length).toBe(3);

    // the k-means method arms the k input with its aria and the scan
    // placeholder; the fit click sends the blank k as null (the engine's
    // own silhouette scan rides the answer's scan table)
    await userEvent.selectOptions(
      screen.getByLabelText(en.mlUnsupervised.clusteringMethodAria),
      "kmeans",
    );
    expect(
      screen.getByLabelText(en.mlUnsupervised.kmeansKAria),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText("scan")).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: en.mlUnsupervised.fitButton }),
    );
    await waitFor(() => {
      expect(unsupervisedMocks.cluster).toHaveBeenCalledTimes(1);
    });
    expect(unsupervisedMocks.cluster.mock.calls[0]?.[0]).toMatchObject({
      dataset_id: "ds-aria",
      method: "kmeans",
      k: null,
      mode: "sync",
    });

    // the GMM method arms the components input with the sweep placeholder
    // plus the covariance and criterion selects; their option VALUES stay
    // the request vocabulary verbatim
    await userEvent.selectOptions(
      screen.getByLabelText(en.mlUnsupervised.clusteringMethodAria),
      "gmm",
    );
    expect(
      screen.getByLabelText(en.mlUnsupervised.gmmComponentsAria),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText("sweep")).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlUnsupervised.gmmCovarianceTypeAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(en.mlUnsupervised.gmmCriterionAria),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "full" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "bic" })).toBeInTheDocument();

    // the hierarchical method arms the linkage select; the ward/single/
    // complete/average option tokens stay machine
    await userEvent.selectOptions(
      screen.getByLabelText(en.mlUnsupervised.clusteringMethodAria),
      "hierarchical",
    );
    expect(
      screen.getByLabelText(en.mlUnsupervised.hierarchicalLinkageAria),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "ward" })).toBeInTheDocument();

    // the method select's own option names stay machine (the canonical
    // algorithm vocabulary — never localized)
    for (const name of [
      "DBSCAN",
      "Mean Shift",
      "Spectral",
      "k-means",
      "Gaussian Mixture",
      "Hierarchical",
    ]) {
      expect(screen.getByRole("option", { name })).toBeInTheDocument();
    }
  });

  it("switches to Persian at runtime: the seven aria names follow, the machine vocabulary survives", async () => {
    unsupervisedMocks.cluster.mockResolvedValue({ job: { job_id: "job-aria" } });
    render(<UnsupervisedLearningLane selected={DATASET} />);

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the two always-mounted controls carry their Persian aria names
    // (the GMM/PCA machine tokens Latin inside the Persian prose)
    expect(
      screen.getByLabelText(fa.mlUnsupervised.clusteringMethodAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlUnsupervised.pcaComponentsAria),
    ).toBeInTheDocument();
    expect(
      screen.queryByLabelText(en.mlUnsupervised.clusteringMethodAria),
    ).not.toBeInTheDocument();

    // the method select's option names stay machine (Latin) under Persian
    expect(screen.getByRole("option", { name: "DBSCAN" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "k-means" })).toBeInTheDocument();

    // the placeholders stay the route's own machine vocabulary under the
    // Persian locale (never localized)
    expect(screen.getAllByPlaceholderText("auto").length).toBe(3);

    // the conditional controls: each method's aria follows the Persian
    // branch, with the machine option VALUES standing
    await userEvent.selectOptions(
      screen.getByLabelText(fa.mlUnsupervised.clusteringMethodAria),
      "kmeans",
    );
    expect(
      screen.getByLabelText(fa.mlUnsupervised.kmeansKAria),
    ).toBeInTheDocument();
    expect(screen.getByPlaceholderText("scan")).toBeInTheDocument();

    await userEvent.selectOptions(
      screen.getByLabelText(fa.mlUnsupervised.clusteringMethodAria),
      "gmm",
    );
    expect(
      screen.getByLabelText(fa.mlUnsupervised.gmmComponentsAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlUnsupervised.gmmCovarianceTypeAria),
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText(fa.mlUnsupervised.gmmCriterionAria),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "full" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "aic" })).toBeInTheDocument();
    expect(screen.getByPlaceholderText("sweep")).toBeInTheDocument();

    await userEvent.selectOptions(
      screen.getByLabelText(fa.mlUnsupervised.clusteringMethodAria),
      "hierarchical",
    );
    expect(
      screen.getByLabelText(fa.mlUnsupervised.hierarchicalLinkageAria),
    ).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "ward" })).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlUnsupervised).sort()).toEqual(
      Object.keys(en.mlUnsupervised).sort(),
    );

    // the English frozen anchors (the pre-flight aria literals verbatim)
    for (const [key, literal] of Object.entries({
      clusteringMethodAria: "the clustering method",
      kmeansKAria: "the k-means k",
      gmmComponentsAria: "the GMM components",
      gmmCovarianceTypeAria: "the GMM covariance type",
      gmmCriterionAria: "the GMM criterion",
      hierarchicalLinkageAria: "the hierarchical linkage",
      pcaComponentsAria: "the PCA components",
    })) {
      expect((en.mlUnsupervised as Record<string, string>)[key]).toBe(literal);
    }

    // the machine tokens stay Latin inside the Persian aria prose
    expect(fa.mlUnsupervised.kmeansKAria).toContain("k-means");
    expect(fa.mlUnsupervised.gmmComponentsAria).toContain("GMM");
    expect(fa.mlUnsupervised.gmmCovarianceTypeAria).toContain("GMM");
    expect(fa.mlUnsupervised.gmmCriterionAria).toContain("GMM");
    expect(fa.mlUnsupervised.pcaComponentsAria).toContain("PCA");

    // the Persian branch is real Persian (every value carries
    // Arabic-script characters)
    for (const [key, value] of Object.entries(fa.mlUnsupervised)) {
      expect(
        /[\u0600-\u06FF]/.test(value),
        `the ${key} value is not real Persian`,
      ).toBe(true);
    }
  });
});
