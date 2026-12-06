import type { On, PluginOptions } from 'claude-code'

/** The /speak command. Ticket #7 registers and answers it; now there are no hooks. */
export const registerSpeakCommand = (_on: On, _options: PluginOptions): void => {}
