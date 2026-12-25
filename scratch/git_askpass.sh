#!/bin/sh
# GIT_ASKPASS helper: feeds the stored PAT to git without ever echoing it
# into logs or command lines. The credential file itself is 600-mode.
case "$1" in
  Username*) echo "x-access-token" ;;
  *Password*) cat /home/z/my-project/scratch/.pat_credential ;;
esac
