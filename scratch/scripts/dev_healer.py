#!/usr/bin/env python3
"""dev_healer -- the self-healing loop for the sandbox dev server (r447 post-close).

The decoded janitor class (recorded 2026-12-08, r447 post-close investigation):
an external host-level reaper deletes .next/dev/server/app/page/ build state on
a several-minute cadence (~4-8 min observed) even with a single dev stack; the
next-server PROCESS stays alive but the listener dies (curl 000, not 500), so
file-restore is useless -- the only reliable recovery is a full daemon cycle:
stop (belt-and-braces, killing strays the PID-file stop can miss), wipe .next,
restart, wait for the cold rebuild to reach 200.

Also defeats the double-stack memory class: two concurrent dev stacks on the
3.9 Gi box force host OOM/janitor activity. The heal cycle verifies stacks==0
before starting, so it can never stack duplicates.

Usage:
    python3 scratch/scripts/dev_healer.py start    # double-fork daemon (reparents to PID 1)
    python3 scratch/scripts/dev_healer.py stop
    python3 scratch/scripts/dev_healer.py status

State: /tmp/dev_healer_state.txt  (heals count, last heal time, last probe)
Log:   scratch/dev_healer.log
"""
import http.client
import os
import subprocess
import sys
import time

ROOT = "/home/z/my-project"
STATE = "/tmp/dev_healer_state.txt"
LOG = os.path.join(ROOT, "scratch", "logs", "dev_healer.log")
PIDFILE = "/tmp/dev_healer.pid"
DAEMON = os.path.join(ROOT, "scratch", "scripts", "dev_daemon.py")
PY = "/home/z/.venv/bin/python"

PROBE_EVERY = 10          # seconds between health probes
HEAL_WAIT_200 = 150       # max seconds to wait for the cold rebuild to 200
SETTLE = 3                # seconds between stop and start


def log(msg):
    line = time.strftime("[%Y-%m-%d %H:%M:%S]") + " " + msg
    try:
        with open(LOG, "a") as f:
            f.write(line + "\n")
    except OSError:
        pass


def write_state(**kw):
    fields = {
        "pid": os.getpid(),
        "heals": kw.get("heals", 0),
        "last_heal": kw.get("last_heal", "-"),
        "last_probe": kw.get("last_probe", "-"),
        "last_code": kw.get("last_code", "-"),
    }
    try:
        with open(STATE, "w") as f:
            for k, v in fields.items():
                f.write(f"{k}={v}\n")
    except OSError:
        pass


def probe():
    """Return the HTTP status code of / (int), or 0 on connection failure."""
    try:
        conn = http.client.HTTPConnection("127.0.0.1", 3000, timeout=5)
        conn.request("GET", "/")
        r = conn.getresponse()
        code = r.status
        r.read()
        conn.close()
        return code
    except Exception:
        return 0


def stack_count():
    try:
        out = subprocess.run(
            ["ps", "aux"], capture_output=True, text=True, timeout=10
        ).stdout
        return sum(1 for l in out.splitlines() if "next-server" in l and "grep" not in l)
    except Exception:
        return -1


def full_stop():
    """dev_daemon stop + belt-and-braces stray kill; returns stacks remaining."""
    try:
        subprocess.run([PY, DAEMON, "stop"], capture_output=True, timeout=30)
    except Exception:
        pass
    for pat in ("next dev -p 3000", "next-server"):
        try:
            subprocess.run(["pkill", "-f", pat], capture_output=True, timeout=15)
        except Exception:
            pass
    time.sleep(SETTLE)
    return stack_count()


def full_start():
    try:
        subprocess.run([PY, DAEMON, "start"], capture_output=True, timeout=30)
        return True
    except Exception:
        return False


def heal(heals):
    """One full recovery cycle. Returns (heals_now, recovered_bool)."""
    manifest = os.path.join(
        ROOT, ".next/dev/server/app/page/build-manifest.json"
    )
    had_manifest = os.path.exists(manifest)
    log(f"HEAL start: probe failed; manifest={'ok' if had_manifest else 'GONE'}; stacks={stack_count()}")
    remaining = full_stop()
    if remaining not in (0, -1):
        log(f"HEAL: stop left {remaining} stack(s); extra kill pass")
        for pat in ("next dev -p 3000", "next-server", "tee dev.log"):
            subprocess.run(["pkill", "-f", pat], capture_output=True, timeout=15)
        time.sleep(SETTLE)
    subprocess.run(["rm", "-rf", os.path.join(ROOT, ".next")], timeout=60)
    # r455 (2026-12-09): the host-level reaper now ALSO wipes node_modules
    # (top-level dirs + .bin vanish within ~1-3 min of a big write; dev.log
    # shows repeated "next: command not found"). Without a refill every heal
    # cycle dies at daemon start, so bun install (cache-warm, ~15s) first.
    next_bin = os.path.join(ROOT, "node_modules", ".bin", "next")
    if not os.path.exists(next_bin):
        log("HEAL: node_modules/.bin/next missing; bun install refilling")
        try:
            refill = subprocess.run(
                ["bun", "install"], cwd=ROOT, capture_output=True,
                text=True, timeout=180,
            )
            tail = (refill.stdout or "").strip().splitlines()
            log(f"HEAL: bun install rc={refill.returncode} "
                f"{tail[-1] if tail else '(no output)'}; "
                f"next_bin={'ok' if os.path.exists(next_bin) else 'STILL MISSING'}")
        except Exception as exc:
            log(f"HEAL: bun install failed: {exc!r}")
    ok = full_start()
    if not ok:
        log("HEAL: daemon start FAILED; retry next cycle")
        return heals, False
    deadline = time.time() + HEAL_WAIT_200
    while time.time() < deadline:
        time.sleep(10)
        c = probe()
        if c == 200:
            heals += 1
            log(f"HEAL ok: 200 restored (heal #{heals})")
            return heals, True
    log("HEAL: no 200 within wait window; retry next cycle")
    return heals, False


def loop():
    heals = 0
    last_heal = "-"
    log("healer loop start")
    while True:
        code = probe()
        write_state(heals=heals, last_heal=last_heal, last_probe=time.strftime("%H:%M:%S"), last_code=code)
        if code != 200:
            heals, ok = heal(heals)
            if ok:
                last_heal = time.strftime("%H:%M:%S")
                write_state(heals=heals, last_heal=last_heal, last_code=200)
        time.sleep(PROBE_EVERY)


def fork():
    if os.fork() > 0:
        print("dev-healer: forked (grandchild reparents to PID 1)")
        return
    os.setsid()
    if os.fork() > 0:
        os._exit(0)
    sys.stdout = open("/dev/null", "w")
    sys.stderr = open("/dev/null", "w")
    with open(PIDFILE, "w") as f:
        f.write(str(os.getpid()) + "\n")
    write_state(heals=0, last_heal="-", last_probe="starting")
    loop()


def stop():
    try:
        with open(PIDFILE) as f:
            pid = int(f.read().strip())
        os.kill(pid, 15)
        print(f"dev-healer: stopped (pid {pid})")
    except (OSError, ValueError):
        print("dev-healer: not running")


def status():
    try:
        with open(STATE) as f:
            print("dev-healer state:\n" + f.read().strip())
    except OSError:
        print("dev-healer: no state file")


if __name__ == "__main__":
    cmd = sys.argv[1] if len(sys.argv) > 1 else "status"
    if cmd == "start":
        fork()
    elif cmd == "stop":
        stop()
    elif cmd == "status":
        status()
    else:
        print(__doc__)
        sys.exit(2)
