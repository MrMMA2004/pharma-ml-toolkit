import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// part13 Phase 3 — the component-test lane.
//
// Vitest + jsdom + React Testing Library over the same `@` alias the
// Vite build resolves, so a test imports exactly what the Tauri host
// loads. The tailwind plugin is intentionally absent: no test asserts
// compiled CSS, so the CSS pipeline never runs (vitest stubs style
// imports) and the suite stays fast. The production build stays the
// ONLY place CSS is verified.
//
// Scope rule (the §22.4 anti-fabrication ethic): these tests exercise
// the REAL component tree through user-facing queries (roles, labels,
// visible text) with service modules mocked at the network boundary —
// no component is tested against fabricated DOM it never renders.
//
// Timeout policy (G-4, part22 Phase 7): this config deliberately sets
// NO testTimeout/hookTimeout — the local lane keeps vitest's 5 s
// fast-fail default. The hosted-runner headroom (--testTimeout=30000
// --hookTimeout=30000, the fix for the rotating false-red timeouts on
// GitHub's ubuntu runners) rides the CI invocation itself
// (.github/workflows/ci.yml, studio-frontend job) so only the slower
// environment gets the slower bound; the pin lives in
// tests/test_frontend_foundation.py.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  test: {
    environment: "jsdom",
    setupFiles: ["src/test/setup.ts"],
    include: ["src/**/__tests__/**/*.test.{ts,tsx}"],
  },
});
