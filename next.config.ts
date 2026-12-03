import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  allowedDevOrigins: ["*.space-z.ai"],
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  turbopack: {
    /* r420 recovery repair: the sandbox reaper deletes
       /home/z/my-project/node_modules contents between tool calls
       (the r419 find, hit again) — the only stable location is the
       ancestor /home/z/node_modules, which node's upward resolution
       finds but the process.cwd() root excluded from compilation.
       The root is therefore pinned to /home/z (the ancestor holding
       both the project and its node_modules); every app file stays
       under my-project, so nothing outside the root needs compiling.
       The r416 filesystemCache repair below is unchanged. */
    root: "/home/z",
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
