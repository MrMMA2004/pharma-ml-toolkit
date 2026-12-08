#!/bin/sh
case "$1" in
  *sername*) printf "%s\n" "MrMMA2004" ;;
  *) cat /home/z/my-project/.credentials/github_pat ;;
esac
