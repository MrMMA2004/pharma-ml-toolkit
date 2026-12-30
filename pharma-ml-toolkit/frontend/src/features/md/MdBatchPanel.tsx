/**
 * Molecular Dynamics workspace — the Multi-ligand global figures panel.
 *
 * Browser-side twin of `upload/MD_analysis.py`: group per-ligand
 * `.xvg` / `.ndx` files by folder, compute per-series Mean/Stdev/CV and
 * per-ligand Pearson correlations, show the global summary table, and
 * download the summary CSV plus global overlay, multi-panel and
 * correlation-heatmap SVG figures. Everything runs in the webview.
 */

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { parseCsv } from "@/lib/tableTools";
import { saveLocalBlob } from "@/services/artifacts/download";
import { fmtN, useTranslation } from "@/services/i18n";
import {
  analyzeMdBatch,
  buildBatchFigureSvgs,
  buildBatchMetricSvgs,
  buildGlobalSummaryCsv,
  buildHeatmapItems,
  buildHeatmapPanelSvg,
  sampleBatchFiles,
  type BatchFile,
} from "@/features/md/mdBatch";

const PREVIEW_ROWS = 30;

function downloadSvg(filename: string, svg: string): void {
  saveLocalBlob(
    filename,
    new Blob([svg], { type: "image/svg+xml;charset=utf-8" }),
  );
}

function SvgFigure({ svg, alt }: { readonly svg: string; readonly alt: string }) {
  return (
    <img
      alt={alt}
      src={`data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`}
      className="mt-2 h-auto w-full rounded-md border border-[var(--color-border)] bg-white"
    />
  );
}

export function MdBatchPanel() {
  const { t } = useTranslation();
  const s = t.mdBatch;

  const [files, setFiles] = useState<BatchFile[]>(() => sampleBatchFiles());
  const [fromSample, setFromSample] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const analysis = useMemo(() => analyzeMdBatch(files), [files]);
  const metricCount = useMemo(
    () =>
      analysis.ligands.reduce(
        (acc, ligand) => acc + Object.keys(ligand.metrics).length,
        0,
      ),
    [analysis],
  );
  const summaryCsv = useMemo(() => buildGlobalSummaryCsv(analysis), [analysis]);
  const summaryRows = useMemo(
    () => parseCsv(summaryCsv).rows.slice(0, PREVIEW_ROWS),
    [summaryCsv],
  );
  const summaryRowCount = useMemo(
    () => parseCsv(summaryCsv).rows.length,
    [summaryCsv],
  );
  const overlayFigures = useMemo(() => buildBatchMetricSvgs(analysis), [analysis]);
  const multiFigures = useMemo(() => buildBatchFigureSvgs(analysis), [analysis]);
  const heatmapSvg = useMemo(
    () => buildHeatmapPanelSvg(buildHeatmapItems(analysis)),
    [analysis],
  );

  function loadSample(): void {
    setFiles(sampleBatchFiles());
    setFromSample(true);
    setError(null);
  }

  function clearFiles(): void {
    setFiles([]);
    setFromSample(false);
    setError(null);
  }

  async function loadFolder(list: FileList | null): Promise<void> {
    const picked = Array.from(list ?? []);
    if (picked.length === 0) return;
    try {
      const loaded = await Promise.all(
        picked.map(async (file) => ({
          path: file.webkitRelativePath || file.name,
          text: await file.text(),
        })),
      );
      setFiles(loaded);
      setFromSample(false);
      setError(null);
    } catch (caught: unknown) {
      setError(
        `${s.errorPrefix}${caught instanceof Error ? caught.message : String(caught)}`,
      );
    }
  }

  function downloadSummary(): void {
    saveLocalBlob(
      "global_summary_stats.csv",
      new Blob([summaryCsv], { type: "text/csv;charset=utf-8" }),
    );
  }

  const folderInputProps = { webkitdirectory: "" } as Record<string, string>;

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

      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.folderUploadLabel}
          <input
            type="file"
            multiple
            accept=".xvg,.ndx,.txt"
            aria-label={s.folderUploadLabel}
            {...folderInputProps}
            onChange={(event) => {
              void loadFolder(event.target.files);
            }}
            className="mt-1 block w-full text-xs"
          />
        </label>
        <Button size="sm" variant="secondary" onClick={loadSample}>
          {s.sampleButton}
        </Button>
        <Button size="sm" variant="secondary" onClick={clearFiles}>
          {s.clearButton}
        </Button>
      </div>

      {fromSample ? (
        <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
          {s.sampleNote}
        </p>
      ) : null}
      {error !== null ? (
        <p role="alert" className="mt-2 text-xs text-[var(--color-destructive)]">
          {error}
        </p>
      ) : null}

      <p role="status" className="mt-2 text-xs text-[var(--color-muted-foreground)]">
        {fmtN(s.statusTemplate, [
          String(analysis.ligands.length),
          String(metricCount),
          String(analysis.skipped.length),
        ])}
      </p>

      {analysis.ligands.length === 0 ? (
        <p className="mt-2 text-xs text-[var(--color-muted-foreground)]">
          {s.emptyState}
        </p>
      ) : (
        <>
          <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-[var(--color-foreground)]">
                {s.summaryTitle}
              </p>
              <Button size="sm" variant="secondary" onClick={downloadSummary}>
                {s.downloadSummaryButton}
              </Button>
            </div>
            <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
              {fmtN(s.summaryPreviewTemplate, [
                String(summaryRows.length),
                String(summaryRowCount),
              ])}
            </p>
            <div className="mt-1 max-h-64 overflow-auto rounded-md border border-[var(--color-border)]">
              <table className="w-full border-collapse text-[11px]">
                <thead className="sticky top-0 bg-[var(--color-muted)]">
                  <tr>
                    <th scope="col" className="px-2 py-1 text-left font-semibold">
                      {s.summaryFolderColumn}
                    </th>
                    <th scope="col" className="px-2 py-1 text-left font-semibold">
                      {s.summaryFileColumn}
                    </th>
                    <th scope="col" className="px-2 py-1 text-left font-semibold">
                      {s.summaryMeanColumn}
                    </th>
                    <th scope="col" className="px-2 py-1 text-left font-semibold">
                      {s.summaryStdevColumn}
                    </th>
                    <th scope="col" className="px-2 py-1 text-left font-semibold">
                      {s.summaryCvColumn}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {summaryRows.map((row, index) => (
                    <tr
                      key={index}
                      className="border-t border-[var(--color-border)]"
                    >
                      {[0, 1, 2, 3, 4].map((col) => (
                        <td key={col} className="px-2 py-1 font-mono">
                          {row[col] ?? ""}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
            <p className="text-xs font-medium text-[var(--color-foreground)]">
              {s.overlayTitle}
            </p>
            <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
              {s.overlayNote}
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              {overlayFigures.map((figure) => (
                <Button
                  key={figure.fileName}
                  size="sm"
                  variant="secondary"
                  aria-label={`${s.downloadFigureButton}: ${figure.fileName}`}
                  onClick={() => downloadSvg(figure.fileName, figure.svg)}
                >
                  {figure.fileName}
                </Button>
              ))}
            </div>
          </div>

          <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
            <p className="text-xs font-medium text-[var(--color-foreground)]">
              {s.multiPanelTitle}
            </p>
            <div className="mt-2 grid gap-3">
              {multiFigures.map((figure) => (
                <div
                  key={figure.fileName}
                  className="rounded-md border border-[var(--color-border)] p-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono text-[11px] text-[var(--color-muted-foreground)]">
                      {figure.fileName}
                    </p>
                    <Button
                      size="sm"
                      variant="secondary"
                      aria-label={`${s.downloadFigureButton}: ${figure.fileName}`}
                      onClick={() => downloadSvg(figure.fileName, figure.svg)}
                    >
                      {s.downloadFigureButton}
                    </Button>
                  </div>
                  <SvgFigure
                    svg={figure.svg}
                    alt={`${s.multiPanelTitle}: ${figure.fileName}`}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3 rounded-md border border-[var(--color-border)] p-3">
            <p className="text-xs font-medium text-[var(--color-foreground)]">
              {s.heatmapTitle}
            </p>
            {heatmapSvg === null ? (
              <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                {s.noHeatmap}
              </p>
            ) : (
              <>
                <div className="mt-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    aria-label={`${s.downloadFigureButton}: Global_correlation_heatmaps.svg`}
                    onClick={() =>
                      downloadSvg("Global_correlation_heatmaps.svg", heatmapSvg)
                    }
                  >
                    {s.downloadFigureButton}
                  </Button>
                </div>
                <SvgFigure svg={heatmapSvg} alt={s.heatmapTitle} />
              </>
            )}
          </div>
        </>
      )}
    </section>
  );
}
