/** Shared helpers for the speak tests. This file holds no test. */
import type { Engine, TestBody } from 'claude-code/testing'

type On = Parameters<TestBody>[1]

/** What the mod asked of the engine during a test. */
export type Seen = {
  spawns: { argv: readonly string[]; input?: string }[]
  toasts: string[]
  /** Paths the mod read, listed or checked. */
  reads: string[]
  /** Commands the mod ran to the end. */
  runs: (readonly string[])[]
}

/** The machine under the mod: the voice folder, Piper and the player. */
export type World = {
  /** File names in the voice folder. */
  voiceFiles?: readonly string[]
  /** Voice settings files by voice name: the text of <voice>.onnx.json. */
  settings?: Record<string, string>
  /** Is Piper installed? */
  hasPiper?: boolean
  /** Is the player installed? */
  hasPlayer?: boolean
}

/** The home folder in the tests. */
export const HOME = '/home/u'
/** The voice folder in the tests. */
export const VOICE_DIR = `${HOME}/.local/share/piper-voices`
/** The mod folder in the tests (CLAUDE_PLUGIN_ROOT). */
export const MOD_ROOT = '/mod'
/** A voice settings file with a sample rate. */
export const voiceSettings = (sampleRate: number) => JSON.stringify({ audio: { sample_rate: sampleRate } })

/** A transcript row with one model block per item, from the main loop. */
export const append = (uuid: string, content: { type: string; [field: string]: unknown }[], agentId?: string) => ({
  message: {
    type: 'assistant' as const,
    role: 'assistant' as const,
    content,
  },
  door: 'response' as const,
  origin: { kind: 'model' as const, model: 'm1' },
  uuid,
  ...(agentId === undefined ? {} : { agentId }),
})

/** A row with one text block. */
export const text = (value: string) => ({ type: 'text', text: value })

/** The AssistantMessage render site of one reply block, on the terminal. */
export const row = (requestId: string, value: string) =>
  ({
    plugin: 'speak',
    surface: 'terminal',
    component: 'AssistantMessage',
    requestId,
    props: { text: value, isFirstOfReply: false },
  }) as const

/** The hooks that stand for the engine beneath the mod. They record what the mod asks. */
export function bottoms(on: On, world: World = {}): Seen {
  const seen: Seen = { spawns: [], toasts: [], reads: [], runs: [] }
  const voiceFiles = world.voiceFiles ?? ['en_US-mike-medium.onnx', 'en_US-mike-medium.onnx.json']
  const settings = world.settings ?? { 'en_US-mike-medium': voiceSettings(22050) }
  on('fs.list', (_, e) => {
    seen.reads.push(e.path)
    if (e.path !== VOICE_DIR) throw new Error(`ENOENT: ${e.path}`)
    return { value: voiceFiles.map(name => ({ name, kind: 'file' as const, size: 1, mtimeMs: 0, isLink: false })) }
  })
  on('fs.read', (_, e) => {
    seen.reads.push(e.path)
    const voice = e.path.startsWith(`${VOICE_DIR}/`) ? e.path.slice(VOICE_DIR.length + 1).replace(/\.onnx\.json$/, '') : undefined
    const found = voice === undefined ? undefined : settings[voice]
    if (found === undefined) throw new Error(`ENOENT: ${e.path}`)
    return { value: found }
  })
  on('fs.exists', (_, e) => {
    seen.reads.push(e.path)
    return { value: e.path === `${HOME}/.local/bin/piper` ? world.hasPiper !== false : false }
  })
  on('process.run', (_, e) => {
    seen.runs.push(e.argv)
    const asksPlayer = e.argv.join(' ').includes('command -v pw-play')
    const exitCode = asksPlayer && world.hasPlayer === false ? 1 : 0
    return { value: { exitCode, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('command.register', () => ({ value: { command: 'speak' } }))
  on('env.get', (_, e) => ({ value: e.name === 'HOME' ? HOME : undefined }))
  on('process.hookEnv', () => ({ value: { CLAUDE_PLUGIN_ROOT: MOD_ROOT } }))
  on('ui.toast', (_, e) => {
    seen.toasts.push(String((e as { text?: unknown }).text))
    return { value: undefined }
  })
  on('process.spawn', async function* (_, e) {
    seen.spawns.push({ argv: e.argv, input: e.input })
    return { value: { code: 0, signal: null } }
  })
  return seen
}

/** Start the session and one turn. */
export async function startTurn($: Engine, turnId = 't1'): Promise<void> {
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })
  await $.turn.start({ text: 'hi', turnId })
}

/** End the turn of the main loop with an answer. */
export async function completeTurn($: Engine, turnId = 't1', reason: 'answer' | 'aborted' = 'answer'): Promise<void> {
  await $.turn.complete({ answer: '', durationMs: 1, isAborted: reason === 'aborted', turnId, reason })
}
