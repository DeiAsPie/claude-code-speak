import { cleanForEar } from "./clean";
import { cutAtSentenceEnd } from "./cut";
import { hasWord } from "./sentences";

/** The text that the voice speaks. An empty text means: speak nothing. */
export function prepareSpeech(raw: string, maxChars: number): string {
  const text = cleanForEar(raw);
  return hasWord(text) ? cutAtSentenceEnd(text, maxChars).trim() : "";
}
