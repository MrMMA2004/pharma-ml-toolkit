import { expect, test } from "@playwright/test";

/**
 * Design-system smoke test for the built interface.
 *
 * The jsdom/vitest lane renders components but never a real browser, so it
 * cannot catch a token that resolves to nothing in a real cascade, a layout
 * that overflows on a phone, or an uncaught error at module load. This
 * lane loads the production build (no backend) and pins the recovery screen.
 *
 * Scope: token resolution, responsive overflow, and console cleanliness —
 * not a visual diff, not a workflow run.
 */
const TOKEN_NAMES = [
  "--color-status-error",
  "--color-status-warning",
  "--color-status-success",
  "--color-status-info",
  "--color-destructive-foreground",
  "--shadow-card",
  "--shadow-elevated",
];

test("design-system tokens resolve in light and dark themes", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await expect(
    page.getByRole("button", { name: /Retry the startup handshake/i }),
  ).toBeVisible({ timeout: 45_000 });

  const readTokens = async () =>
    page.evaluate((names) => {
      const style = getComputedStyle(document.documentElement);
      return Object.fromEntries(
        names.map((name) => [name, style.getPropertyValue(name).trim()]),
      );
    }, TOKEN_NAMES);

  const light = await readTokens();
  for (const name of TOKEN_NAMES) {
    expect(light[name], `${name} (light)`).not.toBe("");
  }

  await page.evaluate(() => document.documentElement.classList.add("dark"));
  const dark = await readTokens();
  for (const name of TOKEN_NAMES) {
    expect(dark[name], `${name} (dark)`).not.toBe("");
  }
  for (const name of ["--color-status-error", "--color-status-warning", "--color-status-success", "--color-status-info"]) {
    expect(dark[name], `${name} differs between themes`).not.toBe(light[name]);
  }

  await page.evaluate(() => document.documentElement.classList.remove("dark"));
  expect(pageErrors).toEqual([]);
});

for (const width of [375, 768, 1440]) {
  test(`recovery screen has no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const consoleErrors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    const pageErrors: string[] = [];
    page.on("pageerror", (error) => pageErrors.push(error.message));

    await page.goto("/");
    await expect(
      page.getByRole("button", { name: /Retry the startup handshake/i }),
    ).toBeVisible({ timeout: 45_000 });

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `horizontal overflow at ${width}px`).toBeLessThanOrEqual(1);

    expect(pageErrors).toEqual([]);
    // Filter out known third-party noise; surface anything else.
    const unexpected = consoleErrors.filter(
      (m) => !/favicon|analytics|third.party/i.test(m),
    );
    expect(unexpected, "console errors").toEqual([]);
  });
}
