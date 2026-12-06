import { atom, read, update } from 'claude-code'
import type { EngineInterface, PluginOptions } from 'claude-code'

import { prepareSpeech } from '../src/prepare'
import { speechRequest } from '../src/wrapper'
import { speechPlan } from './voices'

// The state library reads each atom from a const of the file that uses it.
const speaking = atom({ plugin: 'speak', key: 'speaking' } as const, null as string | null, { shape: 'speaking-1' })

/** Start one speech of a reply. The speaker control, /speak and auto-speak use it. */
export async function startSpeech($: EngineInterface, reply: { id: string; text: string }, options: PluginOptions): Promise<void> {
  const text = prepareSpeech(reply.text, Number(options.maxChars))
  if (text === '') return

  const planned = await speechPlan($, options)
  if (!planned.ok) {
    $.ui.toast(planned.message)
    return
  }

  await update($, speaking, () => reply.id)
  // The child lives as long as this loop, so the loop runs after the hook returns.
  void (async () => {
    try {
      for await (const piece of $.process.spawn(speechRequest(planned.plan, text))) void piece
    } finally {
      await update($, speaking, now => (now === reply.id ? null : now))
    }
  })()
}

/**
 * The press on a speaker control. One speaker at a time: while a speech plays, a press starts no other speech.
 * Ticket #3 makes a press on the speaking control stop the speech.
 */
export async function toggleSpeech($: EngineInterface, reply: { id: string; text: string }, options: PluginOptions): Promise<void> {
  if ((await read($, speaking)) !== null) return

  await startSpeech($, reply, options)
}
