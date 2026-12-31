#!/bin/bash
cd /tmp/ghwork
for b in $(git branch -r | grep -v 'origin/main$' | sed 's|origin/||'); do
  ahead=$(git rev-list --count origin/main..origin/$b)
  behind=$(git rev-list --count origin/$b..origin/main)
  out=$(git merge-tree --write-tree origin/main origin/$b 2>&1)
  if [ $? -eq 0 ]; then st="CLEAN"; else st="CONFLICT"; fi
  printf "%-70s ahead=%-4s behind=%-4s %s\n" "$b" "$ahead" "$behind" "$st"
done
