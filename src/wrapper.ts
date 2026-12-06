/** What one speech needs: the Piper program, the voice model file, its sample rate and the Piper length scale. */
export type SpeechPlan = { piper: string; model: string; sampleRate: number; speed: number }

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
  'piper="$1"',
  'model="$2"',
  'rate="$3"',
  'speed="$4"',
  'text_file="$(mktemp)"',
  'trap \'rm -f "$text_file"\' EXIT',
  'cat > "$text_file"',
  '"$piper" --model "$model" --input-file "$text_file" --length-scale "$speed" --output-raw | pw-play --raw --rate="$rate" --channels=1 --format=s16 -',
].join('\n')

/** The process request that speaks a text with the plan. */
export function speechRequest(plan: SpeechPlan, text: string): SpeechRequest {
  return { argv: ['bash', '-c', SPEECH_SCRIPT, 'speak', plan.piper, plan.model, String(plan.sampleRate), String(plan.speed)], input: text }
}
