import type { CommandRunResult, EngineInterface, On, PluginOptions } from 'claude-code'

import { NO_SAVED_REPLY_TEXT, parseSpeakArgs, statusText, USAGE_TEXT } from '../../src/speak-args'
import type { SpeakCommand } from '../../src/speak-args'
import { getAutoSpeak } from '../auto-speak'
import { readLastReply } from '../saved-reply'
import { startSpeech, stopSpeech } from '../speech'

/** The output of /speak: for the user only, never in a model request. */
const shown = (text?: string): CommandRunResult => (text === undefined ? { isTextDisplayOnly: true } : { text, isTextDisplayOnly: true })

/** Do one /speak subcommand; the text to show, or undefined for none. */
async function run($: EngineInterface, command: SpeakCommand, options: PluginOptions): Promise<string | undefined> {
  switch (command.kind) {
    case 'last': {
      const text = await readLastReply($)
      if (text === undefined) return NO_SAVED_REPLY_TEXT
      await startSpeech($, { id: 'last', text }, options)
      return undefined
    }
    case 'stop':
      // The same stop as the speaker control: one speaker at a time, through the pid file.
      await stopSpeech($)
      return undefined
    case 'status':
      return statusText(await getAutoSpeak($))
    case 'on':
    case 'off':
      // Ticket #8 builds auto-speak: it replaces this answer with setAutoSpeak and its own text.
      return `/speak ${command.kind} is not built yet.`
    case 'usage':
      return USAGE_TEXT
  }
}

/** The /speak command: last, stop and status; on and off come with ticket #8. */
export const registerSpeakCommand = (on: On, options: PluginOptions): void => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'speak', description: 'Speak a reply: last, on, off, stop, status', argumentHint: 'last|on|off|stop|status' })
    return next(e)
  })

  on('command.run', { command: 'speak' }, async ($, e) => shown(await run($, parseSpeakArgs(e.args), options)))
}
