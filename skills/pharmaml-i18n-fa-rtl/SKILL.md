---
name: pharmaml-i18n-fa-rtl
description: The PharmaML Persian (fa) localization and RTL lane — key parity, the terminology glossary/allowlist (never invent terms), {N} interpolation parity, RTL charts and dialogs, and the honest machine classification queue for remaining literals.
---

# Skill: pharmaml-i18n-fa-rtl

Project-specific skill for the **Persian localization + RTL** lane
of the bilingual (English/Persian) user-facing GUI. Written from the
r723 Phase-F evidence
(`pharma-ml-toolkit/docs/audits/LOCALIZATION_AUDIT.md`).

## Triggers

- Any user-facing string work: new UI text, missing Persian keys,
  parity drift between the EN and FA dictionaries.
- RTL layout defects (mirroring, charts, dialogs, form controls).
- Terminology questions (how to say a technical term in Persian).
- The literal-classification backlog (machine-visible English
  strings not yet translated).

## Non-triggers

- Developer documentation and source identifiers — English by the
  standing rule (§0.7 of the master prompt).
- Scientific caveats removal for brevity — never (§0.8).

## Source inspection (read first, in order)

1. `pharma-ml-toolkit/docs/audits/LOCALIZATION_AUDIT.md` — the parity
   gates, the glossary, the A/B/C literal classification.
2. `pharma-ml-toolkit/frontend/src/services/i18n/terminology.ts` —
   the 25-row approved glossary + the containment allowlist.
3. The dictionary pair (EN + FA) and the parity guard suite (the
   {N} interpolation parity gate).
4. The RTL infrastructure (dir attribute wiring, the RTL chart
   mirroring, the dialog mirroring) in the shell/theme layer.

## Step-by-step workflow

1. **Parity first**: every new EN key ships with its FA twin in the
   same change; run the parity gate (the dictionary suite) — a lone
   key is a defect, not a TODO.
2. **Terminology discipline**: translate through the approved
   glossary; if a term is missing, propose the Persian equivalent
   FROM the shipped dictionary usage (the containment test refuses
   invented terms) and add the row to the glossary in the same
   change.
3. **Interpolation parity**: `{N}` placeholders must appear in BOTH
   translations with the same arity — the parity gate enforces it;
   never "fix" it by dropping the placeholder from one side.
4. **RTL lane**: verify mirrored layout at the component (flex/grid
   direction), chart (axis/legend mirroring), and dialog levels; the
   bilingual getting-started cards are the reference pattern.
5. **Honest classification**: new machine-visible literals get
   classified (A = Latin-by-rule technical strings, B = developer
   diagnostics, C = the honest human-translation queue) — Class C
   goes to the queue, never machine-translated silently.
6. **Pin with tests**: the parity/terminology suites are red-first
   for any drift; fix green, then run the i18n chunk of the battery.

## Safety constraints

- Never invent Persian terminology outside the containment
  allowlist — the glossary is the only source of new terms.
- Never remove scientific caveats, data provenance, safety warnings,
  or REAL/SYNTHETIC markers while simplifying GUI copy (§0.8).
- Persian copy must remain truthful to the scientific contract
  (cf. the AMR skill's boundary language for the analogue).
- Source code, identifiers, and developer docs stay English.

## Tests

- The dictionary parity suite (key parity + {N} arity parity).
- The terminology containment suite (glossary/allowlist).
- The card-contract cases for bilingualized components (the
  Bacteriology getting-started precedent).

## Deliverables

Dated addendum in `docs/audits/LOCALIZATION_AUDIT.md`, the parity
receipts, the glossary rows added (if any), the Class-C queue delta.

## Links

- W3C Internationalization:
  https://www.w3.org/International/
- WCAG 2.2:
  https://www.w3.org/TR/WCAG22/
- React (the UI layer):
  https://react.dev/learn/

## Limitations

- Machine classification of literals is heuristic: Class-C rows wait
  for human translation; shipping them half-translated is worse than
  the honest English.
- Persian typography nuances (Ye/Kaf forms, ZWNJ) are validated by
  the parity suite's byte-level checks, not by native review — a
  native-speaker review remains an outstanding acceptance lane.

## Escalation rules

- A new glossary row changes user-facing terminology: note it in the
  CHANGELOG so downstream translations don't drift.
- If a translation cannot preserve a scientific caveat exactly,
  escalate to the owner rather than approximating silently.
