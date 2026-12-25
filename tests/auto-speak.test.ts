import { expect, test } from "claude-code/testing";

import {
  HOME,
  machine,
  reply,
  SAVE_SCRIPT,
  STATE_DIR,
  speak,
  speechEnd,
} from "./support";

const AUTO_SPEAK_FILE = `${STATE_DIR}/auto-speak`;
const STOP = "bash /mod/scripts/speak-stop.sh";

test("tracer bullet: with auto-speak on, a finished turn starts one speech", async ($, on) => {
  const seen = machine(on);
  await reply($, "t1", "b1", "First reply.");
  await speak($, "on");

  await reply($, "t2", "b2", "Second reply.");
  await speechEnd();

  expect(seen.spoken).toEqual(["Second reply."]);
});

test("a new session starts with auto-speak off: a finished turn starts no speech", async ($, on) => {
  const seen = machine(on);

  await reply($, "t1", "b1", "A reply.");
  await speechEnd();

  expect(await speak($, "status")).toBe("Auto-speak is off.");
  expect(seen.spoken).toEqual([]);
});

test("with auto-speak off again, a finished turn starts no speech", async ($, on) => {
  const seen = machine(on);
  await reply($, "t1", "b1", "First reply.");
  await speak($, "on");
  await speak($, "off");

  await reply($, "t2", "b2", "Second reply.");
  await speechEnd();

  expect(seen.spoken).toEqual([]);
});

test("/speak off stops the speech in progress through the stop script", async ($, on) => {
  const seen = machine(on);
  await reply($, "t1", "b1", "First reply.");
  await speak($, "on");
  await reply($, "t2", "b2", "Second reply.");
  seen.runs.length = 0;

  await speak($, "off");

  expect(seen.runs).toContain(STOP);
});

test("auto-speak stops the old speech first: one speaker at a time", async ($, on) => {
  const seen = machine(on);
  await reply($, "t1", "b1", "First reply.");
  await speak($, "on");
  seen.runs.length = 0;

  await reply($, "t2", "b2", "Second reply.");
  await speechEnd();

  expect(seen.runs.indexOf(STOP)).toBeGreaterThan(-1);
  expect(seen.spoken).toEqual(["Second reply."]);
});

test("auto-speak speaks the cleaned reply text", async ($, on) => {
  const seen = machine(on);
  await reply($, "t1", "b1", "First reply.");
  await speak($, "on");

  await reply($, "t2", "b2", "A **bold** reply.");
  await speechEnd();

  expect(seen.spoken).toEqual(["A bold reply."]);
});

test("/speak on keeps the value in the private state folder, with the value on stdin", async ($, on) => {
  const seen = machine(on);
  await reply($, "t1", "b1", "First reply.");
  seen.runs.length = 0;

  await speak($, "on");

  expect(seen.runs).toEqual([
    `bash ${SAVE_SCRIPT} ${STATE_DIR} ${AUTO_SPEAK_FILE}`,
  ]);
  expect(seen.disk.get(AUTO_SPEAK_FILE)).toBe("on");
});

test("/speak on and /speak off tell when the value cannot be saved", async ($, on) => {
  const seen = machine(on);
  await reply($, "t1", "b1", "First reply.");
  seen.isDiskFull = true;
  expect(await speak($, "on")).toBe(
    "Auto-speak could not be saved. It is still off.",
  );

  seen.disk.set(AUTO_SPEAK_FILE, "on");
  expect(await speak($, "off")).toBe(
    "Auto-speak could not be saved. It is still on.",
  );
});

test("the kept value holds in a new session: auto-speak on from an earlier session speaks a finished turn", async ($, on) => {
  const seen = machine(on, { HOME });
  seen.disk.set(AUTO_SPEAK_FILE, "on");

  await reply($, "t1", "b1", "A reply.");
  await speechEnd();

  expect(await speak($, "status")).toBe("Auto-speak is on.");
  expect(seen.spoken).toEqual(["A reply."]);
});

test("the kept value off from an earlier session keeps auto-speak off", async ($, on) => {
  const seen = machine(on);
  seen.disk.set(AUTO_SPEAK_FILE, "off");

  await reply($, "t1", "b1", "A reply.");
  await speechEnd();

  expect(await speak($, "status")).toBe("Auto-speak is off.");
  expect(seen.spoken).toEqual([]);
});
