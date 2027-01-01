#!/usr/bin/env python3
"""Round 393 browser self-verification: the v1.2.264 banner + the
trued pins + zero console errors, desktop + mobile evidence shots."""
from __future__ import annotations

import json
from pathlib import Path

from playwright.sync_api import sync_playwright

BASE = "http://localhost:3000"
OUT = Path("/home/z/my-project/download")


def main() -> int:
    errors: list[str] = []
    verdict: dict[str, object] = {}
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        page = browser.new_page(viewport={"width": 1440, "height": 1000})
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(BASE, wait_until="networkidle", timeout=90000)
        body = page.inner_text("body")
        verdict["banner_1_2_264"] = "1.2.264" in body
        verdict["pins_files_2024"] = ("2,024" in body) or ("2024" in body)
        verdict["pins_lines_635136"] = ("635,136" in body) or ("635136" in body)
        verdict["pins_tests_8868"] = ("8,868" in body) or ("8868" in body)
        verdict["pins_vitest_662"] = ("662" in body)
        page.screenshot(path=str(OUT / "web-r393-verify-desktop.png"))
        mob = browser.new_page(viewport={"width": 390, "height": 844})
        mob.goto(BASE, wait_until="networkidle", timeout=90000)
        mob.screenshot(path=str(OUT / "web-r393-verify-mobile.png"))
        browser.close()
    verdict["console_errors"] = len(errors)
    verdict["error_samples"] = errors[:3]
    print(json.dumps(verdict, indent=2))
    for f in ("web-r393-verify-desktop.png", "web-r393-verify-mobile.png"):
        p = OUT / f
        print(f, p.stat().st_size, "B")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
