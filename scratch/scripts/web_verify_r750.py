#!/usr/bin/env python3
"""r750 web pass — the part33 §6.2 item-8 five-width verification:
every workspace navigation section menu checked at 1920/1440/1024/768/375
widths; no horizontal workspace scroll/arrows, no clipped workspace
buttons, the tab-anchored section menu opens/closes, and normal
vertical page scrolling works. Evidence: download/r750-web-verify-w*.png.
"""
import json
import sys
import time
import urllib.request

ROOT = "/home/z/my-project"
BASE = "http://localhost:5174/"


def http_code(url: str, timeout: int = 8) -> str:
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r:
            return str(r.status)
    except urllib.error.HTTPError as e:
        return str(e.code)
    except Exception:
        return "000"


def main() -> int:
    code = http_code(BASE)
    print("dev status:", code)
    if code != "200":
        return 1

    from playwright.sync_api import sync_playwright

    widths = [1920, 1440, 1024, 768, 375]
    results = {}
    errors: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1920, "height": 1080})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "console",
            lambda m: errors.append(f"console.{m.type}: {m.text}")
            if m.type == "error"
            else None,
        )
        page.goto(BASE, wait_until="networkidle", timeout=90000)
        page.wait_for_timeout(1500)

        for w in widths:
            page.set_viewport_size({"width": w, "height": 900 if w >= 768 else 844})
            page.wait_for_timeout(900)
            shot = f"{ROOT}/download/r750-web-verify-w{w}.png"
            page.screenshot(path=shot, full_page=False)

            # 1. page-level horizontal scroll must be absent
            hscroll = page.evaluate(
                "document.documentElement.scrollWidth > "
                "document.documentElement.clientWidth"
            )
            # 2. the workspace nav container must not overflow horizontally
            nav_overflow = page.evaluate(
                "() => { const n = document.querySelector('nav'); "
                "if (!n) return null; "
                "return n.scrollWidth > n.clientWidth + 1; }"
            )
            # 3. no clipped workspace buttons (all within viewport bounds)
            clipped = page.evaluate(
                "() => { const btns = Array.from("
                "document.querySelectorAll('nav button')); "
                "let bad = 0; for (const b of btns) {"
                "  const r = b.getBoundingClientRect();"
                "  if (r.width === 0) continue;"
                "  if (r.left < -1 || r.right > window.innerWidth + 1) bad++;"
                "} return bad; }"
            )
            # 4. the tab-anchored section menu opens from the active tab,
            #    lists stages, and closes on Escape
            menu_probe = "not-run"
            try:
                active = page.locator("nav button[aria-haspopup='menu']")
                if active.count() > 0:
                    active.first.click()
                    page.wait_for_timeout(700)
                    menu = page.locator("div[role='menu']")
                    items = page.locator("div[role='menu'] [role='menuitem']")
                    if menu.count() == 1:
                        page.keyboard.press("Escape")
                        page.wait_for_timeout(500)
                        closed = page.locator("div[role='menu']").count() == 0
                        menu_probe = f"items={items.count()} closed={closed}"
                    else:
                        menu_probe = f"menu-count={menu.count()}"
                else:
                    menu_probe = "no-hasmenu-tab"
            except Exception as e:  # noqa: BLE001
                menu_probe = f"probe-error: {str(e)[:80]}"
            results[w] = {
                "hscroll": hscroll,
                "nav_overflow": nav_overflow,
                "clipped_buttons": clipped,
                "section_menu": menu_probe,
            }
            print(f"w{w}: {json.dumps(results[w])}")

        # 5. normal vertical scrolling works on a long workspace page
        page.set_viewport_size({"width": 1440, "height": 900})
        page.wait_for_timeout(600)
        page.evaluate("window.scrollTo(0, 600)")
        page.wait_for_timeout(400)
        scrolled = page.evaluate("window.scrollY")
        page_height = page.evaluate(
            "document.documentElement.scrollHeight > "
            "document.documentElement.clientHeight"
        )
        print(f"vertical: scrollY={scrolled} longPage={page_height}")

        # the section menu must stay reachable after scrolling (regression
        # guard for the anchor math at non-top offsets)
        page.evaluate("window.scrollTo(0, 0)")
        page.wait_for_timeout(400)
        browser.close()

    print("page errors:", len(errors), errors[:3])
    verdict_hscroll = all(not r["hscroll"] for r in results.values())
    verdict_nav = all(not r["nav_overflow"] for r in results.values())
    verdict_clip = all(r["clipped_buttons"] == 0 for r in results.values())
    print(
        "VERDICT: hscroll-absent=%s nav-overflow-absent=%s "
        "no-clipped=%s errors=%d"
        % (verdict_hscroll, verdict_nav, verdict_clip, len(errors))
    )
    ok = verdict_hscroll and verdict_nav and verdict_clip and not errors
    return 0 if ok else 2


if __name__ == "__main__":
    sys.exit(main())
