#!/usr/bin/env bash
# The check command of the mod. It runs each check in order, and it stops at the first failed check.
# Usage: bash tests/check.sh
set -u
mod="$(cd "$(dirname "$0")/.." && pwd)"
cd "$mod" || exit 1

# Run one check. A failed check stops the command with a non-zero exit code.
run() {
  printf '== %s\n' "$*"
  if ! "$@"; then
    printf 'FAIL: %s\n' "$*"
    exit 1
  fi
}

run bun run lint
run bun run typecheck
run claude plugin validate .
run claude plugin test .
run bash tests/wrapper.check.sh
run bash tests/phonon.check.sh
run bash tests/save-reply.check.sh
printf 'ALL CHECKS PASSED\n'
