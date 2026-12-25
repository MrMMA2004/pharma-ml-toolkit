/** R758 measurement-last census probe: the live buildTree() walk over the
 *  toolkit subtree — the same walker the /api/toolkit/tree endpoint serves —
 *  printing the aggregate stats the toolkit-stats.ts pins true against. */
import { buildTree } from "../../src/lib/toolkit-fs";

const { stats } = await buildTree();
console.log(
  JSON.stringify({
    files: stats.files,
    dirs: stats.dirs,
    totalLines: stats.totalLines,
    totalBytes: stats.totalBytes,
    version: stats.version,
  })
);
