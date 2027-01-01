"""r749 -- detached node_modules keeper: touch top-level dirs for 600s."""
import os, sys, time, subprocess
if os.fork() > 0:
    sys.exit(0)
os.setsid()
if os.fork() > 0:
    os._exit(0)
devnull = os.open(os.devnull, os.O_RDWR); os.dup2(devnull, 0); os.dup2(devnull, 1); os.dup2(devnull, 2)
nm = "/home/z/my-project/node_modules"
end = time.time() + 600
while time.time() < end:
    try:
        entries = os.listdir(nm)
        subprocess.run(["touch", "-c", nm] + [os.path.join(nm, e) for e in entries[:800]],
                       stdout=devnull, stderr=devnull, timeout=20)
    except Exception:
        pass
    time.sleep(25)
