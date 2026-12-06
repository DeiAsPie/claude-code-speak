import type { Block, Reply } from '../types'

/** The most finished replies that the mod keeps, so that an older control still works. */
export const MAX_REPLIES = 20

/** The text blocks of one transcript row, in order. Tool calls, tool results and thinking are not text blocks. */
export function textBlocks(content: readonly { type: string; [field: string]: unknown }[], uuid: string): Block[] {
  return content.flatMap(b => (b.type === 'text' && typeof b.text === 'string' ? [{ id: uuid, text: b.text }] : []))
}

/** Close a reply from its blocks. No block means no reply. */
export function finishReply(blocks: readonly Block[], turnId: string): Reply | undefined {
  const last = blocks.at(-1)
  if (last === undefined) return undefined

  return {
    id: turnId,
    text: blocks.map(b => b.text).join('\n\n'),
    lastBlockId: last.id,
    lastBlockText: last.text,
  }
}

/** Add a reply and keep only the newest ones. */
export function keepRecent(list: readonly Reply[], reply: Reply, max = MAX_REPLIES): Reply[] {
  return [...list.filter(r => r.id !== reply.id), reply].slice(-max)
}

/**
 * The reply whose last block a render row draws. The row id is matched first.
 * The text match is a fallback for a session where the row id is not the block uuid.
 */
export function replyForRow(list: readonly Reply[], row: { requestId: string; text: string }): Reply | undefined {
  return list.find(r => r.lastBlockId === row.requestId) ?? list.findLast(r => r.lastBlockText === row.text)
}

/** The newest finished reply. */
export function latestReply(list: readonly Reply[]): Reply | undefined {
  return list.at(-1)
}
