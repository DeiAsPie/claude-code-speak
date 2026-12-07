/** The voice folder, Piper and the player, from the home folder. */
export const voiceDir = (home: string): string =>
  `${home}/.local/share/piper-voices`;
export const piperPath = (home: string): string => `${home}/.local/bin/piper`;

/** What one speech needs: the Piper program, the voice model file, its sample rate and the Piper length scale. */
export type SpeechPlan = {
  piper: string;
  model: string;
  sampleRate: number;
  speed: number;
};

/** The sample rate when the voice settings file does not give one. */
export const DEFAULT_SAMPLE_RATE = 22050;

/** The voice names in the voice folder: each model file "<voice>.onnx", sorted. Other files are not voices. */
export function voiceNames(fileNames: readonly string[]): string[] {
  return fileNames
    .filter((name) => name.endsWith(".onnx") && name.length > ".onnx".length)
    .map((name) => name.slice(0, -".onnx".length))
    .sort();
}

/** The result of the voice choice. */
export type VoiceChoice =
  | { voice: string }
  | { error: "none-installed" }
  | { error: "not-found"; wanted: string };

/** Choose the voice from the setting. An empty setting chooses the first voice found. */
export function chooseVoice(
  available: readonly string[],
  wanted: string,
): VoiceChoice {
  const name = wanted.trim();
  if (name === "") {
    const first = available[0];
    return first === undefined ? { error: "none-installed" } : { voice: first };
  }

  return available.includes(name)
    ? { voice: name }
    : { error: "not-found", wanted: name };
}

/** The sample rate in the voice settings file (audio.sample_rate). A bad or missing value gives the default. */
export function parseSampleRate(json: string | undefined): number {
  try {
    const rate: unknown = (
      JSON.parse(json ?? "") as { audio?: { sample_rate?: unknown } } | null
    )?.audio?.sample_rate;
    return typeof rate === "number" && Number.isInteger(rate) && rate > 0
      ? rate
      : DEFAULT_SAMPLE_RATE;
  } catch {
    return DEFAULT_SAMPLE_RATE;
  }
}

/** The toast text when no voice can be chosen. */
export function voiceMessage(
  choice: Exclude<VoiceChoice, { voice: string }>,
  dir: string,
  available: readonly string[],
): string {
  if (choice.error === "none-installed")
    return `Speak: no voice found in ${dir}. Add a Piper voice: <voice>.onnx and <voice>.onnx.json.`;

  return `Speak: the voice "${choice.wanted}" is not in ${dir}. Voices found: ${available.length === 0 ? "none" : available.join(", ")}.`;
}

/** The toast text when Piper is missing. */
export const piperMessage = (path: string): string =>
  `Speak: Piper is not at ${path}. Install Piper there to hear a reply.`;

/** The player program, found through PATH. */
export const PLAYER = "pw-play";

/** The toast text when the player is missing. */
export const PLAYER_MESSAGE = `Speak: the player ${PLAYER} is not found. Install the PipeWire tools to hear a reply.`;

/** The Piper length scale from the speed setting: a number above 0, else 1.0. */
export function parseSpeed(value: unknown): number {
  const speed = Number(value);
  return Number.isFinite(speed) && speed > 0 ? speed : 1;
}
