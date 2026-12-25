# The pid rule of the wrapper scripts: the pid file location, the plain-id rule and the match rule.
# scripts/speak-wrapper.sh and scripts/speak-stop.sh source this file. It only defines variables and functions.
# shellcheck shell=bash

# The run folder is private (mode 0700), and the pid file in it is private (mode 0600).
speak_run_dir="${XDG_RUNTIME_DIR:-/tmp}/speak-reply"
# shellcheck disable=SC2034 # read by the scripts that source this file
speak_pid_file="$speak_run_dir/pid"

# One script at a time reads and changes the pid file. The lock ends with speak_unlock, or with the script.
# With no run folder, no flock program, or after 5 seconds, the script goes on without the lock.
speak_lock() {
  [[ -d "$speak_run_dir" ]] || return 0
  exec 9> "$speak_run_dir/lock"
  flock --wait 5 9 2> /dev/null || true
}
speak_unlock() { exec 9>&-; }

# End a wrapper: first its children, the engine and the player, then the wrapper itself.
speak_end_wrapper() {
  pkill --parent "$1" || true
  kill "$1" 2> /dev/null || true
}

# True when the argument holds only digits. "-1" would make kill and pkill reach every process of the user.
speak_is_plain_id() {
  case "$1" in
    '' | *[!0-9]*) return 1 ;;
    *) return 0 ;;
  esac
}

# True when the process runs a wrapper script: argv[0] is the interpreter bash, and argv[1] ends in /speak-wrapper.sh.
# /proc/PID/cmdline holds each argument ended by a NUL byte, so it is read into an array.
speak_is_wrapper() {
  local argv=()
  [ -r "/proc/$1/cmdline" ] || return 1
  mapfile -d '' -t argv < "/proc/$1/cmdline"
  [ "${#argv[@]}" -ge 2 ] || return 1
  [ "${argv[0]##*/}" = bash ] || return 1
  case "${argv[1]}" in
    */speak-wrapper.sh) return 0 ;;
    *) return 1 ;;
  esac
}
