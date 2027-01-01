#!/usr/bin/env python3
"""R774 web pass: same-call window (dev server green -> capture desktop
1280 + mobile 390 + the pins/zip-size APIs). The reaper wipes in-project
node_modules, so the whole pass rides one call against the namespace-
mounted server boot."""
import json
import time
import urllib.request

ROOT = "/home/z/my-project"


def http_code(url: str, timeout: int = 8) -> str:
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r:
            return str(r.status)
    except urllib.error.HTTPError as e:
        return str(e.code)
    except Exception:
        return "000"


def get_json(url: str, timeout: int = 20):
    with urllib.request.urlopen(url, timeout=timeout) as r:
        return json.loads(r.read())


def main() -> int:
    deadline = time.time() + 240
    code = "000"
    while time.time() < deadline:
        code = http_code("http://localhost:3000/api/health")
        if code == "200":
            break
        time.sleep(4)
    if code != "200":
        print("WEB-VERIFY-FAIL: /api/health never reached 200")
        return 1
    print("health: 200")
    root = http_code("http://localhost:3000/", timeout=60)
    print("root:", root)
    try:
        z = get_json("http://localhost:3000/api/toolkit/zip-size")
        print("zip-size:", json.dumps(z)[:200])
    except Exception as e:
        print("zip-size: ERR", type(e).__name__)
    try:
        t = get_json("http://localhost:3000/api/toolkit/tree")
        print("tree keys:", sorted(t.keys())[:8] if isinstance(t, dict) else type(t).__name__)
    except Exception as e:
        print("tree: ERR", type(e).__name__)

    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1280, "height": 900})
        errors = []
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
        page.goto("http://localhost:3000/", wait_until="networkidle", timeout=90000)
        page.wait_for_timeout(1500)
        page.screenshot(path=f"{ROOT}/download/r774-web-verify.png", full_page=False)
        version = page.locator("text=/1\\.2\\.\\d+/").first.inner_text(timeout=8000)
        print("painted version:", version[:24])
        mobile = browser.new_page(viewport={"width": 390, "height": 844})
        mobile.goto("http://localhost:3000/", wait_until="networkidle", timeout=90000)
        mobile.wait_for_timeout(1200)
        mobile.screenshot(path=f"{ROOT}/download/r774-web-verify-mobile.png", full_page=False)
        browser.close()
        print("console errors:", len(errors))
        for e in errors[:3]:
            print("  err:", e[:120])
    print("WEB-VERIFY-DONE")
    return 0 if root == "200" else 1


if __name__ == "__main__":
    raise SystemExit(main())
