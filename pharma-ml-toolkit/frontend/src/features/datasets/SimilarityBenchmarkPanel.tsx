import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import { useJob } from "@/hooks/useJobTracking";
import { jobsApi } from "@/services/jobs/client";
import {
  chemistryApi,
  parseSimilarityBenchmarkResult,
  type SimilarityBenchmarkResult,
} from "@/services/chemistry/client";

const MIN_MOLECULES = 64;
const MAX_MOLECULES = 4096;
const MOLECULE_STEP = 64;

function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", {
    maximumFractionDigits: 3,
  }).format(value);
}

function stageRows(
  result: SimilarityBenchmarkResult,
  estimatedPeakMatrixBytes: number,
): Record<string, unknown>[] {
  return [
    { section: "Tanimoto performance benchmark", metric: "molecules", value: result.nMolecules },
    { section: "Tanimoto performance benchmark", metric: "fingerprint_bits", value: result.nBits },
    { section: "Tanimoto performance benchmark", metric: "fingerprint_density", value: result.density },
    { section: "Tanimoto performance benchmark", metric: "seed", value: result.seed },
    { section: "Tanimoto performance benchmark", metric: "matrix_shape", value: result.matrixShape.join(" × ") },
    { section: "Tanimoto performance benchmark", metric: "matrix_dtype", value: result.matrixDtype },
    { section: "Tanimoto performance benchmark", metric: "total_pairs", value: result.nPairs },
    { section: "Tanimoto performance benchmark", metric: "elapsed_seconds", value: result.elapsedSeconds },
    { section: "Tanimoto performance benchmark", metric: "pairs_per_second", value: result.pairsPerSecond },
    { section: "Tanimoto performance benchmark", metric: "million_pairs_per_second", value: result.millionPairsPerSecond },
    { section: "Tanimoto performance benchmark", metric: "diagonal_all_ones", value: result.diagonalAllOnes },
    { section: "Tanimoto performance benchmark", metric: "diagonal_minimum", value: result.diagonalMinimum },
    { section: "Tanimoto performance benchmark", metric: "diagonal_maximum", value: result.diagonalMaximum },
    { section: "Tanimoto performance benchmark", metric: "off_diagonal_mean", value: result.offDiagonalMean },
    { section: "Tanimoto performance benchmark", metric: "estimated_peak_matrix_bytes", value: estimatedPeakMatrixBytes },
    { section: "Tanimoto performance benchmark", metric: "engine", value: result.engine },
    { section: "Tanimoto performance benchmark", metric: "timing_note", value: result.timingNote },
  ];
}

/**
 * Recreates the legacy Image Lab throughput probe using the production
 * Tanimoto matrix engine. The bounded job returns metrics only: the
 * potentially large similarity matrix is discarded server-side.
 */
export function SimilarityBenchmarkPanel({
  onResult,
}: {
  readonly onResult: (result: StageResultPayload | null) => void;
}) {
  const [moleculeText, setMoleculeText] = useState("1024");
  const moleculeCount = Number(moleculeText);
  const validCount =
    Number.isInteger(moleculeCount) &&
    moleculeCount >= MIN_MOLECULES &&
    moleculeCount <= MAX_MOLECULES &&
    moleculeCount % MOLECULE_STEP === 0;
  const [jobId, setJobId] = useState<string | null>(null);
  const [estimatedPeakMatrixBytes, setEstimatedPeakMatrixBytes] = useState(0);
  const [submitBusy, setSubmitBusy] = useState(false);
  const [result, setResult] = useState<SimilarityBenchmarkResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const relayedJobId = useRef<string | null>(null);
  const { snapshot, cancel } = useJob(jobId);
  const view = snapshot?.view ?? null;
  const active =
    view !== null && !["COMPLETED", "FAILED", "CANCELLED"].includes(view.state);

  useEffect(() => {
    if (
      jobId === null ||
      view?.state !== "COMPLETED" ||
      view.result_ready !== true ||
      relayedJobId.current === jobId
    ) {
      return;
    }
    relayedJobId.current = jobId;
    void jobsApi.result(jobId).then((answer) => {
      const parsed = parseSimilarityBenchmarkResult(answer.result);
      setResult(parsed);
      setError(null);
      onResult({
        title: "Tanimoto performance benchmark",
        rows: stageRows(parsed, estimatedPeakMatrixBytes),
      });
    }).catch((caught: unknown) => {
      setResult(null);
      setError(caught instanceof Error ? caught.message : String(caught));
      onResult(null);
    });
  }, [jobId, view, estimatedPeakMatrixBytes, onResult]);

  const runBenchmark = async (): Promise<void> => {
    if (!validCount) {
      setError("Molecule count must be a multiple of 64 from 64 to 4096.");
      return;
    }
    setSubmitBusy(true);
    setError(null);
    setResult(null);
    setJobId(null);
    relayedJobId.current = null;
    onResult(null);
    try {
      const submission = await chemistryApi.similarityBenchmark({
        nMolecules: moleculeCount,
        seed: 42,
      });
      setEstimatedPeakMatrixBytes(submission.estimatedPeakMatrixBytes);
      setJobId(submission.job.job_id);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSubmitBusy(false);
    }
  };

  const cancelBenchmark = async (): Promise<void> => {
    try {
      await cancel();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  };

  return (
    <Card className="mt-4" data-testid="tanimoto-performance-benchmark">
      <CardHeader>
        <CardTitle className="text-base">Tanimoto performance benchmark</CardTitle>
        <CardDescription>
          Reproducible seeded 2048-bit fingerprints (density 0.15, seed 42) run through
          the production all-vs-all Tanimoto engine. Only timing and matrix-integrity
          metrics are retained; the matrix itself is discarded. At 4096 molecules,
          the output matrix alone is approximately 128 MiB, so the run is scheduled
          with an explicit memory reservation.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-end gap-3">
          <label className="text-xs text-[var(--color-muted-foreground)]">
            Molecules (64–4096, step 64)
            <input
              type="number"
              min={MIN_MOLECULES}
              max={MAX_MOLECULES}
              step={MOLECULE_STEP}
              inputMode="numeric"
              aria-label="Benchmark molecule count"
              aria-invalid={!validCount}
              value={moleculeText}
              onChange={(event) => setMoleculeText(event.target.value)}
              className="mt-1 block w-40 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-sm"
            />
          </label>
          <Button
            size="sm"
            disabled={!validCount || submitBusy || active}
            onClick={() => void runBenchmark()}
          >
            {submitBusy ? "Queueing benchmark…" : "Run Tanimoto benchmark"}
          </Button>
          {active ? (
            <Button size="sm" variant="outline" onClick={() => void cancelBenchmark()}>
              Cancel benchmark
            </Button>
          ) : null}
        </div>
        {!validCount ? (
          <p role="alert" className="text-xs text-[var(--color-destructive)]">
            Molecule count must be a multiple of 64 from 64 to 4096.
          </p>
        ) : null}
        {error !== null ? (
          <p role="alert" className="rounded-md border border-[var(--color-destructive)]/40 px-3 py-2 text-xs text-[var(--color-destructive)]">
            {error}
          </p>
        ) : null}
        {view !== null ? (
          <div className="rounded-md border border-[var(--color-border)] p-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium">{view.state} · {view.stage}</span>
              <span className="tabular-nums">{formatNumber(view.progress)}%</span>
            </div>
            <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--color-muted)]">
              <div
                className="h-full rounded-full bg-[var(--color-primary)]"
                style={{ width: `${Math.max(0, Math.min(100, view.progress))}%` }}
              />
            </div>
            {view.error !== null ? (
              <p className="mt-2 text-[var(--color-destructive)]">{view.error}</p>
            ) : null}
          </div>
        ) : null}
        {estimatedPeakMatrixBytes > 0 ? (
          <p className="text-[11px] text-[var(--color-muted-foreground)]">
            Scheduler memory reservation: {formatNumber(estimatedPeakMatrixBytes / (1024 * 1024))} MiB.
            Cancellation is cooperative while the native NumPy matrix kernel is running.
          </p>
        ) : null}
        {result !== null ? (
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {([
              ["Molecules", formatNumber(result.nMolecules)],
              ["All-vs-all pairs", formatNumber(result.nPairs)],
              ["Wall time", `${formatNumber(result.elapsedSeconds)} s`],
              ["Throughput", result.millionPairsPerSecond === null
                ? "not measured"
                : `${formatNumber(result.millionPairsPerSecond)} M pairs/s`],
              ["Diagonal", result.diagonalAllOnes ? "all 1.0" : "integrity warning"],
              ["Off-diagonal mean", formatNumber(result.offDiagonalMean)],
              ["Matrix", `${result.matrixShape.join(" × ")} · ${result.matrixDtype}`],
              ["Seed / density", `${result.seed} / ${result.density}`],
            ] as const).map(([label, value]) => (
              <div key={label} className="rounded-md bg-[var(--color-muted)]/30 px-3 py-2">
                <p className="text-[10px] text-[var(--color-muted-foreground)]">{label}</p>
                <p className="mt-1 font-mono text-sm text-[var(--color-foreground)]">{value}</p>
              </div>
            ))}
            <p className="sm:col-span-2 lg:col-span-4 text-[11px] text-[var(--color-muted-foreground)]">
              {result.timingNote} Results are also available in the Datasets stage table and its standard download controls.
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
