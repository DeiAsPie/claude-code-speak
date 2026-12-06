import { expect, test } from 'claude-code/testing'

import { machine, reply, speak, speechEnd } from './support'

test('tracer bullet: with auto-speak on, a finished turn starts one speech', async ($, on) => {
  const seen = machine(on)
  await reply($, 't1', 'b1', 'First reply.')
  await speak($, 'on')

  await reply($, 't2', 'b2', 'Second reply.')
  await speechEnd()

  expect(seen.spoken).toEqual(['Second reply.'])
})
