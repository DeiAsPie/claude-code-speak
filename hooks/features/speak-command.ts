import type { On, PluginOptions } from 'claude-code'

import { parseSpeakArgs } from '../../src/speak-args'
import { readLastReply } from '../saved-reply'
import { startSpeech } from '../speech'

/** The /speak command: last, stop and status. */
export const registerSpeakCommand = (on: On, options: PluginOptions): void => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'speak', description: 'Speak a reply: last, on, off, stop, status', argumentHint: 'last|on|off|stop|status' })
    return next(e)
  })

  on('command.run', { command: 'speak' }, async ($, e) => {
    const command = parseSpeakArgs(e.args)
    if (command.kind === 'last') {
      const text = await readLastReply($)
      if (text !== undefined) await startSpeech($, { id: 'last', text }, options)
    }
    return { isTextDisplayOnly: true }
  })
}
