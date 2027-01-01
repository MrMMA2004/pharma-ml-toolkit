/** Small helper to save a JSON-serialisable value as a downloaded file.
 *
 * Used by the result panels so a user can keep the backend's answer.
 * No server call: the bytes come from the already-rendered result.
 * The anchor itself is built by the ONE shared download lane
 * (`services/artifacts/download.ts`'s saveLocalBlob) — no page builds
 * its own `<a download>` (the phase 15/16 consistency gate).
 */
import { saveLocalBlob } from "@/services/artifacts/download";

export function downloadJson(filename: string, value: unknown): void {
  const text = JSON.stringify(value, null, 2);
  saveLocalBlob(filename, new Blob([text], { type: "application/json" }));
}
