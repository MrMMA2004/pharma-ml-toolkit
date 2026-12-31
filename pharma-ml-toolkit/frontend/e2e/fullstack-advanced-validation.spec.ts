import { expect, test } from "@playwright/test";

/**
 * r782 — the advanced-validation surface in a real browser (brainstorm
 * item 4's SPA-side lane).
 *
 * Runs against the real Python backend and the Vite dev server through
 * playwright.fullstack.config.ts (the fullstack lane; the boot lane
 * never passes the startup handshake so panels stay unreachable there).
 *
 * Scope, kept honest about what a browser pass can observe without
 * spending minutes training models:
 *  1. the Machine Learning workspace paints the advanced-validation
 *     panel structure (the three analysis modes, the nested-run
 *     tracking chrome, and the saved-report comparison disclosure);
 *  2. the comparison disclosure opens with its two file inputs and its
 *     locally-computed compare control (the offline promise: the
 *     labels say files are never uploaded);
 *  3. the Settings popover carries the Software-updates section whose
 *     check button is present but — per the offline contract — has
 *     not fired a single manifest request at mount.
 */

function labelPattern(label: string): RegExp {
  return new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i");
}

test("the advanced validation panel paints its modes and comparison disclosure", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await expect(
    page.getByRole("button", { name: labelPattern("Machine Learning") }).first(),
  ).toBeVisible({ timeout: 45_000 });
  await page
    .getByRole("button", { name: labelPattern("Machine Learning") })
    .first()
    .click();

  // Advanced validation is owned by the evaluation stage, not the
  // workspace overview. Navigate through the same stage rail a user sees.
  await page
    .getByRole("button", { name: /Evaluate — Inspect Predictions/ })
    .click();

  // The three analysis modes ship with the panel.
  const analysisSelect = page.getByLabel("Analysis");
  await expect(analysisSelect).toBeVisible({ timeout: 30_000 });
  for (const option of [
    "Nested cross-validation",
    "Split-conformal uncertainty",
    "Binary probability recalibration",
  ]) {
    await expect(analysisSelect.locator(`option`, { hasText: option })).toBeVisible();
  }

  // The saved-run tracking chrome of the nested mode.
  await expect(
    page.getByText(/Saved nested-CV runs/i).first(),
  ).toBeVisible();

  // The offline comparison disclosure (r781) with its two local file
  // inputs — the honest "files are not uploaded" promise stays visible.
  const disclosure = page.getByText("Compare saved uncertainty reports (JSON)");
  await expect(disclosure).toBeVisible();
  await disclosure.click();
  await expect(
    page.getByLabel("First uncertainty report (JSON)"),
  ).toBeVisible();
  await expect(
    page.getByLabel("Second uncertainty report (JSON)"),
  ).toBeVisible();
  await expect(
    page.getByText(/files are not uploaded/i).first(),
  ).toBeVisible();

  expect(pageErrors, "page errors while exercising the panel chrome").toEqual([]);
});

test("the settings popover carries the opt-in update check without firing it", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  let manifestRequests = 0;
  await page.route("**/releases/latest/download/latest.json", () => {
    manifestRequests += 1;
    // The manifest is never expected to be fetched in this test; the
    // route exists purely to COUNT, so a request would fail the assert
    // below instead of silently succeeding.
  });

  await page.goto("/");
  await expect(
    page.getByRole("button", { name: labelPattern("Machine Learning") }).first(),
  ).toBeVisible({ timeout: 45_000 });

  const settingsEntry = page.getByRole("button", { name: labelPattern("Settings") });
  await expect(settingsEntry).toBeVisible();
  await settingsEntry.click();

  // The section renders with its explicit-consent note.
  await expect(page.getByText("Software updates")).toBeVisible();
  await expect(page.getByRole("button", { name: /Check for updates/i })).toBeVisible();
  await expect(
    page.getByText(/nothing is checked or sent automatically/i).first(),
  ).toBeVisible();

  // Wait for any deferred effects to settle, then pin the offline
  // contract: no manifest request was ever made at mount.
  await page.waitForTimeout(2_000);
  expect(manifestRequests, "the update check must never fire at mount").toBe(0);

  expect(pageErrors, "page errors while opening settings").toEqual([]);
});
