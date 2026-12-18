#!/usr/bin/env python3
"""R457 web pass: one-shot same-call window (bun install -> wait 200 ->
capture desktop 1280 + mobile 390).  The reaper wipes node_modules on
a ~2-3 min cadence, so the whole pass rides one call.
Evidence: download/r457-web-verify.png + download/r457-web-verify-mobile.png
"""
import subprocess
import sys
import time
import urllib.request

ROOT = "/home/z/my-project"


def http_code(url: str, timeout: int = 5) -> str:
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r:
            return str(r.status)
    except urllib.error.HTTPError as e:
        return str(e.code)
    except Exception:
        return "000"


def main() -> int:
    # 1. the refill (idempotent, fast if present)
    subprocess.run(["bun", "install", "--silent"], cwd=ROOT,
                   capture_output=True, text=True, check=False)
    # 2. wait for the dev server to answer 200 (up to ~150s)
    deadline = time.time() + 150
    code = "000"
    while time.time() < deadline:
        code = http_code("http://localhost:3000/")
        if code == "200":
            break
        time.sleep(5)
    print("dev status:", code)
    if code != "200":
        return 1
    # 3. capture both viewports
    from playwright.sync_api import sync_playwright
    errors: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        for name, width, height in (
            ("desktop", 1280, 900), ("mobile", 390, 844),
        ):
            page = browser.new_page(
                viewport={"width": width, "height": height})
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto("http://localhost:3000/", wait_until="networkidle",
                      timeout=60000)
            page.wait_for_timeout(1500)
            path = (f"{ROOT}/download/r457-web-verify"
                    + ("-mobile" if name == "mobile" else "") + ".png")
            page.screenshot(path=path, full_page=True)
            # the horizontal-scroll + footer + rendered-pin checks
            # (the r457-measured pins the SSR HTML must carry: the
            # census files 2,308 (the API-matching walk the page paints
            # live / falls back to from SHIPPED_FILE_COUNT) / the lines
            # 704,734 / the component suite 1,195 -- the three numbers
            # the home page paints; the collection 10,146 rides the
            # docs carriers, not the page)
            hscroll = page.evaluate(
                "document.documentElement.scrollWidth > "
                "document.documentElement.clientWidth")
            footer = page.locator("footer").count()
            body = page.content()
            pins = {token: (token in body) for token in
                    ("2,308", "704,734", "1,195")}
            print(f"{name}: hScroll={hscroll} footers={footer} "
                  f"pins={pins} errors={len(errors)}")
            page.close()
        browser.close()
    print("page errors:", errors[:3])
    return 0


if __name__ == "__main__":
    sys.exit(main())
