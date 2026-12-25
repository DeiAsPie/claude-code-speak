#!/usr/bin/env bash
# Real shell check of scripts/phonon-engine.sh with a fake ptts.
# Usage: bash tests/phonon.check.sh
# Prints a log, and exits non-zero at the first failed check.
set -eu
mod="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp --directory)"
trap 'if [[ -s "$work/slow.pid" ]]; then pkill --pidfile "$work/slow.pid" 2> /dev/null || true; fi; rm --recursive --force "$work"' EXIT

# The same text? The label names it in the log.
expect_same() {
  [[ "$2" = "$1" ]] || fail "$3: $2"
}
# Wait up to 5 seconds until the command fails. At the limit, fail with the label.
wait_until_not() {
  local label="$1" n
  shift
  for ((n = 0; n < 50; n++)); do
    "$@" 2> /dev/null || return 0
    sleep 0.1
  done
  fail "$label"
}
has_files() {
  local found
  found="$(ls --almost-all "$TMPDIR")"
  [[ -n "$found" ]]
}

log() { printf '%s\n' "$*"; }
fail() { log "FAIL: $*"; exit 1; }
pass() { log "pass: $*"; }

export HOME="$work/home"
export XDG_RUNTIME_DIR="$work/run"
export TMPDIR="$work/tmp"
export FAKE="$work"
mkdir --parents "$HOME" "$work/bin" "$XDG_RUNTIME_DIR" "$TMPDIR"
cat > "$work/bin/ptts" <<'EOF'
#!/usr/bin/env bash
# Fake ptts: record the arguments, then write a WAV with a header of 44 bytes and the text as its audio.
# The voice Nobody fails, as an unknown voice does. The voice New works only after one online run, as a voice
# that is not downloaded does. The voice Slow never ends by itself.
printf 'offline=%s %s\n' "${HF_HUB_OFFLINE:-}" "$*" >> "$FAKE/ptts.args"
while [[ "$#" -gt 0 ]]; do
  case "$1" in
    --voice) voice="$2" ;;
    --file) text="$2" ;;
    --output) output="$2" ;;
  esac
  shift
done
if [[ "$voice" = Nobody ]]; then echo "Error: no voice 'Nobody'" >&2; exit 1; fi
if [[ "$voice" = New ]]; then
  if [[ -z "${HF_HUB_OFFLINE:-}" ]]; then : > "$FAKE/downloaded"; fi
  if [[ ! -e "$FAKE/downloaded" ]]; then echo "Error: File not found in local cache" >&2; exit 1; fi
fi
if [[ -n "${text:-}" ]] && ! grep --quiet '[[:alnum:]]' "$text"; then echo "Error: nothing to synthesize: the text is empty" >&2; exit 1; fi
if [[ "$voice" = Slow ]]; then echo "$$" > "$FAKE/slow.pid"; exec sleep 300; fi
{ printf 'RIFF....WAVEfmt ....................data....'; cat "${text:-/dev/null}"; } > "$output"
EOF
cat > "$work/bin/pw-play" <<'EOF'
#!/usr/bin/env bash
exec cat > "$FAKE/played"
EOF
chmod +x "$work/bin/ptts" "$work/bin/pw-play"
export PATH="$work/bin:$PATH"
engine="$mod/scripts/phonon-engine.sh"

log "== 1. Each line goes through its own ptts process, offline, and the audio comes in order with no header"
printf 'One.\nTwo.\n\nThree.' > "$work/text"
"$engine" --model Trevor --input-file "$work/text" --length-scale 1 --output-raw > "$work/raw"
raw="$(cat "$work/raw")"
expect_same $'One.\nTwo.\nThree.' "$raw" "the audio is"
runs="$(wc --lines < "$work/ptts.args")"
expect_same 3 "$runs" "the number of ptts runs is"
offline="$(grep --count 'offline=1 .*--voice Trevor' "$work/ptts.args" || true)"
expect_same 3 "$offline" "the number of offline runs with the voice is"
if grep --quiet duration_delta "$work/ptts.args"; then fail "the normal speed sets a duration_delta"; fi
pass "three lines, in order, offline, at the normal speed"

log "== 2. The length scale becomes the duration_delta of Phonon, in its safe range"
for pair in 0.9=-0.20 0.8=-0.40 0.3=-0.40 1.1=0.20 3=0.50; do
  : > "$work/ptts.args"
  "$engine" --model Trevor --input-file "$work/text" --length-scale "${pair%%=*}" --output-raw > /dev/null
  grep --quiet -- "--condition duration_delta=${pair#*=} " "$work/ptts.args" || fail "scale ${pair%%=*} does not give ${pair#*=}"
done
pass "0.9, 0.8, 0.3, 1.1 and 3"

log "== 3. A failure of ptts gives exit code 4, also through the wrapper"
code=0
"$engine" --model Nobody --input-file "$work/text" --length-scale 1 --output-raw > /dev/null 2> "$work/error" || code=$?
[[ "$code" = 4 ]] || fail "the exit code is $code, not 4"
grep --quiet "no voice 'Nobody'" "$work/error" || fail "the reason is not on standard error"
code=0
printf 'Hello.' | bash "$mod/scripts/speak-wrapper.sh" --engine "$engine" --model Nobody --sample-rate 24000 --length-scale 1 --player pw-play 2> /dev/null || code=$?
[[ "$code" = 4 ]] || fail "the exit code of the wrapper is $code, not 4"
pass "exit code 4 from the engine and from the wrapper"

log "== 4. The wrapper plays the audio of Phonon"
printf 'One.\nTwo.' | bash "$mod/scripts/speak-wrapper.sh" --engine "$engine" --model Trevor --sample-rate 24000 --length-scale 1 --player pw-play
played="$(cat "$work/played")"
expect_same $'One.\nTwo.' "$played" "the player got"
pass "the player got both lines"

log "== 5. A stop also ends ptts, which is no child of the wrapper, and leaves no file"
printf 'Hello.' | bash "$mod/scripts/speak-wrapper.sh" --engine "$engine" --model Slow --sample-rate 24000 --length-scale 1 --player pw-play &
wrapper=$!
wait_until_not "the fake ptts did not start" test ! -s "$work/slow.pid"
slow="$(cat "$work/slow.pid")"
kill -0 "$slow" || fail "the fake ptts does not run"
bash "$mod/scripts/speak-stop.sh"
wait "$wrapper" 2> /dev/null || true
wait_until_not "ptts still runs after the stop" kill -0 "$slow"
wait_until_not "temporary files are left" has_files
pass "ptts ended and no temporary file is left"

log "== 6. A missing argument exits 2 with one usage line"
code=0
error="$("$engine" --model Trevor 2>&1 > /dev/null)" || code=$?
lines="$(printf '%s\n' "$error" | wc --lines)"
[[ "$code" = 2 && "$lines" = 1 ]] || fail "exit code $code: $error"
pass "exit code 2"
log "== 7. A new voice downloads one time, and the online run does not hold the text of the reply"
: > "$work/ptts.args"
"$engine" --model New --input-file "$work/text" --length-scale 1 --output-raw > "$work/raw" 2> "$work/error"
raw="$(cat "$work/raw")"
expect_same $'One.\nTwo.\nThree.' "$raw" "the audio is"
grep --quiet "phonon-engine: downloading the voice New" "$work/error" || fail "no line tells about the download"
online="$(grep 'offline= ' "$work/ptts.args")"
case "$online" in
  *--file* | *$'\n'*) fail "the online run is: $online" ;;
  *' Ready.') pass "one online run, with the fixed word only" ;;
  *) fail "the online run is: $online" ;;
esac
log "== 8. A line that ptts cannot read is skipped, with no download"
printf ':)\nOne.\n()\nTwo.' > "$work/text"
: > "$work/ptts.args"
"$engine" --model Trevor --input-file "$work/text" --length-scale 1 --output-raw > "$work/raw" 2> "$work/error" || fail "the exit code is $?"
raw="$(cat "$work/raw")"
expect_same $'One.\nTwo.' "$raw" "the audio is"
if grep --quiet 'offline= ' "$work/ptts.args"; then fail "an online run started"; fi
pass "the other lines play, and no online run starts"
log "ALL CHECKS PASSED"
