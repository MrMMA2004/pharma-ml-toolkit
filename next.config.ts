import { existsSync } from "node:fs";
import type { NextConfig } from "next";

/* r420 recovery repair, rev 2: the sandbox reaper deletes
   /home/z/my-project/node_modules contents between tool calls (the
   r419 find, hit again) — the only stable location is the ancestor
   /home/z/node_modules, which node's upward resolution finds but a
   process.cwd() turbopack root excludes from compilation.  The root
   pin is therefore CONDITIONAL: it applies only when the ancestor
   layout is actually present (this sandbox); rev 1 pinned it
   unconditionally and broke CI's `next build` with
   "Invalid distDirRoot: '.next'. distDirRoot should not navigate out
   of the projectPath." because the absolute /home/z does not exist on
   the runner (CI 47186352217, the Web console job).  A normal checkout
   — CI and any other machine — keeps Next's default inference.  The
   r416 filesystemCache repair below is unchanged. */
const ancestorHoldsNext = existsSync("/home/z/node_modules/next/package.json");

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  allowedDevOrigins: ["*.space-z.ai"],
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  turbopack: {
    ...(ancestorHoldsNext ? { root: "/home/z" } : {}),
    /* r416 recovery repair: the Next 16 dev filesystem cache crashed
       the daemon repeatedly ("Persisting failed: Another write batch
       or compaction is already active") — the crash-loop took the
       server down within minutes of every boot this round; dev cache
       persistence is a boot-time optimization, not a correctness
       feature, so it is disabled rather than tolerated. */
    filesystemCache: false,
  },
};

export default nextConfig;
