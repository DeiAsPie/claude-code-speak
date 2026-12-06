#!/usr/bin/env bash
# Stop the speech that plays now. Safe to run when nothing speaks.
# Same steps as the installed speak-stop script, so it also stops a speech that the old speak-reply script started.
pid_file="${XDG_RUNTIME_DIR:-/tmp}/speak-reply/pid"
[ -f "$pid_file" ] || exit 0
pid="$(cat "$pid_file")"
pkill --parent "$pid" || true
kill "$pid" 2>/dev/null || true
rm --force "$pid_file"
