#!/usr/bin/env bash
# Real shell check of the private saved reply: run scripts/save-reply.sh and read the modes.
# The directory must be 0700 and the file 0600, also when an older script made them with a wider mode.
# Usage: bash tests/save-reply.check.sh
# Prints a log, and exits non-zero at the first failed check.
set -eu
mod="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp --directory)"
trap 'rm --recursive --force "$work"' EXIT

log() { printf '%s\n' "$*"; }
fail() { log "FAIL: $*"; exit 1; }
pass() { log "pass: $*"; }
modes() { log "modes: dir $(stat --format=%a "$1") file $(stat --format=%a "$2")"; }

# 1. A new state folder.
dir="$work/state/speak-reply"
file="$dir/last-reply.txt"
printf 'First reply.' | bash "$mod/scripts/save-reply.sh" "$dir" "$file"
modes "$dir" "$file"
[ "$(stat --format=%a "$dir")" = 700 ] || fail "a new directory is not 0700"
[ "$(stat --format=%a "$file")" = 600 ] || fail "a new file is not 0600"
[ "$(cat "$file")" = 'First reply.' ] || fail "the file does not hold the reply"
pass "a new directory is 0700 and a new file is 0600"

# 2. A folder and a file that an older script made world-readable.
chmod 755 "$dir"
chmod 644 "$file"
printf 'Second reply.' | bash "$mod/scripts/save-reply.sh" "$dir" "$file"
modes "$dir" "$file"
[ "$(stat --format=%a "$dir")" = 700 ] || fail "an old 0755 directory is not 0700"
[ "$(stat --format=%a "$file")" = 600 ] || fail "an old 0644 file is not 0600"
[ "$(cat "$file")" = 'Second reply.' ] || fail "the file does not hold the new reply"
pass "an old world-readable directory and file become 0700 and 0600"

# 3. No other user can read the reply: no group or other bit on the file or the directory.
[ -z "$(find "$work/state" -perm /077 -path "*speak-reply*")" ] || fail "a group or other bit is set"
pass "no group or other bit under speak-reply"

log "ALL CHECKS PASSED"
