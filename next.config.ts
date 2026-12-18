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
  /* r422 recovery repair (the r420 rev-2 discipline, applied to the
     BUILD OUTPUT): the reaper wipes ~/my-project/.next on a
     sub-minute cadence (the r398 escalation class, hit at its worst
     this round -- the dev server wedged mid-recompile every window),
     while /tmp survives for hours (the gate/battery state files
     live there).  The distDir therefore moves OUT of the reaped tree
     ONLY when the ancestor layout is present (this sandbox); CI and
     any normal checkout keep Next's default .next -- the same
     conditional that made the root pin safe (the runner has no
     /home/z, so ancestorHoldsNext is false there). */
  ...(ancestorHoldsNext ? { distDir: "/tmp/pharmaml-next-dist" } : {}),
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
  turbopack: {
    ...(ancestorHoldsNext ? { root: "/home/z" } : {}),
    /* r416 recovery repair (historical): the Next 16 dev filesystem
       cache crashed the daemon repeatedly ("Persisting failed: Another
       write batch or compaction is already active"). The r416 repair
       pinned `filesystemCache: false` — but that key was REMOVED from
       TurbopackOptions by the Next 16.5.2 generation (tsc TS2353 + the
       dev-boot "Unrecognized key(s)" warning — the part28 audit's fix).
       The key was already a silent no-op in this version, so its
       removal changes no runtime behavior; it clears the boot warning
       and the root tsc gate. If a future Next reintroduces persistent
       cache crashes, re-pin via the then-valid option. */
  },
};

export default nextConfig;
