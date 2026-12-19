/** Shared client helper for /api/studio (the retired-GUI parity bridge). */
export async function postStudio<T = unknown>(
  body: Record<string, unknown>,
): Promise<T> {
  const res = await fetch("/api/studio", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const message =
      typeof data === "object" && data !== null && "error" in data
        ? String((data as { error: unknown }).error)
        : `HTTP ${res.status}`;
    throw new Error(message);
  }
  return data as T;
}

/** Trigger a browser download from text or base64 content. */
export function downloadText(
  fileName: string,
  content: string,
  mime = "text/plain;charset=utf-8",
): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Decode a base64 payload from the bridge and download it. */
export function downloadBase64(fileName: string, base64: string, mime: string): void {
  const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
  const blob = new Blob([bytes], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

/** Parse "x y z" lines into a coordinate matrix. */
export function parseXyzRows(text: string, label: string): number[][] {
  const rows: number[][] = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = (lines[i] ?? "").trim();
    if (!line || line.startsWith("#")) continue;
    const parts = line.split(/[\s,]+/).filter(Boolean);
    if (parts.length !== 3) {
      throw new Error(`${label} line ${i + 1}: expected three numbers (x y z).`);
    }
    const nums = parts.map(Number);
    if (nums.some((v) => !Number.isFinite(v))) {
      throw new Error(`${label} line ${i + 1}: non-numeric coordinate.`);
    }
    rows.push(nums);
  }
  if (rows.length === 0) throw new Error(`${label} has no coordinate rows.`);
  return rows;
}
