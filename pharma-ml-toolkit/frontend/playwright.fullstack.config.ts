import { defineConfig, devices } from "@playwright/test";

/**
 * Full-stack lane: runs the real Vite dev server against a real Python
 * backend. Slower than the boot lane; needs Python + the pinned deps.
 *
 * Start the backend yourself (or let webServer handle it) on port 8123.
 */
export default defineConfig({
  testDir: "./e2e",
  testMatch: /fullstack-.*\.spec\.ts/,
  timeout: 120_000,
  expect: { timeout: 30_000 },
  retries: 0,
  reporter: "list",
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "bash e2e/start-fullstack.sh",
    url: "http://127.0.0.1:4173",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
