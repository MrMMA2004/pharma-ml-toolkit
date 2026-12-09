import { expect, test } from "@playwright/test";

/**
 * One browser-level smoke test of the production build.
 *
 * No Python backend runs beside this lane. That is the point: with no
 * sidecar the app must still load its JavaScript and CSS, mount React, and
 * settle on the startup handshake screen with its retry control. A blank
 * page, a missing bundle or an uncaught exception fails here, and the
 * jsdom lane could never see any of those.
 */
test("the built interface boots and reaches the startup handshake", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");

  // The wordmark and the boot headline are the first painted content.
  await expect(page.getByText("PharmaML Studio").first()).toBeVisible();
  await expect(
    page.getByRole("heading", { name: /Starting the local scientific backend/i }),
  ).toBeVisible();

  // With no backend, the handshake must end in the recovery screen, not hang
  // and not blank out. The retry control proves the failed phase rendered.
  await expect(
    page.getByRole("button", { name: /Retry the startup handshake/i }),
  ).toBeVisible({ timeout: 45_000 });

  expect(pageErrors).toEqual([]);
});
