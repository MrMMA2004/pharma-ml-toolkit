import { buildTree } from "@/lib/toolkit-fs";
const { stats } = await buildTree();
console.log(JSON.stringify(stats));
