/** What one speech needs: the Piper program, the voice model file, its sample rate and the Piper length scale. */
export type SpeechPlan = { piper: string; model: string; sampleRate: number; speed: number }

/** One process request: the command and the text on its standard input. */
export type SpeechRequest = { argv: string[]; input: string }

/**
 * The process request that speaks a text with the plan, through the wrapper script at the given path.
 * The wrapper runs one short-lived Piper process piped into one pw-play process and keeps the shared pid file.
 */
export function speechRequest(plan: SpeechPlan, text: string, wrapper: string): SpeechRequest {
  return { argv: ['bash', wrapper, plan.piper, plan.model, String(plan.sampleRate), String(plan.speed)], input: text }
}
