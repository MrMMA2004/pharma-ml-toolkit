import type { Dictionary } from "@/services/i18n/en";

/**
 * part27 Phase 6 (flight 1 — the locale foundation) — the PERSIAN
 * dictionary (fa-IR).
 *
 * Typing: `Dictionary` (the widened shape of the English source of
 * truth) — the compiler rejects any missing key, any extra key, any
 * non-string leaf. The runtime parity suite re-proves the same
 * invariant plus no-empty-string, so a lazy translation can never
 * ship silently.
 *
 * Translation rules (part27 §6):
 *  - Persian typography: ZWNJ (نیم‌فاصله) for correct affix spacing,
 *    Persian punctuation (، ؛ « ») in prose, Persian digits in purely
 *    Persian counts — and Latin digits where the token is a technical
 *    value (1 / -1 / 250 in the execution hints) so the numeric
 *    contract reads unambiguously in both directions.
 *  - Canonical Latin scientific tokens (PK/PD, AMR, AST/MIC,
 *    MDR/XDR/PDR, GNN/MPNN, D-MPNN, CNN, GAN, SELFIES, ADMET, DTI,
 *    n_jobs, PNG, SVG, SMILES) keep their exact Latin spelling inside
 *    the Persian prose — mixed-script is the honest representation of
 *    a mixed Latin/scientific surface (part27 §6: "correct mixed
 *    Latin/SMILES/chemical notation").
 *  - Machine-readable values (the settings storage key, version
 *    carriers, memory-source names) are never translated.
 */

export const fa: Dictionary = {
  nav: {
    ariaLabel: "فضاهای کاری",
  },
  workspaces: {
    introduction: {
      label: "معرفی",
      summary:
        "معرفیِ PharmaML Studio، حوزه‌های علمیِ پوشش‌داده‌شده و معماریِ برون‌خط با پس‌زمینهٔ محلی.",
    },
    datasets: {
      label: "مجموعه‌داده‌ها",
      summary:
        "درون‌ریزی ← بررسی ← اعتبارسنجی ← پاک‌سازی/استانداردسازی/انتخاب ستون‌ها ← تولیدِ توصیف‌گر/اثرانگشت ← تقسیم/ممیزیِ نشت ← تجسم ← برون‌ریزی.",
    },
    "machine-learning": {
      label: "یادگیری ماشین",
      summary:
        "انتخاب مجموعه‌داده ← هدف و ویژگی‌ها ← پیش‌پردازش ← پیکربندیِ تقسیم/اعتبارسنجیِ متقاطع ← انتخاب الگوریتم ← پیکربندیِ ابرپارامترها ← آموزش ← ارزیابی ← مقایسه ← دامنهٔ کاربرد ← تفسیرپذیری و عدم‌قطعیت ← برون‌ریزی — همراه با مسیرهای مدل‌سازیِ تخصصی (ADMET، DTI، بازکاربردِ دارو، پاسخِ دارو، داروژنومیک، چندهدفه، سازندهٔ جریان‌کار، نیمه‌نظارتی، چندپاسخی، طراحیِ آزمایش) و ضمایمِ کاتالوگ.",
    },
    "deep-learning": {
      label: "یادگیری عمیق",
      summary:
        "انتخاب مجموعه‌داده ← اعتبارسنجی ← پیش‌پردازش ← انتخاب معماری ← پیکربندی مدل ← پیکربندی آموزش ← آموزش ← پایش ← ارزیابی ← تجسم ← ذخیرهٔ نقطه‌بازگشت / برون‌ریزی — همراه با ضمایمِ بازنمایی (GNN/MPNN، D-MPNN، CNNِ دنباله‌ای، خودرمزگذارِ جدولی).",
    },
    "generative-ai": {
      label: "هوش مصنوعی مولد",
      summary:
        "انتخاب روشِ تولید ← تعریفِ مولکول‌های آغازین ← پیکربندیِ قیدها/هدف‌ها ← تولید ← اعتبارسنجی ← محاسبهٔ خواص ← پالایش ← رتبه‌بندی ← تجسم ← برون‌ریزی — همراه با ضمایمِ مولد (استحکامِ SELFIES، مسیرهای GAN و نفوذ در فضای ویژگی).",
    },
    "molecular-docking": {
      label: "اتصال مولکولی",
      summary:
        "انتخاب لیگاندها ← آماده‌سازیِ لیگاندها ← آماده‌سازیِ گیرنده ← تعریفِ محلِ اتصال/شبکه ← پیکربندیِ موتور ← اجرای اتصال ← بررسیِ ژست‌ها ← تحلیلِ برهم‌کنش‌ها ← تجسم ← برون‌ریزی.",
    },
    pkpd: {
      label: "PK/PD",
      summary:
        "درون‌ریزیِ داده ← بررسی ← مدل‌سازی ← پارامترها ← برازش/شبیه‌سازی ← عیب‌یابی ← مواجهه/پاسخ ← برون‌ریزی.",
    },
    "molecular-dynamics": {
      label: "پویایی‌شناسی مولکولی",
      summary:
        "بارگذاریِ توپولوژی/مسیر ← اعتبارسنجی ← انتخاب تحلیل ← اجرای تحلیلِ برگزیده ← بررسی ← تجسم ← برون‌ریزی. تحلیلِ مسیر، متمایز از شبیه‌سازی.",
    },
    "bacteriology-amr": {
      label: "باکتری‌شناسی و AMR",
      summary:
        "اندامگان‌ها ← جداسازی‌ها ← آنتی‌بیوتیک‌ها ← AST/MIC ← تفسیرِ نقطهٔ شکست ← مقاومت (MDR/XDR/PDR) ← ژنومیک ← اپیدمیولوژی ← یادگیری ماشین ← گزارش‌ها.",
    },
    visualization: {
      label: "تجسم داده‌ها",
      summary:
        "انتخاب مجموعه‌داده/نتیجهٔ تحلیل ← انتخاب تجسم ← متغیرها ← تولید ← بررسی ← مقایسه ← برون‌ریزی.",
    },
  },
  settings: {
    button: "تنظیمات",
    dialog: "تنظیماتِ برنامه",
    language: {
      title: "زبان",
      legend: "زبانِ رابط کاربری",
      english: "English",
      persian: "فارسی",
      note: "فارسی، رابط را راست‌به‌چپ می‌کند؛ شناسه‌های علمی (SMILES، یکاها، نام فایل‌ها) ماشینی و دست‌نخورده می‌مانند.",
    },
    appearance: {
      title: "ظاهر",
      theme: "پوسته",
      light: "روشن",
      dark: "تاریک",
      system: "سیستم",
      density: "تراکم",
      comfortable: "راحت",
      compact: "فشرده",
    },
    charts: {
      title: "نمودارها",
      paletteLegend: "پالتِ نمودار (دو مجموعهٔ مستندِ بومِ طراحی)",
      canvas: "جفتِ بوم (۷ · روشن/تاریک)",
      okabe: "اُکابه-ایتوی کلاسیک (۵ · ثابت)",
      paletteNote:
        "مجموعهٔ بوم از پوسته پیروی می‌کند (پالتِ جداگانهٔ روشن‌تر برای حالتِ تاریک)؛ مجموعهٔ کلاسیک همان پنج رنگ را بر هر دو سطح نگه می‌دارد. رنگ‌های داده هرگز از فیروزه‌ایِ عملیات قرض نمی‌گیرند.",
      exportLegend: "قالبِ پیش‌فرضِ برون‌ریزیِ نمودار",
      png: "PNG",
      svg: "SVG",
    },
    execution: {
      title: "پیش‌فرض‌های اجرای علمی",
      presetLegend: "پریستِ منابع (جدولِ خودِ موتور)",
      recommendsLow: "تصویرِ لحظه‌ای، پریستِ کم‌حافظه را توصیه می‌کند",
      recommendsBalanced: "تصویرِ لحظه‌ای کم‌بودِ حافظه را نشان نمی‌دهد — متوازن می‌ماند",
      memoryVia: " (حافظه: {0})",
      memoryUnknown: " (حافظه نامشخص — هرگز سیگنالِ کم‌حافظه تلقی نمی‌شود)",
      presetHint: ". انتخابِ هر پریست، n_jobs را برای همهٔ فضاهای کاری پیش‌پُر می‌کند.",
      presetsUnreachable: "مسیرِ پریست‌ها در دسترس نیست",
      standsAlone: " — فیلدِ n_jobs مستقل می‌ماند.",
      parallelism: "موازی‌سازیِ پیش‌فرض (n_jobs)",
      parallelismHint:
        "1 محافظه‌کارانه است؛ -1 همهٔ هسته‌ها را به‌کار می‌گیرد (مهارِ آگاه از حافظه، خودکار می‌ماند و مشورتی گزارش می‌شود).",
    },
    notifications: {
      title: "اعلان‌ها",
      jobToasts: "اعلانِ پایانِ کارها",
    },
    monitor: {
      title: "پایشِ منابع",
      interval: "بازهٔ به‌روزرسانیِ پایش (میلی‌ثانیه)",
      showOnLaunch: "نمایش در آغاز",
      hint: "توسط پایشِ شناورِ فازِ هشتم مصرف می‌شود هنگامی که آن مسیر عرضه شود (شمارهٔ ۵ نقشهٔ راه)؛ اینجا ذخیره می‌شود تا انتخاب، آن روز را نیز پاس دهد.",
    },
    diagnostics: {
      title: "عیب‌یابی",
      appVersion: "نسخهٔ برنامه",
      backendVersion: "نسخهٔ پس‌زمینه",
      backendNotConnected: "هنوز متصل نیست",
      settingsStorage: "محلِ ذخیرهٔ تنظیمات",
      settingsStorageValue: "browser local storage (pharmaml.studio.settings.v1)",
      dataLocation: "محلِ داده‌ها و حافظهٔ نهان",
      dataLocationValue:
        "مدیریت‌شده توسط پس‌زمینه (ثبتِ مصنوعات و مخزنِ مجموعه‌داده)؛ این برنامه جز تنظیمات، هیچ فایلِ محلیِ دیگری نمی‌سازد",
      privacy: "حریم خصوصی و امنیت",
      privacyValue:
        "برنامهٔ برون‌خط: بدون تله‌متری و بدون فراخوانیِ شبکهٔ بیرونی؛ پس‌زمینه به‌صورتِ محلی با تأییدِ نشست اجرا می‌شود.",
    },
    reset: "بازنشانی همهٔ تنظیمات به پیش‌فرض‌ها",
    wholeNumber: "مقدار باید عددیِ صحیح باشد",
  },
  shell: {
    backToTop: "بازگشت به بالا",
    workflowTitle: "جریان‌کارِ ترتیبی",
    workflowDescription:
      "جریان‌کارِ §11 که این فضا پیاده می‌کند، متصل به API واقعیِ پس‌زمینه در ردیفِ کارزارِ خود:",
  },
};
