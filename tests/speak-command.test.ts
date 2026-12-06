import { expect, test } from 'claude-code/testing'
import type { Engine, TestBody } from 'claude-code/testing'

import { append, completeTurn, HOME, startTurn, text } from './support'

type On = Parameters<TestBody>[1]

const STATE_DIR = `${HOME}/.local/state/speak-reply`
const LAST_REPLY = `${STATE_DIR}/last-reply.txt`
const SAVE_SCRIPT = '/mod/scripts/save-reply.sh'

/** What the mod asked of the engine beneath it. */
type Machine = {
  /** Text given to each speech wrapper, in order. */
  spoken: string[]
  /** Each command run to the end, as one line. */
  runs: string[]
  /** The fake disk: path to text. */
  disk: Map<string, string>
}

const RUN_OK = { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false }

/**
 * The engine beneath the mod: one voice, Piper and the player are installed.
 * The save script writes the fake disk, and $.fs.read reads it.
 */
function machine(on: On, env: Record<string, string> = { HOME }): Machine {
  const seen: Machine = { spoken: [], runs: [], disk: new Map() }
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('command.register', () => ({ value: { command: 'speak' } }))
  on('env.get', (_, e) => ({ value: env[e.name] }))
  on('process.hookEnv', () => ({ value: { CLAUDE_PLUGIN_ROOT: '/mod' } }))
  on('ui.toast', () => ({ value: undefined }))
  on('fs.list', () => ({ value: [{ name: 'en_US-mike-medium.onnx', kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false }] }))
  on('fs.exists', () => ({ value: true }))
  on('fs.read', (_, e) => {
    if (e.path.endsWith('.onnx.json')) return { value: JSON.stringify({ audio: { sample_rate: 22050 } }) }
    const found = seen.disk.get(e.path)
    if (found === undefined) throw new Error(`ENOENT: ${e.path}`)
    return { value: found }
  })
  on('process.run', (_, e) => {
    if (e.argv.join(' ').includes('command -v')) return { value: RUN_OK }
    seen.runs.push(e.argv.join(' '))
    if (e.argv[1] === SAVE_SCRIPT) seen.disk.set(String(e.argv[3]), e.init?.stdin ?? '')
    return { value: RUN_OK }
  })
  on('process.spawn', async function* (_, e) {
    seen.spoken.push(e.input ?? '')
    return { value: { code: 0, signal: null } }
  })
  return seen
}

async function speak($: Engine, args: string): Promise<string | undefined> {
  const answer = await $.command.run({ command: 'speak', args, origin: { kind: 'composer' }, presentation: { isFullscreen: true, columns: 100 } })
  return answer.text
}

// The test runner has timers; the mod types hold no timer type.
declare function setTimeout(done: () => void, ms: number): unknown

/** Let the speech loop, which runs after the command returns, reach its end. */
const speechEnd = () => new Promise<void>(done => setTimeout(done, 20))

async function reply($: Engine, turnId: string, uuid: string, value: string): Promise<void> {
  await startTurn($, turnId)
  await $.session.append(append(uuid, [text(value)]))
  await completeTurn($, turnId)
}

test('tracer bullet: /speak last speaks the latest reply', async ($, on) => {
  const seen = machine(on)
  await reply($, 't1', 'b1', 'Old reply.')
  await reply($, 't2', 'b2', 'Latest reply.')

  await speak($, 'last')
  await speechEnd()

  expect(seen.spoken).toEqual(['Latest reply.'])
})
