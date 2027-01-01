"""The AMR bilingual string registry — master prompt part30, Phase 8.

The AMR engine (16 modules) historically had ZERO locale parameters:
every user-visible string was English-only.  This module is the
localization **registry** — a single bilingual dictionary the report
lane (``amr/report.py``), the export route (``api/routes/amr.py``) and
the frontend-facing translation helpers resolve through.  The engine's
computational surfaces (breakpoint arithmetic, resistance rules,
validations) stay untouched: the machine payload emitted by
``POST /api/v1/amr/export/report`` remains locale-invariant and its
sha256 digest never moves.

Translation conventions (mirroring the frontend's Phase-F gates recorded
in ``docs/audits/LOCALIZATION_AUDIT.md``):

* **canonical Latin tokens stay verbatim** inside Persian prose — AMR,
  AST, MIC, MDR, XDR, PDR, AWaRe, WHO, EUCAST, CLSI, FDA, NCBI, BPPL,
  TaxID, SYNTHETIC, NOT_ASSESSED, gene symbols (``mecA`` …), file
  formats (CSV/TSV/JSON/PDF/FASTA/FASTQ) and every schema identifier;
  nothing new is invented;
* **placeholder parity** — every template's ``{name}`` holes are the
  IDENTICAL multiset in both locales (a fa fill can never miss a hole
  the en template declares);
* **the English values are pinned byte-exact** to the engine's own
  source strings (``MODULE_STATUS``, ``CATEGORY_LABELS``,
  ``RESEARCH_BOUNDARY`` and the report lane's literals) so the classic
  English PDF stays byte-stable — ``tests/api/test_amr_i18n.py``
  re-verifies the pin at every run;
* Persian compounds use the zero-width non-joiner (U+200C) where
  standard (آنتی‌بیوتیکی، داده‌ها، پیاده‌سازی‌شده).

The locale token contract matches the frontend's ``Literal["en","fa"]``
world with the document language spelled out: the backend token is
``Literal["en", "fa-IR"]``.
"""

from __future__ import annotations

from typing import Literal

__all__ = [
    "DEFAULT_LOCALE",
    "LOCALE_STRINGS",
    "Locale",
    "amr_locale_strings",
    "breakpoint_category_labels",
    "module_status_strings",
    "normalize_locale",
    "resistance_explanations_when_yes",
    "tr",
]

#: The two supported locales.  ``"fa-IR"`` (not bare ``"fa"``) is the
#: token the API surface speaks — the document language the frontend
#: sets (``lang="fa-IR"``) round-trips through unchanged; the bare
#: ``"fa"`` spelling is accepted as an input alias and normalized.
Locale = Literal["en", "fa-IR"]

DEFAULT_LOCALE: Locale = "en"

#: Input spellings each accepted token normalizes from (case-insensitive).
_LOCALE_ALIASES: dict[str, Locale] = {
    "en": "en",
    "en-us": "en",
    "en_us": "en",
    "fa": "fa-IR",
    "fa-ir": "fa-IR",
    "fa_ir": "fa-IR",
}


def normalize_locale(value: str) -> Locale:
    """Resolve a raw locale spelling onto one of the two accepted tokens.

    ``"en"``/``"en-US"`` → ``"en"``; ``"fa"``/``"fa-IR"``/``"fa_IR"`` →
    ``"fa-IR"``; anything else raises :class:`ValueError` naming BOTH
    accepted tokens (the error is actionable, never a silent fallback).
    """
    resolved = _LOCALE_ALIASES.get(str(value).strip().lower())
    if resolved is None:
        raise ValueError(
            f"unsupported locale {value!r}: accepted tokens are \"en\" and "
            "\"fa-IR\" (the spellings en-US / fa / fa_IR normalize onto them)"
        )
    return resolved


# ---------------------------------------------------------------------------
# The bilingual registry
# ---------------------------------------------------------------------------

#: key → {locale → string}.  Every key carries BOTH locales, non-empty;
#: the English values are byte-pinned to the engine's own strings (see
#: module docstring) and the Persian values preserve the canonical
#: Latin tokens verbatim.  ``{name}`` placeholders are parity-checked
#: by tests/api/test_amr_i18n.py.
LOCALE_STRINGS: dict[str, dict[Locale, str]] = {
    # ---- the report chrome (amr/report.py) -----------------------------
    "report.title": {
        "en": "PharmaML AMR session report",
        "fa-IR": "گزارش نشست PharmaML AMR",
    },
    "report.subtitle": {
        "en": "Bacteriology & AMR — engine {engine_version} — research use only",
        "fa-IR": "باکتری‌شناسی و مقاومت آنتی‌بیوتیکی (AMR) — موتور {engine_version} — استفاده پژوهشی",
    },
    "report.table.isolates": {
        "en": "Isolate registry",
        "fa-IR": "دفتر ثبت ایزوله‌ها",
    },
    "report.table.ast": {
        "en": "AST observations and interpretations",
        "fa-IR": "مشاهدات و تفسیرهای AST",
    },
    "report.table.genes": {
        "en": "Resistance gene calls",
        "fa-IR": "فراخوانی‌های ژن مقاومت",
    },
    "report.table.methods": {
        "en": "Methods, standards and sources",
        "fa-IR": "روش‌ها، استانداردها و منابع",
    },
    "report.table.limitations": {
        "en": "Limitations and provenance",
        "fa-IR": "محدودیت‌ها و اصالت داده",
    },
    "report.note.no_isolates": {
        "en": "No isolates registered in this session.",
        "fa-IR": "در این نشست هیچ ایزوله‌ای ثبت نشده است.",
    },
    "report.note.no_interpretations": {
        "en": "No AST interpretations recorded in this session.",
        "fa-IR": "در این نشست هیچ تفسیر AST ثبت نشده است.",
    },
    "report.note.no_gene_calls": {
        "en": "No resistance gene-call sets imported in this session.",
        "fa-IR": "در این نشست هیچ مجموعه فراخوانی ژن مقاومتی درون‌ریزی نشده است.",
    },
    "report.metric.report_type": {
        "en": "Report type",
        "fa-IR": "نوع گزارش",
    },
    "report.metric.generated_at": {
        "en": "Generated at",
        "fa-IR": "زمان تولید",
    },
    "report.metric.engine_version": {
        "en": "Engine version",
        "fa-IR": "نسخه موتور",
    },
    "report.metric.isolates": {
        "en": "Isolates",
        "fa-IR": "ایزوله‌ها",
    },
    "report.metric.interpretations": {
        "en": "Interpretations",
        "fa-IR": "تفسیرها",
    },
    "report.metric.gene_call_sets": {
        "en": "Gene-call sets",
        "fa-IR": "مجموعه‌های فراخوانی ژن",
    },
    "report.metric.payload_sha256": {
        "en": "Payload sha256",
        "fa-IR": "sha256 محموله",
    },
    "report.metric.boundary": {
        "en": "Boundary",
        "fa-IR": "مرز پژوهشی",
    },
    "report.methods.software_version": {
        "en": "Software version",
        "fa-IR": "نسخه نرم‌افزار",
    },
    "report.methods.module_board": {
        "en": "pharmaml.amr module board",
        "fa-IR": "برد ماژول‌های pharmaml.amr",
    },
    "report.methods.taxonomy_source": {
        "en": "Taxonomy source: {source}",
        "fa-IR": "منبع رده‌بندی: {source}",
    },
    "report.limitation.breakpoints": {
        "en": (
            "Breakpoint interpretations follow the standard and table "
            "version recorded on each row; rows marked synthetic_demo "
            "are demonstration data, not licensed tables."
        ),
        "fa-IR": (
            "تفسیرهای نقطه قطع از استاندارد و نسخه جدول ثبت‌شده در هر ردیف "
            "پیروی می‌کنند؛ ردیف‌های نشان‌خورده با synthetic_demo داده "
            "نمایشی‌اند، نه جدول‌های دارای مجوز."
        ),
    },
    "report.limitation.genetics": {
        "en": (
            "Gene-call evidence comes from the imported caller output; "
            "the discordance report is the place where genotype and "
            "phenotype disagreements are surfaced."
        ),
        "fa-IR": (
            "شواهد فراخوانی ژن از خروجی درون‌ریزی‌شده فراخوان‌گر می‌آید؛ "
            "گزارش ناهمخوانی جایی است که اختلاف‌نظرهای ژنوتیپ و فنوتیپ "
            "آشکار می‌شوند."
        ),
    },
    "report.limitation.digest": {
        "en": "Session digest (sha256 over canonical JSON): {digest}",
        "fa-IR": "چکیده نشست (sha256 روی JSON کانونی): {digest}",
    },
    "report.digest.not_supplied": {
        "en": "not supplied",
        "fa-IR": "ارائه نشده است",
    },
    "report.heading.contents": {
        "en": "Contents",
        "fa-IR": "فهرست",
    },
    "report.heading.metrics": {
        "en": "Metrics",
        "fa-IR": "سنجه‌ها",
    },
    "report.note.more_rows": {
        "en": "... ({count} more rows)",
        "fa-IR": "... ({count} ردیف دیگر)",
    },
    # ---- the export route's digest note (api/routes/amr.py) -------------
    "route.note": {
        "en": (
            "the digest is over the canonical JSON (sorted keys, compact "
            "separators) — verify the exact downloaded bytes"
        ),
        "fa-IR": (
            "چکیده روی JSON کانونی (کلیدهای مرتب‌شده، جداکننده‌های فشرده) "
            "است — بایت‌های دقیق دانلودشده را راستی‌آزمایی کنید"
        ),
    },
    # ---- the research boundary (pinned to the route constant) -----------
    "boundary.research": {
        "en": (
            "Bacteriology & AMR is a research and laboratory data-analysis "
            "workspace. It is NOT a clinical diagnosis, treatment-selection "
            "or dosing system, and it does not replace an accredited "
            "laboratory or an infectious-diseases specialist (part24 §2.4)."
        ),
        "fa-IR": (
            "باکتری‌شناسی و مقاومت آنتی‌بیوتیکی یک فضای کار پژوهشی و تحلیل "
            "داده‌های آزمایشگاهی است. این ابزار یک تشخیص بالینی، انتخاب "
            "درمان یا سیستم تعیین دوز نیست و جایگزین آزمایشگاه دارای "
            "اعتبار یا متخصص بیماری‌های عفونی نمی‌شود (part24 §2.4)."
        ),
    },
    # ---- breakpoints.py: provider category labels ----------------------
    "breakpoints.label.eucast.s": {
        "en": "Susceptible, standard dosing regimen",
        "fa-IR": "حساس، رژیم دوز استاندارد",
    },
    "breakpoints.label.eucast.i": {
        "en": "Susceptible, increased exposure",
        "fa-IR": "حساس، مواجهه افزایش‌یافته",
    },
    "breakpoints.label.eucast.r": {
        "en": "Resistant",
        "fa-IR": "مقاوم",
    },
    "breakpoints.label.clsi.s": {
        "en": "Susceptible",
        "fa-IR": "حساس",
    },
    "breakpoints.label.clsi.i": {
        "en": "Intermediate",
        "fa-IR": "میانی",
    },
    "breakpoints.label.clsi.r": {
        "en": "Resistant",
        "fa-IR": "مقاوم",
    },
    "breakpoints.label.fda.s": {
        "en": "Susceptible",
        "fa-IR": "حساس",
    },
    "breakpoints.label.fda.i": {
        "en": "Intermediate",
        "fa-IR": "میانی",
    },
    "breakpoints.label.fda.r": {
        "en": "Resistant",
        "fa-IR": "مقاوم",
    },
    # the honest out-of-table statuses the engine stamps
    "breakpoints.label.no_breakpoint": {
        "en": "No breakpoint",
        "fa-IR": "بدون نقطه قطع",
    },
    "breakpoints.label.not_applicable": {
        "en": "Not applicable",
        "fa-IR": "قابل اعمال نیست",
    },
    "breakpoints.label.insufficient_data": {
        "en": "Insufficient data — censored value does not separate the categories",
        "fa-IR": "داده ناکافی — مقدار سانسورشده دسته‌ها را جدا نمی‌کند",
    },
    "breakpoints.marker.synthetic_demo": {
        "en": "[SYNTHETIC DEMO ROW]",
        "fa-IR": "[ردیف نمایشی ساختگی — SYNTHETIC DEMO ROW]",
    },
    # the two explanation classes the engine's _explain() emits
    "breakpoints.explain.normal": {
        "en": (
            "reported {val} {unit} against {provider} v{version} row "
            "{row_id} ({band}) → {category}"
        ),
        "fa-IR": (
            "مقدار گزارش‌شده {val} {unit} در برابر ردیف {row_id} از "
            "{provider} نسخه {version} ({band}) → {category}"
        ),
    },
    "breakpoints.explain.insufficient_data": {
        "en": (
            "reported {val} {unit} (censored) does not separate the "
            "categories for row {row_id} ({band}); report an uncensored "
            "dilution result"
        ),
        "fa-IR": (
            "مقدار گزارش‌شده {val} {unit} (سانسورشده) دسته‌های ردیف "
            "{row_id} ({band}) را جدا نمی‌کند؛ نتیجه رقت غیرسانسورشده "
            "را گزارش کنید"
        ),
    },
    # ---- resistance.py: explanation_when_yes templates ------------------
    "resistance.mrsa.explanation_when_yes": {
        "en": (
            "methicillin/oxacillin resistance demonstrated by the "
            "oxacillin/cefoxitin AST lane per the applicable standard"
        ),
        "fa-IR": (
            "مقاومت متی‌سیلین/اکساسیلین از مسیر AST اکساسیلین/سفوکسیتین "
            "و مطابق استاندارد قابل اعمال نشان داده شده است"
        ),
    },
    "resistance.vre.explanation_when_yes": {
        "en": "vancomycin-resistant Enterococcus by vancomycin AST",
        "fa-IR": "انتروکوکوس مقاوم به وانکومایسن بر پایه AST وانکومایسن",
    },
    "resistance.esbl.explanation_when_yes": {
        "en": (
            "third-generation cephalosporin non-susceptibility with the "
            "ESBL phenotype pattern (confirmatory test rules and standard "
            "edition must be recorded with the source)"
        ),
        "fa-IR": (
            "عدم حساسیت به سفالوسپورین نسل سوم همراه با الگوی فنوتیپی "
            "ESBL (قواعد آزمون تأییدی و ویرایش استاندارد باید همراه "
            "منبع ثبت شوند)"
        ),
    },
    "resistance.ampc.explanation_when_yes": {
        "en": "AmpC-type phenotype pattern flagged for review",
        "fa-IR": "الگوی فنوتیپی از نوع AmpC برای بازبینی نشانه‌گذاری شده است",
    },
    "resistance.cre.explanation_when_yes": {
        "en": "carbapenem-resistant Enterobacterales by carbapenem AST",
        "fa-IR": "انتروباکترالس (Enterobacterales) مقاوم به کارباپنم بر پایه AST کارباپنم",
    },
    "resistance.crab.explanation_when_yes": {
        "en": "carbapenem-resistant A. baumannii by carbapenem AST",
        "fa-IR": "آسینتوباکتر بومانی (A. baumannii) مقاوم به کارباپنم بر پایه AST کارباپنم",
    },
    "resistance.crpa.explanation_when_yes": {
        "en": "carbapenem-resistant P. aeruginosa by carbapenem AST",
        "fa-IR": "سودوموناس آئروژینوزا (P. aeruginosa) مقاوم به کارباپنم بر پایه AST کارباپنم",
    },
    "resistance.fluoroquinolone_resistant.explanation_when_yes": {
        "en": "fluoroquinolone non-susceptibility by fluoroquinolone AST",
        "fa-IR": "عدم حساسیت به فلوروکینولون بر پایه AST فلوروکینولون",
    },
    "resistance.mdr.explanation_when_yes": {
        "en": (
            "non-susceptible in {nonsusceptible_categories} ≥3 categories — "
            "multidrug-resistant per the framework"
        ),
        "fa-IR": (
            "عدم حساسیت در {nonsusceptible_categories} دسته (≥3) — MDR "
            "(مقاوم چنددارویی) طبق چارچوب مذکور"
        ),
    },
    "resistance.xdr.explanation_when_yes": {
        "en": (
            "non-susceptible in {nonsusceptible_categories}/{tested} tested "
            "categories; ≤2 ({susceptible_categories}) remain susceptible — "
            "extensively drug-resistant per the framework"
        ),
        "fa-IR": (
            "عدم حساسیت در {nonsusceptible_categories}/{tested} دسته "
            "آزمایش‌شده؛ ≤2 ({susceptible_categories}) دسته حساس باقی "
            "مانده — XDR (مقاوم فراگیر دارویی) طبق چارچوب مذکور"
        ),
    },
    "resistance.pdr.explanation_when_yes": {
        "en": (
            "non-susceptible in all {total}/{total} tested categories — "
            "pandrug-resistant per the acquired-resistance framework"
        ),
        "fa-IR": (
            "عدم حساسیت در همه {total}/{total} دسته آزمایش‌شده — PDR "
            "(مقاوم فراگیر) طبق چارچوب مقاومت اکتسابی"
        ),
    },
    # the honest PDR guard (part24 §2.4: PDR on incomplete coverage is
    # forbidden) — carried bilingual so the fa lane can state it too
    "resistance.pdr.insufficient_coverage": {
        "en": (
            "only {tested}/{total} antimicrobial categories tested — PDR is "
            "FORBIDDEN on incomplete coverage (part24 §2.4); complete the "
            "AST panel before any PDR ruling"
        ),
        "fa-IR": (
            "تنها {tested}/{total} دسته ضدمیکروبی آزمایش شده — PDR با "
            "پوشش ناقص ممنوع است (part24 §2.4)؛ پیش از هر حکم PDR پنل "
            "AST را کامل کنید"
        ),
    },
    # ---- MODULE_STATUS (pinned to amr/__init__.py) ----------------------
    "module_status.organism_taxonomy.state": {
        "en": "implemented",
        "fa-IR": "پیاده‌سازی‌شده",
    },
    "module_status.organism_taxonomy.scope": {
        "en": (
            "seed catalog + search + the part25 Phase-16 data-driven "
            "import lane (NCBI taxdump names/nodes + BacDive-style JSON, "
            "offline, license-recorded, BPPL-free by construction)"
        ),
        "fa-IR": (
            "کاتالوگ پایه (seed) + جست‌وجو + مسیر درون‌ریزی داده‌محور "
            "part25 فاز ۱۶ (نام‌ها/گره‌های taxdump مربوط به NCBI + JSON "
            "به سبک BacDive، آفلاین، همراه ثبت مجوز، ذاتاً بدون BPPL)"
        ),
    },
    "module_status.isolate_registry.state": {
        "en": "implemented",
        "fa-IR": "پیاده‌سازی‌شده",
    },
    "module_status.isolate_registry.scope": {
        "en": (
            "in-memory session registry + duplicate flagging + demo "
            "cohort; persistence lane queued"
        ),
        "fa-IR": (
            "ثبت‌نامه نشستی در حافظه + نشانه‌گذاری تکراری‌ها + کوهورت "
            "نمایشی؛ مسیر ماندگاری در نوبت"
        ),
    },
    "module_status.antibiotic_catalog.state": {
        "en": "implemented",
        "fa-IR": "پیاده‌سازی‌شده",
    },
    "module_status.antibiotic_catalog.scope": {
        "en": (
            "seed catalog with AWaRe provenance + the offline WHO AWaRe "
            "verification sync lane (aware_sync: owner-supplied CSV/TSV "
            "extract, version recorded, conflicts reported, seed immutable)"
        ),
        "fa-IR": (
            "کاتالوگ پایه (seed) همراه با اصالت AWaRe + مسیر همگام‌سازی "
            "راستی‌آزمایی AWaRe سازمان WHO به‌صورت آفلاین (aware_sync: "
            "عصاره CSV/TSV تأمین‌شده توسط مالک، با ثبت نسخه، گزارش "
            "تعارض‌ها، seed تغییرناپذیر)"
        ),
    },
    "module_status.ast_mic.state": {
        "en": "implemented",
        "fa-IR": "پیاده‌سازی‌شده",
    },
    "module_status.ast_mic.scope": {
        "en": "raw observation validation incl. censoring operators",
        "fa-IR": "اعتبارسنجی مشاهدات خام شامل عملگرهای سانسور",
    },
    "module_status.breakpoint_engine.state": {
        "en": "implemented (synthetic demo tables)",
        "fa-IR": "پیاده‌سازی‌شده (جدول‌های نمایشی ساختگی)",
    },
    "module_status.breakpoint_engine.scope": {
        "en": (
            "EUCAST/CLSI/FDA provider architecture with versioning and "
            "audit trails; tables ship SYNTHETIC DEMO rows only — licensed "
            "verified tables import via the owner-managed lane; "
            "known-answer suite against official tables is the acceptance "
            "gate before any clinical-validation claim"
        ),
        "fa-IR": (
            "معماری ارائه‌دهنده EUCAST/CLSI/FDA همراه با نسخه‌بندی و رد "
            "حسابرسی؛ جدول‌ها فقط ردیف‌های SYNTHETIC DEMO دارند — "
            "جدول‌های راستی‌آزمایی‌شده دارای مجوز از مسیر مدیریت‌شده "
            "مالک درون‌ریزی می‌شوند؛ مجموعه پاسخ‌شناخته‌شده در برابر "
            "جدول‌های رسمی، دروازه پذیرش پیش از هر ادعای اعتبارسنجی "
            "بالینی است"
        ),
    },
    "module_status.resistance_phenotype.state": {
        "en": "implemented",
        "fa-IR": "پیاده‌سازی‌شده",
    },
    "module_status.resistance_phenotype.scope": {
        "en": (
            "MRSA/VRE/ESBL/AmpC/CRE/CRAB/CRPA/FQ + MDR/XDR/PDR coverage; "
            "seed ruleset — expert review gate"
        ),
        "fa-IR": (
            "پوشش MRSA/VRE/ESBL/AmpC/CRE/CRAB/CRPA/FQ + MDR/XDR/PDR؛ "
            "قواعد پایه (seed) — دروازه بازبینی متخصص"
        ),
    },
    "module_status.amr_genomics.state": {
        "en": "implemented",
        "fa-IR": "پیاده‌سازی‌شده",
    },
    "module_status.amr_genomics.scope": {
        "en": (
            "AMRFinderPlus TSV + ResFinder JSON output adapters, "
            "NOT_ASSESSED gate, discordance report; the part26 Phase-12 "
            "validated assembly-upload lane (FASTA/FA/FNA + "
            "GenBank/GBK/GBFF: magic/alphabet/length/record-count "
            "validation, sha256 + immutable retention + parsed normalized "
            "representation, isolate-linked provenance, explicit duplicate "
            "flagging); FASTQ honestly refused (no validated "
            "read-processing pipeline — no fabricated support)"
        ),
        "fa-IR": (
            "مبدل‌های خروجی TSV مربوط به AMRFinderPlus + JSON مربوط به "
            "ResFinder، دروازه NOT_ASSESSED، گزارش ناهمخوانی؛ مسیر "
            "بارگذاری assembly راستی‌آزمایی‌شده part26 فاز ۱۲ (FASTA/FA/"
            "FNA + GenBank/GBK/GBFF: اعتبارسنجی magic/الفبا/طول/شمارش "
            "رکورد، sha256 + نگهداری تغییرناپذیر + بازنمایی تجزیه‌شده "
            "استاندارد، اصالت مرتبط با ایزوله، نشانه‌گذاری صریح "
            "تکراری‌ها)؛ FASTQ صادقانه رد می‌شود (هیچ خط پردازش خوانش "
            "راستی‌آزمایی‌شده‌ای نیست — هیچ پشتیبانی ساختگی‌ای ندارد)"
        ),
    },
    "module_status.epidemiology_antibiogram.state": {
        "en": "implemented",
        "fa-IR": "پیاده‌سازی‌شده",
    },
    "module_status.epidemiology_antibiogram.scope": {
        "en": (
            "first-isolate policy, Wilson CI, small-cell suppression, "
            "surveillance CSV import"
        ),
        "fa-IR": (
            "سیاست ایزوله اول، فاصله اطمینان Wilson، ممانعت سلول کوچک، "
            "درون‌ریزی CSV مراقبت"
        ),
    },
    "module_status.amr_machine_learning.state": {
        "en": "implemented (synthetic cohorts)",
        "fa-IR": "پیاده‌سازی‌شده (کوهاورت‌های ساختگی)",
    },
    "module_status.amr_machine_learning.scope": {
        "en": (
            "the leakage-controlled genotype→phenotype training lane: "
            "organism-gated, subject-grouped splits (repeat isolates never "
            "span sides), the external site-B held out of training, "
            "deterministic L2 logistic regression with documented "
            "hyperparameters; cohorts are clearly-labelled SYNTHETIC demo "
            "data — no clinical claim; the licensed-table known-answer "
            "suite remains the clinical-validation gate"
        ),
        "fa-IR": (
            "مسیر آموزش ژنوتیپ→فنوتیپ با کنترل نشت: شکست‌های "
            "دروازه‌گذاری‌شده با ارگانیسم و گروه‌بندی‌شده با موضوع "
            "(ایزوله‌های تکراری هرگز دو طرف را نمی‌پوشانند)، سایت خارجی "
            "B خارج از آموزش نگه داشته می‌شود، رگرسیون لجستیک L2 قطعی "
            "با ابرپارامترهای مستند؛ کوهاورت‌ها داده نمایشی SYNTHETIC "
            "با برچسب روشن‌اند — هیچ ادعای بالینی؛ مجموعه "
            "پاسخ‌شناخته‌شده جدول دارای مجوز همچنان دروازه "
            "اعتبارسنجی بالینی است"
        ),
    },
    "module_status.reports_export.state": {
        "en": "implemented (JSON/CSV + PDF)",
        "fa-IR": "پیاده‌سازی‌شده (JSON/CSV + PDF)",
    },
    "module_status.reports_export.scope": {
        "en": (
            "manifest + sha256 exports + the artifact-registered PDF "
            "report (report.py: cohort, methods, standards, citations, "
            "limitations and software version)"
        ),
        "fa-IR": (
            "برون‌بری‌های manifest + sha256 + گزارش PDF ثبت‌شده در "
            "مصنوعات (report.py: کوهورت، روش‌ها، استانداردها، "
            "استنادها، محدودیت‌ها و نسخه نرم‌افزار)"
        ),
    },
}


# ---------------------------------------------------------------------------
# The resolution helpers
# ---------------------------------------------------------------------------


def tr(key: str, locale: Locale) -> str:
    """Resolve one registry key into the locale's string.

    Unknown keys raise :class:`KeyError` (a missing translation is a
    bug to fix, never silently English) — the registry itself is
    verified complete-for-both-locales by tests/api/test_amr_i18n.py.
    """
    entry = LOCALE_STRINGS.get(key)
    if entry is None:
        raise KeyError(
            f"unknown pharmaml.amr i18n key {key!r} — the registry carries "
            f"{len(LOCALE_STRINGS)} keys"
        )
    value = entry.get(normalize_locale(locale))
    if value is None:  # pragma: no cover - the parity tests pin completeness
        raise KeyError(f"pharmaml.amr i18n key {key!r} has no {locale!r} entry")
    return value


def amr_locale_strings(locale: Locale) -> dict[str, str]:
    """The flat resolved dictionary for one locale (every key → string)."""
    resolved = normalize_locale(locale)
    return {key: entry[resolved] for key, entry in LOCALE_STRINGS.items()}


# ---------------------------------------------------------------------------
# Domain-specific accessors (the breakpoints / resistance translation
# functions the fa UI lane consumes)
# ---------------------------------------------------------------------------

#: The providers whose category labels the registry carries.
_BREAKPOINT_PROVIDERS: tuple[str, ...] = ("EUCAST", "CLSI", "FDA")

#: The resistance phenotypes whose explanation_when_yes templates the
#: registry carries (the eight single-phenotype rules + MDR/XDR/PDR).
_RESISTANCE_PHENOTYPES: tuple[tuple[str, str], ...] = (
    ("mrsa", "MRSA"),
    ("vre", "VRE"),
    ("esbl", "ESBL"),
    ("ampc", "AmpC"),
    ("cre", "CRE"),
    ("crab", "CRAB"),
    ("crpa", "CRPA"),
    ("fluoroquinolone_resistant", "fluoroquinolone-resistant"),
    ("mdr", "MDR"),
    ("xdr", "XDR"),
    ("pdr", "PDR"),
)

#: The MODULE_STATUS module names (the board amr/__init__.py declares;
#: the pin tests keep the two lists in lockstep).
_MODULE_STATUS_NAMES: tuple[str, ...] = (
    "organism_taxonomy",
    "isolate_registry",
    "antibiotic_catalog",
    "ast_mic",
    "breakpoint_engine",
    "resistance_phenotype",
    "amr_genomics",
    "epidemiology_antibiogram",
    "amr_machine_learning",
    "reports_export",
)


def breakpoint_category_labels(locale: Locale) -> dict[str, dict[str, str]]:
    """The provider category labels (S/I/R), localized.

    Mirrors :data:`pharmaml.amr.breakpoints.CATEGORY_LABELS` — for
    ``"en"`` byte-exact (the pin tests re-verify), for ``"fa-IR"`` the
    Persian rendering with EUCAST's *I* semantics preserved (increased
    exposure — never folded onto CLSI's Intermediate).
    """
    return {
        provider: {
            category: tr(f"breakpoints.label.{provider.lower()}.{category.lower()}", locale)
            for category in ("S", "I", "R")
        }
        for provider in _BREAKPOINT_PROVIDERS
    }


def resistance_explanations_when_yes(locale: Locale) -> dict[str, str]:
    """The ``explanation_when_yes`` templates, localized.

    Keyed by phenotype (``MRSA`` … ``fluoroquinolone-resistant``,
    ``MDR``/``XDR``/``PDR``); the canonical acronyms stay verbatim
    inside the Persian strings.
    """
    return {
        phenotype: tr(f"resistance.{slug}.explanation_when_yes", locale)
        for slug, phenotype in _RESISTANCE_PHENOTYPES
    }


def module_status_strings(locale: Locale) -> dict[str, dict[str, str]]:
    """The MODULE_STATUS board (state + scope), localized.

    For ``"en"`` byte-exact to :data:`pharmaml.amr.MODULE_STATUS`; for
    ``"fa-IR"`` the Persian rendering with the canonical tokens
    (AWaRe, WHO, EUCAST, CLSI, FDA, NCBI, SYNTHETIC …) preserved.
    """
    return {
        name: {
            "state": tr(f"module_status.{name}.state", locale),
            "scope": tr(f"module_status.{name}.scope", locale),
        }
        for name in _MODULE_STATUS_NAMES
    }
