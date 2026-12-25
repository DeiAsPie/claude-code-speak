/**
 * Clean the reply text for the ear, so that the voice reads prose and not noise.
 * The rules and their order come from the newer speak-reply script.
 */

/** A word that names a path becomes its last part, with its brackets and end marks kept. Other words, such as and/or, stay. */
function fileName(word: string): string {
  const [, pre = "", core = "", post = ""] =
    /^([("[{<]*)([\s\S]*?)([)"\]}>.,;:!?]*)$/.exec(word) ?? [];
  // A fraction, a count such as 21/21, a date or a list of versions such as 3.11/3.12 is no path.
  if (!core.includes("/") || /^v?\d+(\.\d+)*(\/v?\d+(\.\d+)*)+$/.test(core))
    return word;

  // As in Perl's split, empty parts at the end are dropped: src/hooks/ ends in hooks.
  const parts = core.replace(/\/+$/, "").split("/");
  const last = parts[parts.length - 1] ?? "";
  const slashes = core.split("/").length - 1;
  if (!/^[~/.]/.test(core) && slashes < 2 && !/\.[\p{L}\p{N}_]+$/u.test(last))
    return word;
  if (/^~\/?$/.test(core)) return `${pre}home folder${post}`;
  if (core === "/") return `${pre}root folder${post}`;
  return `${pre}${last}${post}`;
}

/** The first characters of a line that starts a new block: heading, bullet, quote, numbered item or table row. */
const BLOCK_START = /^\s*(?:#{1,6}\s|[-*+]\s|>|\d+[.)]\s|\|)/;

/** The units that can follow a number in a comparison, as the text of a regular expression. */
const AMOUNT_UNIT =
  "e[+-]?\\d+|%|x|k|K|M|px|[KMGTP]i[Bb]|[kKMGTP]?[Bb]|[kKMGT]?bps|[kMG]?Hz|[mµun]?s|secs?|mins?|hrs?|h|d|days?|[kcm]?m|[km]?g|fps";

/** A number with its unit, as the text of a regular expression. The word 2FA and the file 1.txt are none. */
const AMOUNT = `(?:\\*\\*)?~?[$€£-]?(?:\\d+(?:[.,]\\d+)*|\\.\\d+)(?:${AMOUNT_UNIT})?(?![\\p{L}\\p{N}_>]|\\.\\p{L})`;

/** A table cell that starts with "greater than". At a line start the same sign is a quote. */
const CELL_GREATER = new RegExp(`^>(?=[ \\t]*${AMOUNT})`, "u");

/** A table row becomes its cells with commas between them. Other lines stay. */
function tableRow(line: string): string {
  if (!/^\s*\|.*\|\s*$/.test(line)) return line;
  return line
    .split("|")
    .map((cell) => cell.trim().replace(CELL_GREATER, "greater than "))
    .filter((cell) => cell !== "")
    .join(", ");
}

/**
 * Give each heading, list item, table row and paragraph an end mark, so that the voice ends the sentence and makes a pause.
 * A line that goes on in the next line gets none.
 */
function endMarks(text: string): string {
  const lines = text.split("\n");
  return lines
    .map((line, n) => {
      const next = lines[n + 1] ?? "";
      const isBlockEnd =
        /^\s*(?:[#|]|\*\*[^*]+\*\*\s*$)/.test(line) ||
        next.trim() === "" ||
        BLOCK_START.test(next);
      const said = tableRow(line).trimEnd();
      // Closing marks, such as the ** of bold text, can follow the end mark.
      const hasEnd = /[.!?:;,…][*_`"')\]]*$/.test(said);
      return isBlockEnd && !hasEnd && /[\p{L}\p{N}]/u.test(said)
        ? `${said}.`
        : said;
    })
    .join("\n");
}

/** The spoken words of the units that follow a number. */
const UNITS: Record<string, string> = {
  ms: "millisecond",
  s: "second",
  min: "minute",
  h: "hour",
  kB: "kilobyte",
  KB: "kilobyte",
  MB: "megabyte",
  GB: "gigabyte",
  TB: "terabyte",
};

// Each replacement is a function, so one String.replace call serves all rules; a function return is not read for $ patterns.
type Rule = [
  pattern: RegExp,
  replacement: (match: string, ...groups: string[]) => string,
];

const RULES: Rule[] = [
  // Code fences become a spoken stub.
  [/```[\s\S]*?```/g, () => " Code block skipped. "],
  // Long runs of spaces and empty lines go first: the rules below look back over them, which takes long.
  [/[ \t]{2,}/g, () => " "],
  [/\n(?:[ \t]*\n){2,}/g, () => "\n\n"],
  // The separator row of a table and a horizontal rule are not spoken.
  [/^(?=.*---)[ \t:|-]+$/gm, () => ""],
  // Each block ends with an end mark. A line that is all bold is a heading too. This rule needs the marks at the line start, so it runs before they go.
  [/^[\s\S]*$/, endMarks],
  // Inline code: keep the words, drop the backticks.
  [/`([^`]*)`/g, (_, code) => code],
  // Markdown link: keep the link text.
  [/\[([^\]]*)\]\([^)]*\)/g, (_, label) => label],
  // A bare URL becomes the word link. The end mark after it stays.
  [/https?:\/\/\S*[^\s.,;:!?)\]}"'>*_]/g, () => "link"],
  // Short forms become words.
  [/\be\.g\.,?/gi, () => "for example"],
  [/\bi\.e\.,?/gi, () => "that is"],
  [/\bapprox\./gi, () => "approximately"],
  [/\bvs\./gi, () => "versus"],
  // Operators become words.
  [/[ \t]*(?:[=-]>|→)[ \t]*/g, () => " to "],
  [/[ \t]*(?:!==?|≠)[ \t]*/g, () => " not equal to "],
  [/[ \t]*(?:<=|≤)[ \t]*/g, () => " at most "],
  [/[ \t]*(?:>=|≥)[ \t]*/g, () => " at least "],
  [/[ \t]*(?<!=)={2,3}(?!=)[ \t]*/g, () => " equals "],
  // A comparison with a number. A tag, a type such as Array<string>, a quote, a shell redirect and a menu path such as Settings > Privacy are none.
  [
    new RegExp(
      `(?<=^[ \\t]*|[^\\s>][ \\t]|[("'*])<(?=[ \\t]*${AMOUNT})`,
      "gmu",
    ),
    () => "less than ",
  ],
  [
    new RegExp(`(?<=[^\\s>][ \\t]|[(*])>(?=[ \\t]*${AMOUNT})`, "gu"),
    () => "greater than ",
  ],
  [
    new RegExp(`(?<=[\\p{L}\\p{N}_)])<(?=${AMOUNT})`, "gu"),
    () => " less than ",
  ],
  [
    new RegExp(
      `(?<=(?:^|[\\s(])[\\p{L}_][\\p{L}\\p{N}_.]{0,30})(?<!<[^<>\\n]{0,80})>(?=${AMOUNT})`,
      "gmu",
    ),
    () => " greater than ",
  ],
  [/[ \t]*&&[ \t]*/g, () => " and "],
  [/[ \t]*\|\|[ \t]*/g, () => " or "],
  [/\b([CF])#/g, (_, language) => `${language} sharp`],
  // A tilde or a number sign before a digit.
  [/~(?=\d)/g, () => "about "],
  [/#(?=\d)/g, () => "number "],
  // Units after a number. The short units s and h need a space, so that 1990s stays.
  [
    /(?<![\p{L}\p{N}_.])(\d+(?:\.\d+)?)(?: ?(ms|min|[kKMGT]B)| (s|h))(?![\p{L}\p{N}_/])/gu,
    (_, count, unit, short) =>
      `${count} ${UNITS[unit ?? short]}${count === "1" ? "" : "s"}`,
  ],
  // The number after an address is a port, and two numbers are a port map.
  [
    /(?<![\p{L}\p{N}_.-])(\d{1,3}(?:\.\d{1,3}){3}):(\d+)(?::(\d+))?(?![\p{L}\p{N}_])/gu,
    (_, host, port, inner) =>
      `${host} port ${port}${inner === undefined ? "" : ` to ${inner}`}`,
  ],
  // The number after a domain is a port. Files such as .env.local end like a domain, so those need a usual port, and a domain follows no single slash.
  [
    /(?<![\p{L}\p{N}_.-]|(?<!\/)\/)([\p{L}\p{N}][\p{L}\p{N}.-]{0,80}\.(?:(?:com|org|net|io)(?=:\d\d)|(?:dev|app|local|internal)(?=:(?:80|443|\d{4,5})(?!\d)))):(\d+)(?![\p{L}\p{N}_]|:\d)/gu,
    (_, host, port) => `${host} port ${port}`,
  ],
  // File line numbers: main.py:42:7 becomes main.py line 42 (the column is dropped).
  [
    /(\.[\p{L}\p{N}_]+):(\d+)(?::\d+)?(?![\p{L}\p{N}_])/gu,
    (_, ext, line) => `${ext} line ${line}`,
  ],
  // A lone slash joins two numbers, or is spoken between two words. Elsewhere it is the root folder.
  [/(?<=\d) \/ (?=\d)/g, () => "/"],
  [/(?<=[\p{L}\p{N}_)"'] )\/(?= [\p{L}\p{N}])/gu, () => "slash"],
  // Each word that is a path becomes its file name.
  [/\S+/g, fileName],
  // Command flags: remove the leading one or two dashes before a letter.
  [/(?<![\p{L}\p{N}_-])--?(?=[A-Za-z])/gu, () => ""],
  // A hash (7 to 40 hex characters, with a digit and a letter a to f) becomes the word hash.
  [/\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/g, () => "hash"],
  // Markdown marks at the line start: heading, bullet, blockquote.
  [/^\s*#+\s*/gm, () => ""],
  [/^\s*[-*+]\s+/gm, () => ""],
  // The number of a list item is no sentence of its own.
  [/^[ \t]*(\d+)[.)][ \t]+/gm, (_, number) => `${number}: `],
  [/^\s*>\s*/gm, () => ""],
  // A lone tilde is the home folder.
  [/(?<![\p{L}\p{N}_/])~(?![\p{L}\p{N}_/])/gu, () => "home folder"],
  // Ampersand and at sign become words.
  [/&/g, () => " and "],
  [/@/g, () => " at "],
  // Symbols, slashes and underscores become spaces. A slash between digits stays: the engine reads 3/4.
  [/[~^\\{}[\]<>=|*#_]|(?<!\d)\/|\/(?!\d)/g, () => " "],
  // Emoji and dingbats are removed, with the invisible marks that join and style them.
  [
    /[\u{1F000}-\u{1FFFF}\u{231A}\u{231B}\u{2328}\u{23CF}\u{23E9}-\u{23F3}\u{23F8}-\u{23FA}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}]|\u{FE0F}|\u{200D}|\u{20E3}/gu,
    () => "",
  ],
  // Runs of spaces and tabs become one space.
  [/[ \t]+/g, () => " "],
  // A removed mark leaves no space before an end mark. A name such as .env keeps its space.
  [/ (?=[.,;:!?](?:\s|$))/g, () => ""],
];

export function cleanForEar(raw: string): string {
  return RULES.reduce(
    (text, [pattern, replacement]) => text.replace(pattern, replacement),
    raw,
  );
}
