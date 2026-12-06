/** What one speech needs: the voice name (empty means the first voice found) and the Piper length scale. */
export type SpeechPlan = { voice: string; speed: number }

/** One process request: the command and the text on its standard input. */
export type SpeechRequest = { argv: string[]; input: string }

/**
 * The process request that speaks a text with the plan, through the wrapper script at the given path.
 * The wrapper runs one short-lived Piper process piped into one pw-play process and keeps the shared pid file.
 */
export function speechRequest(plan: SpeechPlan, text: string, wrapper: string): SpeechRequest {
  return { argv: ['bash', wrapper, plan.voice, String(plan.speed)], input: text }
}
