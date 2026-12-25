#!/usr/bin/env bash
# Run Phonon (the program ptts) with the command line of Piper, so that speak-wrapper.sh can use either engine.
# Arguments: --model VOICE --input-file FILE --length-scale SCALE --output-raw. VOICE is the name of a Phonon voice.
# Raw audio goes to standard output: 24000 Hz, one channel, signed 16-bit.
#
# ptts writes its audio only when the whole text is ready. So each line of the file goes through its own ptts process,
# and the next line is made while the audio of this one plays. The mod puts a few sentences on each line.
#
# ptts speaks offline. Only when the first line fails does it run online one time, to download the voice and the model.
# That run speaks a fixed word, so the text of a reply is never part of an online run.
# Exit code 4: ptts failed, also after the download.
set -euo pipefail
umask 077

usage() {
  printf 'Usage: phonon-engine.sh --model VOICE --input-file FILE --length-scale SCALE --output-raw\n' >&2
  exit 2
}

voice=''
text_file=''
scale=''
while [[ "$#" -gt 0 ]]; do
  case "$1" in
    --output-raw) shift; continue ;;
    *) ;;
  esac
  [[ "$#" -ge 2 ]] || usage
  case "$1" in
    --model) voice="$2" ;;
    --input-file) text_file="$2" ;;
    --length-scale) scale="$2" ;;
    *) usage ;;
  esac
  shift 2
done
[[ -n "$voice" ]] && [[ -n "$text_file" ]] && [[ -n "$scale" ]] || usage

export HF_HUB_OFFLINE=1
# More than 8 threads made ptts slower on a processor with 18 threads.
threads="$(nproc)"
if [[ "$threads" -gt 8 ]]; then threads=8; fi
ptts_args=(--lang en --quant q8 --threads "$threads" --voice "$voice")
# Phonon sets the speed with duration_delta, not with a length scale. Measured with the voices Trevor and
# Spencer, two times the change of the length gives nearly the wanted speed: 1.2 gives 1.19 to 1.22, 0.8 gives 0.81 to 0.83.
# The limits are a speed of 0.8 and about 1.2, because a larger delta makes the speech less reliable.
delta="$(LC_ALL=C awk -v scale="$scale" 'BEGIN {
  delta = (scale - 1) * 2
  if (delta < -0.4) delta = -0.4
  if (delta > 0.5) delta = 0.5
  printf "%.2f", delta
}')"
case "$delta" in
  0.00 | -0.00) ;;
  *) ptts_args+=("--condition" "duration_delta=$delta") ;;
esac

work=''
maker=''
# shellcheck disable=SC2329 # the EXIT trap runs it
finish() {
  if [[ -n "$maker" ]]; then
    kill "$maker" 2>/dev/null || true
    wait "$maker" 2>/dev/null || true
  fi
  if [[ -n "$work" ]]; then rm --recursive --force "$work"; fi
}
trap finish EXIT
trap 'trap "" TERM INT HUP; exit 143' TERM INT HUP
work="$(mktemp --directory)"

# Run one command and wait for it. Sets code to its exit code. The TERM trap of make_audio stops the child.
run() {
  "$@" > /dev/null 2> "$work/log" &
  child=$!
  code=0
  wait "$child" || code=$?
  child=''
}

# Make one WAV file for each line, in order. The file gets its final name when it is complete.
# The file "end" tells that no more files come.
make_audio() {
  local number=0 line child='' code=0 may_download=yes
  trap 'if [[ -n "$child" ]]; then kill "$child" 2>/dev/null || true; fi; exit 143' TERM
  while IFS= read -r line || [[ -n "$line" ]]; do
    [[ -n "$line" ]] || continue
    printf '%s\n' "$line" > "$work/line.txt"
    run ptts "${ptts_args[@]}" --file "$work/line.txt" --output "$work/part.wav"
    # A line with nothing to say, such as a lone symbol, makes no audio. That is no failure of the voice.
    if [[ "$code" != 0 ]] && grep --quiet 'nothing to synthesize' "$work/log"; then continue; fi
    if [[ "$code" != 0 && "$may_download" = yes ]]; then
      # The first use of a voice: get it with one online run that speaks a fixed word, then speak offline again.
      # The mod shows a message when it reads this line.
      printf 'phonon-engine: downloading the voice %s\n' "$voice" >&2
      run env --unset=HF_HUB_OFFLINE ptts "${ptts_args[@]}" --output "$work/part.wav" "Ready."
      if [[ "$code" = 0 ]]; then
        run ptts "${ptts_args[@]}" --file "$work/line.txt" --output "$work/part.wav"
      fi
    fi
    if [[ "$code" != 0 ]]; then
      tail --lines=3 "$work/log" >&2
      : > "$work/end"
      return 4
    fi
    may_download=''
    mv "$work/part.wav" "$work/$number.wav"
    number=$((number + 1))
  done < "$text_file"
  : > "$work/end"
}
make_audio &
maker=$!

number=0
while :; do
  # Look for the end before the file: a file that came before the end is then never missed.
  ended=''
  if [[ -e "$work/end" ]]; then ended=yes; fi
  wav="$work/$number.wav"
  if [[ -e "$wav" ]]; then
    # The WAV header of ptts is 44 bytes, with the word data at byte 36.
    mark="$(head --bytes=40 "$wav" | tail --bytes=4)"
    [[ "$mark" = data ]] || exit 4
    # In the background, so that the TERM trap runs at once and not after the audio.
    tail --bytes=+45 "$wav" &
    wait "$!"
    rm --force "$wav"
    number=$((number + 1))
  elif [[ -n "$ended" ]]; then
    break
  else
    sleep 0.02
  fi
done
code=0
wait "$maker" || code=$?
maker=''
exit "$code"
