#!/usr/bin/env node
/**
 * Installed PharmaML Studio acceptance runner.
 *
 * Attaches Playwright to the REAL installed Tauri/WebView2 window over CDP.
 * It does not start Vite or a source-tree Python backend. The parent CI
 * process must launch the installed host with:
 *   WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=<port>
 *   WEBVIEW2_USER_DATA_FOLDER=<isolated-directory>
 *   PHARMAML_STUDIO_DATA=<isolated-directory>
 *
 * The smoke covers all ten workspace navigation targets, then performs the
 * real Datasets demo-import -> Inspect -> result/visualization/download-surface
 * path. A configurable soak loop repeatedly navigates the installed UI and
 * samples the actual host/sidecar process metrics from Windows PowerShell.
 */
import { chromium } from "@playwright/test";
import { execFileSync, spawn } from "node:child_process";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";

const WORKSPACES = [
  "Introduction",
  "Datasets",
  "Machine Learning",
  "Deep Learning",
  "Generative AI",
  "Molecular Docking",
  "PK/PD",
  "Molecular Dynamics Analysis",
  "Bacteriology & AMR",
  "Visualization",
];
const MB = 1024 * 1024;

function argsFrom(argv) {
  const values = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (!argv[i].startsWith("--")) continue;
    const key = argv[i].slice(2);
    values[key] = argv[i + 1] && !argv[i + 1].startsWith("--") ? argv[++i] : true;
  }
  return values;
}

function workspacePattern(label) {
  return new RegExp(
    "^" + label.replace(/[.*+?^$()|[\]\\]/g, "\\$&") + "$",
    "i",
  );
}

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

async function waitForCondition(readValue, timeoutMs, description) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const value = readValue();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error("Timed out waiting for " + description);
}

async function waitForCdp(port, timeoutMs = 180_000) {
  const endpoint = "http://127.0.0.1:" + port + "/json/version";
  const deadline = Date.now() + timeoutMs;
  let lastError = "CDP endpoint has not responded";
  while (Date.now() < deadline) {
    try {
      const response = await fetch(endpoint, { signal: AbortSignal.timeout(3000) });
      if (response.ok) return await response.json();
      lastError = "HTTP " + response.status;
    } catch (error) {
      lastError = String(error);
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  throw new Error("WebView2 CDP did not become ready: " + lastError);
}

function attachAcceptanceListeners(page, report, jobResultPayloads) {
  page.on("pageerror", (error) => report.pageErrors.push(error.message));
  page.on("response", async (response) => {
    const url = response.url();
    if (
      url.includes("/api/v1/jobs/") &&
      /\/result(?:\?|$)/.test(url) &&
      response.status() === 200
    ) {
      try {
        const payload = await response.json();
        if (payload && typeof payload === "object" && "result" in payload) {
          jobResultPayloads.push(payload);
        }
      } catch (error) {
        report.pageErrors.push("Unable to decode job result response: " + String(error));
      }
    }
  });
  page.on("console", (message) => {
    if (message.type() === "error") report.consoleErrors.push(message.text());
  });
  page.on("response", async (response) => {
    const url = response.url();
    const status = response.status();
    if (url.includes("/api/v1/") && (status >= 400 || status === 422)) {
      report.apiFailures.push({
        at: new Date().toISOString(),
        status,
        url,
      });
    }

    // Count completed responses, not requests: this is the denominator for
    // the per-response profiler completeness gate below.
    if (url.includes("/api/v1/system/resources")) {
      report.systemApiRequests.resources += 1;
      if (process.env.PHARMAML_RESOURCE_PROFILE_HANDLES === "1") {
        if (status !== 200) {
          report.resourceHandleProfileErrors.push({
            at: new Date().toISOString(),
            status,
            reason: "The resource endpoint returned a non-200 response.",
          });
        } else {
          try {
            const payload = await response.json();
            const profile = payload && typeof payload === "object"
              ? payload.resource_profile
              : null;
            if (profile && typeof profile === "object" && !Array.isArray(profile)) {
              report.resourceHandleProfileSamples.push({
                observedAt: new Date().toISOString(),
                status,
                ...profile,
              });
            } else {
              report.resourceHandleProfileErrors.push({
                at: new Date().toISOString(),
                status,
                reason: "The response omitted the resource_profile object.",
              });
            }
          } catch (error) {
            report.resourceHandleProfileErrors.push({
              at: new Date().toISOString(),
              status,
              reason: "Unable to decode resource-profile response: " + String(error),
            });
          }
        }
      }
    }
    if (url.includes("/api/v1/system/compute-scheduler")) {
      report.systemApiRequests.computeScheduler += 1;
    }

    if (
      url.includes("/api/v1/chemistry/fingerprints") ||
      url.includes("/api/v1/ml/feature-selection") ||
      url.includes("/api/v1/ml/import") ||
      url.includes("/api/v1/multiresponse/") ||
      url.includes("/api/v1/jobs/")
    ) {
      report.apiTrace ??= [];
      report.apiTrace.push({
        at: new Date().toISOString(),
        status,
        method: response.request().method(),
        url,
      });
    }
  });
}

async function connectInstalledWebView2(port, report, jobResultPayloads) {
  await waitForCdp(port);
  const browser = await chromium.connectOverCDP("http://127.0.0.1:" + port, {
    timeout: 30_000,
  });
  const contexts = browser.contexts();
  if (!contexts.length) {
    await browser.close().catch(() => undefined);
    throw new Error("WebView2 CDP exposed no browser context.");
  }
  const context = contexts[0];
  const pageDeadline = Date.now() + 60_000;
  let page = null;
  while (Date.now() < pageDeadline) {
    const pages = context.pages().filter((candidate) => !candidate.isClosed());
    page = pages.find((candidate) => candidate.url().includes("tauri.localhost"))
      ?? pages.find((candidate) => candidate.url() !== "about:blank")
      ?? pages[0]
      ?? null;
    if (page) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!page) {
    await browser.close().catch(() => undefined);
    throw new Error("No live page was exposed by the installed WebView2 host.");
  }
  attachAcceptanceListeners(page, report, jobResultPayloads);
  await page.getByRole("button", { name: workspacePattern("Datasets") }).first()
    .waitFor({ state: "visible", timeout: 150_000 });
  return { browser, page };
}

async function restartInstalledStudioHost({
  hostPid,
  hostExe,
  hostCwd,
  cdpPort,
  hostPidFile,
}) {
  if (!Number.isInteger(hostPid) || hostPid < 1) {
    throw new Error("A valid original installed host PID is required for process restart.");
  }
  if (!hostExe || !hostCwd || !hostPidFile) {
    throw new Error("Installed host restart requires --host-exe, --host-cwd and --host-pid-file.");
  }
  const scriptPath = path.resolve("frontend/scripts/restart-installed-studio-host.ps1");
  const child = spawn(
    "powershell.exe",
    [
      "-NoLogo",
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      scriptPath,
      "-HostPid",
      String(hostPid),
      "-HostExe",
      hostExe,
      "-WorkingDirectory",
      hostCwd,
      "-CdpPort",
      String(cdpPort),
      "-HostPidFile",
      hostPidFile,
      "-TimeoutSeconds",
      "180",
    ],
    { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
  child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
  const result = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => {
      if (code !== 0) {
        reject(new Error("Installed host restart failed (" + code + "): " + stderr + stdout));
        return;
      }
      const lines = stdout.trim().split(/\r?\n/).filter((line) => line.trim() !== "");
      try {
        resolve(JSON.parse(lines[lines.length - 1]));
      } catch (error) {
        reject(new Error("Installed host restart returned invalid JSON: " + String(error) + "; output=" + stdout));
      }
    });
  });
  const nextPid = Number(result?.new_host_pid);
  if (!Number.isInteger(nextPid) || nextPid < 1 || nextPid === hostPid) {
    throw new Error("Installed host restart returned an invalid replacement PID.");
  }
  return result;
}

function windowsProcessSnapshot(hostPid) {
  const command = [
    "$ErrorActionPreference='Stop'",
    "$hostProcess=Get-Process -Id " + Number(hostPid) + " -ErrorAction Stop",
    "$rows=@()",
    "$rows += [pscustomobject]@{Name='studio-host';Id=$hostProcess.Id;CpuSeconds=$hostProcess.CPU;WorkingSetBytes=$hostProcess.WorkingSet64;PrivateBytes=$hostProcess.PrivateMemorySize64;Handles=$hostProcess.HandleCount;Threads=$hostProcess.Threads.Count}",
    "$backend=Get-Process -Name 'pharmaml-backend' -ErrorAction SilentlyContinue",
    "foreach($p in $backend){$rows += [pscustomobject]@{Name='backend-sidecar';Id=$p.Id;CpuSeconds=$p.CPU;WorkingSetBytes=$p.WorkingSet64;PrivateBytes=$p.PrivateMemorySize64;Handles=$p.HandleCount;Threads=$p.Threads.Count}}",
    "$webview=Get-Process -Name 'msedgewebview2' -ErrorAction SilentlyContinue",
    "foreach($p in $webview){$rows += [pscustomobject]@{Name='webview2-runtime';Id=$p.Id;CpuSeconds=$p.CPU;WorkingSetBytes=$p.WorkingSet64;PrivateBytes=$p.PrivateMemorySize64;Handles=$p.HandleCount;Threads=$p.Threads.Count}}",
    "$os=Get-CimInstance Win32_OperatingSystem",
    "$cpu=$null",
    "$cpuProvider=$null",
    "$cpuProviderNote=$null",
    "$cpuError=$null",
    "try{$cpuSample=Get-Counter -Counter '\\Processor(_Total)\\% Processor Time' -SampleInterval 1 -MaxSamples 1 -ErrorAction Stop;if($cpuSample.CounterSamples.Count -gt 0){$cpu=[double]$cpuSample.CounterSamples[0].CookedValue;$cpuProvider='Get-Counter'}else{$cpuProviderNote='Get-Counter returned no samples'}}catch{$cpuProviderNote='Get-Counter: '+$_.Exception.Message}",
    "if($null -eq $cpu){try{$cpuSample=Get-CimInstance -ClassName Win32_PerfFormattedData_PerfOS_Processor -Filter \"Name='_Total'\" -ErrorAction Stop;if($null -ne $cpuSample -and $null -ne $cpuSample.PercentProcessorTime){$cpu=[double]$cpuSample.PercentProcessorTime;$cpuProvider='Win32_PerfFormattedData_PerfOS_Processor'}else{$cpuProviderNote=($cpuProviderNote+'; Win32_PerfFormattedData_PerfOS_Processor returned no value').Trim('; ')}}catch{$cpuProviderNote=($cpuProviderNote+'; Win32_PerfFormattedData_PerfOS_Processor: '+$_.Exception.Message).Trim('; ')}}",
    "if($null -eq $cpu){try{$cpuRows=@(Get-CimInstance -ClassName Win32_Processor -ErrorAction Stop | Where-Object {$null -ne $_.LoadPercentage});if($cpuRows.Count -gt 0){$cpu=[double](($cpuRows | Measure-Object -Property LoadPercentage -Average).Average);$cpuProvider='Win32_Processor.LoadPercentage'}else{$cpuProviderNote=($cpuProviderNote+'; Win32_Processor.LoadPercentage returned no value').Trim('; ')}}catch{$cpuProviderNote=($cpuProviderNote+'; Win32_Processor.LoadPercentage: '+$_.Exception.Message).Trim('; ')}}",
    "if($null -eq $cpu){$cpuError=$cpuProviderNote}",
    "$snapshot=[pscustomobject]@{Processes=$rows;System=[pscustomobject]@{CpuPercent=$cpu;CpuProvider=$cpuProvider;CpuError=$cpuError;CpuProviderNote=$cpuProviderNote;TotalRamBytes=[int64]$os.TotalVisibleMemorySize*1024;FreeRamBytes=[int64]$os.FreePhysicalMemory*1024}}",
    "ConvertTo-Json -InputObject $snapshot -Compress",
  ].join("; ");
  const output = execFileSync(
    "powershell.exe",
    ["-NoLogo", "-NoProfile", "-NonInteractive", "-Command", command],
    { encoding: "utf8", timeout: 20_000, windowsHide: true },
  ).trim();
  const parsed = JSON.parse(output);
  const rows = Array.isArray(parsed.Processes) ? parsed.Processes : [parsed.Processes];
  if (!rows.some((row) => row.Name === "studio-host" && Number(row.Id) === Number(hostPid))) {
    throw new Error("The installed Studio host process is no longer present.");
  }
  if (!rows.some((row) => row.Name === "backend-sidecar")) {
    throw new Error("The installed backend sidecar is no longer present.");
  }
  if (!rows.some((row) => row.Name === "webview2-runtime")) {
    throw new Error("The installed WebView2 renderer/browser process is no longer present.");
  }
  return {
    processes: rows.map((row) => ({
      name: String(row.Name),
      pid: Number(row.Id),
      cpuSeconds: Number(row.CpuSeconds ?? 0),
      workingSetBytes: Number(row.WorkingSetBytes ?? 0),
      privateBytes: Number(row.PrivateBytes ?? 0),
      handles: Number(row.Handles ?? 0),
      threads: Number(row.Threads ?? 0),
    })),
    system: {
      cpuPercent: parsed.System?.CpuPercent == null ? null : Number(parsed.System.CpuPercent),
      cpuProvider: typeof parsed.System?.CpuProvider === "string" ? parsed.System.CpuProvider : null,
      cpuError: typeof parsed.System?.CpuError === "string" ? parsed.System.CpuError : null,
      cpuProviderNote: typeof parsed.System?.CpuProviderNote === "string" ? parsed.System.CpuProviderNote : null,
      totalRamBytes: Number(parsed.System?.TotalRamBytes ?? 0),
      freeRamBytes: Number(parsed.System?.FreeRamBytes ?? 0),
    },
  };
}


async function runOdeSmoke(page) {
  const pkpd = page.getByRole("button", { name: workspacePattern("PK/PD") }).first();
  await pkpd.waitFor({ state: "visible", timeout: 30_000 });
  await pkpd.click({ timeout: 15_000 });
  const fitStage = page.getByRole("button", { name: /Fit\/Simulate/i }).first();
  await fitStage.waitFor({ state: "visible", timeout: 30_000 });
  await fitStage.click({ timeout: 15_000 });

  await page.getByLabel("the ODE model source").fill([
    "d/dt(depot) = -KA * depot",
    "d/dt(centr) = KA * depot - KE * centr",
    "C2 = centr / V",
    "KA = 1.0; KE = 0.3; V = 10.0",
  ].join("\n"));
  await page.getByLabel("the ODE dosing event list").fill([
    "# one dosing record per line: time amt [rate= cmt= ii= addl=]",
    "0 100 cmt=depot ii=12 addl=2",
  ].join("\n"));
  await page.getByLabel("the ODE NCA column").fill("C2");
  const odeResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/api/v1/pkpd/ode") &&
      response.request().method() === "POST",
    { timeout: 180_000 },
  );
  await page.getByRole("button", { name: "Simulate ODE", exact: true })
    .click({ timeout: 180_000 });
  const odeResponse = await odeResponsePromise;
  if (!odeResponse.ok()) {
    throw new Error(`Installed PK/PD ODE API returned HTTP ${odeResponse.status()}.`);
  }
  const odePayload = await odeResponse.json();
  const odeTimes = odePayload.times;
  const c2 = odePayload.outputs?.C2;
  if (
    odePayload.n_points !== 49 ||
    !Array.isArray(odeTimes) ||
    odeTimes.length !== 49 ||
    !Array.isArray(c2) ||
    c2.length !== 49 ||
    odePayload.nca?.column !== "C2" ||
    c2.some((value) => !Number.isFinite(value))
  ) {
    throw new Error(
      "Installed PK/PD ODE response failed its 49-point C2/NCA contract.",
    );
  }
  const referenceC2 = (time) =>
    [0, 12, 24].reduce((total, doseTime) => {
      const elapsed = time - doseTime;
      if (elapsed < 0) return total;
      return total +
        (100 / (10 * (1 - 0.3))) *
          (Math.exp(-0.3 * elapsed) - Math.exp(-elapsed));
    }, 0);
  const referenceChecks = [0.5, 12.5].map((time) => {
    const index = odeTimes.findIndex((value) => Math.abs(value - time) < 1e-8);
    if (index < 0) {
      throw new Error(`Installed PK/PD ODE response omitted reference time ${time} h.`);
    }
    const expected = referenceC2(time);
    const observed = c2[index];
    const absoluteError = Math.abs(observed - expected);
    if (absoluteError > 0.002) {
      throw new Error(
        `Installed PK/PD ODE C2 mismatch at ${time} h: ${observed} vs ${expected} mg/L.`,
      );
    }
    return {
      time_h: time,
      expected_mg_l: expected,
      observed_mg_l: observed,
      absolute_error: absoluteError,
    };
  });
  await page.getByText(/states depot · centr/i).waitFor({
    state: "visible",
    timeout: 180_000,
  });
  await page.getByText(/outputs C2/i).waitFor({
    state: "visible",
    timeout: 30_000,
  });
  await page.getByText(/NCA over C2/i).waitFor({
    state: "visible",
    timeout: 30_000,
  });
  await page.getByText(/AUC/i).first().waitFor({
    state: "visible",
    timeout: 30_000,
  });
  return {
    model: "two-compartment oral depot -> central",
    event: "100 mg at t=0; q12h; 2 additional doses",
    time_grid_points: odePayload.n_points,
    output: "C2 = centr / V",
    nca_column: odePayload.nca.column,
    nca_summary: odePayload.nca.summary,
    engine: "ODEModel + solve_ode (RK4)",
    analytical_reference_checks: referenceChecks,
  };
}

async function runImportedStatPlotsSmoke(page, report) {
  // Load a real repository-provided QSAR regression sample so all six
  // StatPlots kinds have several continuous, varying numeric columns.
  const datasets = page.getByRole("button", { name: workspacePattern("Datasets") }).first();
  await datasets.click({ timeout: 15_000 });
  // DemoDataSection is mounted in WorkflowShell's Overview extra, not in
  // the currently selected calculation stage. Return to Overview before
  // locating the repository sample card.
  await page.getByRole("button", { name: /^Overview$/i }).first()
    .click({ timeout: 15_000 });
  const sampleRow = page.getByText(/qsar_regression\.csv/i).first().locator("xpath=ancestor::li");
  const loadDemo = sampleRow.getByRole("button", { name: /^Load demo$/i });
  await loadDemo.waitFor({ state: "visible", timeout: 30_000 });
  await loadDemo.click();
  const confirmLoad = sampleRow.getByRole("button", { name: /^Confirm load$/i });
  await confirmLoad.waitFor({ state: "visible", timeout: 15_000 });
  await confirmLoad.click();
  await confirmLoad.waitFor({ state: "detached", timeout: 90_000 });
  await sampleRow.getByText(/registered dataset /i).waitFor({
    state: "visible",
    timeout: 30_000,
  });

  await page.getByRole("button", { name: workspacePattern("Visualization") }).first()
    .click({ timeout: 15_000 });
  await page.getByRole("button", { name: /^\d+ · Choose Visualization$/i })
    .click({ timeout: 15_000 });
  await page.getByRole("button", { name: /^Statplots \(/i })
    .click({ timeout: 15_000 });
  await page.getByRole("button", { name: /^\d+ · Variables$/i })
    .click({ timeout: 15_000 });

  const datasetSelect = page.getByLabel("Imported dataset for StatPlots");
  await datasetSelect.waitFor({ state: "visible", timeout: 30_000 });
  // Sample imports register the curated display title as DatasetRecord.name;
  // the source filename remains provenance metadata and is not the option label.
  const option = datasetSelect.locator("option")
    .filter({ hasText: /QSAR regression set \(pIC50\)/i })
    .first();
  await option.waitFor({ state: "attached", timeout: 30_000 });
  const datasetId = await option.getAttribute("value");
  if (!datasetId) throw new Error("The imported QSAR regression dataset has no registered id.");
  await datasetSelect.selectOption(datasetId);

  const kinds = ["box", "histogram", "ecdf", "regression", "pairgrid", "clustermap"];
  const results = [];
  for (const [index, kind] of kinds.entries()) {
    if (index > 0) {
      await page.getByRole("button", { name: /^[0-9]+ · Variables$/i })
        .click({ timeout: 15_000 });
    }
    await page.getByRole("button", { name: kind, exact: true })
      .click({ timeout: 15_000 });

    if (kind === "regression") {
      await page.getByLabel("StatPlots x column").selectOption("descr_000");
      await page.getByLabel("StatPlots y column").selectOption("pIC50");
    } else if (kind === "pairgrid" || kind === "clustermap") {
      for (const column of ["descr_000", "descr_001", "descr_002"]) {
        const checkbox = page.getByRole("checkbox", { name: column, exact: true });
        if (!(await checkbox.isChecked())) await checkbox.check();
      }
    } else {
      await page.getByLabel("StatPlots values column").selectOption("descr_000");
    }

    await page.getByRole("button", { name: "Load aligned columns", exact: true })
      .click({ timeout: 30_000 });
    await page.getByText(new RegExp(kind + " from dataset", "i")).waitFor({
      state: "visible",
      timeout: 60_000,
    });

    await page.getByRole("button", { name: /^\d+ · Generate$/i })
      .click({ timeout: 15_000 });
    await page.getByRole("button", { name: "Generate", exact: true })
      .click({ timeout: 180_000 });
    const summary = page.getByText(new RegExp("^" + kind + " stats — [0-9]+ points$"));
    await page.getByRole("button", { name: /^\d+ · Inspect$/i })
      .click({ timeout: 15_000 });
    await summary.waitFor({ state: "visible", timeout: 120_000 });
    const summaryText = await summary.textContent();
    const points = Number(summaryText?.match(/(\d+) points$/)?.[1]);
    if (!Number.isInteger(points) || points < (kind === "pairgrid" || kind === "clustermap" ? 6 : 4)) {
      throw new Error(kind + " returned an invalid point/cell count: " + summaryText);
    }
    results.push({ kind, points, dataset_id: datasetId });
  }

  report.checks.installedImportedDatasetStatPlots = {
    dataset_id: datasetId,
    sample_id: "qsar-regression",
    sample_origin: "repository examples/data/qsar_regression.csv (synthetic benchmark fixture)",
    results,
  };
}

async function runInstalledOfflineConnectorSmoke(page, report) {
  const datasetsButton = page.getByRole("button", {
    name: workspacePattern("Datasets"),
  }).first();
  await datasetsButton.click({ timeout: 15_000 });
  await page.getByRole("button", { name: /^\d+ · Import$/i }).first()
    .click({ timeout: 15_000 });

  const panel = page.locator(
    'section[aria-label="External connectors (offline CSV)"]',
  );
  await panel.waitFor({ state: "visible", timeout: 30_000 });

  const outputDirectory = process.env.RUNNER_TEMP ?? process.cwd();
  const inputPath = path.join(outputDirectory, "pharmaml-installed-pubchem.csv");
  const savedPath = path.join(outputDirectory, "pharmaml-installed-pubchem-mapped.csv");
  await writeFile(
    inputPath,
    [
      "SMILES,CID,IUPACName,MolecularFormula,MolecularWeight",
      "CCO,702,ethanol,C2H6O,46.07",
      "CCC,7843,propane,C3H8,44.10",
      "c1ccccc1,241,benzene,C6H6,78.11",
      ",999,missing-smiles,CH4,1",
      "",
    ].join("\n"),
    "utf8",
  );

  await panel.getByLabel("Source dump").selectOption("pubchem");
  await panel.getByLabel("Local compound CSV file").setInputFiles(inputPath);
  await panel.getByLabel("Target column (optional)").fill("molecular_weight");
  await panel.getByLabel("Task").selectOption("regression");

  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/api/v1/connectors/pubchem/import") &&
      response.request().method() === "POST",
    { timeout: 120_000 },
  );
  await panel.getByRole("button", { name: "Map and cache CSV", exact: true })
    .click({ timeout: 30_000 });
  const response = await responsePromise;
  if (!response.ok()) {
    throw new Error("Installed PubChem connector returned HTTP " + response.status() + ".");
  }
  const payload = await response.json();
  if (
    payload.connector !== "pubchem-csv" ||
    payload.rows_in !== 4 ||
    payload.rows_out !== 3 ||
    payload.rows_dropped_missing_smiles !== 1 ||
    payload.dataset?.target !== "molecular_weight" ||
    payload.dataset?.derived?.workflow !== "connectors"
  ) {
    throw new Error(
      "Installed PubChem connector response failed its source, row-accounting or dataset-provenance contract: " +
      JSON.stringify(payload),
    );
  }
  await panel.getByRole("status").waitFor({ state: "visible", timeout: 30_000 });
  await panel.getByText(payload.dataset.name + " (" + payload.dataset.dataset_id + ")", {
    exact: false,
  }).waitFor({ state: "visible", timeout: 30_000 });
  await panel.getByRole("button", { name: "Select dataset", exact: true })
    .click({ timeout: 30_000 });

  const saveAutomation = startNativeSaveDialogAutomation(savedPath);
  await panel.getByRole("button", { name: "Download mapped CSV", exact: true })
    .click({ timeout: 30_000 });
  const dialogEvidence = await saveAutomation.result;
  const savedStats = await stat(savedPath);
  const savedBytes = await readFile(savedPath);
  const savedSha256 = createHash("sha256").update(savedBytes).digest("hex");
  const csv = savedBytes.toString("utf8");
  if (
    savedStats.size <= 0 ||
    savedStats.size !== savedBytes.length ||
    savedSha256 !== payload.artifact?.sha256 ||
    dialogEvidence.sha256 !== savedSha256 ||
    !csv.startsWith("smiles,pubchem_cid,name,molecular_formula,molecular_weight")
  ) {
    throw new Error(
      "Installed connector artifact failed the native Save dialog, canonical-column or SHA-256 read-back check.",
    );
  }
  report.checks.installedOfflineConnectorImport = {
    connector: payload.connector,
    source_rows: payload.rows_in,
    mapped_rows: payload.rows_out,
    dropped_missing_smiles: payload.rows_dropped_missing_smiles,
    dataset_id: payload.dataset.dataset_id,
    target: payload.dataset.target,
    artifact_id: payload.artifact.artifact_id,
    artifact_sha256: payload.artifact.sha256,
    saved_path: savedPath,
    saved_size_bytes: savedStats.size,
    read_back_sha256: savedSha256,
    native_save_dialog: dialogEvidence,
  };
  return report.checks.installedOfflineConnectorImport;
}

async function runTopKSmoke(page, datasetId, datasetName) {
  const machineLearning = page.getByRole("button", {
    name: workspacePattern("Machine Learning"),
  }).first();
  await machineLearning.click({ timeout: 15_000 });
  await page.getByRole("button", { name: /Select Dataset/i }).first()
    .click({ timeout: 15_000 });
  const datasetRow = page.getByRole("row").filter({ hasText: datasetName }).first();
  await datasetRow.waitFor({ state: "visible", timeout: 45_000 });
  await datasetRow.click({ timeout: 30_000 });
  const featureSelectionStage = page.getByRole("button", {
    name: /Feature Selection/i,
  }).first();
  await featureSelectionStage.click({ timeout: 15_000 });

  const method = page.getByLabel("The selection method");
  await method.waitFor({ state: "visible", timeout: 30_000 });
  await method.selectOption("variance");
  await page.getByLabel("The top-k bound").fill("3");
  const runButton = page.getByRole("button", {
    name: "Run the selection (sync)",
  });
  await runButton.waitFor({ state: "visible", timeout: 30_000 });
  await page.waitForFunction(() => {
    const candidate = Array.from(document.querySelectorAll("button")).find(
      (button) => button.textContent?.trim() === "Run the selection (sync)",
    );
    return Boolean(candidate && !candidate.disabled);
  }, null, { timeout: 45_000 });

  const responsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/api/v1/ml/feature-selection") &&
      response.request().method() === "POST",
    { timeout: 120_000 },
  );
  await runButton.click({ timeout: 30_000 });
  const response = await responsePromise;
  if (!response.ok()) {
    throw new Error(`Installed Top-K API returned HTTP ${response.status()}.`);
  }
  const payload = await response.json();
  const result = payload.report;
  const featureIds = Array.isArray(result?.feature_ids) ? result.feature_ids : [];
  const frequency = Array.isArray(result?.frequency) ? result.frequency : [];
  const contractFailures = [];
  if (payload.mode !== "sync") contractFailures.push("mode must be sync");
  if (result?.dataset_id !== datasetId) contractFailures.push("dataset_id mismatch");
  if (result?.method !== "variance") contractFailures.push("method must be variance");
  if (result?.claims_predictive_relevance !== false) contractFailures.push("unsupervised method must not claim predictive relevance");
  if (!Array.isArray(result?.selected_columns) || result.selected_columns.length !== 3) {
    contractFailures.push("exactly three selected_columns are required");
  }
  if (
    featureIds.length < 3 ||
    frequency.length !== featureIds.length ||
    new Set(frequency.map((entry) => entry?.feature)).size !== featureIds.length ||
    frequency.some((entry) =>
      typeof entry?.feature !== "string" ||
      !Number.isInteger(entry?.folds_selected) ||
      ![0, 1].includes(entry.folds_selected)
    )
  ) {
    contractFailures.push("frequency must cover every feature in the single full-frame pass");
  }
  if (
    Array.isArray(result?.selected_columns) &&
    result.selected_columns.some((name) => !featureIds.includes(name))
  ) {
    contractFailures.push("selected_columns must be present in feature_ids");
  }
  if (contractFailures.length) {
    throw new Error(
      "Installed Top-K response failed its unsupervised dataset/provenance/selected-column contract: " +
      JSON.stringify({
        failures: contractFailures,
        observed: {
          mode: payload.mode ?? null,
          dataset_id: result?.dataset_id ?? null,
          method: result?.method ?? null,
          selected_column_count: Array.isArray(result?.selected_columns) ? result.selected_columns.length : null,
          feature_id_count: featureIds.length,
          frequency_count: frequency.length,
          claims_predictive_relevance: result?.claims_predictive_relevance ?? null,
        },
      }),
    );
  }
  await page.getByText(/3 column\(s\) selected in the full-frame pass/).waitFor({
    state: "visible",
    timeout: 30_000,
  });
  await page.getByRole("table", { name: "The selection frequency table" })
    .waitFor({ state: "visible", timeout: 30_000 });
  return {
    dataset_id: datasetId,
    method: result.method,
    k: result.k,
    selected_columns: result.selected_columns,
    claims_predictive_relevance: result.claims_predictive_relevance,
    response_mode: payload.mode,
    engine_version: result.engine_version,
  };
}
function startNativeSaveDialogAutomation(targetPath) {
  const scriptPath = path.resolve("frontend/scripts/windows-native-save-dialog.ps1");
  const child = spawn(
    "powershell.exe",
    [
      "-NoLogo",
      "-NoProfile",
      "-NonInteractive",
      "-ExecutionPolicy",
      "Bypass",
      "-File",
      scriptPath,
      "-TargetPath",
      targetPath,
      "-TimeoutSeconds",
      "60",
    ],
    { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
  child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
  const result = new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", (code) => {
      if (code !== 0) {
        reject(new Error("Native save dialog automation failed (" + code + "): " + stderr + stdout));
        return;
      }
      const lines = stdout.trim().split(/\r?\n/);
      try {
        resolve(JSON.parse(lines[lines.length - 1]));
      } catch (error) {
        reject(new Error("Native save dialog automation returned invalid JSON: " + String(error) + "; output=" + stdout));
      }
    });
  });
  return { child, result };
}

async function runInstalledExperimentProvenanceSmoke(page, datasetName) {
  const exportStage = page.getByRole("button", {
    name: /Export$/i,
  }).first();
  await exportStage.click({ timeout: 20_000 });

  const panel = page.getByTestId("ml-experiment-provenance");
  await panel.waitFor({ state: "visible", timeout: 45_000 });
  await panel.getByRole("heading", { name: "Runtime environment card", exact: true })
    .waitFor({ state: "visible", timeout: 30_000 });
  await panel.getByText("Observed package versions", { exact: true }).waitFor({
    state: "visible",
    timeout: 60_000,
  });

  const datasetSelect = panel.getByLabel("Registered dataset");
  const option = datasetSelect.locator("option").filter({
    hasText: datasetName,
  }).first();
  await option.waitFor({ state: "attached", timeout: 30_000 });
  const datasetId = await option.getAttribute("value");
  if (!datasetId) {
    throw new Error("The provenance panel did not list the registered QSAR dataset.");
  }
  await datasetSelect.selectOption(datasetId);
  await panel.getByLabel("Declared split strategy")
    .fill("random train/test split (installed acceptance declaration)");
  await panel.getByLabel("Declared parameters JSON")
    .fill('{"purpose":"installed acceptance","seed":"42"}');

  await panel.getByRole("button", { name: "Create declared manifest" })
    .click({ timeout: 30_000 });
  await panel.getByText("declared-experiment-manifest.json", { exact: true })
    .waitFor({ state: "visible", timeout: 60_000 });

  const hashLine = await panel.locator("p").filter({ hasText: "SHA-256:" })
    .first().textContent();
  const expectedSha256 = hashLine?.match(/\b[a-f0-9]{64}\b/i)?.[0]?.toLowerCase();
  if (!expectedSha256) {
    throw new Error("The declared manifest artifact has no visible SHA-256 digest.");
  }

  const outputDirectory = process.env.RUNNER_TEMP ?? process.cwd();
  const manifestPath = path.join(outputDirectory, "pharmaml-installed-provenance-manifest.json");
  const saveAutomation = startNativeSaveDialogAutomation(manifestPath);
  await panel.getByRole("button", { name: "Save manifest JSON" })
    .click({ timeout: 30_000 });
  const dialogEvidence = await saveAutomation.result;
  const savedStats = await stat(manifestPath);
  const savedBytes = await readFile(manifestPath);
  const actualSha256 = createHash("sha256").update(savedBytes).digest("hex");
  if (
    savedStats.size <= 0 ||
    savedStats.size !== savedBytes.length ||
    actualSha256 !== expectedSha256 ||
    dialogEvidence.sha256 !== actualSha256 ||
    dialogEvidence.size_bytes !== savedStats.size
  ) {
    throw new Error("The installed declared-manifest save failed its SHA-256 or file read-back check.");
  }
  await panel.getByText(/file read-back verified/i).waitFor({
    state: "visible",
    timeout: 30_000,
  });

  // The comparison stays JSON-only: load the saved manifest bytes twice
  // through the visible file controls. No model binary is opened.
  await panel.getByLabel("First JSON record").setInputFiles(manifestPath);
  await panel.getByLabel("Second JSON record").setInputFiles(manifestPath);
  await panel.getByRole("button", { name: "Compare records" })
    .click({ timeout: 30_000 });
  await panel.getByText("Match", { exact: true }).nth(3).waitFor({
    state: "visible",
    timeout: 60_000,
  });
  await panel.getByText(/matching records do not prove reproducibility/i)
    .waitFor({ state: "visible", timeout: 30_000 });

  return {
    dataset_id: datasetId,
    manifest_path: manifestPath,
    filename: "declared-experiment-manifest.json",
    expected_sha256: expectedSha256,
    read_back_sha256: actualSha256,
    file_size_bytes: savedStats.size,
    read_back_verified: true,
    native_save_dialog: dialogEvidence,
    identical_manifest_comparison: true,
    comparison_notice: "Matching records do not prove reproducibility.",
  };
}

async function runInstalledNestedValidationRecovery(page, datasetName, restartOptions) {
  const machineLearning = page.getByRole("button", {
    name: workspacePattern("Machine Learning"),
  }).first();
  await machineLearning.click({ timeout: 15_000 });

  const selectDatasetStage = page.getByRole("button", {
    name: /Select Dataset/i,
  }).first();
  await selectDatasetStage.click({ timeout: 15_000 });
  const datasetRow = page.getByRole("row").filter({ hasText: datasetName }).first();
  await datasetRow.waitFor({ state: "visible", timeout: 45_000 });
  await datasetRow.click({ timeout: 30_000 });

  const evaluationStage = page.getByRole("button", {
    name: /Evaluate.*Inspect Predictions/i,
  }).first();
  await evaluationStage.click({ timeout: 15_000 });

  const target = page.getByLabel("Target");
  await target.waitFor({ state: "visible", timeout: 30_000 });
  if (await target.inputValue() !== "pIC50") {
    await target.selectOption("pIC50");
  }
  await page.getByLabel("Numeric feature columns (comma-separated)")
    .fill("descr_000, descr_001, descr_002");
  await page.getByLabel("Outer folds").fill("5");
  await page.getByLabel("Inner folds").fill("3");

  const startResponsePromise = page.waitForResponse(
    (response) =>
      response.url().includes("/api/v1/ml/advanced-validation/nested/jobs") &&
      response.request().method() === "POST",
    { timeout: 60_000 },
  );
  await page.getByRole("button", { name: "Run analysis", exact: true })
    .click({ timeout: 30_000 });
  const startResponse = await startResponsePromise;
  if (!startResponse.ok()) {
    throw new Error(
      "Installed nested-validation start returned HTTP " + startResponse.status(),
    );
  }
  const started = await startResponse.json();
  const runId = typeof started.run_id === "string" ? started.run_id : "";
  if (!runId) throw new Error("Installed nested validation did not return a run ID.");

  // Wait until the first outer fold is committed before requesting
  // cancellation. The endpoint only stops between folds; this verifies
  // that recovery has a persisted checkpoint to resume from.
  await page.getByText(/1\s*\/\s*5 outer folds/).waitFor({
    state: "visible",
    timeout: 240_000,
  });
  await page.getByRole("button", { name: "Cancel after current fold" })
    .click({ timeout: 30_000 });
  await page.getByText("Nested CV run: CANCELLED").waitFor({
    state: "visible",
    timeout: 180_000,
  });
  const checkpointText = await page.getByText(/^\d+ \/ 5 outer folds$/).textContent();
  const checkpointFoldsBeforeResume = Number(checkpointText?.match(/^(\d+) \/ 5 outer folds$/)?.[1]);
  if (!Number.isInteger(checkpointFoldsBeforeResume) ||
      checkpointFoldsBeforeResume < 1 ||
      checkpointFoldsBeforeResume >= 5) {
    throw new Error("Installed nested validation did not stop with a resumable partial checkpoint: " + String(checkpointText));
  }

  // Close the installed host through its native window. The PowerShell
  // helper waits for the Tauri host and backend sidecar to exit, verifies
  // that the old WebView2 CDP listener is gone, then starts the same
  // installed executable with the same user-data directory and session DB.
  const previousHostPid = restartOptions.hostPid;
  const restartEvidence = await restartInstalledStudioHost({
    hostPid: previousHostPid,
    hostExe: restartOptions.hostExe,
    hostCwd: restartOptions.hostCwd,
    cdpPort: restartOptions.port,
    hostPidFile: restartOptions.hostPidFile,
  });
  const restartedHostPid = Number(restartEvidence.new_host_pid);
  // The old CDP connection is expected to be closed by the host shutdown.
  // Discard it without issuing Browser.close against the replacement host.
  try { await restartOptions.browser.close(); } catch { /* old host has exited */ }
  const reconnected = await connectInstalledWebView2(
    restartOptions.port,
    restartOptions.report,
    restartOptions.jobResultPayloads,
  );
  page = reconnected.page;

  await page.getByRole("button", { name: workspacePattern("Machine Learning") }).first()
    .click({ timeout: 30_000 });
  await page.getByRole("button", { name: /Select Dataset/i }).first()
    .click({ timeout: 30_000 });
  const restoredDatasetRow = page.getByRole("row")
    .filter({ hasText: datasetName }).first();
  await restoredDatasetRow.waitFor({ state: "visible", timeout: 60_000 });
  await restoredDatasetRow.click({ timeout: 30_000 });
  await page.getByRole("button", { name: /Evaluate.*Inspect Predictions/i }).first()
    .click({ timeout: 20_000 });

  const savedRuns = page.getByLabel("Saved nested-CV runs");
  await savedRuns.waitFor({ state: "visible", timeout: 45_000 });
  await savedRuns.locator(`option[value="${runId}"]`).waitFor({
    state: "attached",
    timeout: 60_000,
  });
  await savedRuns.selectOption(runId);
  await page.getByText("Nested CV run: CANCELLED").waitFor({
    state: "visible",
    timeout: 60_000,
  });
  const restoredCheckpointText = await page.getByText(/^\d+ \/ 5 outer folds$/).textContent();
  const restoredCheckpointFolds = Number(restoredCheckpointText?.match(/^(\d+) \/ 5 outer folds$/)?.[1]);
  if (restoredCheckpointFolds !== checkpointFoldsBeforeResume) {
    throw new Error("The saved nested-validation checkpoint did not survive the ML workspace remount.");
  }
  await page.getByRole("button", { name: "Resume from last checkpoint" })
    .click({ timeout: 30_000 });
  await page.getByText("Nested CV run: COMPLETED").waitFor({
    state: "visible",
    timeout: 300_000,
  });
  await page.getByText("All outer folds completed and the result is persisted.")
    .waitFor({ state: "visible", timeout: 30_000 });

  return {
    evidence: {
      run_id: runId,
      state_after_cancel: "CANCELLED",
      checkpoint_folds_before_resume: checkpointFoldsBeforeResume,
      checkpoint_folds_after_restart: restoredCheckpointFolds,
      total_outer_folds: 5,
      state_after_resume: "COMPLETED",
      persistence_surface: "SQLite-backed run history after Tauri host + backend sidecar process restart",
      application_process_restarted: true,
      host_process_before_restart: previousHostPid,
      host_process_after_restart: restartedHostPid,
      backend_sidecar_stopped_before_restart: true,
      webview2_cdp_reconnected: true,
      restart: restartEvidence,
    },
    page,
    browser: reconnected.browser,
    hostPid: restartedHostPid,
  };
}

async function runInstalledMultiresponseModelReuseSmoke(page, report, outputDirectory, restartOptions) {
  await mkdir(outputDirectory, { recursive: true });

  // Train a real multi-target model through the installed ML workflow's
  // seeded demo (clearly labelled synthetic by the application).
  await page.getByRole("button", { name: workspacePattern("Machine Learning") })
    .first().click({ timeout: 20_000 });
  await page.getByRole("button", { name: /Multi-Response Regression/i })
    .first().click({ timeout: 20_000 });
  for (const feature of ["x1", "x2", "x3", "x4", "x5"]) {
    const checkbox = page.getByLabel("feature column " + feature);
    await checkbox.waitFor({ state: "visible", timeout: 45_000 });
    if (!(await checkbox.isChecked())) await checkbox.check();
  }
  for (const target of ["response_a", "response_b", "response_c"]) {
    const checkbox = page.getByLabel("target column " + target);
    await checkbox.waitFor({ state: "visible", timeout: 45_000 });
    if (!(await checkbox.isChecked())) await checkbox.check();
  }
  await page.getByLabel("multiresponse cv folds").fill("2");
  await page.getByRole("button", {
    name: "Train the multi-response model",
    exact: true,
  }).click({ timeout: 180_000 });
  const originalModelCell = page.getByText(/^mresp-[a-f0-9]{12}$/).last();
  await originalModelCell.waitFor({ state: "visible", timeout: 240_000 });
  const originalModelId = (await originalModelCell.textContent())?.trim();
  if (!originalModelId) {
    throw new Error("The installed multi-response workflow did not expose its trained model id.");
  }

  // Exercise the multi-response artifact export control before crossing
  // into the shared registry surface.
  await page.getByRole("button", {
    name: "Export the model (joblib artifact)",
    exact: true,
  }).click({ timeout: 30_000 });
  await page.getByText(/artifact .*\.joblib/i).waitFor({
    state: "visible",
    timeout: 60_000,
  });

  await page.getByRole("button", { name: /Compare$/i }).first()
    .click({ timeout: 20_000 });
  const registry = page.getByLabel("Trained models");
  await registry.waitFor({ state: "visible", timeout: 60_000 });
  const originalRow = registry.getByLabel("trained model " + originalModelId);
  await originalRow.waitFor({ state: "visible", timeout: 60_000 });

  // The registry's regular joblib export must complete through the native
  // Windows Save dialog and the digest must match the file read back.
  const bundlePath = path.join(outputDirectory, "pharmaml-multiresponse-reuse.joblib");
  const saveAutomation = startNativeSaveDialogAutomation(bundlePath);
  await originalRow.getByRole("button", {
    name: /export .* as a joblib artifact/i,
  }).click({ timeout: 180_000 });
  const saveEvidence = await saveAutomation.result;
  const bundleBytes = await readFile(bundlePath);
  const bundleStats = await stat(bundlePath);
  const bundleSha256 = createHash("sha256").update(bundleBytes).digest("hex");
  if (
    bundleStats.size <= 0 ||
    saveEvidence.sha256 !== bundleSha256 ||
    saveEvidence.size_bytes !== bundleStats.size
  ) {
    throw new Error("The native multi-response model export failed its SHA-256 read-back check.");
  }
  const digestText = await page.getByText(/^digest verified:/i).textContent();
  const digestPrefix = digestText?.match(/digest verified:\s*([a-f0-9]{16})/i)?.[1];
  if (!digestPrefix || !bundleSha256.startsWith(digestPrefix)) {
    throw new Error("The multi-response model export digest differs from the installed registry's verified digest.");
  }

  // Register a new dataset whose columns deliberately match the trained
  // model's five-feature contract and include additional response columns.
  const datasetName = "pharmaml-multiresponse-reuse.csv";
  const datasetPath = path.join(outputDirectory, datasetName);
  const csv = ["x1,x2,x3,x4,x5,response_a,response_b,response_c"];
  for (let i = 0; i < 24; i += 1) {
    const x1 = (i - 11) / 7;
    const x2 = Math.sin(i / 4);
    const x3 = Math.cos(i / 5);
    const x4 = (i % 5) / 3;
    const x5 = (i % 7 - 3) / 4;
    const responseA = 1.2 * x1 - 0.4 * x2 + 0.3 * x3;
    const responseB = -0.7 * x1 + 0.8 * x4 + 0.2 * x5;
    const responseC = 0.5 * x2 - 0.6 * x3 + x5;
    csv.push([x1, x2, x3, x4, x5, responseA, responseB, responseC].join(","));
  }
  await writeFile(datasetPath, csv.join("\n") + "\n", "utf8");

  await page.getByRole("button", { name: workspacePattern("Datasets") })
    .first().click({ timeout: 20_000 });
  await page.getByRole("button", { name: /^\d+ · Import$/i })
    .first().click({ timeout: 20_000 });
  await page.locator('input[type="file"]').first().setInputFiles(datasetPath);
  const jobResultsBeforeUpload = restartOptions.jobResultPayloads.length;
  await page.getByRole("button", { name: /^Upload$/i })
    .click({ timeout: 180_000 });
  const uploadResultPayload = await waitForCondition(
    () => restartOptions.jobResultPayloads
      .slice(jobResultsBeforeUpload)
      .find((payload) =>
        typeof payload.result?.dataset_id === "string",
      ),
    180_000,
    "the new dataset upload job result",
  );
  const uploadedDatasetId = uploadResultPayload.result.dataset_id;

  // Import the previously exported bundle through the registry's visible
  // file control, then use that imported id on the new dataset.
  await page.getByRole("button", { name: workspacePattern("Machine Learning") })
    .first().click({ timeout: 20_000 });
  await page.getByRole("button", { name: /Compare$/i }).first()
    .click({ timeout: 20_000 });
  await page.getByLabel("choose the .joblib/.pkl model bundle file")
    .setInputFiles(bundlePath);
  await page.getByRole("button", { name: "Import", exact: true })
    .click({ timeout: 180_000 });
  const importedRow = registry
    .locator('tr[aria-label^="trained model mdl-"]')
    .filter({ hasText: "multiresponse-regression" })
    .last();
  await importedRow.waitFor({ state: "visible", timeout: 60_000 });
  const importedAria = await importedRow.getAttribute("aria-label");
  const importedModelId = importedAria?.replace(/^trained model\s+/, "");
  if (!importedModelId || importedModelId === originalModelId) {
    throw new Error("The imported multi-response model did not appear as a distinct registry entry.");
  }
  await importedRow.click({ timeout: 30_000 });

  const datasetSelect = page.getByLabel("the dataset");
  await datasetSelect.waitFor({ state: "visible", timeout: 60_000 });
  const datasetOption = datasetSelect.locator("option")
    .filter({ hasText: datasetName }).first();
  await datasetOption.waitFor({ state: "attached", timeout: 60_000 });
  const datasetId = await datasetOption.getAttribute("value");
  if (!datasetId || datasetId !== uploadedDatasetId) {
    throw new Error("The Model Registry did not enumerate the exact dataset returned by the upload job.");
  }
  await datasetSelect.selectOption(datasetId);
  await page.getByRole("button", { name: "Predict", exact: true })
    .click({ timeout: 180_000 });
  const reuseResult = page.getByText(/24 rows × 3 targets predicted/i);
  await reuseResult.waitFor({ state: "visible", timeout: 180_000 });

  const beforeRestartSummary = await reuseResult.textContent();

  // Restart the installed Tauri host and its frozen Python sidecar with
  // the same Studio data directory, then assert that both the imported
  // model bundle and the selected dataset are still usable.
  const previousHostPid = restartOptions.hostPid;
  const restartEvidence = await restartInstalledStudioHost({
    hostPid: previousHostPid,
    hostExe: restartOptions.hostExe,
    hostCwd: restartOptions.hostCwd,
    cdpPort: restartOptions.port,
    hostPidFile: restartOptions.hostPidFile,
  });
  try {
    await restartOptions.browser.close();
  } catch {
    // the old host has exited; its CDP session is expected to close
  }
  const reconnected = await connectInstalledWebView2(
    restartOptions.port,
    report,
    restartOptions.jobResultPayloads,
  );
  page = reconnected.page;
  await page.getByRole("button", { name: workspacePattern("Machine Learning") })
    .first().click({ timeout: 30_000 });
  await page.getByRole("button", { name: /Compare$/i }).first()
    .click({ timeout: 20_000 });
  const recoveredRegistry = page.getByLabel("Trained models");
  const recoveredRow = recoveredRegistry.getByLabel(
    "trained model " + importedModelId,
  );
  await recoveredRow.waitFor({ state: "visible", timeout: 90_000 });
  await recoveredRow.click({ timeout: 30_000 });
  const recoveredDatasetSelect = page.getByLabel("the dataset");
  await recoveredDatasetSelect.waitFor({ state: "visible", timeout: 60_000 });
  await recoveredDatasetSelect.selectOption(datasetId);
  await page.getByRole("button", { name: "Predict", exact: true })
    .click({ timeout: 180_000 });
  const recoveredResult = page.getByText(/24 rows × 3 targets predicted/i);
  await recoveredResult.waitFor({ state: "visible", timeout: 180_000 });

  const evidence = {
    original_model_id: originalModelId,
    imported_model_id: importedModelId,
    task: "multiresponse-regression",
    artifact_path: bundlePath,
    artifact_size_bytes: bundleStats.size,
    artifact_sha256: bundleSha256,
    native_save_dialog: saveEvidence,
    dataset_id: datasetId,
    dataset_file: datasetName,
    prediction_summary: beforeRestartSummary,
    prediction_summary_after_restart: await recoveredResult.textContent(),
    prediction_route: "POST /api/v1/multiresponse/predict",
    restart: {
      process_before: previousHostPid,
      process_after: Number(restartEvidence.new_host_pid),
      application_process_restarted: true,
      backend_sidecar_stopped_before_restart: true,
      webview2_cdp_reconnected: true,
      recovery: restartEvidence,
    },
    verified: true,
  };
  report.checks.installedMultiresponseModelReuse = evidence;
  return {
    evidence,
    page,
    browser: reconnected.browser,
    hostPid: Number(restartEvidence.new_host_pid),
  };
}


async function runInstalledAutoencoderModelReuseSmoke(page, report, outputDirectory, restartOptions) {
  await mkdir(outputDirectory, { recursive: true });

  // Keep this fixture independent from the ML multi-response test: the
  // autoencoder is trained on eight numeric features and has no target.
  const featureNames = ["f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8"];
  const targetName = "Target";
  const trainingDatasetName = "pharmaml-autoencoder-training.csv";
  const trainingDatasetPath = path.join(outputDirectory, trainingDatasetName);
  const trainingLines = [featureNames.concat(targetName).join(",")];
  for (let rowIndex = 0; rowIndex < 24; rowIndex += 1) {
    const values = featureNames.map((_, columnIndex) => {
      const x = rowIndex + 1;
      const k = columnIndex + 1;
      return String(
        Math.sin(x * (k + 1) / 9) +
        Math.cos((x + k) / 7) +
        (x * k) / 120,
      );
    });
    // Dataset ingestion requires an explicit or auto-detected endpoint;
    // autoencoder training consumes only X and ignores this valid target.
    values.push(String((rowIndex + 1) * 0.1));
    trainingLines.push(values.join(","));
  }
  await writeFile(trainingDatasetPath, trainingLines.join("\n") + "\n", "utf8");

  await page.getByRole("button", { name: workspacePattern("Datasets") })
    .first().click({ timeout: 20_000 });
  await page.getByRole("button", { name: /^\d+ · Import$/i })
    .first().click({ timeout: 20_000 });
  await page.locator('input[type="file"]').first().setInputFiles(trainingDatasetPath);
  const beforeTrainingUpload = restartOptions.jobResultPayloads.length;
  await page.getByRole("button", { name: /^Upload$/i })
    .click({ timeout: 180_000 });
  const trainingUpload = await waitForCondition(
    () => restartOptions.jobResultPayloads
      .slice(beforeTrainingUpload)
      .find((payload) => typeof payload.result?.dataset_id === "string"),
    180_000,
    "the unsupervised autoencoder training dataset upload",
  );
  const trainingDatasetId = trainingUpload.result.dataset_id;

  // Train through the installed Deep Learning UI, not a backend-only shortcut.
  await page.getByRole("button", { name: workspacePattern("Deep Learning") })
    .first().click({ timeout: 20_000 });
  await page.getByRole("button", { name: "Select Dataset", exact: true })
    .first().click({ timeout: 20_000 });
  const trainingRow = page.getByRole("row")
    .filter({ hasText: trainingDatasetName })
    .first();
  await trainingRow.waitFor({ state: "visible", timeout: 60_000 });
  await trainingRow.click({ timeout: 30_000 });
  await page.getByRole("button", { name: /Tabular autoencoder/i })
    .first().click({ timeout: 20_000 });
  await page.getByLabel("autoencoder latent dim").fill("2");
  await page.getByLabel(/hidden/i).fill("[8]");
  await page.getByLabel("epochs", { exact: true }).fill("10");
  await page.getByRole("button", { name: "Train the autoencoder", exact: true })
    .click({ timeout: 180_000 });
  const trainSummary = page.getByText(/model .* · task .* · latent dim/i).last();
  await trainSummary.waitFor({ state: "visible", timeout: 240_000 });
  const trainSummaryText = (await trainSummary.textContent()) ?? "";
  const originalMatch = trainSummaryText.match(/model\s+([A-Za-z0-9_-]+)/i);
  const originalModelId = originalMatch?.[1];
  if (!originalModelId) {
    throw new Error("The installed tabular-autoencoder workflow did not expose its trained model id.");
  }

  await page.getByRole("button", { name: /Save Checkpoint \/ Export/i })
    .first().click({ timeout: 20_000 });
  const registry = page.getByLabel("Trained models");
  await registry.waitFor({ state: "visible", timeout: 60_000 });
  const originalRow = registry.getByLabel("trained model " + originalModelId);
  await originalRow.waitFor({ state: "visible", timeout: 60_000 });

  // Use the Windows Save dialog and verify the artifact bytes + digest.
  const bundlePath = path.join(outputDirectory, "pharmaml-autoencoder-reuse.joblib");
  const saveAutomation = startNativeSaveDialogAutomation(bundlePath);
  await originalRow.getByRole("button", {
    name: /export .* as a joblib artifact/i,
  }).click({ timeout: 180_000 });
  const saveEvidence = await saveAutomation.result;
  const bundleBytes = await readFile(bundlePath);
  const bundleStats = await stat(bundlePath);
  const bundleSha256 = createHash("sha256").update(bundleBytes).digest("hex");
  if (
    bundleStats.size <= 0 ||
    saveEvidence.sha256 !== bundleSha256 ||
    saveEvidence.size_bytes !== bundleStats.size
  ) {
    throw new Error("The installed autoencoder export failed its SHA-256 read-back check.");
  }
  const digestText = await page.getByText(/digest verified:/i).last().textContent();
  const digestPrefix = digestText?.match(/digest verified:\s*([a-f0-9]{16})/i)?.[1];
  if (!digestPrefix || !bundleSha256.startsWith(digestPrefix)) {
    throw new Error("The autoencoder export digest differs from the registry's verified digest.");
  }

  // Import a second dataset with identical names but reversed feature order.
  // The model API must align by feature name instead of relying on position.
  const reorderedDatasetName = "pharmaml-autoencoder-reordered.csv";
  const reorderedDatasetPath = path.join(outputDirectory, reorderedDatasetName);
  const reorderedLines = [featureNames.slice().reverse().concat(targetName).join(",")];
  for (let rowIndex = 0; rowIndex < 24; rowIndex += 1) {
    const sourceLine = trainingLines[rowIndex + 1].split(",");
    const sourceFeatures = sourceLine.slice(0, featureNames.length);
    const targetValue = sourceLine[featureNames.length];
    const shifted = sourceFeatures.map((value, columnIndex) => {
      const number = Number(value);
      return String(number + ((rowIndex + 1) * (columnIndex + 1) * 0.0007));
    });
    reorderedLines.push(shifted.reverse().concat(targetValue).join(","));
  }
  await writeFile(reorderedDatasetPath, reorderedLines.join("\n") + "\n", "utf8");

  await page.getByRole("button", { name: workspacePattern("Datasets") })
    .first().click({ timeout: 20_000 });
  await page.getByRole("button", { name: /^\d+ · Import$/i })
    .first().click({ timeout: 20_000 });
  await page.locator('input[type="file"]').first().setInputFiles(reorderedDatasetPath);
  const beforeReorderedUpload = restartOptions.jobResultPayloads.length;
  await page.getByRole("button", { name: /^Upload$/i })
    .click({ timeout: 180_000 });
  const reorderedUpload = await waitForCondition(
    () => restartOptions.jobResultPayloads
      .slice(beforeReorderedUpload)
      .find((payload) => typeof payload.result?.dataset_id === "string"),
    180_000,
    "the reordered autoencoder inference dataset upload",
  );
  const reorderedDatasetId = reorderedUpload.result.dataset_id;

  // Import the saved model into the installed DL registry as a distinct row.
  await page.getByRole("button", { name: workspacePattern("Deep Learning") })
    .first().click({ timeout: 20_000 });
  await page.getByRole("button", { name: /Save Checkpoint \/ Export/i })
    .first().click({ timeout: 20_000 });
  await page.getByLabel("choose the .joblib/.pkl model bundle file")
    .setInputFiles(bundlePath);
  await page.getByRole("button", { name: "Import", exact: true })
    .click({ timeout: 180_000 });
  const registryRows = registry.locator('tr[aria-label^="trained model "]');
  await waitForCondition(
    () => registryRows.count().then((count) => count >= 2),
    60_000,
    "the imported autoencoder registry row",
  );
  const importedRow = registryRows.first();
  const importedAria = await importedRow.getAttribute("aria-label");
  const importedModelId = importedAria?.replace(/^trained model\s+/, "");
  if (!importedModelId || importedModelId === originalModelId) {
    throw new Error("The imported autoencoder did not appear as a distinct registry entry.");
  }
  await importedRow.click({ timeout: 30_000 });
  await page.getByText(/tabular_autoencoder/i).last()
    .waitFor({ state: "visible", timeout: 60_000 });
  const applyDataset = page.getByLabel("the dataset");
  await applyDataset.waitFor({ state: "visible", timeout: 60_000 });
  await applyDataset.selectOption(reorderedDatasetId);
  await page.getByRole("button", { name: "Predict", exact: true })
    .click({ timeout: 180_000 });
  const applyResult = page.locator('pre[role="status"]').last();
  await applyResult.waitFor({ state: "visible", timeout: 180_000 });
  const applyText = (await applyResult.textContent()) ?? "";
  // The registry intentionally caps visible JSON previews at 2,500
  // characters. Assert the UI contract from that bounded preview; the API
  // contract tests own full-array shape and numeric validation.
  if (
    !/"nRows":\s*24/.test(applyText) ||
    !/"latent":\s*\[/.test(applyText) ||
    !/"reconstructionErrors":\s*\[/.test(applyText)
  ) {
    throw new Error("The imported autoencoder preview did not show 24 rows, latent coordinates and reconstruction errors.");
  }

  const visibleRows = applyText.match(/"nRows":\s*(\d+)/)?.[1];
  const latentDimensions = applyText.match(/"latentDim":\s*(\d+)/)?.[1];
  const meanReconstructionError = applyText.match(/"meanReconstructionError":\s*([-+0-9.eE]+)/)?.[1];
  const evidence = {
    original_model_id: originalModelId,
    imported_model_id: importedModelId,
    model_family: "tabular_autoencoder",
    training_dataset_id: trainingDatasetId,
    reordered_dataset_id: reorderedDatasetId,
    training_dataset_file: trainingDatasetName,
    inference_dataset_file: reorderedDatasetName,
    feature_names: featureNames,
    feature_order_reversed: true,
    native_save_dialog: saveEvidence,
    artifact_path: bundlePath,
    artifact_size_bytes: bundleStats.size,
    artifact_sha256: bundleSha256,
    n_rows_encoded: Number(visibleRows),
    latent_dimensions: Number(latentDimensions),
    mean_reconstruction_error: meanReconstructionError === undefined ? null : Number(meanReconstructionError),
    verified: true,
  };
  report.checks.installedDlModelReuse = evidence;
  return evidence;
}


async function main() {
  if (process.platform !== "win32") {
    throw new Error("This acceptance runner must execute on Windows.");
  }
  const args = argsFrom(process.argv.slice(2));
  const port = Number(args.port ?? 9223);
  let hostPid = Number(args["host-pid"]);
  const soakMinutes = Number(args["soak-minutes"] ?? 45);
  const intervalSeconds = Number(args["sample-interval-seconds"] ?? 10);
  const reportPath = path.resolve(String(args.report ?? "logs/installed-studio-acceptance.json"));
  const hostExe = typeof args["host-exe"] === "string" ? path.resolve(args["host-exe"]) : "";
  const hostCwd = typeof args["host-cwd"] === "string" ? path.resolve(args["host-cwd"]) : "";
  const hostPidFile = typeof args["host-pid-file"] === "string"
    ? path.resolve(args["host-pid-file"])
    : "";
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid --port.");
  if (!Number.isInteger(hostPid) || hostPid < 1) throw new Error("A valid --host-pid is required.");
  if (!hostExe || !hostCwd || !hostPidFile) {
    throw new Error("The installed MSI acceptance requires --host-exe, --host-cwd and --host-pid-file for restart recovery.");
  }
  if (!Number.isFinite(soakMinutes) || soakMinutes < 0 || soakMinutes > 240) throw new Error("Invalid --soak-minutes.");
  if (!Number.isInteger(intervalSeconds) || intervalSeconds < 5 || intervalSeconds > 60) throw new Error("Invalid --sample-interval-seconds.");

  const report = {
    schema: "pharmaml-installed-studio-acceptance/1",
    startedAt: new Date().toISOString(),
    cdpPort: port,
    hostPid,
    soakMinutes,
    workspacesVisited: [],
    apiFailures: [],
    pageErrors: [],
    consoleErrors: [],
    resourceSamples: [],
    javascriptHeapSamples: [],
    systemApiRequests: { resources: 0, computeScheduler: 0 },
    resourceHandleProfileSamples: [],
    resourceHandleProfileErrors: [],
    checks: {},
    verdict: "running",
  };

  let browser;
  let page;
  const jobResultPayloads = [];
  try {
    const connected = await connectInstalledWebView2(port, report, jobResultPayloads);
    browser = connected.browser;
    page = connected.page;
    await page.getByRole("button", { name: workspacePattern("Datasets") }).first()
      .waitFor({ state: "visible", timeout: 150_000 });
    report.checks.installedWebView2Attached = true;
    report.checks.installedBackendVisible = true;

    for (const label of WORKSPACES) {
      const button = page.getByRole("button", { name: workspacePattern(label) }).first();
      await button.waitFor({ state: "visible", timeout: 30_000 });
      await button.click({ timeout: 15_000 });
      await button.waitFor({ state: "visible", timeout: 10_000 });
      report.workspacesVisited.push(label);
    }
    report.checks.allTenWorkspacesNavigated =
      report.workspacesVisited.length === WORKSPACES.length;

    // Exercise a real input path through the installed UI using a curated
    // repository sample; the confirmation is deliberately retained.
    const datasetsButton = page.getByRole("button", { name: workspacePattern("Datasets") }).first();
    await datasetsButton.click();
    const tabularKind = page.getByText(/table → dataset/i).first();
    await tabularKind.waitFor({ state: "visible", timeout: 45_000 });
    const sampleRow = tabularKind.locator("xpath=ancestor::li");
    const loadDemo = sampleRow.getByRole("button", { name: /^Load demo$/i });
    await loadDemo.waitFor({ state: "visible", timeout: 15_000 });
    await loadDemo.click();
    const confirmLoad = sampleRow.getByRole("button", { name: /^Confirm load$/i });
    await confirmLoad.waitFor({ state: "visible", timeout: 15_000 });
    await confirmLoad.click();
    await confirmLoad.waitFor({ state: "detached", timeout: 90_000 });
    await sampleRow.getByText(/registered dataset /i).waitFor({
      state: "visible",
      timeout: 30_000,
    });

    const inspectStage = page.getByRole("button", { name: /Inspect/i }).first();
    await inspectStage.waitFor({ state: "visible", timeout: 30_000 });
    await inspectStage.click();
    const block = page.locator("[data-stage-visualization-download]").first();
    await block.waitFor({ state: "visible", timeout: 45_000 });
    await block.locator("[data-stage-visualization]").waitFor({ state: "visible" });
    await block.locator("[data-stage-download]").waitFor({ state: "visible" });
    await block.getByRole("button", { name: "CSV", exact: true })
      .waitFor({ state: "visible" });
    await page.getByText(/Dataset preview/).first().waitFor({ state: "visible" });
    report.checks.installedDatasetDemoImport = true;
    report.checks.installedDatasetInspectAndPreview = true;
    report.checks.installedVisualizationAndDownloadSurfaces = true;

    await runInstalledOfflineConnectorSmoke(page, report);
    await runImportedStatPlotsSmoke(page, report);
    const importedDataset = report.checks.installedImportedDatasetStatPlots;
    if (!importedDataset?.dataset_id) {
      throw new Error("The imported QSAR dataset id was not recorded for Top-K validation.");
    }
    report.checks.installedTopKFeatureSelection = await runTopKSmoke(
      page,
      importedDataset.dataset_id,
      "QSAR regression set (pIC50)",
    );
    const nestedRecovery = await runInstalledNestedValidationRecovery(
      page,
      "QSAR regression set (pIC50)",
      {
        hostPid,
        hostExe,
        hostCwd,
        hostPidFile,
        port,
        browser,
        report,
        jobResultPayloads,
      },
    );
    report.checks.installedNestedValidationRecovery = nestedRecovery.evidence;
    page = nestedRecovery.page;
    browser = nestedRecovery.browser;
    hostPid = nestedRecovery.hostPid;
    report.hostPid = hostPid;
    report.checks.installedExperimentProvenance =
      await runInstalledExperimentProvenanceSmoke(
        page,
        "QSAR regression set (pIC50)",
      );
    const multiresponseReuse = await runInstalledMultiresponseModelReuseSmoke(
      page,
      report,
      path.dirname(reportPath),
      {
        hostPid,
        hostExe,
        hostCwd,
        port,
        hostPidFile,
        browser,
        jobResultPayloads,
      },
    );
    page = multiresponseReuse.page;
    await runInstalledAutoencoderModelReuseSmoke(
      page,
      report,
      path.dirname(reportPath),
      { jobResultPayloads },
    );
    browser = multiresponseReuse.browser;
    hostPid = multiresponseReuse.hostPid;
    report.hostPid = hostPid;
    report.checks.installedMultiresponseModelReuse = multiresponseReuse.evidence;
    await page.getByRole("button", { name: workspacePattern("Datasets") }).first()
      .click({ timeout: 15_000 });
    report.checks.importedDatasetStatPlotsPassed = true;

    // Exercise a real cheminformatics calculation in the installed GUI.
    // The test intentionally includes one malformed structure: valid
    // molecules must remain row-aligned and the rejected input must be
    // reported rather than silently dropped.
    const descriptorStage = page.getByRole("button", {
      name: /Descriptor \/ Fingerprint Generation/i,
    }).first();
    await descriptorStage.waitFor({ state: "visible", timeout: 30_000 });
    await descriptorStage.click();
    await page.getByLabel("SMILES source").selectOption("direct");
    await page.getByLabel(/descriptor set/i).selectOption("rdkit_all");
    const directSmiles = page.getByRole("textbox", {
      name: /Direct SMILES input/i,
    });
    await directSmiles.fill("CCO\nnot-a-smiles\nCCC");
    await page.getByRole("button", { name: /^Compute descriptors$/i }).click();
    await page.getByText(/2 molecules × .* descriptor columns/).waitFor({
      state: "visible",
      timeout: 180_000,
    });
    await page.getByText("not-a-smiles", { exact: false }).first().waitFor({
      state: "visible",
      timeout: 30_000,
    });
    await page.getByText("unparseable", { exact: false }).first().waitFor({
      state: "visible",
      timeout: 30_000,
    });
    const descriptorJob = await waitForCondition(
      () => jobResultPayloads.find((payload) =>
        Array.isArray(payload.result?.columns) &&
        payload.result.columns.includes("MolWt")
      ),
      60_000,
      "the RDKit descriptor job result containing the MolWt column",
    );
    const descriptorResult = descriptorJob.result;
    const molWtIndex = descriptorResult.columns.indexOf("MolWt");
    const ethanolRow = descriptorResult.rows.find((row) => row[0] === "CCO");
    const ethanolMolWt = ethanolRow ? Number(ethanolRow[molWtIndex]) : NaN;
    if (descriptorResult.shape?.[0] !== 2 || !Number.isFinite(ethanolMolWt)) {
      throw new Error("Installed RDKit descriptor response has an invalid shape or missing ethanol MolWt.");
    }
    if (Math.abs(ethanolMolWt - 46.069) > 1e-6) {
      throw new Error("RDKit MolWt for ethanol differed from the independent 46.069 g/mol reference: " + ethanolMolWt);
    }
    if (
      descriptorResult.rejected?.length !== 1 ||
      descriptorResult.rejected[0].row !== 1 ||
      descriptorResult.rejected[0].input !== "not-a-smiles" ||
      descriptorResult.rejected[0].reason !== "unparseable"
    ) {
      throw new Error("RDKit descriptor result did not preserve the exact rejected-row accounting.");
    }
    report.checks.installedRdkitDescriptors = true;
    report.checks.descriptorMolecularWeightReference = {
      molecule: "CCO",
      descriptor: "MolWt",
      expected_g_mol: 46.069,
      observed_g_mol: ethanolMolWt,
      tolerance_g_mol: 0.000001,
      source: "installed /api/v1/jobs/{job_id}/result response",
    };
    report.checks.invalidSmilesReportedForDescriptors = true;

    await page.getByRole("button", { name: /^Generate fingerprints$/i }).click();
    await page.getByText(/2 × 2048 matrix/).waitFor({
      state: "visible",
      timeout: 180_000,
    });
    await page.getByText(/1 invalid SMILES/).waitFor({
      state: "visible",
      timeout: 30_000,
    });
    const fingerprintJob = await waitForCondition(
      () => jobResultPayloads.find((payload) =>
        payload.result?.shape?.[0] === 2 &&
        payload.result?.shape?.[1] === 2048 &&
        Array.isArray(payload.result?.invalid_indices)
      ),
      60_000,
      "the Morgan fingerprint job result with a 2 by 2048 matrix",
    );
    if (
      fingerprintJob.result.invalid_indices.length !== 1 ||
      fingerprintJob.result.invalid_indices[0] !== 1 ||
      fingerprintJob.result.rejected?.[0]?.input !== "not-a-smiles" ||
      fingerprintJob.result.rejected?.[0]?.reason !== "unparseable"
    ) {
      throw new Error("Installed Morgan fingerprint payload has incorrect invalid-index accounting.");
    }
    report.checks.installedMorganFingerprints = true;
    report.checks.fingerprintDimensions = {
      valid_molecules: 2,
      bits: 2048,
      rejected_smiles: 1,
      kind: "morgan",
      radius: 2,
    };

    // Exercise the real table-artifact export -> digest verification ->
    // native Windows save dialog -> Rust write/read-back broker path.
    const exportComputedFrame = page.getByRole("button", {
      name: /^Export computed frame$/i,
    });
    await exportComputedFrame.click();
    const downloadComputedFrame = page.getByRole("button", {
      name: /^Download /i,
    }).first();
    await downloadComputedFrame.waitFor({ state: "visible", timeout: 90_000 });
    const outputDirectory = process.env.RUNNER_TEMP ?? path.dirname(reportPath);
    const savedPath = path.join(outputDirectory, "pharmaml-installed-smoke-export.csv");
    const saveAutomation = startNativeSaveDialogAutomation(savedPath);
    await downloadComputedFrame.click({ timeout: 180_000 });
    const dialogEvidence = await saveAutomation.result;
    const savedStats = await stat(savedPath);
    const savedBytes = await readFile(savedPath);
    const savedSha256 = createHash("sha256").update(savedBytes).digest("hex");
    if (savedStats.size <= 0 || savedStats.size !== savedBytes.length) {
      throw new Error("Native save dialog produced an empty or inconsistent file.");
    }
    if (dialogEvidence.sha256 !== savedSha256 || dialogEvidence.size_bytes !== savedStats.size) {
      throw new Error("Native save-dialog PowerShell evidence differs from the file read by Node.");
    }
    if (!savedBytes.toString("utf8").includes("bit_")) {
      throw new Error("The native export file does not look like the computed fingerprint CSV.");
    }
    const digestStatus = await page.getByText(/^digest verified:/i).textContent();
    const expectedDigestPrefix = digestStatus?.match(/digest verified:\s*([a-f0-9]{16})/i)?.[1];
    if (!expectedDigestPrefix || !savedSha256.startsWith(expectedDigestPrefix)) {
      throw new Error("The native saved file SHA-256 does not match the digest shown by the Studio export lane.");
    }
    report.checks.nativeSaveDialogInvoked = true;
    report.checks.nativeArtifactSave = {
      path: savedPath,
      size_bytes: savedStats.size,
      sha256: savedSha256,
      digest_verified_against_studio: true,
      filesystem_read_back: true,
      ui_automation: dialogEvidence,
    };

    // Exercise the real installed PK/PD ODE model parser, dosing events,
    // declared output, numerical solver and NCA-on-top through visible controls.
    report.checks.pkpdOdeReference = await runOdeSmoke(page);
    report.checks.installedPkpdOdeSimulation = true;

    const initialSnapshot = windowsProcessSnapshot(hostPid);
    report.resourceSamples.push({
      at: new Date().toISOString(),
      processes: initialSnapshot.processes,
      system: initialSnapshot.system,
    });

    const durationMs = soakMinutes * 60_000;
    const deadline = Date.now() + durationMs;
    let navigationIndex = 0;
    let scientificRunCount = 0;
    let topKRunCount = 0;
    let odeRunCount = 0;
    let nextNavigation = Date.now() + 30_000;
    let nextScientificRun = Date.now() + 2 * 60_000;
    let nextOdeRun = Date.now() + 10 * 60_000;
    let nextSample = Date.now() + intervalSeconds * 1000;
    while (Date.now() < deadline) {
      if (page.isClosed()) throw new Error("Installed WebView2 page closed during soak.");
      const now = Date.now();
      if (now >= nextNavigation) {
        const label = WORKSPACES[navigationIndex % WORKSPACES.length];
        const button = page.getByRole("button", { name: workspacePattern(label) }).first();
        await button.waitFor({ state: "visible", timeout: 20_000 });
        await button.click({ timeout: 15_000 });
        await page.locator("body").waitFor({ state: "visible", timeout: 10_000 });
        navigationIndex += 1;
        nextNavigation = Date.now() + 30_000;
      }
      if (now >= nextScientificRun) {
        const datasets = page.getByRole("button", { name: workspacePattern("Datasets") }).first();
        await datasets.click({ timeout: 15_000 });
        const descriptor = page.getByRole("button", {
          name: /Descriptor \/ Fingerprint Generation/i,
        }).first();
        await descriptor.click({ timeout: 15_000 });
        await page.getByLabel("SMILES source").selectOption("direct");
        await page.getByRole("textbox", { name: /Direct SMILES input/i }).fill("CCO\nnot-a-smiles\nCCC");
        await page.getByRole("button", { name: /^Generate fingerprints$/i }).click();
        await page.getByText(/2 × 2048 matrix/).waitFor({
          state: "visible",
          timeout: 180_000,
        });
        await page.getByText(/1 invalid SMILES/).waitFor({
          state: "visible",
          timeout: 30_000,
        });
        scientificRunCount += 1;
        const importedDataset = report.checks.installedImportedDatasetStatPlots;
        if (!importedDataset?.dataset_id) {
          throw new Error("The Top-K soak lost its registered dataset identity.");
        }
        await runTopKSmoke(
          page,
          importedDataset.dataset_id,
          "QSAR regression set (pIC50)",
        );
        topKRunCount += 1;
        nextScientificRun = Date.now() + 2 * 60_000;
      }
      if (now >= nextOdeRun) {
        await runOdeSmoke(page);
        odeRunCount += 1;
        nextOdeRun = Date.now() + 10 * 60_000;
      }
      if (now >= nextSample) {
        const snapshot = windowsProcessSnapshot(hostPid);
        const heap = await page.evaluate(() => {
          const memory = performance.memory;
          return memory && Number.isFinite(memory.usedJSHeapSize)
            ? memory.usedJSHeapSize
            : null;
        });
        report.resourceSamples.push({
          at: new Date().toISOString(),
          processes: snapshot.processes,
          system: snapshot.system,
        });
        if (heap !== null) report.javascriptHeapSamples.push({ at: new Date().toISOString(), usedBytes: heap });
        nextSample = Date.now() + intervalSeconds * 1000;
      }
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    report.checks.soakCompleted = true;
    if (process.env.PHARMAML_RESOURCE_PROFILE_HANDLES === "1" && soakMinutes >= 5) {
      if (report.systemApiRequests.resources === 0) {
        throw new Error("The soak recorded no system-resource responses to profile.");
      }
      await waitForCondition(
        () => report.resourceHandleProfileSamples.length + report.resourceHandleProfileErrors.length >= report.systemApiRequests.resources,
        30_000,
        "the per-request Windows resource-route handle profiles or explicit capture errors",
      );
      const requiredProfileFields = [
        "before_job_manager",
        "after_job_manager",
        "before_cpu_temperature",
        "after_cpu_temperature",
        "after_system",
        "after_process",
        "after_gpu",
      ];
      const incompleteProfiles = report.resourceHandleProfileSamples.filter(
        (sample) => requiredProfileFields.some((field) => !Number.isFinite(sample[field])),
      ).length;
      if (
        report.resourceHandleProfileSamples.length !== report.systemApiRequests.resources ||
        report.resourceHandleProfileErrors.length > 0 ||
        incompleteProfiles > 0
      ) {
        throw new Error(
          "Windows resource handle profiling is incomplete: " +
          report.resourceHandleProfileSamples.length + "/" + report.systemApiRequests.resources +
          " profiled resource responses, " + report.resourceHandleProfileErrors.length +
          " capture errors, " + incompleteProfiles + " incomplete stage records. " +
          "Recent capture errors: " + JSON.stringify(report.resourceHandleProfileErrors.slice(-3)),
        );
      }
      report.checks.resourceHandleProfileComplete = {
        expectedResponses: report.systemApiRequests.resources,
        capturedProfiles: report.resourceHandleProfileSamples.length,
        completeStageRecords: report.resourceHandleProfileSamples.length - incompleteProfiles,
        stages: requiredProfileFields,
      };
    }
    report.checks.soakNavigationCycles = navigationIndex;
    report.checks.soakScientificRuns = scientificRunCount;
    report.checks.soakTopKRuns = topKRunCount;
    report.checks.soakOdeRuns = odeRunCount;
    if (soakMinutes >= 5 && scientificRunCount === 0) {
      throw new Error("The resource soak completed without a repeated scientific workload.");
    }
    if (soakMinutes >= 10 && odeRunCount === 0) {
      throw new Error("The resource soak completed without a repeated PK/PD ODE workload.");
    }
    if (soakMinutes >= 45 && topKRunCount < 20) {
      throw new Error(`The 45-minute installed soak completed only ${topKRunCount} Top-K cycles; at least 20 are required.`);
    }

    const grouped = new Map();
    for (const sample of report.resourceSamples) {
      const byName = new Map();
      for (const proc of sample.processes) {
        const metrics = byName.get(proc.name) ?? {
          privateBytes: 0,
          handles: 0,
          threads: 0,
        };
        metrics.privateBytes += proc.privateBytes;
        metrics.handles += proc.handles;
        metrics.threads += proc.threads;
        byName.set(proc.name, metrics);
      }
      for (const [name, metrics] of byName.entries()) {
        if (!grouped.has(name)) {
          grouped.set(name, { privateBytes: [], handles: [], threads: [] });
        }
        grouped.get(name).privateBytes.push(metrics.privateBytes);
        grouped.get(name).handles.push(metrics.handles);
        grouped.get(name).threads.push(metrics.threads);
      }
    }
    const handleProfileStages = [
      ["job_manager", "before_job_manager", "after_job_manager"],
      ["host_system_pre_temperature", "after_job_manager", "before_cpu_temperature"],
      ["cpu_temperature", "before_cpu_temperature", "after_cpu_temperature"],
      ["host_system_post_temperature", "after_cpu_temperature", "after_system"],
      ["process", "after_system", "after_process"],
      ["gpu", "after_process", "after_gpu"],
    ];
    const handleProfileDeltas = {};
    for (const [name, startKey, endKey] of handleProfileStages) {
      const deltas = report.resourceHandleProfileSamples
        .map((sample) => {
          const start = sample[startKey];
          const end = sample[endKey];
          return Number.isFinite(start) && Number.isFinite(end)
            ? end - start
            : null;
        })
        .filter(Number.isFinite)
        .sort((a, b) => a - b);
      const mid = Math.floor(deltas.length / 2);
      handleProfileDeltas[name] = {
        sampleCount: deltas.length,
        positiveSamples: deltas.filter((value) => value > 0).length,
        negativeSamples: deltas.filter((value) => value < 0).length,
        zeroSamples: deltas.filter((value) => value === 0).length,
        medianDelta: deltas.length
          ? (deltas.length % 2 ? deltas[mid] : (deltas[mid - 1] + deltas[mid]) / 2)
          : null,
        meanDelta: deltas.length
          ? deltas.reduce((sum, value) => sum + value, 0) / deltas.length
          : null,
        maxDelta: deltas.length ? Math.max(...deltas) : null,
      };
    }
    report.resourceHandleProfileSummary = {
      sampleCount: report.resourceHandleProfileSamples.length,
      errorCount: report.resourceHandleProfileErrors.length,
      stages: handleProfileDeltas,
      note: report.resourceHandleProfileSamples.length
        ? "per-request GetProcessHandleCount deltas; positive stage deltas identify the route section retaining Windows handles"
        : "not enabled — PHARMAML_RESOURCE_PROFILE_HANDLES was not set for the installed backend",
    };

    const cpuSamples = report.resourceSamples
      .map((sample) => sample.system?.cpuPercent)
      .filter(Number.isFinite);
    const freeRamSamples = report.resourceSamples
      .map((sample) => sample.system?.freeRamBytes)
      .filter((value) => Number.isFinite(value) && value > 0);
    const totalRamSamples = report.resourceSamples
      .map((sample) => sample.system?.totalRamBytes)
      .filter((value) => Number.isFinite(value) && value > 0);
    const cpuProviderCounts = {};
    for (const sample of report.resourceSamples) {
      const provider = sample.system?.cpuProvider ?? "unavailable";
      cpuProviderCounts[provider] = (cpuProviderCounts[provider] ?? 0) + 1;
    }
    report.systemResourceSummary = {
      sampleCount: report.resourceSamples.length,
      cpuSampleCount: cpuSamples.length,
      cpuMedianPercent: cpuSamples.length ? median(cpuSamples) : null,
      cpuPeakPercent: cpuSamples.length ? Math.max(...cpuSamples) : null,
      cpuProviderCounts,
      cpuUnavailableReasons: report.resourceSamples
        .map((sample) => sample.system?.cpuError)
        .filter((value) => typeof value === "string" && value.length > 0)
        .slice(-10),
      cpuProviderFallbackNotes: report.resourceSamples
        .map((sample) => sample.system?.cpuProviderNote)
        .filter((value) => typeof value === "string" && value.length > 0)
        .slice(-10),
      freeRamMinimumBytes: freeRamSamples.length ? Math.min(...freeRamSamples) : null,
      totalRamBytes: totalRamSamples.length ? median(totalRamSamples) : null,
    };
    if (freeRamSamples.length === 0 || totalRamSamples.length === 0) {
      throw new Error("System RAM performance samples were unavailable.");
    }
    if (report.systemResourceSummary.freeRamMinimumBytes < 512 * MB) {
      throw new Error("System free physical memory fell below the 512 MiB CI acceptance floor.");
    }
    report.javascriptHeapSummary = null;
    if (report.javascriptHeapSamples.length >= 20) {
      const heapValues = report.javascriptHeapSamples.map((sample) => sample.usedBytes);
      const heapBaseline = median(heapValues.slice(0, 10));
      const heapEnding = median(heapValues.slice(-10));
      report.javascriptHeapSummary = {
        sampleCount: heapValues.length,
        baselineMedianBytes: heapBaseline,
        endingMedianBytes: heapEnding,
        deltaBytes: heapEnding - heapBaseline,
      };
      if (heapEnding - heapBaseline > 256 * MB) {
        throw new Error("WebView2 JavaScript heap grew by more than 256 MiB between baseline and final windows.");
      }
    }
    report.resourceSummary = {};
    for (const [name, metrics] of grouped.entries()) {
      const values = metrics.privateBytes;
      const baseline = median(values.slice(0, 10));
      const ending = median(values.slice(-10));
      const peak = Math.max(...values);
      const handleBaseline = median(metrics.handles.slice(0, 10));
      const handleEnding = median(metrics.handles.slice(-10));
      const handlePeak = Math.max(...metrics.handles);
      const threadBaseline = median(metrics.threads.slice(0, 10));
      const threadEnding = median(metrics.threads.slice(-10));
      const threadPeak = Math.max(...metrics.threads);
      const handleIncreaseTransitions = metrics.handles.slice(1).filter(
        (value, index) => value > metrics.handles[index],
      ).length;
      const handleNondecreasingTransitions = metrics.handles.slice(1).filter(
        (value, index) => value >= metrics.handles[index],
      ).length;
      report.resourceSummary[name] = {
        sampleCount: values.length,
        baselinePrivateBytes: baseline,
        endingPrivateBytes: ending,
        privateBytesDelta: ending - baseline,
        peakPrivateBytes: peak,
        baselineHandles: handleBaseline,
        endingHandles: handleEnding,
        handlesDelta: handleEnding - handleBaseline,
        peakHandles: handlePeak,
        handleIncreaseTransitions,
        handleNondecreasingTransitions,
        handleTrendSamples: metrics.handles.length,
        baselineThreads: threadBaseline,
        endingThreads: threadEnding,
        threadsDelta: threadEnding - threadBaseline,
        peakThreads: threadPeak,
      };
      if (name === "backend-sidecar" && peak > 6 * 1024 * MB) {
        throw new Error("Backend private memory exceeded the 6 GiB CI acceptance limit.");
      }
      if (name === "studio-host" && peak > 2 * 1024 * MB) {
        throw new Error("Studio host private memory exceeded the 2 GiB CI acceptance limit.");
      }
      if (name === "webview2-runtime" && peak > 4 * 1024 * MB) {
        throw new Error("WebView2 browser/renderer private memory exceeded the 4 GiB CI acceptance limit.");
      }
      if (values.length >= 20 && ending - baseline > 512 * MB) {
        throw new Error(name + " private memory grew by more than 512 MiB between baseline and final windows.");
      }
    }

    if (cpuSamples.length === 0) {
      const lastError = report.systemResourceSummary.cpuUnavailableReasons.at(-1);
      throw new Error(
        "System CPU utilization was unavailable from all configured providers." +
        (lastError ? " Last provider error: " + lastError : ""),
      );
    }
    report.checks.systemCpuMeasured = true;
    report.checks.zeroPageErrors = report.pageErrors.length === 0;
    report.checks.zeroApiServerOrValidationFailures = report.apiFailures.length === 0;
    if (report.pageErrors.length) throw new Error("Installed Studio produced page errors.");
    if (report.apiFailures.length) throw new Error("Installed Studio returned API 422/5xx responses.");
    report.verdict = "pass";
  } catch (error) {
    report.verdict = "fail";
    report.failure = error instanceof Error ? error.stack ?? error.message : String(error);
    throw error;
  } finally {
    report.finishedAt = new Date().toISOString();
    await mkdir(path.dirname(reportPath), { recursive: true });
    await writeFile(reportPath, JSON.stringify(report, null, 2), "utf8");
    if (browser) {
      try { await browser.close(); } catch { /* parent PowerShell step closes the host */ }
    }
  }
}

main().catch((error) => {
  console.error("[installed-studio-acceptance] FAIL:", error instanceof Error ? error.stack : error);
  process.exitCode = 1;
});
