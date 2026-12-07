import { expect, test } from "claude-code/testing";
import type { Engine } from "claude-code/testing";

import {
  append,
  bottoms,
  completeTurn,
  row,
  speechEnd,
  startTurn,
  text,
} from "./support";

const toolUse = {
  type: "tool_use",
  id: "u1",
  name: "Bash",
  input: { command: "ls" },
};

/** A reply of two text blocks with a tool call between them, then a finished turn. */
async function finishedReply($: Engine): Promise<void> {
  await startTurn($);
  await $.session.append(append("b1", [text("First block."), toolUse]));
  await $.session.append(append("b2", [text("Last block.")]));
  await completeTurn($);
}

test("nothing speaks before the press", async ($, on) => {
  const seen = bottoms(on);
  await finishedReply($);

  const last = await $.ui.mount(row("b2", "Last block."));
  expect((await last.find({ type: "Button", key: "speak" }))?.text).toBe(
    "\u{F057E} Speak",
  );
  expect(seen.spawns).toEqual([]);
  await last.unmount();
});

test("one press speaks the entire reply through one Piper process into the player", async ($, on) => {
  const seen = bottoms(on);
  await finishedReply($);

  const last = await $.ui.mount(row("b2", "Last block."));
  await last.press({ key: "speak" });

  // The fake Piper is the spawn bottom: it records the text and the process chain.
  expect(seen.spawns).toHaveLength(1);
  expect(seen.spawns[0]?.input).toBe("First block.\n\nLast block.");
  // The wrapper runs Piper into the player; tests/wrapper.check.sh runs it with a fake Piper and a fake player.
  expect(seen.spawns[0]?.argv).toEqual([
    "bash",
    "/mod/scripts/speak-wrapper.sh",
    "--piper",
    "/home/u/.local/bin/piper",
    "--model",
    "/home/u/.local/share/piper-voices/en_US-mike-medium.onnx",
    "--sample-rate",
    "22050",
    "--length-scale",
    "1",
    "--player",
    "pw-play",
  ]);
  await last.unmount();
});

test("speech_4_a_failed_spawn_shows_the_reason_in_a_toast_and_the_control_stays_idle", async ($, on) => {
  const seen = bottoms(on, { spawnError: "pw-play: no audio device" });
  await finishedReply($);

  const last = await $.ui.mount(row("b2", "Last block."));
  await last.press({ key: "speak" });
  await speechEnd();

  expect(
    seen.toasts.some(
      (toast) =>
        toast.startsWith("Speak: the speech did not start.") &&
        toast.includes("pw-play: no audio device"),
    ),
  ).toBe(true);
  expect((await last.find({ type: "Button", key: "speak" }))?.text).toBe(
    "\u{F057E} Speak",
  );
  await last.unmount();
});

test("speech_4_a_non_zero_exit_shows_the_code_in_a_toast_and_the_control_stays_idle", async ($, on) => {
  const seen = bottoms(on, { spawnCode: 3 });
  await finishedReply($);

  const last = await $.ui.mount(row("b2", "Last block."));
  await last.press({ key: "speak" });
  await speechEnd();

  expect(seen.toasts).toEqual([
    "Speak: the speech stopped with an error (the wrapper script exited with code 3).",
  ]);
  expect((await last.find({ type: "Button", key: "speak" }))?.text).toBe(
    "\u{F057E} Speak",
  );
  await last.unmount();
});

test("speech_4_a_wrapper_exit_with_code_143_is_a_stop_and_shows_no_toast_and_the_control_stays_idle", async ($, on) => {
  const seen = bottoms(on, { spawnCode: 143 });
  await finishedReply($);

  const last = await $.ui.mount(row("b2", "Last block."));
  await last.press({ key: "speak" });
  await speechEnd();

  expect(seen.toasts).toEqual([]);
  expect((await last.find({ type: "Button", key: "speak" }))?.text).toBe(
    "\u{F057E} Speak",
  );
  await last.unmount();
});

test("speech_4_a_wrapper_exit_with_code_2_shows_the_code_in_a_toast", async ($, on) => {
  const seen = bottoms(on, { spawnCode: 2 });
  await finishedReply($);

  const last = await $.ui.mount(row("b2", "Last block."));
  await last.press({ key: "speak" });
  await speechEnd();

  expect(seen.toasts).toEqual([
    "Speak: the speech stopped with an error (the wrapper script exited with code 2).",
  ]);
  await last.unmount();
});

test("a speech that ends with exit code 0 shows no toast", async ($, on) => {
  const seen = bottoms(on);
  await finishedReply($);

  const last = await $.ui.mount(row("b2", "Last block."));
  await last.press({ key: "speak" });
  await speechEnd();

  expect(seen.toasts).toEqual([]);
  await last.unmount();
});

test("a subagent reply block is not part of the reply", async ($, on) => {
  const seen = bottoms(on);
  await startTurn($);
  await $.session.append(append("b1", [text("Main block.")]));
  await $.session.append(append("s1", [text("Subagent block.")], "agent-1"));
  await completeTurn($);

  const last = await $.ui.mount(row("b1", "Main block."));
  await last.press({ key: "speak" });
  expect(seen.spawns.map((s) => s.input)).toEqual(["Main block."]);
  await last.unmount();
});
