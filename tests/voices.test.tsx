import type { Engine } from "claude-code/testing";
import { expect, test } from "claude-code/testing";

import {
  append,
  bottoms,
  completeTurn,
  row,
  speechEnd,
  startTurn,
  text,
  valueAfter,
  voiceSettings,
} from "./support";

/** A finished reply, then one press on its speaker control. */
async function pressAfterReply($: Engine): Promise<void> {
  await startTurn($);
  await $.session.append(append("b1", [text("Hello there.")]));
  await completeTurn($);
  const last = await $.ui.mount(row("b1", "Hello there."));
  await last.press({ key: "speak" });
  await last.unmount();
}

/** The arguments of the speech chain that the fake Piper got. */
const chain = (argv: readonly string[] | undefined) => (argv ?? []).join(" ");

test(
  "an empty voice setting speaks with the first voice found and its sample rate",
  { options: { engine: "piper" } },
  async ($, on) => {
    const seen = bottoms(on, {
      voiceFiles: [
        "en_US-mike-medium.onnx.json",
        "en_US-mike-medium.onnx",
        "en_GB-alan-low.onnx",
        "en_GB-alan-low.onnx.json",
        "current",
        "speed",
      ],
      settings: {
        "en_GB-alan-low": voiceSettings(16000),
        "en_US-mike-medium": voiceSettings(22050),
      },
    });
    await pressAfterReply($);

    expect(seen.spawns).toHaveLength(1);
    expect(chain(seen.spawns[0]?.argv)).toContain(
      "/home/u/.local/share/piper-voices/en_GB-alan-low.onnx",
    );
    expect(seen.spawns[0]?.argv).toContain("16000");
  },
);

test(
  "a voice that is not in the voice folder shows a clear toast and starts no process",
  { options: { engine: "piper", voice: "en_GB-jenny-medium" } },
  async ($, on) => {
    const seen = bottoms(on);
    await pressAfterReply($);

    expect(seen.spawns).toEqual([]);
    expect(seen.toasts).toEqual([
      'Speak: the voice "en_GB-jenny-medium" is not in /home/u/.local/share/piper-voices. Voices found: en_US-mike-medium.',
    ]);
  },
);

test(
  "an empty voice folder shows a clear toast and starts no process",
  { options: { engine: "piper" } },
  async ($, on) => {
    const seen = bottoms(on, {
      voiceFiles: ["current", "speed", "no-rewrite"],
    });
    await pressAfterReply($);

    expect(seen.spawns).toEqual([]);
    expect(seen.toasts).toEqual([
      "Speak: no voice found in /home/u/.local/share/piper-voices. Add a Piper voice: <voice>.onnx and <voice>.onnx.json.",
    ]);
  },
);

test(
  "a missing Piper shows a clear toast and starts no process",
  { options: { engine: "piper" } },
  async ($, on) => {
    const seen = bottoms(on, { hasPiper: false });
    await pressAfterReply($);

    expect(seen.spawns).toEqual([]);
    expect(seen.toasts).toEqual([
      "Speak: Piper is not at /home/u/.local/bin/piper. Install Piper there to hear a reply.",
    ]);
  },
);

test("a missing player shows a clear toast and starts no process", async ($, on) => {
  const seen = bottoms(on, { hasPlayer: false });
  await pressAfterReply($);

  expect(seen.spawns).toEqual([]);
  expect(seen.toasts).toEqual([
    "Speak: the player pw-play is not found. Install the PipeWire tools to hear a reply.",
  ]);
});

test("the normal speed gives the normal length", async ($, on) => {
  const seen = bottoms(on);
  await pressAfterReply($);

  const argv = seen.spawns[0]?.argv ?? [];
  // The wrapper gives the length-scale argument to the engine; tests/wrapper.check.sh checks that with a fake engine.
  expect(argv[1]).toBe("/mod/scripts/speak-wrapper.sh");
  expect(valueAfter(argv, "--length-scale")).toBe("1");
});

test(
  "a speed of 1.25 makes the audio shorter: 0.8 of the normal length",
  { options: { engine: "piper", speechSpeed: 1.25 } },
  async ($, on) => {
    const seen = bottoms(on);
    await pressAfterReply($);

    expect(valueAfter(seen.spawns[0]?.argv ?? [], "--length-scale")).toBe(
      "0.8",
    );
  },
);

test(
  "a named voice that is in the voice folder speaks with that voice",
  { options: { engine: "piper", voice: "en_US-mike-medium" } },
  async ($, on) => {
    const seen = bottoms(on, {
      voiceFiles: [
        "en_GB-alan-low.onnx",
        "en_GB-alan-low.onnx.json",
        "en_US-mike-medium.onnx",
        "en_US-mike-medium.onnx.json",
      ],
      settings: {
        "en_GB-alan-low": voiceSettings(16000),
        "en_US-mike-medium": voiceSettings(22050),
      },
    });
    await pressAfterReply($);

    expect(chain(seen.spawns[0]?.argv)).toContain(
      "/home/u/.local/share/piper-voices/en_US-mike-medium.onnx",
    );
    expect(seen.spawns[0]?.argv).toContain("22050");
  },
);

test("speech_8_the_player_of_the_presence_check_is_the_player_argument_of_the_request", async ($, on) => {
  const seen = bottoms(on);
  await pressAfterReply($);

  expect(seen.runs).toContainEqual(["sh", "-c", "command -v pw-play"]);
  expect(valueAfter(seen.spawns[0]?.argv ?? [], "--player")).toBe("pw-play");
});

test(
  "the glyph setting is the glyph before the word Speak on the speaker control",
  { options: { glyph: "S" } },
  async ($, on) => {
    bottoms(on);
    await startTurn($);
    await $.session.append(append("b1", [text("Hello there.")]));
    await completeTurn($);

    const last = await $.ui.mount(row("b1", "Hello there."));
    expect((await last.find({ type: "Button", key: "speak" }))?.text).toBe(
      "S Speak",
    );
    await last.unmount();
  },
);

test("the mod does not read the old current, speed or no-rewrite files", async ($, on) => {
  const seen = bottoms(on, {
    voiceFiles: [
      "current",
      "speed",
      "no-rewrite",
      "en_US-mike-medium.onnx",
      "en_US-mike-medium.onnx.json",
    ],
  });
  await pressAfterReply($);

  expect(seen.spawns).toHaveLength(1);
  const touched = [
    ...seen.reads,
    ...seen.runs.map((argv) => argv.join(" ")),
    ...seen.spawns.map((s) => s.argv.join(" ")),
  ];
  for (const old of ["current", "speed", "no-rewrite"]) {
    expect(
      touched.filter((item) => new RegExp(`/${old}(\\s|$)`).test(item)),
    ).toEqual([]);
  }
});

test("with no settings, Phonon speaks with its own default voice", async ($, on) => {
  const seen = bottoms(on);
  await pressAfterReply($);

  const argv = seen.spawns[0]?.argv ?? [];
  expect(valueAfter(argv, "--engine")).toBe("/mod/scripts/phonon-engine.sh");
  expect(valueAfter(argv, "--model")).toBe("default");
  expect(valueAfter(argv, "--sample-rate")).toBe("24000");
});

test(
  "the Phonon voice setting names the voice, and a Piper voice stays without effect",
  { options: { phononVoice: "Spencer", voice: "en_US-mike-medium" } },
  async ($, on) => {
    const seen = bottoms(on);
    await pressAfterReply($);

    expect(valueAfter(seen.spawns[0]?.argv ?? [], "--model")).toBe("Spencer");
  },
);

test("a missing Phonon shows a clear toast and starts no process", async ($, on) => {
  const seen = bottoms(on, { hasPhonon: false });
  await pressAfterReply($);

  expect(seen.spawns).toEqual([]);
  expect(seen.toasts).toEqual([
    "Speak: Phonon (the program ptts) is not found. Install it, or set the engine setting to piper.",
  ]);
});

test(
  "a failure of Phonon shows how to repair it",
  { options: { phononVoice: "Spencer" } },
  async ($, on) => {
    const seen = bottoms(on, { spawnCode: 4 });
    await pressAfterReply($);
    await speechEnd();

    expect(seen.toasts).toEqual([
      'Speak: Phonon could not speak with the voice "Spencer". A new voice needs a network connection at its first use.',
    ]);
  },
);

test(
  "a voice that downloads shows a toast, one time",
  { options: { phononVoice: "Hugh" } },
  async ($, on) => {
    const seen = bottoms(on, {
      spawnErrors: "phonon-engine: downloading the voice Hugh\n",
    });
    await pressAfterReply($);
    await speechEnd();

    expect(seen.toasts).toEqual([
      "Speak: the voice Hugh downloads now. This happens only at its first use.",
    ]);
  },
);

test(
  "a speed of 0.8 makes the audio longer: 1.25 of the normal length",
  { options: { speechSpeed: 0.8 } },
  async ($, on) => {
    const seen = bottoms(on);
    await pressAfterReply($);

    expect(valueAfter(seen.spawns[0]?.argv ?? [], "--length-scale")).toBe(
      "1.25",
    );
  },
);

test(
  "the old speed setting, where 0.8 was faster, has no effect",
  { options: { speed: 0.8 } },
  async ($, on) => {
    const seen = bottoms(on);
    await pressAfterReply($);

    expect(valueAfter(seen.spawns[0]?.argv ?? [], "--length-scale")).toBe("1");
  },
);
