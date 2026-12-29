/** Small helper to save a JSON-serialisable value as a downloaded file.
 *
 * Used by the result panels so a user can keep the backend's answer.
 * No server call: the bytes come from the already-rendered result.
 */
export function downloadJson(filename: string, value: unknown): void {
  const text = JSON.stringify(value, null, 2);
  const blob = new Blob([text], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  try {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } finally {
    URL.revokeObjectURL(url);
  }
}
