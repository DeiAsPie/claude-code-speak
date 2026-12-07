/** The sentence said after a cut. */
export const REST_SENTENCE = "The rest is on screen.";

/**
 * Cut a long text at the last sentence end in the limit, and add the rest sentence.
 * A limit of 0 (or less) means no cut. With no sentence end in the limit, the cut is at the last space.
 */
export function cutAtSentenceEnd(text: string, maxChars: number): string {
  if (!(maxChars > 0) || text.length <= maxChars) return text;

  const head = text.slice(0, maxChars + 1);
  let end = -1;
  for (const m of head.matchAll(/[.!?]["')\]]*(?=\s)/g))
    end = m.index + m[0].length;
  if (end <= 0) end = head.lastIndexOf(" ", maxChars);
  if (end <= 0) end = maxChars;

  return `${text.slice(0, end).trimEnd()} ${REST_SENTENCE}`;
}
