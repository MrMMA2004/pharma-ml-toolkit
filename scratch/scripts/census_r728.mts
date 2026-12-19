import { buildTree } from "@/lib/toolkit-fs";
const { stats } = await buildTree();
console.log(JSON.stringify({ files: stats.files, lines: stats.lines, skipped: stats.skipped ?? null }));
