#!/usr/bin/env bash
# Stop the speech that plays now. Safe to run when nothing speaks.
# It stops the children of the pid in the pid file, then that process, then removes the file. Two checks come first:
# the pid file must hold a plain process id, and that process must be a speech script (speak-wrapper, or the old
# speak-reply); else the file is stale.
set -euo pipefail
pid_file="${XDG_RUNTIME_DIR:-/tmp}/speak-reply/pid"
[ -f "$pid_file" ] || exit 0
pid="$(cat "$pid_file")"
# Only a plain process id is safe for pkill and kill: "-1" would reach every process of the user.
case "$pid" in
  '' | *[!0-9]*)
    printf 'speak-stop: the pid file %s holds no process id; removed\n' "$pid_file" >&2
    rm --force "$pid_file"
    exit 1
    ;;
esac
# A pid file left by a speech that ended can hold the pid of another process now: stop nothing, remove the file.
# NOTE: this is a naive match: any substring of the command line counts, so an editor with speak-wrapper.sh open
# also matches. Upgrade path: match the start of argv (the interpreter and the script path), or have the wrapper
# write a process-start marker (the start time in /proc/$pid/stat) next to the pid and compare it here.
if ! grep --quiet --text --extended-regexp 'speak-(wrapper|reply)' "/proc/$pid/cmdline" 2>/dev/null; then
  rm --force "$pid_file"
  exit 0
fi
pkill --parent "$pid" || true
kill "$pid" 2>/dev/null || true
rm --force "$pid_file"
