"use client";

import { useEffect, useMemo, useState } from "react";
import {
  ClipboardCheck,
  Columns3,
  Database,
  Download,
  Eraser,
  FileSpreadsheet,
  FlaskConical,
  GitMerge,
  Scissors,
  Sigma,
  Split,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { StatChip } from "@/components/explorer/stat-chip";
import { fmtNum } from "@/lib/format";
import { MAX_CSV_TEXT, type CsvTable } from "@/lib/csv";
import {
  appendActivityColumn,
  auditTable,
  cleanTable,
  exactOverlapAudit,
  isNumericColumn,
  mergeTables,
  requireTable,
  splitTableByRows,
  tableToCsv,
  type ActivityDirection,
  type ActivityUnit,
} from "@/lib/table-tools";

/* ------------------------------------------------------------------ */
/* Data & Tables — browser-side twin of the retired GUIs' data tools   */
/* ------------------------------------------------------------------ */

const STORAGE_KEY = "pharmaml.dataTools";

const SAMPLE_AUDIT = [
  "compound,ic50_nM,logp,assay",
  "A,100,1.2,lab",
  "B,10,2.5,lab",
  "C,<1000,3.1,field",
  "D,bad,4.0,field",
  "A,100,1.2,lab",
].join("\n");

const SAMPLE_MERGE_A = "id,score\n1,0.5\n2,0.8";
const SAMPLE_MERGE_B = "id,note\n3,ok\n4,ok";
const SAMPLE_OVERLAP_A = "id,split\n1,train\n2,train\n3,train";
const SAMPLE_OVERLAP_B = "id,split\n3,test\n4,test\n5,test";

interface DataToolsState {
  auditInput: string;
  mergeA: string;
  mergeB: string;
  splitInput: string;
  splitChunk: string;
  cleanInput: string;
  dropNonNumeric: boolean;
  dropRowsWithMissing: boolean;
  dropDuplicateRows: boolean;
  activityInput: string;
  activityColumn: string;
  activityOut: string;
  activityUnit: ActivityUnit;
  activityDirection: ActivityDirection;
  activityDropInvalid: boolean;
  overlapA: string;
  overlapB: string;
  overlapKeyA: string;
  overlapKeyB: string;
}

const DEFAULT_STATE: DataToolsState = {
  auditInput: SAMPLE_AUDIT,
  mergeA: SAMPLE_MERGE_A,
  mergeB: SAMPLE_MERGE_B,
  splitInput: SAMPLE_AUDIT,
  splitChunk: "2",
  cleanInput: SAMPLE_AUDIT,
  dropNonNumeric: true,
  dropRowsWithMissing: false,
  dropDuplicateRows: true,
  activityInput: SAMPLE_AUDIT,
  activityColumn: "ic50_nM",
  activityOut: "pIC50",
  activityUnit: "nM",
  activityDirection: "to_pic50",
  activityDropInvalid: false,
  overlapA: SAMPLE_OVERLAP_A,
  overlapB: SAMPLE_OVERLAP_B,
  overlapKeyA: "id",
  overlapKeyB: "id",
};

function loadState(): DataToolsState {
  if (typeof window === "undefined") return DEFAULT_STATE;
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<DataToolsState>;
    const text = (v: unknown, fallback: string) =>
      typeof v === "string" ? v.slice(0, MAX_CSV_TEXT) : fallback;
    const bool = (v: unknown, fallback: boolean) =>
      typeof v === "boolean" ? v : fallback;
    const unit: ActivityUnit =
      parsed.activityUnit === "M" ||
      parsed.activityUnit === "mM" ||
      parsed.activityUnit === "uM" ||
      parsed.activityUnit === "nM" ||
      parsed.activityUnit === "pM"
        ? parsed.activityUnit
        : "nM";
    return {
      auditInput: text(parsed.auditInput, DEFAULT_STATE.auditInput),
      mergeA: text(parsed.mergeA, DEFAULT_STATE.mergeA),
      mergeB: text(parsed.mergeB, DEFAULT_STATE.mergeB),
      splitInput: text(parsed.splitInput, DEFAULT_STATE.splitInput),
      splitChunk: text(parsed.splitChunk, DEFAULT_STATE.splitChunk).slice(0, 8),
      cleanInput: text(parsed.cleanInput, DEFAULT_STATE.cleanInput),
      dropNonNumeric: bool(parsed.dropNonNumeric, DEFAULT_STATE.dropNonNumeric),
      dropRowsWithMissing: bool(
        parsed.dropRowsWithMissing,
        DEFAULT_STATE.dropRowsWithMissing,
      ),
      dropDuplicateRows: bool(
        parsed.dropDuplicateRows,
        DEFAULT_STATE.dropDuplicateRows,
      ),
      activityInput: text(parsed.activityInput, DEFAULT_STATE.activityInput),
      activityColumn: text(parsed.activityColumn, DEFAULT_STATE.activityColumn).slice(0, 128),
      activityOut: text(parsed.activityOut, DEFAULT_STATE.activityOut).slice(0, 64),
      activityUnit: unit,
      activityDirection:
        parsed.activityDirection === "from_pic50" ? "from_pic50" : "to_pic50",
      activityDropInvalid: bool(
        parsed.activityDropInvalid,
        DEFAULT_STATE.activityDropInvalid,
      ),
      overlapA: text(parsed.overlapA, DEFAULT_STATE.overlapA),
      overlapB: text(parsed.overlapB, DEFAULT_STATE.overlapB),
      overlapKeyA: text(parsed.overlapKeyA, DEFAULT_STATE.overlapKeyA).slice(0, 128),
      overlapKeyB: text(parsed.overlapKeyB, DEFAULT_STATE.overlapKeyB).slice(0, 128),
    };
  } catch {
    return DEFAULT_STATE;
  }
}

function errorText(err: unknown): string {
  return err instanceof Error ? err.message : "Unexpected error.";
}

function attempt<T>(fn: () => T): { value: T | null; error: string | null } {
  try {
    return { value: fn(), error: null };
  } catch (err) {
    return { value: null, error: errorText(err) };
  }
}

function downloadTable(filename: string, table: CsvTable): void {
  const blob = new Blob([tableToCsv(table)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  toast.success(`Downloaded ${filename}`, {
    description: `${table.rows.length} rows · ${table.columns.length} columns`,
  });
}

function uploadCsv(file: File, onText: (text: string) => void): void {
  if (file.size > MAX_CSV_TEXT) {
    toast.error("File too large", {
      description: `Browser table tools accept CSV text up to ${MAX_CSV_TEXT.toLocaleString("en-US")} bytes.`,
    });
    return;
  }
  const reader = new FileReader();
  reader.onload = () => onText(String(reader.result ?? ""));
  reader.onerror = () => toast.error("Could not read the file.");
  reader.readAsText(file);
}

function CsvTextInput({
  id,
  label,
  value,
  onChange,
  onExample,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (text: string) => void;
  onExample?: () => void;
  placeholder?: string;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Label htmlFor={id} className="text-xs font-medium">
          {label}
        </Label>
        <div className="flex flex-wrap items-center gap-1.5">
          {onExample ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 gap-1 px-2 text-[11px]"
              onClick={onExample}
            >
              <FlaskConical className="size-3" aria-hidden />
              Load example
            </Button>
          ) : null}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-7 gap-1 px-2 text-[11px]"
            onClick={() => {
              const input = document.createElement("input");
              input.type = "file";
              input.accept = ".csv,.tsv,.txt,text/csv,text/plain";
              input.onchange = () => {
                const file = input.files?.[0];
                if (file) uploadCsv(file, onChange);
              };
              input.click();
            }}
          >
            <Upload className="size-3" aria-hidden />
            Upload
          </Button>
          {value ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-7 gap-1 px-2 text-[11px] text-muted-foreground"
              onClick={() => onChange("")}
            >
              <Eraser className="size-3" aria-hidden />
              Clear
            </Button>
          ) : null}
        </div>
      </div>
      <Textarea
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder ?? "Paste CSV text (comma, semicolon or tab separated)…"}
        spellCheck={false}
        className="thin-scrollbar min-h-[116px] max-h-56 resize-y font-mono text-xs leading-relaxed"
      />
    </div>
  );
}

function ColumnSelect({
  id,
  label,
  columns,
  value,
  onChange,
}: {
  id: string;
  label: string;
  columns: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  const current = columns.includes(value) ? value : (columns[0] ?? "");
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-xs font-medium">
        {label}
      </Label>
      <Select value={current} onValueChange={onChange} disabled={columns.length === 0}>
        <SelectTrigger id={id} className="h-9 text-xs">
          <SelectValue placeholder="Choose a column" />
        </SelectTrigger>
        <SelectContent>
          {columns.map((col) => (
            <SelectItem key={col} value={col}>
              {col}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

function TablePreview({
  table,
  maxRows = 6,
}: {
  table: CsvTable;
  maxRows?: number;
}) {
  const rows = table.rows.slice(0, maxRows);
  return (
    <div className="space-y-1.5">
      <div className="thin-scrollbar max-h-64 overflow-auto rounded-md border">
        <table className="w-full border-collapse text-left text-[11px]">
          <thead className="sticky top-0 bg-muted/80">
            <tr>
              {table.columns.map((col) => (
                <th key={col} className="whitespace-nowrap border-b px-2 py-1.5 font-medium">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i} className="odd:bg-muted/20">
                {table.columns.map((col, j) => (
                  <td key={`${col}-${j}`} className="whitespace-nowrap border-b border-border/50 px-2 py-1 font-mono tabular-nums">
                    {row[j] || <span className="text-muted-foreground">—</span>}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.rows.length > rows.length ? (
        <p className="text-[10px] text-muted-foreground">
          Showing {rows.length} of {table.rows.length} rows in the preview; downloads include every row.
        </p>
      ) : null}
    </div>
  );
}

function ErrorLine({ message }: { message: string }) {
  return (
    <p role="alert" className="text-xs text-destructive">
      {message}
    </p>
  );
}

/* ------------------------------ 1. Audit ------------------------------ */

function DataAuditCard({
  input,
  onChange,
}: {
  input: string;
  onChange: (v: string) => void;
}) {
  const parsed = useMemo(
    () => (input.trim() ? attempt(() => requireTable(input)) : { value: null, error: null }),
    [input],
  );
  const audit = useMemo(
    () => (parsed.value ? attempt(() => auditTable(parsed.value as CsvTable)) : { value: null, error: null }),
    [parsed.value],
  );

  return (
    <Card className="overflow-hidden py-0 shadow-sm xl:col-span-2">
      <CardHeader className="border-b bg-muted/30 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Database className="size-4.5" aria-hidden />
          </span>
          <div>
            <CardTitle className="text-base">CSV data audit</CardTitle>
            <CardDescription className="text-xs">
              Rows, columns, numeric/categorical types, missing cells, duplicate rows and per-column summaries — the
              browser twin of the retired Data Explorer audit.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pb-4">
        <CsvTextInput
          id="audit-input"
          label="Table to audit"
          value={input}
          onChange={onChange}
          onExample={() => onChange(SAMPLE_AUDIT)}
        />
        {parsed.error ? <ErrorLine message={parsed.error} /> : null}
        {audit.error ? <ErrorLine message={audit.error} /> : null}
        {audit.value ? (
          <>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
              <StatChip icon={FileSpreadsheet} label="rows" value={audit.value.rows.toLocaleString("en-US")} />
              <StatChip icon={Columns3} label="columns" value={String(audit.value.columns)} />
              <StatChip icon={Sigma} label="numeric / categorical" value={`${audit.value.numericColumns} / ${audit.value.categoricalColumns}`} />
              <StatChip icon={ClipboardCheck} label="missing cells" value={audit.value.missingCells.toLocaleString("en-US")} />
              <StatChip icon={Split} label="duplicate rows" value={audit.value.duplicateRows.toLocaleString("en-US")} />
            </div>
            <div className="thin-scrollbar max-h-72 overflow-auto rounded-md border">
              <table className="w-full border-collapse text-left text-[11px]">
                <thead className="sticky top-0 bg-muted/80">
                  <tr>
                    {["column", "type", "missing", "unique", "min", "median", "mean", "max"].map((h) => (
                      <th key={h} className="whitespace-nowrap border-b px-2 py-1.5 font-medium">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {audit.value.columnAudits.map((col) => (
                    <tr key={col.name} className="odd:bg-muted/20">
                      <td className="whitespace-nowrap px-2 py-1 font-mono">{col.name}</td>
                      <td className="px-2 py-1">{col.kind}</td>
                      <td className="px-2 py-1 font-mono tabular-nums">{col.missing}</td>
                      <td className="px-2 py-1 font-mono tabular-nums">{col.unique}</td>
                      <td className="px-2 py-1 font-mono tabular-nums">{col.min === null ? "—" : fmtNum(col.min, 4)}</td>
                      <td className="px-2 py-1 font-mono tabular-nums">{col.median === null ? "—" : fmtNum(col.median, 4)}</td>
                      <td className="px-2 py-1 font-mono tabular-nums">{col.mean === null ? "—" : fmtNum(col.mean, 4)}</td>
                      <td className="px-2 py-1 font-mono tabular-nums">{col.max === null ? "—" : fmtNum(col.max, 4)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-[11px] leading-snug text-muted-foreground">
              A column is numeric when every non-missing cell parses as a finite number. Missing tokens are blank, NA, N/A,
              NaN, null, none and “-”. This browser audit is a separate implementation, not the Python{" "}
              <code className="font-mono">research_audit</code> function.
            </p>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------ 2. Merge ------------------------------ */

function MergeTablesCard({
  a,
  b,
  onChangeA,
  onChangeB,
}: {
  a: string;
  b: string;
  onChangeA: (v: string) => void;
  onChangeB: (v: string) => void;
}) {
  const result = useMemo(() => {
    if (!a.trim() || !b.trim()) return { value: null, error: null };
    return attempt(() => mergeTables([requireTable(a, "First table"), requireTable(b, "Second table")]));
  }, [a, b]);

  return (
    <Card className="overflow-hidden py-0 shadow-sm">
      <CardHeader className="border-b bg-muted/30 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <GitMerge className="size-4.5" aria-hidden />
          </span>
          <div>
            <CardTitle className="text-base">Merge CSV tables</CardTitle>
            <CardDescription className="text-xs">
              Row-wise concat with the union of columns in first-seen order — the old CSV_merger / filemerger workflow.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pb-4">
        <div className="grid gap-3 lg:grid-cols-2">
          <CsvTextInput
            id="merge-a"
            label="First table"
            value={a}
            onChange={onChangeA}
            onExample={() => onChangeA(SAMPLE_MERGE_A)}
          />
          <CsvTextInput
            id="merge-b"
            label="Second table"
            value={b}
            onChange={onChangeB}
            onExample={() => onChangeB(SAMPLE_MERGE_B)}
          />
        </div>
        {result.error ? <ErrorLine message={result.error} /> : null}
        {result.value ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
              <span>
                {result.value.table.rows.length} rows × {result.value.table.columns.length} columns · sources{" "}
                {result.value.sourceRows.join(" + ")}
                {result.value.addedColumns.length
                  ? ` · added columns: ${result.value.addedColumns.join(", ")}`
                  : ""}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 gap-1.5"
                onClick={() => downloadTable("merged_tables.csv", result.value!.table)}
              >
                <Download className="size-3.5" aria-hidden />
                Download merged CSV
              </Button>
            </div>
            <TablePreview table={result.value.table} />
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------ 3. Split ------------------------------ */

function SplitCsvCard({
  input,
  chunk,
  onChangeInput,
  onChangeChunk,
}: {
  input: string;
  chunk: string;
  onChangeInput: (v: string) => void;
  onChangeChunk: (v: string) => void;
}) {
  const result = useMemo(() => {
    if (!input.trim()) return { value: null, error: null };
    const n = Number.parseInt(chunk, 10);
    return attempt(() => splitTableByRows(requireTable(input), n));
  }, [input, chunk]);

  return (
    <Card className="overflow-hidden py-0 shadow-sm">
      <CardHeader className="border-b bg-muted/30 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Scissors className="size-4.5" aria-hidden />
          </span>
          <div>
            <CardTitle className="text-base">Split a CSV</CardTitle>
            <CardDescription className="text-xs">
              Split one table into contiguous chunk files with a chosen maximum row count — the browser twin of
              split_table_into_chunks / Split CSV file.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pb-4">
        <CsvTextInput
          id="split-input"
          label="Table to split"
          value={input}
          onChange={onChangeInput}
          onExample={() => onChangeInput(SAMPLE_AUDIT)}
        />
        <div className="max-w-xs space-y-1.5">
          <Label htmlFor="split-chunk" className="text-xs font-medium">
            Maximum rows per part
          </Label>
          <Input
            id="split-chunk"
            type="text"
            inputMode="numeric"
            value={chunk}
            onChange={(e) => onChangeChunk(e.target.value)}
            className="h-9 font-mono text-xs"
          />
        </div>
        {result.error ? <ErrorLine message={result.error} /> : null}
        {result.value ? (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">
              {result.value.length} part{result.value.length === 1 ? "" : "s"} · {input.trim() ? requireTable(input).rows.length : 0} total rows.
              Every part carries the same header row.
            </p>
            <div className="thin-scrollbar max-h-64 space-y-2 overflow-y-auto pr-1">
              {result.value.map((part) => (
                <div
                  key={part.index}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/20 px-3 py-2 text-xs"
                >
                  <span className="font-mono">
                    part_{String(part.index).padStart(3, "0")}.csv · {part.rowCount} rows
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 px-2 text-[11px]"
                    onClick={() =>
                      downloadTable(`part_${String(part.index).padStart(3, "0")}.csv`, part.table)
                    }
                  >
                    <Download className="size-3" aria-hidden />
                    Download part
                  </Button>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------ 4. Clean ------------------------------ */

function CleanTableCard({
  input,
  dropNonNumeric,
  dropRowsWithMissing,
  dropDuplicateRows,
  onChangeInput,
  onToggle,
}: {
  input: string;
  dropNonNumeric: boolean;
  dropRowsWithMissing: boolean;
  dropDuplicateRows: boolean;
  onChangeInput: (v: string) => void;
  onToggle: (key: "dropNonNumeric" | "dropRowsWithMissing" | "dropDuplicateRows", value: boolean) => void;
}) {
  const parsed = useMemo(
    () => (input.trim() ? attempt(() => requireTable(input)) : { value: null, error: null }),
    [input],
  );
  const result = useMemo(() => {
    if (!parsed.value) return { value: null, error: null };
    return attempt(() =>
      cleanTable(parsed.value as CsvTable, {
        dropNonNumeric,
        dropRowsWithMissing,
        dropDuplicateRows,
      }),
    );
  }, [parsed.value, dropNonNumeric, dropRowsWithMissing, dropDuplicateRows]);

  return (
    <Card className="overflow-hidden py-0 shadow-sm">
      <CardHeader className="border-b bg-muted/30 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Columns3 className="size-4.5" aria-hidden />
          </span>
          <div>
            <CardTitle className="text-base">Clean columns &amp; rows</CardTitle>
            <CardDescription className="text-xs">
              Drop non-numeric columns (Non-numerical data remover), blank-cell rows and exact duplicate rows.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pb-4">
        <CsvTextInput
          id="clean-input"
          label="Table to clean"
          value={input}
          onChange={onChangeInput}
          onExample={() => onChangeInput(SAMPLE_AUDIT)}
        />
        <div className="grid gap-2 sm:grid-cols-3">
          {(
            [
              ["dropNonNumeric", "Drop non-numeric columns", dropNonNumeric],
              ["dropRowsWithMissing", "Drop rows with missing cells", dropRowsWithMissing],
              ["dropDuplicateRows", "Drop duplicate rows", dropDuplicateRows],
            ] as const
          ).map(([key, label, checked]) => (
            <label key={key} className="flex items-center gap-2 rounded-md border bg-muted/20 px-2.5 py-2 text-xs">
              <Checkbox checked={checked} onCheckedChange={(v) => onToggle(key, v === true)} />
              {label}
            </label>
          ))}
        </div>
        {parsed.error ? <ErrorLine message={parsed.error} /> : null}
        {result.error ? <ErrorLine message={result.error} /> : null}
        {result.value ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
              <span>
                {result.value.table.rows.length} rows × {result.value.table.columns.length} columns
                {result.value.removedColumns.length
                  ? ` · removed columns: ${result.value.removedColumns.join(", ")}`
                  : " · no columns removed"}
                {result.value.droppedRows ? ` · dropped ${result.value.droppedRows} row(s)` : ""}
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 gap-1.5"
                onClick={() => downloadTable("cleaned_table.csv", result.value!.table)}
              >
                <Download className="size-3.5" aria-hidden />
                Download cleaned CSV
              </Button>
            </div>
            <TablePreview table={result.value.table} />
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------ 5. Activity ------------------------------ */

function ActivityCard({
  input,
  column,
  outColumn,
  unit,
  direction,
  dropInvalid,
  onChange,
}: {
  input: string;
  column: string;
  outColumn: string;
  unit: ActivityUnit;
  direction: ActivityDirection;
  dropInvalid: boolean;
  onChange: (patch: Partial<DataToolsState>) => void;
}) {
  const parsed = useMemo(
    () => (input.trim() ? attempt(() => requireTable(input)) : { value: null, error: null }),
    [input],
  );
  const columns = parsed.value?.columns ?? [];
  const activeColumn = columns.includes(column) ? column : (columns[0] ?? "");
  const result = useMemo(() => {
    if (!parsed.value || !activeColumn) return { value: null, error: null };
    return attempt(() =>
      appendActivityColumn(parsed.value as CsvTable, activeColumn, {
        outColumn,
        direction,
        unit,
        dropInvalid,
      }),
    );
  }, [parsed.value, activeColumn, outColumn, direction, unit, dropInvalid]);

  return (
    <Card className="overflow-hidden py-0 shadow-sm">
      <CardHeader className="border-b bg-muted/30 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Sigma className="size-4.5" aria-hidden />
          </span>
          <div>
            <CardTitle className="text-base">Activity → pIC50</CardTitle>
            <CardDescription className="text-xs">
              Append a converted activity column (IC50/Ki → pIC50/pKi or back), accepting censored entries like
              &lt;100. It appends and never overwrites an existing column.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pb-4">
        <CsvTextInput
          id="activity-input"
          label="Measurement table"
          value={input}
          onChange={(v) => onChange({ activityInput: v })}
          onExample={() => onChange({ activityInput: SAMPLE_AUDIT })}
        />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <ColumnSelect
            id="activity-column"
            label="Measurement column"
            columns={columns}
            value={activeColumn}
            onChange={(v) => onChange({ activityColumn: v })}
          />
          <div className="space-y-1.5">
            <Label htmlFor="activity-direction" className="text-xs font-medium">
              Direction
            </Label>
            <Select
              value={direction}
              onValueChange={(v) =>
                onChange({ activityDirection: v === "from_pic50" ? "from_pic50" : "to_pic50" })
              }
            >
              <SelectTrigger id="activity-direction" className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="to_pic50">IC50/Ki → pIC50/pKi</SelectItem>
                <SelectItem value="from_pic50">pIC50 → IC50 (unit below)</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="activity-unit" className="text-xs font-medium">
              Concentration unit
            </Label>
            <Select value={unit} onValueChange={(v) => onChange({ activityUnit: v as ActivityUnit })}>
              <SelectTrigger id="activity-unit" className="h-9 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["M", "mM", "uM", "nM", "pM"] as const).map((u) => (
                  <SelectItem key={u} value={u}>
                    {u}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="activity-out" className="text-xs font-medium">
              Output column name
            </Label>
            <Input
              id="activity-out"
              value={outColumn}
              onChange={(e) => onChange({ activityOut: e.target.value })}
              className="h-9 font-mono text-xs"
            />
          </div>
          <label className="flex items-center gap-2 self-end rounded-md border bg-muted/20 px-2.5 py-2 text-xs">
            <Checkbox
              checked={dropInvalid}
              onCheckedChange={(v) => onChange({ activityDropInvalid: v === true })}
            />
            Drop invalid rows
          </label>
        </div>
        {parsed.error ? <ErrorLine message={parsed.error} /> : null}
        {result.error ? <ErrorLine message={result.error} /> : null}
        {result.value ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/30 px-3 py-2 text-xs">
              <span>
                {result.value.converted} converted · {result.value.invalid} invalid
                {result.value.droppedRows ? ` (${result.value.droppedRows} dropped)` : " (kept blank)"} · appended{" "}
                <code className="font-mono">{result.value.outColumn}</code>
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 gap-1.5"
                onClick={() => downloadTable("activity_converted.csv", result.value!.table)}
              >
                <Download className="size-3.5" aria-hidden />
                Download CSV
              </Button>
            </div>
            <TablePreview table={result.value.table} />
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

/* ------------------------------ 6. Split audit ------------------------------ */

function SplitOverlapCard({
  a,
  b,
  keyA,
  keyB,
  onA,
  onB,
  onKeyA,
  onKeyB,
}: {
  a: string;
  b: string;
  keyA: string;
  keyB: string;
  onA: (v: string) => void;
  onB: (v: string) => void;
  onKeyA: (v: string) => void;
  onKeyB: (v: string) => void;
}) {
  const parsedA = useMemo(
    () => (a.trim() ? attempt(() => requireTable(a, "First table")) : { value: null, error: null }),
    [a],
  );
  const parsedB = useMemo(
    () => (b.trim() ? attempt(() => requireTable(b, "Second table")) : { value: null, error: null }),
    [b],
  );
  const colsA = parsedA.value?.columns ?? [];
  const colsB = parsedB.value?.columns ?? [];
  const activeKeyA = colsA.includes(keyA) ? keyA : (colsA[0] ?? "");
  const activeKeyB = colsB.includes(keyB) ? keyB : (colsB[0] ?? "");
  const result = useMemo(() => {
    if (!parsedA.value || !parsedB.value || !activeKeyA || !activeKeyB) {
      return { value: null, error: null };
    }
    return attempt(() =>
      exactOverlapAudit(
        parsedA.value as CsvTable,
        activeKeyA,
        parsedB.value as CsvTable,
        activeKeyB,
      ),
    );
  }, [parsedA.value, parsedB.value, activeKeyA, activeKeyB]);

  return (
    <Card className="overflow-hidden py-0 shadow-sm xl:col-span-2">
      <CardHeader className="border-b bg-muted/30 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ClipboardCheck className="size-4.5" aria-hidden />
          </span>
          <div>
            <CardTitle className="text-base">Exact split-overlap audit</CardTitle>
            <CardDescription className="text-xs">
              Compare an identifier column across two tables (for example train and test files). Exact trimmed
              strings only — not chemical similarity or independence proof.
            </CardDescription>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4 pb-4">
        <div className="grid gap-3 lg:grid-cols-2">
          <div className="space-y-2">
            <CsvTextInput
              id="overlap-a"
              label="First table (e.g. train)"
              value={a}
              onChange={onA}
              onExample={() => onA(SAMPLE_OVERLAP_A)}
            />
            <ColumnSelect
              id="overlap-key-a"
              label="Identifier column (first table)"
              columns={colsA}
              value={activeKeyA}
              onChange={onKeyA}
            />
          </div>
          <div className="space-y-2">
            <CsvTextInput
              id="overlap-b"
              label="Second table (e.g. test)"
              value={b}
              onChange={onB}
              onExample={() => onB(SAMPLE_OVERLAP_B)}
            />
            <ColumnSelect
              id="overlap-key-b"
              label="Identifier column (second table)"
              columns={colsB}
              value={activeKeyB}
              onChange={onKeyB}
            />
          </div>
        </div>
        {parsedA.error ? <ErrorLine message={parsedA.error} /> : null}
        {parsedB.error ? <ErrorLine message={parsedB.error} /> : null}
        {result.error ? <ErrorLine message={result.error} /> : null}
        {result.value ? (
          <>
            <div
              className={
                result.value.nSharedKeys > 0
                  ? "rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-xs"
                  : "rounded-lg border border-primary/30 bg-primary/5 px-3 py-2 text-xs"
              }
            >
              {result.value.nSharedKeys > 0
                ? `${result.value.nSharedKeys} shared key(s) found — ${result.value.overlapRowsA} row(s) in the first table and ${result.value.overlapRowsB} row(s) in the second share an identifier.`
                : "No exact shared identifiers in the chosen columns."}
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <StatChip icon={FileSpreadsheet} label="rows (A / B)" value={`${result.value.rowsA} / ${result.value.rowsB}`} />
              <StatChip icon={Sigma} label="unique keys (A / B)" value={`${result.value.uniqueA} / ${result.value.uniqueB}`} />
              <StatChip icon={Split} label="duplicate keys (A / B)" value={`${result.value.duplicateRowsA} / ${result.value.duplicateRowsB}`} />
              <StatChip icon={ClipboardCheck} label="shared keys" value={result.value.nSharedKeys.toLocaleString("en-US")} />
            </div>
            {result.value.sharedKeys.length > 0 ? (
              <div className="space-y-1.5">
                <p className="text-xs font-medium">Shared keys (first 100)</p>
                <div className="thin-scrollbar max-h-44 overflow-auto rounded-md border">
                  <table className="w-full border-collapse text-left text-[11px]">
                    <thead className="sticky top-0 bg-muted/80">
                      <tr>
                        <th className="border-b px-2 py-1.5 font-medium">key</th>
                        <th className="border-b px-2 py-1.5 font-medium">rows in A</th>
                        <th className="border-b px-2 py-1.5 font-medium">rows in B</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.value.sharedKeys.slice(0, 100).map((row) => (
                        <tr key={row.key} className="odd:bg-muted/20">
                          <td className="px-2 py-1 font-mono">{row.key}</td>
                          <td className="px-2 py-1 font-mono tabular-nums">{row.countA}</td>
                          <td className="px-2 py-1 font-mono tabular-nums">{row.countB}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : null}
            <p className="text-[11px] leading-snug text-muted-foreground">
              Exact matches only: trimming whitespace, case-sensitive, no SMILES parsing or canonicalization. A clean
              result does not prove independence, rule out related compounds or detect leakage inside preprocessing.
              Compare this with <code className="font-mono">pharmaml ml audit-splits</code>.
            </p>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function DataTools() {
  const [restored] = useState(loadState);
  const [state, setState] = useState<DataToolsState>(restored);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      /* quota exceeded or private mode — persistence is optional */
    }
  }, [state]);

  const patch = (p: Partial<DataToolsState>) => setState((prev) => ({ ...prev, ...p }));

  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-primary/20 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
        <strong className="font-medium text-foreground">Browser-side table tools.</strong>{" "}
        These utilities restore the missing data workflows from the retired Playground.py and Studio.py GUIs: audit,
        merge, split, clean, activity conversion and exact split-overlap checks. They run locally in this browser on CSV
        text capped at {MAX_CSV_TEXT.toLocaleString("en-US")} bytes; nothing is uploaded to a server. They are separate
        implementations of the toolkit contracts and do not replace{" "}
        <code className="rounded bg-muted px-1 font-mono text-xs">pharmaml</code>.
      </div>
      <DataAuditCard input={state.auditInput} onChange={(v) => patch({ auditInput: v })} />
      <div className="grid gap-4 xl:grid-cols-2">
        <MergeTablesCard
          a={state.mergeA}
          b={state.mergeB}
          onChangeA={(v) => patch({ mergeA: v })}
          onChangeB={(v) => patch({ mergeB: v })}
        />
        <SplitCsvCard
          input={state.splitInput}
          chunk={state.splitChunk}
          onChangeInput={(v) => patch({ splitInput: v })}
          onChangeChunk={(v) => patch({ splitChunk: v })}
        />
        <CleanTableCard
          input={state.cleanInput}
          dropNonNumeric={state.dropNonNumeric}
          dropRowsWithMissing={state.dropRowsWithMissing}
          dropDuplicateRows={state.dropDuplicateRows}
          onChangeInput={(v) => patch({ cleanInput: v })}
          onToggle={(key, value) => patch({ [key]: value })}
        />
        <ActivityCard
          input={state.activityInput}
          column={state.activityColumn}
          outColumn={state.activityOut}
          unit={state.activityUnit}
          direction={state.activityDirection}
          dropInvalid={state.activityDropInvalid}
          onChange={patch}
        />
      </div>
      <SplitOverlapCard
        a={state.overlapA}
        b={state.overlapB}
        keyA={state.overlapKeyA}
        keyB={state.overlapKeyB}
        onA={(v) => patch({ overlapA: v })}
        onB={(v) => patch({ overlapB: v })}
        onKeyA={(v) => patch({ overlapKeyA: v })}
        onKeyB={(v) => patch({ overlapKeyB: v })}
      />
    </div>
  );
}
