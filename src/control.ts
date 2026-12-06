/** The label of the speaker control while its speech plays. */
export const STOP_GLYPH = '\u{23F9}'

/** The label of the speaker control. */
export function controlLabel(glyph: string, isSpeaking: boolean): string {
  return isSpeaking ? STOP_GLYPH : glyph
}

/** The dim hint under the control. Ticket #9 shows it where the terminal does not report clicks. */
export function hintFor(_viewport: { isFullscreen?: boolean } | undefined): string | undefined {
  return undefined
}
