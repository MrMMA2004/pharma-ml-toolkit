"""part25 Phase 11 items 64+65 — the design-system guards.

Item 64 (the tracked-SVG token audit): every DESIGNED SVG tracked in
the tree carries only Mineral token values; the program-output SVG is
exempt (evidence is never re-colored); the ABSENCE of a tracked
design-system reference is recorded, never guessed around.

Item 65 (Light/Dark/System + chart palette sync, colorblind-safe,
contrast, focus-visible): the token pairs the UI actually renders text
on must pass WCAG 2.1 AA (4.5:1 body text; 3:1 the UI-component
floor for the ring); the global focus-visible baseline and the
reduced-motion rule must exist; the chart palette must stay the
CVD-safe Okabe-Ito set in both themes + the .charts-cvd lane.

The r439 lane (part27 REQ-15, the exact-asset unblock): the canvas
extraction registry (canvasTokens.ts) and the CSS carrier
(globals.css) must agree exactly — the paired data palettes and the
semantic status roles drift in lockstep or the guard fails — and the
provenance pin inside the audit tool (the re-uploaded asset's byte
size + sha256) is itself guarded, so the identity can never drift
silently.
"""
from __future__ import annotations

import re
import subprocess
import sys
from pathlib import Path

TOOLKIT = Path(__file__).resolve().parents[1]
GLOBALS = TOOLKIT / "frontend" / "src" / "styles" / "globals.css"
CANVAS_TOKENS = (
    TOOLKIT / "frontend" / "src" / "services" / "design" / "canvasTokens.ts"
)
AUDIT_DOC = TOOLKIT / "docs" / "QA" / "TRACKED_SVG_TOKEN_AUDIT.md"
AUDIT_TOOL = TOOLKIT / "tools" / "audit_tracked_svgs.py"

DESIGNED_SVGS = (
    "frontend/public/brand-mark.svg",
    "frontend/public/favicon.svg",
    "docs/assets/github-hero.svg",
)


def _tokens() -> dict[str, dict[str, str]]:
    """scope -> {name: hex} parsed live from globals.css."""
    text = GLOBALS.read_text(encoding="utf-8")
    out: dict[str, dict[str, str]] = {}
    for scope, body in re.findall(r"(:root|\.dark|\.charts-cvd)\s*\{(.*?)\}", text, re.DOTALL):
        block = out.setdefault(scope, {})
        for name, value in re.findall(r"([\w-]+)\s*:\s*(#[0-9a-fA-F]{6})", body):
            block[name] = value.lower()
    return out


def _hex(color: str) -> str:
    return color.lstrip("#")


def _relative_luminance(hex_color: str) -> float:
    hex_color = _hex(hex_color)
    r, g, b = (int(hex_color[i : i + 2], 16) / 255 for i in (0, 2, 4))

    def channel(c: float) -> float:
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)


def _contrast(a: str, b: str) -> float:
    la, lb = _relative_luminance(a), _relative_luminance(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


# ---- item 65: the WCAG contrast floor ---------------------------------


def test_light_theme_text_pairs_pass_aa() -> None:
    t = _tokens()
    root = t[":root"]
    pairs = [
        (root["--foreground"], root["--background"]),
        (root["--foreground"], root["--card"]),
        (root["--muted-foreground"], root["--background"]),
        (root["--muted-foreground"], root["--card"]),
        (root["--primary-foreground"], root["--primary"]),
        (root["--accent-foreground"], root["--accent"]),
        (root["--destructive"], root["--card"]),
        (root["--destructive"], root["--background"]),
    ]
    worst = min(_contrast(a, b) for a, b in pairs)
    assert worst >= 4.5, f"a light-theme text pair fell below WCAG AA 4.5:1 (worst {worst:.2f}:1)"


def test_dark_theme_text_pairs_pass_aa() -> None:
    t = _tokens()
    dark = t[".dark"]
    pairs = [
        (dark["--foreground"], dark["--background"]),
        (dark["--foreground"], dark["--card"]),
        (dark["--muted-foreground"], dark["--background"]),
        (dark["--muted-foreground"], dark["--card"]),
        (dark["--muted-foreground"], dark["--muted"]),
        (dark["--primary-foreground"], dark["--primary"]),
        (dark["--accent-foreground"], dark["--accent"]),
        (dark["--destructive"], dark["--card"]),
        (dark["--destructive"], dark["--background"]),
        (dark["--destructive"], dark["--muted"]),
    ]
    worst = min(_contrast(a, b) for a, b in pairs)
    assert worst >= 4.5, f"a dark-theme text pair fell below WCAG AA 4.5:1 (worst {worst:.2f}:1)"


def test_focus_rings_pass_the_ui_component_floor() -> None:
    """The ring is a UI component indicator: 3:1 against its surface."""
    t = _tokens()
    assert _contrast(t[":root"]["--ring"], t[":root"]["--background"]) >= 3.0
    assert _contrast(t[".dark"]["--ring"], t[".dark"]["--background"]) >= 3.0


def test_the_global_focus_visible_baseline_exists() -> None:
    text = GLOBALS.read_text(encoding="utf-8")
    assert re.search(r"\*:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--ring\)", text), (
        "the global focus-visible baseline (item 65) must stay in globals.css"
    )


def test_the_reduced_motion_rule_exists() -> None:
    text = GLOBALS.read_text(encoding="utf-8")
    assert "prefers-reduced-motion: reduce" in text
    assert "animation-duration: 0.01ms" in text


def test_the_chart_palette_is_the_cvd_safe_okabe_ito_set_in_both_themes() -> None:
    """part26 R08 — the canvas's own paired data palettes (re-pinned).

    The design canvas's "Primitive palette" panel documents the
    chart/* family as SEVEN colors per surface with light/dark pairs
    (chart/blue #0072B2 + chart/blue-dark #69BDE8, ...). The part23
    five-color pin carried #5048A5 as chart-5 — the primitive panel
    proves that hex is 02/SPECTRAL's indigo swatch, not a data color;
    the light set's fifth data color is chart/yellow #E69F00. The
    dark theme carries its own brightened set, not a reuse.
    """
    t = _tokens()
    light = ("#0072b2", "#d55e00", "#009e73", "#cc79a7",
             "#e69f00", "#56b4e9", "#444444")
    dark = ("#69bde8", "#f49a6a", "#63d3ac", "#e4a6cf",
            "#f0cc68", "#56b4e9", "#e1e7eb")
    for i, color in enumerate(light, start=1):
        assert t[":root"][f"--chart-{i}"] == color, (
            f":root --chart-{i} drifted from the canvas light set"
        )
    for i, color in enumerate(dark, start=1):
        assert t[".dark"][f"--chart-{i}"] == color, (
            f".dark --chart-{i} drifted from the canvas dark set"
        )
    # the .charts-cvd lane stays the classic theme-independent five
    cvd = t[".charts-cvd"]
    assert cvd["--chart-1"] == "#0072b2" and cvd["--chart-2"] == "#e69f00"
    # part26 R08 — the semantic STATE colors are separated from data
    for scope in (":root", ".dark"):
        for role in ("error", "warning", "success", "info"):
            assert f"--status-{role}" in t[scope], (
                f"{scope} lost the --status-{role} token"
            )
            assert f"--status-{role}-bg" in t[scope], (
                f"{scope} lost the --status-{role}-bg token"
            )


# ---- item 64: the tracked-SVG token audit -----------------------------


def test_designed_svgs_carry_only_token_colors() -> None:
    tokens = {
        value for block in _tokens().values() for value in block.values()
    }
    hex_re = re.compile(r"#[0-9a-fA-F]{6}\b")
    for rel in DESIGNED_SVGS:
        text = (TOOLKIT / rel).read_text(encoding="utf-8", errors="replace")
        found = {c.lower() for c in hex_re.findall(text)}
        non_token = found - tokens
        assert not non_token, f"{rel} carries non-token colors: {sorted(non_token)}"


def test_the_brand_marks_are_the_primary_token() -> None:
    t = _tokens()
    for rel in ("frontend/public/brand-mark.svg", "frontend/public/favicon.svg"):
        text = (TOOLKIT / rel).read_text(encoding="utf-8")
        assert t[":root"]["--primary"] in text.lower(), f"{rel} lost the primary teal"


def test_the_program_output_svg_is_exempt_and_unmodified_by_policy() -> None:
    """The RDKit legend is a program output: its palette is exempt from
    the token mapping (re-coloring an evidence artifact would falsify
    it) — pinned by asserting the audit's own classification."""
    doc = AUDIT_DOC.read_text(encoding="utf-8")
    assert "download/pg152-morgan-bit-legend.svg (program-output)" in doc
    assert "exempt (program output" in doc


def test_the_absence_of_a_tracked_design_reference_is_recorded() -> None:
    """Item 64's honesty clause: the authoritative canvas is upload/-only;
    the audit RECORDS the absence instead of guessing a reference."""
    doc = AUDIT_DOC.read_text(encoding="utf-8")
    assert "NOT" in doc and "tracked in the GitHub tree" in doc


def test_the_audit_tool_runs_green_from_the_suite() -> None:
    result = subprocess.run(
        [sys.executable, str(AUDIT_TOOL)],
        capture_output=True,
        check=False,
        text=True,
        timeout=60,
        cwd=TOOLKIT,
    )
    assert result.returncode == 0, result.stdout + result.stderr


# ---- the r439 lane (part27 REQ-15): registry <-> carrier parity ----


def _canvas_data_palettes() -> dict[str, list[str]]:
    """The canvas registry's data palettes, parsed live from the TS."""
    text = CANVAS_TOKENS.read_text(encoding="utf-8")
    start = text.find("CANVAS_DATA_PALETTES")
    block = text[start : text.find("} as const", start)]
    out: dict[str, list[str]] = {}
    for surface in ("light", "dark"):
        m = re.search(surface + r": \[(.*?)\]", block, re.DOTALL)
        assert m is not None, f"CANVAS_DATA_PALETTES lost its {surface} set"
        out[surface] = [
            h.lower() for h in re.findall(r'"(#[0-9A-Fa-f]{6})"', m.group(1))
        ]
    return out


def test_canvas_data_palettes_match_the_css_carrier() -> None:
    """The extraction registry and globals.css must carry the SAME
    paired data palettes — the canvas's seven-color light set in :root
    and its own brightened dark set in .dark (data never borrows the
    action teal; the registry and the carrier drift in lockstep or
    this fails)."""
    palettes = _canvas_data_palettes()
    t = _tokens()
    for i, color in enumerate(palettes["light"], start=1):
        assert t[":root"][f"--chart-{i}"] == color, (
            f":root --chart-{i} drifted from canvasTokens' light set"
        )
    for i, color in enumerate(palettes["dark"], start=1):
        assert t[".dark"][f"--chart-{i}"] == color, (
            f".dark --chart-{i} drifted from canvasTokens' dark set"
        )


def _canvas_status_roles() -> dict[str, dict[str, dict[str, str]]]:
    """The canvas registry's semantic status roles, parsed live."""
    text = CANVAS_TOKENS.read_text(encoding="utf-8")
    start = text.find("CANVAS_STATUS_ROLES")
    block = text[start : text.find("];", start)]
    roles: dict[str, dict[str, dict[str, str]]] = {}
    for m in re.finditer(
        r'role: "(\w+)",\s*'
        r'light: \{ fg: "(#[0-9A-Fa-f]{6})", bg: "(#[0-9A-Fa-f]{6})" \},\s*'
        r'dark: \{ fg: "(#[0-9A-Fa-f]{6})", bg: "(#[0-9A-Fa-f]{6})" \}',
        block,
    ):
        role, lfg, lbg, dfg, dbg = m.groups()
        roles[role] = {
            "light": {"fg": lfg.lower(), "bg": lbg.lower()},
            "dark": {"fg": dfg.lower(), "bg": dbg.lower()},
        }
    return roles


def test_canvas_status_roles_match_the_css_carrier() -> None:
    """The four semantic state roles (error/warning/success/info) must
    agree between the extraction registry and the --status-* tokens in
    both themes — states stay separate from data and actions."""
    roles = _canvas_status_roles()
    assert set(roles) == {"error", "warning", "success", "info"}
    t = _tokens()
    for role, pair in roles.items():
        assert t[":root"][f"--status-{role}"] == pair["light"]["fg"], (
            f":root --status-{role} drifted from canvasTokens"
        )
        assert t[":root"][f"--status-{role}-bg"] == pair["light"]["bg"], (
            f":root --status-{role}-bg drifted from canvasTokens"
        )
        assert t[".dark"][f"--status-{role}"] == pair["dark"]["fg"], (
            f".dark --status-{role} drifted from canvasTokens"
        )
        assert t[".dark"][f"--status-{role}-bg"] == pair["dark"]["bg"], (
            f".dark --status-{role}-bg drifted from canvasTokens"
        )


# ---- r764: the design-system improvement guards -------------------------


def test_destructive_foreground_is_defined_and_passes_aa_in_both_themes() -> None:
    """r764 — the destructive fill needs its own readable text token.

    The old Button variant used `text-white`; white measures only 3.17:1
    on the dark --destructive (#E56A71) and fails WCAG AA. The token is
    pinned for both themes.
    """
    t = _tokens()
    assert "--destructive-foreground" in t[":root"]
    assert "--destructive-foreground" in t[".dark"]
    assert _contrast(t[":root"]["--destructive-foreground"], t[":root"]["--destructive"]) >= 4.5
    assert _contrast(t[".dark"]["--destructive-foreground"], t[".dark"]["--destructive"]) >= 4.5
    theme = GLOBALS.read_text(encoding="utf-8")
    assert "--color-destructive-foreground: var(--destructive-foreground);" in theme


def test_status_pairs_pass_aa_in_both_themes() -> None:
    """r764 — every semantic status foreground passes 4.5:1 on its soft bg."""
    t = _tokens()
    for scope in (":root", ".dark"):
        for role in ("error", "warning", "success", "info"):
            fg = t[scope][f"--status-{role}"]
            bg = t[scope][f"--status-{role}-bg"]
            assert _contrast(fg, bg) >= 4.5, (
                f"{scope} --status-{role} on --status-{role}-bg falls below WCAG AA"
            )


def test_the_elevation_tokens_exist_and_card_uses_the_card_shadow() -> None:
    """r764 — docs/DESIGN.md §5's two-level shadow ladder is real tokens."""
    css = GLOBALS.read_text(encoding="utf-8")
    assert "--shadow-card:" in css and "--shadow-elevated:" in css
    card = (TOOLKIT / "frontend" / "src" / "components" / "ui" / "card.tsx").read_text(
        encoding="utf-8"
    )
    assert "shadow-card" in card


def test_every_color_token_used_by_the_frontend_is_defined() -> None:
    """r764 — the MLPage DOEs referenced --color-destructive-foreground
    while globals.css never defined it, so the error text rendered in the
    inherited colour. This guard keeps any var(--color-*) reference from
    drifting out of the token sheet."""
    css = GLOBALS.read_text(encoding="utf-8")
    defined = set(re.findall(r"(--color-[a-z0-9-]+)\s*:", css))
    used: dict[str, set[str]] = {}
    for path in (TOOLKIT / "frontend" / "src").rglob("*"):
        if path.suffix not in (".ts", ".tsx", ".css") or "__tests__" in path.parts:
            continue
        for name in re.findall(r"var\((--color-[a-z0-9-]+)", path.read_text(encoding="utf-8")):
            used.setdefault(name, set()).add(str(path.relative_to(TOOLKIT)))
    missing = {name: sorted(files) for name, files in used.items() if name not in defined}
    assert not missing, f"undefined --color-* tokens used in the frontend: {missing}"


def test_status_components_use_status_tokens_not_raw_tailwind_palettes() -> None:
    """r764 — state surfaces and text use the semantic --status-* tokens
    (light/dark stay in lockstep with the canvas). Raw Tailwind palette
    utilities (text-red-600, bg-amber-50, dark:bg-red-950, ...) are not
    allowed in app components; tests may reference literal colours."""
    raw = re.compile(
        r"\b(?:text|bg|border|from|to|via|ring|outline|fill|stroke)-"
        r"(?:red|amber|emerald|teal|green|blue|gray|slate|zinc|neutral|orange|"
        r"yellow|purple|pink|rose|cyan|sky|indigo|violet|fuchsia|lime)-\d{2,3}\b"
    )
    offenders: list[str] = []
    for path in (TOOLKIT / "frontend" / "src").rglob("*.tsx"):
        if "__tests__" in path.parts:
            continue
        for lineno, line in enumerate(path.read_text(encoding="utf-8").splitlines(), 1):
            if raw.search(line):
                offenders.append(f"{path.relative_to(TOOLKIT)}:{lineno}")
    assert not offenders, f"raw Tailwind state palette classes: {offenders}"


def test_the_canvas_provenance_pin_is_guarded() -> None:
    """The r439 identity pin (the exact re-uploaded asset) lives inside
    the audit tool's source; this guard pins the pin — byte size and
    sha256 can never drift silently."""
    src = AUDIT_TOOL.read_text(encoding="utf-8")
    assert (
        "417bd670d3f86ada600a43e7cda97891e31e468da3307372607b714daeeddb4c" in src
    ), "the canvas asset sha256 pin drifted"
    assert "19_899_234" in src, "the canvas asset byte-size pin drifted"
