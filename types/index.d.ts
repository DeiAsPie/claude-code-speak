/** One text block of a reply, from one row of the transcript. */
export type Block = {
  /** The uuid of the transcript row that holds the block. */
  id: string
  /** The text of the block. */
  text: string
}

/** The speech that plays now: the id of its reply, and the number of its start. */
export type Speaking = { id: string; start: number }

/** A finished reply: all its text blocks, with no tool output. */
export type Reply = {
  /** The turn id of the reply. */
  id: string
  /** All text blocks of the reply, in order, joined by a blank line. */
  text: string
  /** Id of the row that holds the last text block (the session.append uuid). */
  lastBlockId: string
  /** Text of the last text block, the fallback match for a render row. */
  lastBlockText: string
}

declare module 'claude-code' {
  interface PluginState {
    speak: {
      /** Text blocks of the reply that streams now. */
      blocks: Shaped<Block[]>
      /** Finished replies, newest last, bounded. */
      replies: Shaped<Reply[]>
      /** The speech that plays now, or null. */
      speaking: Shaped<Speaking | null>
      /** How many speeches started: the number of the latest start. */
      starts: Shaped<number>
    }
  }
}
