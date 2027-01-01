import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  artifactsApi,
  type ArtifactView,
} from "@/services/artifacts/client";
import { saveDownloadedBlob } from "@/services/artifacts/download";
import {
  campaignFilesApi,
  type CampaignFileOperation,
  type CampaignFileResult,
} from "@/services/docking/campaignFiles";

const fieldClass =
  "w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2 text-sm text-[var(--color-foreground)]";

function ArchiveDownload({ artifact }: { readonly artifact: ArtifactView }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const download = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const result = await artifactsApi.download(artifact.artifact_id);
      if (result.digest_verified === false) {
        throw new Error("The archive digest did not match the registered SHA-256; save refused.");
      }
      const saved = await saveDownloadedBlob(result, artifact.filename, artifact);
      setMessage(saved.saved ? `Saved ${saved.filename}` : "Save cancelled.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1">
      <Button size="sm" onClick={() => void download()} disabled={busy}>
        {busy ? "Preparing archive…" : `Download ${artifact.filename}`}
      </Button>
      {message !== null ? <p role="status" className="text-xs text-[var(--color-muted-foreground)]">{message}</p> : null}
    </div>
  );
}

export function CampaignFileToolsPanel() {
  const [file, setFile] = useState<File | null>(null);
  const [operation, setOperation] = useState<CampaignFileOperation>("collect");
  const [collectFilename, setCollectFilename] = useState("r.dlg");
  const [collectPattern, setCollectPattern] = useState("");
  const [renameByFolder, setRenameByFolder] = useState(true);
  const [directory, setDirectory] = useState(".");
  const [extension, setExtension] = useState(".csv");
  const [distributionFiles, setDistributionFiles] = useState("");
  const [targetDirectory, setTargetDirectory] = useState(".");
  const [overwrite, setOverwrite] = useState(false);
  const [deleteFilename, setDeleteFilename] = useState("r.gpf");
  const [keepNames, setKeepNames] = useState("r.dlg");
  const [keepPattern, setKeepPattern] = useState("^.*\\.pdbqt$");
  const [removeEmpty, setRemoveEmpty] = useState(false);
  const [reindexPath, setReindexPath] = useState("results.csv");
  const [reindexColumn, setReindexColumn] = useState("ligand");
  const [start, setStart] = useState("0");
  const [stop, setStop] = useState("300");
  const [reindexPattern, setReindexPattern] = useState("(\\d+)");
  const [confirmMutations, setConfirmMutations] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CampaignFileResult | null>(null);

  const requiresConfirmation =
    operation === "delete_named" ||
    operation === "cleanup" ||
    (operation === "distribute" && overwrite);

  const buildOptions = (): Record<string, unknown> => {
    if (operation === "collect") {
      return {
        filename: collectFilename.trim() || null,
        pattern: collectPattern.trim() || null,
        rename_by_folder: renameByFolder,
      };
    }
    if (operation === "list") return { directory, extension };
    if (operation === "distribute") {
      return {
        files: distributionFiles.split(/\n/).map((entry) => entry.trim()).filter(Boolean),
        target_directory: targetDirectory,
        overwrite,
      };
    }
    if (operation === "delete_named") return { filename: deleteFilename.trim() };
    if (operation === "cleanup") {
      return {
        keep: keepNames.split(/\n/).map((entry) => entry.trim()).filter(Boolean),
        keep_pattern: keepPattern.trim() || null,
        remove_empty: removeEmpty,
      };
    }
    return {
      csv_path: reindexPath.trim(),
      column: reindexColumn.trim(),
      start: Number(start),
      stop: Number(stop),
      pattern: reindexPattern,
    };
  };

  const run = async (action: "preview" | "execute") => {
    if (file === null) {
      setError("Choose a ZIP campaign archive first.");
      return;
    }
    if (file.size > 50 * 1024 * 1024) {
      setError("Campaign ZIP uploads are limited to 50 MB.");
      return;
    }
    if (action === "execute" && requiresConfirmation && !confirmMutations) {
      setError("Confirm that deletion/cleanup will run only against a disposable archive copy.");
      return;
    }
    if (operation === "reindex" && (!Number.isInteger(Number(start)) || !Number.isInteger(Number(stop)) || Number(start) > Number(stop))) {
      setError("Reindex start and stop must be integers with start no greater than stop.");
      return;
    }
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const response = await campaignFilesApi.run({
        file,
        operation,
        action,
        options: buildOptions(),
      });
      setResult(response);
      setConfirmMutations(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mt-4" data-testid="campaign-file-tools">
      <CardHeader>
        <CardTitle className="text-base">Campaign file tools</CardTitle>
        <CardDescription>
          Collect, inventory, distribute, delete, clean and reindex campaign files. Processing is restricted to an uploaded ZIP copy; the original archive on disk is never modified and no host file path is accepted.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-3 md:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs font-medium">
            Campaign ZIP archive
            <input
              type="file"
              accept=".zip,application/zip"
              onChange={(event) => {
                setFile(event.target.files?.[0] ?? null);
                setResult(null);
                setError(null);
              }}
              className="w-full text-xs text-[var(--color-muted-foreground)] file:mr-3 file:rounded-md file:border file:border-[var(--color-border)] file:bg-[var(--color-muted)] file:px-3 file:py-2"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium">
            Operation
            <select
              className={fieldClass}
              value={operation}
              onChange={(event) => {
                setOperation(event.target.value as CampaignFileOperation);
                setResult(null);
                setError(null);
                setConfirmMutations(false);
              }}
            >
              <option value="collect">Collect matching files</option>
              <option value="list">List filenames</option>
              <option value="distribute">Distribute files to subfolders</option>
              <option value="delete_named">Delete exact filename</option>
              <option value="cleanup">Clean campaign tree</option>
              <option value="reindex">Reindex ligand results by number</option>
            </select>
          </label>
        </div>

        {operation === "collect" ? (
          <div className="grid gap-3 md:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs">Exact filename (blank disables exact-name matching)<input className={fieldClass} value={collectFilename} onChange={(event) => setCollectFilename(event.target.value)} /></label>
            <label className="flex flex-col gap-1 text-xs">Optional filename regex<input className={fieldClass} value={collectPattern} onChange={(event) => setCollectPattern(event.target.value)} placeholder="^.*\\.dlg$" /></label>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={renameByFolder} onChange={(event) => setRenameByFolder(event.target.checked)} />Name collected files after their parent folder</label>
          </div>
        ) : null}

        {operation === "list" ? (
          <div className="grid gap-3 md:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs">Folder inside ZIP<input className={fieldClass} value={directory} onChange={(event) => setDirectory(event.target.value)} placeholder="." /></label>
            <label className="flex flex-col gap-1 text-xs">Extension<input className={fieldClass} value={extension} onChange={(event) => setExtension(event.target.value)} /></label>
          </div>
        ) : null}

        {operation === "distribute" ? (
          <div className="space-y-3">
            <label className="flex flex-col gap-1 text-xs">Source file paths inside ZIP (one relative path per line)<textarea className={fieldClass} rows={3} value={distributionFiles} onChange={(event) => setDistributionFiles(event.target.value)} placeholder={"receptor.pdbqt\nconfig.txt"} /></label>
            <div className="grid gap-3 md:grid-cols-2">
              <label className="flex flex-col gap-1 text-xs">Target folder inside ZIP<input className={fieldClass} value={targetDirectory} onChange={(event) => setTargetDirectory(event.target.value)} /></label>
              <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={overwrite} onChange={(event) => setOverwrite(event.target.checked)} />Overwrite existing copies inside the archive</label>
            </div>
          </div>
        ) : null}

        {operation === "delete_named" ? (
          <label className="flex flex-col gap-1 text-xs">Exact filename to delete<input className={fieldClass} value={deleteFilename} onChange={(event) => setDeleteFilename(event.target.value)} /></label>
        ) : null}

        {operation === "cleanup" ? (
          <div className="space-y-3">
            <label className="flex flex-col gap-1 text-xs">Filenames to preserve (one exact filename per line)<textarea className={fieldClass} rows={3} value={keepNames} onChange={(event) => setKeepNames(event.target.value)} /></label>
            <label className="flex flex-col gap-1 text-xs">Optional keep regex<input className={fieldClass} value={keepPattern} onChange={(event) => setKeepPattern(event.target.value)} placeholder="^\\d+\\.pdbqt$" /></label>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={removeEmpty} onChange={(event) => setRemoveEmpty(event.target.checked)} />Remove empty directories from the working copy</label>
          </div>
        ) : null}

        {operation === "reindex" ? (
          <div className="grid gap-3 md:grid-cols-2">
            <label className="flex flex-col gap-1 text-xs">CSV/TSV path inside ZIP<input className={fieldClass} value={reindexPath} onChange={(event) => setReindexPath(event.target.value)} /></label>
            <label className="flex flex-col gap-1 text-xs">Ligand identifier column<input className={fieldClass} value={reindexColumn} onChange={(event) => setReindexColumn(event.target.value)} /></label>
            <label className="flex flex-col gap-1 text-xs">Start number<input type="number" className={fieldClass} value={start} onChange={(event) => setStart(event.target.value)} /></label>
            <label className="flex flex-col gap-1 text-xs">Stop number (inclusive)<input type="number" className={fieldClass} value={stop} onChange={(event) => setStop(event.target.value)} /></label>
            <label className="flex flex-col gap-1 text-xs md:col-span-2">Number capture regex<input className={fieldClass} value={reindexPattern} onChange={(event) => setReindexPattern(event.target.value)} /></label>
          </div>
        ) : null}

        {requiresConfirmation ? (
          <label className="flex items-start gap-2 rounded-md border border-[var(--color-border)] p-3 text-xs">
            <input type="checkbox" checked={confirmMutations} onChange={(event) => setConfirmMutations(event.target.checked)} />
            <span>I understand this operation can delete files or overwrite existing copies, but it runs only in a temporary extraction of the uploaded ZIP. The original ZIP and all files outside it remain untouched.</span>
          </label>
        ) : null}

        {error !== null ? <p className="text-sm text-[var(--color-destructive,#b42318)]" role="alert">{error}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => void run("preview")} disabled={busy || file === null}>{busy ? "Processing…" : "Preview operation"}</Button>
          <Button onClick={() => void run("execute")} disabled={busy || file === null || (requiresConfirmation && !confirmMutations)}>{busy ? "Processing…" : "Apply to ZIP copy and build output"}</Button>
        </div>

        {result !== null ? (
          <div className="space-y-3 border-t border-[var(--color-border)] pt-4" data-testid="campaign-file-result">
            <p className="text-sm font-medium">{result.summary}</p>
            <p className="text-xs text-[var(--color-muted-foreground)]">
              {result.extracted_files.toLocaleString()} files extracted from {result.source_filename} ({result.source_bytes.toLocaleString()} bytes). Action: {result.action}.
            </p>
            {result.rows.length > 0 ? (
              <div className="max-h-64 overflow-auto rounded-md border border-[var(--color-border)]">
                <table className="w-full border-collapse text-xs">
                  <thead className="sticky top-0 bg-[var(--color-muted)]">
                    <tr>{Object.keys(result.rows[0] ?? {}).map((key) => <th key={key} scope="col" className="px-2 py-2 text-left font-semibold">{key}</th>)}</tr>
                  </thead>
                  <tbody>
                    {result.rows.map((row, index) => (
                      <tr key={index} className="border-t border-[var(--color-border)]">
                        {Object.keys(result.rows[0] ?? {}).map((key) => <td key={key} className="px-2 py-1.5 font-mono">{String(row[key] ?? "")}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {result.artifact !== undefined ? (
              <ArchiveDownload artifact={result.artifact} />
            ) : (
              <p className="text-xs text-[var(--color-muted-foreground)]">Preview only — no archive was changed and no output artifact was created.</p>
            )}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
