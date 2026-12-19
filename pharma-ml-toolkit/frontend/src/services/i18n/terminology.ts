/**
 * part29 Phase F — the translation terminology glossary + allowlist.
 *
 * The phase's own rule: "Allow deliberate English scientific
 * abbreviations (SMILES, QSAR, ROC-AUC, SHAP, CPU, GPU, API) via a
 * terminology glossary and allowlist" and "Add a glossary with English
 * term, approved Persian equivalent, context, and notes."
 *
 * Every entry below is EXTRACTED from the shipped conventions — the
 * Persian equivalents are the ones `fa.ts` already renders (sampled
 * across the dictionary before this file was written), and the
 * stays-Latin allowlist is the mixed-script rule the part27 Phase-6
 * flights established and the parity suites pin ("the canonical
 * scientific tokens kept Latin"). Nothing here invents a NEW Persian
 * term: where the dictionary has no settled equivalent, the entry
 * records the stays-Latin decision instead.
 */

/** One terminology row: the translation lane's contract for a term. */
export interface TerminologyEntry {
  /** The English term (the row's key — the allowlist anchor). */
  readonly term: string;
  /** The approved Persian equivalent, or "" when the term stays Latin. */
  readonly persian: string;
  /** The allowlist decision: true = the Latin form renders in fa prose. */
  readonly staysLatin: boolean;
  /** Where the term appears (the surface context). */
  readonly context: string;
  /** The rule note — why this decision, what to never do. */
  readonly notes: string;
}

/**
 * The glossary. Order: the phase's own seven-term allowlist first,
 * then the domain families in alphabetical order.
 */
export const TERMINOLOGY: readonly TerminologyEntry[] = [
  // --- the phase's own seven-term allowlist ---
  {
    term: "SMILES",
    persian: "",
    staysLatin: true,
    context: "chemistry surfaces: molecule inputs, dataset columns, generative corpora",
    notes: "A chemical string — a machine identifier; translating it would corrupt the data. Rendered Latin inside Persian prose (65 dictionary sites).",
  },
  {
    term: "QSAR",
    persian: "",
    staysLatin: true,
    context: "the ML workspace's model family labels, docs, and audit notes",
    notes: "Canonical scientific abbreviation; the Persian prose keeps it Latin (e.g. «مدل‌های QSAR»).",
  },
  {
    term: "ROC-AUC",
    persian: "",
    staysLatin: true,
    context: "the ML/DL evaluation metrics tables and chart axes",
    notes: "A metric name; chart axis labels keep metric names Latin so the numbers stay cross-checkable.",
  },
  {
    term: "SHAP",
    persian: "",
    staysLatin: true,
    context: "the explainability lanes (ML + DL result explainability)",
    notes: "The method's proper name (18 dictionary sites render it Latin inside Persian).",
  },
  {
    term: "CPU",
    persian: "",
    staysLatin: true,
    context: "resource monitor, settings, execution presets, telemetry",
    notes: "Hardware abbreviation; e.g. «آستانهٔ هشدارِ CPU (٪)» — the unit follows in Persian.",
  },
  {
    term: "GPU",
    persian: "",
    staysLatin: true,
    context: "DL training device selection, execution presets",
    notes: "Hardware abbreviation; the device picker keeps device ids Latin (cuda/mps/cpu).",
  },
  {
    term: "API",
    persian: "",
    staysLatin: true,
    context: "diagnostics, job center, workflow wiring notes",
    notes: "e.g. «متصل به API واقعیِ پایتون» — the abbreviation renders Latin, the prose Persian.",
  },
  // --- the antimicrobial-resistance family ---
  {
    term: "AST",
    persian: "",
    staysLatin: true,
    context: "bacteriology: the susceptibility-test stage",
    notes: "Antimicrobial susceptibility testing abbreviation; the stage label renders Latin (AST & Breakpoints).",
  },
  {
    term: "MIC",
    persian: "",
    staysLatin: true,
    context: "bacteriology: the measurement units on the AST panel",
    notes: "Minimum inhibitory concentration — a measurement vocabulary; values keep mg/L units Latin.",
  },
  {
    term: "MDR / XDR / PDR",
    persian: "",
    staysLatin: true,
    context: "bacteriology: the resistance-phenotype classification",
    notes: "The standard resistance acronyms (multi/extensive/pandrug-resistant); definitions render Persian, the acronyms stay.",
  },
  {
    term: "AWaRe",
    persian: "",
    staysLatin: true,
    context: "bacteriology: the antibiotic catalog's WHO classes",
    notes: "WHO's own classification label — «ردهٔ AWaRe» in the shipped dictionary.",
  },
  {
    term: "EUCAST / CLSI / FDA",
    persian: "",
    staysLatin: true,
    context: "bacteriology: the versioned breakpoint rulesets",
    notes: "Standards-body names; «مجموعه‌قواعدِ نسخه‌دارِ EUCAST / CLSI / FDA» — the bodies stay Latin.",
  },
  // --- the chemistry / docking family ---
  {
    term: "InChI",
    persian: "",
    staysLatin: true,
    context: "chemistry identifier inputs",
    notes: "A chemical identifier format — machine vocabulary, never translated.",
  },
  {
    term: "Morgan / RDKit / Atom-pair descriptors",
    persian: "",
    staysLatin: true,
    context: "the descriptor picker in Datasets → Featurize",
    notes: "Method + library proper names; the picker's option labels keep them Latin so the selection matches the docs.",
  },
  {
    term: "Plotly",
    persian: "",
    staysLatin: true,
    context: "the chart engine notes",
    notes: "Library proper name.",
  },
  // --- the PK/PD family ---
  {
    term: "PK/PD",
    persian: "",
    staysLatin: true,
    context: "the workspace label itself",
    notes: "The one workspace label the parity suite explicitly pins as the Latin exception: «PK/PD».",
  },
  // --- terms WITH approved Persian equivalents ---
  {
    term: "dataset",
    persian: "مجموعه‌داده",
    staysLatin: false,
    context: "the Datasets workspace and every import surface",
    notes: "The shipped label: «مجموعه‌داده‌ها» (plural). Keep the zero-width non-joiner (‌) in the compound.",
  },
  {
    term: "workspace",
    persian: "فضای کاری",
    staysLatin: false,
    context: "the navigation rail, the shell chrome",
    notes: "The shipped nav label form; «فضای کاری» with the ezafe (ِ) linking to the noun.",
  },
  {
    term: "training",
    persian: "آموزش",
    staysLatin: false,
    context: "ML/DL: the train action and the run labels",
    notes: "«آموزش مدل» = model training; never the English word inside the Persian prose.",
  },
  {
    term: "validation",
    persian: "اعتبارسنجی",
    staysLatin: false,
    context: "ML/DL: the split labels and the CV notes",
    notes: "The shipped split label; «دستهٔ اعتبارسنجی» = the validation split.",
  },
  {
    term: "prediction",
    persian: "پیش‌بینی",
    staysLatin: false,
    context: "ML/DL: the predict action and result tables",
    notes: "«پیش‌بینی» — the action label across the ML/DL lanes.",
  },
  {
    term: "export",
    persian: "برون‌بری",
    staysLatin: false,
    context: "the artifact/visualization export actions",
    notes: "«برون‌بری» with the half-space compound; file extensions (csv/xlsx) stay Latin.",
  },
  {
    term: "settings",
    persian: "تنظیمات",
    staysLatin: false,
    context: "the settings panel",
    notes: "The panel's shipped title «تنظیمات».",
  },
  {
    term: "descriptors",
    persian: "توصیف‌گرها",
    staysLatin: false,
    context: "the featurize lane's title",
    notes: "The shipped dictionary title; the descriptor NAMES stay Latin per the Morgan/RDKit row above.",
  },
  {
    term: "jobs",
    persian: "کارها",
    staysLatin: false,
    context: "the job center, the run lists",
    notes: "«کارها» — the job-center's shipped label; job ids and API routes stay Latin.",
  },
];

/**
 * The allowlist — every term whose LATIN form is the approved
 * Persian rendering (the mixed-script rule). The i18n parity lanes
 * and reviewers use this as the machine-checkable contract.
 */
export const LATIN_ALLOWLIST: readonly string[] = TERMINOLOGY.filter(
  (entry) => entry.staysLatin,
).map((entry) => entry.term);

/** The full table lookup by the English term (exact match). */
export function terminologyFor(term: string): TerminologyEntry | undefined {
  return TERMINOLOGY.find((entry) => entry.term === term);
}
