#!/usr/bin/env bash
# Speak the text on standard input: one Piper process piped into one pw-play process.
# Arguments: Piper program, voice model file, sample rate, Piper length scale. The mod reads them from the settings and the voice folder.
#
# The pid file contract, shared with the installed speak-stop script:
# the wrapper writes its pid to ${XDG_RUNTIME_DIR:-/tmp}/speak-reply/pid (directory 0700, file 0600).
# speak-stop sends SIGTERM to the children of that pid, then to the wrapper, then removes the file.
# Piper and the player must be direct children of the wrapper, so that pkill --parent reaches them.
set -euo pipefail
umask 077

piper="$1"
model="$2"
rate="$3"
speed="$4"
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
  | pw-play --raw --rate="$rate" --channels=1 --format=s16 - &
wait "$!"
