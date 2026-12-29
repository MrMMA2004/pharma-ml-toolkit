import { expect, test } from "@playwright/test";

/**
 * Part 35 follow-up smoke: the new surfaces (card format selectors,
 * multi-task panel) must not break the production bundle at load time.
 * No backend runs in this lane, so this pins the settled boot state and
 * the absence of uncaught errors, the same contract as boot.spec.ts.
 */
test("part 35 follow-up surfaces load without uncaught errors", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");

  await expect(
    page.getByRole("button", { name: /Retry the startup handshake/i }),
  ).toBeVisible({ timeout: 45_000 });

  expect(pageErrors).toEqual([]);
});
