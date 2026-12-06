import type { PluginOptions } from 'claude-code'

import type { SpeechPlan } from '../src/wrapper'

/**
 * The voice and the speed from the settings. Ticket #5 lists the voice folder, checks the voice and reads the sample rate;
 * now an empty voice lets the speech script take the first voice found.
 */
export function speechPlan(options: PluginOptions): SpeechPlan {
  const speed = Number(options.speed)

  return { voice: String(options.voice ?? ''), speed: Number.isFinite(speed) && speed > 0 ? speed : 1 }
}
