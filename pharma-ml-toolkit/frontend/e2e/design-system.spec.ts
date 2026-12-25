import { expect, test } from "@playwright/test";

/**
 * Design-system smoke test for the built interface.
 *
 * The jsdom/vitest lane renders components but never a real browser, so it
 * cannot catch a token that resolves to nothing in a real cascade. This
 * lane loads the production build (no backend) and pins the recovery
 * screen, then reads the design-system custom properties off the document
 * root in both the light and dark themes.
 *
 * Scope: token resolution only — not a visual diff, not a workflow run.
 */
test("design-system tokens resolve in light and dark themes", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");

  await expect(
    page.getByRole("button", { name: /Retry the startup handshake/i }),
  ).toBeVisible({ timeout: 45_000 });

  const tokenNames = [
    "--color-status-error",
    "--color-status-warning",
    "--color-destructive-foreground",
    "--shadow-card",
    "--shadow-elevated",
  ];

  const readTokens = async () =>
    page.evaluate((names) => {
      const root = document.documentElement;
      const style = getComputedStyle(root);
      return Object.fromEntries(
        names.map((name) => [name, style.getPropertyValue(name).trim()]),
      );
    }, tokenNames);

  const light = await readTokens();
  for (const name of tokenNames) {
    expect(light[name], `${name} (light)`).not.toBe("");
  }

  // Flip to dark and re-read; values must still resolve and differ for the
  // color tokens that are theme-dependent.
  await page.evaluate(() => document.documentElement.classList.add("dark"));
  const dark = await readTokens();
  for (const name of tokenNames) {
    expect(dark[name], `${name} (dark)`).not.toBe("");
  }
  expect(dark["--color-status-error"]).not.toBe(light["--color-status-error"]);

  await page.evaluate(() => document.documentElement.classList.remove("dark"));

  expect(pageErrors).toEqual([]);
});
