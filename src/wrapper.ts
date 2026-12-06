/** What one speech needs: the voice name (empty means the first voice found) and the Piper length scale. */
export type SpeechPlan = { voice: string; speed: number }

/** One process request: the command and the text on its standard input. */
export type SpeechRequest = { argv: string[]; input: string }

/**
 * The speech chain: one short-lived Piper process piped into one pw-play process.
 * The text comes on standard input and goes to a private temporary file for Piper.
 * Ticket #3 moves this script to scripts/speak-wrapper.sh and adds the pid file.
 */
const SPEECH_SCRIPT = [
  'set -eu',
  'umask 077',
  'voice_dir="$HOME/.local/share/piper-voices"',
  'voice="$1"',
  'speed="$2"',
  'if [ -z "$voice" ]; then voice="$(basename "$(ls "$voice_dir"/*.onnx 2>/dev/null | head -n 1)" .onnx)"; fi',
  'model="$voice_dir/$voice.onnx"',
  'rate="$(sed -n \'s/.*"sample_rate": *\\([0-9][0-9]*\\).*/\\1/p\' "$model.json" 2>/dev/null | head -n 1)"',
  'text_file="$(mktemp)"',
  'trap \'rm -f "$text_file"\' EXIT',
  'cat > "$text_file"',
  '"$HOME/.local/bin/piper" --model "$model" --input-file "$text_file" --length-scale "$speed" --output-raw | pw-play --raw --rate="${rate:-22050}" --channels=1 --format=s16 -',
].join('\n')

/** The process request that speaks a text with the plan. */
export function speechRequest(plan: SpeechPlan, text: string): SpeechRequest {
  return { argv: ['bash', '-c', SPEECH_SCRIPT, 'speak', plan.voice, String(plan.speed)], input: text }
}
