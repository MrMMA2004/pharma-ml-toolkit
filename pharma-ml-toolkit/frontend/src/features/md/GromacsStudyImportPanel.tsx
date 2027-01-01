import { useMemo, useState, type ChangeEvent, type InputHTMLAttributes } from "react";

import { PlotlyFigure, type PlotLayout, type PlotTrace } from "@/components/charts/PlotlyFigure";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { saveArtifact } from "@/services/artifacts/download";
import {
  mdApi,
  type GromacsStudyImportResponse,
} from "@/services/md/client";

const MAX_FILES = 500;
const MAX_FILE_BYTES = 1024 * 1024;
const MAX_TOTAL_BYTES = 32 * 1024 * 1024;
const CHART_PALETTE = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
];

const directoryPickerAttributes = {
  webkitdirectory: "",
} as InputHTMLAttributes<HTMLInputElement> & { webkitdirectory: string };

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

function formatStatistic(value: number | null): string {
  return value === null || !Number.isFinite(value) ? "—" : Number(value.toPrecision(5)).toString();
}

function extensionOf(file: File): string {
  return file.name.split(".").pop()?.toLowerCase() ?? "";
}

/**
 * Folder import for the production GROMACS/MM-PBSA study engine.
 *
 * The browser supplies each file's relative directory path; the typed
 * service posts only .xvg/.ndx bytes to the bounded local API. All
 * normalization, smoothing, statistics and correlation calculations
 * remain in pharmaml.md.study.
 */
export function GromacsStudyImportPanel() {
  const [files, setFiles] = useState<readonly File[]>([]);
  const [ignoredFiles, setIgnoredFiles] = useState(0);
  const [smoothHbonds, setSmoothHbonds] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [result, setResult] = useState<GromacsStudyImportResponse | null>(null);
  const [selectedLigand, setSelectedLigand] = useState("");
  const [selectedMetric, setSelectedMetric] = useState("");
  const [saveBusy, setSaveBusy] = useState(false);

  const totalBytes = useMemo(
    () => files.reduce((total, file) => total + file.size, 0),
    [files],
  );
  const invalidPreflight = useMemo(() => {
    if (files.length === 0) return "Choose a campaign directory containing .xvg or .ndx files.";
    if (files.length > MAX_FILES) return `The selection has ${files.length} files; the limit is ${MAX_FILES}.`;
    const oversized = files.find((file) => file.size > MAX_FILE_BYTES);
    if (oversized) return `${oversized.name} exceeds the 1 MiB per-file limit.`;
    if (totalBytes > MAX_TOTAL_BYTES) return "The selected folder exceeds the 32 MiB total upload limit.";
    const missingPath = files.find((file) => !file.webkitRelativePath);
    if (missingPath) return `${missingPath.name} has no relative folder path — select the directory itself (the campaign folder picker), not individual files.`;
    const rootNames = new Set(
      files.map((file) => file.webkitRelativePath?.split("/")[0]?.toLocaleLowerCase() ?? ""),
    );
    if (rootNames.size !== 1) return "Select one campaign folder at a time.";
    return null;
  }, [files, totalBytes]);

  const activeLigand =
    result?.ligands.find((ligand) => ligand.name === selectedLigand) ??
    result?.ligands[0] ??
    null;
  const activeMetric =
    result?.metric_keys.includes(selectedMetric) === true
      ? selectedMetric
      : result?.metric_keys[0] ?? "";
  const activeSeries = activeLigand?.series[activeMetric] ?? null;

  const comparisonTraces = useMemo<readonly PlotTrace[]>(() => {
    if (result === null || activeMetric === "") return [];
    return result.ligands.flatMap((ligand, index) => {
      const series = ligand.series[activeMetric];
      if (!series) return [];
      return [{
        type: "scatter",
        mode: "lines",
        name: ligand.name,
        x: series.time,
        y: series.values,
        line: { color: CHART_PALETTE[index % CHART_PALETTE.length], width: 2 },
        hovertemplate: `${ligand.name}<br>x=%{x}<br>value=%{y}<extra></extra>`,
      }];
    });
  }, [result, activeMetric]);

  const comparisonLayout = useMemo<PlotLayout>(() => ({
    title: { text: activeSeries?.label ?? activeMetric, font: { size: 13 } },
    xaxis: { title: { text: "Source x-axis (normalized by the MD engine)" }, showgrid: true },
    yaxis: { title: { text: activeSeries?.label ?? activeMetric }, showgrid: true },
    hovermode: "closest",
    margin: { l: 56, r: 18, t: 40, b: 48 },
    legend: { orientation: "h", y: -0.25 },
  }), [activeSeries?.label, activeMetric]);

  const correlationTrace = useMemo<readonly PlotTrace[]>(() => {
    const correlation = activeLigand?.correlations;
    if (!correlation) return [];
    return [{
      type: "heatmap",
      x: correlation.labels,
      y: correlation.labels,
      z: correlation.matrix,
      colorbar: { title: { text: "Pearson r" } },
      hovertemplate: "%{y} × %{x}<br>r=%{z}<extra></extra>",
    }];
  }, [activeLigand]);

  const correlationLayout = useMemo<PlotLayout>(() => ({
    title: { text: "Within-ligand metric correlation", font: { size: 13 } },
    xaxis: { title: { text: "Metric" }, tickangle: -30 },
    yaxis: { title: { text: "Metric" }, autorange: "reversed" },
    margin: { l: 120, r: 24, t: 42, b: 100 },
  }), []);

  const onDirectoryChange = (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(event.currentTarget.files ?? []);
    const supported = chosen.filter((file) => {
      const ext = extensionOf(file);
      return ext === "xvg" || ext === "ndx";
    });
    setFiles(supported);
    setIgnoredFiles(chosen.length - supported.length);
    setError(null);
    setNotice(null);
    setResult(null);
    setSelectedLigand("");
    setSelectedMetric("");
    // Let the same directory be selected a second time after fixing files.
    event.currentTarget.value = "";
  };

  const importStudy = async () => {
    if (invalidPreflight !== null) {
      setError(invalidPreflight);
      return;
    }
    setBusy(true);
    setError(null);
    setNotice(null);
    setResult(null);
    try {
      const imported = await mdApi.importGromacsStudy({
        files,
        smoothHbonds,
      });
      setResult(imported);
      setSelectedLigand(imported.ligands[0]?.name ?? "");
      setSelectedMetric(imported.metric_keys[0] ?? "");
      setNotice(
        `Imported ${imported.ligand_count} ligand(s), ${imported.file_count} metric file(s) and ${imported.point_count.toLocaleString("en-US")} points.`,
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  const downloadSummary = async () => {
    if (result === null) return;
    setSaveBusy(true);
    setError(null);
    setNotice(null);
    try {
      const saved = await saveArtifact({
        artifact_id: result.summary_csv_artifact.artifact_id,
        filename: result.summary_csv_artifact.filename,
        sha256: result.summary_csv_artifact.sha256,
      });
      setNotice(
        saved.saved
          ? `Saved ${saved.filename}${saved.path ? ` to ${saved.path}` : ""}. Digest verification: ${saved.digest_verified === true ? "passed" : "not available"}.`
          : "The CSV save dialog was cancelled; no file was written.",
      );
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setSaveBusy(false);
    }
  };

  return (
    <Card className="mt-4">
      <CardHeader>
        <CardTitle className="text-base">GROMACS multi-ligand study import</CardTitle>
        <CardDescription>
          Import an existing campaign folder with one subfolder per ligand, or a flat folder for one ligand. The local MD study engine parses .xvg/.ndx exports, normalizes supported units, calculates per-metric statistics and within-ligand correlations, and registers a global summary CSV.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_auto] md:items-end">
          <label className="block min-w-0 text-xs font-medium text-[var(--color-muted-foreground)]">
            Campaign directory
            <input
              {...directoryPickerAttributes}
              type="file"
              multiple
              accept=".xvg,.ndx"
              aria-label="Choose GROMACS campaign directory"
              onChange={onDirectoryChange}
              className="mt-1 block w-full text-xs text-[var(--color-foreground)] file:mr-3 file:rounded-md file:border file:border-[var(--color-border)] file:bg-[var(--color-muted)] file:px-3 file:py-2"
            />
            <span className="mt-1 block font-normal">
              Select the campaign root. Each subfolder is treated as one ligand; the legacy Global_plots folder is ignored.
            </span>
          </label>
          <label className="flex items-center gap-2 pb-2 text-xs text-[var(--color-muted-foreground)]">
            <input
              type="checkbox"
              checked={smoothHbonds}
              onChange={(event) => setSmoothHbonds(event.target.checked)}
            />
            Apply the legacy 3-point H-bond smoothing
          </label>
        </div>

        <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/20 px-3 py-2 text-xs text-[var(--color-muted-foreground)]">
          {files.length} supported file(s) · {formatBytes(totalBytes)} selected · {ignoredFiles} unsupported/non-metric file(s) ignored.
          <div className="mt-1">Limits: 500 files, 1 MiB per file, 32 MiB total, 100 ligands and 100,000 parsed points.</div>
          {files.length > 0 ? (
            <div className="mt-1 break-all">
              Campaign root: {files[0]?.webkitRelativePath?.split("/")[0] ?? "—"}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            onClick={() => void importStudy()}
            disabled={busy || invalidPreflight !== null}
          >
            {busy ? "Importing study…" : "Import GROMACS study"}
          </Button>
          {result !== null ? (
            <Button
              variant="outline"
              onClick={() => void downloadSummary()}
              disabled={saveBusy}
            >
              {saveBusy ? "Preparing verified CSV…" : "Download global summary CSV"}
            </Button>
          ) : null}
        </div>

        {invalidPreflight !== null && files.length > 0 ? (
          <p className="text-xs text-[var(--color-muted-foreground)]">{invalidPreflight}</p>
        ) : null}
        {error !== null ? (
          <div role="alert" className="rounded-md border border-[var(--color-status-error)] bg-[var(--color-status-error-bg)] px-3 py-2 text-sm text-[var(--color-status-error)]">
            {error}
          </div>
        ) : null}
        {notice !== null ? (
          <div role="status" className="rounded-md border border-[var(--color-border)] px-3 py-2 text-sm">
            {notice}
          </div>
        ) : null}

        {result !== null ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Ligands", result.ligand_count],
                ["Metric files", result.file_count],
                ["Parsed points", result.point_count.toLocaleString("en-US")],
                ["Source size", formatBytes(result.total_bytes)],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-md border border-[var(--color-border)] p-3">
                  <div className="text-xs text-[var(--color-muted-foreground)]">{label}</div>
                  <div className="mt-1 text-lg font-semibold tabular-nums">{value}</div>
                </div>
              ))}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-medium text-[var(--color-muted-foreground)]">
                Ligand
                <select
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]"
                  value={activeLigand?.name ?? ""}
                  onChange={(event) => setSelectedLigand(event.target.value)}
                >
                  {result.ligands.map((ligand) => (
                    <option key={ligand.name} value={ligand.name}>{ligand.name}</option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-medium text-[var(--color-muted-foreground)]">
                Metric
                <select
                  className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]"
                  value={activeMetric}
                  onChange={(event) => setSelectedMetric(event.target.value)}
                >
                  {result.metric_keys.map((metric) => (
                    <option key={metric} value={metric}>{metric}</option>
                  ))}
                </select>
              </label>
            </div>

            {comparisonTraces.length > 0 ? (
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <div className="mb-1 text-sm font-semibold">Metric comparison across ligands</div>
                <p className="mb-2 text-xs text-[var(--color-muted-foreground)]">
                  Each trace preserves its own source x-axis. Compare only like-for-like metrics; different sampling ranges are not silently interpolated.
                </p>
                <PlotlyFigure
                  data={comparisonTraces}
                  layout={comparisonLayout}
                  height={310}
                  ariaLabel={`${activeMetric} comparison across GROMACS ligands`}
                />
              </div>
            ) : null}

            {activeLigand !== null && activeSeries !== null ? (
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <div className="mb-2 text-sm font-semibold">{activeLigand.name} · {activeSeries.label || activeMetric}</div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <div><span className="text-[var(--color-muted-foreground)]">Mean</span><div className="font-semibold tabular-nums">{formatStatistic(activeSeries.stats.mean)}</div></div>
                  <div><span className="text-[var(--color-muted-foreground)]">Population SD</span><div className="font-semibold tabular-nums">{formatStatistic(activeSeries.stats.std)}</div></div>
                  <div><span className="text-[var(--color-muted-foreground)]">CV</span><div className="font-semibold tabular-nums">{formatStatistic(activeSeries.stats.cv)}</div></div>
                </div>
              </div>
            ) : null}

            {activeLigand?.correlations !== null && activeLigand?.correlations !== undefined ? (
              <div className="rounded-md border border-[var(--color-border)] p-3">
                <PlotlyFigure
                  data={correlationTrace}
                  layout={correlationLayout}
                  height={Math.max(260, activeLigand.correlations.labels.length * 38 + 120)}
                  ariaLabel={`${activeLigand.name} within-ligand Pearson correlation heatmap`}
                />
              </div>
            ) : (
              <p className="text-xs text-[var(--color-muted-foreground)]">
                A within-ligand correlation matrix needs at least two metric series with at least two aligned observations.
              </p>
            )}

            <div className="overflow-x-auto rounded-md border border-[var(--color-border)]">
              <table className="min-w-full text-xs">
                <thead className="bg-[var(--color-muted)]/40">
                  <tr>
                    <th className="px-3 py-2 text-left">Ligand</th>
                    <th className="px-3 py-2 text-left">Metric</th>
                    <th className="px-3 py-2 text-right">N</th>
                    <th className="px-3 py-2 text-right">Mean</th>
                    <th className="px-3 py-2 text-right">SD</th>
                    <th className="px-3 py-2 text-right">CV</th>
                  </tr>
                </thead>
                <tbody>
                  {result.ligands.flatMap((ligand) =>
                    ligand.metric_keys.map((metric) => {
                      const stats = ligand.series[metric]!.stats;
                      return (
                        <tr key={`${ligand.name}:${metric}`} className="border-t border-[var(--color-border)]">
                          <td className="px-3 py-2">{ligand.name}</td>
                          <td className="px-3 py-2">{metric}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{ligand.series[metric]!.values.length}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatStatistic(stats.mean)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatStatistic(stats.std)}</td>
                          <td className="px-3 py-2 text-right tabular-nums">{formatStatistic(stats.cv)}</td>
                        </tr>
                      );
                    }),
                  )}
                </tbody>
              </table>
            </div>

            {result.warnings.length > 0 ? (
              <div className="rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/20 p-3">
                <div className="text-sm font-semibold">Import warnings</div>
                <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-[var(--color-muted-foreground)]">
                  {result.warnings.map((warning, index) => <li key={index}>{warning}</li>)}
                </ul>
              </div>
            ) : null}

            <p className="text-xs leading-relaxed text-[var(--color-muted-foreground)]">
              {result.scientific_note}
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
