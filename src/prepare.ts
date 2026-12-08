import { cleanForEar } from "./clean";
import { cutAtSentenceEnd } from "./cut";

/** The text that the voice speaks. An empty text means: speak nothing. */
export function prepareSpeech(raw: string, maxChars: number): string {
  return cutAtSentenceEnd(cleanForEar(raw), maxChars).trim();
}
