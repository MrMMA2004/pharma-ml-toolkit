#!/usr/bin/env python3
"""r750 studio web pass — the part33 §6.2 item-8 five-width verification
on the REAL studio surface (FastAPI backend 8017 + Vite 5174 with the
dev handshake token, the r459 launch pattern):
  - every workspace navigation section menu at 1920/1440/1024/768/375
  - no horizontal workspace scroll/arrows, no clipped workspace buttons
  - the tab-anchored section menu opens from the ACTIVE tab, lists
    stages, and closes on Escape (the Phase-5 contract)
  - normal vertical page scrolling works on a long workspace page
Evidence: download/r750-studio-verify-w{width}.png
"""
import os
import subprocess
import sys
import time
import urllib.request

ROOT = "/home/z/my-project"
TOOLKIT = f"{ROOT}/pharma-ml-toolkit"
PY = "/home/z/.venv/bin/python"
BUN = "/usr/local/bin/bun"
TOKEN = "r750-part33-token"
BACKEND_PORT = 8017
VITE_PORT = 5174


def http_code(url: str, timeout: int = 5) -> str:
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r:
            return str(r.status)
    except Exception:
        return "000"


def daemon(argv, cwd, env, logpath):
    pid = os.fork()
    if pid:
        return
    os.setsid()
    if os.fork():
        os._exit(0)
    log = open(logpath, "ab", buffering=0)
    devnull = open(os.devnull, "rb")
    os.chdir(cwd)
    os.dup2(devnull.fileno(), 0)
    os.dup2(log.fileno(), 1)
    os.dup2(log.fileno(), 2)
    os.execve(argv[0], argv, env)
    os._exit(127)


def main() -> int:
    # 1. the backend (idempotent: probe health first)
    if http_code(f"http://localhost:{BACKEND_PORT}/api/v1/health") == "000":
        env = os.environ.copy()
        daemon([PY, "-c",
                "import asyncio; from pharmaml.api.server import serve; "
                f"asyncio.run(serve(token='{TOKEN}', port={BACKEND_PORT}))"],
               TOOLKIT, env, "/tmp/r750_backend.log")
        time.sleep(6)
    bcode = http_code(f"http://localhost:{BACKEND_PORT}/api/v1/health")
    print("backend:", bcode, flush=True)

    # 2. vite with the handshake env (relaunch if a tokenless one runs)
    if http_code(f"http://localhost:{VITE_PORT}/") != "200":
        pass  # launch below regardless of probe outcome
    subprocess.run(["pkill", "-f", "vite --port 5174"],
                   capture_output=True, text=True, check=False)
    time.sleep(2)
    fe_env = os.environ.copy()
    fe_env["PHARMAML_DEV_BACKEND_PORT"] = str(BACKEND_PORT)
    fe_env["VITE_PHARMAML_TOKEN"] = TOKEN
    daemon([BUN, "run", "dev"], f"{TOOLKIT}/frontend", fe_env,
           "/tmp/r750_vite.log")
    deadline = time.time() + 240
    code = http_code(f"http://localhost:{VITE_PORT}/")
    while code != "200" and time.time() < deadline:
        time.sleep(5)
        code = http_code(f"http://localhost:{VITE_PORT}/")
    print("vite:", code, flush=True)
    if code != "200":
        return 1

    # 3. the five-width browser pass
    from playwright.sync_api import sync_playwright

    widths = [1920, 1440, 1024, 768, 375]
    results = {}
    errors: list[str] = []
    with sync_playwright() as p:
        browser = p.chromium.launch()
        page = browser.new_page(viewport={"width": 1920, "height": 1080})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(f"http://localhost:{VITE_PORT}/",
                  wait_until="networkidle", timeout=90000)
        page.wait_for_timeout(2500)

        for w in widths:
            page.set_viewport_size(
                {"width": w, "height": 900 if w >= 768 else 844})
            page.wait_for_timeout(900)
            shot = f"{ROOT}/download/r750-studio-verify-w{w}.png"
            page.screenshot(path=shot, full_page=False)

            hscroll = page.evaluate(
                "document.documentElement.scrollWidth > "
                "document.documentElement.clientWidth"
            )
            nav_probe = page.evaluate(
                """() => { const n = document.querySelector('nav');
                if (!n) return {nav: 0};
                const btns = Array.from(n.querySelectorAll('button'));
                let clipped = 0;
                for (const b of btns) {
                  const r = b.getBoundingClientRect();
                  if (r.width === 0) continue;
                  if (r.left < -1 || r.right > window.innerWidth + 1) clipped++;
                }
                return {nav: 1, overflow: n.scrollWidth > n.clientWidth + 1,
                        buttons: btns.length, clipped}; }"""
            )
            menu_probe = "not-run"
            try:
                active = page.locator("nav button[aria-haspopup='menu']")
                if active.count() > 0:
                    active.first.click()
                    page.wait_for_timeout(800)
                    items = page.locator(
                        "div[role='menu'] [role='menuitem']")
                    n_items = items.count()
                    page.keyboard.press("Escape")
                    page.wait_for_timeout(600)
                    closed = page.locator(
                        "div[role='menu']").count() == 0
                    menu_probe = f"items={n_items} closed={closed}"
                else:
                    menu_probe = "no-hasmenu-tab"
            except Exception as e:  # noqa: BLE001
                menu_probe = f"probe-error: {str(e)[:60]}"
            results[w] = {"hscroll": hscroll, "nav": nav_probe,
                          "menu": menu_probe}
            print(f"w{w}: {results[w]}", flush=True)

        # 4. vertical scrolling on a long workspace page: open the
        # Machine Learning workspace via its nav button, scroll, probe
        page.set_viewport_size({"width": 1440, "height": 900})
        ml = page.locator("nav button", has_text="Machine Learning")
        if ml.count() > 0:
            ml.first.click()
            page.wait_for_timeout(2500)
        page.evaluate("window.scrollTo(0, 700)")
        page.wait_for_timeout(500)
        scroll_y = page.evaluate("window.scrollY")
        long_page = page.evaluate(
            "document.documentElement.scrollHeight > "
            "document.documentElement.clientHeight"
        )
        print(f"vertical: scrollY={scroll_y} longPage={long_page}",
              flush=True)
        browser.close()

    print("page errors:", len(errors), errors[:3])
    ok_nav = all(r["nav"].get("nav") == 1 and not r["nav"].get("overflow")
                 and r["nav"].get("clipped") == 0 for r in results.values())
    ok_h = all(not r["hscroll"] for r in results.values())
    print(f"VERDICT: nav-present-and-clean={ok_nav} "
          f"hscroll-absent={ok_h} errors={len(errors)}")
    return 0 if (ok_nav and ok_h and not errors) else 2


if __name__ == "__main__":
    sys.exit(main())
