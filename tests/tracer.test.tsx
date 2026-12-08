import { expect, test } from "claude-code/testing";

import { append, bottoms, completeTurn, row, startTurn, text } from "./support";

test("a finished reply shows the speaker control under its last block only", async ($, on) => {
  bottoms(on);
  await startTurn($);
  await $.session.append(append("b1", [text("First block.")]));
  await $.session.append(append("b2", [text("Last block.")]));

  // While the reply streams, no block has a control.
  const early = await $.ui.mount(row("b2", "Last block."));
  expect(await early.find({ type: "Button" })).toBeUndefined();
  await early.unmount();

  await completeTurn($);

  const first = await $.ui.mount(row("b1", "First block."));
  expect(await first.find({ type: "Button" })).toBeUndefined();
  await first.unmount();

  const last = await $.ui.mount(row("b2", "Last block."));
  expect((await last.find({ type: "Button", key: "speak" }))?.text).toBe(
    "\u{F057E} Speak",
  );
  await last.unmount();
});
