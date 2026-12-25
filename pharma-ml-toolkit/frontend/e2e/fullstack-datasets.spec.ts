import { expect, test } from "@playwright/test";

/**
 * Full-stack verification of the Datasets workspace.
 *
 * Requires a running backend (see playwright.fullstack.config.ts webServer).
 * Seeds a dataset via the "Load demo" button (arm + confirm), opens the
 * Inspect stage, arms the delete confirmation, and asserts the destructive
 * confirm button matches the resolved --color-destructive token in light
 * theme (full match) and changes in dark theme (blend). Also checks
 * narrow-width overflow.
 */
test("datasets delete confirmation renders destructive button (light + dark)", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Datasets$/i }).first()).toBeVisible({ timeout: 45_000 });

  // Navigate to the Datasets workspace (overview stage hosts the demo loader).
  await page.getByRole("button", { name: /^Datasets$/i }).first().click();

  // Seed a dataset via the demo-data loader: arm, then confirm.
  const loadDemo = page.getByRole("button", { name: /Load demo/i }).first();
  await expect(loadDemo).toBeVisible({ timeout: 30_000 });
  await loadDemo.click();
  const confirmLoad = page.getByRole("button", { name: /Confirm load/i }).first();
  await expect(confirmLoad).toBeVisible({ timeout: 15_000 });
  await confirmLoad.click();
  // Wait for the load to finish (the confirm button leaves the DOM).
  await expect(page.getByRole("button", { name: /Confirm load/i })).toHaveCount(0, { timeout: 60_000 });

  // Switch to the Inspect stage to see the registered dataset row.
  await page.getByRole("button", { name: /Inspect/i }).first().click();
  const deleteArm = page.getByRole("button", { name: /Delete dataset/i }).first();
  await expect(deleteArm).toBeVisible({ timeout: 30_000 });

  // Arm the delete confirmation.
  await deleteArm.click();
  const confirmBtn = page.getByRole("button", { name: /Delete dataset/i }).last();
  await expect(confirmBtn).toBeVisible({ timeout: 15_000 });

  // Verify the confirm button matches the resolved --color-destructive token.
  const checkColor = async () =>
    confirmBtn.evaluate((btn) => {
      const probe = document.createElement("span");
      probe.style.backgroundColor = "var(--color-destructive)";
      document.body.appendChild(probe);
      const tokenResolved = getComputedStyle(probe).backgroundColor;
      document.body.removeChild(probe);
      const bg = getComputedStyle(btn).backgroundColor;
      return { tokenResolved, bg, match: tokenResolved !== "" && tokenResolved === bg };
    });
  // Light theme: full-opacity destructive, so the button matches the token.
  const light = await checkColor();
  expect(light.tokenResolved, "destructive token (light)").not.toBe("");
  expect(light.match, `button bg ${light.bg} vs token ${light.tokenResolved} (light)`).toBe(true);

  // Dark theme: the button uses bg-destructive/60 (a blend), so it no
  // longer equals the full token; assert the token still resolves, the
  // button is not transparent, and the theme actually changed the button.
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await expect(confirmBtn).toBeVisible({ timeout: 5_000 });
  const dark = await checkColor();
  expect(dark.tokenResolved, "destructive token (dark)").not.toBe("");
  expect(dark.bg, "button bg (dark)").not.toBe("rgba(0, 0, 0, 0)");
  expect(dark.bg, "theme applied to button").not.toBe(light.bg);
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
    await expect(page.getByRole("button", { name: /^Datasets$/i }).first()).toBeVisible({ timeout: 45_000 });
    await page.getByRole("button", { name: /^Datasets$/i }).first().click();
    await expect(page.getByRole("button", { name: /Load demo/i }).first()).toBeVisible({ timeout: 30_000 });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
    expect(pageErrors).toEqual([]);
  });
}
