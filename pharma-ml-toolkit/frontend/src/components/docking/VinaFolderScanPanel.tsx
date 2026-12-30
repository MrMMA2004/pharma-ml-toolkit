import { useMemo, useState } from "react";
import {
  Download,
  FileText,
  FolderSearch,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  pickVinaFolderLogs,
  summarizeVinaFolderLogs,
  vinaFolderExportRows,
  type VinaFolderScanOutcome,
} from "@/services/docking/vinaFolderScan";
import { dockingApi } from "@/services/docking/client";
import { saveArtifact } from "@/services/artifacts/download";

export function VinaFolderScanPanel({
  onSelectLog,
}: {
  readonly onSelectLog: (content: string) => void;
}) {
  const [scan, setScan] = useState<VinaFolderScanOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [exportBusy, setExportBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const scanFiles = scan?.files ?? [];
  const rows = useMemo(
    () => summarizeVinaFolderLogs(scanFiles),
    [scanFiles],
  );
  const scoredRows = rows.filter((row) => row.bestAffinity !== null);
  const best = scoredRows[0] ?? null;
  const unscoredCount = rows.length - scoredRows.length;

  const runScan = async () => {
    setBusy(true);
    setError(null);
    setExportError(null);
    setExportNote(null);
    setScan(null);
    setSelected(null);
    try {
      const result = await pickVinaFolderLogs();
      if (result.selected) setScan(result);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  const exportRankedCsv = async () => {
    if (rows.length === 0 || exportBusy) return;
    setExportBusy(true);
    setExportError(null);
    setExportNote(null);
    try {
      const artifact = await dockingApi.exportTable({
        rows: vinaFolderExportRows(rows),
        format: "csv",
        filename: "vina-folder-scan.csv",
        workflow: "docking",
      });
      const saved = await saveArtifact({
        artifact_id: artifact.artifact_id,
        filename: artifact.filename,
        sha256: artifact.sha256,
      });
      setExportNote(
        saved.cancelled
          ? "Save cancelled."
          : `Saved ${saved.filename} (${saved.size_bytes.toLocaleString()} bytes).`,
      );
    } catch (caught) {
      setExportError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setExportBusy(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FolderSearch aria-hidden className="h-4 w-4" />
          Recursive Vina Folder Scan
        </CardTitle>
        <CardDescription>
          Select a directory through the native folder picker. The desktop host recursively reads only UTF-8 .log/.txt files beneath that directory. Symbolic links and Windows reparse points are skipped; depth, entry, file-count and byte limits are enforced. No absolute path is exposed to the WebView.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => void runScan()} disabled={busy || exportBusy}>
            <FolderSearch aria-hidden className="mr-1 h-3.5 w-3.5" />
            {busy ? "Scanning selected folder…" : "Choose folder and scan recursively"}
          </Button>
          {rows.length > 0 ? (
            <Button
              size="sm"
              variant="outline"
              onClick={() => void exportRankedCsv()}
              disabled={busy || exportBusy}
            >
              <Download aria-hidden className="mr-1 h-3.5 w-3.5" />
              {exportBusy ? "Preparing verified CSV…" : "Export ranked CSV"}
            </Button>
          ) : null}
        </div>

        {error !== null ? (
          <p role="alert" className="text-sm text-[var(--color-destructive)]">{error}</p>
        ) : null}
        {exportError !== null ? (
          <p role="alert" className="text-sm text-[var(--color-destructive)]">{exportError}</p>
        ) : null}
        {exportNote !== null ? (
          <p role="status" className="text-sm text-[var(--color-muted-foreground)]">{exportNote}</p>
        ) : null}

        {scan !== null ? (
          <div className="space-y-2">
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {scan.rootLabel} · {scan.logCount} log/text files · {scan.scannedEntries.toLocaleString()} entries inspected · {scan.totalBytes.toLocaleString()} bytes · {scan.skippedLinks} links/reparse points skipped
            </p>
            {rows.length === 0 ? (
              <p className="text-xs text-[var(--color-muted-foreground)]">No .log or .txt files were found in the selected folder.</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
                  <div className="rounded-md border border-[var(--color-border)] p-2">
                    <p className="text-xs text-[var(--color-muted-foreground)]">Logs scanned</p>
                    <p className="text-lg font-semibold tabular-nums">{rows.length}</p>
                  </div>
                  <div className="rounded-md border border-[var(--color-border)] p-2">
                    <p className="text-xs text-[var(--color-muted-foreground)]">Best affinity (kcal/mol)</p>
                    <p className="text-lg font-semibold tabular-nums">{best === null ? "—" : best.bestAffinity?.toFixed(2)}</p>
                  </div>
                  <div className="rounded-md border border-[var(--color-border)] p-2">
                    <p className="text-xs text-[var(--color-muted-foreground)]">Poses in best log</p>
                    <p className="text-lg font-semibold tabular-nums">{best?.nPoses ?? 0}</p>
                  </div>
                  <div className="rounded-md border border-[var(--color-border)] p-2">
                    <p className="text-xs text-[var(--color-muted-foreground)]">Crashed / unscored</p>
                    <p className="text-lg font-semibold tabular-nums">{unscoredCount}</p>
                  </div>
                </div>
                <p role="status" className="text-xs font-medium">
                  {best === null
                    ? `${rows.length} Vina logs scanned · none yielded a parseable pose table.`
                    : `${rows.length} Vina logs scanned · best ${best.bestAffinity?.toFixed(2)} kcal/mol (${best.ligand}) · strongest first.`}
                  {unscoredCount > 0 ? ` ${unscoredCount} unscored log(s) are retained at the bottom.` : ""}
                </p>
                <div className="max-h-72 overflow-auto rounded-md border border-[var(--color-border)]">
                  <table className="w-full border-collapse text-xs" aria-label="Ranked Vina folder scan">
                    <thead className="sticky top-0 bg-[var(--color-muted)]">
                      <tr>
                        <th scope="col" className="px-3 py-2 text-left">#</th>
                        <th scope="col" className="px-3 py-2 text-left">Ligand</th>
                        <th scope="col" className="px-3 py-2 text-left">Log</th>
                        <th scope="col" className="px-3 py-2 text-right">Best affinity</th>
                        <th scope="col" className="px-3 py-2 text-right">Poses</th>
                        <th scope="col" className="px-3 py-2 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, index) => (
                        <tr key={row.log} className="border-t border-[var(--color-border)]">
                          <td className="px-3 py-2 text-left tabular-nums">{row.bestAffinity !== null && index === 0 ? "Best" : index + 1}</td>
                          <td className="max-w-[14rem] break-all px-3 py-2 font-mono">{row.ligand}</td>
                          <td className="max-w-[22rem] break-all px-3 py-2 font-mono text-[var(--color-muted-foreground)]">{row.log}</td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {row.bestAffinity === null ? (
                              <span title="No pose rows were found; the run may have crashed or been interrupted.">Unscored</span>
                            ) : row.bestAffinity.toFixed(2)}
                          </td>
                          <td className="px-3 py-2 text-right tabular-nums">{row.nPoses}</td>
                          <td className="px-3 py-2 text-right">
                            <Button size="sm" variant="outline" onClick={() => {
                              const file = scanFiles.find((entry) => entry.relativePath === row.log);
                              if (file !== undefined) {
                                setSelected(row.log);
                                onSelectLog(file.content);
                              }
                            }}>
                              <FileText aria-hidden className="mr-1 h-3 w-3" />
                              {selected === row.log ? "Loaded" : "Load in parser"}
                            </Button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Score summaries mirror the backend Vina table and REMARK parser; the full selected log is still parsed by the backend when loaded below. No log contents or absolute paths are sent to the API. Only ranked summary rows are sent to the local artifact service for digest-verified CSV export.
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
