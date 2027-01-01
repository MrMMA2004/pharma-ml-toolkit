import { invoke, isTauri } from "@tauri-apps/api/core";

export interface VinaFolderLogFile {
  readonly relativePath: string;
  readonly byteLength: number;
  readonly content: string;
}

export interface VinaFolderScanOutcome {
  readonly selected: boolean;
  readonly rootLabel: string | null;
  readonly scannedEntries: number;
  readonly logCount: number;
  readonly skippedLinks: number;
  readonly totalBytes: number;
  readonly files: readonly VinaFolderLogFile[];
}

export async function pickVinaFolderLogs(): Promise<VinaFolderScanOutcome> {
  if (!isTauri()) {
    throw new Error("Recursive Vina folder scanning is available in the installed PharmaML Studio desktop app.");
  }
  return invoke<VinaFolderScanOutcome>("pick_vina_folder_logs");
}


/**
 * Ranked summary of one locally scanned Vina log. This is a bounded,
 * UI-facing summary of the same two records understood by
 * pharmaml.docking.parse_vina_output: Vina pose-table rows and
 * "REMARK VINA RESULT" records. The backend parser remains authoritative
 * when a user opens a selected log in the full docking parser.
 */
export interface VinaFolderSummaryRow {
  readonly ligand: string;
  readonly log: string;
  readonly bestAffinity: number | null;
  readonly nPoses: number;
}

/** Parse the score-bearing records understood by the Python Vina parser. */
function parseVinaSummary(content: string): readonly number[] {
  const affinities: number[] = [];
  const tableRow = /^\s+(\d+)\s+([-+]?\d+(?:\.\d*)?(?:[eE][-+]?\d+)?)\s+(\d+(?:\.\d*)?(?:[eE][-+]?\d+)?)\s+(\d+(?:\.\d*)?(?:[eE][-+]?\d+)?)\s*$/;

  for (const line of content.split(/\r?\n/)) {
    // Keep the same parser guard: pathological long lines are ignored.
    if (line.length > 512) continue;

    if (line.startsWith("REMARK VINA RESULT") || line.startsWith("VINA RESULT")) {
      const payload = line.slice(line.lastIndexOf(":") + 1).trim();
      const fields = payload === "" ? [] : payload.split(/\s+/);
      if (fields.length >= 3) {
        const affinity = Number(fields[0]);
        const rmsdLb = Number(fields[1]);
        const rmsdUb = Number(fields[2]);
        if (Number.isFinite(affinity) && Number.isFinite(rmsdLb) && Number.isFinite(rmsdUb)) {
          affinities.push(affinity);
        }
      }
      // A malformed REMARK is ignored, not reinterpreted as a table row.
      continue;
    }

    const match = tableRow.exec(line);
    if (match === null) continue;
    const affinity = Number(match[2]);
    if (Number.isFinite(affinity)) affinities.push(affinity);
  }

  return affinities;
}

/**
 * Rank selected desktop log files best-affinity-first. Crashed or
 * interrupted logs remain visible with null affinity and zero poses.
 * Input paths are relative paths from the Tauri picker, never absolute.
 */
export function summarizeVinaFolderLogs(
  files: readonly VinaFolderLogFile[],
): VinaFolderSummaryRow[] {
  const rows = files.map((file, index) => {
    const basename = file.relativePath.split(/[\\/]/).pop() ?? file.relativePath;
    const ligand = basename.replace(/\.[^.]+$/, "");
    const affinities = parseVinaSummary(file.content);
    return {
      index,
      row: {
        ligand,
        log: file.relativePath,
        bestAffinity: affinities.length > 0 ? Math.min(...affinities) : null,
        nPoses: affinities.length,
      },
    };
  });

  rows.sort((left, right) => {
    const a = left.row.bestAffinity;
    const b = right.row.bestAffinity;
    if (a === null && b === null) return left.index - right.index;
    if (a === null) return 1;
    if (b === null) return -1;
    return a - b || left.index - right.index;
  });
  return rows.map(({ row }) => row);
}

/** Protect spreadsheet consumers from formula execution in path/name text. */
function safeSpreadsheetText(value: string): string {
  const normalized = value.replace(/[\r\n\u0000]/g, " ");
  return /^[\s]*[=+\-@]/.test(normalized) ? `'${normalized}` : normalized;
}

/** Rows for the registered CSV artifact; log contents are never exported. */
export function vinaFolderExportRows(
  rows: readonly VinaFolderSummaryRow[],
): Record<string, unknown>[] {
  return rows.map((row) => ({
    ligand: safeSpreadsheetText(row.ligand),
    log: safeSpreadsheetText(row.log),
    best_affinity: row.bestAffinity,
    n_poses: row.nPoses,
  }));
}
