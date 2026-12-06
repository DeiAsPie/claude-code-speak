/**
 * Clean the reply text for the ear, so that the voice reads prose and not noise.
 * The rules and their order come from the newer speak-reply script.
 */

/** A word that names a path becomes its last part, with its brackets and end marks kept. Other words, such as and/or, stay. */
function fileName(word: string): string {
  const [, pre = '', core = '', post = ''] = /^([("[{<]*)([\s\S]*?)([)"\]}>.,;:!?]*)$/.exec(word) ?? []
  if (!core.includes('/')) return word

  const parts = core.split('/')
  const last = parts[parts.length - 1] ?? ''
  if (!/^[~/.]/.test(core) && parts.length < 3 && !/\.[\p{L}\p{N}_]+$/u.test(last)) return word
  if (/^~\/?$/.test(core)) return pre + 'home folder' + post
  if (core === '/') return pre + 'root folder' + post
  return pre + last + post
}

type Rule = [pattern: RegExp, replacement: string | ((match: string) => string)]

const RULES: Rule[] = [
  // Each word that is a path becomes its file name.
  [/\S+/g, fileName],
]

export function cleanForEar(raw: string): string {
  return RULES.reduce<string>((text, [pattern, replacement]) => text.replace(pattern, replacement as string), raw)
}
