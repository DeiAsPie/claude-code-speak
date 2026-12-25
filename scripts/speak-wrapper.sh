#!/usr/bin/env bash
# Speak the text on standard input: one engine process piped into one player process (pw-play).
# Named arguments, in any order: --engine PROGRAM --model VOICE --sample-rate RATE --length-scale SCALE --player PROGRAM.
# The engine is Piper, or scripts/phonon-engine.sh, which takes the same arguments. The model is the voice file of Piper or the voice name of Phonon.
#
# The wrapper writes its pid to the pid file that scripts/speak-pid-rule.sh names.
# speak-stop.sh sends SIGTERM to the children of that pid, then to the wrapper, then removes the file.
# The engine and the player must be direct children of the wrapper, so that pkill --parent reaches them.
set -euo pipefail
umask 077
# shellcheck source-path=SCRIPTDIR source=speak-pid-rule.sh
. "$(dirname "${BASH_SOURCE[0]}")/speak-pid-rule.sh"

usage() {
  printf 'Usage: speak-wrapper.sh --engine PROGRAM --model VOICE --sample-rate RATE --length-scale SCALE --player PROGRAM < text\n' >&2
  exit 2
}

engine=''
model=''
rate=''
speed=''
player=''
while [ "$#" -gt 0 ]; do
  [ "$#" -ge 2 ] || usage
  case "$1" in
    --engine) engine="$2" ;;
    --model) model="$2" ;;
    --sample-rate) rate="$2" ;;
    --length-scale) speed="$2" ;;
    --player) player="$2" ;;
    *) usage ;;
  esac
  shift 2
done
[[ -n "$engine" ]] && [[ -n "$model" ]] && [[ -n "$rate" ]] && [[ -n "$speed" ]] && [[ -n "$player" ]] || usage

text_file=""

# At exit, remove the pid file only if it still holds this pid: a newer speech may own it now.
# The trap is set before mktemp, so a stop between them leaves no text file.
finish() {
  if [ -n "$text_file" ]; then rm --force "$text_file"; fi
  # Under the lock, so that a newer wrapper cannot write its pid between the check and the removal.
  speak_lock
  if [ "$(cat "$speak_pid_file" 2>/dev/null || true)" = "$$" ]; then rm --force "$speak_pid_file"; fi
}
trap finish EXIT
text_file="$(mktemp)"
# A stop that reaches only the wrapper also ends the engine and the player.
# The handler runs finish itself: a stop that lands while the EXIT trap starts makes this exit skip that trap.
trap 'trap "" TERM INT HUP; pkill --parent $$ || true; finish; exit 143' TERM INT HUP

mkdir --parents "$speak_run_dir"
chmod 700 "$speak_run_dir"
# Under one lock: end a wrapper that started just before and that no stop has reached, then write the own pid.
speak_lock
old="$(cat "$speak_pid_file" 2> /dev/null || true)"
# shellcheck disable=SC2310 # both functions only answer yes or no
if speak_is_plain_id "$old" && speak_is_wrapper "$old"; then speak_end_wrapper "$old"; fi
printf '%s\n' "$$" > "$speak_pid_file.$$"
mv --force "$speak_pid_file.$$" "$speak_pid_file"
speak_unlock
# The mod reads this line: from now on, a stop finds this wrapper.
printf 'speak-wrapper: started\n' >&2

cat > "$text_file"

# The pipeline runs in the background so that the TERM trap runs at once, not after the pipeline ends.
"$engine" --model "$model" --input-file "$text_file" --length-scale "$speed" --output-raw \
  | "$player" --raw --rate="$rate" --channels=1 --format=s16 - &
wait "$!"
