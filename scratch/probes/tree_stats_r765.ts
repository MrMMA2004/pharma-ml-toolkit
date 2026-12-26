/**
 * r765 tree-stats probe — the measurement-last walk for the four web pins,
 * importing the SHIPPED buildTree so the semantics are the TS walk's own
 * (no python replica drift). Bun runs it natively; node_modules is not
 * required (toolkit-fs.ts imports node builtins + @/lib/data-file only).
 *
 * Usage: bun run scratch/probes/tree_stats_r765.ts
 */
import { buildTree } from "@/lib/toolkit-fs";

const { stats } = await buildTree();
console.log(
  `r765 tree walk: files=${stats.files} dirs=${stats.dirs} lines=${stats.totalLines} bytes=${stats.totalBytes}`
);
