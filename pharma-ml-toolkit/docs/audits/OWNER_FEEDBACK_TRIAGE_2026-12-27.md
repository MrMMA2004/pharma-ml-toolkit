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

**State: by-design honest refusal.** The exact string is the provider
contract's honest `provider-api-missing` verdict — the dev sandbox's
psutil carries no `sensors_temperatures`. Owner lane:
`docs/audits/HARDWARE_TELEMETRY.md` (the Windows WMI thermal-zone
fallback is the production answer); the telemetry gate pins the
honest-refusal contract. No value is ever *estimated* — that is the
point.

## Item 2 — API 422 on Visualization → Imported dataset (six figure kinds)

> در بخش Visualization — Imported dataset برای موارد Histogram,Box,ECDF,Regression,Pair grid,Clustermap این ارور رو میده: API 422

**State: owed investigation (the visualization 422 class).** The
imported-dataset visualization contract rejects these requests with
422 for some datasets. Owner lane: `docs/audits/EXPORT_FAILURE_ANALYSIS.md`
(the 422 family) — a dedicated repro pass over an imported tabular
dataset is owed: which contract (target column? numeric coercion?
figure-kind parameter shape) refuses, and whether the refusal message
the panel surfaces is the honest contract text or an opaque 422.
Recorded as the standing 422-class debt.

## Item 3 — Visualization/export placement directive

> بخش های visualization و export که در ادامه ی بخش های محاسباتی میان رو فقط جاهایی بذار که واقعا لازمه(تغییری روی داده داده شده,چیز جدیدی محاسبه شده و غیره) همچنین این بخش در هرجایی که آورده میشه برای اونجا شخصی سازی بشه(نه اینکه یکسری موارد تکراری و بی کاربرد همه جا تکرار بشن)

**State: standing design directive (partially shipped).** Read:
visualization and export sections that follow computational sections
should appear only where they are truly needed (something changed on
the data / something new was computed), and each placement must be
personalized for its location — not the same repeated boilerplate
everywhere. This is the stage-level Visualization/Download contract
the stage views already implement (visualization group rendered
immediately after its producer operation, then its own Download
section, honest coverage statuses); the personalization pass (per-stage
figure menus instead of the generic six) rides the same lane. The
directive is recorded here as the arbiter for future stage work.

## Item 4 — Line-by-line backend review for the installable Windows GUI

> تمامی کدهای backend به صورت خط به خط بررسی بشن و وجودشون در installable windows gui تایید بشه(این بخش باید بدون توجه به گزارشات قبلی و از صفر انجام بشه)

**State: owed (a full fresh pass).** Read: every backend line
reviewed from scratch — ignoring prior reports — and its presence
confirmed in the installable Windows GUI. This is the full-scope
backend↔GUI parity audit directive: the lane owner is
`docs/audits/WINDOWS_INTEGRATION_2026-12-21.md` + the capability
matrix (`docs/CAPABILITY_INTEGRATION_MATRIX.md`, the studio-nav /
card-directory pins). The owner's own wording sets the bar: *from
zero, without relying on prior reports*. Recorded as the owed
directive with its scope statement.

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

**State: owed investigation (the UI-freeze class).** Read: after
several calculations the app suddenly stops responding to clicks and
needs a refresh. In the dev sandbox the analogous class is documented
(the OOM/SIGKILL wars on the shared host); in the owner's Windows
Studio this is a real client-side freeze report — candidates: the
job-relay thread blocking the UI event loop, runaway accumulation of
figure/job state without disposal, or worker-pool starvation under
sustained load. Owed: a repro + the freeze attribution pass on the
Studio build. The r764+ job-center/relay lanes are the entry point.

## Item 7 — Inspect Predictions dead after refresh (previously trained model)

> بعد از این که برنامه رو refresh میکنم و مدلی که قبلا trian کرده بودم رو در بخش Evaluate — Inspect Predictions انتخاب میکنم دکمه Inspect Predictions کار نمیکنه

**State: owed investigation (the cross-session model lane).** Read:
after refreshing the app and selecting a previously trained model in
Evaluate → Inspect Predictions, the Inspect Predictions button does
nothing. The model registry persists across sessions (the runs/
registry lanes); the inspect-predictions route for a *restored* model
selection is the suspect surface (the route may expect the in-session
model handle instead of the registry id). Owed: the repro + the
restored-model inspect pass.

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

**State: owed (same class as Item 2).** The figure-creation 422 family
— same lane as Item 2; one repro pass covers both surfaces (the
imported-dataset visualization and the ad-hoc figure creation).

## Item 10 — autogrid4: receptor file contains unknown type 'O'

> ارور: failed stage engine-invocation … autogrid4.exe -p r.gpf -l r.glg
> stderr: autogrid4.exe: ERROR: receptor file contains unknown type: 'O'
> add parameters for it to the parameter library first

**State: owed fix (the docking receptor-type class).** The engine
returned rc=1 in 0.06 s with AutoGrid's own guidance — the receptor
file carries an atom-type token the default AD4 parameter library
does not resolve (the classic cause: a receptor PDB/PDBQT whose atom
typing drifted from the library the engine was built against — non-
standard element columns, or a prepare step that emitted types the
grid engine's library does not carry). Owed: the receptor-prep lane
should pre-flight the receptor's atom types against the parameter
library and either translate them to library-known types or surface
the exact unknown-type list with the fix guidance *before* the engine
invocation (the current pass-through leaves the owner reading raw
engine stderr). The preserved failure diagnostics block from the
report (engine path, command, returncode, elapsed, empty stdout)
documents the invocation shape honestly.

## Item 11 — ML/DL: save the trained model + reload it on a new dataset

> در ml و dl بخشی قرار بده که مدل train شده رو ذخیره کنه و بخش دیگری که بشه مدل train شده رو وارد کرد و ازش روی یک dataset جدید استفاده کرد

**State: partially present; the explicit two-card UI is owed.** The
backend lanes exist — the model registry / checkpoint schema
(`docs/CHECKPOINT_SCHEMA.md`, `tools/checkpoint.py`), the ml
import/export API family, and predict-on-new-data (the calibration
bundle flow: fit → save → reload → predict). What the owner is asking
for is the *visible* pair of controls in the ML and DL workspaces: a
"save trained model" action on the trained result and a "load a
trained model + apply to a new dataset" entry — surfaced as cards,
not CLI knowledge. Recorded as the owed UI lane riding the registry
lanes that already ship.

---

## Ledger summary

| # | Surface | State | Lane |
|---|---------|-------|------|
| 1 | CPU temperature | by-design honest refusal | HARDWARE_TELEMETRY |
| 2 | visualization 422 (imported dataset) | owed repro | EXPORT_FAILURE_ANALYSIS |
| 3 | viz/export placement + personalization | directive (partially shipped) | stage-level viz contract |
| 4 | line-by-line backend ↔ Windows GUI | owed full pass | WINDOWS_INTEGRATION |
| 5 | hyperparameter suggested values + ranges | shipped (r762/r765) | ConfigureHyperparametersStage |
| 6 | UI freeze after sustained calculation | owed repro | job-center/relay |
| 7 | Inspect Predictions after refresh | owed repro | runs/registry |
| 8 | CUDA not offered (CPU-only build) | by-design | CUDA_PYTORCH_DISTRIBUTION |
| 9 | figure-creation 422 | owed (same class as 2) | EXPORT_FAILURE_ANALYSIS |
| 10 | autogrid4 unknown type 'O' | owed fix | docking receptor-prep |
| 11 | save/load trained model UI | partially present, UI owed | checkpoint/registry |

The intake file itself stays in `upload/` (disk-only, untracked by
the upload hygiene rules); this ledger is its durable record.
