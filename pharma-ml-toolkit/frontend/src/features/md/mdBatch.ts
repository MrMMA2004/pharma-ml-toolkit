/**
 * Multi-ligand GROMACS MD post-processing — the browser-side twin of
 * `upload/MD_analysis.py`.
 *
 * Groups per-ligand `.xvg` / `.ndx` files by folder, applies the same
 * conversions (binding free energy kJ/mol -> kcal/mol, ps -> ns for time
 * axes when the raw maximum exceeds 100), computes per-series
 * Mean/Stdev/CV and per-ligand Pearson correlations, and builds the
 * global summary CSV plus standalone SVG overlay / multi-panel /
 * correlation-heatmap figures.  Pure functions only: no backend call.
 */

import { csvEscape } from "@/lib/tableTools";

export interface BatchFile {
  readonly path: string;
  readonly text: string;
}

export interface BatchSeries {
  readonly x: number[];
  readonly y: number[];
}

export interface BatchMetricDef {
  readonly key: string;
  readonly files: readonly string[];
  readonly title: string;
  readonly xLabel: string;
  readonly yLabel: string;
}

/** The legacy expected files and plot titles, in the script's own order. */
export const MD_BATCH_METRICS: readonly BatchMetricDef[] = [
  {
    key: "ligand_rmsd",
    files: ["ligand_rmsd.xvg"],
    title: "Ligand RMSD",
    xLabel: "Time (ns)",
    yLabel: "RMSD (Å)",
  },
  {
    key: "protein_backbone_rmsd",
    files: ["protein_backbone_rmsd.xvg"],
    title: "Protein Backbone RMSD",
    xLabel: "Time (ns)",
    yLabel: "RMSD (Å)",
  },
  {
    key: "ligand_rmsf",
    files: ["ligand_rmsf.xvg"],
    title: "Ligand RMSF",
    xLabel: "Atom index",
    yLabel: "RMSF (Å)",
  },
  {
    key: "per_residue_rmsf",
    files: ["per_residue_rmsf.xvg"],
    title: "Per-residue RMSF",
    xLabel: "Residue index",
    yLabel: "RMSF (Å)",
  },
  {
    key: "hbnum_intermolecular",
    files: ["hbnum_intermolecular.xvg", "hbnum_intermolecular.ndx"],
    title: "Intermolecular H-bonds",
    xLabel: "Time (ns)",
    yLabel: "Number of H-bonds",
  },
  {
    key: "hbnum_intramolecular",
    files: ["hbnum_intramolecular.xvg", "hbnum_intramolecular.ndx"],
    title: "Intramolecular H-bonds",
    xLabel: "Time (ns)",
    yLabel: "Number of H-bonds",
  },
  {
    key: "protein_backbone_Rg",
    files: ["protein_backbone_Rg.xvg"],
    title: "Protein Backbone Radius of Gyration",
    xLabel: "Time (ns)",
    yLabel: "Rg (Å)",
  },
  {
    key: "ligand_sasa",
    files: ["ligand_sasa.xvg"],
    title: "Ligand SASA",
    xLabel: "Time (ns)",
    yLabel: "SASA (Å²)",
  },
  {
    key: "protein_sasa",
    files: ["protein_sasa.xvg"],
    title: "Protein SASA",
    xLabel: "Time (ns)",
    yLabel: "SASA (Å²)",
  },
  {
    key: "binding_free_energy",
    files: ["binding_free_energy.xvg"],
    title: "Binding Free Energy",
    xLabel: "Time (ns)",
    yLabel: "ΔG (kcal/mol)",
  },
];

export const MD_BATCH_FIGURES: readonly {
  readonly fileName: string;
  readonly metricKeys: readonly string[];
}[] = [
  {
    fileName: "Figure_1_protein_rmsd_rmsf.svg",
    metricKeys: ["protein_backbone_rmsd", "per_residue_rmsf"],
  },
  {
    fileName: "Figure_2_protein_Rg_hbnum_sasa.svg",
    metricKeys: [
      "protein_backbone_Rg",
      "hbnum_intramolecular",
      "protein_sasa",
    ],
  },
  {
    fileName: "Figure_3_ligand_rmsd_hbnum.svg",
    metricKeys: ["ligand_rmsd", "hbnum_intermolecular"],
  },
];

const PALETTE = [
  "#d62728",
  "#2ca02c",
  "#1f77b4",
  "#9467bd",
  "#ff7f0e",
  "#8c564b",
  "#e377c2",
  "#17becf",
  "#e600e6",
  "#7f7f7f",
];

const KJ_TO_KCAL = 1 / 4.184;

const KNOWN_FILE_NAMES = new Set(
  MD_BATCH_METRICS.flatMap((def) => def.files),
);

/* ------------------------------------------------------------------ */
/* Parsers                                                             */
/* ------------------------------------------------------------------ */

/** Parse GROMACS `.xvg` two-column numeric text (comments/directives skipped). */
export function parseXvgText(text: string): BatchSeries {
  const x: number[] = [];
  const y: number[] = [];
  for (const rawLine of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#") || line.startsWith("@")) continue;
    const parts = line.split(/\s+/);
    if (parts.length < 2) continue;
    const xv = Number(parts[0]);
    const yv = Number(parts[1]);
    if (!Number.isFinite(xv) || !Number.isFinite(yv)) continue;
    x.push(xv);
    y.push(yv);
  }
  return { x, y };
}

/**
 * Parse `.ndx` / generic text H-bond-number files exactly like the legacy
 * script's heuristic: find the monotonic time column, then the integer
 * count column, and smooth a long series with a 3-point box window.
 */
export function parseNdxHbnumText(text: string): BatchSeries {
  const rows: number[][] = [];
  for (const rawLine of text.replace(/\r\n?/g, "\n").split("\n")) {
    const line = rawLine.trim();
    if (
      !line ||
      line.startsWith("#") ||
      line.startsWith("@") ||
      line.startsWith("[") ||
      line.startsWith("]")
    ) {
      continue;
    }
    const nums = line.split(/\s+/).map((part) => Number(part));
    if (nums.some((value) => Number.isFinite(value))) rows.push(nums);
  }
  if (rows.length === 0) return { x: [], y: [] };

  const maxCols = rows.reduce((max, row) => Math.max(max, row.length), 0);
  const data = rows.map((row) =>
    Array.from({ length: maxCols }, (_, j) =>
      Number.isFinite(row[j] ?? Number.NaN) ? (row[j] as number) : Number.NaN,
    ),
  );
  const columnFinite = (col: number): boolean =>
    data.every((row) => Number.isFinite(row[col] ?? Number.NaN));

  let timeCol: number | null = null;
  for (let j = 0; j < maxCols; j++) {
    if (!columnFinite(j)) continue;
    const column = data.map((row) => row[j] as number);
    let monotonic = true;
    for (let i = 1; i < column.length; i++) {
      if ((column[i] as number) - (column[i - 1] as number) < -1e-8) {
        monotonic = false;
        break;
      }
    }
    let min = Infinity;
    let max = -Infinity;
    for (const value of column) {
      if (value < min) min = value;
      if (value > max) max = value;
    }
    if (monotonic && max - min > 0) {
      timeCol = j;
      break;
    }
  }
  let hbCol: number | null = null;
  for (let j = 0; j < maxCols; j++) {
    if (j === timeCol) continue;
    if (!columnFinite(j)) continue;
    const column = data.map((row) => row[j] as number);
    const allIntegers = column.every(
      (value) => Math.abs(value - Math.round(value)) < 1e-6,
    );
    const meanAbs =
      column.reduce((acc, value) => acc + Math.abs(value), 0) / column.length;
    if (allIntegers && meanAbs < 1000) {
      hbCol = j;
      break;
    }
  }
  if (timeCol === null) timeCol = 0;
  if (hbCol === null) hbCol = maxCols > 1 ? 1 : 0;

  const x: number[] = [];
  let y: number[] = [];
  for (const row of data) {
    const xv = row[timeCol];
    const yv = row[hbCol];
    if (xv === undefined || yv === undefined) continue;
    if (!Number.isFinite(xv) || !Number.isFinite(yv)) continue;
    x.push(xv);
    y.push(yv);
  }
  if (y.length > 5) {
    y = y.map((value, i) => {
      const prev = i > 0 ? (y[i - 1] as number) : 0;
      const next = i < y.length - 1 ? (y[i + 1] as number) : 0;
      return (prev + value + next) / 3;
    });
  }
  return { x, y };
}

/* ------------------------------------------------------------------ */
/* Grouping + statistics                                               */
/* ------------------------------------------------------------------ */

export interface BatchMetricResult {
  readonly key: string;
  readonly sourceFile: string;
  readonly x: readonly number[];
  readonly y: readonly number[];
  readonly mean: number;
  readonly std: number;
  readonly cv: number | null;
}

export interface BatchLigand {
  readonly folder: string;
  readonly name: string;
  readonly metrics: Readonly<Record<string, BatchMetricResult>>;
}

export interface BatchAnalysis {
  readonly ligands: readonly BatchLigand[];
  readonly skipped: readonly string[];
  readonly nFiles: number;
}

function normalizePath(path: string): string {
  return path.replace(/\\/g, "/").replace(/^\.\//, "");
}

function dirnameOf(path: string): string {
  const idx = path.lastIndexOf("/");
  return idx < 0 ? "current" : path.slice(0, idx);
}

function basenameOf(path: string): string {
  const idx = path.lastIndexOf("/");
  return idx < 0 ? path : path.slice(idx + 1);
}

function seriesStats(y: readonly number[]): {
  mean: number;
  std: number;
  cv: number | null;
} {
  const mean = y.reduce((acc, value) => acc + value, 0) / y.length;
  const variance =
    y.reduce((acc, value) => acc + (value - mean) ** 2, 0) / y.length;
  const std = Math.sqrt(variance);
  return { mean, std, cv: mean !== 0 ? std / mean : null };
}

/** Analyze a flat list of files; ligand labels come from each file's folder. */
export function analyzeMdBatch(files: readonly BatchFile[]): BatchAnalysis {
  const sorted = [...files]
    .map((file) => ({ path: normalizePath(file.path), text: file.text }))
    .sort((a, b) => a.path.localeCompare(b.path));
  const skipped: string[] = [];
  const groups = new Map<string, Map<string, string>>();
  for (const file of sorted) {
    const base = basenameOf(file.path);
    if (!KNOWN_FILE_NAMES.has(base)) {
      skipped.push(file.path);
      continue;
    }
    const folder = dirnameOf(file.path);
    let bucket = groups.get(folder);
    if (bucket === undefined) {
      bucket = new Map<string, string>();
      groups.set(folder, bucket);
    }
    if (!bucket.has(base)) bucket.set(base, file.text);
  }

  const ligands: BatchLigand[] = [];
  for (const folder of [...groups.keys()].sort()) {
    const bucket = groups.get(folder) ?? new Map<string, string>();
    const name =
      folder === "current" ? "current" : basenameOf(folder) || "current";
    const metrics: Record<string, BatchMetricResult> = {};
    for (const def of MD_BATCH_METRICS) {
      const sourceFile = def.files.find((candidate) => bucket.has(candidate));
      if (sourceFile === undefined) continue;
      const text = bucket.get(sourceFile) ?? "";
      const parsed = sourceFile.endsWith(".ndx")
        ? parseNdxHbnumText(text)
        : parseXvgText(text);
      if (parsed.x.length === 0) {
        skipped.push(folder === "current" ? sourceFile : `${folder}/${sourceFile}`);
        continue;
      }
      let y = parsed.y.slice();
      if (def.key === "binding_free_energy") {
        y = y.map((value) => value * KJ_TO_KCAL);
      }
      let x = parsed.x.slice();
      if (def.xLabel.toLowerCase().includes("time")) {
        let maxX = -Infinity;
        for (const value of x) if (value > maxX) maxX = value;
        if (maxX > 100) x = x.map((value) => value / 1000);
      }
      const stats = seriesStats(y);
      metrics[def.key] = {
        key: def.key,
        sourceFile,
        x,
        y,
        mean: stats.mean,
        std: stats.std,
        cv: stats.cv,
      };
    }
    if (Object.keys(metrics).length > 0) {
      ligands.push({ folder, name, metrics });
    }
  }
  return { ligands, skipped, nFiles: files.length };
}

/* ------------------------------------------------------------------ */
/* Correlation                                                         */
/* ------------------------------------------------------------------ */

export interface CorrelationMatrix {
  readonly labels: readonly string[];
  readonly matrix: readonly (readonly (number | null)[])[];
}

function pearson(a: readonly number[], b: readonly number[]): number | null {
  const n = Math.min(a.length, b.length);
  if (n < 2) return null;
  let sumA = 0;
  let sumB = 0;
  for (let i = 0; i < n; i++) {
    sumA += a[i] as number;
    sumB += b[i] as number;
  }
  const meanA = sumA / n;
  const meanB = sumB / n;
  let cov = 0;
  let varA = 0;
  let varB = 0;
  for (let i = 0; i < n; i++) {
    const da = (a[i] as number) - meanA;
    const db = (b[i] as number) - meanB;
    cov += da * db;
    varA += da * da;
    varB += db * db;
  }
  if (varA === 0 || varB === 0) return null;
  const r = cov / Math.sqrt(varA * varB);
  if (!Number.isFinite(r)) return null;
  return Math.max(-1, Math.min(1, r));
}

/** Per-ligand Pearson correlation over the metric series (min-length aligned). */
export function correlationMatrix(ligand: BatchLigand): CorrelationMatrix | null {
  const entries = MD_BATCH_METRICS.filter(
    (def) => ligand.metrics[def.key] !== undefined,
  ).map((def) => ({
    key: def.key,
    values: ligand.metrics[def.key]?.y ?? [],
  }));
  if (entries.length < 2) return null;
  const matrix = entries.map((row) =>
    entries.map((col) => pearson(row.values, col.values)),
  );
  return { labels: entries.map((entry) => entry.key), matrix };
}

/* ------------------------------------------------------------------ */
/* Summary CSV                                                         */
/* ------------------------------------------------------------------ */

function formatStat(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "";
  return String(Number(value.toPrecision(10)));
}

/** Build the legacy `global_summary_stats.csv` text. */
export function buildGlobalSummaryCsv(analysis: BatchAnalysis): string {
  const lines = ["Folder,File,Mean,Stdev,Coefficient_of_Variation"];
  for (const ligand of analysis.ligands) {
    for (const def of MD_BATCH_METRICS) {
      const result = ligand.metrics[def.key];
      if (result === undefined) continue;
      lines.push(
        [
          ligand.name,
          result.sourceFile,
          formatStat(result.mean),
          formatStat(result.std),
          formatStat(result.cv),
        ]
          .map(csvEscape)
          .join(","),
      );
    }
  }
  return lines.join("\n");
}

/* ------------------------------------------------------------------ */
/* SVG figure builders                                                  */
/* ------------------------------------------------------------------ */

export interface LineSeries {
  readonly label: string;
  readonly x: readonly number[];
  readonly y: readonly number[];
  readonly color?: string;
}

export interface LinePlotOptions {
  readonly title: string;
  readonly xLabel: string;
  readonly yLabel: string;
  readonly width?: number;
  readonly height?: number;
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtTick(value: number): string {
  if (!Number.isFinite(value)) return "";
  if (value === 0) return "0";
  const abs = Math.abs(value);
  if (abs >= 1e4 || abs < 1e-3) return value.toExponential(2);
  return String(Number(value.toPrecision(4)));
}

function linePlotBody(
  series: readonly LineSeries[],
  options: LinePlotOptions,
): string {
  const width = options.width ?? 640;
  const height = options.height ?? 360;
  const left = 68;
  const right = 22;
  const top = 42;
  const bottom = 52;
  const plotW = width - left - right;
  const plotH = height - top - bottom;

  let xMin = Infinity;
  let xMax = -Infinity;
  let yMin = Infinity;
  let yMax = -Infinity;
  for (const entry of series) {
    for (let i = 0; i < entry.x.length; i++) {
      const xv = entry.x[i];
      const yv = entry.y[i];
      if (xv === undefined || yv === undefined) continue;
      if (!Number.isFinite(xv) || !Number.isFinite(yv)) continue;
      if (xv < xMin) xMin = xv;
      if (xv > xMax) xMax = xv;
      if (yv < yMin) yMin = yv;
      if (yv > yMax) yMax = yv;
    }
  }
  if (!Number.isFinite(xMin) || !Number.isFinite(xMax)) {
    xMin = 0;
    xMax = 1;
  }
  if (!Number.isFinite(yMin) || !Number.isFinite(yMax)) {
    yMin = 0;
    yMax = 1;
  }
  if (xMin === xMax) {
    xMin -= 0.5;
    xMax += 0.5;
  }
  if (yMin === yMax) {
    yMin -= 0.5;
    yMax += 0.5;
  }
  const padY = (yMax - yMin) * 0.05;
  yMin -= padY;
  yMax += padY;

  const sx = (value: number): number =>
    left + ((value - xMin) / (xMax - xMin)) * plotW;
  const sy = (value: number): number =>
    top + (1 - (value - yMin) / (yMax - yMin)) * plotH;

  const parts: string[] = [];
  parts.push(`<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>`);
  parts.push(
    `<text x="${width / 2}" y="22" text-anchor="middle" font-family="sans-serif" font-size="15" font-weight="bold" fill="#111827">${escapeXml(
      options.title,
    )}</text>`,
  );
  for (let tick = 0; tick <= 5; tick++) {
    const tx = xMin + ((xMax - xMin) * tick) / 5;
    const px = sx(tx);
    parts.push(
      `<line x1="${px.toFixed(2)}" y1="${top}" x2="${px.toFixed(2)}" y2="${top + plotH}" stroke="#e5e7eb" stroke-width="1"/>`,
    );
    parts.push(
      `<text x="${px.toFixed(2)}" y="${top + plotH + 18}" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#4b5563">${escapeXml(
        fmtTick(tx),
      )}</text>`,
    );
    const ty = yMin + ((yMax - yMin) * tick) / 5;
    const py = sy(ty);
    parts.push(
      `<line x1="${left}" y1="${py.toFixed(2)}" x2="${left + plotW}" y2="${py.toFixed(2)}" stroke="#e5e7eb" stroke-width="1"/>`,
    );
    parts.push(
      `<text x="${left - 8}" y="${(py + 3).toFixed(2)}" text-anchor="end" font-family="sans-serif" font-size="10" fill="#4b5563">${escapeXml(
        fmtTick(ty),
      )}</text>`,
    );
  }
  parts.push(
    `<line x1="${left}" y1="${top}" x2="${left}" y2="${top + plotH}" stroke="#374151" stroke-width="1"/>`,
  );
  parts.push(
    `<line x1="${left}" y1="${top + plotH}" x2="${left + plotW}" y2="${top + plotH}" stroke="#374151" stroke-width="1"/>`,
  );
  parts.push(
    `<text x="${left + plotW / 2}" y="${height - 12}" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#374151">${escapeXml(
      options.xLabel,
    )}</text>`,
  );
  parts.push(
    `<text x="18" y="${top + plotH / 2}" text-anchor="middle" transform="rotate(-90 18 ${top + plotH / 2})" font-family="sans-serif" font-size="11" fill="#374151">${escapeXml(
      options.yLabel,
    )}</text>`,
  );

  let plotIndex = 0;
  for (const entry of series) {
    const points: string[] = [];
    for (let i = 0; i < entry.x.length; i++) {
      const xv = entry.x[i];
      const yv = entry.y[i];
      if (xv === undefined || yv === undefined) continue;
      if (!Number.isFinite(xv) || !Number.isFinite(yv)) continue;
      points.push(`${sx(xv).toFixed(2)},${sy(yv).toFixed(2)}`);
    }
    const color = entry.color ?? PALETTE[plotIndex % PALETTE.length] ?? "#1f77b4";
    if (points.length > 0) {
      parts.push(
        `<polyline points="${points.join(" ")}" fill="none" stroke="${color}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>`,
      );
    }
    const legendY = top + 14 + plotIndex * 16;
    parts.push(
      `<line x1="${left + 10}" y1="${legendY - 3}" x2="${left + 30}" y2="${legendY - 3}" stroke="${color}" stroke-width="2"/>`,
    );
    parts.push(
      `<text x="${left + 36}" y="${legendY}" font-family="sans-serif" font-size="10" fill="#1f2937">${escapeXml(
        entry.label,
      )}</text>`,
    );
    plotIndex += 1;
  }
  return parts.join("");
}

/** Build one self-contained SVG line plot with a legend and axes. */
export function buildLinePlotSvg(
  series: readonly LineSeries[],
  options: LinePlotOptions,
): string {
  const width = options.width ?? 640;
  const height = options.height ?? 360;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeXml(
      options.title,
    )}">` +
    linePlotBody(series, { ...options, width, height }) +
    `</svg>`
  );
}

export interface MultiPanelSpec {
  readonly title: string;
  readonly xLabel: string;
  readonly yLabel: string;
  readonly series: readonly LineSeries[];
}

/** Compose panel bodies into a multi-panel figure (2 columns per row). */
export function buildMultiPanelSvg(
  panels: readonly MultiPanelSpec[],
  options: { readonly cols?: number } = {},
): string {
  const cols = options.cols ?? 2;
  const panelW = 640;
  const panelH = 360;
  const rows = Math.max(1, Math.ceil(panels.length / cols));
  const width = cols * panelW;
  const height = rows * panelH;
  const inner = panels
    .map((panel, index) => {
      const x = (index % cols) * panelW;
      const y = Math.floor(index / cols) * panelH;
      return (
        `<svg x="${x}" y="${y}" width="${panelW}" height="${panelH}" viewBox="0 0 ${panelW} ${panelH}">` +
        linePlotBody(panel.series, {
          title: panel.title,
          xLabel: panel.xLabel,
          yLabel: panel.yLabel,
          width: panelW,
          height: panelH,
        }) +
        `</svg>`
      );
    })
    .join("");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    inner +
    `</svg>`
  );
}

export interface HeatmapPanelItem {
  readonly title: string;
  readonly labels: readonly string[];
  readonly matrix: readonly (readonly (number | null)[])[];
}

function corrColor(value: number | null): string {
  if (value === null || !Number.isFinite(value)) return "#f3f4f6";
  const t = (Math.max(-1, Math.min(1, value)) + 1) / 2;
  if (t < 0.5) {
    const f = t / 0.5;
    const r = Math.round(59 + (255 - 59) * f);
    const g = Math.round(130 + (255 - 130) * f);
    const b = Math.round(246 + (255 - 246) * f);
    return `rgb(${r}, ${g}, ${b})`;
  }
  const f = (t - 0.5) / 0.5;
  const r = Math.round(255 + (239 - 255) * f);
  const g = Math.round(255 + (68 - 255) * f);
  const b = Math.round(255 + (68 - 255) * f);
  return `rgb(${r}, ${g}, ${b})`;
}

/** Compose per-ligand correlation heatmaps into one figure; null when empty. */
export function buildHeatmapPanelSvg(
  items: readonly HeatmapPanelItem[],
): string | null {
  if (items.length === 0) return null;
  const cols = 2;
  const panelW = 520;
  const panelH = 460;
  const rows = Math.ceil(items.length / cols);
  const width = cols * panelW;
  const height = rows * panelH;
  const parts: string[] = [];
  items.forEach((item, index) => {
    const baseX = (index % cols) * panelW;
    const baseY = Math.floor(index / cols) * panelH;
    const n = item.labels.length;
    const cell = Math.max(14, Math.min(30, Math.floor(260 / Math.max(1, n))));
    const gridX = baseX + 120;
    const gridY = baseY + 52;
    parts.push(
      `<text x="${baseX + panelW / 2}" y="${baseY + 24}" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#111827">${escapeXml(
        `${item.title} Correlation Heatmap`,
      )}</text>`,
    );
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        const value = item.matrix[r]?.[c] ?? null;
        const x = gridX + c * cell;
        const y = gridY + r * cell;
        parts.push(
          `<rect x="${x}" y="${y}" width="${cell}" height="${cell}" fill="${corrColor(value)}" stroke="#ffffff" stroke-width="1"/>`,
        );
        if (cell >= 20) {
          parts.push(
            `<text x="${(x + cell / 2).toFixed(1)}" y="${(y + cell / 2 + 3).toFixed(1)}" text-anchor="middle" font-family="sans-serif" font-size="8" fill="#111827">${value === null ? "" : value.toFixed(2)}</text>`,
          );
        }
      }
      parts.push(
        `<text x="${gridX - 6}" y="${(gridY + r * cell + cell * 0.7).toFixed(1)}" text-anchor="end" font-family="sans-serif" font-size="9" fill="#374151">${escapeXml(
          item.labels[r] ?? "",
        )}</text>`,
      );
    }
    item.labels.forEach((label, c) => {
      const x = gridX + c * cell + cell / 2;
      const y = gridY + n * cell + 12;
      parts.push(
        `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="end" transform="rotate(-45 ${x.toFixed(1)} ${y.toFixed(1)})" font-family="sans-serif" font-size="8" fill="#374151">${escapeXml(
          label,
        )}</text>`,
      );
    });
  });
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<rect x="0" y="0" width="${width}" height="${height}" fill="#ffffff"/>` +
    parts.join("") +
    `</svg>`
  );
}

function seriesForMetric(
  analysis: BatchAnalysis,
  key: string,
): LineSeries[] {
  const result: LineSeries[] = [];
  analysis.ligands.forEach((ligand, index) => {
    const metric = ligand.metrics[key];
    if (metric === undefined) return;
    result.push({
      label: ligand.name,
      x: metric.x,
      y: metric.y,
      color: PALETTE[index % PALETTE.length],
    });
  });
  return result;
}

/** One global overlay SVG per metric that has at least one ligand series. */
export function buildBatchMetricSvgs(
  analysis: BatchAnalysis,
): { fileName: string; svg: string }[] {
  const figures: { fileName: string; svg: string }[] = [];
  for (const def of MD_BATCH_METRICS) {
    const series = seriesForMetric(analysis, def.key);
    if (series.length === 0) continue;
    figures.push({
      fileName: `global_${def.key}.svg`,
      svg: buildLinePlotSvg(series, {
        title: def.title,
        xLabel: def.xLabel,
        yLabel: def.yLabel,
      }),
    });
  }
  return figures;
}

/** The three legacy multi-panel figures as SVG documents. */
export function buildBatchFigureSvgs(
  analysis: BatchAnalysis,
): { fileName: string; svg: string }[] {
  return MD_BATCH_FIGURES.map((figure) => {
    const panels: MultiPanelSpec[] = figure.metricKeys.map((key) => {
      const def = MD_BATCH_METRICS.find((metric) => metric.key === key);
      return {
        title: def?.title ?? key,
        xLabel: def?.xLabel ?? "x",
        yLabel: def?.yLabel ?? "y",
        series: seriesForMetric(analysis, key),
      };
    });
    return { fileName: figure.fileName, svg: buildMultiPanelSvg(panels) };
  });
}

/** Per-ligand correlation heatmap items for the panel figure. */
export function buildHeatmapItems(
  analysis: BatchAnalysis,
): HeatmapPanelItem[] {
  const items: HeatmapPanelItem[] = [];
  for (const ligand of analysis.ligands) {
    const corr = correlationMatrix(ligand);
    if (corr === null) continue;
    items.push({
      title: ligand.name,
      labels: corr.labels,
      matrix: corr.matrix,
    });
  }
  return items;
}

/* ------------------------------------------------------------------ */
/* Synthetic sample batch (browser demo / tests)                       */
/* ------------------------------------------------------------------ */

function xvgText(points: readonly (readonly [number, number])[], name: string): string {
  return (
    `# synthetic sample ${name}\n` +
    `@ title "${name}"\n` +
    points.map(([x, y]) => `${x} ${Number(y.toPrecision(6))}`).join("\n") +
    "\n"
  );
}

function ndxText(points: readonly (readonly [number, number])[]): string {
  return `[ hb ]\n${points
    .map(([x, y]) => `${x} ${Math.round(y)}`)
    .join("\n")}\n`;
}

/** Deterministic two-ligand sample batch with all ten metric families. */
export function sampleBatchFiles(): BatchFile[] {
  const files: BatchFile[] = [];
  const timePoints = Array.from({ length: 12 }, (_, i) => i * 100);
  const residuePoints = Array.from({ length: 12 }, (_, i) => i + 1);
  const configs = [
    { folder: "ligand_A", phase: 0.2, offset: 0 },
    { folder: "ligand_B", phase: 1.1, offset: 1.3 },
  ];
  for (const cfg of configs) {
    const prefix = `sample_batch/${cfg.folder}`;
    const timeSeries = (base: number, amp: number, trend: number) =>
      timePoints.map((x, i) => [
        x,
        base + amp * Math.sin(i / 2 + cfg.phase) + trend * i,
      ] as const);
    const residueSeries = (base: number, amp: number) =>
      residuePoints.map((x, i) => [
        x,
        base + amp * Math.sin(i / 1.7 + cfg.phase) + 0.05 * i,
      ] as const);

    const push = (name: string, text: string): void => {
      files.push({ path: `${prefix}/${name}`, text });
    };
    push(
      "ligand_rmsd.xvg",
      xvgText(timeSeries(1.2 + cfg.offset * 0.1, 0.12, 0.01), "ligand_rmsd"),
    );
    push(
      "protein_backbone_rmsd.xvg",
      xvgText(
        timeSeries(2.1 + cfg.offset * 0.2, 0.18, 0.015),
        "protein_backbone_rmsd",
      ),
    );
    push(
      "ligand_rmsf.xvg",
      xvgText(residueSeries(0.8 + cfg.offset * 0.1, 0.15), "ligand_rmsf"),
    );
    push(
      "per_residue_rmsf.xvg",
      xvgText(
        residueSeries(1.1 + cfg.offset * 0.15, 0.22),
        "per_residue_rmsf",
      ),
    );
    push(
      "hbnum_intermolecular.ndx",
      ndxText(
        timePoints.map((x, i) => [
          x,
          2 + ((i + Math.round(cfg.offset * 2)) % 4),
        ] as const),
      ),
    );
    push(
      "hbnum_intramolecular.xvg",
      xvgText(
        timePoints.map((x, i) => [x, 4 + ((i + 1) % 5)]) as readonly (readonly [number, number])[],
        "hbnum_intramolecular",
      ),
    );
    push(
      "protein_backbone_Rg.xvg",
      xvgText(
        timeSeries(1.85 + cfg.offset * 0.05, 0.04, 0.002),
        "protein_backbone_Rg",
      ),
    );
    push(
      "ligand_sasa.xvg",
      xvgText(timeSeries(640 + cfg.offset * 30, 25, 0.8), "ligand_sasa"),
    );
    push(
      "protein_sasa.xvg",
      xvgText(timeSeries(1420 + cfg.offset * 40, 35, 1.1), "protein_sasa"),
    );
    push(
      "binding_free_energy.xvg",
      xvgText(
        timeSeries(-420 - cfg.offset * 12, 18, 1.5),
        "binding_free_energy",
      ),
    );
  }
  return files;
}
