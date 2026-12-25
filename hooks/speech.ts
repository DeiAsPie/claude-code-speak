import type { EngineInterface, PluginOptions } from "claude-code";
import { atom, read, update } from "claude-code";

import { prepareSpeech } from "../src/prepare";
import { onePiecePerLine } from "../src/sentences";
import type { SpeechPlan } from "../src/voices";
import {
  DOWNLOAD_LINE,
  ENGINE_FAILED,
  PLAYER,
  STARTED_LINE,
} from "../src/voices";
import type { Speaking } from "../types";
import { speechPlan } from "./voices";

// The state library reads each atom from a const of the file that uses it.
const speaking = atom(
  { plugin: "speak", key: "speaking" } as const,
  null as Speaking | null,
  { shape: "speaking-2" },
);
// The count of starts and stops. Each start takes the next number and writes it into the speaking state, so a loop acts only while the state holds its own number. A stop takes a number too, so that a start that still gets ready sees it and gives up. A module variable would restart on a plugin reload; the atom does not.
const starts = atom({ plugin: "speak", key: "starts" } as const, 0, {
  shape: "starts-1",
});

/** The path of a script of the mod. */
export function script($: EngineInterface, name: string): string {
  return `${$.plugin.root}/scripts/${name}`;
}

/** The process request that speaks a text with the plan, through the wrapper script at the given path. The wrapper takes named arguments; the text goes on standard input. */
function speechRequest(plan: SpeechPlan, text: string, wrapper: string) {
  return {
    argv: [
      "bash",
      wrapper,
      "--engine",
      plan.engine,
      "--model",
      plan.model,
      "--sample-rate",
      String(plan.sampleRate),
      "--length-scale",
      String(plan.lengthScale),
      "--player",
      PLAYER,
    ],
    input: plan.isLineByLine ? onePiecePerLine(text) : text,
  };
}

/** Stop the speech that plays now or gets ready now. */
export async function stopSpeech($: EngineInterface): Promise<void> {
  await update($, starts, (n) => n + 1);
  await endSpeech($);
}

/** End the speech that plays now, with its whole process chain. */
async function endSpeech($: EngineInterface): Promise<void> {
  // The state clears first: the end of the stopped speech process is then no failure.
  await update($, speaking, () => null);
  await $.process.run(["bash", script($, "speak-stop.sh")]);
}

/**
 * Stop a speech that an earlier load of the mod started. A reload, for example after a changed setting, keeps the state
 * but ends the loop that clears it at the end of the speech, so the control would show the stop label for ever.
 */
export async function stopOrphanSpeech($: EngineInterface): Promise<void> {
  if ((await read($, speaking)) !== null) await stopSpeech($);
}

/** The reason of a failed start, as the user reads it. */
const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** Start one speech of a reply. One speaker at a time: the old speech stops first. */
export async function startSpeech(
  $: EngineInterface,
  reply: { id: string; text: string },
  options: PluginOptions,
): Promise<void> {
  const text = prepareSpeech(reply.text, Number(options.maxChars));
  if (text === "") return;

  // The number comes first: a later start or stop takes a higher one, and this start then gives up.
  const start = await update($, starts, (n) => n + 1);
  const isReplaced = async () => (await read($, starts)) !== start;

  // Check the settings, the voice, the engine and the player: a missing one shows a toast and starts no process.
  const planned = await speechPlan($, options);
  if (await isReplaced()) return;
  if (!planned.ok) {
    $.ui.toast(planned.message);
    return;
  }

  await endSpeech($);
  const request = speechRequest(
    planned.plan,
    text,
    script($, "speak-wrapper.sh"),
  );
  if (await isReplaced()) return;
  await update($, speaking, () => ({ id: reply.id, start }));
  // A start or a stop that came between the check and the write: take the state back.
  if (await isReplaced()) {
    await update($, speaking, (now) => (now?.start === start ? null : now));
    return;
  }
  // The child lives as long as this loop, so the loop runs after the hook returns.
  void (async () => {
    // A loop of an older start must not touch the state of this one, also when both speak the same reply.
    // The state holds the number of its start, so the check and the clear are one update.
    let failure: string | null = null;
    try {
      const child = $.process.spawn(request);
      let step = await child.next();
      while (!step.done) {
        if (planned.plan.download && step.value.text.includes(DOWNLOAD_LINE))
          $.ui.toast(planned.plan.download);
        // A stop that came before the wrapper wrote its pid file found nothing to end. End the speech now.
        if (
          step.value.text.includes(STARTED_LINE) &&
          (await read($, speaking)) === null
        )
          await endSpeech($);
        step = await child.next();
      }
      const { code } = step.value;
      // Code 143 is the TERM trap of the wrapper: a stop, not a failure.
      // A speech that nobody stopped and that ends with another non-zero code failed.
      if (code !== null && code !== 0 && code !== 143)
        failure =
          (code === ENGINE_FAILED ? planned.plan.failure : undefined) ??
          `Speak: the speech stopped with an error (the wrapper script exited with code ${code}).`;
    } catch (error) {
      failure = `Speak: the speech did not start. ${reasonOf(error)}`;
    } finally {
      // The updater can run more than once: it sets the flag on each run.
      let isLatest = false;
      await update($, speaking, (now) => {
        isLatest = now?.start === start;
        return isLatest ? null : now;
      });
      if (isLatest && failure !== null) $.ui.toast(failure);
    }
  })();
}

/** The press on a speaker control: a press on the speaking control stops the speech, any other press starts one. */
export async function toggleSpeech(
  $: EngineInterface,
  reply: { id: string; text: string },
  options: PluginOptions,
): Promise<void> {
  if ((await read($, speaking))?.id === reply.id) await stopSpeech($);
  else await startSpeech($, reply, options);
}
