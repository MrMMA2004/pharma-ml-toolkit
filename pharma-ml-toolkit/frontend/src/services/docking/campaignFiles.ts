import { api } from "@/services/api/client";
import { parseArtifactView, type ArtifactView } from "@/services/artifacts/client";

export type CampaignFileOperation =
  | "collect"
  | "list"
  | "distribute"
  | "delete_named"
  | "cleanup"
  | "reindex";

export type CampaignFileOptions = Readonly<Record<string, unknown>>;

export interface CampaignFileResult {
  readonly operation: CampaignFileOperation;
  readonly action: "preview" | "execute";
  readonly source_filename: string;
  readonly source_bytes: number;
  readonly extracted_files: number;
  readonly summary: string;
  readonly rows: readonly Readonly<Record<string, unknown>>[];
  readonly metrics: Readonly<Record<string, number | string | boolean>>;
  readonly output_bytes?: number;
  readonly artifact?: ArtifactView;
}

function object(raw: unknown, label: string): Record<string, unknown> {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error(label + " is not an object");
  }
  return raw as Record<string, unknown>;
}

function string(raw: unknown, label: string): string {
  if (typeof raw !== "string") throw new Error(label + " is not a string");
  return raw;
}

function number(raw: unknown, label: string): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    throw new Error(label + " is not a finite number");
  }
  return raw;
}

function record(raw: unknown, label: string): Readonly<Record<string, unknown>> {
  return object(raw, label);
}

export const campaignFilesApi = {
  async run(options: {
    readonly file: File;
    readonly operation: CampaignFileOperation;
    readonly action: "preview" | "execute";
    readonly options: CampaignFileOptions;
  }): Promise<CampaignFileResult> {
    const form = new FormData();
    form.set("file", options.file);
    form.set("operation", options.operation);
    form.set("action", options.action);
    form.set("options_json", JSON.stringify(options.options));
    const raw = object(
      await api.postForm("/api/v1/docking/campaign-files", form),
      "campaign file tools",
    );
    const rowsRaw = raw["rows"];
    if (!Array.isArray(rowsRaw)) throw new Error("campaign file preview rows are missing");
    const artifactRaw = raw["artifact"];
    return {
      operation: string(raw["operation"], "campaign operation") as CampaignFileOperation,
      action: string(raw["action"], "campaign action") as "preview" | "execute",
      source_filename: string(raw["source_filename"], "campaign source filename"),
      source_bytes: number(raw["source_bytes"], "campaign source size"),
      extracted_files: number(raw["extracted_files"], "campaign extracted file count"),
      summary: string(raw["summary"], "campaign summary"),
      rows: rowsRaw.map((row, index) => record(row, `campaign row ${index}`)),
      metrics: record(raw["metrics"], "campaign metrics") as Readonly<Record<string, number | string | boolean>>,
      ...(typeof raw["output_bytes"] === "number"
        ? { output_bytes: raw["output_bytes"] }
        : {}),
      ...(artifactRaw === undefined
        ? {}
        : { artifact: parseArtifactView(artifactRaw, "campaign output archive") }),
    };
  },
};
