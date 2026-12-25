import type { EngineInterface, PluginOptions } from "claude-code";
import type { SpeechPlan } from "../src/voices";
import {
  chooseVoice,
  isPiperVoice,
  PHONON_MESSAGE,
  PHONON_SAMPLE_RATE,
  PHONON_VOICE,
  PLAYER,
  PLAYER_MESSAGE,
  parseEngine,
  parseSampleRate,
  parseSpeed,
  phononFailure,
  piperMessage,
  piperPath,
  piperVoiceMessage,
  voiceDir,
  voiceMessage,
  voiceNames,
} from "../src/voices";

/** The speech plan, or the message that tells why no speech can start. */
export type Planned =
  | { ok: true; plan: SpeechPlan }
  | { ok: false; message: string };

/** Make the speech plan from the settings, after a check that the engine and the player are installed. No voice is downloaded. */
export async function speechPlan(
  $: EngineInterface,
  options: PluginOptions,
): Promise<Planned> {
  const planned =
    parseEngine(options.engine) === "piper"
      ? await piperPlan($, options)
      : await phononPlan($, options);
  if (planned.ok && !(await isOnPath($, PLAYER)))
    return { ok: false, message: PLAYER_MESSAGE };
  return planned;
}

/** The plan for Phonon. Phonon itself knows its voices, so an unknown voice shows only when it speaks. */
async function phononPlan(
  $: EngineInterface,
  options: PluginOptions,
): Promise<Planned> {
  const voice = String(options.voice ?? "").trim() || PHONON_VOICE;
  if (!(await isOnPath($, "ptts")))
    return { ok: false, message: PHONON_MESSAGE };
  if (isPiperVoice(voice))
    return { ok: false, message: piperVoiceMessage(voice) };

  return {
    ok: true,
    plan: {
      engine: `${$.plugin.root}/scripts/phonon-engine.sh`,
      model: voice,
      sampleRate: PHONON_SAMPLE_RATE,
      speed: parseSpeed(options.speed),
      isLineByLine: true,
      failure: phononFailure(voice),
    },
  };
}

/** The plan for Piper. The voice list comes from the voice folder only. */
async function piperPlan(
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

  const model = `${dir}/${choice.voice}.onnx`;
  const settings = await $.fs.read(`${model}.json`).then(
    (found) => (typeof found === "string" ? found : undefined),
    () => undefined,
  );

  return {
    ok: true,
    plan: {
      engine: piper,
      model,
      sampleRate: parseSampleRate(settings),
      speed: parseSpeed(options.speed),
      isLineByLine: false,
    },
  };
}

/** Is the program on PATH? */
async function isOnPath($: EngineInterface, program: string): Promise<boolean> {
  const found = await $.process
    .run(["sh", "-c", `command -v ${program}`])
    .catch(() => undefined);
  return found?.exitCode === 0;
}
