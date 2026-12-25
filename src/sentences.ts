/** The first piece holds at least this many characters, so that it plays long enough for the second piece to get ready. */
const FIRST_MIN = 40;
/** Later pieces hold whole sentences up to about this many characters: the voice sounds more natural with some context. */
const PIECE_MAX = 200;

/**
 * Split a cleaned text into pieces of whole sentences, one piece per line.
 * The first piece is short, so that the speech starts soon. An engine that makes one line at a time can then
 * make the next piece while the current one plays.
 */
export function onePiecePerLine(text: string): string {
  const pieces: string[] = [];
  let piece = "";
  for (const sentence of text.split("\n").flatMap(sentencesOf)) {
    const isFull =
      pieces.length === 0
        ? piece.length >= FIRST_MIN
        : piece !== "" && piece.length + 1 + sentence.length > PIECE_MAX;
    if (isFull) {
      pieces.push(piece);
      piece = "";
    }
    piece = piece === "" ? sentence : `${piece} ${sentence}`;
  }
  if (piece !== "") pieces.push(piece);

  return pieces.join("\n");
}

/** Does the text hold a letter or a digit? The voice has nothing to say for a text with only symbols, and Phonon then fails. */
export const hasWord = (text: string): boolean => /[\p{L}\p{N}]/u.test(text);

/** The sentences of one line. A sentence ends at an end mark before a space and a capital letter or a digit. */
const sentencesOf = (line: string): string[] =>
  line
    .trim()
    .split(/(?<=[.!?]["')\]]*)\s+(?=["'([]*[\p{Lu}\p{N}])/u)
    .filter(hasWord);
