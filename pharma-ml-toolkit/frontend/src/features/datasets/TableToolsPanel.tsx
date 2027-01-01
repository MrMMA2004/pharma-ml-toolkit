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
import { DOCX_MIME, buildDocxTable } from "@/lib/docx";
import { saveLocalBlob } from "@/services/artifacts/download";
import { fmtN, useTranslation } from "@/services/i18n";
import {
  appendActivityColumn,
  auditTable,
  campaignFilePlan,
  cleanTable,
  exactOverlapAudit,
  mergeTables,
  parseCsv,
  reindexTableByNumber,
  requireTable,
  splitTableByRows,
  tableToCsv,
  type ActivityDirection,
  type ActivityUnit,
  type CsvTable,
} from "@/lib/tableTools";

type Tool =
  | "audit"
  | "merge"
  | "split"
  | "clean"
  | "activity"
  | "overlap"
  | "campaign"
  | "reindex";

interface ResultTable {
  readonly title: string;
  readonly table: CsvTable;
  readonly csvName: string;
}

interface ResultJson {
  readonly filename: string;
  readonly content: string;
}

interface ToolResult {
  readonly summary: string;
  readonly notes: readonly string[];
  readonly tables: readonly ResultTable[];
  readonly json?: ResultJson;
}

const FOLDER_MERGE_MAX_FILES = 30;
const FOLDER_MERGE_MAX_FILE_BYTES = 1024 * 1024;
const DIRECTORY_INPUT_PROPS = { webkitdirectory: "" } as Record<string, string>;
const MERGE_FILE_ACCEPT =
  ".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain";

function relativeFilePath(file: File): string {
  return (
    (file as File & { readonly webkitRelativePath?: string }).webkitRelativePath ??
    ""
  );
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

const SAMPLE_CAMPAIGN_FILES = [
  "ligand_A/r.dlg",
  "ligand_A/r.log",
  "ligand_B/r.dlg",
  "ligand_B/old.bak",
  "ligand_C/tmp.part",
].join("\n");

type CampaignOperationOption =
  | "list"
  | "collect"
  | "distribute"
  | "delete"
  | "cleanup";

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

function downloadDocx(filename: string, title: string, table: CsvTable): void {
  const bytes = buildDocxTable(table, { title });
  saveLocalBlob(
    filename.replace(/\.csv$/i, ".docx"),
    new Blob([new Uint8Array(bytes)], { type: DOCX_MIME }),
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
  const [extraTables, setExtraTables] = useState<string[]>([]);
  const [campaignFilesText, setCampaignFilesText] = useState(SAMPLE_CAMPAIGN_FILES);
  const [campaignOperation, setCampaignOperation] =
    useState<CampaignOperationOption>("collect");
  const [campaignExtension, setCampaignExtension] = useState(".dlg");
  const [campaignPattern, setCampaignPattern] = useState("");
  const [campaignPrefix, setCampaignPrefix] = useState("collected");
  const [campaignNamed, setCampaignNamed] = useState("old.bak");
  const [campaignSubfolders, setCampaignSubfolders] = useState("batch_1\nbatch_2");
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
  const [reindexColumn, setReindexColumn] = useState("");
  const [reindexStart, setReindexStart] = useState("0");
  const [reindexStop, setReindexStop] = useState("300");
  const [reindexPattern, setReindexPattern] = useState("([0-9]+)");
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ToolResult | null>(null);

  const columnsA = useMemo(() => columnsOf(tableAText), [tableAText]);
  const columnsB = useMemo(() => columnsOf(tableBText), [tableBText]);

  const needsTableB = tool === "merge" || tool === "overlap";
  const showActivityControls = tool === "activity";
  const showCleanControls = tool === "clean";
  const showSplitControls = tool === "split";
  const showOverlapControls = tool === "overlap";
  const showCampaignControls = tool === "campaign";
  const showTableInputs = tool !== "campaign";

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

  async function loadMergeFiles(
    files: FileList | null,
    fromFolder = false,
  ): Promise<void> {
    const candidates = Array.from(files ?? []);
    if (candidates.length === 0) return;

    const warnings: string[] = [];
    let picked = candidates;
    if (fromFolder) {
      // Folder selection is recursive in WebView2. A stable relative-path
      // order keeps Table A / B assignment reproducible across Windows runs.
      picked = [...candidates].sort((a, b) =>
        (relativeFilePath(a) || a.name).localeCompare(
          relativeFilePath(b) || b.name,
          "en",
        ),
      );

      const supported = picked.filter((file) =>
        /\.(csv|tsv|txt)$/i.test(file.name),
      );
      const unsupportedCount = picked.length - supported.length;
      if (unsupportedCount > 0) {
        warnings.push(
          `${unsupportedCount} non-CSV/TSV/TXT file(s) skipped.`,
        );
      }

      const withinSize = supported.filter(
        (file) => file.size <= FOLDER_MERGE_MAX_FILE_BYTES,
      );
      const oversizedCount = supported.length - withinSize.length;
      if (oversizedCount > 0) {
        warnings.push(
          `${oversizedCount} file(s) larger than 1 MiB skipped.`,
        );
      }

      picked = withinSize.slice(0, FOLDER_MERGE_MAX_FILES);
      if (withinSize.length > FOLDER_MERGE_MAX_FILES) {
        warnings.push(
          `Only the first ${FOLDER_MERGE_MAX_FILES} files in relative-path order were loaded.`,
        );
      }
      if (picked.length === 0) {
        resetResult();
        setError(
          "No supported CSV, TSV, or TXT files within the 1 MiB limit were found in the selected folder.",
        );
        return;
      }
    }

    try {
      const texts = await Promise.all(picked.map((file) => file.text()));
      resetResult();
      setTableAText(texts[0] ?? "");
      setTableBText(texts[1] ?? "");
      setExtraTables(texts.slice(2));
      if (warnings.length > 0) setError(warnings.join(" "));
    } catch (caught: unknown) {
      resetResult();
      setError(caught instanceof Error ? caught.message : String(caught));
    }
  }

  function extraTableLabel(index: number): string {
    const position = index + 2;
    const letter =
      position < 26 ? String.fromCharCode(65 + position) : String(position + 1);
    return fmtN(s.tableExtraLabelTemplate, [letter]);
  }

  function handleRun(): void {
    resetResult();
    try {
      if (tool === "campaign") {
        const files = campaignFilesText
          .split(/\r?\n/)
          .map((line) => line.trim())
          .filter((line) => line.length > 0);
        const plan = campaignFilePlan(files, campaignOperation, {
          extension: campaignExtension,
          pattern: campaignPattern,
          prefix: campaignPrefix,
          named: campaignNamed,
          subfolders: campaignSubfolders,
        });
        const operationLabel: Record<CampaignOperationOption, string> = {
          list: s.campaignListOption,
          collect: s.campaignCollectOption,
          distribute: s.campaignDistributeOption,
          delete: s.campaignDeleteOption,
          cleanup: s.campaignCleanupOption,
        };
        setResult({
          summary: fmtN(s.campaignSummaryTemplate, [
            String(plan.matched.length),
            String(plan.planned.length),
            String(plan.totalInput),
          ]),
          notes: [
            `${operationLabel[plan.operation]}: ${s.campaignNote}`,
            ...plan.notes.slice(1),
          ],
          tables: [
            {
              title: s.campaignPlanTitle,
              csvName: "campaign-file-plan.csv",
              table: {
                columns: [
                  s.campaignActionColumn,
                  s.campaignSourceColumn,
                  s.campaignTargetColumn,
                  s.campaignReasonColumn,
                ],
                rows: plan.planned.map((entry) => [
                  entry.action,
                  entry.source ?? "",
                  entry.target ?? "",
                  entry.reason,
                ]),
              },
            },
          ],
          json: {
            filename: "campaign-file-plan.json",
            content: JSON.stringify(plan, null, 2),
          },
        });
        return;
      }

      if (tableAText.trim() === "") throw new Error(s.needTable);
      const tableA = requireTable(tableAText, s.tableALabel);

      if (tool === "reindex") {
        if (reindexStart.trim() === "" || reindexStop.trim() === "") {
          throw new Error("Start and stop values are required.");
        }
        const start = Number(reindexStart);
        const stop = Number(reindexStop);
        const dense = reindexTableByNumber(
          tableA,
          reindexColumn,
          start,
          stop,
          reindexPattern,
        );
        setResult({
          summary:
            "Dense range " +
            start +
            "–" +
            stop +
            " · " +
            dense.mappedRows +
            " mapped row(s) · " +
            dense.missingRows +
            " gap row(s)",
          notes: [
            dense.unparsedRows +
              " row(s) with no number match were excluded.",
            dense.outOfRangeRows +
              " row(s) were outside the selected range and excluded.",
            dense.duplicateRows +
              " duplicate number(s) were excluded; the first input row was kept.",
            "The " +
              JSON.stringify(dense.table.columns[0]) +
              " column preserves the dense numeric key, including gap rows.",
          ],
          tables: [
            {
              title: "Reindexed docking results",
              csvName: "reindexed-docking-results.csv",
              table: dense.table,
            },
          ],
        });
        return;
      }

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
        extraTables.forEach((text, index) => {
          if (text.trim() !== "") {
            inputs.push(requireTable(text, extraTableLabel(index)));
          }
        });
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
            <option value="campaign">{s.toolCampaignOption}</option>
            <option value="reindex">Reindex sparse docking results</option>
          </select>
        </label>
        {showTableInputs ? (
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
        ) : null}
        {tool === "merge" ? (
          <div className="grid gap-2 md:grid-cols-2">
            <label className="text-xs text-[var(--color-muted-foreground)]">
              {s.mergeFilesLabel}
              <input
                type="file"
                multiple
                accept={MERGE_FILE_ACCEPT}
                aria-label={s.mergeFilesLabel}
                onChange={(event) => {
                  void loadMergeFiles(event.target.files);
                  event.target.value = "";
                }}
                className="mt-1 block w-full text-xs"
              />
            </label>
            <label className="text-xs text-[var(--color-muted-foreground)]">
              Choose a folder of CSV/TSV/TXT files
              <input
                type="file"
                multiple
                accept={MERGE_FILE_ACCEPT}
                aria-label="Choose a folder of CSV/TSV/TXT files"
                {...DIRECTORY_INPUT_PROPS}
                onChange={(event) => {
                  void loadMergeFiles(event.target.files, true);
                  event.target.value = "";
                }}
                className="mt-1 block w-full text-xs"
              />
              <span className="mt-1 block text-[11px]">
                Includes nested folders; loads in relative-path order, up to 30 files and 1 MiB per file.
              </span>
            </label>
          </div>
        ) : null}
      </div>

      {showTableInputs ? (
        <>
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
            {needsTableB ? (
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
            ) : null}
            {tool === "merge" ? extraTables.map((text, index) => {
              const label = extraTableLabel(index);
              return (
                <div key={index} className="grid gap-1">
                  <label className="text-xs text-[var(--color-muted-foreground)]">
                    {label}
                    <textarea
                      aria-label={label}
                      value={text}
                      onChange={(event) =>
                        setExtraTables((current) =>
                          current.map((item, i) =>
                            i === index ? event.target.value : item,
                          ),
                        )
                      }
                      placeholder={s.tableExtraPlaceholder}
                      rows={6}
                      spellCheck={false}
                      className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                    />
                  </label>
                  <div>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() =>
                        setExtraTables((current) =>
                          current.filter((_, i) => i !== index),
                        )
                      }
                    >
                      {s.removeTableButton}
                    </Button>
                  </div>
                </div>
              );
            }) : null}
          </div>
          {tool === "reindex" ? (
            <div className="mt-3 grid gap-3 rounded-md border border-[var(--color-border)] p-3 md:grid-cols-2">
              <div className="md:col-span-2">
                <p className="text-xs font-medium text-[var(--color-foreground)]">
                  Reindex sparse docking results
                </p>
                <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
                  Extract the first captured number from each row and expand the inclusive range. Unmatched, out-of-range and duplicate rows are counted in the report.
                </p>
              </div>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                Number column
                <select
                  aria-label="Number column"
                  value={reindexColumn}
                  onChange={(event) => setReindexColumn(event.target.value)}
                  className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
                >
                  <option value="">Choose a column</option>
                  {columnsA.map((column) => (
                    <option key={column} value={column}>{column}</option>
                  ))}
                </select>
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                Start (inclusive)
                <input
                  type="number"
                  min="0"
                  step="1"
                  aria-label="Start (inclusive)"
                  value={reindexStart}
                  onChange={(event) => setReindexStart(event.target.value)}
                  className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)]">
                Stop (inclusive)
                <input
                  type="number"
                  min="0"
                  step="1"
                  aria-label="Stop (inclusive)"
                  value={reindexStop}
                  onChange={(event) => setReindexStop(event.target.value)}
                  className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                />
              </label>
              <label className="text-xs text-[var(--color-muted-foreground)] md:col-span-2">
                Number pattern (first capture group)
                <input
                  type="text"
                  aria-label="Number pattern (first capture group)"
                  value={reindexPattern}
                  onChange={(event) => setReindexPattern(event.target.value)}
                  className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
                />
              </label>
            </div>
          ) : null}
          {tool === "merge" ? (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setExtraTables((current) => [...current, ""])}
              >
                {s.addTableButton}
              </Button>
              <p className="text-[11px] text-[var(--color-muted-foreground)]">
                {s.mergeFilesNote}
              </p>
            </div>
          ) : null}
          {needsTableB ? (
            <p className="mt-1 text-[11px] text-[var(--color-muted-foreground)]">
              {s.tableBNote}
            </p>
          ) : null}
        </>
      ) : null}

      {showCampaignControls ? (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          <label className="text-xs text-[var(--color-muted-foreground)] md:col-span-2">
            {s.campaignFilesLabel}
            <textarea
              aria-label={s.campaignFilesLabel}
              value={campaignFilesText}
              onChange={(event) => setCampaignFilesText(event.target.value)}
              rows={6}
              spellCheck={false}
              className="mt-1 w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
            />
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {s.campaignOperationLabel}
            <select
              aria-label={s.campaignOperationLabel}
              value={campaignOperation}
              onChange={(event) =>
                setCampaignOperation(event.target.value as CampaignOperationOption)
              }
              className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 text-xs"
            >
              <option value="list">{s.campaignListOption}</option>
              <option value="collect">{s.campaignCollectOption}</option>
              <option value="distribute">{s.campaignDistributeOption}</option>
              <option value="delete">{s.campaignDeleteOption}</option>
              <option value="cleanup">{s.campaignCleanupOption}</option>
            </select>
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {s.campaignExtensionLabel}
            <input
              type="text"
              aria-label={s.campaignExtensionLabel}
              value={campaignExtension}
              onChange={(event) => setCampaignExtension(event.target.value)}
              className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
            />
          </label>
          <label className="text-xs text-[var(--color-muted-foreground)]">
            {s.campaignPatternLabel}
            <input
              type="text"
              aria-label={s.campaignPatternLabel}
              value={campaignPattern}
              onChange={(event) => setCampaignPattern(event.target.value)}
              className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
            />
          </label>
          {campaignOperation === "collect" ? (
            <label className="text-xs text-[var(--color-muted-foreground)]">
              {s.campaignPrefixLabel}
              <input
                type="text"
                aria-label={s.campaignPrefixLabel}
                value={campaignPrefix}
                onChange={(event) => setCampaignPrefix(event.target.value)}
                className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
              />
            </label>
          ) : null}
          {campaignOperation === "distribute" ? (
            <label className="text-xs text-[var(--color-muted-foreground)]">
              {s.campaignSubfoldersLabel}
              <input
                type="text"
                aria-label={s.campaignSubfoldersLabel}
                value={campaignSubfolders}
                onChange={(event) => setCampaignSubfolders(event.target.value)}
                className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
              />
            </label>
          ) : null}
          {campaignOperation === "delete" ? (
            <label className="text-xs text-[var(--color-muted-foreground)]">
              {s.campaignNamedLabel}
              <input
                type="text"
                aria-label={s.campaignNamedLabel}
                value={campaignNamed}
                onChange={(event) => setCampaignNamed(event.target.value)}
                className="mt-1 block w-full rounded-md border border-[var(--color-border)] bg-[var(--color-background)] px-2 py-1.5 font-mono text-xs"
              />
            </label>
          ) : null}
        </div>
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
          {showCampaignControls ? s.campaignRunButton : s.runButton}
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
          {result.json !== undefined ? (
            <div className="mt-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  saveLocalBlob(
                    result.json!.filename,
                    new Blob([result.json!.content], {
                      type: "application/json;charset=utf-8",
                    }),
                  )
                }
              >
                {s.campaignDownloadJsonButton}
              </Button>
            </div>
          ) : null}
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
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    downloadDocx(entry.csvName, entry.title, entry.table)
                  }
                >
                  {s.downloadDocxButton}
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
