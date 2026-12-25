import type { TestBody } from "claude-code/testing";
import { expect, test } from "claude-code/testing";

import {
  fromModRoot,
  later,
  reply,
  row,
  SAVE_SCRIPT,
  spawnCall,
  speak,
  speechEnd,
} from "./support";

type On = Parameters<TestBody>[1];

const SPEAKER = "\u{F057E} Speak";
const STOP = "\u{F04DB} Stop";

/** The text of the speaker control's button: the speak label, or the stop label while speech plays. */
const buttonText = async (control: {
  find: (query: {
    type: "Button";
    key: "speak";
  }) => Promise<{ text: string } | null | undefined>;
}) => (await control.find({ type: "Button", key: "speak" }))?.text;

/**
 * Bottoms where a speech plays until a stop: the fake wrapper holds its process open
 * until the stop script runs, as the real one does until speak-stop ends its chain.
 * calls records each process the mod starts, in order.
 * The stop script returns stopLagMs after the speech process ended.
 * With firstSpawnFails, the first speech process ends with an error instead of an exit code.
 * With startsLate, a stop does not reach the speech process until started() makes it report its start.
 */
function playingBottoms(
  on: On,
  endDelayMs?: number,
  stopLagMs = 0,
  firstSpawnFails = false,
  startsLate = false,
): {
  calls: string[];
  toasts: string[];
  started: () => void;
  /** Runs one time, while the mod checks the engine before a speech. */
  onCheck?: () => Promise<unknown>;
} {
  const calls: string[] = [];
  const toasts: string[] = [];
  let release: (() => void)[] = [];
  let spawned = 0;
  let started = (): void => {};
  const world: ReturnType<typeof playingBottoms> = {
    calls,
    toasts,
    started: () => started(),
  };
  on("session.start", (_, e) => ({ cwd: e.cwd }));
  on("turn.start", (_, e) => ({ turnId: e.turnId }));
  on("turn.complete", (_, e) => ({ text: e.answer }));
  on("command.register", () => ({ value: { command: "speak" } }));
  on("env.get", (_, e) => ({
    value: e.name === "HOME" ? "/home/u" : undefined,
  }));
  // One voice, Piper and the player are installed, so the speech plan is ready.
  on("fs.list", () => ({
    value: [
      {
        name: "en_US-mike-medium.onnx",
        kind: "file" as const,
        size: 1,
        mtimeMs: 0,
        isLink: false,
      },
    ],
  }));
  on("fs.read", () => ({
    value: JSON.stringify({ audio: { sample_rate: 22050 } }),
  }));
  on("fs.exists", () => ({ value: true }));
  on("ui.toast", (_, e) => {
    toasts.push(String((e as { text?: unknown }).text));
    return { value: undefined };
  });
  on("process.run", async (_, e) => {
    const argv = fromModRoot(e.argv);
    if (argv.join(" ").includes("command -v") && world.onCheck) {
      const check = world.onCheck;
      world.onCheck = undefined;
      await check();
    }
    // The check for the player and the save of the reply are not a stop: they end no speech.
    if (argv.join(" ").includes("command -v") || argv[1] === SAVE_SCRIPT)
      return {
        value: {
          exitCode: 0,
          stdout: "",
          stderr: "",
          isStdoutTruncated: false,
          isStderrTruncated: false,
        },
      };
    calls.push(`run ${argv.join(" ")}`);
    const ending = release;
    release = [];
    for (const done of ending) {
      if (endDelayMs === undefined) done();
      else later(endDelayMs, done);
    }
    if (stopLagMs > 0)
      await new Promise<void>((done) => later(stopLagMs, done));
    return {
      value: {
        exitCode: 0,
        stdout: "",
        stderr: "",
        isStdoutTruncated: false,
        isStderrTruncated: false,
      },
    };
  });
  on("process.spawn", async function* (_, e) {
    calls.push(`spawn ${fromModRoot(e.argv).join(" ")} <- ${e.input ?? ""}`);
    spawned += 1;
    const isFirst = spawned === 1;
    if (startsLate)
      await new Promise<void>((done) => {
        started = done;
      });
    const end = new Promise<void>((done) => release.push(done));
    if (startsLate)
      yield { stream: "stderr", text: "speak-wrapper: started\n" };
    await end;
    if (firstSpawnFails && isFirst) return { deny: "pw-play: no audio device" };
    return { value: { code: 143, signal: null } };
  });
  return world;
}

const STOP_RUN = "run bash /mod/scripts/speak-stop.sh";

test("a second press stops the speech; the label shows a stop glyph while speech plays", async ($, on) => {
  const { calls, toasts } = playingBottoms(on);
  await reply($, "t1", "b1", "Only block.");
  const control = await $.ui.mount(row("b1", "Only block."));

  await control.press({ key: "speak" });
  expect(await buttonText(control)).toBe(STOP);

  await control.press({ key: "speak" });
  await speechEnd();
  expect(await buttonText(control)).toBe(SPEAKER);
  expect(toasts).toEqual([]);
  expect(calls).toEqual([STOP_RUN, spawnCall("Only block."), STOP_RUN]);
  await control.unmount();
});

test("a speech that ends before the stop script returns shows no failure toast", async ($, on) => {
  const { toasts } = playingBottoms(on, undefined, 30);
  await reply($, "t1", "b1", "Only block.");
  const control = await $.ui.mount(row("b1", "Only block."));

  await control.press({ key: "speak" });
  await control.press({ key: "speak" });
  await speechEnd(60);

  expect(toasts).toEqual([]);
  expect(await buttonText(control)).toBe(SPEAKER);
  await control.unmount();
});

// A changed setting reloads the mod: the state stays, the loop that waits for the speech is gone, and session.start fires again.
test("a reload of the mod while a reply speaks stops the speech, and the control shows Speak again", async ($, on) => {
  const { calls, toasts } = playingBottoms(on);
  await reply($, "t1", "b1", "Only block.");
  const control = await $.ui.mount(row("b1", "Only block."));
  await control.press({ key: "speak" });
  expect(await buttonText(control)).toBe(STOP);

  await $.session.start({
    cwd: "/",
    surface: "terminal",
    isInteractive: true,
  });

  expect(await buttonText(control)).toBe(SPEAKER);
  expect(calls).toEqual([STOP_RUN, spawnCall("Only block."), STOP_RUN]);
  expect(toasts).toEqual([]);
  await control.unmount();
});

test("two presses close together start one speech", async ($, on) => {
  const { calls } = playingBottoms(on);
  await reply($, "t1", "b1", "Only block.");
  const control = await $.ui.mount(row("b1", "Only block."));

  await Promise.all([
    control.press({ key: "speak" }),
    control.press({ key: "speak" }),
  ]);

  expect(calls.filter((call) => call.startsWith("spawn"))).toHaveLength(1);
  expect(await buttonText(control)).toBe(STOP);
  await control.press({ key: "speak" });
  expect(await buttonText(control)).toBe(SPEAKER);
  await control.unmount();
});

test("a stop while a speech gets ready keeps it from starting", async ($, on) => {
  const world = playingBottoms(on);
  await reply($, "t1", "b1", "Only block.");
  const control = await $.ui.mount(row("b1", "Only block."));

  world.onCheck = () => speak($, "stop");
  await speak($, "last");

  expect(world.calls.filter((call) => call.startsWith("spawn"))).toEqual([]);
  expect(await buttonText(control)).toBe(SPEAKER);
  await control.unmount();
});

test("a stop before the wrapper wrote its pid file ends the speech when the wrapper reports its start", async ($, on) => {
  const { calls, started } = playingBottoms(on, undefined, 0, false, true);
  await reply($, "t1", "b1", "Only block.");
  const control = await $.ui.mount(row("b1", "Only block."));
  await control.press({ key: "speak" });
  await control.press({ key: "speak" });
  const before = calls.length;

  started();
  await speechEnd();

  expect(calls.slice(before)).toEqual([STOP_RUN]);
  await control.unmount();
});

test("speech_1_a_new_speech_stops_the_old_one_first", async ($, on) => {
  const { calls } = playingBottoms(on);
  await reply($, "t1", "b1", "Old reply.");
  await reply($, "t2", "b2", "New reply.");
  const old = await $.ui.mount(row("b1", "Old reply."));
  const next = await $.ui.mount(row("b2", "New reply."));

  await old.press({ key: "speak" });
  await next.press({ key: "speak" });

  expect(calls).toEqual([
    STOP_RUN,
    spawnCall("Old reply."),
    STOP_RUN,
    spawnCall("New reply."),
  ]);
  expect(await buttonText(old)).toBe(SPEAKER);
  expect(await buttonText(next)).toBe(STOP);
  await next.press({ key: "speak" });
  await old.unmount();
  await next.unmount();
});

test("/speak last speaks the kept reply under its own id: its control shows the stop glyph, and a press stops it", async ($, on) => {
  const { calls } = playingBottoms(on);
  await reply($, "t1", "b1", "Only block.");
  const control = await $.ui.mount(row("b1", "Only block."));

  await speak($, "last");
  expect(await buttonText(control)).toBe(STOP);

  await control.press({ key: "speak" });
  expect(await buttonText(control)).toBe(SPEAKER);
  expect(calls).toEqual([STOP_RUN, spawnCall("Only block."), STOP_RUN]);
  await control.unmount();
});

test(
  "a custom glyph and stop glyph show in the label",
  { options: { glyph: "S", stopGlyph: "X" } },
  async ($, on) => {
    playingBottoms(on);
    await reply($, "t1", "b1", "Only block.");
    const control = await $.ui.mount(row("b1", "Only block."));
    expect(await buttonText(control)).toBe("S Speak");

    await control.press({ key: "speak" });
    expect(await buttonText(control)).toBe("X Stop");
    await control.press({ key: "speak" });
    await control.unmount();
  },
);

test(
  "an empty glyph and an empty stop glyph show the plain Unicode glyphs, idle and while speech plays",
  { options: { glyph: "", stopGlyph: "" } },
  async ($, on) => {
    playingBottoms(on);
    await reply($, "t1", "b1", "Only block.");
    const control = await $.ui.mount(row("b1", "Only block."));
    expect(await buttonText(control)).toBe("\u{1F50A} Speak");

    await control.press({ key: "speak" });
    expect(await buttonText(control)).toBe("\u{23F9} Stop");
    await control.press({ key: "speak" });
    await control.unmount();
  },
);

test("speech_14_the_end_of_an_older_speech_keeps_the_stop_glyph_of_the_newer_reply", async ($, on) => {
  // The old speech ends 50 ms after the stop, so its end comes after the newer speech has started.
  playingBottoms(on, 50);
  await reply($, "t1", "b1", "Old reply.");
  await reply($, "t2", "b2", "New reply.");
  const old = await $.ui.mount(row("b1", "Old reply."));
  const next = await $.ui.mount(row("b2", "New reply."));

  await old.press({ key: "speak" });
  await next.press({ key: "speak" });

  expect(await buttonText(next)).toBe(STOP);
  expect(await buttonText(old)).toBe(SPEAKER);

  await next.press({ key: "speak" });
  await speechEnd(120);
  await old.unmount();
  await next.unmount();
});

test("speech_14_the_end_of_an_older_speech_of_the_same_reply_keeps_the_stop_glyph_and_shows_no_toast", async ($, on) => {
  // The old speech ends 50 ms after the stop, so its end comes after the new speech of the same reply has started.
  const { toasts } = playingBottoms(on, 50);
  await reply($, "t1", "b1", "Only block.");
  const control = await $.ui.mount(row("b1", "Only block."));

  await control.press({ key: "speak" });
  await speak($, "last");
  await speechEnd(120);

  expect(await buttonText(control)).toBe(STOP);
  expect(toasts).toEqual([]);

  await control.press({ key: "speak" });
  await speechEnd(120);
  expect(await buttonText(control)).toBe(SPEAKER);
  await control.unmount();
});

test("speech_14_the_failed_end_of_an_older_speech_shows_no_toast_after_a_newer_speech_started", async ($, on) => {
  // The old speech process fails 50 ms after the stop, so its failure comes after the newer speech has started.
  const { toasts } = playingBottoms(on, 50, 0, true);
  await reply($, "t1", "b1", "Old reply.");
  await reply($, "t2", "b2", "New reply.");
  const old = await $.ui.mount(row("b1", "Old reply."));
  const next = await $.ui.mount(row("b2", "New reply."));

  await old.press({ key: "speak" });
  await next.press({ key: "speak" });
  await speechEnd(120);

  expect(toasts).toEqual([]);
  expect(await buttonText(next)).toBe(STOP);

  await next.press({ key: "speak" });
  await speechEnd(120);
  await old.unmount();
  await next.unmount();
});
