const KINDS = ["last", "on", "off", "stop", "status"] as const;

/** One /speak subcommand, or the usage message for an unknown one. */
export type SpeakCommand = { kind: (typeof KINDS)[number] } | { kind: "usage" };

/** The answer to an unknown subcommand. */
export const USAGE_TEXT = "Usage: /speak last | on | off | stop | status";

/** The answer to /speak last when no reply is saved. */
export const NO_SAVED_REPLY_TEXT = "No saved reply yet.";

/** The answer to /speak on. */
export const AUTO_SPEAK_ON_TEXT = "Auto-speak is on: every reply is spoken.";

/** The answer to /speak off. */
export const AUTO_SPEAK_OFF_TEXT =
  "Auto-speak is off: use /speak last to hear the last reply.";

/** The answer to /speak on or off when the value could not be saved. */
export const notSavedText = (isOn: boolean): string =>
  `Auto-speak could not be saved. It is still ${isOn ? "on" : "off"}.`;

/** The answer to /speak status. */
export function statusText(isOn: boolean): string {
  return isOn ? "Auto-speak is on." : "Auto-speak is off.";
}

/** Read the text after /speak. Only the first word counts, in any case; no word means status. */
export function parseSpeakArgs(args: string): SpeakCommand {
  const word = args.trim().split(/\s+/)[0]?.toLowerCase() ?? "";
  if (word === "") return { kind: "status" };
  const kind = KINDS.find((known) => known === word);
  return kind === undefined ? { kind: "usage" } : { kind };
}
