#!/usr/bin/env bash
# Speak the text on standard input: one Piper process piped into one player process (pw-play).
# Named arguments, in any order: --piper PROGRAM --model FILE --sample-rate RATE --length-scale SCALE --player PROGRAM.
# The mod gives them from the settings, the voice folder and the player name.
#
# The pid file contract, shared with scripts/speak-stop.sh:
# the wrapper writes its pid to ${XDG_RUNTIME_DIR:-/tmp}/speak-reply/pid (directory 0700, file 0600).
# speak-stop.sh sends SIGTERM to the children of that pid, then to the wrapper, then removes the file.
# Piper and the player must be direct children of the wrapper, so that pkill --parent reaches them.
set -euo pipefail
umask 077

usage() {
  printf 'Usage: speak-wrapper.sh --piper PROGRAM --model FILE --sample-rate RATE --length-scale SCALE --player PROGRAM < text\n' >&2
  exit 2
}

piper=''
model=''
rate=''
speed=''
player=''
while [ "$#" -gt 0 ]; do
  [ "$#" -ge 2 ] || usage
  case "$1" in
    --piper) piper="$2" ;;
    --model) model="$2" ;;
    --sample-rate) rate="$2" ;;
    --length-scale) speed="$2" ;;
    --player) player="$2" ;;
    *) usage ;;
  esac
  shift 2
done
[ -n "$piper" ] && [ -n "$model" ] && [ -n "$rate" ] && [ -n "$speed" ] && [ -n "$player" ] || usage

run_dir="${XDG_RUNTIME_DIR:-/tmp}/speak-reply"
pid_file="$run_dir/pid"

text_file=""

# At exit, remove the pid file only if it still holds this pid: a newer speech may own it now.
# The trap is set before mktemp, so a stop between them leaves no text file.
finish() {
  if [ -n "$text_file" ]; then rm --force "$text_file"; fi
  if [ "$(cat "$pid_file" 2>/dev/null || true)" = "$$" ]; then rm --force "$pid_file"; fi
}
trap finish EXIT
text_file="$(mktemp)"
# A stop that reaches only the wrapper also ends Piper and the player.
trap 'pkill --parent $$ || true; exit 143' TERM INT HUP

mkdir --parents "$run_dir"
chmod 700 "$run_dir"
printf '%s\n' "$$" > "$pid_file.$$"
mv --force "$pid_file.$$" "$pid_file"

cat > "$text_file"

# The pipeline runs in the background so that the TERM trap runs at once, not after the pipeline ends.
"$piper" --model "$model" --input-file "$text_file" --length-scale "$speed" --output-raw \
  | "$player" --raw --rate="$rate" --channels=1 --format=s16 - &
wait "$!"
