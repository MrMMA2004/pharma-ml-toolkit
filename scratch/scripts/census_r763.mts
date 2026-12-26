import { buildTree } from "@/lib/toolkit-fs";
const { stats } = await buildTree();
console.log(JSON.stringify({ files: stats.files, lines: stats.totalLines, skipped: stats.skipped ?? null }));
