import { expect, test } from "@playwright/test";

/**
 * One browser-level smoke test of the production build.
 *
 * No Python backend runs beside this lane. Two honest states are painted:
 * the transient "connecting" card, and the recovery screen behind it. The
 * handshake against the static preview server fails almost at once (the
 * preview answers the API path with the SPA fallback), so the transient
 * card can be gone before the first assertion runs. This test therefore
 * pins the SETTLED state — the recovery screen and its retry control —
 * which is the state a user with no backend actually sees.
 *
 * What it still catches: a blank page, a missing bundle, a page that
 * hangs on the handshake, and any uncaught exception at module load.
 */
test("the built interface boots and reaches the recovery screen", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");

  // The recovery screen is the only surface that carries this control.
  await expect(
    page.getByRole("button", { name: /Retry the startup handshake/i }),
  ).toBeVisible({ timeout: 45_000 });

  // The headline names the real cause; no backend means one of the honest
  // startup/network/protocol headlines, never a fabricated success.
  await expect(
    page.getByRole("heading", {
      name: /The backend (could not be reached|did not start|is not healthy|rejected this app's request)/,
    }),
  ).toBeVisible();

  // A page that painted and then threw is not a boot.
  expect(pageErrors).toEqual([]);
});
