/**
 * part35 Phase 4 — the similarity-scan panel in the Datasets Clean
 * stage.
 *
 * One lane over the existing `pharmaml.chem.similarity` engine:
 * `POST /api/v1/chemistry/similarity/scan` scans query SMILES against
 * one dataset's SMILES column with Tanimoto similarity. The direct
 * scan and the chunked campaign are the engine's two entry points.
 * The engine requires RDKit on the backend; its typed refusal is shown
 * verbatim in the alert, never as an empty success table.
 *
 * The component keeps only form state and the last answer; every
 * scientific value comes from the backend response.
 */

import { useEffect, useState } from "react";

import type { StageFigureItem, StageResultPayload } from "@/components/workflow/StageVisualizationDownload";
import type { PlotTrace } from "@/components/charts/PlotlyFigure";

import { Button } from "@/components/ui/button";
import { downloadJson } from "@/services/downloadJson";
import { ApiError } from "@/services/api/client";
import {
  chemistryApi,
  type SimilarityScanResult,
} from "@/services/chemistry/client";
import { fmt3, useTranslation } from "@/services/i18n";

export interface SimilarityPanelProps {
  /** Live dataset id (the Clean stage's selected record). */
  readonly datasetId: string;
  /** The dataset's column names (the target SMILES selector). */
  readonly columns: readonly string[];
  /** Publishes this producer result to the shared Clean-stage result block. */
  readonly onResult?: (result: StageResultPayload | null) => void;
}

function describeError(error: unknown): string {
  if (error instanceof ApiError) {
    const detail =
      typeof error.detail === "object" && error.detail !== null
        ? JSON.stringify(error.detail)
        : String(error.detail);
    return `API ${error.status}: ${detail}`;
  }
  return error instanceof Error ? error.message : String(error);
}

function Cell({ value }: { readonly value: unknown }) {
  if (value === null || value === undefined) return <>—</>;
  if (typeof value === "number") {
    return <>{Number.isInteger(value) ? String(value) : value.toFixed(3)}</>;
  }
  return <>{String(value)}</>;
}

function parseQuerySmiles(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
}

const STAGE_RESULT_ROW_LIMIT = 2000;
const TOP_FIGURE_PAIR_LIMIT = 25;

function stageResultFor(answer: SimilarityScanResult): StageResultPayload {
  const visiblePairs = answer.pairs.slice(0, STAGE_RESULT_ROW_LIMIT);
  const rows: Record<string, unknown>[] = [
    {
      section: "similarity scan",
      mode: answer.mode,
      target_kind: answer.targetKind,
      dataset_id: answer.datasetId,
      smiles_column: answer.smilesColumn,
      fingerprint: answer.settings.fingerprint,
      n_bits: answer.settings.nBits,
      radius: answer.settings.radius,
      threshold: answer.settings.threshold,
      total_pairs: answer.counts.nPairs,
      displayed_pairs: visiblePairs.length,
      result_rows_capped: answer.pairs.length > visiblePairs.length,
    },
    ...visiblePairs.map((pair) => ({
      section: "similarity pair",
      reference_index: pair.referenceIndex,
      reference_smiles: pair.reference,
      target_index: pair.targetIndex,
      target_smiles: pair.target,
      tanimoto_similarity: pair.similarity,
    })),
  ];
  const topPairs = answer.pairs.slice(0, TOP_FIGURE_PAIR_LIMIT);
  const figure: StageFigureItem | null = topPairs.length === 0 ? null : {
    id: "similarity-scan-top-pairs",
    label: `Top ${topPairs.length} Tanimoto matches`,
    description: `Top ${topPairs.length} matches returned by the backend, sorted by descending Tanimoto similarity. Values are not recomputed in the frontend.`,
    plotly: {
      data: [{
        type: "bar",
        orientation: "h",
        name: "Tanimoto similarity",
        x: topPairs.map((pair) => pair.similarity),
        y: topPairs.map((pair) => `Ref ${pair.referenceIndex + 1} → target ${pair.targetIndex + 1}`),
        customdata: topPairs.map((pair) => [pair.reference, pair.target]),
        hovertemplate: "Reference: %{customdata[0]}<br>Target: %{customdata[1]}<br>Tanimoto: %{x:.4f}<extra></extra>",
        marker: { color: "var(--chart-1)" },
      } as PlotTrace],
      layout: {
        title: { text: "Top Tanimoto similarity matches" },
        xaxis: { title: { text: "Tanimoto similarity" }, range: [0, 1] },
        yaxis: { title: { text: "Molecular pair" }, autorange: "reversed" },
        margin: { l: 170, r: 25, t: 45, b: 55 },
      },
    },
  };
  return {
    title: "Molecular similarity scan",
    rows,
    ...(figure === null ? {} : { figures: [figure] }),
  };
}

export function SimilarityPanel({ datasetId, columns, onResult }: SimilarityPanelProps) {
  const { t } = useTranslation();
  const s = t.datasetsSimilarity;
  const [query, setQuery] = useState("");
  const [smilesColumn, setSmilesColumn] = useState("");
  const [threshold, setThreshold] = useState("0.9");
  const [fingerprint, setFingerprint] = useState<"rdkit" | "morgan">("rdkit");
  const [nBits, setNBits] = useState("2048");
  const [radius, setRadius] = useState("2");
  const [mode, setMode] = useState<"scan" | "campaign">("scan");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<SimilarityScanResult | null>(null);

  const referenceSmiles = parseQuerySmiles(query);
  const disabled =
    busy || smilesColumn === "" || referenceSmiles.length === 0;

  useEffect(() => {
    setResult(null);
    setError(null);
    onResult?.(null);
    // Dataset identity owns the scan result; the parent passes React's stable setter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [datasetId]);

  async function handleRun(): Promise<void> {
    setBusy(true);
    setError(null);
    setResult(null);
    onResult?.(null);
    const thresholdNumber = Number(threshold);
    const nBitsNumber = Number(nBits);
    const radiusNumber = Number(radius);
    try {
      const answer = await chemistryApi.similarityScan({
        referenceSmiles,
        targetDatasetId: datasetId,
        targetSmilesColumn: smilesColumn,
        threshold: Number.isFinite(thresholdNumber)
          ? Math.min(1, Math.max(0, thresholdNumber))
          : 0.9,
        fingerprint,
        nBits: Number.isFinite(nBitsNumber)
          ? Math.min(16384, Math.max(64, Math.trunc(nBitsNumber)))
          : 2048,
        radius: Number.isFinite(radiusNumber)
          ? Math.min(6, Math.max(0, Math.trunc(radiusNumber)))
          : 2,
        mode,
      });
      setResult(answer);
      onResult?.(stageResultFor(answer));
    } catch (caught: unknown) {
      setError(describeError(caught));
      setResult(null);
      onResult?.(null);
    } finally {
      setBusy(false);
    }
  }

  if (columns.length === 0) {
    return (
      <p className="text-sm text-[var(--color-muted-foreground)]">
        {s.needColumns}
      </p>
    );
  }

  return (
    <section
      aria-label={s.title}
      className="rounded-lg border border-[var(--color-border)] p-4"
    >
      <h3 className="text-sm font-medium text-[var(--color-foreground)]">
        {s.title}
      </h3>
      <p className="mt-1 text-[11px] leading-snug text-[var(--color-muted-foreground)]">
        {s.methodNote}
      </p>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.queryLabel}
          <textarea
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder={s.queryPlaceholder}
            rows={3}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
          />
        </label>
        <div className="grid gap-3">
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {s.smilesColumnLabel}
            <select
              value={smilesColumn}
              onChange={(event) => setSmilesColumn(event.target.value)}
              className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
            >
              <option value="">{s.selectColumnOption}</option>
              {columns.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs text-[var(--color-muted-foreground)]">
              {s.fingerprintLabel}
              <select
                value={fingerprint}
                onChange={(event) =>
                  setFingerprint(event.target.value as "rdkit" | "morgan")
                }
                className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
              >
                <option value="rdkit">{s.fingerprintRdkitOption}</option>
                <option value="morgan">{s.fingerprintMorganOption}</option>
              </select>
            </label>
            <label className="text-xs text-[var(--color-muted-foreground)]">
              {s.modeLabel}
              <select
                value={mode}
                onChange={(event) =>
                  setMode(event.target.value as "scan" | "campaign")
                }
                className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
              >
                <option value="scan">{s.modeScanOption}</option>
                <option value="campaign">{s.modeCampaignOption}</option>
              </select>
            </label>
          </div>
        </div>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-4">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.thresholdLabel}
          <input
            type="number"
            step="0.05"
            min="0"
            max="1"
            value={threshold}
            onChange={(event) => setThreshold(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.nBitsLabel}
          <input
            type="number"
            step="128"
            min="64"
            max="16384"
            value={nBits}
            onChange={(event) => setNBits(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.radiusLabel}
          <input
            type="number"
            step="1"
            min="0"
            max="6"
            value={radius}
            onChange={(event) => setRadius(event.target.value)}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          />
        </label>
        <div className="flex flex-wrap items-end gap-3">
          <Button
            size="sm"
            disabled={disabled}
            onClick={() => void handleRun()}
          >
            {busy ? s.runningLabel : s.runButton}
          </Button>
        </div>
      </div>

      <p className="mt-2 max-w-2xl text-[11px] leading-snug text-[var(--color-muted-foreground)]">
        {s.rdkitNote}
      </p>

      {error !== null ? (
        <p role="alert" className="mt-2 text-xs text-[var(--color-destructive)]">
          {error}
        </p>
      ) : null}

      {result !== null ? (
        <div className="mt-3 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/40 p-3">
          <p className="text-xs text-[var(--color-muted-foreground)]" role="status">
            {fmt3(
              s.summaryTemplate,
              String(result.counts.nPairs),
              String(result.counts.nReference),
              String(result.counts.nTarget),
            )}
          </p>
          <p className="mt-2 text-xs font-medium text-[var(--color-foreground)]">
            {s.pairsTitle}
          </p>
          {result.pairs.length === 0 ? (
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {s.noRows}
            </p>
          ) : (
            <div className="mt-1 overflow-hidden rounded-md border border-[var(--color-border)]">
              <div className="max-h-48 overflow-auto">
                <table className="w-full border-collapse text-[11px]">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.referenceColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.targetColumn}
                      </th>
                      <th scope="col" className="px-2 py-1 text-left font-semibold">
                        {s.similarityColumn}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.pairs.slice(0, 25).map((row, index) => (
                      <tr
                        key={`${row.referenceIndex}-${row.targetIndex}-${index}`}
                        className="border-t border-[var(--color-border)]"
                      >
                        <td className="px-2 py-1 font-mono">{row.reference}</td>
                        <td className="px-2 py-1 font-mono">{row.target}</td>
                        <td className="px-2 py-1">
                          <Cell value={row.similarity} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <div className="mt-3">
            <Button size="sm" variant="secondary" onClick={() => downloadJson("similarity-scan.json", result)}>
              Download JSON
            </Button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
