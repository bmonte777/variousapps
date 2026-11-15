#!/usr/bin/env bash
# Runs a build step and, if it fails, reports the end of its output as an annotation
# so the reason is visible on the commit's check run.
# Usage: run.sh "Step name" command args...
name="$1"
shift
log="$(mktemp)"
set -o pipefail
"$@" 2>&1 | tee "$log"
code=${PIPESTATUS[0]}
if [ "$code" -ne 0 ]; then
  # keep the most useful part: lines mentioning errors first, then the tail
  {
    grep -n -i -E "error|failed|exception|what went wrong|cannot|could not|not found" "$log" | tail -n 25
    echo "----- last lines -----"
    tail -n 30 "$log" | cut -c1-220
  } > "$log.short"
  msg="$(sed -e 's/%/%25/g' -e 's/\r//g' "$log.short" | cut -c1-220 | awk '{printf "%s%%0A", $0}' | tail -c 3800)"
  echo "::error title=${name} failed::${msg}"
fi
exit "$code"
