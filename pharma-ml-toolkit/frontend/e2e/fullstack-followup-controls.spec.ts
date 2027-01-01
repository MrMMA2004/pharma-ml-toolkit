import { expect, test } from "@playwright/test";

/**
 * Full-stack smoke for the controls that were first verified by hand in a
 * Linux dev session (recorded in docs/QA/OPEN_ITEMS.md).
 *
 * This spec covers the offline connector panel end to end: a local PubChem
 * CSV is uploaded, mapped by the real backend connector, the cached
 * artifact is reported, and an explicit target registers a dataset. It
 * needs the backend + Vite dev server started by e2e/start-fullstack.sh.
 */

const PUBCHEM_CSV = [
  "SMILES,CID,IUPACName,MolecularWeight",
  "CCO,702,ethanol,46.07",
  "c1ccccc1,241,benzene,78.11",
  ",1,missing,16.04",
  "",
].join("\n");

test("offline connector panel maps a local CSV and registers a target-backed dataset", async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));

  await page.goto("/");
  await page
    .getByRole("navigation", { name: "Workspaces" })
    .waitFor({ state: "visible", timeout: 45_000 });

  await page
    .getByRole("navigation", { name: "Workspaces" })
    .getByRole("button", { name: "Datasets", exact: true })
    .click();
  await page.getByRole("button", { name: "Import", exact: true }).first().click();

  const panel = page.getByRole("region", {
    name: "External connectors (offline PubChem CSV)",
  });
  await expect(panel).toBeVisible({ timeout: 20_000 });

  await panel.locator('input[type="file"]').setInputFiles({
    name: "pubchem.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(PUBCHEM_CSV, "utf-8"),
  });
  await panel.getByRole("button", { name: "Map and cache CSV" }).click();
  await expect(panel.getByRole("status")).toContainText(
    "3 row(s) read · 2 mapped row(s) · 1 dropped (missing SMILES)",
  );

  await panel.getByLabel("Target column (optional)").fill("molecular_weight");
  await panel.getByRole("button", { name: "Map and cache CSV" }).click();
  await expect(
    panel.getByRole("button", { name: "Select dataset" }),
  ).toBeVisible({ timeout: 20_000 });
  await expect(panel.getByText("Registered dataset")).toBeVisible();

  expect(pageErrors).toEqual([]);
});
