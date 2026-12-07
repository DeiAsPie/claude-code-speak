/** The glyph of the speaker control while its speech plays. */
export const STOP_GLYPH = '\u{23F9}'

/** The label of the speaker control: a glyph and a word. */
export function controlLabel(glyph: string, isSpeaking: boolean): string {
  return isSpeaking ? `${STOP_GLYPH} Stop` : `${glyph} Speak`
}

/** The dim hint that names the keyboard path to speech. */
export const HINT_TEXT = 'or type /speak last'

/**
 * The dim hint under the control. Only the fullscreen layout reports clicks,
 * so the hint shows in every other layout, and where the layout is not known.
 */
export function hintFor(viewport: { isFullscreen?: boolean } | undefined): string | undefined {
  return viewport?.isFullscreen === true ? undefined : HINT_TEXT
}
