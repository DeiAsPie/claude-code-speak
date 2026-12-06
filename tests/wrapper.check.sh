#!/usr/bin/env bash
# Real shell check of the pid file contract (seam 2): run scripts/speak-wrapper.sh with a fake Piper
# and a fake player, and stop it with the installed speak-stop script.
# Usage: bash tests/wrapper.check.sh [path of the stop script]   (default: $HOME/.local/bin/speak-stop)
# Prints a log, and exits non-zero at the first failed check.
set -eu
mod="$(cd "$(dirname "$0")/.." && pwd)"
stop_script="${1:-$HOME/.local/bin/speak-stop}"
work="$(mktemp --directory)"
# pkill --full reads a regular expression: escape the path so only this check's processes match.
work_pattern="$(printf '%s' "$work" | sed 's/[][\\.*^$+?(){}|]/\\&/g')"
# The pids of the helper processes the checks start themselves; the cleanup stops them if a check fails.
own_pids=''
trap 'for p in $own_pids; do kill "$p" 2>/dev/null || true; done; pkill --full "$work_pattern" 2>/dev/null || true; rm --recursive --force "$work"' EXIT

log() { printf '%s\n' "$*"; }
fail() { log "FAIL: $*"; exit 1; }
pass() { log "pass: $*"; }

# A fake home: a fake Piper that records its text and plays forever, one fake voice.
export HOME="$work/home"
export XDG_RUNTIME_DIR="$work/run"
mkdir --parents "$HOME/.local/bin" "$HOME/.local/share/piper-voices" "$work/bin" "$XDG_RUNTIME_DIR"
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
chmod +x "$HOME/.local/bin/piper" "$work/bin/pw-play"
export PATH="$work/bin:$PATH"
pid_file="$XDG_RUNTIME_DIR/speak-reply/pid"

# Start one wrapper with a text on standard input and wait for its pid file and its two children.
start() {
  printf '%s' "$1" | bash "$mod/scripts/speak-wrapper.sh" "$HOME/.local/bin/piper" "$HOME/.local/share/piper-voices/fake.onnx" 16000 0.8 &
  started=$!
  for _ in $(seq 50); do
    [ "$(cat "$pid_file" 2>/dev/null || true)" = "$started" ] && [ "$(pgrep --parent "$started" | wc -l)" -ge 2 ] && return 0
    sleep 0.1
  done
  fail "the wrapper $started did not start its chain"
}
chain_of() { pgrep --parent "$1" --list-full || true; }

log "== 1. The wrapper writes its pid to a private pid file and runs Piper into the player"
start "First reply."
w1=$started
log "wrapper pid $w1, pid file holds $(cat "$pid_file")"
log "chain of the wrapper:"; chain_of "$w1"
[ "$(stat --format=%a "$XDG_RUNTIME_DIR/speak-reply")" = 700 ] && pass "pid directory mode 700" || fail "pid directory mode $(stat --format=%a "$XDG_RUNTIME_DIR/speak-reply")"
[ "$(stat --format=%a "$pid_file")" = 600 ] && pass "pid file mode 600" || fail "pid file mode $(stat --format=%a "$pid_file")"
sleep 0.2
[ "$(cat "$work/piper.text")" = "First reply." ] && pass "fake Piper got the text" || fail "fake Piper got: $(cat "$work/piper.text")"
grep --quiet -- "--model $HOME/.local/share/piper-voices/fake.onnx .*--length-scale 0.8 --output-raw" "$work/piper.args" && pass "fake Piper got: $(head --lines=1 "$work/piper.args")" || fail "Piper args: $(cat "$work/piper.args")"
grep --quiet -- "--rate=16000 --channels=1 --format=s16 -" "$work/player.args" && pass "fake player got: $(cat "$work/player.args")" || fail "player args"

log "== 2. The installed stop script ($stop_script) ends the whole chain"
piper1="$(pgrep --parent "$w1" --full "piper|sleep 300" | head --lines=1)"
player1="$(pgrep --parent "$w1" --full "pw-play|cat" | head --lines=1)"
log "Piper pid $piper1, player pid $player1"
bash "$stop_script"
wait "$w1" 2>/dev/null || log "wrapper exit code $?"
for p in "$w1" "$piper1" "$player1"; do kill -0 "$p" 2>/dev/null && fail "process $p still runs"; done
pass "no wrapper, Piper or player process is left"
[ ! -e "$pid_file" ] && pass "pid file removed" || fail "pid file still there"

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

log "== 4. A stop that reaches only the wrapper also ends Piper and the player"
kids="$(pgrep --parent "$new" | tr '\n' ' ')"
kill "$new"
wait "$new" 2>/dev/null || log "wrapper exit code $?"
sleep 0.3
for p in $kids; do kill -0 "$p" 2>/dev/null && fail "child $p still runs"; done
pass "children $kids ended"
[ ! -e "$pid_file" ] && pass "wrapper removed its own pid file" || fail "pid file left"

log "== 5. At exit the wrapper keeps a pid file that holds another pid"
start "Third reply."
third=$started
printf '999999\n' > "$pid_file"
kill "$third"
wait "$third" 2>/dev/null || true
[ "$(cat "$pid_file" 2>/dev/null)" = 999999 ] && pass "pid file of another speech kept" || fail "pid file was removed or changed"
rm --force "$pid_file"

log "== 6. A stop with no speech is safe"
bash "$stop_script" || fail "installed stop script exit $? with no pid file"
pass "installed stop script exit 0 with no pid file"
bash "$mod/scripts/speak-stop.sh" || fail "mod stop script exit $? with no pid file"
pass "mod stop script exit 0 with no pid file"

log "== 7. The mod stop script removes a pid file that holds no process id, and exits 1"
printf 'abc\n' > "$pid_file"
code=0
bash "$mod/scripts/speak-stop.sh" 2>/dev/null || code=$?
[ "$code" = 1 ] || fail "mod stop script exit $code with the pid file abc"
[ ! -e "$pid_file" ] || fail "the pid file abc is still there"
pass "pid file abc removed, exit 1"

log "== 8. The mod stop script kills no process that is not a speech script"
sleep 30 &
other=$!
own_pids="$own_pids $other"
printf '%s\n' "$other" > "$pid_file"
bash "$mod/scripts/speak-stop.sh" || fail "mod stop script exit $? with a stale pid file"
kill -0 "$other" 2>/dev/null || fail "the stop script killed the process $other, which is not a speech script"
[ ! -e "$pid_file" ] || fail "the stale pid file is still there"
kill "$other"
wait "$other" 2>/dev/null || true
pass "process $other not killed, stale pid file removed"

log "== 9. The mod stop script stops a speech of the old speak-reply script"
# A harmless process of this check with speak-reply in its command line; the ": " keeps bash from an exec of sleep.
bash -c 'sleep 30; :' speak-reply &
old_script=$!
own_pids="$own_pids $old_script"
printf '%s\n' "$old_script" > "$pid_file"
bash "$mod/scripts/speak-stop.sh" || fail "mod stop script exit $? with an old speak-reply pid"
wait "$old_script" 2>/dev/null || true
kill -0 "$old_script" 2>/dev/null && fail "the old speak-reply process $old_script still runs"
[ ! -e "$pid_file" ] || fail "the pid file of the old speak-reply process is still there"
pass "old speak-reply process $old_script stopped, pid file removed"

log "ALL CHECKS PASSED"
