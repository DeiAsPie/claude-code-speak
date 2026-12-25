import type {
  CommandRunResult,
  EngineInterface,
  On,
  PluginOptions,
} from "claude-code";
import { atom, read } from "claude-code";
import type { SpeakCommand } from "../../src/speak-args";
import {
  AUTO_SPEAK_OFF_TEXT,
  AUTO_SPEAK_ON_TEXT,
  NO_SAVED_REPLY_TEXT,
  notSavedText,
  parseSpeakArgs,
  statusText,
  USAGE_TEXT,
} from "../../src/speak-args";
import type { Reply } from "../../types";
import { getAutoSpeak, setAutoSpeak } from "../auto-speak";
import { readLastReply } from "../saved-reply";
import { startSpeech, stopOrphanSpeech, stopSpeech } from "../speech";

// The state library reads each atom from a const of the file that uses it.
const replies = atom(
  { plugin: "speak", key: "replies" } as const,
  [] as Reply[],
  { shape: "replies-1" },
);

/** The output of /speak: for the user only, never in a model request. */
const shown = (text?: string): CommandRunResult =>
  text === undefined
    ? { isTextDisplayOnly: true }
    : { text, isTextDisplayOnly: true };

/** Do one /speak subcommand; the text to show, or undefined for none. */
async function run(
  $: EngineInterface,
  command: SpeakCommand,
  options: PluginOptions,
): Promise<string | undefined> {
  switch (command.kind) {
    case "last": {
      // The latest reply of this session speaks under its own id, so its control shows the stop glyph and a press stops it.
      // The saved file, which another session can write, is used only when this session has no kept reply.
      const kept = (await read($, replies)).at(-1);
      if (kept !== undefined) {
        await startSpeech($, kept, options);
        return undefined;
      }
      const text = await readLastReply($);
      if (text === undefined) return NO_SAVED_REPLY_TEXT;
      await startSpeech($, { id: "last", text }, options);
      return undefined;
    }
    case "stop":
      // The same stop as the speaker control: one speaker at a time, through the pid file.
      await stopSpeech($);
      return undefined;
    case "status":
      return statusText(await getAutoSpeak($));
    case "on":
      await setAutoSpeak($, true);
      return (await getAutoSpeak($)) ? AUTO_SPEAK_ON_TEXT : notSavedText(false);
    case "off":
      await setAutoSpeak($, false);
      await stopSpeech($);
      return (await getAutoSpeak($)) ? notSavedText(true) : AUTO_SPEAK_OFF_TEXT;
    case "usage":
      return USAGE_TEXT;
  }
}

/** The /speak command: last, on, off, stop and status. */
export const registerSpeakCommand = (on: On, options: PluginOptions): void => {
  on("session.start", async ($, e, next) => {
    await $.command.register({
      name: "speak",
      description: "Speak a reply: last, on, off, stop, status",
      argumentHint: "last|on|off|stop|status",
    });
    await stopOrphanSpeech($);
    return next(e);
  });

  on("command.run", { command: "speak" }, async ($, e) =>
    shown(await run($, parseSpeakArgs(e.args), options)),
  );
};
