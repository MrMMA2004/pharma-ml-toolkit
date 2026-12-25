import { defineConfig, devices } from "@playwright/test";

/**
 * Browser lane for the built Studio interface.
 *
 * The jsdom tests (vitest) render components but never a real browser, so
 * they cannot catch a blank page, a failed asset, or an uncaught error at
 * module load. This lane serves the production build and loads it once.
 *
 * The backend is intentionally absent: the app must still boot, draw the
 * interface and reach its own recovery screen. That is the honest scope of
 * this test, not a workflow run.
 */
export default defineConfig({
  testDir: "./e2e",
  testIgnore: ["**/*fullstack*.spec.ts"],
  timeout: 60_000,
  expect: { timeout: 20_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["github"]] : "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    // Bind the IPv4 loopback explicitly. `vite preview` otherwise binds
    // only to ::1 where "localhost" resolves to IPv6, and the readiness
    // poll on 127.0.0.1 never answers.
    command: "npm run preview -- --port 4173 --strictPort --host 127.0.0.1",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
