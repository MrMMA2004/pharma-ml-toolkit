#!/usr/bin/env python3
"""R456 web pass follow-up: the first mobile capture raced a server
hiccup (4 KB blank png, 0.16% non-white) -- re-capture mobile 390 only
in a same-call healthy window, with a non-blank guard."""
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
    subprocess.run(["bun", "install", "--silent"], cwd=ROOT,
                   capture_output=True, text=True, check=False)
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
    from playwright.sync_api import sync_playwright
    from PIL import Image
    import numpy as np
    errors: list[str] = []
    path = f"{ROOT}/download/r456-web-verify-mobile.png"
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 390, "height": 844})
        page.on("pageerror", lambda e: errors.append(str(e)))
        for attempt in range(3):
            page.goto("http://localhost:3000/", wait_until="networkidle",
                      timeout=60000)
            page.wait_for_timeout(2000)
            page.screenshot(path=path, full_page=True)
            img = np.array(Image.open(path).convert("L"))
            nonwhite = float((img < 245).mean() * 100)
            hscroll = page.evaluate(
                "document.documentElement.scrollWidth > "
                "document.documentElement.clientWidth")
            footer = page.locator("footer").count()
            print(f"attempt {attempt + 1}: dims={img.shape} "
                  f"nonwhite%={nonwhite:.2f} hScroll={hscroll} "
                  f"footers={footer} errors={len(errors)}")
            if nonwhite > 3.0:
                browser.close()
                print("MOBILE CAPTURE ACCEPTED")
                return 0
            page.wait_for_timeout(3000)
        browser.close()
    print("mobile capture still blank after 3 attempts")
    return 1


if __name__ == "__main__":
    sys.exit(main())
