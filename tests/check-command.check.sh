#!/usr/bin/env bash
# Real shell check of the check command (seam 2): run tests/check.sh in a copy of the mod. The copy has a fake
# claude first on the path, and stub shell checks that log their run. One step fails per case.
# Usage: bash tests/check-command.check.sh
# Prints a log, and exits non-zero at the first failed check.
set -eu
mod="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp --directory)"
trap 'rm --recursive --force "$work"' EXIT

log() { printf '%s\n' "$*"; }
fail() { log "FAIL: $*"; exit 1; }
pass() { log "pass: $*"; }

# A fake claude: it logs its arguments and exits with the code of its subcommand.
mkdir --parents "$work/bin"
cat > "$work/bin/claude" <<'EOF'
#!/usr/bin/env bash
echo "claude $*" >> "$RUN_LOG"
case "$*" in
  "plugin validate .") exit "$CODE_VALIDATE" ;;
  "plugin test .") exit "$CODE_TEST" ;;
  *) exit 0 ;;
esac
EOF
chmod +x "$work/bin/claude"

# Run tests/check.sh in a fresh copy of the mod. Sets code (exit code) and runlog (the steps that ran).
run_case() {
  local name="$1" validate="$2" test_kit="$3" wrapper="$4" save="$5"
  local copy="$work/$name"
  cp --recursive "$mod/." "$copy"
  cat > "$copy/tests/wrapper.check.sh" <<'EOF'
echo "shell check wrapper" >> "$RUN_LOG"
exit "$CODE_WRAPPER"
EOF
  cat > "$copy/tests/save-reply.check.sh" <<'EOF'
echo "shell check save-reply" >> "$RUN_LOG"
exit "$CODE_SAVE"
EOF
  runlog="$work/$name.log"
  : > "$runlog"
  code=0
  env PATH="$work/bin:$PATH" RUN_LOG="$runlog" CODE_VALIDATE="$validate" CODE_TEST="$test_kit" \
    CODE_WRAPPER="$wrapper" CODE_SAVE="$save" bash "$copy/tests/check.sh" > "$work/$name.out" 2>&1 || code=$?
}

expected_all='claude plugin validate .
claude plugin test .
shell check wrapper
shell check save-reply'

run_case all_pass 0 0 0 0
[ "$code" = 0 ] || fail "SPEECH-9: all checks pass, but the command exits $code"
[ "$(cat "$runlog")" = "$expected_all" ] || fail "SPEECH-9: the steps did not run in order: $(cat "$runlog")"
pass "SPEECH-9: all four steps run in order and the command exits 0"

run_case validate_fails 1 0 0 0
[ "$code" != 0 ] || fail "SPEECH-9: validate fails, but the command exits 0"
[ "$(cat "$runlog")" = 'claude plugin validate .' ] || fail "SPEECH-9: a step ran after the failed validate: $(cat "$runlog")"
pass "SPEECH-9: a failed validate stops the command with a non-zero exit code"

run_case test_kit_fails 0 1 0 0
[ "$code" != 0 ] || fail "SPEECH-9: the test kit fails, but the command exits 0"
[ "$(cat "$runlog")" = "$(printf '%s\n' 'claude plugin validate .' 'claude plugin test .')" ] || fail "SPEECH-9: a step ran after the failed test kit: $(cat "$runlog")"
pass "SPEECH-9: a failed test kit stops the command before the shell checks"

run_case wrapper_fails 0 0 1 0
[ "$code" != 0 ] || fail "SPEECH-9: the wrapper check fails, but the command exits 0"
[ "$(cat "$runlog")" = "$(printf '%s\n' 'claude plugin validate .' 'claude plugin test .' 'shell check wrapper')" ] || fail "SPEECH-9: save-reply ran after the failed wrapper check: $(cat "$runlog")"
pass "SPEECH-9: a failed wrapper check stops the command before the save-reply check"

run_case save_fails 0 0 0 1
[ "$code" != 0 ] || fail "SPEECH-9: the save-reply check fails, but the command exits 0"
pass "SPEECH-9: a failed save-reply check gives a non-zero exit code"

readme_tests="$(sed -n '/^## Tests/,/^## /p' "$mod/README.md")"
printf '%s\n' "$readme_tests" | grep --quiet -- 'bash tests/check.sh' || fail "SPEECH-9: the Tests section of the README does not name tests/check.sh"
printf '%s\n' "$readme_tests" | grep --quiet -- 'check command' || fail "SPEECH-9: the Tests section of the README does not call it the check command"
pass "SPEECH-9: the README Tests section names tests/check.sh as the check command"

log "ALL CHECKS PASSED"
