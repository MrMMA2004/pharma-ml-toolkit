/**
 * Datasets workspace — the Table tools panel (the installable Windows
 * GUI's twin of the legacy Playground Utilities tab, the retired Studio
 * Table Tools page, and the next-gen web console's "Data & Tables"
 * surface).
 *
 * Six pure browser-side tools over pasted/uploaded CSV text:
 * data audit, row-wise merge, row-chunk split, column/row cleaning,
 * activity-to-pIC50 conversion, and exact split-overlap audit.
 * Nothing leaves the webview; the source tables stay untouched and no
 * backend request is made.
 */

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { saveLocalBlob } from "@/services/artifacts/download";
import { fmtN, useTranslation } from "@/services/i18n";
import {
  appendActivityColumn,
  auditTable,
  cleanTable,
  exactOverlapAudit,
  mergeTables,
  parseCsv,
  requireTable,
  splitTableByRows,
  tableToCsv,
  type ActivityDirection,
  type ActivityUnit,
  type CsvTable,
} from "@/lib/tableTools";

type Tool = "audit" | "merge" | "split" | "clean" | "activity" | "overlap";

interface ResultTable {
  readonly title: string;
  readonly table: CsvTable;
  readonly csvName: string;
}

interface ToolResult {
  readonly summary: string;
  readonly notes: readonly string[];
  readonly tables: readonly ResultTable[];
}

const SAMPLE_A = [
  "compound,smiles,IC50_nM,note",
  "aspirin,CC(=O)Oc1ccccc1C(=O)O,120,control",
  "caffeine,Cn1c(=O)c2c(ncn2C)n(C)c1=O,340,",
  "caffeine,Cn1c(=O)c2c(ncn2C)n(C)c1=O,340,",
].join("\n");

const SAMPLE_B = [
  "compound,smiles,IC50_nM",
  "naproxen,COc1ccc2cc(C(C)C(=O)O)ccc2c1,85",
  "aspirin,CC(=O)Oc1ccccc1C(=O)O,120",
].join("\n");

/** Show a number with a compact, bounded representation (or an em dash). */
function fmtNumber(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "—";
  return Number(value.toPrecision(6)).toString();
}

function columnsOf(text: string): string[] {
  try {
    const table = parseCsv(text);
    return table.rows.length > 0 ? table.columns : [];
  } catch {
    return [];
  }
}

function downloadCsv(filename: string, table: CsvTable): void {
  saveLocalBlob(
    filename,
    new Blob([tableToCsv(table)], { type: "text/csv;charset=utf-8" }),
  );
}

function PreviewTable({
  table,
  maxRows = 20,
}: {
  readonly table: CsvTable;
  readonly maxRows?: number;
}) {
  const { t } = useTranslation();
  const s = t.datasetsTableTools;
  if (table.columns.length === 0 || table.rows.length === 0) {
    return (
      <p className="text-xs text-[var(--color-muted-foreground)]">{s.noRows}</p>
    );
  }
  const shown = table.rows.slice(0, maxRows);
  return (
    <div className="mt-1 overflow-hidden rounded-md border border-[var(--color-border)]">
      <div className="max-h-64 overflow-auto">
        <table className="w-full border-collapse text-[11px]">
          <thead className="sticky top-0 bg-[var(--color-muted)]">
            <tr>
              {table.columns.map((name) => (
                <th
                  key={name}
                  scope="col"
                  className="px-2 py-1 text-left font-semibold"
                >
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((row, index) => (
              <tr
                key={index}
                className="border-t border-[var(--color-border)]"
              >
                {table.columns.map((_, col) => (
                  <td
                    key={col}
                    className="px-2 py-1 font-mono"
                  >
                    {row[col] ?? ""}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {table.rows.length > shown.length ? (
        <p className="border-t border-[var(--color-border)] px-2 py-1 text-[11px] text-[var(--color-muted-foreground)]">
          {shown.length} / {table.rows.length}
        </p>
      ) : null}
    </div>
  );
}

export function TableToolsPanel() {
  const { t } = useTranslation();
  const s = t.datasetsTableTools;

  const [tool, setTool] = useState<Tool>("audit");
  const [tableAText, setTableAText] = useState(SAMPLE_A);
  const [tableBText, setTableBText] = useState(SAMPLE_B);
  const [chunkRows, setChunkRows] = useState("2");
  const [dropNonNumeric, setDropNonNumeric] = useState(true);
  const [dropMissing, setDropMissing] = useState(false);
  const [dropDuplicate, setDropDuplicate] = useState(true);
  const [sourceColumn, setSourceColumn] = useState("");
  const [outputColumn, setOutputColumn] = useState("pIC50");
  const [direction, setDirection] = useState<ActivityDirection>("to_pic50");
  const [unit, setUnit] = useState<ActivityUnit>("nM");
  const [keyColumnA, setKeyColumnA] = useState("");
  const [keyColumnB, setKeyColumnB] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ToolResult | null>(null);

  const columnsA = useMemo(() => columnsOf(tableAText), [tableAText]);
  const columnsB = useMemo(() => columnsOf(tableBText), [tableBText]);

  const needsTableB = tool === "merge" || tool === "overlap";
  const showActivityControls = tool === "activity";
  const showCleanControls = tool === "clean";
  const showSplitControls = tool === "split";
  const showOverlapControls = tool === "overlap";

  function resetResult(): void {
    setResult(null);
    setError(null);
  }

  async function loadFileIntoTableA(file: File | undefined): Promise<void> {
    if (!file) return;
    try {
      const text = await file.text();
      setTableAText(text);
      resetResult();
    } catch (caught: unknown) {
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }

  function handleRun(): void {
    resetResult();
    try {
      if (tableAText.trim() === "") throw new Error(s.needTable);
      const tableA = requireTable(tableAText, s.tableALabel);

      if (tool === "audit") {
        const audit = auditTable(tableA);
        const columnRows = audit.columnAudits.map((c) => [
          c.name,
          c.kind === "numeric" ? s.numericKind : s.categoricalKind,
          String(c.missing),
          String(c.unique),
          fmtNumber(c.min),
          fmtNumber(c.mean),
          fmtNumber(c.median),
          fmtNumber(c.max),
        ]);
        setResult({
          summary: fmtN(s.auditSummaryTemplate, [
            String(audit.rows),
            String(audit.columns),
            String(audit.numericColumns),
            String(audit.categoricalColumns),
            String(audit.missingCells),
            String(audit.duplicateRows),
          ]),
          notes: [],
          tables: [
            {
              title: s.auditColumnsTitle,
              csvName: "table-audit-columns.csv",
              table: {
                columns: [
                  s.columnName,
                  s.columnKind,
                  s.columnMissing,
                  s.columnUnique,
                  s.columnMin,
                  s.columnMean,
                  s.columnMedian,
                  s.columnMax,
                ],
                rows: columnRows,
              },
            },
            { title: s.previewTitle, csvName: "table-audit-preview.csv", table: tableA },
          ],
        });
        return;
      }

      if (tool === "merge") {
        const inputs: CsvTable[] = [tableA];
        if (tableBText.trim() !== "") {
          inputs.push(requireTable(tableBText, s.tableBLabel));
        }
        const merged = mergeTables(inputs);
        setResult({
          summary: fmtN(s.mergeSummaryTemplate, [
            String(inputs.length),
            String(merged.table.rows.length),
            String(merged.table.columns.length),
            merged.addedColumns.length > 0
              ? merged.addedColumns.join(", ")
              : s.addedNone,
          ]),
          notes: [],
          tables: [
            { title: s.previewTitle, csvName: "merged-tables.csv", table: merged.table },
          ],
        });
        return;
      }

      if (tool === "split") {
        const chunk = Number.parseInt(chunkRows, 10);
        if (!Number.isFinite(chunk) || chunk < 1) {
          throw new Error("Rows per part must be a positive integer.");
        }
        const parts = splitTableByRows(tableA, chunk);
        setResult({
          summary: fmtN(s.splitSummaryTemplate, [
            String(parts.length),
            String(chunk),
          ]),
          notes: [],
          tables: parts.map((part) => ({
            title: `${fmtN(s.partTitleTemplate, [String(part.index)])} — ${fmtN(
              s.partRowsTemplate,
              [String(part.rowCount)],
            )}`,
            csvName: `part-${part.index}.csv`,
            table: part.table,
          })),
        });
        return;
      }

      if (tool === "clean") {
        const cleaned = cleanTable(tableA, {
          dropNonNumeric: dropNonNumeric,
          dropRowsWithMissing: dropMissing,
          dropDuplicateRows: dropDuplicate,
        });
        setResult({
          summary: fmtN(s.cleanSummaryTemplate, [
            String(cleaned.droppedRows),
            String(cleaned.removedColumns.length),
            String(cleaned.table.rows.length),
            String(cleaned.table.columns.length),
          ]),
          notes:
            cleaned.removedColumns.length > 0
              ? [
                  fmtN(s.cleanRemovedColumnsTemplate, [
                    cleaned.removedColumns.join(", "),
                  ]),
                ]
              : [],
          tables: [
            { title: s.previewTitle, csvName: "cleaned-table.csv", table: cleaned.table },
          ],
        });
        return;
      }

      if (tool === "activity") {
        if (sourceColumn === "") {
          throw new Error(`${s.sourceColumnLabel}: ${s.selectColumnOption}`);
        }
        if (outputColumn.trim() === "") {
          throw new Error(`${s.outputColumnLabel} must be non-empty.`);
        }
        const converted = appendActivityColumn(tableA, sourceColumn, {
          outColumn: outputColumn,
          direction: direction,
          unit: unit,
        });
        setResult({
          summary: fmtN(s.activitySummaryTemplate, [
            String(converted.converted),
            String(converted.invalid),
            converted.outColumn,
          ]),
          notes: [],
          tables: [
            {
              title: s.previewTitle,
              csvName: "activity-converted.csv",
              table: converted.table,
            },
          ],
        });
        return;
      }

      // overlap
      if (tableBText.trim() === "") {
        throw new Error(`${s.tableBLabel}: ${s.needTable}`);
      }
      const tableB = requireTable(tableBText, s.tableBLabel);
      if (keyColumnA === "") {
        throw new Error(`${s.keyColumnALabel}: ${s.selectColumnOption}`);
      }
      if (keyColumnB === "") {
        throw new Error(`${s.keyColumnBLabel}: ${s.selectColumnOption}`);
      }
      const audit = exactOverlapAudit(tableA, keyColumnA, tableB, keyColumnB);
      setResult({
        summary: fmtN(s.overlapSummaryTemplate, [
          String(audit.nSharedKeys),
          String(audit.overlapRowsA),
          String(audit.overlapRowsB),
        ]),
        notes: [s.overlapNote],
        tables: [
          {
            title: s.sharedKeysTitle,
            csvName: "shared-keys.csv",
            table: {
              columns: [s.sharedKeyColumn, s.sharedCountAColumn, s.sharedCountBColumn],
              rows: audit.sharedKeys.map((row) => [
                row.key,
                String(row.countA),
                String(row.countB),
              ]),
            },
          },
        ],
      });
    } catch (caught: unknown) {
      setResult(null);
      setError(
        `${s.errorPrefix}${caught instanceof Error ? caught.message : String(caught)}`,
      );
    }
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

      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.toolLabel}
          <select
            aria-label={s.toolLabel}
            value={tool}
            onChange={(event) => {
              setTool(event.target.value as Tool);
              resetResult();
            }}
            className="mt-1 block w-60 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
          >
            <option value="audit">{s.toolAuditOption}</option>
            <option value="merge">{s.toolMergeOption}</option>
            <option value="split">{s.toolSplitOption}</option>
            <option value="clean">{s.toolCleanOption}</option>
            <option value="activity">{s.toolActivityOption}</option>
            <option value="overlap">{s.toolOverlapOption}</option>
          </select>
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.fileUploadLabel}
          <input
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
            aria-label={s.fileUploadLabel}
            onChange={(event) => {
              void loadFileIntoTableA(event.target.files?.[0]);
            }}
            className="mt-1 block w-full text-xs"
          />
        </label>
      </div>

      <div className="mt-3 grid gap-3 md:grid-cols-2">
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.tableALabel}
          <textarea
            aria-label={s.tableALabel}
            value={tableAText}
            onChange={(event) => setTableAText(event.target.value)}
            placeholder={s.tableAPlaceholder}
            rows={6}
            spellCheck={false}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
          />
        </label>
        <label className="text-xs text-[var(--color-muted-foreground)]">
          {s.tableBLabel}
          <textarea
            aria-label={s.tableBLabel}
            value={tableBText}
            onChange={(event) => setTableBText(event.target.value)}
            placeholder={s.tableBPlaceholder}
            rows={6}
            spellCheck={false}
            className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
          />
        </label>
      </div>
      {needsTableB ? (
        <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
          {s.tableBNote}
        </p>
      ) : null}

      {showSplitControls ? (
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {s.splitRowsLabel}
            <input
              type="number"
              min={1}
              aria-label={s.splitRowsLabel}
              value={chunkRows}
              onChange={(event) => setChunkRows(event.target.value)}
              className="mt-1 w-24 rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
            />
          </label>
        </div>
      ) : null}

      {showCleanControls ? (
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
            <input
              type="checkbox"
              checked={dropNonNumeric}
              onChange={(event) => setDropNonNumeric(event.target.checked)}
              className="h-4 w-4"
            />
            {s.cleanDropNonNumericLabel}
          </label>
          <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
            <input
              type="checkbox"
              checked={dropMissing}
              onChange={(event) => setDropMissing(event.target.checked)}
              className="h-4 w-4"
            />
            {s.cleanDropMissingLabel}
          </label>
          <label className="flex items-center gap-2 text-xs text-[var(--color-muted-foreground)]">
            <input
              type="checkbox"
              checked={dropDuplicate}
              onChange={(event) => setDropDuplicate(event.target.checked)}
              className="h-4 w-4"
            />
            {s.cleanDropDuplicateLabel}
          </label>
        </div>
      ) : null}

      {showActivityControls ? (
        <div className="mt-3 grid gap-3 md:grid-cols-5">
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {s.sourceColumnLabel}
            <select
              aria-label={s.sourceColumnLabel}
              value={sourceColumn}
              onChange={(event) => setSourceColumn(event.target.value)}
              className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
            >
              <option value="">{s.selectColumnOption}</option>
              {columnsA.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {s.directionLabel}
            <select
              aria-label={s.directionLabel}
              value={direction}
              onChange={(event) =>
                setDirection(event.target.value as ActivityDirection)
              }
              className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
            >
              <option value="to_pic50">{s.directionToPic50Option}</option>
              <option value="from_pic50">{s.directionFromPic50Option}</option>
            </select>
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {s.unitLabel}
            <select
              aria-label={s.unitLabel}
              value={unit}
              onChange={(event) => setUnit(event.target.value as ActivityUnit)}
              className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
            >
              {(["M", "mM", "uM", "nM", "pM"] as const).map((value) => (
                <option key={value} value={value}>
                  {value}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {s.outputColumnLabel}
            <input
              type="text"
              aria-label={s.outputColumnLabel}
              value={outputColumn}
              onChange={(event) => setOutputColumn(event.target.value)}
              className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
            />
          </label>
        </div>
      ) : null}

      {showOverlapControls ? (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {s.keyColumnALabel}
            <select
              aria-label={s.keyColumnALabel}
              value={keyColumnA}
              onChange={(event) => setKeyColumnA(event.target.value)}
              className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
            >
              <option value="">{s.selectColumnOption}</option>
              {columnsA.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {s.keyColumnBLabel}
            <select
              aria-label={s.keyColumnBLabel}
              value={keyColumnB}
              onChange={(event) => setKeyColumnB(event.target.value)}
              className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
            >
              <option value="">{s.selectColumnOption}</option>
              {columnsB.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </div>
      ) : null}

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button size="sm" onClick={() => handleRun()}>
          {s.runButton}
        </Button>
      </div>

      {error !== null ? (
        <p role="alert" className="mt-2 text-xs text-[var(--color-destructive)]">
          {error}
        </p>
      ) : null}

      {result !== null ? (
        <div className="mt-3 rounded-md border border-[var(--color-border)] bg-[var(--color-muted)]/40 p-3">
          <p role="status" className="text-xs text-[var(--color-muted-foreground)]">
            {result.summary}
          </p>
          {result.notes.map((note, index) => (
            <p
              key={index}
              className="mt-1 text-[11px] text-[var(--color-muted-foreground)]"
            >
              {note}
            </p>
          ))}
          {result.tables.map((entry, index) => (
            <div key={`${entry.csvName}-${index}`} className="mt-3">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  {entry.title}
                </p>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => downloadCsv(entry.csvName, entry.table)}
                >
                  {s.downloadCsvButton}
                </Button>
              </div>
              <PreviewTable table={entry.table} />
            </div>
          ))}
        </div>
      ) : null}
    </section>
  );
}
