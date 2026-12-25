import type { Engine, TestBody } from "claude-code/testing";
import { expect, test } from "claude-code/testing";

import { append, bottoms, completeTurn, row, startTurn, text } from "./support";

type On = Parameters<TestBody>[1];

const REST = "The rest is on screen.";

/** A reply of plain prose with at least 6000 characters, so that the cleanup does not change it. */
function longReply(): string {
  const sentences: string[] = [];
  for (let n = 1; sentences.join(" ").length < 6000; n++) {
    sentences.push(
      `Sentence ${n} tells a short fact about the speak mod${n % 3 === 0 ? " and its voice" : ""}.`,
    );
  }
  return sentences.join(" ");
}

/** Finish a reply of one block, press its speaker control, and return the text that the fake Piper receives. */
async function spoken($: Engine, on: On, reply: string): Promise<string> {
  const seen = bottoms(on);
  await startTurn($);
  await $.session.append(append("b1", [text(reply)]));
  await completeTurn($);

  const last = await $.ui.mount(row("b1", reply));
  await last.press({ key: "speak" });
  await last.unmount();
  expect(seen.spawns).toHaveLength(1);
  return seen.spawns[0]?.input ?? "";
}

test(
  "the default reads the entire reply, including a 6000-character sample",
  { options: { engine: "piper" } },
  async ($, on) => {
    const reply = longReply();
    expect(reply.length).toBeGreaterThanOrEqual(6000);
    expect(await spoken($, on, reply)).toBe(reply);
  },
);

test(
  "with a limit set, the 6000-character sample is cut at a sentence end and ends with the rest sentence",
  { options: { engine: "piper", maxChars: 1000 } },
  async ($, on) => {
    const reply = longReply();
    const said = await spoken($, on, reply);

    expect(said.endsWith(` ${REST}`)).toBe(true);
    const kept = said.slice(0, -REST.length - 1);
    // The kept part is the start of the reply, it ends at a sentence end, and it is in the limit.
    expect(reply.startsWith(kept)).toBe(true);
    expect(kept.endsWith(".")).toBe(true);
    expect(kept.length).toBeLessThanOrEqual(1000);
    // The cut is at the last sentence end in the limit: the next sentence does not go in.
    const nextEnd = reply.indexOf(".", kept.length) + 1;
    expect(nextEnd).toBeGreaterThan(1000);
  },
);

test(
  "a reply in the limit is read in full with no rest sentence",
  { options: { maxChars: 1000 } },
  async ($, on) => {
    expect(await spoken($, on, "A short reply. It fits.")).toBe(
      "A short reply. It fits.",
    );
  },
);
