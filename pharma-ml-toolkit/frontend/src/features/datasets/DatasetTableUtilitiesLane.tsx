import { useState, type ChangeEvent } from "react";
import { FileSpreadsheet, Merge, Scissors } from "lucide-react";
import { Button } from "@/components/ui/button";
import { saveLocalBlob } from "@/services/artifacts/download";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  encodeCsv,
  mergeDelimitedTables,
  parseDelimitedTable,
  splitDelimitedTable,
  type DelimitedTable,
} from "./tableMerge";

const MAX_FILES = 20;
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const MAX_TOTAL_BYTES = 50 * 1024 * 1024;

function delimiterFor(file: File): "," | "\t" | ";" | undefined {
  const name = file.name.toLowerCase();
  if (name.endsWith(".tsv")) return "\t";
  return undefined;
}

function downloadText(filename: string, value: string): void {
  // r781 heal: the ONE-anchor contract (the phase 15/16 gate) — the
  // locally-built blob rides the shared saveLocalBlob lane from
  // services/artifacts/download.ts (the r775-established class for
  // exactly this), never a lane-local anchor
  saveLocalBlob(filename, new Blob([value], { type: "text/csv;charset=utf-8" }));
}

function TablePreview({ table }: { readonly table: DelimitedTable }) {
  return (
    <div className="max-h-52 overflow-auto rounded-md border border-[var(--color-border)]">
      <table className="w-full border-collapse text-xs">
        <thead className="sticky top-0 bg-[var(--color-muted)]">
          <tr>
            {table.columns.map((column) => (
              <th key={column} scope="col" className="whitespace-nowrap px-2 py-1.5 text-left font-semibold">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.slice(0, 6).map((row, rowIndex) => (
            <tr key={rowIndex} className="border-t border-[var(--color-border)]">
              {row.map((value, columnIndex) => (
                <td key={columnIndex} className="max-w-48 truncate px-2 py-1 font-mono" title={value}>
                  {value}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {table.rows.length > 6 ? (
        <p className="px-2 py-1 text-[10px] text-[var(--color-muted-foreground)]">
          Previewing 6 of {table.rows.length.toLocaleString("en-US")} rows.
        </p>
      ) : null}
    </div>
  );
}

export function DatasetTableUtilitiesLane({
  onSelectMergedFile,
}: {
  readonly onSelectMergedFile: (file: File) => void;
}) {
  const [mergeTables, setMergeTables] = useState<DelimitedTable[]>([]);
  const [mergeNames, setMergeNames] = useState<string[]>([]);
  const [mergeError, setMergeError] = useState<string | null>(null);
  const [splitTable, setSplitTable] = useState<DelimitedTable | null>(null);
  const [splitName, setSplitName] = useState("dataset");
  const [splitError, setSplitError] = useState<string | null>(null);
  const [rowsPerPart, setRowsPerPart] = useState("1000");
  const [parts, setParts] = useState<DelimitedTable[]>([]);
  const [busy, setBusy] = useState(false);

  const merged = mergeTables.length >= 2
    ? (() => {
        try {
          return mergeDelimitedTables(mergeTables);
        } catch {
          return null;
        }
      })()
    : null;

  async function loadMergeFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    setMergeError(null);
    setMergeTables([]);
    setMergeNames([]);
    if (files.length < 2) {
      setMergeError("Select at least two CSV or TSV files.");
      return;
    }
    if (files.length > MAX_FILES) {
      setMergeError(`Select no more than ${MAX_FILES} files per merge.`);
      return;
    }
    const totalBytes = files.reduce((total, file) => total + file.size, 0);
    if (files.some((file) => file.size > MAX_FILE_BYTES) || totalBytes > MAX_TOTAL_BYTES) {
      setMergeError("Each file must be 10 MB or smaller and the combined selection must not exceed 50 MB.");
      return;
    }
    setBusy(true);
    try {
      const parsed = await Promise.all(files.map(async (file) => ({
        name: file.name,
        table: parseDelimitedTable(await file.text(), delimiterFor(file)),
      })));
      const result = mergeDelimitedTables(parsed.map((item) => item.table));
      setMergeTables(parsed.map((item) => item.table));
      setMergeNames(parsed.map((item) => item.name));
      if (result.rows.length === 0) setMergeError("The selected files contain no data rows.");
    } catch (error) {
      setMergeError(error instanceof Error ? error.message : "The selected files could not be merged.");
    } finally {
      setBusy(false);
    }
  }

  function selectMergedFile() {
    if (merged === null) return;
    onSelectMergedFile(new File([encodeCsv(merged)], "appended-dataset.csv", {
      type: "text/csv;charset=utf-8",
    }));
  }

  async function loadSplitFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    setSplitError(null);
    setSplitTable(null);
    setParts([]);
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setSplitError("The selected file exceeds the 10 MB limit.");
      return;
    }
    try {
      const parsed = parseDelimitedTable(await file.text(), delimiterFor(file));
      setSplitTable(parsed);
      setSplitName(file.name.replace(/\.[^.]+$/, "") || "dataset");
    } catch (error) {
      setSplitError(error instanceof Error ? error.message : "The selected file could not be parsed.");
    }
  }

  function prepareParts() {
    if (splitTable === null) return;
    const count = Number(rowsPerPart);
    try {
      const next = splitDelimitedTable(splitTable, count);
      setParts(next);
      setSplitError(null);
    } catch (error) {
      setParts([]);
      setSplitError(error instanceof Error ? error.message : "The table could not be split.");
    }
  }

  return (
    <div className="grid gap-3 xl:grid-cols-2" data-testid="dataset-table-utilities">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Merge aria-hidden className="h-4 w-4" />
            Append CSV / TSV tables
          </CardTitle>
          <CardDescription>
            Append rows from multiple files using a first-seen union of column names.
            Missing columns are left blank. This does not join records by an identifier.
            Maximum 20 files, 10 MB per file and 50 MB total.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <label className="block space-y-1 text-xs">
            <span className="font-medium">Input files</span>
            <input
              aria-label="Files to merge"
              type="file"
              multiple
              accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
              onChange={(event) => void loadMergeFiles(event)}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2"
            />
          </label>
          {mergeNames.length > 0 ? (
            <p className="text-[11px] text-[var(--color-muted-foreground)]">
              {mergeNames.length} files · {mergeTables.reduce((sum, table) => sum + table.rows.length, 0).toLocaleString("en-US")} source rows · {merged?.columns.length ?? 0} union columns
            </p>
          ) : null}
          {mergeError ? <p role="alert" className="text-xs text-[var(--color-destructive)]">{mergeError}</p> : null}
          {merged ? (
            <>
              <TablePreview table={merged} />
              <div className="space-y-2 rounded-md border border-[var(--color-border)] p-3">
                <p className="text-xs font-semibold">Download</p>
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" disabled={busy || merged.rows.length === 0}
                    onClick={() => downloadText("appended-dataset.csv", encodeCsv(merged))}>
                    Download appended CSV
                  </Button>
                  <Button size="sm" disabled={busy || merged.rows.length === 0} onClick={selectMergedFile}>
                    <FileSpreadsheet aria-hidden className="h-4 w-4" />
                    Use appended file in dataset upload
                  </Button>
                </div>
              </div>
            </>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Scissors aria-hidden className="h-4 w-4" />
            Split a CSV / TSV
          </CardTitle>
          <CardDescription>
            Create row-bounded parts. Every part retains the original header and row order.
            This is a file operation only; it does not change a registered dataset.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <label className="block space-y-1 text-xs">
            <span className="font-medium">Input file (10 MB maximum)</span>
            <input
              aria-label="File to split"
              type="file"
              accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
              onChange={(event) => void loadSplitFile(event)}
              className="w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-3 py-2"
            />
          </label>
          {splitTable ? (
            <>
            <TablePreview table={splitTable} />
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1 text-xs">
                Rows per part
                <input
                  aria-label="Rows per part"
                  type="number"
                  min={1}
                  max={splitTable.rows.length}
                  step={1}
                  value={rowsPerPart}
                  onChange={(event) => setRowsPerPart(event.target.value)}
                  className="w-32 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-2 text-sm"
                />
              </label>
              <Button size="sm" onClick={prepareParts}>Prepare parts</Button>
              <span className="text-[11px] text-[var(--color-muted-foreground)]">
                {splitTable.rows.length.toLocaleString("en-US")} data rows
              </span>
            </div>
            </>
          ) : null}
          {splitError ? <p role="alert" className="text-xs text-[var(--color-destructive)]">{splitError}</p> : null}
          {parts.length > 0 ? (
            <div className="space-y-2">
              <p className="text-xs font-medium">{parts.length} part(s) prepared</p>
              <div className="flex flex-wrap gap-2">
                {parts.map((part, index) => (
                  <Button
                    key={index}
                    size="sm"
                    variant="outline"
                    onClick={() => downloadText(
                      `${splitName}-part-${String(index + 1).padStart(3, "0")}.csv`,
                      encodeCsv(part),
                    )}
                  >
                    Download part {index + 1} ({part.rows.length} rows)
                  </Button>
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
