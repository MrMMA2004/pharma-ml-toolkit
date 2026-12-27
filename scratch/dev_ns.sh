#!/usr/bin/env bash
# dev_ns.sh -- launch the dev server with node_modules bind-mounted from the
# tmpfs staging home (the overlay has no room for a full node_modules tree).
exec unshare -Ur -m bash -c '
  mkdir -p /home/z/my-project/node_modules && \
  mount --bind /tmp/my-project/nm-stage/node_modules /home/z/my-project/node_modules && \
  exec /home/z/.venv/bin/python3 /home/z/my-project/scratch/dev_daemon.py
'
