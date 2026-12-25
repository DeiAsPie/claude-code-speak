#!/usr/bin/env bash
# Real shell check of the pid file contract (seam 2): run scripts/speak-wrapper.sh with a fake Piper
# and a fake player, and stop it with the stop script of the mod, scripts/speak-stop.sh.
# Usage: bash tests/wrapper.check.sh
# Prints a log, and exits non-zero at the first failed check.
set -eu
mod="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp --directory)"
# pkill --full reads a regular expression: escape the path so only this check's processes match.
work_pattern="$(printf '%s' "$work" | sed 's/[][\\.*^$+?(){}|]/\\&/g')"
# The pids of the helper processes the checks start themselves; the cleanup stops them if a check fails.
own_pids=''
trap 'for p in $own_pids; do kill "$p" 2>/dev/null || true; done; pkill --full "$work_pattern" 2>/dev/null || true; rm --recursive --force "$work"' EXIT

log() { printf '%s\n' "$*"; }
fail() { log "FAIL: $*"; exit 1; }
pass() { log "pass: $*"; }

# Fail unless the path has the mode. The label names the path in the log.
expect_mode() {
  local path="$1" mode="$2" label="$3" now
  now="$(stat --format=%a "$path")"
  [ "$now" = "$mode" ] || fail "$label: mode $now, not $mode"
  pass "$label: mode $mode"
}

# A fake home: a fake Piper that records its text and plays forever, one fake voice.
export HOME="$work/home"
export XDG_RUNTIME_DIR="$work/run"
export TMPDIR="$work/tmp"
mkdir --parents "$HOME/.local/bin" "$HOME/.local/share/piper-voices" "$work/bin" "$XDG_RUNTIME_DIR" "$TMPDIR"
: > "$HOME/.local/share/piper-voices/fake.onnx"
printf '{ "audio": { "sample_rate": 16000 } }\n' > "$HOME/.local/share/piper-voices/fake.onnx.json"
cat > "$HOME/.local/bin/piper" <<EOF
#!/usr/bin/env bash
# Fake Piper: record the arguments and the text, then make "audio" until stopped.
echo "\$*" >> "$work/piper.args"
while [ \$# -gt 0 ]; do [ "\$1" = --input-file ] && cat "\$2" >> "$work/piper.text"; shift; done
exec sleep 300
EOF
cat > "$work/bin/pw-play" <<EOF
#!/usr/bin/env bash
# Fake player: record the arguments, then read the audio until stopped.
echo "\$*" >> "$work/player.args"
exec cat > /dev/null
EOF
cat > "$work/bin/pw-stuck" <<EOF
#!/usr/bin/env bash
# Fake stuck player: it ignores TERM, so only KILL ends it. It plays forever, as pw-play does.
echo "\$*" >> "$work/player.args"
trap '' TERM
exec sleep 300
EOF
chmod +x "$HOME/.local/bin/piper" "$work/bin/pw-play" "$work/bin/pw-stuck"
export PATH="$work/bin:$PATH"
pid_file="$XDG_RUNTIME_DIR/speak-reply/pid"

# Start one wrapper with a text on standard input and the named player, and wait for its pid file and its two children.
start_with() {
  local player="$1"
  printf '%s' "$2" | bash "$mod/scripts/speak-wrapper.sh" --engine "$HOME/.local/bin/piper" --model "$HOME/.local/share/piper-voices/fake.onnx" --sample-rate 16000 --length-scale 0.8 --player "$player" &
  started=$!
  for _ in $(seq 50); do
    [ "$(cat "$pid_file" 2>/dev/null || true)" = "$started" ] && [ "$(pgrep --parent "$started" | wc -l)" -ge 2 ] && return 0
    sleep 0.1
  done
  fail "the wrapper $started did not start its chain"
}
start() { start_with pw-play "$1"; }
chain_of() { pgrep --parent "$1" --list-full || true; }

# True while the process runs. A zombie has ended, so it does not count.
running() {
  kill -0 "$1" 2>/dev/null || return 1
  case "$(ps --no-headers -o stat= -p "$1" 2>/dev/null || true)" in
    Z*) return 1 ;;
    *) return 0 ;;
  esac
}

# Poll every 0.1 second, for up to 5 seconds, until no pid runs. Prints the pids that still run at the limit and returns 1.
wait_chain_end() {
  local t0 left p
  t0="$(date +%s%N)"
  while :; do
    left=''
    for p in "$@"; do
      if running "$p"; then left="$left $p"; fi
    done
    if [ -z "$left" ]; then return 0; fi
    if [ "$(( $(date +%s%N) - t0 ))" -ge 5000000000 ]; then
      printf '%s\n' "$left"
      return 1
    fi
    sleep 0.1
  done
}

# Expect a stop to end the chain within 5 seconds. A pid that still runs fails the check, under the label.
expect_chain_end() {
  local label="$1" left
  shift
  if left="$(wait_chain_end "$@")"; then return 0; fi
  fail "$label: still running after 5 seconds:$left"
}

log "== SPEECH-6: the wrapper reads named arguments in any order; a bad argument exits 2 with one usage line"
mkdir --parents "$XDG_RUNTIME_DIR/speak-reply"
printf '999999\n' > "$pid_file"
code=0
err="$(printf 'Missing.' | bash "$mod/scripts/speak-wrapper.sh" --engine "$HOME/.local/bin/piper" --model "$HOME/.local/share/piper-voices/fake.onnx" --sample-rate 16000 2>&1 >/dev/null)" || code=$?
[ "$code" = 2 ] || fail "SPEECH-6: a missing argument exits $code, not 2"
[ "$(printf '%s\n' "$err" | wc --lines)" = 1 ] || fail "SPEECH-6: a missing argument prints more than one line: $err"
case "$err" in Usage:*) pass "SPEECH-6: a missing argument exits 2 with one usage line" ;; *) fail "SPEECH-6: no usage line: $err" ;; esac
[ "$(cat "$pid_file")" = 999999 ] && pass "SPEECH-6: a bad argument leaves the pid file alone" || fail "SPEECH-6: the pid file changed"
rm --force "$pid_file"

code=0
err="$(printf 'Unknown.' | bash "$mod/scripts/speak-wrapper.sh" --volume 3 --engine "$HOME/.local/bin/piper" --model "$HOME/.local/share/piper-voices/fake.onnx" --sample-rate 16000 --length-scale 1 --player pw-play 2>&1 >/dev/null)" || code=$?
[ "$code" = 2 ] || fail "SPEECH-6: an unknown argument exits $code, not 2"
[ "$(printf '%s\n' "$err" | wc --lines)" = 1 ] || fail "SPEECH-6: an unknown argument prints more than one line: $err"
pass "SPEECH-6: an unknown argument exits 2 with one usage line"

printf 'Reversed order.' | bash "$mod/scripts/speak-wrapper.sh" --player pw-play --length-scale 0.5 --sample-rate 16000 --model "$HOME/.local/share/piper-voices/fake.onnx" --engine "$HOME/.local/bin/piper" &
reversed=$!
for _ in $(seq 50); do grep --quiet -- "--length-scale 0.5 --output-raw" "$work/piper.args" 2>/dev/null && grep --quiet "Reversed order." "$work/piper.text" 2>/dev/null && break; sleep 0.1; done
grep --quiet -- "--length-scale 0.5 --output-raw" "$work/piper.args" && pass "SPEECH-6: named arguments in a reversed order reach Piper" || fail "SPEECH-6: reversed order did not reach Piper"
kill "$reversed" 2>/dev/null || true
wait "$reversed" 2>/dev/null || true
rm --force "$pid_file"
: > "$work/piper.args"
: > "$work/piper.text"

log "== 1. The wrapper writes its pid to a private pid file and runs Piper into the player"
start "First reply."
w1=$started
log "wrapper pid $w1, pid file holds $(cat "$pid_file")"
log "chain of the wrapper:"; chain_of "$w1"
expect_mode "$XDG_RUNTIME_DIR/speak-reply" 700 "SPEECH-17: pid directory"
expect_mode "$pid_file" 600 "SPEECH-17: pid file"
mkdir "$work/modes"
: > "$work/modes/pid"
chmod 755 "$work/modes"
chmod 644 "$work/modes/pid"
if (expect_mode "$work/modes" 700 "SPEECH-17: scratch directory") > /dev/null; then fail "SPEECH-17: the mode check passed a directory of mode 755"; fi
if (expect_mode "$work/modes/pid" 600 "SPEECH-17: scratch file") > /dev/null; then fail "SPEECH-17: the mode check passed a file of mode 644"; fi
pass "SPEECH-17: the mode check fails a directory of mode 755 and a file of mode 644"
sleep 0.2
[ "$(cat "$work/piper.text")" = "First reply." ] && pass "fake Piper got the text" || fail "fake Piper got: $(cat "$work/piper.text")"
grep --quiet -- "--model $HOME/.local/share/piper-voices/fake.onnx .*--length-scale 0.8 --output-raw" "$work/piper.args" && pass "fake Piper got: $(head --lines=1 "$work/piper.args")" || fail "Piper args: $(cat "$work/piper.args")"
grep --quiet -- "--rate=16000 --channels=1 --format=s16 -" "$work/player.args" && pass "fake player got: $(cat "$work/player.args")" || fail "player args"

piper1="$(pgrep --parent "$w1" --full "piper|sleep 300" | head --lines=1)"
player1="$(pgrep --parent "$w1" --full "pw-play|cat" | head --lines=1)"
[ -n "$piper1" ] && [ -n "$player1" ] || fail "SPEECH-2: the wrapper $w1 has no Piper or no player to stop"
bash "$mod/scripts/speak-stop.sh"
expect_chain_end SPEECH-2 "$w1" "$piper1" "$player1"
code=0
wait "$w1" 2>/dev/null || code=$?
[ "$code" = 143 ] || fail "SPEECH-2: the wrapper exit code is $code, not 143"
pass "SPEECH-2: after the stop script returns, no wrapper, Piper or player process of that Speech remains"
[ ! -e "$pid_file" ] && pass "the stop script removed the pid file" || fail "the pid file is still there"

log "== 3. One speaker at a time: the mod's stop script, then a new wrapper"
start "Old reply."
old=$started
bash "$mod/scripts/speak-stop.sh"
wait "$old" 2>/dev/null || true
start "New reply."
new=$started
kill -0 "$old" 2>/dev/null && fail "old wrapper $old still runs"
[ -z "$(pgrep --parent "$old" || true)" ] && pass "old chain ended before the new speech ($old)" || fail "old chain left"
[ "$(cat "$pid_file")" = "$new" ] && pass "pid file holds the new wrapper $new" || fail "pid file holds $(cat "$pid_file")"

kids="$(pgrep --parent "$new" | tr '\n' ' ')"
[ "$(printf '%s' "$kids" | wc --words)" = 2 ] || fail "SPEECH-12: the wrapper $new has the children [$kids], not Piper and the player"
kill -TERM "$new"
expect_chain_end SPEECH-12 "$new" $kids
wait "$new" 2>/dev/null || true
pass "SPEECH-12: a TERM sent only to the wrapper also ends Piper and the player (pids $kids)"
[ ! -e "$pid_file" ] && pass "the wrapper removed its own pid file" || fail "the pid file is still there"

log "== 4. A new wrapper ends an old one by itself, also when no stop ran between them"
start "Older reply."
older=$started
older_kids="$(pgrep --parent "$older" | tr '\n' ' ' || true)"
start "Newer reply."
newer=$started
# shellcheck disable=SC2086 # the pids are separate words
expect_chain_end SPEECH-1 "$older" $older_kids
wait "$older" 2>/dev/null || true
# shellcheck disable=SC2310 # the function only answers yes or no
running "$newer" || fail "SPEECH-1: the newer wrapper $newer does not run"
[[ "$(cat "$pid_file" || true)" = "$newer" ]] || fail "SPEECH-1: the pid file does not hold the newer wrapper"
bash "$mod/scripts/speak-stop.sh"
expect_chain_end SPEECH-1 "$newer"
wait "$newer" 2>/dev/null || true
pass "SPEECH-1: two starts with no stop between them leave one speech"

log "== 5. At exit the wrapper keeps a pid file that holds another pid"
start "Third reply."
third=$started
printf '999999\n' > "$pid_file"
kill "$third"
wait "$third" 2>/dev/null || true
[ "$(cat "$pid_file" 2>/dev/null)" = 999999 ] && pass "pid file of another speech kept" || fail "pid file was removed or changed"
rm --force "$pid_file"

[ ! -e "$pid_file" ] || fail "SPEECH-3: the pid file is there before the stop"
code=0
out="$(bash "$mod/scripts/speak-stop.sh" 2>&1)" || code=$?
[ "$code" = 0 ] || fail "SPEECH-3: the stop script exits $code with no pid file, not 0"
[ -z "$out" ] || fail "SPEECH-3: the stop script prints with no pid file: $out"
pass "SPEECH-3: a stop with no pid file exits 0 and prints nothing"

log "== 7. SPEECH-16: the mod stop script removes a pid file that holds no process id, prints one line and exits 1"
for value in '' '-1' '12a' 'abc'; do
  printf '%s\n' "$value" > "$pid_file"
  code=0
  bash "$mod/scripts/speak-stop.sh" 2> "$work/stop.err" > /dev/null || code=$?
  [ "$code" = 1 ] || fail "SPEECH-16: the pid file '$value' gives exit $code, not 1"
  [ "$(wc --lines < "$work/stop.err")" = 1 ] || fail "SPEECH-16: the pid file '$value' gives other than one line on standard error"
  [ ! -e "$pid_file" ] || fail "SPEECH-16: the pid file '$value' is still there"
  pass "SPEECH-16: the pid file '$value' is removed, one line on standard error, exit 1"
done

log "== 8. SPEECH-13: the mod stop script kills no process that is not a wrapper script"
sleep 30 &
other=$!
own_pids="$own_pids $other"
printf '%s\n' "$other" > "$pid_file"
bash "$mod/scripts/speak-stop.sh" || fail "SPEECH-13: the stop script exit $? with a stale pid file"
kill -0 "$other" 2>/dev/null || fail "SPEECH-13: the stop script killed the process $other, which is not a wrapper script"
[ ! -e "$pid_file" ] || fail "SPEECH-13: the stale pid file is still there"
kill "$other"
wait "$other" 2>/dev/null || true
pass "SPEECH-13: process $other not killed, stale pid file removed, exit 0"

log "== 9. SPEECH-15: the mod stop script stops a real wrapper"
start "Matched reply."
real=$started
bash "$mod/scripts/speak-stop.sh"
expect_chain_end SPEECH-15 "$real"
wait "$real" 2>/dev/null || true
[ ! -e "$pid_file" ] || fail "SPEECH-15: the pid file is still there after the real wrapper stopped"
pass "SPEECH-15: a real wrapper is stopped"

log "== 9b. SPEECH-15: a process that holds speak-wrapper.sh in a later argument is not stopped"
bash -c 'sleep 30; :' editor "$mod/scripts/speak-wrapper.sh" &
editor_like=$!
own_pids="$own_pids $editor_like"
printf '%s\n' "$editor_like" > "$pid_file"
code=0
bash "$mod/scripts/speak-stop.sh" || code=$?
[ "$code" = 0 ] || fail "SPEECH-15: the stop script exit $code with an editor-like process"
kill -0 "$editor_like" 2>/dev/null || fail "SPEECH-15: the editor-like process $editor_like was stopped"
[ ! -e "$pid_file" ] || fail "SPEECH-15: the pid file of the editor-like process is still there"
pkill --parent "$editor_like" || true
kill "$editor_like" 2>/dev/null || true
pass "SPEECH-15: an editor-like process with speak-wrapper.sh as a later argument is not stopped, pid file removed, exit 0"

log "== 9c. SPEECH-15: a command line that holds speak-reply only is not stopped"
bash -c 'sleep 30; :' speak-reply &
old_name=$!
own_pids="$own_pids $old_name"
printf '%s\n' "$old_name" > "$pid_file"
code=0
bash "$mod/scripts/speak-stop.sh" || code=$?
[ "$code" = 0 ] || fail "SPEECH-15: the stop script exit $code with a speak-reply process"
kill -0 "$old_name" 2>/dev/null || fail "SPEECH-15: the speak-reply process $old_name was stopped"
[ ! -e "$pid_file" ] || fail "SPEECH-15: the pid file of the speak-reply process is still there"
pkill --parent "$old_name" || true
kill "$old_name" 2>/dev/null || true
pass "SPEECH-15: a speak-reply process is not stopped, pid file removed, exit 0"

log "== 9d. SPEECH-15: an sh interpreter that runs a script named speak-wrapper.sh is not stopped"
mkdir "$work/sh-case" "$work/bak-case"
printf 'sleep 30\n:\n' > "$work/sh-case/speak-wrapper.sh"
sh "$work/sh-case/speak-wrapper.sh" &
sh_like=$!
own_pids="$own_pids $sh_like"
printf '%s\n' "$sh_like" > "$pid_file"
code=0
bash "$mod/scripts/speak-stop.sh" || code=$?
[ "$code" = 0 ] || fail "SPEECH-15: the stop script exit $code with an sh process"
kill -0 "$sh_like" 2>/dev/null || fail "SPEECH-15: the sh process $sh_like was stopped"
[ ! -e "$pid_file" ] || fail "SPEECH-15: the pid file of the sh process is still there"
pkill --parent "$sh_like" || true
kill "$sh_like" 2>/dev/null || true
pass "SPEECH-15: an sh process that runs speak-wrapper.sh is not stopped, pid file removed, exit 0"

log "== 9e. SPEECH-15: bash that runs a script whose name only starts with speak-wrapper.sh is not stopped"
printf 'sleep 30\n:\n' > "$work/bak-case/speak-wrapper.sh.bak"
bash "$work/bak-case/speak-wrapper.sh.bak" &
bak_like=$!
own_pids="$own_pids $bak_like"
printf '%s\n' "$bak_like" > "$pid_file"
code=0
bash "$mod/scripts/speak-stop.sh" || code=$?
[ "$code" = 0 ] || fail "SPEECH-15: the stop script exit $code with a speak-wrapper.sh.bak process"
kill -0 "$bak_like" 2>/dev/null || fail "SPEECH-15: the speak-wrapper.sh.bak process $bak_like was stopped"
[ ! -e "$pid_file" ] || fail "SPEECH-15: the pid file of the speak-wrapper.sh.bak process is still there"
pkill --parent "$bak_like" || true
kill "$bak_like" 2>/dev/null || true
pass "SPEECH-15: a bash process that runs speak-wrapper.sh.bak is not stopped, pid file removed, exit 0"

start "Clean environment reply."
clean=$started
clean_kids="$(pgrep --parent "$clean" | tr '\n' ' ')"
[ "$(printf '%s' "$clean_kids" | wc --words)" = 2 ] || fail "SPEECH-5: the speech $clean has the children [$clean_kids], not Piper and the player"
code=0
env -i XDG_RUNTIME_DIR="$XDG_RUNTIME_DIR" PATH=/usr/bin:/bin bash "$mod/scripts/speak-stop.sh" || code=$?
[ "$code" = 0 ] || fail "SPEECH-5: the stop script exits $code with no arguments and a clean environment, not 0"
expect_chain_end SPEECH-5 "$clean" $clean_kids
wait "$clean" 2>/dev/null || true
[ ! -e "$pid_file" ] || fail "SPEECH-5: the pid file is still there"
pass "SPEECH-5: the stop script with no arguments and a clean environment (only XDG_RUNTIME_DIR set) stops a Speech"

saved_tmp="$TMPDIR"
export TMPDIR="$work/text-files"
mkdir --parents "$TMPDIR"
start "Text file reply, ended by a stop."
text_stop=$started
[ -n "$(ls -A "$TMPDIR")" ] || fail "SPEECH-11: no text file in $TMPDIR while the speech plays"
bash "$mod/scripts/speak-stop.sh"
expect_chain_end SPEECH-11 "$text_stop"
wait "$text_stop" 2>/dev/null || true
[ -z "$(ls -A "$TMPDIR")" ] || fail "SPEECH-11: a text file is left after a stop: $(ls -A "$TMPDIR")"
start "Text file reply, ended by a TERM."
text_term=$started
kill -TERM "$text_term"
expect_chain_end SPEECH-11 "$text_term"
wait "$text_term" 2>/dev/null || true
[ -z "$(ls -A "$TMPDIR")" ] || fail "SPEECH-11: a text file is left after a TERM to the wrapper: $(ls -A "$TMPDIR")"
export TMPDIR="$saved_tmp"
pass "SPEECH-11: the temporary text file is gone after the wrapper exits, after a stop and after a TERM to the wrapper"

sleep 3 &
slow_end=$!
own_pids="$own_pids $slow_end"
t0="$(date +%s%N)"
expect_chain_end SPEECH-18 "$slow_end"
elapsed_ms=$(( ($(date +%s%N) - t0) / 1000000 ))
[ "$elapsed_ms" -ge 2500 ] || fail "SPEECH-18: the chain of 3 seconds ended after $elapsed_ms ms, so the check did not wait for it"
wait "$slow_end" 2>/dev/null || true
pass "SPEECH-18: a chain that ends after about 3 seconds passes the wait of 5 seconds ($elapsed_ms ms)"

start_with pw-stuck "Stuck reply."
stuck_run=$started
stuck_kids="$(pgrep --parent "$stuck_run" | tr '\n' ' ')"
[ "$(printf '%s' "$stuck_kids" | wc --words)" = 2 ] || fail "SPEECH-18: the stuck speech $stuck_run has the children [$stuck_kids], not Piper and the player"
own_pids="$own_pids $stuck_kids"
bash "$mod/scripts/speak-stop.sh"
t0="$(date +%s%N)"
if out="$(expect_chain_end SPEECH-18 "$stuck_run" $stuck_kids 2>&1)"; then
  fail "SPEECH-18: a process that ignores TERM passed the check"
fi
elapsed_ms=$(( ($(date +%s%N) - t0) / 1000000 ))
case "$out" in
  *"SPEECH-18: still running after 5 seconds"*) ;;
  *) fail "SPEECH-18: the check failed with another message: $out" ;;
esac
[ "$elapsed_ms" -ge 5000 ] || fail "SPEECH-18: the check gave up after $elapsed_ms ms, before 5 seconds"
[ "$elapsed_ms" -lt 7000 ] || fail "SPEECH-18: the check waited $elapsed_ms ms, more than 5 seconds"
kill -KILL $stuck_kids 2>/dev/null || true
wait "$stuck_run" 2>/dev/null || true
pass "SPEECH-18: the check waits up to 5 seconds, and a process that outlives the stop fails it after $elapsed_ms ms"

log "== 10. SPEECH-7: both scripts agree on the pid file under another XDG_RUNTIME_DIR"
export XDG_RUNTIME_DIR="$work/run-other"
pid_file="$XDG_RUNTIME_DIR/speak-reply/pid"
start "Other folder reply."
other_run=$started
[ "$(cat "$pid_file")" = "$other_run" ] && pass "SPEECH-7: the wrapper writes its pid under the changed XDG_RUNTIME_DIR" || fail "SPEECH-7: the pid file under the changed XDG_RUNTIME_DIR holds $(cat "$pid_file")"
bash "$mod/scripts/speak-stop.sh" || fail "SPEECH-7: the stop script exit $? with the changed XDG_RUNTIME_DIR"
wait "$other_run" 2>/dev/null || true
kill -0 "$other_run" 2>/dev/null && fail "SPEECH-7: the stop script did not end the wrapper under the changed XDG_RUNTIME_DIR"
[ ! -e "$pid_file" ] || fail "SPEECH-7: the pid file under the changed XDG_RUNTIME_DIR is still there"
pass "SPEECH-7: the stop script ends the wrapper under the changed XDG_RUNTIME_DIR and removes its pid file"

log "ALL CHECKS PASSED"