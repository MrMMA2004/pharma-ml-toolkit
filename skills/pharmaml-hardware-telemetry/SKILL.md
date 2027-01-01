---
name: pharmaml-hardware-telemetry
description: The PharmaML hardware telemetry lane — the CPU temperature provider adapter with the 9-field contract, strict CPU/GPU/motherboard sensor family classification, bounded polling with stale labelling, and the Windows WMI thermal-zone fallback.
---

# Skill: pharmaml-hardware-telemetry

Project-specific skill for the **hardware telemetry** lane (CPU
temperature and related sensor reporting). Written from the r722
Phase-E evidence (`pharma-ml-toolkit/docs/audits/HARDWARE_TELEMETRY.md`).

## Triggers

- CPU temperature shows wrong values, zeros, GPU values, or nothing.
- Sensor family questions (is this reading really a CPU die?).
- Polling/staleness complaints (a frozen reading, a stuck spinner).
- Any work on the telemetry adapter, its contract, or its fallbacks.

## Non-triggers

- ML job resource management (`n_jobs`, memory envelope) — that is
  the ML lane.
- Non-hardware panels/stalls in the desktop shell (→
  `pharmaml-tauri-windows-debugging`).

## Source inspection (read first, in order)

1. `pharma-ml-toolkit/docs/audits/HARDWARE_TELEMETRY.md` — the
   9-field contract, the family classification, the fallbacks.
2. The 17-test adapter suite (the provider contract cases) in
   `pharma-ml-toolkit/tests/`.
3. The provider adapter source (the CPU-temperature provider with
   its family classification + the WMI thermal-zone fallback) under
   the toolkit's infrastructure layer.
4. The frontend stale-labelling lane (the vitest case pinning the
   UI's stale state).

## Step-by-step workflow

1. **Classify the sensor family first**: CPU vs GPU vs motherboard.
   A GPU temperature NEVER answers the CPU block — cross-family
   substitution is the canonical defect class this lane guards
   against.
2. **Check the 9-field contract** on any new reading (the fields the
   adapter contract defines — family, source, value, unit, timestamp,
   confidence/provider, stale-flag, plus the contract's remaining
   fields as documented in the audit doc).
3. **Honor the bounded-polling monitor**: bounded window, stale
   marking when the poll window expires — a stale reading renders in
   the calm unavailable state, never as a frozen live number.
4. **Walk the provider ladder**: native CPU sensor (psutil on POSIX
   where exposed) → Windows WMI thermal-zone (the supported
   fallback) → the calm "unavailable" state. LibreHardwareMonitor /
   OpenHardwareMonitor are EXCLUDED per the unsigned-driver rule.
5. **Pin with a test** (the adapter suite for provider behavior; the
   frontend lane for the stale labelling), fix, re-run green.

## Safety constraints

- Never mislabel a GPU or motherboard reading as CPU.
- Never spin unbounded polling threads; every monitor is bounded and
  marks staleness.
- The unavailable state is CALM — no alarm chrome, no fake numbers.
- Unsigned-driver tooling stays excluded (LHM/OHM).

## Tests

- The 17-test adapter suite (family classification, contract shape,
   fallback ladder).
- The frontend stale-labelling vitest lane.
- The relevant Python chunk of the gate battery.

## Deliverables

Dated addendum in `docs/audits/HARDWARE_TELEMETRY.md`, the red→green
receipts, the touched-file list.

## Links

- psutil (the POSIX-side sensor/process library):
  https://psutil.readthedocs.io/
- LibreHardwareMonitor (evaluated, EXCLUDED per the unsigned-driver
  rule — reference only, never bundled):
  https://github.com/LibreHardwareMonitor/LibreHardwareMonitor
- Tauri 2 (the desktop carrier):
  https://v2.tauri.app/

## Limitations

- Sensor availability is platform/hardware-dependent: the contract
  is "a real CPU sensor reading when supported; otherwise a calm
  unavailable state" — never a synthetic CPU number.
- Windows WMI thermal-zone semantics vary by OEM firmware; readings
  carry the provider field so provenance is auditable.

## Escalation rules

- If a new platform's native lane requires a new provider, it must
  implement the 9-field contract + its own suite before wiring into
  the monitor.
- If marketing/UX pressure demands a CPU number where none exists,
  escalate to the owner — the calm unavailable state is the honest
  answer, not a fake.
