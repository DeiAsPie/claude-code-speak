import type { Engine, TestBody } from "claude-code/testing";
import { expect, test } from "claude-code/testing";

import { append, bottoms, completeTurn, row, startTurn, text } from "./support";

type On = Parameters<TestBody>[1];

/** Finish a reply of one block, press its speaker control, and return the text that the fake Piper receives. */
async function spoken(
  $: Engine,
  on: On,
  reply: string,
): Promise<string | undefined> {
  const seen = bottoms(on);
  await startTurn($);
  await $.session.append(append("b1", [text(reply)]));
  await completeTurn($);

  const last = await $.ui.mount(row("b1", reply));
  await last.press({ key: "speak" });
  await last.unmount();
  expect(seen.spawns).toHaveLength(1);
  return seen.spawns[0]?.input;
}

test("a path is spoken as its file name", async ($, on) => {
  const reply =
    "Edit /home/user/Downloads/claude-code-speak/main/hooks/register.tsx and ~/.claude/settings.json then see src/a.ts.";
  expect(await spoken($, on, reply)).toBe(
    "Edit register.tsx and settings.json then see a.ts.",
  );
});

test("a folder path with an end slash is spoken as the folder name", async ($, on) => {
  expect(await spoken($, on, "Look in src/hooks/ and ~/ and /.")).toBe(
    "Look in hooks and home folder and root folder.",
  );
});

test("a line number is spoken in a short form", async ($, on) => {
  expect(
    await spoken($, on, "The error is at main.py:42:7 and util.go:9."),
  ).toBe("The error is at main.py line 42 and util.go line 9.");
});

test("a command flag is spoken with no dashes", async ($, on) => {
  const reply = "Run git commit --no-verify -m fix, or use -f and --force.";
  expect(await spoken($, on, reply)).toBe(
    "Run git commit no-verify m fix, or use f and force.",
  );
});

test("a hash is spoken as the word hash", async ($, on) => {
  const reply =
    "The commit abc1234def5678 and a1b2c3d fixed it; deadbeef is a word but cafe is short.";
  expect(await spoken($, on, reply)).toBe(
    "The commit hash and hash fixed it; deadbeef is a word but cafe is short.",
  );
});

test("a code block is skipped, and inline code, links and URLs are spoken as words", async ($, on) => {
  const reply =
    "Before.\n```ts\nconst x = 1\n```\nAfter `inline` code and [link text](https://example.com/x) and https://example.com/y.";
  expect(await spoken($, on, reply)).toBe(
    "Before.\n Code block skipped. \nAfter inline code and link text and link",
  );
});

test("a table, headings, bullets and quotes are spoken with no symbols", async ($, on) => {
  const reply =
    "| Name | Value |\n|------|-------|\n| a | 1 |\n\n# Heading\n- item one\n* item two\n> quote";
  expect(await spoken($, on, reply)).toBe(
    "Name Value \n ------ ------- \n a 1 \nHeading\nitem one\nitem two\nquote",
  );
});

test("emoji are removed and symbols are spoken as words", async ($, on) => {
  const reply =
    "Done 🎉 with ✅ checks 🚀 and R&D at user@host with snake_case_name.";
  expect(await spoken($, on, reply)).toBe(
    "Done with checks and R and D at user at host with snake case name.",
  );
});
