import { expect, test } from "@playwright/test";

/**
 * Full-stack verification of the Datasets workspace.
 *
 * Requires a running backend (see playwright.fullstack.config.ts webServer).
 * Seeds a dataset via the "Load demo" button (arm + confirm), opens the
 * Inspect stage, arms the delete confirmation, and asserts the destructive
 * confirm button matches the resolved --color-destructive token in both
 * light and dark themes. Also checks narrow-width overflow.
 */
test("datasets delete confirmation renders destructive button (light + dark)", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Datasets$/i }).first()).toBeVisible({ timeout: 45_000 });

  // Navigate to the Datasets workspace (overview stage hosts the demo loader).
  await page.getByRole("button", { name: /^Datasets$/i }).first().click();

  // Seed a dataset via the demo-data loader: arm, then confirm.
  const loadDemo = page.getByRole("button", { name: /^Load demo$/i }).first();
  await expect(loadDemo).toBeVisible({ timeout: 30_000 });
  await loadDemo.click();
  const confirmLoad = page.getByRole("button", { name: /^Confirm load$/i }).first();
  await expect(confirmLoad).toBeVisible({ timeout: 15_000 });
  await confirmLoad.click();
  // Wait for the load to finish (the confirm button leaves the DOM).
  await expect(page.getByRole("button", { name: /^Confirm load$/i })).toHaveCount(0, { timeout: 60_000 });

  // Switch to the Inspect stage (stage rail button) to see the registered dataset row.
  const inspectStage = page.getByRole("button", { name: /Inspect/i }).first();
  await expect(inspectStage).toBeVisible({ timeout: 30_000 });
  await inspectStage.click();
  const deleteArm = page.getByRole("button", { name: /^Delete dataset .+/i }).first();
  await expect(deleteArm).toBeVisible({ timeout: 30_000 });

  // Arm the delete confirmation.
  await deleteArm.click();
  const confirmBtn = page.getByRole("button", { name: "Delete dataset", exact: true });
  await expect(confirmBtn).toBeVisible({ timeout: 15_000 });

  // Accessibility: the destructive action must be keyboard-focusable.
  await confirmBtn.focus();
  await expect(confirmBtn).toBeFocused();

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
  // Light theme: the button tracks the resolved token.
  const light = await checkColor();
  expect(light.tokenResolved, "destructive token (light)").not.toBe("");
  expect(light.match, `button bg ${light.bg} vs token ${light.tokenResolved} (light)`).toBe(true);

  // Dark theme: the token resolves to a different value, and the button
  // still tracks it (no blend / opacity modifier in the variant).
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  await expect(confirmBtn).toBeVisible({ timeout: 5_000 });
  // The button variant carries `transition-colors`: for ~150 ms after the
  // class flip the computed background-color still interpolates from the
  // light value (the first CI dark-theme read caught rgb(179, 56, 64) at
  // t≈0 while the untransitioned probe already resolved the dark token).
  // Poll until the transition lands, then assert on the settled state.
  await expect
    .poll(async () => (await checkColor()).match, { timeout: 2_000 })
    .toBe(true);
  const dark = await checkColor();
  expect(dark.tokenResolved, "destructive token (dark)").not.toBe("");
  expect(dark.match, `button bg ${dark.bg} vs token ${dark.tokenResolved} (dark)`).toBe(true);
  expect(dark.tokenResolved, "token changes in dark").not.toBe(light.tokenResolved);
  await page.evaluate(() => document.documentElement.classList.remove("dark"));

  // Cancel to keep backend state clean.
  const cancelBtn = page.getByRole("button", { name: "Cancel", exact: true }).first();
  if (await cancelBtn.isVisible().catch(() => false)) {
    await cancelBtn.click();
  }

  expect(pageErrors).toEqual([]);
});

test("datasets delete removes the seeded dataset", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Datasets$/i }).first()).toBeVisible({ timeout: 45_000 });
  await page.getByRole("button", { name: /^Datasets$/i }).first().click();

  const loadDemo = page.getByRole("button", { name: /^Load demo$/i }).first();
  await expect(loadDemo).toBeVisible({ timeout: 30_000 });
  await loadDemo.click();
  const confirmLoad = page.getByRole("button", { name: /^Confirm load$/i }).first();
  await expect(confirmLoad).toBeVisible({ timeout: 15_000 });
  await confirmLoad.click();
  await expect(page.getByRole("button", { name: /^Confirm load$/i })).toHaveCount(0, { timeout: 60_000 });

  const inspectStage = page.getByRole("button", { name: /Inspect/i }).first();
  await expect(inspectStage).toBeVisible({ timeout: 30_000 });
  await inspectStage.click();
  const deleteArm = page.getByRole("button", { name: /^Delete dataset .+/i }).first();
  await expect(deleteArm).toBeVisible({ timeout: 30_000 });
  await deleteArm.click();
  const confirmBtn = page.getByRole("button", { name: "Delete dataset", exact: true });
  await expect(confirmBtn).toBeVisible({ timeout: 15_000 });
  await confirmBtn.click();

  // The delete confirmation card should disappear and a notice should appear.
  await expect(confirmBtn).toBeHidden({ timeout: 30_000 });
  await expect(page.getByText(/from the registry\./i)).toBeVisible({ timeout: 15_000 });

  expect(pageErrors).toEqual([]);
});

test("full-stack workspaces load without page errors", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await expect(page.getByRole("button", { name: /^Datasets$/i }).first()).toBeVisible({ timeout: 45_000 });

  for (const label of ["Introduction", "Datasets", "Machine Learning", "Visualization"]) {
    const btn = page.getByRole("button", { name: new RegExp(`^${label}$`, "i") }).first();
    if (await btn.isVisible().catch(() => false)) {
      await btn.click();
      await page.waitForLoadState("networkidle").catch(() => {});
    }
  }

  expect(pageErrors, "page errors while navigating workspaces").toEqual([]);
});

for (const width of [375, 768]) {
  test(`introduction workspace no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.goto("/");
    await expect(page.getByRole("button", { name: /^Introduction$/i }).first()).toBeVisible({ timeout: 45_000 });
    await page.getByRole("button", { name: /^Introduction$/i }).first().click();
    await expect(page.getByRole("button", { name: /^Introduction$/i }).first()).toBeVisible({ timeout: 10_000 });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
    expect(pageErrors).toEqual([]);
  });
}

for (const width of [375, 768]) {
  test(`datasets workspace no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.goto("/");
    await expect(page.getByRole("button", { name: /^Datasets$/i }).first()).toBeVisible({ timeout: 45_000 });
    await page.getByRole("button", { name: /^Datasets$/i }).first().click();
    await expect(page.getByRole("button", { name: /^Load demo$/i }).first()).toBeVisible({ timeout: 30_000 });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);
    expect(pageErrors).toEqual([]);
  });
}
