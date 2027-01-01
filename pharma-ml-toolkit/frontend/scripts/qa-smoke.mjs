#!/usr/bin/env node
/**
 * Browser QA smoke run over every workspace.
 *
 * It loads the Studio interface, walks all ten workspaces, loads the
 * first available demo sample in each, and checks:
 *   - console errors and uncaught page errors;
 *   - failed network calls (HTTP status >= 400 or a failed request);
 *   - page-level horizontal overflow at 375, 768 and 1440 px;
 *   - accessibility violations through axe-core per workspace.
 *
 * It writes one screenshot per workspace and width into --out-dir.
 *
 * Start the dev server with a backend and a session token first:
 *
 *   VITE_PHARMAML_TOKEN=<token> npm run dev -- --port 3000
 *   node scripts/qa-smoke.mjs --url http://127.0.0.1:3000 --out-dir /tmp/qa-smoke
 */

import { mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const WIDTHS = [375, 768, 1440];
const WORKSPACES = [
  ["introduction", "Introduction"],
  ["datasets", "Datasets"],
  ["machine-learning", "Machine Learning"],
  ["deep-learning", "Deep Learning"],
  ["generative-ai", "Generative AI"],
  ["molecular-docking", "Molecular Docking"],
  ["pkpd", "PK/PD"],
  ["molecular-dynamics", "Molecular Dynamics Analysis"],
  ["bacteriology-amr", "Bacteriology & AMR"],
  ["visualization", "Visualization"],
];

function parseArgs(argv) {
  const options = {
    url: "http://127.0.0.1:3000",
    outDir: path.resolve(HERE, "../qa-smoke-output"),
    screenshots: true,
    a11y: true,
    help: false,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const value = () => {
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) throw new Error(`${arg} needs a value`);
      i += 1;
      return next;
    };
    if (arg === "--url") options.url = value().replace(/\/$/, "");
    else if (arg === "--out-dir") options.outDir = path.resolve(value());
    else if (arg === "--no-screenshots") options.screenshots = false;
    else if (arg === "--no-a11y") options.a11y = false;
    else if (arg === "--help" || arg === "-h") options.help = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  return options;
}

const options = parseArgs(process.argv.slice(2));
if (options.help) {
  console.log(
    "usage: node scripts/qa-smoke.mjs [--url URL] [--out-dir DIR] [--no-screenshots] [--no-a11y]",
  );
  process.exit(0);
}

await mkdir(options.outDir, { recursive: true });

const issues = [];
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
});
const page = await context.newPage();
page.setDefaultTimeout(15_000);

let currentWorkspace = "boot";
function recordIssue(issue) {
  issues.push(issue);
}
page.on("console", (message) => {
  if (message.type() === "error") {
    recordIssue({
      workspace: currentWorkspace,
      kind: "console",
      detail: message.text().slice(0, 400),
    });
  }
});
page.on("pageerror", (error) => {
  recordIssue({
    workspace: currentWorkspace,
    kind: "pageerror",
    detail: error.message.slice(0, 400),
  });
});
page.on("response", (response) => {
  if (response.status() >= 400) {
    recordIssue({
      workspace: currentWorkspace,
      kind: "http",
      detail: `${response.status()} ${response.url()}`,
    });
  }
});
page.on("requestfailed", (request) => {
  recordIssue({
    workspace: currentWorkspace,
    kind: "requestfailed",
    detail: `${request.method()} ${request.url()} (${request.failure()?.errorText ?? "failed"})`,
  });
});

async function overflow() {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
}

async function loadDemoData() {
  // Demo data lives on the Overview stage.
  const overview = page.getByRole("button", { name: "Overview", exact: true }).first();
  if (await overview.count()) {
    await overview.click();
    await page.waitForTimeout(500);
  }
  const anyDemo = await page.getByRole("button", { name: "Load demo" }).count();
  if (anyDemo === 0) return "no demo card";
  // Prefer a sample this workflow can load directly: non-tabular samples,
  // or a table that names its target column. A feature-only matrix with no
  // target column is rejected by the backend's tabular importer (422).
  const rows = page
    .locator("li")
    .filter({ has: page.getByRole("button", { name: "Load demo" }) });
  const count = await rows.count();
  const candidates = [];
  for (let i = 0; i < count; i += 1) {
    const row = rows.nth(i);
    const title = (await row.innerText()).slice(0, 120);
    const text = await row.innerText();
    const button = row.getByRole("button", { name: "Load demo" });
    if (!(await button.isEnabled())) continue;
    const tabular = text.includes("table \u2192 dataset");
    const hasTarget = /target\s+\S/.test(text);
    candidates.push({ title, button, preferred: !tabular || hasTarget });
  }
  candidates.sort((a, b) => Number(b.preferred) - Number(a.preferred));
  if (candidates.length === 0) return "no enabled demo sample";

  let lastError = "";
  for (const candidate of candidates.slice(0, 6)) {
    let failed = false;
    try {
      await candidate.button.click();
      await page.getByRole("button", { name: "Confirm load" }).first().click();
      await page.waitForTimeout(1200);
      const alert = page.locator('[role="alert"]').filter({ hasText: /load failed|catalog failed/i });
      if ((await alert.count()) > 0) {
        lastError = (await alert.last().innerText()).slice(0, 200);
        failed = true;
      }
    } catch (error) {
      lastError = String(error).slice(0, 200);
      failed = true;
    }
    if (!failed) {
      return "loaded";
    }
    recordIssue({
      workspace: currentWorkspace,
      kind: "demo",
      detail: `${candidate.title}: ${lastError}`,
    });
  }
  return `demo load error: ${lastError || "no sample loaded"}`;
}

const report = [];
await page.goto(options.url, { waitUntil: "domcontentloaded" });
await page
  .getByRole("navigation", { name: "Workspaces" })
  .waitFor({ state: "visible", timeout: 60_000 });

for (const [id, label] of WORKSPACES) {
  currentWorkspace = id;
  const navButton = page
    .getByRole("navigation", { name: "Workspaces" })
    .getByRole("button", { name: label, exact: true });
  await navButton.click();
  await page.waitForTimeout(700);

  const demo = await loadDemoData();

  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(350);
    const size = await overflow();
    if (size.scrollWidth > size.innerWidth + 1) {
      issues.push({
        workspace: id,
        kind: "overflow",
        detail: `${width}px viewport: scrollWidth=${size.scrollWidth}`,
      });
    }
    if (options.screenshots) {
      await page.screenshot({
        path: path.join(options.outDir, `${id}-${width}.png`),
        fullPage: false,
      });
    }
  }

  if (options.a11y) {
    await page.setViewportSize({ width: 1440, height: 900 });
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa"])
      .analyze();
    for (const violation of results.violations) {
      for (const node of violation.nodes) {
        issues.push({
          workspace: id,
          kind: "a11y",
          detail: `${violation.id} (${violation.impact ?? "unknown"}, ${violation.nodes.length} node(s)): ${violation.help} at ${node.target.join(" ")}`,
        });
      }
    }
  }
  report.push({ id, demo });
}

await browser.close();

for (const row of report) {
  console.log(`${row.id}: demo ${row.demo}`);
}
if (issues.length > 0) {
  console.error(`\n${issues.length} QA issue(s):`);
  for (const issue of issues) {
    console.error(`- [${issue.workspace}] ${issue.kind}: ${issue.detail}`);
  }
  process.exit(1);
}
console.log(
  `\nQA smoke passed: ${WORKSPACES.length} workspaces, widths ${WIDTHS.join("/")}, screenshots in ${options.outDir}`,
);
