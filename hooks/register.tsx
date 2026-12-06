import type { Register } from 'claude-code'

import { registerAutoSpeak } from './auto-speak'
import { registerCollect } from './features/collect'
import { registerControl } from './features/control'
import { registerSpeakCommand } from './features/speak-command'

export const register: Register = (on, options) => {
  registerCollect(on, options)
  registerControl(on, options)
  registerSpeakCommand(on, options)
  registerAutoSpeak(on, options)
}
