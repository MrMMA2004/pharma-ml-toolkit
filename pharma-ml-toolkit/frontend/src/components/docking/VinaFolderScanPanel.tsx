import { useState } from "react";
import { FileText, FolderSearch } from "lucide-react";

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
  type VinaFolderScanOutcome,
} from "@/services/docking/vinaFolderScan";

export function VinaFolderScanPanel({
  onSelectLog,
}: {
  readonly onSelectLog: (content: string) => void;
}) {
  const [scan, setScan] = useState<VinaFolderScanOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const runScan = async () => {
    setBusy(true);
    setError(null);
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
        <Button size="sm" onClick={() => void runScan()} disabled={busy}>
          <FolderSearch aria-hidden className="mr-1 h-3.5 w-3.5" />
          {busy ? "Scanning selected folder…" : "Choose folder and scan recursively"}
        </Button>
        {error !== null ? (
          <p role="alert" className="text-sm text-[var(--color-destructive)]">{error}</p>
        ) : null}
        {scan !== null ? (
          <div className="space-y-2">
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {scan.rootLabel} · {scan.logCount} log/text files · {scan.scannedEntries.toLocaleString()} entries inspected · {scan.totalBytes.toLocaleString()} bytes · {scan.skippedLinks} links/reparse points skipped
            </p>
            {scan.files.length === 0 ? (
              <p className="text-xs text-[var(--color-muted-foreground)]">No .log or .txt files were found in the selected folder.</p>
            ) : (
              <div className="max-h-64 overflow-auto rounded-md border border-[var(--color-border)]">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>
                      <th scope="col" className="px-3 py-2 text-left">Relative path</th>
                      <th scope="col" className="px-3 py-2 text-right">Bytes</th>
                      <th scope="col" className="px-3 py-2 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scan.files.map((file) => (
                      <tr key={file.relativePath} className="border-t border-[var(--color-border)]">
                        <td className="max-w-[28rem] break-all px-3 py-2 font-mono">{file.relativePath}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{file.byteLength.toLocaleString()}</td>
                        <td className="px-3 py-2 text-right">
                          <Button size="sm" variant="outline" onClick={() => {
                            setSelected(file.relativePath);
                            onSelectLog(file.content);
                          }}>
                            <FileText aria-hidden className="mr-1 h-3 w-3" />
                            {selected === file.relativePath ? "Loaded" : "Load in parser"}
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <p className="text-xs text-[var(--color-muted-foreground)]">
              Load a file into the existing Vina parser below to parse it with the backend's authoritative parser. The folder scan does not infer a docking score or classify a run by filename.
            </p>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
