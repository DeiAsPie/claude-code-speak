#!/usr/bin/env bash
# Stop the speech that plays now. Safe to run when nothing speaks.
# It stops the children of the pid in the pid file, then that process, then removes the file. The pid file location,
# the plain-id rule and the match rule come from scripts/speak-pid-rule.sh, which speak-wrapper.sh reads too.
set -euo pipefail
umask 077
# shellcheck source-path=SCRIPTDIR source=speak-pid-rule.sh
. "$(dirname "${BASH_SOURCE[0]}")/speak-pid-rule.sh"
[ -f "$speak_pid_file" ] || exit 0
speak_lock
[[ -f "$speak_pid_file" ]] || exit 0
pid="$(cat "$speak_pid_file")"
if ! speak_is_plain_id "$pid"; then
  printf 'speak-stop: the pid file %s holds no process id; removed\n' "$speak_pid_file" >&2
  rm --force "$speak_pid_file"
  exit 1
fi
# A pid file left by a speech that ended can hold the pid of another process now: stop nothing, remove the file.
if ! speak_is_wrapper "$pid"; then
  rm --force "$speak_pid_file"
  exit 0
fi
speak_end_wrapper "$pid"
rm --force "$speak_pid_file"
