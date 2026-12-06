#!/usr/bin/env bash
# Speak the text on standard input: one Piper process piped into one pw-play process.
# Arguments: voice name (empty means the first voice found), Piper length scale.
#
# The pid file contract, shared with the installed speak-stop script:
# the wrapper writes its pid to ${XDG_RUNTIME_DIR:-/tmp}/speak-reply/pid (directory 0700, file 0600).
# speak-stop sends SIGTERM to the children of that pid, then to the wrapper, then removes the file.
# Piper and the player must be direct children of the wrapper, so that pkill --parent reaches them.
set -eu
umask 077

voice="${1:-}"
speed="${2:-1}"
run_dir="${XDG_RUNTIME_DIR:-/tmp}/speak-reply"
pid_file="$run_dir/pid"
voice_dir="$HOME/.local/share/piper-voices"

text_file="$(mktemp)"

# At exit, remove the pid file only if it still holds this pid: a newer speech may own it now.
finish() {
  rm -f "$text_file"
  if [ "$(cat "$pid_file" 2>/dev/null || true)" = "$$" ]; then rm -f "$pid_file"; fi
}
trap finish EXIT
# A stop that reaches only the wrapper also ends Piper and the player.
trap 'pkill --parent $$ || true; exit 143' TERM INT HUP

mkdir -p "$run_dir"
chmod 700 "$run_dir"
printf '%s\n' "$$" > "$pid_file.$$"
mv -f "$pid_file.$$" "$pid_file"

cat > "$text_file"

if [ -z "$voice" ]; then voice="$(basename "$(ls "$voice_dir"/*.onnx 2>/dev/null | head -n 1)" .onnx)"; fi
model="$voice_dir/$voice.onnx"
rate="$(sed -n 's/.*"sample_rate": *\([0-9][0-9]*\).*/\1/p' "$model.json" 2>/dev/null | head -n 1)"

# The pipeline runs in the background so that the TERM trap runs at once, not after the pipeline ends.
"$HOME/.local/bin/piper" --model "$model" --input-file "$text_file" --length-scale "$speed" --output-raw \
  | pw-play --raw --rate="${rate:-22050}" --channels=1 --format=s16 - &
wait "$!"
