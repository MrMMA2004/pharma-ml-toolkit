"""r749 -- detached api-leg runner (the r493 double-fork pattern)."""
import os, sys
if os.fork() > 0:
    sys.exit(0)
os.setsid()
if os.fork() > 0:
    os._exit(0)
log = open("/home/z/my-project/scratch/p27_r749_gate_api.txt", "wb", buffering=0)
os.dup2(log.fileno(), 1); os.dup2(log.fileno(), 2)
devnull = os.open(os.devnull, os.O_RDONLY); os.dup2(devnull, 0)
os.chdir("/home/z/my-project/pharma-ml-toolkit")
os.execve("/home/z/.venv/bin/python",
          ["/home/z/.venv/bin/python", "-m", "pytest", "-q", "-p", "no:warnings", "--tb=line", "--basetemp=/home/z/pytest-tmp-r749-api", "tests/api"],
          {"PATH": os.environ.get("PATH", "/usr/bin:/bin"), "PYTHONPATH": "src",
           "QT_QPA_PLATFORM": "offscreen", "HOME": os.environ.get("HOME", "/home/z")})
