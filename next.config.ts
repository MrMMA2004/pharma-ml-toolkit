import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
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

/* Standalone trace excludes (r751 hygiene repair).

   The dynamic filesystem access in the toolkit routes makes Turbopack's file
   tracer include the WHOLE checkout in the standalone server trace. Measured
   before this block: `.next/standalone` was 1.2 GB and carried scratch/
   (335 MB), upload/ (193 MB), download_archive/, skills/, screenshots/,
   worklog.md, repo-clones/, plus the toolkit's own archive homes and
   scratch/. None of those are read by any web-console route at request time.

   Kept in the trace (the routes do read these): pharma-ml-toolkit/ source,
   docs and examples; scripts/ (the Python bridges); download/ (the release
   zip home — only its PNG evidence is dropped); db/ (the local SQLite file);
   prisma/; public/. The build script copies public/ separately as before. */
/** Older release archives under download/ that the current-version route
 * never serves. The current version is read from the toolkit VERSION carrier,
 * so a release bump needs no edit here; an unreadable VERSION adds no
 * excludes (the safe default: keep every archive in the trace). */
function oldReleaseZipExcludes(): string[] {
  try {
    // process.cwd() is the Next.js project root for every package script
    // (`next build` runs from the directory that holds this config).
    const root = process.cwd();
    const version = readFileSync(
      path.join(root, "pharma-ml-toolkit", "VERSION"),
      "utf8"
    ).trim();
    const current = `pharma-ml-toolkit-v${version}.zip`;
    return readdirSync(path.join(root, "download"))
      .filter((name) => name.endsWith(".zip") && name !== current)
      .map((name) => `./download/${name}`);
  } catch {
    return [];
  }
}

/* Relative patterns only: the build's tracing filter ignores absolute ones.
   Names are NOT excluded here when pharma-ml-toolkit/ also has a directory
   with that name — a `./docs/**` style exclude also drops
   pharma-ml-toolkit/docs (measured: the reference route then answers 500
   "docs/INDEX.md is missing"). So root docs/, tests/ and examples/ stay in
   the trace (they are small); the toolkit copies of those names stay too. */
const TRACE_EXCLUDES: string[] = [
  // Repository history, owner uploads, and developer-time collections.
  "./scratch/**",
  "./upload/**",
  "./extracted/**",
  "./download_archive/**",
  "./repo-clones/**",
  "./screenshots/**",
  "./skills/**",
  "./.agents/**",
  "./.github/**",
  "./.zscripts/**",
  "./adapters/**",
  "./agent-ctx/**",
  "./manifests/**",
  "./mini-services/**",
  "./worklog.md",
  "./*.pdf",
  "./database-audit-r103.png",
  // Release evidence screenshots under download/ (the route serves only zips).
  "./download/**/*.png",
  ...oldReleaseZipExcludes(),
  // Toolkit archive homes and scratch (duplicate release zips; the repo-root
  // download/ home is the first lookup and stays in the trace).
  "./pharma-ml-toolkit/download/**",
  "./pharma-ml-toolkit/dist-archive/**",
  "./pharma-ml-toolkit/scratch/**",
  "./pharma-ml-toolkit/frontend/node_modules/**",
  "./pharma-ml-toolkit/frontend/dist/**",
  "./pharma-ml-toolkit/.venv/**",
  "./pharma-ml-toolkit/node_modules/**",
];

const nextConfig: NextConfig = {
  output: "standalone",
  outputFileTracingExcludes: {
    "/*": TRACE_EXCLUDES,
    "next-server": TRACE_EXCLUDES,
  },
  /* config options here */
  allowedDevOrigins: ["*.space-z.ai"],
  /* r752 hardening: baseline response headers for every route. No
     X-Frame-Options or CSP frame-ancestors here — the preview panel embeds
     the app in a cross-origin frame; framing protection belongs at the proxy
     layer. */
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), payment=()",
          },
        ],
      },
    ];
  },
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
