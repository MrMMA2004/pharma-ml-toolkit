"""r749 -- detached tmp janitor: prune finished pytest test dirs while the
api leg runs (pytest accumulates every test's tmp_path until session end;
on this disk that is ~1G for tests/api -- prune dirs idle > 180s)."""
import os, sys, time, subprocess
if os.fork() > 0:
    sys.exit(0)
os.setsid()
if os.fork() > 0:
    os._exit(0)
devnull = os.open(os.devnull, os.O_RDWR); os.dup2(devnull, 0); os.dup2(devnull, 1); os.dup2(devnull, 2)
base = "/home/z/pytest-tmp-r749-api"
end = time.time() + 1800
while time.time() < end:
    try:
        subprocess.run(["find", base, "-mindepth", "1", "-maxdepth", "2", "-type", "d",
                        "-mmin", "+3", "-exec", "rm", "-rf", "{}", "+"],
                       stdout=devnull, stderr=devnull, timeout=30)
    except Exception:
        pass
    time.sleep(12)
