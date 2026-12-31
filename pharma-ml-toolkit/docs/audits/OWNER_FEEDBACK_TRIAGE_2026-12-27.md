# Owner Feedback Triage — 2026-12-27 (the r766 continuation)

Intake source: the owner's uploaded feedback file `upload/ظظظ.txt`
(3,780 bytes, UTF-8/CRLF, received with the "Continue / Push" directive
of the interrupted 561st firing's continuation session). The file is a
bug-report + directive list mixing defect reports, UX directives, and
feature requests for the installable Windows Studio. This document is
the intake ledger: every item preserved verbatim (Persian) with its
English reading and its honest current state — known / by-design /
shipped / owed — and the lane that owns it. Future rounds consume this
ledger; nothing here is silently dropped.

Item numbering follows the file's own line order.

---

## Item 1 — CPU temperature not available (hardware telemetry)

> ارور: CPU temperature not available from this provider — no value is estimated
> this psutil build does not expose sensors_temperatures (provider-api-missing)

**State: Windows fallback packaged and freeze-probed on PR #89; physical sensor acceptance remains open.** The reported
`provider-api-missing` remains the honest psutil result wherever psutil
does not expose sensors. On Windows, the fallback attempts
`MSAcpi_ThermalZoneTemperature` through the WMI/`pythoncom` bridge.
The installer pins `WMI==1.5.1` and `pywin32==311`, the PyInstaller
spec declares the hidden imports, and the 26-row feature matrix has a
required Windows-only probe that exercises the bridge inside the frozen
sidecar. WMI tests cover COM initialization, Kelvin conversion, the ACPI
sentinel, timeouts, empty tables and typed failures. This verifies
packaging and the probe boundary, not that this laptop's firmware exposes
a usable thermal zone. Physical sensor acceptance remains pending.
No value is estimated and a motherboard ACPI zone is never mislabeled
as the CPU package.

## Item 2 — API 422 on Visualization → Imported dataset (six figure kinds)

> در بخش Visualization — Imported dataset برای موارد Histogram,Box,ECDF,Regression,Pair grid,Clustermap این ارور رو میده: API 422

**State: six-kind imported-dataset fix and regression coverage added on PR #89; Windows GUI acceptance pending.** The
Visualization page fetches aligned column vectors and matrix data
before posting the StatPlots request, rather than assembling a
misaligned payload from independently fetched columns. API regression
tests exercise Histogram, Box, ECDF, Regression, Pair grid and
Clustermap against registered imported data, including gapped/null
rows and rectangular matrix constraints. Frontend bridge tests cover
the dataset-column handoff. Malformed inputs, too few finite
observations, invalid matrix dimensions and over-limit requests should
still return typed 422 responses. Confirm the live Windows GUI against
a fresh CSV before closing the owner report.

## Item 3 — Visualization/export placement directive

> بخش های visualization و export که در ادامه ی بخش های محاسباتی میان رو فقط جاهایی بذار که واقعا لازمه(تغییری روی داده داده شده,چیز جدیدی محاسبه شده و غیره) همچنین این بخش در هرجایی که آورده میشه برای اونجا شخصی سازی بشه(نه اینکه یکسری موارد تکراری و بی کاربرد همه جا تکرار بشن)

**State: partially implemented on PR #89; workflow-specific UX review remains.** The
WorkflowShell omits result panels for selection/configuration stages
and only renders them when a producer returned rows, figures or
artifacts. StageVisualizationDownload gates backend figure kinds by
producer and data shape, and restricts local chart choices for
catalog/configuration or one-row results. Regression tests pin
placement and applicability. This removes several meaningless panels,
but does not prove every workflow has a bespoke figure menu; the
remaining stages still need a user-facing review for domain-specific
choices and useful export formats.

## Item 4 — Line-by-line backend review for the installable Windows GUI

> تمامی کدهای backend به صورت خط به خط بررسی بشن و وجودشون در installable windows gui تایید بشه(این بخش باید بدون توجه به گزارشات قبلی و از صفر انجام بشه)

**State: partially implemented; the full line-by-line directive remains open.** PR #89
adds a 26-row frozen-backend feature matrix. Each row declares a user
feature, route, source module, pinned packages, import probe, required
assets and platform. The source probe runs in CI; the Windows Studio
job freezes the real FastAPI sidecar, runs feature probes inside the
frozen executable, checks declared assets, stages the sidecar for
Tauri and performs runtime smoke checks. This is stronger than a
source-only import test, but it is not a line-by-line review of every
backend file or proof of every route and UI control. The requested
fresh audit still requires a complete module → route → frontend
workflow → frozen dependency/native asset mapping and representative
behavior tests for every feature family.

## Item 5 — Configure Hyperparameters: suggested values + ranges

> در بخش Configure Hyperparameters موارد پیشنهادی به همراه ramge پیشنهلدی نوشته بشن

**State: shipped.** The suggested-values lane (r762) renders
`SuggestedValueInput` rows over the selected model's catalog
parameters (value + the suggested range), and the r765 absorption
restored those hooks into the extracted `ConfigureHyperparametersStage`
(`suggestedParams`/`parsedParams`/`writeSuggestedParam`, TRUE merge
bf2bfa73) and re-ported them into the extracted stage module. The
owner asks exactly for what now ships; any gap found in use is a fresh
defect report against that stage.

## Item 6 — App stops responding after several calculations

> بعد از انجام چند محاسبه برنامه یهویی به کلیک جواب نمیده و نیازمند refresh میشه

**State: mitigation added on PR #89; sustained-load reproduction and attribution remain open.** The
JobTracker suppresses React subscriber notifications when events do
not change user-visible job status, avoiding re-renders for
high-volume telemetry such as per-epoch metrics. It polls non-terminal
jobs only while active subscribers exist, refcounts track owners and
removes entries after the last owner untracks. Regression coverage
checks that telemetry does not notify subscribers but meaningful
progress and terminal transitions do. This reduces one credible source
of UI churn; it does not prove the reported desktop freeze is fully
fixed. A repeated-calculation Windows stress run, heap/resource
sampling and long-session responsiveness check remain required.

## Item 7 — Inspect Predictions dead after refresh (previously trained model)

> بعد از این که برنامه رو refresh میکنم و مدلی که قبلا trian کرده بودم رو در بخش Evaluate — Inspect Predictions انتخاب میکنم دکمه Inspect Predictions کار نمیکنه

**State: refresh-pairing recovery implemented and regression-covered on PR #89; Windows acceptance pending.** The
Evaluate page resolves one prediction dataset ID: an explicit user
selection wins, otherwise the selected trained model's stored
`dataset_id` is used. That ID drives the Predict button, request and
result figures. Selecting a model clears stale results and restores
its dataset pairing; an imported model without a pairing stays
disabled until the user chooses a dataset, with explicit guidance.
Refresh-recovery tests cover a restored pairing, a failed dataset-view
refresh fallback and an unpaired imported model. Confirm on the
installed Windows build before closing.

## Item 8 — torch.cuda.is_available() is False

> ارور: torch.cuda.is_available() is False on this host (torch 2.14.1+cpu; the build carries no CUDA runtime (a CPU-only build)) — the cuda token is NOT offered; an explicit cuda request would fail honestly (never a silent CPU fallback), and auto resolves to cpu here

**State: by design (the honesty contract).** The quoted text is the
toolkit's own honest verdict — the shipped build is the CPU-only
wheel (2.14.1+cpu from the PyTorch CPU index; the venv-repair recipe
pins exactly this), the CUDA token is *not offered*, an explicit CUDA
request would fail loudly, and `auto` resolves to CPU. Owner lane:
`docs/audits/CUDA_PYTORCH_DISTRIBUTION_2026-12-20.md` + the
`test_gpu_honesty.py` gate. No silent fallback exists — by contract.

## Item 9 — API 422 when creating figures (some cases)

> در بعضی از موارد موقع ایجاد figure این ارور رو میگیرم: API 422

**State: partially addressed; broader figure-family repro remains open.** The
StatPlots client checks route bounds before sending, classifies
validation details to the values/x/y/matrix/label input lane, and
preserves HTTP status plus structured response for diagnostics. The
six imported-dataset chart kinds have dedicated API coverage. This
does not establish that every ad-hoc figure family (SHAP, docking,
PK/PD, MD, generative or other result panels) is free of 422s. Capture
the route, family, exact request and raw detail for each remaining
report rather than treating all figure errors as one class.

## Item 10 — autogrid4: receptor file contains unknown type 'O'

> ارور: failed stage engine-invocation … autogrid4.exe -p r.gpf -l r.glg
> stderr: autogrid4.exe: ERROR: receptor file contains unknown type: 'O'
> add parameters for it to the parameter library first

**State: pre-flight guard implemented and regression-covered on PR #89.** The
AD4 preparation module validates receptor PDBQT atom-type tokens
against the supported parameter vocabulary, applying only the
explicit Meeko general-type mapping. Unknown tokens such as raw
`O` are refused with a typed 422 that lists the token and explains
that the receptor must be re-prepared through the Meeko receptor
preparation lane. Route and batch-work tests verify the refusal occurs
before the AD4 engine starts. Vina's receptor typing remains a
separate path. Validate with the owner's actual receptor on Windows
before closing the report.

## Item 11 — ML/DL: save the trained model + reload it on a new dataset

> در ml و dl بخشی قرار بده که مدل train شده رو ذخیره کنه و بخش دیگری که بشه مدل train شده رو وارد کرد و ازش روی یک dataset جدید استفاده کرد

**State: expanded family-aware import/export/apply implementation on `feature/dl-portable-model-import-20270101`; execution and installed-Windows acceptance remain pending.** ML keeps its existing save → import → new dataset → predict flow. The shared DL Model Registry now exposes digest-verified export and delete actions in the reuse view and identifies the imported estimator family. The backend import route recognizes fitted GNN, Sequence CNN, D-MPNN and Tabular Autoencoder estimators in addition to tabular models; the UI dispatches imported models through their own inference contracts. Autoencoder dataset inference validates feature names and realigns a reordered but otherwise identical feature set; missing/extra features are rejected. D-MPNN selects the new dataset's SMILES column and refuses a truncated 500-row column read. GNN and sequence-CNN accept typed structured input matching their training representation. API regression tests now cover family round trips for GNN, sequence-CNN, D-MPNN and Autoencoder, alongside the existing tabular round trip. Important security boundary: `.joblib/.pkl` is pickle-based deserialization. Import only bundles created locally or received from a fully trusted source; the format is not safe for untrusted files. The Studio importer continues to display this warning. Run CI and installed-Windows acceptance before closing.

---

## Ledger summary

| # | Surface | State | Lane |
|---|---------|-------|------|
| 1 | CPU temperature | WMI fallback packaged/probed; physical sensor unverified | HARDWARE_TELEMETRY |
| 2 | imported-dataset stat plots | six-kind bridge + API tests; Windows acceptance pending | VisualizationPage / StatPlots |
| 3 | viz/export placement + personalization | partially implemented; workflow review remains | stage-level viz contract |
| 4 | backend ↔ Windows GUI parity | 26-row frozen feature gate; line-by-line audit remains | WINDOWS_INTEGRATION |
| 5 | hyperparameter suggested values + ranges | shipped (r762/r765) | ConfigureHyperparametersStage |
| 6 | UI freeze after sustained calculation | notification-churn mitigation; desktop stress test remains | JobTracker |
| 7 | Inspect Predictions after refresh | pairing recovery + regression coverage; Windows acceptance pending | ML Evaluate |
| 8 | CUDA not offered (CPU-only build) | by-design | CUDA_PYTORCH_DISTRIBUTION |
| 9 | figure-creation 422 | StatPlots diagnostics improved; other families need repro | visualization figure lanes |
| 10 | autogrid4 unknown type 'O' | AD4 pre-flight guard + regression coverage | docking receptor-prep |
| 11 | save/load trained model | import/export/apply paths + trusted-file warning | model registry / DL checkpoint |

The intake file itself stays in `upload/` (disk-only, untracked by
the upload hygiene rules); this ledger is its durable record.
