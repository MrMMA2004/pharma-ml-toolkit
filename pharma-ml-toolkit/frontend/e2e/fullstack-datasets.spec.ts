import { expect, test } from "@playwright/test";

/**
 * Full-stack verification of the Datasets workspace.
 *
 * Requires a running backend (see playwright.fullstack.config.ts webServer).
 * Seeds a dataset via the "Load demo" button, opens the Inspect stage,
 * arms the delete confirmation, and asserts the destructive confirm button
 * renders in both light and dark themes. Also checks narrow-width overflow.
 */
test("datasets delete confirmation renders destructive button (light + dark)", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  // App boots into the ready state (backend present).
  await expect(page.getByRole("button", { name: /Datasets/i }).first()).toBeVisible({ timeout: 45_000 });

  // Navigate to the Datasets workspace.
  await page.getByRole("button", { name: /^Datasets$/i }).first().click();

  // Seed a dataset via the demo-data loader.
  const loadDemo = page.getByRole("button", { name: /Load demo/i }).first();
  await expect(loadDemo).toBeVisible({ timeout: 30_000 });
  await loadDemo.click();

  // Wait for the registry to refresh (dataset appears).
  await page.waitForTimeout(3_000);

  // Switch to the Inspect stage.
  await page.getByRole("button", { name: /Inspect/i }).first().click();
  await page.waitForTimeout(1_000);

  // Arm the delete confirmation on the first dataset row.
  const deleteArm = page.getByRole("button", { name: /Delete dataset/i }).first();
  await expect(deleteArm).toBeVisible({ timeout: 30_000 });
  await deleteArm.click();

  // Confirmation card appears with a destructive confirm button.
  const confirmBtn = page.getByRole("button", { name: /Delete dataset/i }).last();
  await expect(confirmBtn).toBeVisible({ timeout: 15_000 });

  // Verify the confirm button is the destructive variant (red background)
  // in light theme.
  const lightBg = await confirmBtn.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(lightBg).toMatch(/rgb\(\s*(1[5-9]\d|2[0-2]\d)/); // reddish

  // Flip to dark and re-check.
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await page.waitForTimeout(300);
  const darkBg = await confirmBtn.evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(darkBg).toMatch(/rgb\(\s*(1[5-9]\d|2[0-2]\d)/);
  await page.evaluate(() => document.documentElement.classList.remove("dark"));

  // Cancel to keep backend state clean.
  const cancelBtn = page.getByRole("button", { name: /Cancel/i }).first();
  if (await cancelBtn.isVisible().catch(() => false)) {
    await cancelBtn.click();
  }

  expect(pageErrors).toEqual([]);
});

for (const width of [375, 768]) {
  test(`datasets workspace no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.goto("/");
    await expect(page.getByRole("button", { name: /Datasets/i }).first()).toBeVisible({ timeout: 45_000 });
    await page.getByRole("button", { name: /^Datasets$/i }).first().click();
    await page.waitForTimeout(2_000);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
    expect(pageErrors).toEqual([]);
  });
}
