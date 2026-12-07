/**
 * Clean the reply text for the ear, so that the voice reads prose and not noise.
 * The rules and their order come from the newer speak-reply script.
 */

/** A word that names a path becomes its last part, with its brackets and end marks kept. Other words, such as and/or, stay. */
function fileName(word: string): string {
  const [, pre = "", core = "", post = ""] =
    /^([("[{<]*)([\s\S]*?)([)"\]}>.,;:!?]*)$/.exec(word) ?? [];
  if (!core.includes("/")) return word;

  // As in Perl's split, empty parts at the end are dropped: src/hooks/ ends in hooks.
  const parts = core.replace(/\/+$/, "").split("/");
  const last = parts[parts.length - 1] ?? "";
  const slashes = core.split("/").length - 1;
  if (!/^[~/.]/.test(core) && slashes < 2 && !/\.[\p{L}\p{N}_]+$/u.test(last))
    return word;
  if (/^~\/?$/.test(core)) return pre + "home folder" + post;
  if (core === "/") return pre + "root folder" + post;
  return pre + last + post;
}

// Each replacement is a function, so one String.replace call serves all rules; a function return is not read for $ patterns.
type Rule = [
  pattern: RegExp,
  replacement: (match: string, ...groups: string[]) => string,
];

const RULES: Rule[] = [
  // Code fences become a spoken stub.
  [/```[\s\S]*?```/g, () => " Code block skipped. "],
  // Inline code: keep the words, drop the backticks.
  [/`([^`]*)`/g, (_, code) => code],
  // Markdown link: keep the link text.
  [/\[([^\]]*)\]\([^)]*\)/g, (_, label) => label],
  // A bare URL becomes the word link.
  [/https?:\/\/\S+/g, () => "link"],
  // File line numbers: main.py:42:7 becomes main.py line 42 (the column is dropped).
  [
    /(\.[\p{L}\p{N}_]+):(\d+)(?::\d+)?(?![\p{L}\p{N}_])/gu,
    (_, ext, line) => `${ext} line ${line}`,
  ],
  // Each word that is a path becomes its file name.
  [/\S+/g, fileName],
  // Command flags: remove the leading one or two dashes before a letter.
  [/(?<![\p{L}\p{N}_-])--?(?=[A-Za-z])/gu, () => ""],
  // A hash (7 to 40 hex characters, with a digit and a letter a to f) becomes the word hash.
  [/\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/g, () => "hash"],
  // Markdown marks at the line start: heading, bullet, blockquote.
  [/^\s*#+\s*/gm, () => ""],
  [/^\s*[-*]\s+/gm, () => ""],
  [/^\s*>\s*/gm, () => ""],
  // A lone tilde is the home folder.
  [/(?<![\p{L}\p{N}_/])~(?![\p{L}\p{N}_/])/gu, () => "home folder"],
  // Ampersand and at sign become words.
  [/&/g, () => " and "],
  [/@/g, () => " at "],
  // Symbols, slashes and underscores become spaces.
  [/[~^\\{}[\]<>=|*#/_]/g, () => " "],
  // Emoji and dingbats are removed.
  [/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}]/gu, () => ""],
  // Runs of spaces and tabs become one space.
  [/[ \t]+/g, () => " "],
];

export function cleanForEar(raw: string): string {
  return RULES.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    raw,
  );
}
