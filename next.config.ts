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
    root: process.cwd(),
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
