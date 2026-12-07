import { expect, test } from "claude-code/testing";

import {
  HOME,
  LAST_REPLY,
  machine,
  reply,
  row,
  speak,
  speechEnd,
  startTurn,
} from "./support";

test("tracer bullet: /speak last speaks the latest reply", async ($, on) => {
  const seen = machine(on);
  await reply($, "t1", "b1", "Old reply.");
  await reply($, "t2", "b2", "Latest reply.");

  await speak($, "last");
  await speechEnd();

  expect(seen.spoken).toEqual(["Latest reply."]);
});

test("/speak last with no kept reply in this session speaks the saved file", async ($, on) => {
  const seen = machine(on);
  seen.disk.set(LAST_REPLY, "Saved reply.");
  await startTurn($);

  await speak($, "last");
  await speechEnd();

  expect(seen.spoken).toEqual(["Saved reply."]);
});

test("/speak last speaks the kept reply of this session, not a newer saved file of another session", async ($, on) => {
  const seen = machine(on);
  await reply($, "t1", "b1", "This session reply.");
  seen.disk.set(LAST_REPLY, "Other session reply.");

  await speak($, "last");
  await speechEnd();

  expect(seen.spoken).toEqual(["This session reply."]);
});

test("/speak last with no saved reply says so and starts no speech", async ($, on) => {
  const seen = machine(on);
  await startTurn($);

  expect(await speak($, "last")).toBe("No saved reply yet.");
  expect(seen.spoken).toEqual([]);
});

test("speech_10_a_press_a_speak_last_and_auto_speak_send_the_same_process_request", async ($, on) => {
  const seen = machine(on);
  await reply($, "t1", "b1", "Pressed reply.");
  const control = await $.ui.mount(row("b1", "Pressed reply."));
  await control.press({ key: "speak" });
  await speechEnd();
  await control.unmount();

  await reply($, "t2", "b2", "Kept reply.");
  await speak($, "last");
  await speechEnd();

  await speak($, "on");
  await reply($, "t3", "b3", "Auto reply.");
  await speechEnd();

  expect(seen.argvs).toHaveLength(3);
  expect(seen.argvs[1]).toEqual(seen.argvs[0]);
  expect(seen.argvs[2]).toEqual(seen.argvs[0]);
});

test("/speak stop stops the speech through the stop script and starts none", async ($, on) => {
  const seen = machine(on);
  await startTurn($);

  await speak($, "stop");

  expect(seen.runs).toEqual(["bash /mod/scripts/speak-stop.sh"]);
  expect(seen.spoken).toEqual([]);
});

test("/speak status reports auto-speak, off by default", async ($, on) => {
  machine(on);
  await startTurn($);

  expect(await speak($, "status")).toBe("Auto-speak is off.");
});

test("/speak with no subcommand reports the status", async ($, on) => {
  const seen = machine(on);
  await startTurn($);

  expect(await speak($, "")).toBe("Auto-speak is off.");
  expect(seen.spoken).toEqual([]);
});

test("an unknown subcommand shows a usage message and starts no speech", async ($, on) => {
  const seen = machine(on);
  await startTurn($);

  expect(await speak($, "loud")).toBe(
    "Usage: /speak last | on | off | stop | status",
  );
  expect(seen.spoken).toEqual([]);
  expect(seen.runs).toEqual([]);
});

test("/speak on and /speak off answer with the new auto-speak value", async ($, on) => {
  const seen = machine(on);
  await startTurn($);

  expect(await speak($, "on")).toBe("Auto-speak is on: every reply is spoken.");
  expect(await speak($, "status")).toBe("Auto-speak is on.");
  expect(await speak($, "off")).toBe(
    "Auto-speak is off: use /speak last to hear the last reply.",
  );
  expect(await speak($, "status")).toBe("Auto-speak is off.");
  expect(seen.spoken).toEqual([]);
});

test("each finished reply is saved privately in the XDG state folder, with the text on stdin only", async ($, on) => {
  const seen = machine(on, { HOME, XDG_STATE_HOME: "/state" });
  await reply($, "t1", "b1", "Secret reply.");

  expect(seen.runs).toEqual([
    "bash /mod/scripts/save-reply.sh /state/speak-reply /state/speak-reply/last-reply.txt",
  ]);
  expect(seen.disk.get("/state/speak-reply/last-reply.txt")).toBe(
    "Secret reply.",
  );
});
