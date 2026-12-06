import type { EngineInterface, On, PluginOptions } from 'claude-code'

import type { Reply } from '../types'

/** Is auto-speak on? Ticket #8 fills it; now it is always off. */
export async function getAutoSpeak(_$: EngineInterface): Promise<boolean> {
  return false
}

/** Set auto-speak. Ticket #8 fills it; now it does nothing. */
export async function setAutoSpeak(_$: EngineInterface, _isOn: boolean): Promise<void> {}

/** Called after each finished reply is kept. Ticket #8 starts the speech here when auto-speak is on. */
export async function afterReply(_$: EngineInterface, _reply: Reply, _options: PluginOptions): Promise<void> {}

/** Hooks of auto-speak. Ticket #8 may add some; now there are none. */
export const registerAutoSpeak = (_on: On, _options: PluginOptions): void => {}
