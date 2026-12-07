import type { EngineInterface, PluginOptions } from "claude-code";

import {
  chooseVoice,
  parseSampleRate,
  parseSpeed,
  piperMessage,
  piperPath,
  PLAYER,
  PLAYER_MESSAGE,
  voiceDir,
  voiceMessage,
  voiceNames,
} from "../src/voices";
import type { SpeechPlan } from "../src/voices";

/** The speech plan, or the message that tells why no speech can start. */
export type Planned =
  | { ok: true; plan: SpeechPlan }
  | { ok: false; message: string };

/**
 * Make the speech plan from the settings and the voice folder, after a check that Piper and the player are installed.
 * The voice list comes from the voice folder only; no voice is downloaded.
 */
export async function speechPlan(
  $: EngineInterface,
  options: PluginOptions,
): Promise<Planned> {
  const home = (await $.env.get("HOME")) ?? "";
  const dir = voiceDir(home);
  const files = await $.fs.list(dir).then(
    (entries) => entries.map((entry) => entry.name),
    () => [],
  );
  const available = voiceNames(files);
  const choice = chooseVoice(available, String(options.voice ?? ""));
  if (!("voice" in choice))
    return { ok: false, message: voiceMessage(choice, dir, available) };

  const piper = piperPath(home);
  if (!(await $.fs.exists(piper).catch(() => false)))
    return { ok: false, message: piperMessage(piper) };
  if (!(await hasPlayer($))) return { ok: false, message: PLAYER_MESSAGE };

  const model = `${dir}/${choice.voice}.onnx`;
  const settings = await $.fs.read(`${model}.json`).then(
    (found) => (typeof found === "string" ? found : undefined),
    () => undefined,
  );

  return {
    ok: true,
    plan: {
      piper,
      model,
      sampleRate: parseSampleRate(settings),
      speed: parseSpeed(options.speed),
    },
  };
}

/** Is the player on PATH? */
async function hasPlayer($: EngineInterface): Promise<boolean> {
  const found = await $.process
    .run(["sh", "-c", `command -v ${PLAYER}`])
    .catch(() => undefined);
  return found?.exitCode === 0;
}
