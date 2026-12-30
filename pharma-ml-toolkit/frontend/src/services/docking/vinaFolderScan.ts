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
