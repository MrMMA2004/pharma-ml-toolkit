import { expect, test } from "@playwright/test";

/**
 * Part 35 Phase 1 browser verification.
 *
 * Runs against the real Python backend and the Vite dev server through
 * playwright.fullstack.config.ts. The sandbox cannot launch Chromium, so
 * this lane runs on the GitHub Actions Ubuntu runner with Playwright's
 * system libraries installed.
 *
 * Scope: all ten workspaces load without page errors, and the Datasets
 * Inspect stage renders the shared Phase 1 visualization + download block
 * for real preview rows.
 */
const WORKSPACE_LABELS = [
  "Introduction",
  "Datasets",
  "Machine Learning",
  "Deep Learning",
  "Generative AI",
  "Molecular Docking",
  "PK/PD",
  "Molecular Dynamics Analysis",
  "Bacteriology & AMR",
  "Visualization",
];

function labelPattern(label: string): RegExp {
  return new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
}

test("all ten workspaces load without page errors", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await expect(
    page.getByRole("button", { name: labelPattern("Datasets") }).first(),
  ).toBeVisible({ timeout: 45_000 });

  for (const label of WORKSPACE_LABELS) {
    const button = page.getByRole("button", { name: labelPattern(label) }).first();
    await expect(button).toBeVisible({ timeout: 30_000 });
    await button.click();
    await page.waitForLoadState("networkidle").catch(() => {});
    await expect(button).toBeVisible({ timeout: 10_000 });
  }

  expect(pageErrors, "page errors while visiting the ten workspaces").toEqual([]);
});

test("datasets inspect renders the Phase 1 visualization and download block", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await expect(
    page.getByRole("button", { name: labelPattern("Datasets") }).first(),
  ).toBeVisible({ timeout: 45_000 });
  await page
    .getByRole("button", { name: labelPattern("Datasets") })
    .first()
    .click();

  const loadDemo = page.getByRole("button", { name: /^Load demo$/i }).first();
  await expect(loadDemo).toBeVisible({ timeout: 30_000 });
  await loadDemo.click();
  const confirmLoad = page.getByRole("button", { name: /^Confirm load$/i }).first();
  await expect(confirmLoad).toBeVisible({ timeout: 15_000 });
  await confirmLoad.click();
  await expect(
    page.getByRole("button", { name: /^Confirm load$/i }),
  ).toHaveCount(0, { timeout: 60_000 });

  const inspectStage = page.getByRole("button", { name: /Inspect/i }).first();
  await expect(inspectStage).toBeVisible({ timeout: 30_000 });
  await inspectStage.click();

  const block = page.locator("[data-stage-visualization-download]").first();
  await expect(block).toBeVisible({ timeout: 30_000 });
  await expect(block.locator("[data-stage-visualization]")).toBeVisible();
  await expect(block.locator("[data-stage-download]")).toBeVisible();
  await expect(block.getByRole("button", { name: "CSV", exact: true })).toBeVisible();
  await expect(block.getByText(/Dataset preview/).first()).toBeVisible();

  expect(pageErrors, "page errors on the Datasets Inspect stage").toEqual([]);
});
