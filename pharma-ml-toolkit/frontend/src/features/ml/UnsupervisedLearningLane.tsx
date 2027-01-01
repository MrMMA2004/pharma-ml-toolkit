/**
 * The part18 frontend lanes: the Unsupervised Learning section
 * (DBSCAN / mean-shift / spectral clustering + Isolation Forest
 * anomaly detection over the REAL backend) and the clearly-labelled
 * EXPERIMENTAL Reinforcement Learning section (Q-learning / SARSA /
 * compact DQN / REINFORCE / actor-critic over the deterministic
 * grid world).
 *
 * Every control is wired to a real operation through
 * `services/ml/unsupervised.ts` (the generated-contract clients); every
 * result renders the parsed payload (diagnostics with honest nulls,
 * noise ratios, the anomaly honesty note, the RL experimental label,
 * reward curves and policies).  Nothing here renders fabricated
 * numbers: degenerate backend answers surface as their own states.
 */

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, FlaskConical, Radar, Sparkles } from "lucide-react";

import { Button } from "@/components/ui/button";
import { FigureFamilyLane } from "@/components/charts/FigureFamilyLane";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { DatasetView } from "@/services/datasets/client";
import {
  type AnomalyResultView,
  type ClusterResultView,
  type PcaResultView,
  type ReinforceRunView,
  reinforceApi,
  unsupervisedApi,
} from "@/services/ml/unsupervised";
import { fmtN, useTranslation } from "@/services/i18n";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";

const SELECT_CLASS =
  "w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm";
const INPUT_CLASS =
  "w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm";

function describeError(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  return String(error);
}

function fmtNumber(value: number | null, digits = 3): string {
  if (value === null || !Number.isFinite(value)) {
    return "n/a";
  }
  return value.toFixed(digits);
}

function fmtPercent(value: number | null): string {
  if (value === null || !Number.isFinite(value)) {
    return "n/a";
  }
  return `${(value * 100).toFixed(1)}%`;
}

// ---------------------------------------------------------------------------
// the Unsupervised Learning lane (part18 §4.3 + §4.5 + ML-4)
// ---------------------------------------------------------------------------
type ClusterMethod =
  | "dbscan"
  | "meanshift"
  | "spectral"
  | "kmeans"
  | "gmm"
  | "hierarchical";

export function UnsupervisedLearningLane({
  selected,
  onResult,
}: {
  selected: DatasetView | null;
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  const [method, setMethod] = useState<ClusterMethod>("dbscan");
  const [epsText, setEpsText] = useState("");
  const [minSamples, setMinSamples] = useState(5);
  const [bandwidthText, setBandwidthText] = useState("");
  const [nClustersText, setNClustersText] = useState("3");
  const [affinity, setAffinity] = useState<"rbf" | "nearest_neighbors">("rbf");
  // ML-4: the new methods' own controls
  const [kText, setKText] = useState("");
  const [gmmComponentsText, setGmmComponentsText] = useState("");
  const [covarianceType, setCovarianceType] = useState<
    "full" | "tied" | "diag" | "spherical"
  >("full");
  const [criterion, setCriterion] = useState<"bic" | "aic">("bic");
  const [linkage, setLinkage] = useState<
    "ward" | "single" | "complete" | "average"
  >("ward");
  const [contamination, setContamination] = useState("auto");
  const [clusterResult, setClusterResult] = useState<ClusterResultView | null>(null);
  const [anomalyResult, setAnomalyResult] = useState<AnomalyResultView | null>(null);
  const [clusterError, setClusterError] = useState<string | null>(null);
  const [anomalyError, setAnomalyError] = useState<string | null>(null);
  const [clusterBusy, setClusterBusy] = useState(false);
  const [anomalyBusy, setAnomalyBusy] = useState(false);
  // ML-4: the PCA sibling lane's own state
  const [pcaComponentsText, setPcaComponentsText] = useState("");
  const [pcaScale, setPcaScale] = useState(true);
  const [pcaResult, setPcaResult] = useState<PcaResultView | null>(null);
  const [pcaError, setPcaError] = useState<string | null>(null);
  const [pcaBusy, setPcaBusy] = useState(false);

  useEffect(() => {
    if (onResult === undefined) return;
    const rows: Record<string, unknown>[] = [];
    if (clusterResult !== null) {
      rows.push({
        kind: "cluster_summary",
        method: clusterResult.method,
        n_samples: clusterResult.labels.n,
        n_clusters: clusterResult.labels.unique.filter((v) => v >= 0).length,
        has_noise: clusterResult.labels.unique.includes(-1),
        silhouette: clusterResult.diagnostics.silhouette,
        davies_bouldin: clusterResult.diagnostics.davies_bouldin,
        calinski_harabasz: clusterResult.diagnostics.calinski_harabasz,
        noise_count: clusterResult.diagnostics.noise_count,
        noise_ratio: clusterResult.diagnostics.noise_ratio,
        summary: clusterResult.summary,
      });
    }
    if (anomalyResult !== null) {
      rows.push({
        kind: "anomaly_summary",
        method: anomalyResult.method,
        dataset_id: anomalyResult.dataset_id,
        n_samples: anomalyResult.n_samples,
        n_features: anomalyResult.n_features,
        n_outliers: anomalyResult.n_outliers,
        anomaly_fraction: anomalyResult.anomaly_fraction,
        score_threshold: anomalyResult.score_threshold,
        summary: anomalyResult.summary,
      });
      anomalyResult.scores_preview.forEach((score, index) => {
        rows.push({ kind: "anomaly_score", index, score });
      });
    }
    if (pcaResult !== null) {
      pcaResult.explained_variance_ratio.forEach((ratio, index) => {
        rows.push({
          kind: "pca_component",
          component: index + 1,
          explained_variance_ratio: ratio,
          cumulative_variance: pcaResult.cumulative_variance[index] ?? null,
          total_variance_explained: pcaResult.total_variance_explained,
        });
      });
    }
    if (rows.length === 0) {
      onResult(null);
      return;
    }
    onResult({ title: "Unsupervised learning result", rows });
  }, [clusterResult, anomalyResult, pcaResult, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  // (part27 Phase 6, flight 46 — the thirty-rounds firing continuing) the
  // ML page-body's Unsupervised Learning lane rides the live locale through
  // the ``mlUnsupervised`` branch (the FeatureChips precedent — the
  // component itself binds the dictionary, so the MLPage mount at the
  // ``unsupervised-learning`` stage needs no change): the card headers with
  // their policy notes, the prose halves of the control labels, the buttons
  // with their busy labels, the gating pointers, the report lines' chrome
  // templates, and the table headers localize; the metric vocabulary (eps,
  // inertia, silhouette, aic/bic, PC1…), the method/covariance/linkage
  // option tokens, and every measured VALUE stay machine verbatim (the
  // host's own summaries and honesty notes render as-is, never localized).
  const { t } = useTranslation();
  const unsupervisedStrings = t.mlUnsupervised;

  const datasetId = selected?.dataset_id ?? null;

  const runCluster = useCallback(async () => {
    if (!datasetId) {
      setClusterError(unsupervisedStrings.needDatasetCluster);
      return;
    }
    setClusterBusy(true);
    setClusterError(null);
    setClusterResult(null);
    const body: Record<string, unknown> = {
      dataset_id: datasetId,
      method,
      mode: "sync",
    };
    if (method === "dbscan") {
      const eps = Number.parseFloat(epsText);
      body["eps"] = Number.isFinite(eps) && epsText.trim() !== "" ? eps : null;
      body["min_samples"] = minSamples;
    } else if (method === "meanshift") {
      const bandwidth = Number.parseFloat(bandwidthText);
      body["bandwidth"] =
        Number.isFinite(bandwidth) && bandwidthText.trim() !== "" ? bandwidth : null;
    } else if (method === "spectral") {
      const nClusters = Number.parseInt(nClustersText, 10);
      if (!Number.isFinite(nClusters) || nClusters < 2) {
        setClusterError(unsupervisedStrings.needExplicitNClusters);
        setClusterBusy(false);
        return;
      }
      body["n_clusters"] = nClusters;
      body["affinity"] = affinity;
    } else if (method === "kmeans") {
      // blank k = the engine's own silhouette scan (the honest default,
      // the sweep rides the response's scan table)
      const k = Number.parseInt(kText, 10);
      body["k"] = Number.isFinite(k) && kText.trim() !== "" ? k : null;
    } else if (method === "gmm") {
      const nComponents = Number.parseInt(gmmComponentsText, 10);
      body["n_components"] =
        Number.isFinite(nComponents) && gmmComponentsText.trim() !== ""
          ? nComponents
          : null;
      body["covariance_type"] = covarianceType;
      body["criterion"] = criterion;
    } else {
      // hierarchical: blank n_clusters rides the engine's own default
      // (3); the linkage select mirrors the engine's own vocabulary
      const nClusters = Number.parseInt(nClustersText, 10);
      body["n_clusters"] =
        Number.isFinite(nClusters) && nClustersText.trim() !== "" ? nClusters : null;
      body["linkage"] = linkage;
    }
    try {
      const answer = await unsupervisedApi.cluster(body);
      if (answer.job) {
        setClusterError(
          fmtN(unsupervisedStrings.jobSubmittedTemplate, [answer.job.job_id]),
        );
      } else if (answer.result) {
        setClusterResult(answer.result);
      }
    } catch (error) {
      setClusterError(describeError(error));
    } finally {
      setClusterBusy(false);
    }
  }, [
    datasetId,
    method,
    epsText,
    minSamples,
    bandwidthText,
    nClustersText,
    affinity,
    kText,
    gmmComponentsText,
    covarianceType,
    criterion,
    linkage,
  ]);

  const runAnomaly = useCallback(async () => {
    if (!datasetId) {
      setAnomalyError(unsupervisedStrings.needDatasetAnomaly);
      return;
    }
    setAnomalyBusy(true);
    setAnomalyError(null);
    setAnomalyResult(null);
    try {
      const answer = await unsupervisedApi.anomaly({
        dataset_id: datasetId,
        contamination:
          contamination.trim() === "" || contamination.trim() === "auto"
            ? "auto"
            : Number.parseFloat(contamination),
        mode: "sync",
      });
      if (answer.job) {
        setAnomalyError(
          fmtN(unsupervisedStrings.jobSubmittedTemplate, [answer.job.job_id]),
        );
      } else if (answer.result) {
        setAnomalyResult(answer.result);
      }
    } catch (error) {
      setAnomalyError(describeError(error));
    } finally {
      setAnomalyBusy(false);
    }
  }, [datasetId, contamination]);

  // ML-4: the PCA sibling — blank n_components rides the engine's
  // own cap (min(10, n_samples, n_features)); the answer carries the
  // explained-variance ladder + the loadings preview
  const runPca = useCallback(async () => {
    if (!datasetId) {
      setPcaError(unsupervisedStrings.needDatasetPca);
      return;
    }
    setPcaBusy(true);
    setPcaError(null);
    setPcaResult(null);
    const nComponents = Number.parseInt(pcaComponentsText, 10);
    const body: Record<string, unknown> = {
      dataset_id: datasetId,
      n_components:
        Number.isFinite(nComponents) && pcaComponentsText.trim() !== ""
          ? nComponents
          : null,
      scale: pcaScale,
      mode: "sync",
    };
    try {
      const answer = await unsupervisedApi.pca(body);
      if (answer.job) {
        setPcaError(
          fmtN(unsupervisedStrings.jobSubmittedTemplate, [answer.job.job_id]),
        );
      } else if (answer.result) {
        setPcaResult(answer.result);
      }
    } catch (error) {
      setPcaError(describeError(error));
    } finally {
      setPcaBusy(false);
    }
  }, [datasetId, pcaComponentsText, pcaScale]);

  return (
    <section className="mt-8 space-y-6" aria-labelledby="unsupervised-lane">
      <Card id="unsupervised-lane-header">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Radar aria-hidden className="h-4 w-4" />
            {unsupervisedStrings.title}
          </CardTitle>
          <CardDescription>
            {unsupervisedStrings.headerNote}
          </CardDescription>
        </CardHeader>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{unsupervisedStrings.clusteringTitle}</CardTitle>
          <CardDescription>
            {unsupervisedStrings.clusteringNote}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">
              <span className="mb-1 block font-medium text-[var(--color-foreground)]">{unsupervisedStrings.methodLabel}</span>
              <select
                aria-label={unsupervisedStrings.clusteringMethodAria}
                value={method}
                onChange={(event) => setMethod(event.target.value as ClusterMethod)}
                className={SELECT_CLASS}
              >
                <option value="dbscan">DBSCAN</option>
                <option value="meanshift">Mean Shift</option>
                <option value="spectral">Spectral</option>
                <option value="kmeans">k-means</option>
                <option value="gmm">Gaussian Mixture</option>
                <option value="hierarchical">Hierarchical</option>
              </select>
            </label>
            {method === "dbscan" ? (
              <>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                    {unsupervisedStrings.epsLabel}
                  </span>
                  <input
                    value={epsText}
                    onChange={(event) => setEpsText(event.target.value)}
                    placeholder="auto"
                    className={INPUT_CLASS}
                    inputMode="decimal"
                  />
                </label>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-[var(--color-foreground)]">min_samples</span>
                  <input
                    value={minSamples}
                    onChange={(event) =>
                      setMinSamples(Number.parseInt(event.target.value, 10) || 1)
                    }
                    className={INPUT_CLASS}
                    inputMode="numeric"
                  />
                </label>
              </>
            ) : method === "meanshift" ? (
              <label className="text-sm">
                <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                  {unsupervisedStrings.bandwidthLabel}
                </span>
                <input
                  value={bandwidthText}
                  onChange={(event) => setBandwidthText(event.target.value)}
                  placeholder="auto"
                  className={INPUT_CLASS}
                  inputMode="decimal"
                />
              </label>
            ) : method === "kmeans" ? (
              <label className="text-sm">
                <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                  {unsupervisedStrings.kLabel}
                </span>
                <input
                  aria-label={unsupervisedStrings.kmeansKAria}
                  value={kText}
                  onChange={(event) => setKText(event.target.value)}
                  placeholder="scan"
                  className={INPUT_CLASS}
                  inputMode="numeric"
                />
              </label>
            ) : method === "gmm" ? (
              <>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                    {unsupervisedStrings.componentsLabel}
                  </span>
                  <input
                    aria-label={unsupervisedStrings.gmmComponentsAria}
                    value={gmmComponentsText}
                    onChange={(event) => setGmmComponentsText(event.target.value)}
                    placeholder="sweep"
                    className={INPUT_CLASS}
                    inputMode="numeric"
                  />
                </label>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-[var(--color-foreground)]">covariance</span>
                  <select
                    aria-label={unsupervisedStrings.gmmCovarianceTypeAria}
                    value={covarianceType}
                    onChange={(event) =>
                      setCovarianceType(
                        event.target.value as "full" | "tied" | "diag" | "spherical",
                      )
                    }
                    className={SELECT_CLASS}
                  >
                    <option value="full">full</option>
                    <option value="tied">tied</option>
                    <option value="diag">diag</option>
                    <option value="spherical">spherical</option>
                  </select>
                </label>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-[var(--color-foreground)]">criterion</span>
                  <select
                    aria-label={unsupervisedStrings.gmmCriterionAria}
                    value={criterion}
                    onChange={(event) => setCriterion(event.target.value as "bic" | "aic")}
                    className={SELECT_CLASS}
                  >
                    <option value="bic">bic</option>
                    <option value="aic">aic</option>
                  </select>
                </label>
              </>
            ) : method === "hierarchical" ? (
              <>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                    {unsupervisedStrings.hierarchicalKLabel}
                  </span>
                  <input
                    value={nClustersText}
                    onChange={(event) => setNClustersText(event.target.value)}
                    className={INPUT_CLASS}
                    inputMode="numeric"
                  />
                </label>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-[var(--color-foreground)]">linkage</span>
                  <select
                    aria-label={unsupervisedStrings.hierarchicalLinkageAria}
                    value={linkage}
                    onChange={(event) =>
                      setLinkage(
                        event.target.value as "ward" | "single" | "complete" | "average",
                      )
                    }
                    className={SELECT_CLASS}
                  >
                    <option value="ward">ward</option>
                    <option value="single">single</option>
                    <option value="complete">complete</option>
                    <option value="average">average</option>
                  </select>
                </label>
              </>
            ) : (
              <>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                    n_clusters
                  </span>
                  <input
                    value={nClustersText}
                    onChange={(event) => setNClustersText(event.target.value)}
                    className={INPUT_CLASS}
                    inputMode="numeric"
                  />
                </label>
                <label className="text-sm">
                  <span className="mb-1 block font-medium text-[var(--color-foreground)]">Affinity</span>
                  <select
                    value={affinity}
                    onChange={(event) =>
                      setAffinity(event.target.value as "rbf" | "nearest_neighbors")
                    }
                    className={SELECT_CLASS}
                  >
                    <option value="rbf">rbf</option>
                    <option value="nearest_neighbors">nearest_neighbors</option>
                  </select>
                </label>
              </>
            )}
            <Button onClick={() => void runCluster()} disabled={clusterBusy}>
              {clusterBusy ? unsupervisedStrings.fittingLabel : unsupervisedStrings.fitButton}
            </Button>
          </div>
          {clusterError && (
            <p className="text-sm text-[var(--color-destructive)]" role="alert">{clusterError}</p>
          )}
          {clusterResult && (
            <div className="space-y-2 rounded-md border border-[var(--color-border)] p-4 text-sm">
              <p className="font-mono text-xs leading-relaxed whitespace-pre-wrap">
                {clusterResult.summary}
              </p>
              <ul className="list-disc pl-5 text-xs text-[var(--color-muted-foreground)]">
                <li>
                  eps {fmtNumber(clusterResult.eps, 4)} ({clusterResult.eps_source ?? "—"}
                  {clusterResult.min_samples !== null
                    ? `, min_samples ${clusterResult.min_samples}`
                    : ""}
                  )
                </li>
                <li>
                  bandwidth {fmtNumber(clusterResult.bandwidth, 4)} (
                  {clusterResult.bandwidth_source ?? "—"}
                  {clusterResult.n_modes !== null
                    ? fmtN(unsupervisedStrings.modesSuffixTemplate, [
                        String(clusterResult.n_modes),
                      ])
                    : ""}
                  )
                </li>
                <li>
                  {fmtN(unsupervisedStrings.labelsLineTemplate, [
                    String(clusterResult.labels.n),
                    String(
                      clusterResult.labels.unique.filter((v) => v >= 0).length,
                    ),
                  ])}
                  {clusterResult.labels.unique.includes(-1)
                    ? unsupervisedStrings.noisePresentSuffix
                    : ""}
                </li>
              </ul>
              <p className="text-xs text-[var(--color-muted-foreground)]">
                {fmtN(unsupervisedStrings.diagnosticsTemplate, [
                  fmtNumber(clusterResult.diagnostics.silhouette),
                  fmtNumber(clusterResult.diagnostics.davies_bouldin),
                  fmtNumber(clusterResult.diagnostics.calinski_harabasz, 1),
                  String(clusterResult.diagnostics.noise_count),
                  fmtPercent(clusterResult.diagnostics.noise_ratio),
                ])}
              </p>
              {clusterResult.method === "kmeans" ? (
                <div className="space-y-1">
                  <p className="text-xs">
                    k {clusterResult.k} ({clusterResult.k_source}) · inertia{" "}
                    {fmtNumber(clusterResult.inertia)} · silhouette{" "}
                    {fmtNumber(clusterResult.kmeans_silhouette)}
                  </p>
                  {clusterResult.scan.length > 0 ? (
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-[var(--color-muted-foreground)]">
                          <th className="text-left font-medium">k</th>
                          <th className="text-right font-medium">inertia</th>
                          <th className="text-right font-medium">silhouette</th>
                        </tr>
                      </thead>
                      <tbody>
                        {clusterResult.scan.map((row) => (
                          <tr
                            key={row.k}
                            className={
                              row.k === clusterResult.k
                                ? "border-t border-[var(--color-border)] font-medium"
                                : "border-t border-[var(--color-border)]"
                            }
                          >
                            <td className="py-1 text-left">{row.k}</td>
                            <td className="py-1 text-right">{fmtNumber(row.inertia)}</td>
                            <td className="py-1 text-right">{fmtNumber(row.silhouette)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : null}
                </div>
              ) : null}
              {clusterResult.method === "gmm" ? (
                <div className="space-y-1">
                  <p className="text-xs">
                    {clusterResult.n_components} components ({clusterResult.chosen_by} ·{" "}
                    {clusterResult.covariance_type}) · log-likelihood{" "}
                    {fmtNumber(clusterResult.log_likelihood)} ·{" "}
                    {clusterResult.converged
                      ? unsupervisedStrings.emConverged
                      : unsupervisedStrings.emNotConverged}
                  </p>
                  {clusterResult.weights !== null ? (
                    <p className="text-xs text-[var(--color-muted-foreground)]">
                      {fmtN(unsupervisedStrings.mixingWeightsTemplate, [
                        Object.entries(clusterResult.weights)
                          .map(([name, weight]) => `${name} ${fmtNumber(weight, 2)}`)
                          .join(" · "),
                      ])}
                    </p>
                  ) : null}
                  {clusterResult.bic_table.length > 0 ? (
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-[var(--color-muted-foreground)]">
                          <th className="text-left font-medium">components</th>
                          <th className="text-right font-medium">aic</th>
                          <th className="text-right font-medium">bic</th>
                        </tr>
                      </thead>
                      <tbody>
                        {clusterResult.bic_table.map((row) => (
                          <tr
                            key={row.n_components}
                            className={
                              row.n_components === clusterResult.n_components
                                ? "border-t border-[var(--color-border)] font-medium"
                                : "border-t border-[var(--color-border)]"
                            }
                          >
                            <td className="py-1 text-left">{row.n_components}</td>
                            <td className="py-1 text-right">{fmtNumber(row.aic, 1)}</td>
                            <td className="py-1 text-right">{fmtNumber(row.bic, 1)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  ) : null}
                </div>
              ) : null}
              {clusterResult.method === "hierarchical" ? (
                <p className="text-xs">
                  k {clusterResult.k} ({clusterResult.k_source}) · linkage{" "}
                  {clusterResult.linkage} · inertia {fmtNumber(clusterResult.inertia)} ·{" "}
                  {fmtN(unsupervisedStrings.mergeHeightsTemplate, [
                    clusterResult.merge_heights
                      .map((height) => fmtNumber(height, 2))
                      .join(", "),
                  ])}
                </p>
              ) : null}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{unsupervisedStrings.pcaTitle}</CardTitle>
          <CardDescription>
            {unsupervisedStrings.pcaNote}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">
              <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                {unsupervisedStrings.nComponentsLabel}
              </span>
              <input
                aria-label={unsupervisedStrings.pcaComponentsAria}
                value={pcaComponentsText}
                onChange={(event) => setPcaComponentsText(event.target.value)}
                placeholder="auto"
                className={INPUT_CLASS}
                inputMode="numeric"
              />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={pcaScale}
                onChange={(event) => setPcaScale(event.target.checked)}
                className="h-4 w-4"
              />
              <span className="text-[var(--color-foreground)]">{unsupervisedStrings.standardiseLabel}</span>
            </label>
            <Button onClick={() => void runPca()} disabled={pcaBusy}>
              {pcaBusy ? unsupervisedStrings.reducingLabel : unsupervisedStrings.pcaButton}
            </Button>
          </div>
          {pcaError && (
            <p className="text-sm text-[var(--color-destructive)]" role="alert">{pcaError}</p>
          )}
          {pcaResult && (
            <div className="space-y-2 rounded-md border border-[var(--color-border)] p-4 text-sm">
              <p className="font-mono text-xs leading-relaxed whitespace-pre-wrap">
                {pcaResult.summary}
              </p>
              <table className="w-full text-xs">
                <thead>
                  <tr className="text-[var(--color-muted-foreground)]">
                    <th className="text-left font-medium">{unsupervisedStrings.headerComponent}</th>
                    <th className="text-right font-medium">{unsupervisedStrings.headerExplainedVariance}</th>
                    <th className="text-right font-medium">{unsupervisedStrings.headerCumulative}</th>
                  </tr>
                </thead>
                <tbody>
                  {pcaResult.explained_variance_ratio.map((ratio, index) => (
                    <tr key={index} className="border-t border-[var(--color-border)]">
                      <td className="py-1 text-left">PC{index + 1}</td>
                      <td className="py-1 text-right">{fmtPercent(ratio)}</td>
                      <td className="py-1 text-right">
                        {fmtPercent(pcaResult.cumulative_variance[index] ?? null)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {pcaResult.loadings_preview.length > 0 ? (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-[var(--color-muted-foreground)]">
                      <th className="text-left font-medium">{unsupervisedStrings.headerFeature}</th>
                      {pcaResult.column_names.slice(0, 6).map((_, index) => (
                        <th key={index} className="text-right font-medium">
                          PC{index + 1}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {pcaResult.loadings_preview.slice(0, 12).map((row, index) => (
                      <tr key={index} className="border-t border-[var(--color-border)]">
                        <td className="py-1 text-left">{String(row[""] ?? row["index"] ?? index)}</td>
                        {Array.from({ length: Math.min(6, pcaResult.n_components) }).map(
                          (_, column) => (
                            <td key={column} className="py-1 text-right">
                              {fmtNumber(
                                typeof row[`PC${column + 1}`] === "number"
                                  ? (row[`PC${column + 1}`] as number)
                                  : null,
                              )}
                            </td>
                          ),
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : null}
              <p className="text-xs text-[var(--color-muted-foreground)]">
                {pcaResult.honesty_note}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{unsupervisedStrings.anomalyTitle}</CardTitle>
          <CardDescription>
            {unsupervisedStrings.anomalyNote}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">
              <span className="mb-1 block font-medium text-[var(--color-foreground)]">
                {unsupervisedStrings.contaminationLabel}
              </span>
              <input
                value={contamination}
                onChange={(event) => setContamination(event.target.value)}
                placeholder="auto"
                className={INPUT_CLASS}
                inputMode="decimal"
              />
            </label>
            <Button onClick={() => void runAnomaly()} disabled={anomalyBusy}>
              {anomalyBusy ? unsupervisedStrings.fittingLabel : unsupervisedStrings.detectButton}
            </Button>
          </div>
          {anomalyError && (
            <p className="text-sm text-[var(--color-destructive)]" role="alert">{anomalyError}</p>
          )}
          {anomalyResult && (
            <div className="space-y-2 rounded-md border border-[var(--color-border)] p-4 text-sm">
              <p className="font-mono text-xs leading-relaxed whitespace-pre-wrap">
                {anomalyResult.summary}
              </p>
              {anomalyResult.outlier_positions.length > 0 && (
                <p className="text-xs">
                  {fmtN(unsupervisedStrings.flaggedRowsTemplate, [
                    anomalyResult.outlier_positions.slice(0, 12).join(", "),
                  ])}
                  {anomalyResult.outlier_positions.length > 12 ? ", …" : ""}
                </p>
              )}
              {anomalyResult.feature_report.length > 0 && (
                <table className="w-full text-xs">
                  <thead>
                    <tr className="text-[var(--color-muted-foreground)]">
                      <th className="text-left font-medium">{unsupervisedStrings.headerFeature}</th>
                      <th className="text-right font-medium">{unsupervisedStrings.headerInlierMean}</th>
                      <th className="text-right font-medium">{unsupervisedStrings.headerOutlierMean}</th>
                      <th className="text-right font-medium">{unsupervisedStrings.headerShift}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {anomalyResult.feature_report.map((row) => (
                      <tr key={row.feature} className="border-t border-[var(--color-border)]">
                        <td className="py-1 text-left">{row.feature}</td>
                        <td className="py-1 text-right">{fmtNumber(row.inlier_mean, 2)}</td>
                        <td className="py-1 text-right">{fmtNumber(row.outlier_mean, 2)}</td>
                        <td className="py-1 text-right">{fmtNumber(row.shift_sigma, 2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <p className="flex items-start gap-2 text-xs text-[var(--color-muted-foreground)]">
                <AlertTriangle aria-hidden className="mt-0.5 h-3 w-3 shrink-0" />
                {anomalyResult.honesty_note}
              </p>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Diagnostic charts</CardTitle>
          <CardDescription>
            POST /api/v1/unsupervised/figure over the selected dataset — PCA explained variance, k-means elbow/silhouette, GMM AIC/BIC, KDE density, manifold embedding, and hexbin density, each exported as a figure artifact.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <FigureFamilyLane
            title={t.figureFamilyLane.lanes.unsupervisedDiagnostics.title}
            families={[
              { id: "pca-variance", label: "PCA explained variance" },
              { id: "kmeans-diagnostics", label: "k-means diagnostics" },
              { id: "gmm-selection", label: "GMM AIC/BIC selection" },
              { id: "kde-density", label: "KDE density" },
              { id: "manifold-embedding", label: "Manifold embedding (MDS)" },
              { id: "hexbin-density", label: "Hexbin density (first two features)" },
            ]}
            onRender={async (family) => {
              if (selected === null) {
                throw new Error(unsupervisedStrings.needDatasetCluster);
              }
              const body: Record<string, unknown> = {
                dataset_id: selected.dataset_id,
                family,
              };
              if (family === "kmeans-diagnostics") {
                const k = Number.parseInt(kText, 10);
                if (Number.isFinite(k)) body.k = k;
              }
              if (family === "gmm-selection") {
                const n = Number.parseInt(gmmComponentsText, 10);
                if (Number.isFinite(n)) body.n_components = n;
                body.covariance_type = covarianceType;
                body.criterion = criterion;
                body.tree_policy = undefined;
              }
              const response = await unsupervisedApi.figure(body);
              return response.artifact;
            }}
          />
        </CardContent>
      </Card>
    </section>
  );
}

// ---------------------------------------------------------------------------
// the EXPERIMENTAL Reinforcement Learning lane (part18 §6)
// ---------------------------------------------------------------------------
type RlMethod = "q_learning" | "sarsa" | "dqn" | "reinforce" | "actor_critic";

export function ReinforceLane({
  onResult,
}: {
  onResult?: (payload: StageResultPayload | null) => void;
}) {
  const [method, setMethod] = useState<RlMethod>("q_learning");
  const [episodes, setEpisodes] = useState(150);
  const [seed, setSeed] = useState(42);
  const [runResult, setRunResult] = useState<ReinforceRunView | null>(null);
  const [rlError, setRlError] = useState<string | null>(null);
  const [rlBusy, setRlBusy] = useState(false);

  useEffect(() => {
    if (onResult === undefined) return;
    if (runResult === null) {
      onResult(null);
      return;
    }
    const rows: Record<string, unknown>[] = [
      {
        kind: "run_summary",
        method: runResult.method,
        env: runResult.env,
        success_rate: runResult.success_rate,
        episodes: runResult.reward_curve.episodes,
        first_20_mean: runResult.reward_curve.first_20_mean,
        last_20_mean: runResult.reward_curve.last_20_mean,
        max: runResult.reward_curve.max,
        min: runResult.reward_curve.min,
        convergence_episode: runResult.convergence_episode,
        experimental: runResult.experimental,
        notes: runResult.notes.join("; "),
      },
      ...Object.entries(runResult.policy).map(([state, value]) => ({
        kind: "policy",
        state,
        value,
      })),
      ...runResult.value_table_preview.map((value, index) => ({
        kind: "value_table",
        index,
        value,
      })),
    ];
    onResult({ title: "Reinforcement learning result", rows });
  }, [runResult, onResult]);
  useEffect(() => () => onResult?.(null), [onResult]);

  // (part27 Phase 6, flight 46 — the thirty-rounds firing continuing) the
  // ML page-body's Reinforcement Learning lane rides the live locale through
  // the ``mlReinforcement`` branch (the FeatureChips precedent — the
  // component itself binds the dictionary, so the MLPage mount at the
  // ``reinforcement-learning`` stage needs no change): the header with its
  // honesty note, the agent select's prose parentheticals, the episodes/seed
  // labels, the Train button with its busy label, and the result lines'
  // chrome templates localize; the algorithm names (Q-Learning, SARSA, DQN,
  // REINFORCE, Actor-Critic), the env string, the machine notes, and every
  // measured VALUE stay machine verbatim.
  const { t } = useTranslation();
  const reinforceStrings = t.mlReinforcement;

  const runTraining = useCallback(async () => {
    setRlBusy(true);
    setRlError(null);
    setRunResult(null);
    try {
      const answer = await reinforceApi.train({
        method,
        rows: 4,
        cols: 5,
        episodes,
        seed,
        mode: "sync",
      });
      if (answer.job) {
        setRlError(
          fmtN(reinforceStrings.jobSubmittedTemplate, [answer.job.job_id]),
        );
      } else if (answer.result) {
        setRunResult(answer.result);
      }
    } catch (error) {
      setRlError(describeError(error));
    } finally {
      setRlBusy(false);
    }
  }, [method, episodes, seed]);

  return (
    <section className="mt-8" aria-labelledby="reinforce-lane">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Sparkles aria-hidden className="h-4 w-4" />
            {reinforceStrings.title}
          </CardTitle>
          <CardDescription>
            {reinforceStrings.headerNote}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-sm">
              <span className="mb-1 block font-medium text-[var(--color-foreground)]">{reinforceStrings.agentLabel}</span>
              <select
                value={method}
                onChange={(event) => setMethod(event.target.value as RlMethod)}
                className={SELECT_CLASS}
              >
                <option value="q_learning">{reinforceStrings.agentOptionQLearning}</option>
                <option value="sarsa">{reinforceStrings.agentOptionSarsa}</option>
                <option value="dqn">{reinforceStrings.agentOptionDqn}</option>
                <option value="reinforce">{reinforceStrings.agentOptionReinforce}</option>
                <option value="actor_critic">{reinforceStrings.agentOptionActorCritic}</option>
              </select>
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium text-[var(--color-foreground)]">{reinforceStrings.episodesLabel}</span>
              <input
                value={episodes}
                onChange={(event) =>
                  setEpisodes(Number.parseInt(event.target.value, 10) || 50)
                }
                className={INPUT_CLASS}
                inputMode="numeric"
              />
            </label>
            <label className="text-sm">
              <span className="mb-1 block font-medium text-[var(--color-foreground)]">{reinforceStrings.seedLabel}</span>
              <input
                value={seed}
                onChange={(event) =>
                  setSeed(Number.parseInt(event.target.value, 10) || 42)
                }
                className={INPUT_CLASS}
                inputMode="numeric"
              />
            </label>
            <Button onClick={() => void runTraining()} disabled={rlBusy}>
              {rlBusy ? reinforceStrings.trainingLabel : reinforceStrings.trainButton}
            </Button>
          </div>
          {rlError && (
            <p className="text-sm text-[var(--color-destructive)]" role="alert">{rlError}</p>
          )}
          {runResult && (
            <div className="space-y-2 rounded-md border border-[var(--color-border)] p-4 text-sm">
              <p className="flex items-center gap-2 text-xs font-medium text-[var(--color-foreground)]">
                <FlaskConical aria-hidden className="h-3 w-3" />
                {fmtN(reinforceStrings.experimentalResultTemplate, [
                  runResult.method,
                  runResult.env,
                ])}
              </p>
              <p className="text-xs">
                {fmtN(reinforceStrings.successRateTemplate, [
                  fmtPercent(runResult.success_rate),
                  runResult.convergence_episode === null
                    ? reinforceStrings.neverSettled
                    : String(runResult.convergence_episode),
                ])}
              </p>
              <p className="text-xs">
                {fmtN(reinforceStrings.rewardCurveTemplate, [
                  String(runResult.reward_curve.episodes),
                  fmtNumber(runResult.reward_curve.first_20_mean),
                  fmtNumber(runResult.reward_curve.last_20_mean),
                  fmtNumber(runResult.reward_curve.max),
                ])}
              </p>
              <p className="text-xs text-[var(--color-muted-foreground)]">
                {fmtN(reinforceStrings.policyTemplate, [
                  String(Object.keys(runResult.policy).length),
                  Array.from(new Set(Object.values(runResult.policy))).join("/"),
                ])}
              </p>
              {runResult.notes.length > 0 && (
                <p className="text-xs text-[var(--color-muted-foreground)]">
                  {runResult.notes.join("; ")}
                </p>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </section>
  );
}
