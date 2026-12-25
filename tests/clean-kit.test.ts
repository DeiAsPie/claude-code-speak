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

test(
  "a code block is skipped, and inline code, links and URLs are spoken as words",
  { options: { engine: "piper" } },
  async ($, on) => {
    const reply =
      "Before.\n```ts\nconst x = 1\n```\nAfter `inline` code and [link text](https://example.com/x) and https://example.com/y.";
    expect(await spoken($, on, reply)).toBe(
      "Before.\n Code block skipped.\nAfter inline code and link text and link.",
    );
  },
);

test(
  "a table, headings, bullets and quotes are spoken with no symbols",
  { options: { engine: "piper" } },
  async ($, on) => {
    const reply =
      "| Name | Value |\n|------|-------|\n| a | 1 |\n\n# Heading\n- item one\n* item two\n> quote";
    expect(await spoken($, on, reply)).toBe(
      "Name, Value.\n\na, 1.\nHeading.\nitem one.\nitem two.\nquote.",
    );
  },
);

test("emoji are removed and symbols are spoken as words", async ($, on) => {
  const reply =
    "Done 🎉 with ✅ checks 🚀 and R&D at user@host with snake_case_name.";
  expect(await spoken($, on, reply)).toBe(
    "Done with checks and R and D at user at host with snake case name.",
  );
});

test("the end mark after a URL stays", async ($, on) => {
  const reply =
    "See https://example.com/a, then stop. Is it https://example.com/b?";
  expect(await spoken($, on, reply)).toBe("See link, then stop. Is it link?");
});

test("operators and short forms are spoken as words", async ($, on) => {
  const reply =
    "If a => b and x != y or n <= 3, use C# in approx. 5 min, e.g. for #342.";
  expect(await spoken($, on, reply)).toBe(
    "If a to b and x not equal to y or n at most 3, use C sharp in approximately 5 minutes, for example for number 342.",
  );
});

test("units are spoken as words, and a decade, a fraction and a date stay", async ($, on) => {
  const reply =
    "It took 13.6 s, not 1 s or 250ms, for ~5 MB; 3/4 done on 10/12/2026 as in the 1990s.";
  expect(await spoken($, on, reply)).toBe(
    "It took 13.6 seconds, not 1 second or 250 milliseconds, for about 5 megabytes; 3/4 done on 10/12/2026 as in the 1990s.",
  );
});

test(
  "headings, bold headings and list items end with an end mark, and a wrapped line does not",
  { options: { engine: "piper" } },
  async ($, on) => {
    const reply =
      "## What changed\n**Fast start**\nA line that\ngoes on.\n1. First step\n2. Is it done?\n- Last ✅";
    expect(await spoken($, on, reply)).toBe(
      "What changed.\n Fast start.\nA line that\ngoes on.\n1: First step.\n2: Is it done?\nLast.",
    );
  },
);

test("Phonon gets a short first piece, then pieces of whole sentences, one on each line", async ($, on) => {
  const first = "This first sentence is long enough to play alone.";
  const other =
    "This sentence has some more words, so that three of them fill one piece.";
  const reply = [first, other, other, other, "Done."].join(" ");
  expect(await spoken($, on, reply)).toBe(
    [first, `${other} ${other}`, `${other} Done.`].join("\n"),
  );
});

test("a lone slash is no folder name between two words, and joins two numbers", async ($, on) => {
  const reply =
    "Answer yes / no at 90 km / h for 3 / 4 of it. Turn it on / off, and / or look in /.";
  expect(await spoken($, on, reply)).toBe(
    "Answer yes slash no at 90 km slash h for 3/4 of it.\nTurn it on slash off, and slash or look in root folder.",
  );
});

test("a comparison is spoken, and a tag is not", async ($, on) => {
  const reply =
    "Latency is < 100 ms and > 5 ms; if x<5 or n>3, open Settings > Privacy, Settings > 2FA and the <details open>5 tag of Array<string> and Foo<3>.";
  expect(await spoken($, on, reply)).toBe(
    "Latency is less than 100 milliseconds and greater than 5 milliseconds; if x less than 5 or n greater than 3, open Settings Privacy, Settings 2FA and the details open 5 tag of Array string and Foo 3.",
  );
});

test("a shell redirect is no comparison", async ($, on) => {
  const reply = "Run cat < file, or echo hi > 1.txt, or make 2>&1 at once.";
  expect(await spoken($, on, reply)).toBe(
    "Run cat file, or echo hi 1.txt, or make 2 and 1 at once.",
  );
});

test("two versions with a slash both stay", async ($, on) => {
  const reply = "It runs on Python 3.11/3.12 and on v1.2/v1.3 of the tool.";
  expect(await spoken($, on, reply)).toBe(
    "It runs on Python 3.11/3.12 and on v1.2 v1.3 of the tool.",
  );
});

test("the port of an address is no line number", async ($, on) => {
  const reply =
    "Connect to 127.0.0.1:5432, example.com:443 or my-app.dev:3000, see main.rs:42, .env.local:3, src/config.local:12:5 and file.app:3.";
  expect(await spoken($, on, reply)).toBe(
    "Connect to 127.0.0.1 port 5432, example.com port 443 or my-app.dev port 3000, see main.rs line 42, .env.local line 3, config.local line 12 and file.app line 3.",
  );
});

test("a port in an address of any scheme, or in a port map, is no line number", async ($, on) => {
  const reply =
    "Use redis://127.0.0.1:6379, ws://api.example.com:443/x, localhost/127.0.0.1:8000 or 127.0.0.1:8080:80 now.";
  expect(await spoken($, on, reply)).toBe(
    "Use 127.0.0.1 port 6379, api.example.com port 443 x, 127.0.0.1 port 8000 or 127.0.0.1 port 8080 to 80 now.",
  );
});

test("a comparison is spoken with each usual unit and mark", async ($, on) => {
  const reply =
    "Size > 1GiB, wait < 10ns, rate > 100Mbps, cost < £5, share < .5, n < 1e6, time < ~100 ms, load < **5 ms** (<2sec, >90%) and rank > **90%** here.";
  expect(await spoken($, on, reply)).toBe(
    "Size greater than 1GiB, wait less than 10ns, rate greater than 100Mbps, cost less than £5, share less than .5, n less than 1e6, time less than about 100 milliseconds, load less than 5 milliseconds (less than 2sec, greater than 90%) and rank greater than 90% here.",
  );
});

test("a comparison at the start of a line or a table row is spoken, and a quote is not one", async ($, on) => {
  const reply =
    "| Time | Grade |\n| --- | --- |\n| < 5 ms | fast |\n| > 5 ms | slow |\n| >200ms | bad |\n\n< 5 ms is fine.\n\n> 5 people came.";
  const said = await spoken($, on, reply);
  expect(said).toContain("less than 5 milliseconds, fast.");
  expect(said).toContain("greater than 5 milliseconds, slow.");
  expect(said).toContain("greater than 200 milliseconds, bad.");
  expect(said).toContain("less than 5 milliseconds is fine.");
  expect(said).not.toContain("greater than 5 people");
});

test("a line with only symbols is no piece of its own", async ($, on) => {
  const long = `This sentence is long${" and it goes on".repeat(14)}.`;
  const reply = `${long}\n\n(?)\n\n:)\n\n${long}`;
  expect(await spoken($, on, reply)).toBe(`${long}\n${long}`);
});

test("a reply with no word starts no speech", async ($, on) => {
  const seen = bottoms(on);
  for (const [n, reply] of [":)", "\u{2B50}\u{2B50}", "-", "()"].entries()) {
    await startTurn($, `t${n}`);
    await $.session.append(append(`b${n}`, [text(reply)]));
    await completeTurn($, `t${n}`);
    const last = await $.ui.mount(row(`b${n}`, reply));
    await last.press({ key: "speak" });
    await last.unmount();
  }
  expect(seen.spawns).toEqual([]);
  expect(seen.toasts).toEqual([]);
});

test("a long line of dashes or spaces is cleaned in a short time", async ($, on) => {
  const start = Date.now();
  const reply = `Before.\n${"-".repeat(8000)} a\nWide${" ".repeat(20000)}gap.`;
  expect(await spoken($, on, reply)).toContain("Wide gap.");
  expect(Date.now() - start).toBeLessThan(1000);
});
