#!/bin/sh
# GIT_ASKPASS helper: answers git credential prompt from the 600-mode file.
# The token never appears on a command line, URL, or terminal output.
exec cat /home/z/my-project/scratch/.pat_credential
