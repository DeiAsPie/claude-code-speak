/** One /speak subcommand, or the usage message for an unknown one. */
export type SpeakCommand = { kind: 'last' | 'on' | 'off' | 'stop' | 'status' } | { kind: 'usage' }

/** Read the text after /speak. Only the first word counts. */
export function parseSpeakArgs(args: string): SpeakCommand {
  const word = args.trim().split(/\s+/)[0]?.toLowerCase() ?? ''
  if (word === 'last') return { kind: word }
  return { kind: 'usage' }
}
