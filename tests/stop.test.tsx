import { expect, test } from 'claude-code/testing'
import type { TestBody } from 'claude-code/testing'

import { fromModRoot, later, reply, row, SAVE_SCRIPT, speak, speechEnd } from './support'

type On = Parameters<TestBody>[1]

const SPEAKER = '\u{F057E} Speak'
const STOP = '\u{F04DB} Stop'

/** The text of the speaker control's button: the speak label, or the stop label while speech plays. */
const buttonText = async (control: { find: (query: { type: 'Button'; key: 'speak' }) => Promise<{ text: string } | null | undefined> }) =>
  (await control.find({ type: 'Button', key: 'speak' }))?.text

/**
 * Bottoms where a speech plays until a stop: the fake wrapper holds its process open
 * until the stop script runs, as the real one does until speak-stop ends its chain.
 * calls records each process the mod starts, in order.
 * The stop script returns stopLagMs after the speech process ended.
 */
function playingBottoms(on: On, endDelayMs?: number, stopLagMs = 0): { calls: string[]; toasts: string[] } {
  const calls: string[] = []
  const toasts: string[] = []
  let release: (() => void)[] = []
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('command.register', () => ({ value: { command: 'speak' } }))
  on('env.get', (_, e) => ({ value: e.name === 'HOME' ? '/home/u' : undefined }))
  // One voice, Piper and the player are installed, so the speech plan is ready.
  on('fs.list', () => ({ value: [{ name: 'en_US-mike-medium.onnx', kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false }] }))
  on('fs.read', () => ({ value: JSON.stringify({ audio: { sample_rate: 22050 } }) }))
  on('fs.exists', () => ({ value: true }))
  on('ui.toast', (_, e) => {
    toasts.push(String((e as { text?: unknown }).text))
    return { value: undefined }
  })
  on('process.run', async (_, e) => {
    const argv = fromModRoot(e.argv)
    // The check for the player and the save of the reply are not a stop: they end no speech.
    if (argv.join(' ').includes('command -v') || argv[1] === SAVE_SCRIPT) return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    calls.push(`run ${argv.join(' ')}`)
    const ending = release
    release = []
    for (const done of ending) {
      if (endDelayMs === undefined) done()
      else later(endDelayMs, done)
    }
    if (stopLagMs > 0) await new Promise<void>(done => later(stopLagMs, done))
    return { value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('process.spawn', async function* (_, e) {
    calls.push(`spawn ${fromModRoot(e.argv).join(' ')} <- ${e.input ?? ''}`)
    await new Promise<void>(done => release.push(done))
    return { value: { code: 143, signal: null } }
  })
  return { calls, toasts }
}

const STOP_RUN = 'run bash /mod/scripts/speak-stop.sh'

test('a second press stops the speech; the label shows a stop glyph while speech plays', async ($, on) => {
  const { calls, toasts } = playingBottoms(on)
  await reply($, 't1', 'b1', 'Only block.')
  const control = await $.ui.mount(row('b1', 'Only block.'))

  await control.press({ key: 'speak' })
  expect(await buttonText(control)).toBe(STOP)

  await control.press({ key: 'speak' })
  await speechEnd()
  expect(await buttonText(control)).toBe(SPEAKER)
  expect(toasts).toEqual([])
  expect(calls).toEqual([STOP_RUN, 'spawn bash /mod/scripts/speak-wrapper.sh --piper /home/u/.local/bin/piper --model /home/u/.local/share/piper-voices/en_US-mike-medium.onnx --sample-rate 22050 --length-scale 1 --player pw-play <- Only block.', STOP_RUN])
  await control.unmount()
})

test('a speech that ends before the stop script returns shows no failure toast', async ($, on) => {
  const { toasts } = playingBottoms(on, undefined, 30)
  await reply($, 't1', 'b1', 'Only block.')
  const control = await $.ui.mount(row('b1', 'Only block.'))

  await control.press({ key: 'speak' })
  await control.press({ key: 'speak' })
  await speechEnd(60)

  expect(toasts).toEqual([])
  expect(await buttonText(control)).toBe(SPEAKER)
  await control.unmount()
})

test('speech_1_a_new_speech_stops_the_old_one_first', async ($, on) => {
  const { calls } = playingBottoms(on)
  await reply($, 't1', 'b1', 'Old reply.')
  await reply($, 't2', 'b2', 'New reply.')
  const old = await $.ui.mount(row('b1', 'Old reply.'))
  const next = await $.ui.mount(row('b2', 'New reply.'))

  await old.press({ key: 'speak' })
  await next.press({ key: 'speak' })

  expect(calls).toEqual([
    STOP_RUN,
    'spawn bash /mod/scripts/speak-wrapper.sh --piper /home/u/.local/bin/piper --model /home/u/.local/share/piper-voices/en_US-mike-medium.onnx --sample-rate 22050 --length-scale 1 --player pw-play <- Old reply.',
    STOP_RUN,
    'spawn bash /mod/scripts/speak-wrapper.sh --piper /home/u/.local/bin/piper --model /home/u/.local/share/piper-voices/en_US-mike-medium.onnx --sample-rate 22050 --length-scale 1 --player pw-play <- New reply.',
  ])
  expect(await buttonText(old)).toBe(SPEAKER)
  expect(await buttonText(next)).toBe(STOP)
  await next.press({ key: 'speak' })
  await old.unmount()
  await next.unmount()
})

test('/speak last speaks the kept reply under its own id: its control shows the stop glyph, and a press stops it', async ($, on) => {
  const { calls } = playingBottoms(on)
  await reply($, 't1', 'b1', 'Only block.')
  const control = await $.ui.mount(row('b1', 'Only block.'))

  await speak($, 'last')
  expect(await buttonText(control)).toBe(STOP)

  await control.press({ key: 'speak' })
  expect(await buttonText(control)).toBe(SPEAKER)
  expect(calls).toEqual([STOP_RUN, 'spawn bash /mod/scripts/speak-wrapper.sh --piper /home/u/.local/bin/piper --model /home/u/.local/share/piper-voices/en_US-mike-medium.onnx --sample-rate 22050 --length-scale 1 --player pw-play <- Only block.', STOP_RUN])
  await control.unmount()
})

test('a custom glyph and stop glyph show in the label', { options: { glyph: 'S', stopGlyph: 'X' } }, async ($, on) => {
  playingBottoms(on)
  await reply($, 't1', 'b1', 'Only block.')
  const control = await $.ui.mount(row('b1', 'Only block.'))
  expect(await buttonText(control)).toBe('S Speak')

  await control.press({ key: 'speak' })
  expect(await buttonText(control)).toBe('X Stop')
  await control.press({ key: 'speak' })
  await control.unmount()
})

test('an empty glyph and an empty stop glyph show the plain Unicode glyphs, idle and while speech plays', { options: { glyph: '', stopGlyph: '' } }, async ($, on) => {
  playingBottoms(on)
  await reply($, 't1', 'b1', 'Only block.')
  const control = await $.ui.mount(row('b1', 'Only block.'))
  expect(await buttonText(control)).toBe('\u{1F50A} Speak')

  await control.press({ key: 'speak' })
  expect(await buttonText(control)).toBe('\u{23F9} Stop')
  await control.press({ key: 'speak' })
  await control.unmount()
})

test('speech_14_the_end_of_an_older_speech_keeps_the_stop_glyph_of_the_newer_reply', async ($, on) => {
  // The old speech ends 50 ms after the stop, so its end comes after the newer speech has started.
  playingBottoms(on, 50)
  await reply($, 't1', 'b1', 'Old reply.')
  await reply($, 't2', 'b2', 'New reply.')
  const old = await $.ui.mount(row('b1', 'Old reply.'))
  const next = await $.ui.mount(row('b2', 'New reply.'))

  await old.press({ key: 'speak' })
  await next.press({ key: 'speak' })

  expect(await buttonText(next)).toBe(STOP)
  expect(await buttonText(old)).toBe(SPEAKER)

  await next.press({ key: 'speak' })
  await speechEnd(120)
  await old.unmount()
  await next.unmount()
})
