/** Shared helpers for the speak tests. This file holds no test. */
import type { Engine, TestBody } from "claude-code/testing";

type On = Parameters<TestBody>[1];

/** What the mod asked of the engine during a test. */
export type Seen = {
  spawns: { argv: readonly string[]; input?: string }[];
  toasts: string[];
  /** Paths the mod read, listed or checked. */
  reads: string[];
  /** Commands the mod ran to the end. */
  runs: (readonly string[])[];
};

/** The machine under the mod: the voice folder, Piper and the player. */
export type World = {
  /** File names in the voice folder. */
  voiceFiles?: readonly string[];
  /** Voice settings files by voice name: the text of <voice>.onnx.json. */
  settings?: Record<string, string>;
  /** Is Piper installed? */
  hasPiper?: boolean;
  /** Is Phonon (the program ptts) installed? */
  hasPhonon?: boolean;
  /** Is the player installed? */
  hasPlayer?: boolean;
  /** The reason a speech process cannot start: the spawn is refused with it, so its first pull fails with the reason. */
  spawnError?: string;
  /** What the speech process writes on standard error. */
  spawnErrors?: string;
  /** The exit code of the speech process; 0 when left out. */
  spawnCode?: number;
};

/** The home folder in the tests. */
export const HOME = "/home/u";
/** The voice folder in the tests. */
export const VOICE_DIR = `${HOME}/.local/share/piper-voices`;
/** The mod folder in the tests. */
export const MOD_ROOT = "/mod";
/**
 * The command line with the real mod folder ($.plugin.root, the folder of the tests) shown as MOD_ROOT,
 * so that a check does not depend on where the mod is.
 */
export const fromModRoot = (argv: readonly string[]): string[] =>
  argv.map((arg) => arg.replace(/^\/.*(?=\/scripts\/[\w-]+\.sh$)/, MOD_ROOT));
/** The record of the speech process request for a text, as the stop tests list it: the wrapper script with the settings of the tests. */
export const spawnCall = (input: string): string =>
  `spawn bash ${MOD_ROOT}/scripts/speak-wrapper.sh --engine ${MOD_ROOT}/scripts/phonon-engine.sh --model default --sample-rate 24000 --length-scale 1 --player pw-play <- ${input}`;
/** The value that follows a flag in an argv: the named argument of a process request. */
export const valueAfter = (
  argv: readonly string[],
  flag: string,
): string | undefined => argv[argv.indexOf(flag) + 1];
/** A voice settings file with a sample rate. */
export const voiceSettings = (sampleRate: number) =>
  JSON.stringify({ audio: { sample_rate: sampleRate } });

/** A transcript row with one model block per item, from the main loop. */
export const append = (
  uuid: string,
  content: { type: string; [field: string]: unknown }[],
  agentId?: string,
) => ({
  message: {
    type: "assistant" as const,
    role: "assistant" as const,
    content,
  },
  door: "response" as const,
  origin: { kind: "model" as const, model: "m1" },
  uuid,
  ...(agentId === undefined ? {} : { agentId }),
});

/** A row with one text block. */
export const text = (value: string) => ({ type: "text", text: value });

/** The AssistantMessage render site of one reply block, on the terminal. */
export const row = (requestId: string, value: string) =>
  ({
    plugin: "speak",
    surface: "terminal",
    component: "AssistantMessage",
    requestId,
    props: { text: value, isFirstOfReply: false },
  }) as const;

/** The hooks that stand for the engine beneath the mod. They record what the mod asks. */
export function bottoms(on: On, world: World = {}): Seen {
  const seen: Seen = { spawns: [], toasts: [], reads: [], runs: [] };
  const voiceFiles = world.voiceFiles ?? [
    "en_US-mike-medium.onnx",
    "en_US-mike-medium.onnx.json",
  ];
  const settings = world.settings ?? {
    "en_US-mike-medium": voiceSettings(22050),
  };
  on("fs.list", (_, e) => {
    seen.reads.push(e.path);
    if (e.path !== VOICE_DIR) throw new Error(`ENOENT: ${e.path}`);
    return {
      value: voiceFiles.map((name) => ({
        name,
        kind: "file" as const,
        size: 1,
        mtimeMs: 0,
        isLink: false,
      })),
    };
  });
  on("fs.read", (_, e) => {
    seen.reads.push(e.path);
    const voice = e.path.startsWith(`${VOICE_DIR}/`)
      ? e.path.slice(VOICE_DIR.length + 1).replace(/\.onnx\.json$/, "")
      : undefined;
    const found = voice === undefined ? undefined : settings[voice];
    if (found === undefined) throw new Error(`ENOENT: ${e.path}`);
    return { value: found };
  });
  on("fs.exists", (_, e) => {
    seen.reads.push(e.path);
    return {
      value:
        e.path === `${HOME}/.local/bin/piper`
          ? world.hasPiper !== false
          : false,
    };
  });
  on("process.run", (_, e) => {
    seen.runs.push(fromModRoot(e.argv));
    const command = e.argv.join(" ");
    const isMissing =
      (command.includes("command -v pw-play") && world.hasPlayer === false) ||
      (command.includes("command -v ptts") && world.hasPhonon === false);
    const exitCode = isMissing ? 1 : 0;
    return {
      value: {
        exitCode,
        stdout: "",
        stderr: "",
        isStdoutTruncated: false,
        isStderrTruncated: false,
      },
    };
  });
  on("session.start", (_, e) => ({ cwd: e.cwd }));
  on("turn.start", (_, e) => ({ turnId: e.turnId }));
  on("turn.complete", (_, e) => ({ text: e.answer }));
  on("command.register", () => ({ value: { command: "speak" } }));
  on("env.get", (_, e) => ({ value: e.name === "HOME" ? HOME : undefined }));
  on("ui.toast", (_, e) => {
    seen.toasts.push(String((e as { text?: unknown }).text));
    return { value: undefined };
  });
  on("process.spawn", async function* (_, e) {
    seen.spawns.push({ argv: fromModRoot(e.argv), input: e.input });
    if (world.spawnError !== undefined) return { deny: world.spawnError };
    if (world.spawnErrors !== undefined)
      yield { stream: "stderr", text: world.spawnErrors };
    return { value: { code: world.spawnCode ?? 0, signal: null } };
  });
  return seen;
}

/** Start the session and one turn. */
export async function startTurn($: Engine, turnId = "t1"): Promise<void> {
  await $.session.start({ cwd: "/", surface: "terminal", isInteractive: true });
  await $.turn.start({ text: "hi", turnId });
}

/** End the turn of the main loop with an answer. */
export async function completeTurn(
  $: Engine,
  turnId = "t1",
  reason: "answer" | "aborted" = "answer",
): Promise<void> {
  await $.turn.complete({
    answer: "",
    durationMs: 1,
    isAborted: reason === "aborted",
    turnId,
    reason,
  });
}

/** The saved reply folder in the tests. */
export const STATE_DIR = `${HOME}/.local/state/speak-reply`;
/** The saved last reply in the tests. */
export const LAST_REPLY = `${STATE_DIR}/last-reply.txt`;
export const SAVE_SCRIPT = `${MOD_ROOT}/scripts/save-reply.sh`;

/** What the mod asked of the engine beneath it. */
export type Machine = {
  /** Text given to each speech wrapper, in order. */
  spoken: string[];
  /** The argv of each speech wrapper process request, in order. */
  argvs: (readonly string[])[];
  /** Each command run to the end, as one line. */
  runs: string[];
  /** The fake disk: path to text. */
  disk: Map<string, string>;
  /** The save script writes nothing, as on a full disk. */
  isDiskFull?: boolean;
};

const RUN_OK = {
  exitCode: 0,
  stdout: "",
  stderr: "",
  isStdoutTruncated: false,
  isStderrTruncated: false,
};

/**
 * The engine beneath the mod: one voice, Piper and the player are installed.
 * The save script writes the fake disk, and $.fs.read reads it.
 */
export function machine(
  on: On,
  env: Record<string, string> = { HOME },
): Machine {
  const seen: Machine = { spoken: [], argvs: [], runs: [], disk: new Map() };
  on("session.start", (_, e) => ({ cwd: e.cwd }));
  on("turn.start", (_, e) => ({ turnId: e.turnId }));
  on("turn.complete", (_, e) => ({ text: e.answer }));
  on("command.register", () => ({ value: { command: "speak" } }));
  on("env.get", (_, e) => ({ value: env[e.name] }));
  on("ui.toast", () => ({ value: undefined }));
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
  on("fs.exists", () => ({ value: true }));
  on("fs.read", (_, e) => {
    if (e.path.endsWith(".onnx.json"))
      return { value: JSON.stringify({ audio: { sample_rate: 22050 } }) };
    const found = seen.disk.get(e.path);
    if (found === undefined) throw new Error(`ENOENT: ${e.path}`);
    return { value: found };
  });
  on("process.run", (_, e) => {
    if (e.argv.join(" ").includes("command -v")) return { value: RUN_OK };
    const argv = fromModRoot(e.argv);
    seen.runs.push(argv.join(" "));
    if (argv[1] === SAVE_SCRIPT && !seen.isDiskFull)
      seen.disk.set(String(argv[3]), e.init?.stdin ?? "");
    return { value: RUN_OK };
  });
  // biome-ignore lint/correctness/useYield: the process.spawn hook must be a generator that returns the result and yields nothing.
  on("process.spawn", async function* (_, e) {
    seen.spoken.push(e.input ?? "");
    seen.argvs.push(fromModRoot(e.argv));
    return { value: { code: 0, signal: null } };
  });
  return seen;
}

/** Run /speak with its arguments; the text it shows. */
export async function speak(
  $: Engine,
  args: string,
): Promise<string | undefined> {
  const answer = await $.command.run({
    command: "speak",
    args,
    origin: { kind: "composer" },
    presentation: { isFullscreen: true, columns: 100 },
  });
  return answer.text;
}

// The test runner has timers; the mod types hold no timer type.
declare function setTimeout(done: () => void, ms: number): unknown;

/** Run a function after ms milliseconds. */
export const later = (ms: number, done: () => void): void => {
  setTimeout(done, ms);
};

/** Let the speech loop, which runs after the command returns, reach its end. */
export const speechEnd = (ms = 20) =>
  new Promise<void>((done) => later(ms, done));

/** One full turn of the main loop with one reply. */
export async function reply(
  $: Engine,
  turnId: string,
  uuid: string,
  value: string,
): Promise<void> {
  await startTurn($, turnId);
  await $.session.append(append(uuid, [text(value)]));
  await completeTurn($, turnId);
}
