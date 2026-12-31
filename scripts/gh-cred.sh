#!/bin/sh
# Git credential helper: supplies the GitHub PAT from the 600-mode credential file.
# The token is never echoed outside the credential protocol git consumes.
TOKEN_FILE="$HOME/.pharmaml/gh-pat"
[ -r "$TOKEN_FILE" ] || exit 1
TOKEN=$(tr -d '\r\n' < "$TOKEN_FILE")
case "$TOKEN" in
  github_pat_*|ghp_*) ;;
  *) exit 1 ;;
esac
echo "username=x-access-token"
echo "password=$TOKEN"
