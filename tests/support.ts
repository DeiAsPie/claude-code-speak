/** Shared helpers for the speak tests. This file holds no test. */
import type { Engine, TestBody } from 'claude-code/testing'

type On = Parameters<TestBody>[1]

/** What the mod asked of the engine during a test. */
export type Seen = {
  spawns: { argv: readonly string[]; input?: string }[]
  toasts: string[]
}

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
export function bottoms(on: On): Seen {
  const seen: Seen = { spawns: [], toasts: [] }
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('turn.start', (_, e) => ({ turnId: e.turnId }))
  on('turn.complete', (_, e) => ({ text: e.answer }))
  on('env.get', (_, e) => ({ value: e.name === 'HOME' ? '/home/u' : undefined }))
  on('process.hookEnv', () => ({ value: { CLAUDE_PLUGIN_ROOT: '/mod' } }))
  on('process.run', () => ({ value: { exitCode: 0, stdout: '', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }))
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
