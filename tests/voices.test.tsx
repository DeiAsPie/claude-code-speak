import { expect, test } from 'claude-code/testing'
import type { Engine } from 'claude-code/testing'

import { append, bottoms, completeTurn, row, startTurn, text, voiceSettings } from './support'

/** A finished reply, then one press on its speaker control. */
async function pressAfterReply($: Engine): Promise<void> {
  await startTurn($)
  await $.session.append(append('b1', [text('Hello there.')]))
  await completeTurn($)
  const last = await $.ui.mount(row('b1', 'Hello there.'))
  await last.press({ key: 'speak' })
  await last.unmount()
}

/** The arguments of the speech chain that the fake Piper got. */
const chain = (argv: readonly string[] | undefined) => (argv ?? []).join(' ')

test('an empty voice setting speaks with the first voice found and its sample rate', async ($, on) => {
  const seen = bottoms(on, {
    voiceFiles: ['en_US-mike-medium.onnx.json', 'en_US-mike-medium.onnx', 'en_GB-alan-low.onnx', 'en_GB-alan-low.onnx.json', 'current', 'speed'],
    settings: { 'en_GB-alan-low': voiceSettings(16000), 'en_US-mike-medium': voiceSettings(22050) },
  })
  await pressAfterReply($)

  expect(seen.spawns).toHaveLength(1)
  expect(chain(seen.spawns[0]?.argv)).toContain('/home/u/.local/share/piper-voices/en_GB-alan-low.onnx')
  expect(seen.spawns[0]?.argv).toContain('16000')
})
