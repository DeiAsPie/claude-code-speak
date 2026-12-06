import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { append, bottoms, completeTurn, row, startTurn, text } from './support'

type On = Parameters<Parameters<typeof test>[1]>[1]

/** Finish a reply of one block, press its speaker control, and return the text that the fake Piper receives. */
async function spoken($: Engine, on: On, reply: string): Promise<string | undefined> {
  const seen = bottoms(on)
  await startTurn($)
  await $.session.append(append('b1', [text(reply)]))
  await completeTurn($)

  const last = await $.ui.mount(row('b1', reply))
  await last.press({ key: 'speak' })
  await last.unmount()
  expect(seen.spawns).toHaveLength(1)
  return seen.spawns[0]?.input
}

test('a path is spoken as its file name', async ($, on) => {
  const reply = 'Edit /home/user/Downloads/claude-code-speak/main/hooks/register.tsx and ~/.claude/settings.json then see src/a.ts.'
  expect(await spoken($, on, reply)).toBe('Edit register.tsx and settings.json then see a.ts.')
})
