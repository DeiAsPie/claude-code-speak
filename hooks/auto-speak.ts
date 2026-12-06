import type { EngineInterface, On, PluginOptions } from 'claude-code'

import type { Reply } from '../types'
import { stateDir } from './saved-reply'
import { script, startSpeech } from './speech'

/** The file that keeps auto-speak across sessions, in the private state folder. It holds "on" or "off". */
async function autoSpeakFile($: EngineInterface): Promise<string> {
  return `${await stateDir($)}/auto-speak`
}

/** Is auto-speak on? Off by default: a missing file, or any text but "on", is off. */
export async function getAutoSpeak($: EngineInterface): Promise<boolean> {
  const found = await $.fs.read(await autoSpeakFile($)).catch(() => undefined)
  return typeof found === 'string' && found.trim() === 'on'
}

/** Set auto-speak and keep it across sessions: the directory has mode 0700 and the file mode 0600. */
export async function setAutoSpeak($: EngineInterface, isOn: boolean): Promise<void> {
  await $.process.run(['bash', await script($, 'save-reply.sh'), await stateDir($), await autoSpeakFile($)], { stdin: isOn ? 'on' : 'off' })
}

/** Called after each finished reply is kept: with auto-speak on, start its speech. One speaker at a time: startSpeech stops the old speech first. */
export async function afterReply($: EngineInterface, reply: Reply, options: PluginOptions): Promise<void> {
  if (await getAutoSpeak($)) await startSpeech($, { id: reply.id, text: reply.text }, options)
}

/** Hooks of auto-speak: none, because collect calls afterReply after it keeps the reply. */
export const registerAutoSpeak = (_on: On, _options: PluginOptions): void => {}
