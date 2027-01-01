#!/usr/bin/env python
"""part30 Phase 12 — the WCAG contrast audit over the Mineral token pairs.

Computes the WCAG 2.x contrast ratio for every fg/bg token pair the
globals.css :root and .dark blocks declare, both themes, and prints a
pass/fail table against AA (4.5:1 body text / 3:1 large text & UI
boundaries). Machine-checkable: exit 0 when every pair passes its
declared bar, 1 otherwise.
"""
from __future__ import annotations

# (foreground token, background token, min ratio, role)
LIGHT_PAIRS = [
    ("--foreground #14232c", "#14232c", "#f4f7f8", 4.5, "body text on page"),
    ("--card-foreground #14232c", "#14232c", "#ffffff", 4.5, "body text on card"),
    ("--muted-foreground #4d6572", "#4d6572", "#f4f7f8", 4.5, "secondary text on page"),
    ("--muted-foreground (card)", "#4d6572", "#ffffff", 4.5, "secondary text on card"),
    ("--primary #076f73 (as text)", "#076f73", "#ffffff", 4.5, "action text on card"),
    ("--primary-foreground on primary", "#f4f7f8", "#076f73", 4.5, "text on action fill"),
    ("--accent-foreground #06494e", "#06494e", "#e3f3f1", 4.5, "accent chip text"),
    ("--status-error #b33840", "#b33840", "#fcecee", 4.5, "error text on error bg"),
    ("--status-warning #805400", "#805400", "#fff4dc", 4.5, "warning text on bg"),
    ("--status-success #246c48", "#246c48", "#e8f4ec", 4.5, "success text on bg"),
    ("--status-info #2468a0", "#2468a0", "#e9f2fa", 4.5, "info text on bg"),
    ("--destructive #b33840 (text)", "#b33840", "#ffffff", 4.5, "destructive text on card"),
    ("--input #75909c boundary (card)", "#75909c", "#ffffff", 3.0, "input extent affordance on card"),
    ("--input #75909c boundary (page)", "#75909c", "#f4f7f8", 3.0, "input extent affordance on page"),
    ("--border #ccd8de (decorative)", "#ccd8de", "#ffffff", None, "decorative 1px rule (WCAG-exempt)"),
]
DARK_PAIRS = [
    ("--foreground #eaf0f2", "#eaf0f2", "#0d1b23", 4.5, "body text on page"),
    ("--card-foreground #eaf0f2", "#eaf0f2", "#14232c", 4.5, "body text on card"),
    ("--muted-foreground #a9bcc6", "#a9bcc6", "#0d1b23", 4.5, "secondary text on page"),
    ("--muted-foreground (card)", "#a9bcc6", "#14232c", 4.5, "secondary text on card"),
    ("--primary #79d9cf (as text)", "#79d9cf", "#14232c", 4.5, "action text on card"),
    ("--primary-foreground on primary", "#052a2e", "#79d9cf", 4.5, "text on action fill"),
    ("--accent-foreground #eaf0f2", "#eaf0f2", "#263a45", 4.5, "accent chip text"),
    ("--destructive #e56a71 (text)", "#e56a71", "#14232c", 4.5, "destructive text on card"),
    ("--input #5a8896 boundary (card)", "#5a8896", "#14232c", 3.0, "input extent affordance on card"),
    ("--input #5a8896 boundary (page)", "#5a8896", "#0d1b23", 3.0, "input extent affordance on page"),
    ("--border #263a45 (decorative)", "#263a45", "#0d1b23", None, "decorative 1px rule (WCAG-exempt)"),
]


def _channel(v: float) -> float:
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def luminance(hexstr: str) -> float:
    h = hexstr.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))
    lin = (_channel(c) for c in (r, g, b))
    rs, gs, bs = lin
    return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs


def ratio(fg: str, bg: str) -> float:
    lf, lb = luminance(fg), luminance(bg)
    lo, hi = min(lf, lb), max(lf, lb)
    return (hi + 0.05) / (lo + 0.05)


def main() -> int:
    failures = 0
    print(f"{'pair':<34} {'ratio':>7}  {'bar':>5}  verdict  role")
    for name, fg, bg, bar, role in LIGHT_PAIRS + DARK_PAIRS:
        r = ratio(fg, bg)
        if bar is None:
            ok = None  # decorative/exempt: reported, no bar applied
        else:
            ok = r >= bar
        if ok is False:
            failures += 1
        verdict = "n/a" if ok is None else ("PASS" if ok else "FAIL")
        print(f"{name:<34} {r:>7.2f}  {bar if bar is not None else '—'!s:>5}  {verdict:<7}  {role}")
    print(f"\n{len(LIGHT_PAIRS) + len(DARK_PAIRS)} pairs, {failures} failures")
    return 1 if failures else 0


if __name__ == "__main__":
    raise SystemExit(main())
