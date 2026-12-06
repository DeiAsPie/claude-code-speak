#!/usr/bin/env bash
# Stop the speech that plays now. Safe to run when nothing speaks.
# Same steps as the installed speak-stop script, so it also stops a speech that the old speak-reply script started.
set -u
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
pkill --parent "$pid" || true
kill "$pid" 2>/dev/null || true
rm --force "$pid_file"
