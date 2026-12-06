import type { EngineInterface } from 'claude-code'

/** Save the text of the last reply in a private file. Ticket #7 fills it; now it does nothing. */
export async function saveLastReply(_$: EngineInterface, _text: string): Promise<void> {}

/** Read the saved last reply. Ticket #7 fills it; now there is none. */
export async function readLastReply(_$: EngineInterface): Promise<string | undefined> {
  return undefined
}
