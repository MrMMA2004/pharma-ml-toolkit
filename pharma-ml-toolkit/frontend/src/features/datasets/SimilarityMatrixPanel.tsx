/**
 * Bounded all-vs-all Tanimoto matrix for a registered Datasets record.
 *
 * Fingerprinting and similarity calculations execute in the Python/RDKit
 * backend. The desktop frontend only renders the validated matrix and the
 * thresholded pair table returned by the scientific engine.
 */
import { useEffect, useState } from "react";

import { PlotlyFigure, type PlotTrace } from "@/components/charts/PlotlyFigure";
import type { StageFigureItem, StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import { Button } from "@/components/ui/button";
import type { DatasetView } from "@/services/datasets/client";
import { chemistryApi, type SimilarityMatrixResult } from "@/services/chemistry/client";

export interface SimilarityMatrixPanelProps {
  readonly selected: DatasetView | null;
  readonly onResult: (result: StageResultPayload | null) => void;
}

function describeError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function stageResultFor(answer: SimilarityMatrixResult): StageResultPayload {
  const rows: Record<string, unknown>[] = [
    {
      section: "matrix summary",
      dataset_id: answer.datasetId,
      smiles_column: answer.smilesColumn,
      n_input_rows: answer.counts.nInputRows,
      n_valid_molecules: answer.counts.nValidMolecules,
      n_invalid_rows: answer.counts.nInvalidRows,
      threshold: answer.settings.threshold,
      n_pairs_above_threshold: answer.counts.nPairs,
      fingerprint: answer.settings.fingerprint,
      n_bits: answer.settings.nBits,
      radius: answer.settings.radius,
      off_diagonal_min: answer.stats.min,
      off_diagonal_mean: answer.stats.mean,
      off_diagonal_max: answer.stats.max,
      engine: answer.engine,
    },
    ...answer.pairs.map((pair) => ({
      section: "similarity pair",
      source_row_a: pair.rowAIndex + 1,
      smiles_a: pair.smilesA,
      source_row_b: pair.rowBIndex + 1,
      smiles_b: pair.smilesB,
      tanimoto_similarity: pair.similarity,
    })),
    ...answer.invalidRows.map((row) => ({
      section: "invalid SMILES row",
      source_row: row.rowIndex + 1,
      input: row.input,
      reason: row.reason,
    })),
  ];
  const axisLabels = answer.sourceRowIndices.map((index) => "Row " + (index + 1));
  const customdata = answer.smiles.map((smilesA, row) =>
    answer.smiles.map((smilesB, column) =>
      (axisLabels[row] ?? "Unknown row") + ": " + smilesA + " → " + (axisLabels[column] ?? "Unknown row") + ": " + smilesB,
    ),
  );
  const figure: StageFigureItem = {
    id: "dataset-tanimoto-similarity-matrix",
    label: "Dataset-wide Tanimoto similarity matrix",
    description: "All pairwise values returned by the RDKit-backed Tanimoto engine. Invalid source rows are listed separately.",
    plotly: {
      data: [{
        type: "heatmap",
        name: "Tanimoto similarity",
        x: axisLabels,
        y: axisLabels,
        z: answer.matrix,
        customdata,
        zmin: 0,
        zmax: 1,
        colorscale: "Blues",
        colorbar: { title: { text: "Tanimoto" } },
        hovertemplate: "%{customdata}<br>Tanimoto: %{z:.4f}<extra></extra>",
      } as PlotTrace],
      layout: {
        title: { text: "All-vs-all molecular Tanimoto similarity" },
        xaxis: { title: { text: "Source dataset row" }, tickangle: -45, automargin: true },
        yaxis: { title: { text: "Source dataset row" }, autorange: "reversed", automargin: true },
        margin: { l: 85, r: 35, t: 55, b: 90 },
        hovermode: "closest",
      },
    },
  };
  return { title: "Dataset-wide molecular similarity", rows, figures: [figure] };
}

export function SimilarityMatrixPanel({ selected, onResult }: SimilarityMatrixPanelProps) {
  const datasetId = selected?.dataset_id ?? null;
  const columns = selected?.columns ?? [];
  const columnsKey = JSON.stringify(columns);
  const sourceRows = selected?.shape[0] ?? 0;
  const [smilesColumn, setSmilesColumn] = useState("");
  const [thresholdText, setThresholdText] = useState("0.7");
  const [fingerprint, setFingerprint] = useState<"morgan" | "rdkit">("morgan");
  const [nBitsText, setNBitsText] = useState("2048");
  const [radiusText, setRadiusText] = useState("2");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SimilarityMatrixResult | null>(null);

  useEffect(() => {
    const availableColumns = JSON.parse(columnsKey) as string[];
    const defaultColumn = availableColumns.find((column) =>
      ["smiles", "canonical_smiles", "canonical smiles", "canonicalsmiles"].includes(column.trim().toLowerCase()),
    );
    setSmilesColumn(defaultColumn ?? "");
    setResult(null);
    setError(null);
    onResult(null);
  }, [datasetId, columnsKey, onResult]);

  const handleRun = async () => {
    if (datasetId === null || smilesColumn === "" || busy) return;
    const threshold = Number(thresholdText);
    const nBits = Number(nBitsText);
    const radius = Number(radiusText);
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) {
      setError("Threshold must be between 0 and 1.");
      return;
    }
    if (!Number.isInteger(nBits) || nBits <= 32 || nBits > 16384) {
      setError("Fingerprint bits must be an integer from 33 to 16,384.");
      return;
    }
    if (fingerprint === "morgan" && (!Number.isInteger(radius) || radius < 0 || radius > 6)) {
      setError("Morgan radius must be an integer from 0 to 6.");
      return;
    }

    setBusy(true);
    setError(null);
    setResult(null);
    onResult(null);
    try {
      const answer = await chemistryApi.similarityMatrix({
        datasetId,
        smilesColumn,
        threshold,
        fingerprint,
        nBits,
        radius: fingerprint === "morgan" ? radius : 2,
      });
      setResult(answer);
      onResult(stageResultFor(answer));
    } catch (caught) {
      setError(describeError(caught));
    } finally {
      setBusy(false);
    }
  };

  const overLimit = sourceRows > 64;
  const unavailable = datasetId === null || sourceRows < 2 || overLimit;
  return (
    <section className="rounded-lg border border-[var(--color-border)] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[var(--color-foreground)]">Molecular Tanimoto similarity matrix</h3>
          <p className="mt-1 max-w-3xl text-xs text-[var(--color-muted-foreground)]">
            Compute the full all-vs-all matrix for the selected registered dataset, inspect thresholded molecular pairs, and retain invalid-row accounting.
          </p>
        </div>
        <span className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">Maximum 64 source rows</span>
      </div>

      {selected === null ? (
        <p className="mt-3 text-xs text-[var(--color-muted-foreground)]">Select a registered dataset to calculate its molecular similarity matrix.</p>
      ) : (
        <>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-xs text-[var(--color-muted-foreground)]">
              SMILES column
              <select aria-label="SMILES column" value={smilesColumn} onChange={(event) => setSmilesColumn(event.target.value)}
                className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]">
                <option value="">Select column…</option>
                {columns.map((column) => <option key={column} value={column}>{column}</option>)}
              </select>
            </label>
            <label className="text-xs text-[var(--color-muted-foreground)]">
              Similarity threshold
              <input aria-label="Similarity threshold" type="number" min={0} max={1} step={0.05} value={thresholdText}
                onChange={(event) => setThresholdText(event.target.value)}
                className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]" />
            </label>
            <label className="text-xs text-[var(--color-muted-foreground)]">
              Fingerprint
              <select aria-label="Fingerprint" value={fingerprint} onChange={(event) => setFingerprint(event.target.value as "morgan" | "rdkit")}
                className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]">
                <option value="morgan">Morgan / ECFP</option>
                <option value="rdkit">RDKit topological</option>
              </select>
            </label>
            <label className="text-xs text-[var(--color-muted-foreground)]">
              Fingerprint bits
              <input aria-label="Fingerprint bits" type="number" min={33} max={16384} step={1} value={nBitsText}
                onChange={(event) => setNBitsText(event.target.value)}
                className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)]" />
            </label>
            <label className="text-xs text-[var(--color-muted-foreground)]">
              Morgan radius
              <input aria-label="Morgan radius" type="number" min={0} max={6} step={1} value={radiusText}
                onChange={(event) => setRadiusText(event.target.value)} disabled={fingerprint !== "morgan"}
                className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm text-[var(--color-foreground)] disabled:opacity-50" />
            </label>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <Button size="sm" onClick={() => void handleRun()} disabled={busy || unavailable || smilesColumn === ""}>
              {busy ? "Computing…" : "Compute similarity matrix"}
            </Button>
            <span className="text-xs text-[var(--color-muted-foreground)]">{sourceRows} source rows · {selected.name}</span>
          </div>
          {overLimit ? (
            <p role="alert" className="mt-2 text-xs text-[var(--color-destructive)]">
              This dataset has {sourceRows} rows; the bounded matrix accepts at most 64. Create a smaller derived dataset first.
            </p>
          ) : null}
          {sourceRows < 2 ? <p role="alert" className="mt-2 text-xs text-[var(--color-destructive)]">At least two source rows are required.</p> : null}
        </>
      )}

      {error !== null ? <p role="alert" className="mt-3 rounded-md border border-[var(--color-destructive)] px-3 py-2 text-xs text-[var(--color-destructive)]">{error}</p> : null}

      {result !== null ? (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              ["Valid molecules", result.counts.nValidMolecules],
              ["Invalid rows", result.counts.nInvalidRows],
              ["Pairs above threshold", result.counts.nPairs],
              ["Off-diagonal mean", result.stats.mean.toFixed(4)],
            ].map(([label, value]) => (
              <span key={String(label)} className="rounded-md bg-[var(--color-muted)] px-2 py-1 text-xs text-[var(--color-muted-foreground)]">{label}: {value}</span>
            ))}
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-[var(--color-foreground)]">Tanimoto heatmap · {result.counts.nValidMolecules} valid molecules</p>
            <PlotlyFigure
              data={[{
                type: "heatmap",
                name: "Tanimoto similarity",
                x: result.sourceRowIndices.map((index) => "Row " + (index + 1)),
                y: result.sourceRowIndices.map((index) => "Row " + (index + 1)),
                z: result.matrix,
                customdata: result.smiles.map((smilesA, row) =>
                  result.smiles.map((smilesB, column) =>
                    "Row " + ((result.sourceRowIndices[row] ?? -1) + 1) + ": " + smilesA +
                    " → Row " + ((result.sourceRowIndices[column] ?? -1) + 1) + ": " + smilesB,
                  ),
                ),
                zmin: 0,
                zmax: 1,
                colorscale: "Blues",
                colorbar: { title: { text: "Tanimoto" } },
                hovertemplate: "%{customdata}<br>Tanimoto: %{z:.4f}<extra></extra>",
              } as PlotTrace]}
              layout={{
                xaxis: { title: { text: "Source dataset row" }, tickangle: -45, automargin: true },
                yaxis: { title: { text: "Source dataset row" }, autorange: "reversed", automargin: true },
                margin: { l: 85, r: 35, t: 20, b: 90 },
                hovermode: "closest",
              }}
              height={440}
              ariaLabel="All-vs-all molecular Tanimoto similarity heatmap"
              emptyHint="No matrix values were returned."
            />
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-[var(--color-foreground)]">Thresholded molecular pairs</p>
            {result.pairs.length === 0 ? (
              <p className="text-xs text-[var(--color-muted-foreground)]">No unordered molecular pairs meet the selected threshold.</p>
            ) : (
              <div className="max-h-72 overflow-auto rounded-md border border-[var(--color-border)]">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      <th className="px-2 py-2 text-left" scope="col">Row A</th>
                      <th className="px-2 py-2 text-left" scope="col">SMILES A</th>
                      <th className="px-2 py-2 text-left" scope="col">Row B</th>
                      <th className="px-2 py-2 text-left" scope="col">SMILES B</th>
                      <th className="px-2 py-2 text-right" scope="col">Tanimoto</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.pairs.map((pair) => (
                      <tr key={pair.rowAIndex + "-" + pair.rowBIndex} className="border-t border-[var(--color-border)]">
                        <td className="px-2 py-1.5">{pair.rowAIndex + 1}</td>
                        <td className="max-w-44 truncate px-2 py-1.5 font-mono" title={pair.smilesA}>{pair.smilesA}</td>
                        <td className="px-2 py-1.5">{pair.rowBIndex + 1}</td>
                        <td className="max-w-44 truncate px-2 py-1.5 font-mono" title={pair.smilesB}>{pair.smilesB}</td>
                        <td className="px-2 py-1.5 text-right tabular-nums">{pair.similarity.toFixed(4)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
          {result.invalidRows.length > 0 ? (
            <div>
              <p className="mb-2 text-xs font-semibold text-[var(--color-foreground)]">Rejected source rows</p>
              <div className="max-h-36 overflow-auto rounded-md border border-[var(--color-border)]">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      <th scope="col" className="px-2 py-1.5 text-left">Source row</th>
                      <th scope="col" className="px-2 py-1.5 text-left">Input</th>
                      <th scope="col" className="px-2 py-1.5 text-left">Reason</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.invalidRows.map((row) => (
                      <tr key={row.rowIndex} className="border-t border-[var(--color-border)]">
                        <td className="px-2 py-1.5">{row.rowIndex + 1}</td>
                        <td className="px-2 py-1.5 font-mono">{row.input || "—"}</td>
                        <td className="px-2 py-1.5">{row.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}
          <p className="text-[11px] text-[var(--color-muted-foreground)]">
            {result.engine} · {result.settings.fingerprint} · {result.settings.nBits} bits · radius {result.settings.radius} · threshold {result.settings.threshold.toFixed(2)}
          </p>
        </div>
      ) : null}
    </section>
  );
}
