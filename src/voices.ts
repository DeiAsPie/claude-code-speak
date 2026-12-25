/** The voice folder, Piper and the player, from the home folder. */
export const voiceDir = (home: string): string =>
  `${home}/.local/share/piper-voices`;
export const piperPath = (home: string): string => `${home}/.local/bin/piper`;

/** What one speech needs. */
export type SpeechPlan = {
  /** The engine program: Piper, or the script that runs Phonon with the arguments of Piper. */
  engine: string;
  /** The voice for the engine: the model file of a Piper voice, or the name of a Phonon voice. */
  model: string;
  sampleRate: number;
  /** The length of the audio: 1 is normal, below 1 is shorter, so faster. */
  lengthScale: number;
  /** Does the engine make one line at a time? Then the text goes to it in short pieces. */
  isLineByLine: boolean;
  /** The toast text when the engine itself fails (exit code ENGINE_FAILED). */
  failure?: string;
  /** The toast text while the engine downloads the voice. */
  download?: string;
};

/** The voice engines, by the value of the engine setting. */
export type Engine = "phonon" | "piper";

/** The engine from the setting. Only the word piper selects Piper. */
export const parseEngine = (value: unknown): Engine =>
  String(value ?? "")
    .trim()
    .toLowerCase() === "piper"
    ? "piper"
    : "phonon";

/** The Phonon voice when the setting is empty: the voice that ships with the model, under the name that ptts gives it. */
export const PHONON_VOICE = "default";
/** The sample rate of all Phonon voices. */
export const PHONON_SAMPLE_RATE = 24000;
/** The exit code of scripts/phonon-engine.sh when Phonon fails. */
export const ENGINE_FAILED = 4;

/** The toast text when the Phonon program is missing. */
export const PHONON_MESSAGE =
  "Speak: Phonon (the program ptts) is not found. Install it, or set the engine setting to piper.";

/** The toast text when Phonon fails, also after a try to download the voice. */
export const phononFailure = (voice: string): string =>
  `Speak: Phonon could not speak with the voice "${voice}". A new voice needs a network connection at its first use.`;

/** The start of the line that scripts/phonon-engine.sh writes when it downloads a voice. */
export const DOWNLOAD_LINE = "phonon-engine: downloading the voice";
/** The line that scripts/speak-wrapper.sh writes when its pid file is in place, so that a stop can find it. */
export const STARTED_LINE = "speak-wrapper: started";
/** The toast text while a voice downloads. */
export const downloadMessage = (voice: string): string =>
  `Speak: the voice ${voice} downloads now. This happens only at its first use.`;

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

/**
 * The length scale of the engines from the speed setting. The speed is a factor, as in a video player: 1.2 is 20% faster.
 * The length scale is the opposite: the length of the audio. A speed that is no number above 0 gives the normal length.
 */
export function lengthScale(speechSpeed: unknown): number {
  const speed = Number(speechSpeed);
  return Number.isFinite(speed) && speed > 0
    ? Math.round(1000 / speed) / 1000
    : 1;
}
