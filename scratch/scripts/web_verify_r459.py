#!/usr/bin/env python3
"""R459 web pass (the exit-gate verification round's LIVE leg): launch
the real workflow app (FastAPI backend 8017 + Vite 5174, the r323
double-fork pattern) in ONE same-call window, then verify at desktop
1280 + mobile 390 that:
  - the Phase-5 five-line introduction RENDERS on a workflow Overview
    (the r459 exit-gate catch — since r442 it existed only in the
    registry/search index, never rendered): checked on Introduction,
    PK/PD, and Visualization (three shell migrations across the arc);
  - the boundary notice still rides every stage;
  - the stage rail renders;
  - hScroll=false, footer present, zero page errors.
Evidence: download/r459-web-verify.png + download/r459-web-verify-mobile.png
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
TOKEN = "r459-exitgate-token"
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
    # 1. the node_modules refill (the reaper's eat cadence)
    subprocess.run(["bash", f"{ROOT}/scratch/shell/nm_restore.sh"],
                   capture_output=True, text=True, check=False)

    # 2. launch backend + vite (idempotent-ish: probe first — any
    # HTTP answer (200/401) means the backend is already serving)
    if http_code(f"http://localhost:{BACKEND_PORT}/api/v1/health") == "000":
        env = os.environ.copy()
        daemon([PY, "-c",
                "import asyncio; from pharmaml.api.server import serve; "
                f"asyncio.run(serve(token='{TOKEN}', port={BACKEND_PORT}))"],
               TOOLKIT, env, "/tmp/r459_backend.log")
    time.sleep(6)
    # 2b. the vite launch with the reaper-retry loop (the eat cadence
    # can strike between the restore and the boot — retry the whole
    # refill+launch window up to three times)
    deadline = time.time() + 240
    code = http_code(f"http://localhost:{VITE_PORT}/")
    attempts = 0
    while code != "200" and attempts < 3:
        attempts += 1
        subprocess.run(["bash", f"{ROOT}/scratch/shell/nm_restore.sh"],
                       capture_output=True, text=True, check=False)
        fe_env = os.environ.copy()
        fe_env["PHARMAML_DEV_BACKEND_PORT"] = str(BACKEND_PORT)
        fe_env["VITE_PHARMAML_TOKEN"] = TOKEN
        daemon([BUN, "run", "dev"], f"{TOOLKIT}/frontend", fe_env,
               "/tmp/r459_vite.log")
        time.sleep(45)
        code = http_code(f"http://localhost:{VITE_PORT}/")
        while code != "200" and time.time() < deadline:
            time.sleep(5)
            code = http_code(f"http://localhost:{VITE_PORT}/")
    print("vite status:", code, flush=True)
    if code != "200":
        return 1

    # 3. the browser pass (the full chromium build — the headless-shell
    # download is gateway-blocked in this sandbox, the executable_path
    # override launches the installed full build directly)
    from playwright.sync_api import sync_playwright
    import glob

    chrome_bin = glob.glob(
        "/home/z/.cache/ms-playwright/chromium-1200/chrome-linux64/chrome")[0]

    errors: list[str] = []
    intro_pins = {
        "Introduction": "PharmaML Studio is an offline pharmaceutical-research workbench",
        "PK/PD": "PK/PD turns concentration-time data into quantified pharmacology",
        "Visualization": "Visualization is the comparison workspace",
    }
    # the per-workflow boundary + rail pins (checked right after each
    # nav switch, so the scoping matches the workspace visited)
    boundary_rail = {
        "Introduction": ("research tools, not clinical", "The Ten Workspaces"),
        "PK/PD": ("Research pharmacometrics", "Fit/Simulate"),
        "Visualization": ("only as aligned as its sources", "Choose Visualization"),
    }

    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True, executable_path=chrome_bin)
        for name, width, height in (
            ("desktop", 1280, 900), ("mobile", 390, 844),
        ):
            page = browser.new_page(viewport={"width": width, "height": height})
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.goto(f"http://localhost:{VITE_PORT}/",
                      wait_until="networkidle", timeout=60000)
            page.wait_for_timeout(2000)  # the StartupGate handshake
            # verify the three workspaces' introductions render on Overview
            pins_ok = {}
            checks_ok = {}
            for nav_label, intro_pin in intro_pins.items():
                if name == "mobile" and nav_label != "PK/PD":
                    continue  # one deep pin at mobile is enough
                page.get_by_role("button", name=nav_label, exact=True).first.click()
                page.wait_for_timeout(700)
                body = page.content()
                pins_ok[nav_label] = intro_pin in body
                boundary_text, rail_text = boundary_rail[nav_label]
                checks_ok[nav_label] = (boundary_text in body, rail_text in body)
            hscroll = page.evaluate(
                "document.documentElement.scrollWidth > "
                "document.documentElement.clientWidth")
            footer = page.locator("footer").count()
            print(f"{name}: hScroll={hscroll} footers={footer} "
                  f"introPins={pins_ok} boundaryRail={checks_ok} "
                  f"errors={len(errors)}", flush=True)
            path = (f"{ROOT}/download/r459-web-verify"
                    + ("-mobile" if name == "mobile" else "") + ".png")
            page.screenshot(path=path, full_page=True)
            page.close()
        browser.close()
    print("page errors:", errors[:3], flush=True)
    return 0 if not errors else 1


if __name__ == "__main__":
    sys.exit(main())
