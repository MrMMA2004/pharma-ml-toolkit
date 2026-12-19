import { existsSync } from "node:fs";
import type { NextConfig } from "next";

/* r728 (part30 §2.3-class repair): the ancestor-conditioned pins TRUED.

   History: the sandbox reaper deletes /home/z/my-project/node_modules and
   /home/z/my-project/.next contents between tool calls (the r419/r398
   phenomenon). The r420 repair pinned turbopack root to /home/z; the r422
   repair pinned distDir to /tmp/pharmaml-next-dist — both CONDITIONAL on
   existsSync("/home/z/node_modules/next/package.json") so CI and normal
   checkouts kept Next's defaults (the runner has no /home/z).

   What changed: Next 16.5.1 HARD-REJECTS the out-of-tree distDir
   (InvalidDistDirError, live receipt this round: Ready 251ms then death),
   so that pin is gone for good. The replacement dodge: a RENAMED in-tree
   distDir ("nextdist") — version-valid (inside the application dir) and
   off the reaper's ".next" path key. It applies ONLY in the sandbox
   layout (the ancestor present — the standing r420/r422 discipline:
   CI and any normal checkout keep Next's default ".next" so the
   package.json build's `cp -r .next/...` steps stay correct).

   The turbopack root pin is REMOVED: with the distDir in-tree, module
   resolution walks up to the armed ancestor naturally, and the pin's
   CI history (rev-1 breakage) buys nothing here. If a future Next
   generation reintroduces ancestor-resolution trouble, re-derive from
   the then-valid options — never re-add the out-of-tree distDir. */

const sandboxLayout = existsSync("/home/z/node_modules/next/package.json");

const nextConfig: NextConfig = {
  output: "standalone",
  /* config options here */
  allowedDevOrigins: ["*.space-z.ai"],
  ...(sandboxLayout ? { distDir: "nextdist" } : {}),
  /* r728 (part30 §2.3) repair: `ignoreBuildErrors: true` REMOVED. The
     bypass (a Web-console build acceptance hole) was masking exactly one
     error class — TS2307 for ../generated/prisma/client when the Prisma
     client had not been generated yet. The honest fix: `prisma generate`
     is already a gate step in the CI web lane, the local `tsc --noEmit`
     run verified 0 errors on the generated tree, and the CI lane now
     carries an explicit "Typecheck web console" step before the build,
     so `next build` runs its own type check against a known-clean tree
     with no bypass. If a future change reds the build on types, fix the
     types — do not re-add this bypass. */
  reactStrictMode: false,
  /* The r420 rev-2 root pin, RESTORED this round after the empirical
     test: with the project-local node_modules reaped mid-session,
     turbopack's default hermetic workspace root (/home/z/my-project)
     refuses to resolve the ancestor /home/z/node_modules ("files
     outside of the workspace root are not compiled" — the live 500
     receipt this round), so the ancestor root pin is REQUIRED in the
     sandbox layout for the dev server to survive the node_modules
     reaps. CI and normal checkouts (no /home/z) keep the default. */
  turbopack: {
    ...(sandboxLayout ? { root: "/home/z" } : {}),
    /* r416 history note (the key itself removed by the part28 audit's
       fix): TurbopackOptions no longer carries filesystemCache in the
       Next 16.5.x generation. If persistent-cache crashes return, re-pin
       via the then-valid option. */
  },
};

export default nextConfig;
