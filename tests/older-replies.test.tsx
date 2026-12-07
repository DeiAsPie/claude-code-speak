import type { Engine } from "claude-code/testing";
import { expect, test } from "claude-code/testing";

import { append, bottoms, completeTurn, row, startTurn, text } from "./support";

/** One finished reply of one text block, in its own turn. */
async function oneReply(
  $: Engine,
  turnId: string,
  blockId: string,
  value: string,
): Promise<void> {
  await startTurn($, turnId);
  await $.session.append(append(blockId, [text(value)]));
  await completeTurn($, turnId);
}

/** The render row of a reply block, in a layout that reports clicks or not. */
const rowIn = (requestId: string, value: string, isFullscreen: boolean) => ({
  ...row(requestId, value),
  viewport: { columns: 100, rows: 30, isFullscreen },
});

test("two replies in a row each carry a control that speaks its own reply", async ($, on) => {
  const seen = bottoms(on);
  await oneReply($, "t1", "b1", "Older reply.");
  await oneReply($, "t2", "b2", "Newer reply.");

  const older = await $.ui.mount(row("b1", "Older reply."));
  const newer = await $.ui.mount(row("b2", "Newer reply."));
  expect(await older.find({ type: "Button", key: "speak" })).toBeDefined();
  expect(await newer.find({ type: "Button", key: "speak" })).toBeDefined();

  await older.press({ key: "speak" });
  await newer.press({ key: "speak" });
  expect(seen.spawns.map((s) => s.input)).toEqual([
    "Older reply.",
    "Newer reply.",
  ]);
  await older.unmount();
  await newer.unmount();
});

test("the list of kept replies has a fixed upper bound of 20 replies", async ($, on) => {
  bottoms(on);
  for (let n = 1; n <= 21; n++)
    await oneReply($, `t${n}`, `b${n}`, `Reply ${n}.`);

  // Reply 1 fell out of the list, so its row has no control. Reply 2 is the oldest kept reply.
  const dropped = await $.ui.mount(row("b1", "Reply 1."));
  expect(await dropped.find({ type: "Button" })).toBeUndefined();
  await dropped.unmount();

  const oldest = await $.ui.mount(row("b2", "Reply 2."));
  expect(await oldest.find({ type: "Button", key: "speak" })).toBeDefined();
  await oldest.unmount();
});

test("where clicks are not reported, a dim hint names /speak last", async ($, on) => {
  bottoms(on);
  await oneReply($, "t1", "b1", "A reply.");

  const main = await $.ui.mount(rowIn("b1", "A reply.", false));
  expect(
    await main.find({ type: "Text", text: /or type \/speak last/ }),
  ).toBeDefined();
  await main.unmount();

  // A row with no viewport is treated as a layout with no clicks.
  const unknown = await $.ui.mount(row("b1", "A reply."));
  expect(
    await unknown.find({ type: "Text", text: /or type \/speak last/ }),
  ).toBeDefined();
  await unknown.unmount();
});

test("where clicks are reported, the hint does not show", async ($, on) => {
  bottoms(on);
  await oneReply($, "t1", "b1", "A reply.");

  const full = await $.ui.mount(rowIn("b1", "A reply.", true));
  expect(await full.find({ type: "Button", key: "speak" })).toBeDefined();
  expect(
    await full.find({ type: "Text", text: /or type \/speak last/ }),
  ).toBeUndefined();
  await full.unmount();
});
