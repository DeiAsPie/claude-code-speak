import { atom, read, update } from 'claude-code'
import type { EngineInterface, PluginOptions } from 'claude-code'

import { prepareSpeech } from '../src/prepare'
import { speechRequest } from '../src/wrapper'
import { speechPlan } from './voices'

// The state library reads each atom from a const of the file that uses it.
const speaking = atom({ plugin: 'speak', key: 'speaking' } as const, null as string | null, { shape: 'speaking-1' })

/** The path of a script of the mod. */
export async function script($: EngineInterface, name: string): Promise<string> {
  const root = (await $.process.hookEnv()).CLAUDE_PLUGIN_ROOT
  if (root === undefined) throw new Error('speak: CLAUDE_PLUGIN_ROOT is not set')

  return `${root}/scripts/${name}`
}

/** Stop the speech that plays now, with its whole process chain. It also stops a speech of the old speak-reply script. */
export async function stopSpeech($: EngineInterface): Promise<void> {
  await $.process.run(['bash', await script($, 'speak-stop.sh')])
  await update($, speaking, () => null)
}

/** Start one speech of a reply. One speaker at a time: the old speech stops first. */
export async function startSpeech($: EngineInterface, reply: { id: string; text: string }, options: PluginOptions): Promise<void> {
  const text = prepareSpeech(reply.text, Number(options.maxChars))
  if (text === '') return

  // Check the settings, the voice, Piper and the player first: a missing one shows a toast and starts no process.
  const planned = await speechPlan($, options)
  if (!planned.ok) {
    $.ui.toast(planned.message)
    return
  }

  await stopSpeech($)
  const request = speechRequest(planned.plan, text, await script($, 'speak-wrapper.sh'))
  await update($, speaking, () => reply.id)
  // The child lives as long as this loop, so the loop runs after the hook returns.
  void (async () => {
    try {
      for await (const piece of $.process.spawn(request)) void piece
    } finally {
      await update($, speaking, now => (now === reply.id ? null : now))
    }
  })()
}

/** The press on a speaker control: a press on the speaking control stops the speech, any other press starts one. */
export async function toggleSpeech($: EngineInterface, reply: { id: string; text: string }, options: PluginOptions): Promise<void> {
  if ((await read($, speaking)) === reply.id) await stopSpeech($)
  else await startSpeech($, reply, options)
}
