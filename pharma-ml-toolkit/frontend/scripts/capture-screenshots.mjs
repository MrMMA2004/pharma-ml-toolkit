#!/usr/bin/env node
/**
 * Capture the README's Studio screenshots, so the page's evidence can be
 * rebuilt by anyone — and so CI can prove the capture path still works.
 *
 * The script talks to servers you start yourself. It writes one file per
 * capture and refuses to replace a file that already exists unless you pass
 * --force, because a screenshot is evidence and a silent overwrite would
 * hide which build produced it.
 *
 * Start the two servers first, from `pharma-ml-toolkit/frontend`:
 *
 *   npm run dev                                   # Studio frontend, port 5174
 *   python -m pharmaml.api                        # FastAPI sidecar (for the demo table)
 *
 * Then run, from the same directory:
 *
 *   node scripts/capture-screenshots.mjs --round 460 \
 *     --backend http://127.0.0.1:8000 --session-token <token>
 *
 * The token is the one from the backend's `PHARMAML-READY` handshake. It
 * rides the `X-Session-Token` header, and the script never writes it to a
 * file or to its output.
 *
 * Without --backend the script captures only the Introduction page and says
 * that the Machine Learning capture was skipped. With --backend both files
 * are written, and the script exits non-zero if either one is missing. A
 * missing capture is never reported as a successful one.
 *
 * `--prefix` replaces the file-name stem. The default stem is `r<round>`, the
 * name the landing page uses. CI passes `--prefix ci-r<run number>` so a CI
 * artifact never enters the page's round sequence: a run number is not a
 * capture round, and the page check must not treat it as a newer capture.
 */

import { mkdir, access, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_OUT = path.resolve(HERE, "../../docs/gui/screenshots");
const USAGE =
  "usage: node scripts/capture-screenshots.mjs --round N " +
  "[--url URL] [--backend URL] [--session-token TOKEN] [--out-dir DIR] " +
  "[--prefix STEM] [--force]";

function parseArgs(argv) {
  const options = {
    url: "http://127.0.0.1:5174",
    backend: null,
    sessionToken: process.env.PHARMAML_SESSION_TOKEN || null,
    round: null,
    prefix: null,
    outDir: DEFAULT_OUT,
    force: false,
    help: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    const value = () => {
      const next = argv[index + 1];
      if (!next || next.startsWith("--")) {
        throw new Error(`${arg} needs a value`);
      }
      index += 1;
      return next;
    };
    if (arg === "--url") options.url = value();
    else if (arg === "--backend") options.backend = value().replace(/\/$/, "");
    else if (arg === "--session-token") options.sessionToken = value();
    else if (arg === "--round") options.round = value();
    else if (arg === "--prefix") options.prefix = value();
    else if (arg === "--out-dir") options.outDir = path.resolve(value());
    else if (arg === "--force") options.force = true;
    else if (arg === "--help" || arg === "-h") options.help = true;
    else throw new Error(`unknown argument: ${arg}`);
  }
  return options;
}

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

async function settle(page) {
  await page.waitForLoadState("networkidle");
  // One short pause lets a chart or table finish its own render.
  await page.waitForTimeout(750);
}

async function loadDemoSample(backend, sessionToken) {
  const headers = { "content-type": "application/json" };
  if (sessionToken) headers["X-Session-Token"] = sessionToken;
  const response = await fetch(`${backend}/api/v1/samples/qsar-classification/load`, {
    method: "POST",
    headers,
  });
  if (!response.ok) {
    const hint =
      response.status === 401 || response.status === 403
        ? " — pass the handshake token with --session-token"
        : "";
    throw new Error(
      `demo sample load failed: ${response.status} ${await response.text()}${hint}`,
    );
  }
  return response.json();
}

async function capture(page, file, options, label) {
  if (!options.force && (await exists(file))) {
    throw new Error(`refusing to overwrite ${file}; pass --force to replace it`);
  }
  await page.screenshot({ path: file, fullPage: false });
  const size = (await stat(file)).size;
  if (size === 0) {
    throw new Error(`${label} capture is empty: ${file}`);
  }
  console.log(`wrote ${file} (${size} bytes)`);
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    console.log(USAGE);
    return;
  }
  if (!options.round || !/^\d+$/.test(options.round)) {
    throw new Error("--round N is required (the capture round number)");
  }
  // The stem becomes a file name, so keep it to characters a file name takes.
  const stem = options.prefix ?? `r${options.round}`;
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]*$/.test(stem)) {
    throw new Error(
      "--prefix must start with a letter or digit and hold only letters, " +
        "digits, dots, dashes and underscores",
    );
  }
  await mkdir(options.outDir, { recursive: true });

  const introduction = path.join(options.outDir, `${stem}-introduction-desktop.png`);
  const machineLearning = path.join(
    options.outDir,
    `${stem}-machine-learning-desktop.png`,
  );

  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({
      viewport: { width: 1600, height: 1000 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();

    await page.goto(options.url, { waitUntil: "load" });
    await settle(page);
    await capture(page, introduction, options, "Introduction");

    if (!options.backend) {
      console.log(
        "skipped the Machine Learning capture: no --backend given, so the " +
          "bundled QSAR demo cannot be loaded",
      );
      return;
    }
    const sample = await loadDemoSample(options.backend, options.sessionToken);
    console.log(`loaded the demo sample: ${JSON.stringify(sample).slice(0, 200)}`);

    await page.setViewportSize({ width: 1600, height: 720 });
    await page.getByRole("button", { name: "Machine Learning" }).click();
    await settle(page);
    await capture(page, machineLearning, options, "Machine Learning");
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(`capture failed: ${error.message}`);
  process.exit(1);
});
