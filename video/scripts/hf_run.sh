#!/bin/bash
# hf_run.sh <logfile> <hyperframes args...>
# Waits until the RAM guard allows heavy work, then runs one HyperFrames command under the Windows guard.
# This machine is often near its RAM limit and the headless browser dies at launch ("Target closed"),
# so the command is retried (up to 40 times, waiting for free RAM before each try).
cd "$(dirname "$0")/.."
LOG="$1"; shift
ARGS="$*"
: > "$LOG"
for attempt in $(seq 1 40); do
  until node C:/Users/cocat/.claude/hooks/ram-guard/ok.js >/dev/null 2>&1; do sleep 20; done
  echo "=== attempt $attempt $(date +%H:%M:%S)" >> "$LOG"
  powershell -NoProfile -Command ". 'C:\\Users\\cocat\\.codex\\skills\\hyperframes-windows-guard\\scripts\\hyperframes-windows-guard.ps1'; Invoke-HyperFramesWindowsOneShot { npx --yes hyperframes@0.9.107 $ARGS }" >> "$LOG" 2>&1
  rc=$?
  echo "exit $rc" >> "$LOG"
  [ $rc -eq 0 ] && break
  sleep 25
done
echo finished >> "$LOG"
