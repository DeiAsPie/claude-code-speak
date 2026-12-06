/** The sentence said after a cut. */
export const REST_SENTENCE = 'The rest is on screen.'

/** Cut a long text at a sentence end. Ticket #6 fills it; now there is no cut. */
export function cutAtSentenceEnd(text: string, _maxChars: number): string {
  return text
}
