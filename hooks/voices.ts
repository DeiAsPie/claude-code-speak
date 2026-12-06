import type { EngineInterface, PluginOptions } from 'claude-code'

import { chooseVoice, parseSampleRate, parseSpeed, piperPath, voiceDir, voiceNames } from '../src/voices'
import type { SpeechPlan } from '../src/wrapper'

/** The speech plan, or the message that tells why no speech can start. */
export type Planned = { ok: true; plan: SpeechPlan } | { ok: false; message: string }

/**
 * Make the speech plan from the settings and the voice folder.
 * The voice list comes from the voice folder only; no voice is downloaded.
 */
export async function speechPlan($: EngineInterface, options: PluginOptions): Promise<Planned> {
  const home = (await $.env.get('HOME')) ?? ''
  const dir = voiceDir(home)
  const files = await $.fs.list(dir).then(
    entries => entries.map(entry => entry.name),
    () => [],
  )
  const choice = chooseVoice(voiceNames(files), String(options.voice ?? ''))
  if (!('voice' in choice)) return { ok: false, message: '' }

  const model = `${dir}/${choice.voice}.onnx`
  const settings = await $.fs.read(`${model}.json`).then(
    found => (typeof found === 'string' ? found : undefined),
    () => undefined,
  )

  return { ok: true, plan: { piper: piperPath(home), model, sampleRate: parseSampleRate(settings), speed: parseSpeed(options.speed) } }
}
