"use client";

import { useMemo, useState, type ChangeEvent } from "react";
import {
  Download,
  FileDown,
  FileSpreadsheet,
  FolderOpen,
  Loader2,
  Play,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { MAX_CSV_TEXT, parseCsv, type CsvTable } from "@/lib/csv";
import {
  campaignFilePlan,
  mergeTables,
  tableToCsv,
  type CampaignFileOperation,
  type CampaignFilePlan,
} from "@/lib/table-tools";
import { downloadBase64, downloadText, postStudio } from "@/lib/studio-bridge";

const SAMPLE_WORD_CSV = [
  "compound,ic50_nM,pIC50,logp",
  "aspirin,2500,5.602,1.19",
  "ibuprofen,1200,5.921,3.97",
  "naproxen,800,6.097,3.18",
  "caffeine,15000,4.824,-0.07",
].join("\n");

const SAMPLE_CAMPAIGN_FILES = [
  "ligands/aspirin.pdbqt",
  "ligands/caffeine.pdbqt",
  "output/aspirin_out.pdbqt",
  "output/aspirin.log",
  "output/caffeine_out.pdbqt",
  "output/caffeine.log",
  "tmp/run.tmp",
  "tmp/old.bak",
].join("\n");

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : "Request failed.";
}

function PreviewTable({ table, maxRows = 8 }: { table: CsvTable; maxRows?: number }) {
  const shown = table.rows.slice(0, maxRows);
  return (
    <div className="max-h-56 overflow-auto rounded-md border">
      <table className="w-full text-xs">
        <thead className="sticky top-0 bg-muted/95">
          <tr className="border-b text-left">
            {table.columns.map((col) => (
              <th key={col} className="whitespace-nowrap px-2 py-1 font-medium">{col}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {shown.map((row, i) => (
            <tr key={i} className="border-b last:border-0">
              {row.map((cell, j) => (
                <td key={j} className="max-w-48 truncate px-2 py-1 font-mono">{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {table.rows.length > shown.length ? (
        <p className="px-2 py-1 text-[11px] text-muted-foreground">
          + {table.rows.length - shown.length} more row(s) in the download.
        </p>
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Merge a folder of CSV files                                         */
/* ------------------------------------------------------------------ */

function FolderMergeCard() {
  const [loaded, setLoaded] = useState<Array<{ name: string; table: CsvTable }>>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const merged = useMemo(() => {
    if (loaded.length === 0) return null;
    try {
      return mergeTables(loaded.map((item) => item.table));
    } catch {
      return null;
    }
  }, [loaded]);

  async function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []).slice(0, 30);
    if (files.length === 0) return;
    setBusy(true);
    const nextLoaded: Array<{ name: string; table: CsvTable }> = [];
    const nextErrors: string[] = [];
    for (const file of files) {
      if (file.size > MAX_CSV_TEXT) {
        nextErrors.push(`${file.name}: larger than ${MAX_CSV_TEXT.toLocaleString("en-US")} bytes, skipped.`);
        continue;
      }
      try {
        const text = await file.text();
        const table = parseCsv(text);
        if (table.columns.length === 0 || table.rows.length === 0) {
          nextErrors.push(`${file.name}: no header/data rows, skipped.`);
          continue;
        }
        nextLoaded.push({ name: file.name, table });
      } catch (err) {
        nextErrors.push(`${file.name}: ${errorText(err)}`);
      }
    }
    setLoaded(nextLoaded);
    setErrors(nextErrors);
    setBusy(false);
    event.target.value = "";
  }

  function loadSamples() {
    const a = parseCsv("id,score\n1,0.5\n2,0.8");
    const b = parseCsv("id,note,score\n3,done,0.9\n4,done,0.4");
    const c = parseCsv("id,extra\n5,new");
    setLoaded([
      { name: "part-a.csv", table: a },
      { name: "part-b.csv", table: b },
      { name: "part-c.csv", table: c },
    ]);
    setErrors([]);
  }

  return (
    <Card data-slot="card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FolderOpen className="size-4 shrink-0" aria-hidden />
          Merge a folder of CSV files
        </CardTitle>
        <CardDescription>
          Pick several CSV/TSV files at once (one folder selection in most browsers) and
          stack them row-wise with the union of columns, first-seen order. Browser files
          only — no server path is read.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-end gap-2">
          <div className="space-y-1">
            <Label htmlFor="folder-merge-files" className="text-xs">CSV files (up to 30)</Label>
            <Input
              id="folder-merge-files"
              type="file"
              multiple
              accept=".csv,.tsv,.txt,text/csv"
              onChange={handleFiles}
              className="h-9 cursor-pointer text-xs"
            />
          </div>
          <Button variant="outline" onClick={loadSamples} className="h-9 gap-1.5">
            <FileSpreadsheet className="size-4" aria-hidden />
            Use sample files
          </Button>
          {busy ? <Loader2 className="size-4 animate-spin text-muted-foreground" aria-hidden /> : null}
        </div>
        {errors.length > 0 ? (
          <Alert variant="destructive">
            <TriangleAlert className="size-4" aria-hidden />
            <AlertTitle>Some files were skipped</AlertTitle>
            <AlertDescription>
              <ul className="list-disc pl-4 text-xs">
                {errors.map((e) => <li key={e}>{e}</li>)}
              </ul>
            </AlertDescription>
          </Alert>
        ) : null}
        {loaded.length > 0 && merged ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <div className="rounded-md border bg-muted/40 px-3 py-2">
                <p className="text-[11px] uppercase text-muted-foreground">files</p>
                <p className="font-mono text-sm font-semibold">{loaded.length}</p>
              </div>
              <div className="rounded-md border bg-muted/40 px-3 py-2">
                <p className="text-[11px] uppercase text-muted-foreground">merged rows</p>
                <p className="font-mono text-sm font-semibold">{merged.table.rows.length}</p>
              </div>
              <div className="rounded-md border bg-muted/40 px-3 py-2">
                <p className="text-[11px] uppercase text-muted-foreground">columns</p>
                <p className="font-mono text-sm font-semibold">{merged.table.columns.length}</p>
              </div>
              <div className="rounded-md border bg-muted/40 px-3 py-2">
                <p className="text-[11px] uppercase text-muted-foreground">added columns</p>
                <p className="truncate font-mono text-sm font-semibold" title={merged.addedColumns.join(", ")}>
                  {merged.addedColumns.join(", ") || "—"}
                </p>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              Rows per file: {loaded.map((item, i) => `${item.name} (${merged.sourceRows[i] ?? 0})`).join(" · ")}
            </p>
            <PreviewTable table={merged.table} />
            <div className="flex flex-wrap gap-2">
              <Button
                onClick={() => downloadText("merged-folder.csv", tableToCsv(merged.table), "text/csv;charset=utf-8")}
                className="h-8 gap-1.5 text-xs"
              >
                <Download className="size-3.5" aria-hidden />
                Download merged CSV
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  setLoaded([]);
                  setErrors([]);
                }}
                className="h-8 text-xs"
              >
                Clear
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            No files loaded yet. Choose CSV files or use the samples.
          </p>
        )}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Campaign file planner (dry-run)                                     */
/* ------------------------------------------------------------------ */

function CampaignFilesCard() {
  const [fileText, setFileText] = useState(SAMPLE_CAMPAIGN_FILES);
  const [operation, setOperation] = useState<CampaignFileOperation>("collect");
  const [extension, setExtension] = useState(".pdbqt");
  const [pattern, setPattern] = useState("");
  const [prefix, setPrefix] = useState("collected");
  const [named, setNamed] = useState("aspirin.log, old.bak");
  const [subfolders, setSubfolders] = useState("batch_1\nbatch_2");
  const [error, setError] = useState<string | null>(null);
  const [plan, setPlan] = useState<CampaignFilePlan | null>(null);

  function run() {
    setError(null);
    try {
      const files = fileText.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      const next = campaignFilePlan(files, operation, { extension, pattern, prefix, named, subfolders });
      setPlan(next);
    } catch (err) {
      setPlan(null);
      setError(errorText(err));
    }
  }

  const field =
    "h-9 w-full rounded-md border border-input bg-background px-2 text-xs";
  return (
    <Card data-slot="card">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <ShieldAlert className="size-4 shrink-0" aria-hidden />
          Campaign file planner
        </CardTitle>
        <CardDescription>
          Dry-run twin of the Studio campaign file tools: list names, collect into one
          folder, distribute into subfolders, delete named files, or clean temporary
          artifacts. The plan is shown and downloadable; nothing local is changed.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="campaign-files-list" className="text-xs">File list — one relative path per line</Label>
          <Textarea
            id="campaign-files-list"
            value={fileText}
            onChange={(e) => setFileText(e.target.value)}
            className="min-h-28 font-mono text-xs"
            spellCheck={false}
          />
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <div className="space-y-1">
            <Label htmlFor="campaign-op" className="text-xs">Operation</Label>
            <select
              id="campaign-op"
              value={operation}
              onChange={(e) => setOperation(e.target.value as CampaignFileOperation)}
              className={field}
            >
              <option value="list">List names</option>
              <option value="collect">Collect into folder</option>
              <option value="distribute">Distribute into subfolders</option>
              <option value="delete">Delete named files</option>
              <option value="cleanup">Cleanup temp/log files</option>
            </select>
          </div>
          <div className="space-y-1">
            <Label htmlFor="campaign-ext" className="text-xs">Extension filter</Label>
            <Input id="campaign-ext" value={extension} onChange={(e) => setExtension(e.target.value)} className="h-9 font-mono text-xs" />
          </div>
          <div className="space-y-1">
            <Label htmlFor="campaign-pattern" className="text-xs">Path substring / pattern</Label>
            <Input id="campaign-pattern" value={pattern} onChange={(e) => setPattern(e.target.value)} className="h-9 font-mono text-xs" placeholder="optional" />
          </div>
          {operation === "collect" ? (
            <div className="space-y-1">
              <Label htmlFor="campaign-prefix" className="text-xs">Target folder prefix</Label>
              <Input id="campaign-prefix" value={prefix} onChange={(e) => setPrefix(e.target.value)} className="h-9 font-mono text-xs" />
            </div>
          ) : null}
          {operation === "distribute" ? (
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="campaign-subfolders" className="text-xs">Subfolders (one per line)</Label>
              <Input id="campaign-subfolders" value={subfolders} onChange={(e) => setSubfolders(e.target.value)} className="h-9 font-mono text-xs" />
            </div>
          ) : null}
          {operation === "delete" ? (
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="campaign-named" className="text-xs">Names to remove (comma/newline separated; extension optional)</Label>
              <Input id="campaign-named" value={named} onChange={(e) => setNamed(e.target.value)} className="h-9 font-mono text-xs" />
            </div>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button onClick={run} className="h-9 gap-2">
            <Play className="size-4" aria-hidden />
            Build dry-run plan
          </Button>
          {plan ? (
            <Button
              variant="outline"
              onClick={() => downloadText("campaign-file-plan.json", JSON.stringify(plan, null, 2), "application/json")}
              className="h-9 gap-1.5"
            >
              <Download className="size-4" aria-hidden />
              Download plan JSON
            </Button>
          ) : null}
          <span className="text-[11px] text-muted-foreground">Dry run only — no files are touched.</span>
        </div>
        {error ? (
          <Alert variant="destructive">
            <TriangleAlert className="size-4" aria-hidden />
            <AlertTitle>Plan failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {plan ? (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              {plan.totalInput} input file(s) · {plan.matched.length} matched · {plan.planned.length} planned action(s)
            </p>
            <div className="max-h-60 overflow-auto rounded-md border">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-muted/95">
                  <tr className="border-b text-left">
                    <th className="px-2 py-1 font-medium">action</th>
                    <th className="px-2 py-1 font-medium">source</th>
                    <th className="px-2 py-1 font-medium">target</th>
                    <th className="px-2 py-1 font-medium">reason</th>
                  </tr>
                </thead>
                <tbody>
                  {plan.planned.map((entry, i) => (
                    <tr key={i} className="border-b last:border-0">
                      <td className="px-2 py-1 font-mono">{entry.action}</td>
                      <td className="max-w-56 break-all px-2 py-1 font-mono">{entry.source ?? "—"}</td>
                      <td className="max-w-56 break-all px-2 py-1 font-mono">{entry.target ?? "—"}</td>
                      <td className="px-2 py-1 text-muted-foreground">{entry.reason}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="list-disc pl-4 text-[11px] text-muted-foreground">
              {plan.notes.slice(0, 4).map((note, i) => <li key={i}>{note}</li>)}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------------------------------------------ */
/* Export table to Word                                                */
/* ------------------------------------------------------------------ */

interface DocxResponse {
  fileName: string;
  rowCount: number;
  columnCount: number;
  sizeBytes: number;
  docxBase64: string;
}

function ExportWordCard() {
  const [csv, setCsv] = useState(SAMPLE_WORD_CSV);
  const [maxRows, setMaxRows] = useState("1000");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DocxResponse | null>(null);

  async function run() {
    setBusy(true);
    setError(null);
    try {
      const n = Number.parseInt(maxRows, 10);
      const data = await postStudio<DocxResponse>({
        action: "export_docx",
        csv,
        maxRows: Number.isFinite(n) && n > 0 ? n : undefined,
      });
      setResult(data);
      downloadBase64(data.fileName, data.docxBase64, "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    } catch (err) {
      setResult(null);
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card data-slot="card" className="xl:col-span-2">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <FileDown className="size-4 shrink-0" aria-hidden />
          Export table to Word
        </CardTitle>
        <CardDescription>
          Write the pasted CSV as a real bordered Word grid table through the toolkit{" "}
          <code className="font-mono">export_docx</code> (python-docx on the server). The
          downloaded <code className="font-mono">.docx</code> has a bold header row.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1">
          <Label htmlFor="word-csv" className="text-xs">CSV table</Label>
          <Textarea
            id="word-csv"
            value={csv}
            onChange={(e) => setCsv(e.target.value)}
            className="min-h-28 font-mono text-xs"
            spellCheck={false}
          />
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <div className="w-32 space-y-1">
            <Label htmlFor="word-maxrows" className="text-xs">Max rows</Label>
            <Input
              id="word-maxrows"
              value={maxRows}
              onChange={(e) => setMaxRows(e.target.value)}
              inputMode="numeric"
              className="h-9 font-mono text-xs"
            />
          </div>
          <Button onClick={run} disabled={busy} className="h-9 gap-2">
            {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <FileDown className="size-4" aria-hidden />}
            {busy ? "Building Word file…" : "Export .docx"}
          </Button>
        </div>
        {error ? (
          <Alert variant="destructive">
            <TriangleAlert className="size-4" aria-hidden />
            <AlertTitle>Word export failed</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
        {result ? (
          <div className="space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-md border bg-muted/40 px-3 py-2">
                <p className="text-[11px] uppercase text-muted-foreground">rows</p>
                <p className="font-mono text-sm font-semibold">{result.rowCount}</p>
              </div>
              <div className="rounded-md border bg-muted/40 px-3 py-2">
                <p className="text-[11px] uppercase text-muted-foreground">columns</p>
                <p className="font-mono text-sm font-semibold">{result.columnCount}</p>
              </div>
              <div className="rounded-md border bg-muted/40 px-3 py-2">
                <p className="text-[11px] uppercase text-muted-foreground">size</p>
                <p className="font-mono text-sm font-semibold">{(result.sizeBytes / 1024).toFixed(1)} KB</p>
              </div>
            </div>
            <Button
              variant="outline"
              onClick={() => downloadBase64(result.fileName, result.docxBase64, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")}
              className="h-8 gap-1.5 text-xs"
            >
              <Download className="size-3.5" aria-hidden />
              Download {result.fileName} again
            </Button>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function DataExtras() {
  return (
    <div className="grid gap-4 xl:grid-cols-2 [&>*]:min-w-0">
      <FolderMergeCard />
      <CampaignFilesCard />
      <ExportWordCard />
    </div>
  );
}
