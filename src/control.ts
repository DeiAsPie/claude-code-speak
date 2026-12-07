/** The glyph of the speaker control when the glyph setting is empty. */
const DEFAULT_GLYPH = "\u{1F50A}";

/** The glyph of the speaker control while its speech plays, when the stop glyph setting is empty. */
const DEFAULT_STOP_GLYPH = "\u{23F9}";

/** The label of the speaker control: a glyph and a word. An empty setting takes its default glyph. */
export function controlLabel(
  glyph: string,
  stopGlyph: string,
  isSpeaking: boolean,
): string {
  return isSpeaking
    ? `${stopGlyph || DEFAULT_STOP_GLYPH} Stop`
    : `${glyph || DEFAULT_GLYPH} Speak`;
}

/** The dim hint that names the keyboard path to speech. */
export const HINT_TEXT = "or type /speak last";

/**
 * The dim hint under the control. Only the fullscreen layout reports clicks,
 * so the hint shows in every other layout, and where the layout is not known.
 */
export function hintFor(
  viewport: { isFullscreen?: boolean } | undefined,
): string | undefined {
  return viewport?.isFullscreen === true ? undefined : HINT_TEXT;
}
