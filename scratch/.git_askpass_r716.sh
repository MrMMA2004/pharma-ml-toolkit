#!/usr/bin/env bash
# r716 askpass: answers git credential prompts from scratch/.pat_credential
# without ever placing the token in a remote URL, argv or env var.
case "$1" in
  *"Username"*) echo "x-access-token" ;;
  *"Password"*) cat /home/z/my-project/scratch/.pat_credential ;;
  *) exit 1 ;;
esac
