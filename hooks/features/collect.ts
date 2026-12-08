import type { On, PluginOptions } from "claude-code";
import { atom, read, update } from "claude-code";

import { finishReply, keepRecent, textBlocks } from "../../src/replies";
import type { Block, Reply } from "../../types";
import { afterReply } from "../auto-speak";
import { saveLastReply } from "../saved-reply";

// The state library reads each atom from a const of the file that uses it.
const blocks = atom(
  { plugin: "speak", key: "blocks" } as const,
  [] as Block[],
  { shape: "blocks-1" },
);
const replies = atom(
  { plugin: "speak", key: "replies" } as const,
  [] as Reply[],
  { shape: "replies-1" },
);

/**
 * Collect the text blocks of each reply of the main loop, and close the reply at the end of its turn.
 * A subagent's blocks are not part of the reply.
 */
export const registerCollect = (on: On, options: PluginOptions): void => {
  on("session.append", { door: "response" }, async ($, e, next) => {
    const stored = await next(e);
    if (e.agentId === undefined) {
      const found = textBlocks(e.message.content, e.uuid);
      if (found.length > 0)
        await update($, blocks, (list) => [...list, ...found]);
    }

    return stored;
  });

  on("turn.start", async ($, e, next) => {
    if (e.agentId === undefined) await update($, blocks, () => []);

    return next(e);
  });

  on("turn.complete", async ($, e, next) => {
    if (e.agentId === undefined && e.reason === "answer") {
      const reply = finishReply(await read($, blocks), e.turnId);
      if (reply !== undefined) {
        await update($, replies, (list) => keepRecent(list, reply));
        await saveLastReply($, reply.text);
        await afterReply($, reply, options);
      }
    }

    return next(e);
  });
};
