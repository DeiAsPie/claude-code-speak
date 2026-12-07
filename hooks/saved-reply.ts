import type { EngineInterface } from "claude-code";

import { script } from "./speech";

/** The private state folder of the mod: XDG_STATE_HOME or HOME/.local/state, then speak-reply. An empty value counts as unset. */
export async function stateDir($: EngineInterface): Promise<string> {
  const state = await $.env.get("XDG_STATE_HOME");
  const base =
    state === undefined || state === ""
      ? `${(await $.env.get("HOME")) ?? ""}/.local/state`
      : state;
  return `${base}/speak-reply`;
}

/** The file of the saved last reply. */
async function lastReplyFile($: EngineInterface): Promise<string> {
  return `${await stateDir($)}/last-reply.txt`;
}

/**
 * Save the text of the last reply in a private file: the directory has mode 0700 and the file mode 0600.
 * The text goes to the save script on stdin, so it is on no command line.
 */
export async function saveLastReply(
  $: EngineInterface,
  text: string,
): Promise<void> {
  const dir = await stateDir($);
  await $.process.run(
    ["bash", script($, "save-reply.sh"), dir, await lastReplyFile($)],
    { stdin: text },
  );
}

/** Read the saved last reply. Undefined when the file is missing or holds no text. */
export async function readLastReply(
  $: EngineInterface,
): Promise<string | undefined> {
  const found = await $.fs.read(await lastReplyFile($)).catch(() => undefined);
  return typeof found === "string" && found.trim() !== "" ? found : undefined;
}
