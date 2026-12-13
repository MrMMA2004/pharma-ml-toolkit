import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { UnsupervisedLearningLane } from "@/features/ml/UnsupervisedLearningLane";
import type { DatasetView } from "@/services/datasets/client";
import {
  type AnomalyResultView,
  type ClusterResultView,
  type PcaResultView,
} from "@/services/ml/unsupervised";
import { en, fa } from "@/services/i18n";
import { getSettingsStore } from "@/services/settings/store";

/**
 * part27 Phase 6 (flight 46 — the ML page-body's Unsupervised Learning
 * lane, the thirty-rounds firing continuing) — the lane rides the live
 * locale through the new ``mlUnsupervised`` branch (the FeatureChips
 * precedent: the component itself binds the dictionary, so the
 * standalone render IS the page's lane): the cards' titles with their
 * policy notes, the control labels' prose halves, the buttons with
 * their busy labels, the gating pointers, the report lines' chrome
 * templates, and the table headers localize. Every VALUE stays machine
 * (the host's own summaries and honesty notes verbatim; the canonical
 * algorithm names; the request vocabulary). The machine tokens stay
 * Latin inside the Persian prose. Services are mocked at the network
 * boundary only; the component and its DOM are the real ones.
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

// the DBSCAN/PCA/anomaly round-trip fixtures carry exactly the fields
// the rendered branches read (the ML-4-only fields stay off the answer)
const DATASET: DatasetView = {
  dataset_id: "ds-test", name: "blobs.csv", shape: [163, 2],
  columns: ["x", "y"], feature_names: ["x", "y"],
} as unknown as DatasetView;

const CLUSTER_RESULT = {
  method: "dbscan", dataset_id: "ds-test", n_samples: 163,
  diagnostics: {
    n_clusters: 2, silhouette: 0.951, davies_bouldin: 0.069,
    calinski_harabasz: 21100, noise_count: 3, noise_ratio: 0.018,
    cluster_sizes: { "0": 80, "1": 80, noise: 3 },
  },
  labels: { n: 163, preview: [0, 0, 1], unique: [-1, 0, 1] },
  summary: "DBSCAN -- eps=1 (manual), min_samples=4, 163 rows",
  eps: 1.0, eps_source: "manual", min_samples: 4,
  bandwidth: null, bandwidth_source: null, n_modes: null,
} as unknown as ClusterResultView;

const PCA_RESULT = {
  n_components: 2, explained_variance_ratio: [0.71, 0.29],
  cumulative_variance: [0.71, 1.0], column_names: ["x", "y"],
  loadings_preview: [
    { "": "x", PC1: 0.707, PC2: -0.707 },
    { "": "y", PC1: 0.707, PC2: 0.707 },
  ],
  summary: "PCA(2 components over 2 features, 160 rows, scaled=True)",
  honesty_note:
    "the components are the axes of maximum retained variance, not causal directions",
} as unknown as PcaResultView;

const ANOMALY_RESULT = {
  contamination: "0.03", outlier_positions: [1, 2, 0, 82],
  summary: "IsolationForest -- 200 trees, seed=42, contamination=0.03",
  honesty_note:
    "anomaly labels are contamination-threshold verdicts, not ground truth",
  feature_report: [
    { feature: "w", inlier_mean: 0.1, outlier_mean: 18.1, shift_sigma: 2.57 },
    { feature: "x", inlier_mean: -0.2, outlier_mean: -20.2, shift_sigma: -2.9 },
  ],
} as unknown as AnomalyResultView;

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

describe("the ML Unsupervised Learning lane under the live locale (phase 6 flight 46)", () => {
  it("renders the lane chrome from the dictionary with the machine rows standing", async () => {
    unsupervisedMocks.cluster.mockResolvedValue({ result: CLUSTER_RESULT });
    render(<UnsupervisedLearningLane selected={DATASET} />);

    // the header + clustering cards ride the branch (English = verbatim)
    expect(screen.getByText(en.mlUnsupervised.title)).toBeInTheDocument();
    expect(screen.getByText(en.mlUnsupervised.headerNote)).toBeInTheDocument();
    expect(screen.getByText(en.mlUnsupervised.clusteringTitle)).toBeInTheDocument();
    expect(screen.getByText(en.mlUnsupervised.clusteringNote)).toBeInTheDocument();
    expect(screen.getByText(en.mlUnsupervised.epsLabel)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: en.mlUnsupervised.fitButton }),
    ).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: en.mlUnsupervised.fitButton }),
    );
    expect(
      await screen.findByText(/DBSCAN -- eps=1 \(manual\), min_samples=4, 163 rows/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/labels: n=163, distinct clusters 2, noise present/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        /diagnostics — silhouette 0\.951 · Davies–Bouldin 0\.069 · Calinski–Harabasz 21100\.0 · noise 3 \(1\.8%\)/,
      ),
    ).toBeInTheDocument();
    // the canonical algorithm names stay machine on the method select
    expect(screen.getByRole("option", { name: "DBSCAN" })).toBeInTheDocument();
  });

  it("switches to Persian at runtime: the chrome follows, the tokens and the machine rows survive", async () => {
    unsupervisedMocks.cluster.mockResolvedValue({ result: CLUSTER_RESULT });
    render(<UnsupervisedLearningLane selected={DATASET} />);
    await userEvent.click(
      screen.getByRole("button", { name: en.mlUnsupervised.fitButton }),
    );
    expect(
      await screen.findByText(/diagnostics — silhouette 0\.951/),
    ).toBeInTheDocument();

    // the runtime switch (the live-locale contract)
    getSettingsStore().update({ language: "fa" });
    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
      expect(document.documentElement.dir).toBe("rtl");
    });

    // the chrome follows the Persian branch
    expect(screen.getByText(fa.mlUnsupervised.clusteringTitle)).toBeInTheDocument();
    expect(
      screen.queryByText(en.mlUnsupervised.clusteringTitle),
    ).not.toBeInTheDocument();

    // the report-line templates re-render Persian with the metric tokens
    // staying Latin; the machine rows survive (the host's own summary,
    // the measured eps line, the canonical option names)
    expect(
      screen.getByText(/تشخیص‌ها — silhouette 0\.951 · Davies–Bouldin 0\.069/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/خوشه‌هایِ متمایز 2، نویز موجود است/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/DBSCAN -- eps=1 \(manual\), min_samples=4, 163 rows/),
    ).toBeInTheDocument();
    expect(screen.getByText(/eps 1\.0000 \(manual, min_samples 4\)/)).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "DBSCAN" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: fa.mlUnsupervised.fitButton }),
    ).toBeInTheDocument();
  });

  it("the gating pointers and the job template ride the branch; the request vocabulary stays machine", async () => {
    // no dataset: the English gating pointer fires, no request leaves
    const gated = render(<UnsupervisedLearningLane selected={null} />);
    await userEvent.click(
      screen.getByRole("button", { name: en.mlUnsupervised.fitButton }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      en.mlUnsupervised.needDatasetCluster,
    );
    expect(unsupervisedMocks.cluster).not.toHaveBeenCalled();
    gated.unmount();

    // the job-mode answer rides the template with the machine job id
    unsupervisedMocks.cluster.mockReset()
      .mockResolvedValue({ job: { job_id: "job-unsup-9" } });
    const jobbed = render(<UnsupervisedLearningLane selected={DATASET} />);
    await userEvent.click(
      screen.getByRole("button", { name: en.mlUnsupervised.fitButton }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "submitted as job job-unsup-9",
    );
    jobbed.unmount();

    // under Persian: the gating pointer rides the branch on the re-click,
    // and the request vocabulary the route receives stays machine
    getSettingsStore().update({ language: "fa" });
    const persian = render(<UnsupervisedLearningLane selected={null} />);
    await userEvent.click(
      screen.getByRole("button", { name: fa.mlUnsupervised.fitButton }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(/اول یک مجموعه‌داده/);
    persian.unmount();

    unsupervisedMocks.cluster.mockReset()
      .mockResolvedValue({ result: CLUSTER_RESULT });
    render(<UnsupervisedLearningLane selected={DATASET} />);
    await userEvent.click(
      screen.getByRole("button", { name: fa.mlUnsupervised.fitButton }),
    );
    await waitFor(() => {
      expect(unsupervisedMocks.cluster).toHaveBeenCalledTimes(1);
    });
    expect(unsupervisedMocks.cluster.mock.calls[0]?.[0]).toMatchObject({
      dataset_id: "ds-test",
      method: "dbscan",
      min_samples: 5,
      mode: "sync",
    });
  });

  it("renders the PCA sibling and the anomaly lane in Persian from the start with the machine rows standing", async () => {
    getSettingsStore().update({ language: "fa" });
    unsupervisedMocks.pca.mockResolvedValue({ result: PCA_RESULT });
    unsupervisedMocks.anomaly.mockResolvedValue({ result: ANOMALY_RESULT });
    render(<UnsupervisedLearningLane selected={DATASET} />);

    await waitFor(() => {
      expect(document.documentElement.lang).toBe("fa-IR");
    });
    expect(screen.getByText(fa.mlUnsupervised.anomalyTitle)).toBeInTheDocument();
    expect(screen.getByText(fa.mlUnsupervised.clusteringTitle)).toBeInTheDocument();
    expect(screen.queryByText(en.mlUnsupervised.title)).not.toBeInTheDocument();
    // the canonical algorithm names stay machine (Latin) under Persian
    expect(screen.getByRole("option", { name: "DBSCAN" })).toBeInTheDocument();

    // the PCA round trip: the ladder's headers ride the Persian branch
    // and the host's own summary + honesty note stay machine
    await userEvent.click(
      screen.getByRole("button", { name: fa.mlUnsupervised.pcaButton }),
    );
    for (const header of [
      fa.mlUnsupervised.headerComponent,
      fa.mlUnsupervised.headerExplainedVariance,
      fa.mlUnsupervised.headerCumulative,
    ]) {
      expect(screen.getByRole("columnheader", { name: header })).toBeInTheDocument();
    }
    expect(
      await screen.findByText(/PCA\(2 components over 2 features, 160 rows/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/the components are the axes of maximum retained variance/),
    ).toBeInTheDocument();

    // the anomaly round trip: the flagged-rows line rides the Persian
    // template with the machine positions standing; the feature
    // report's headers ride the branch and the honesty note stays
    // machine (the host's own report, rendered verbatim)
    await userEvent.click(
      screen.getByRole("button", { name: fa.mlUnsupervised.detectButton }),
    );
    expect(await screen.findByText(/ردیف‌هایِ پرچم‌شده/)).toBeInTheDocument();
    expect(screen.getByText(/1, 2, 0, 82/)).toBeInTheDocument();
    for (const header of [
      fa.mlUnsupervised.headerInlierMean,
      fa.mlUnsupervised.headerOutlierMean,
      fa.mlUnsupervised.headerShift,
    ]) {
      expect(screen.getByRole("columnheader", { name: header })).toBeInTheDocument();
    }
    expect(
      screen.getByText(/anomaly labels are contamination-threshold verdicts/),
    ).toBeInTheDocument();
  });

  it("the data guards: the identical key inventory, the English frozen anchors, the Persian real, the tokens Latin", () => {
    // the identical key inventory (a missing or extra key is a red test)
    expect(Object.keys(fa.mlUnsupervised).sort()).toEqual(
      Object.keys(en.mlUnsupervised).sort(),
    );

    // the English frozen anchors (the pre-flight literals verbatim —
    // the normalized entities: the JSX &apos; renders the apostrophe)
    expect(en.mlUnsupervised.title).toBe(
      "Unsupervised Learning (part18 §4.3 + §4.5)",
    );
    expect(en.mlUnsupervised.jobSubmittedTemplate).toBe(
      "submitted as job {0} — watch the Job Center; sync mode re-runs inline",
    );
    expect(en.mlUnsupervised.diagnosticsTemplate).toBe(
      "diagnostics — silhouette {0} · Davies–Bouldin {1} · Calinski–Harabasz {2} · noise {3} ({4})",
    );

    // the machine tokens stay Latin inside the Persian prose
    expect(fa.mlUnsupervised.title).toContain("part18 §4.3 + §4.5");
    expect(fa.mlUnsupervised.diagnosticsTemplate).toContain("Davies–Bouldin");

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
