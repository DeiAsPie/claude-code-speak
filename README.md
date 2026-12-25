# speak

A Claude Code mod that reads a reply aloud with a local voice. The voice engine is Phonon, or Piper if you choose it.

Under the last block of each finished reply, the mod shows a speaker control.
Press it to hear the whole reply. Press it again to stop.
Nothing speaks until you ask, unless you switch auto-speak on.

The reply text stays on your machine. The mod uses the network only to download a Phonon voice at its first use.

## What you need

- Claude Code 2.1.337 or later.
- Linux with PipeWire. The mod plays audio with `pw-play`.
- `bash`, `pkill` (procps) and `flock` (util-linux).
- A Nerd Font, version 3 or later, in your terminal for the default glyphs. Without one, set plain glyphs (see [Glyphs](#glyphs)).
- Phonon (the program `ptts`) on your `PATH`. Or Piper, with one or more Piper voices.

## Install Phonon

Phonon is the default engine. Install the `ptts` program from the Homebrew source of its maker:

```sh
brew install gradium-ai/tap/ptts
```

The model (about 65 MB) and each voice download at their first use, and a toast tells you. That first speech starts later.
The mod uses the network only for this download, from huggingface.co. The text of a reply is never part of it. All other speech runs offline.
The default model, Phonon 31M, has the Apache 2.0 licence.

## Install Piper

Piper is the other engine. You need it only if you set the `engine` setting to `piper`.
The mod looks for the program at `~/.local/bin/piper`, and for the voices in `~/.local/share/piper-voices`.

Install the `piper-tts` package with uv. uv puts the `piper` command in `~/.local/bin`.

```sh
uv tool install piper-tts
~/.local/bin/piper --help
```

## Install a Piper voice

A voice is two files: `<voice>.onnx` and `<voice>.onnx.json`.
Put both files in `~/.local/share/piper-voices`. The mod does not download Piper voices.
You can find voices at https://huggingface.co/rhasspy/piper-voices.
This example gets the `en_US-lessac-medium` voice:

```sh
mkdir --parents ~/.local/share/piper-voices
cd ~/.local/share/piper-voices
base=https://huggingface.co/rhasspy/piper-voices/resolve/main/en/en_US/lessac/medium
curl --location --fail --remote-name "$base/en_US-lessac-medium.onnx"
curl --location --fail --remote-name "$base/en_US-lessac-medium.onnx.json"
```

The mod reads the sample rate from the `.onnx.json` file.

## Install the mod

This command adds the marketplace of this repository and installs the mod from it:

```sh
claude plugin install speak --marketplace DeiAsPie/claude-code-speak
```

In a Claude Code session, type `/plugin install speak --marketplace DeiAsPie/claude-code-speak`.

Then set the settings of the mod in `/config` (see [Settings](#settings)). This command shows them and tells which are set:

```sh
claude plugin configure speak@claude-code-speak
```

To try the mod in one session without an install, use a clone:

```sh
git clone https://github.com/DeiAsPie/claude-code-speak.git ~/src/claude-code-speak
claude --plugin-dir ~/src/claude-code-speak
```

To uninstall, run `claude plugin uninstall speak`.

### Update the mod

At this time, an update can fail with the message `GitHub didn't say whether this is still the same repository`. The cause is a [known bug in Claude Code](https://github.com/anthropics/claude-code/issues/117873) with repositories that use SHA-256 commit ids, as this one does. Auto-update can fail for the same reason. Until the bug is fixed, run these commands in a shell to get a new version:

```sh
git -C ~/.claude/plugins/marketplaces/claude-code-speak pull --ff-only origin main
claude plugin update speak@claude-code-speak --scope user
```

The first command updates the copy of this repository that Claude Code keeps. The second command updates the mod from that copy. Then restart Claude Code.

When the bug is fixed, use the normal steps below.

The plugin has no fixed version. Each commit on `main` is a new version, and its version number is the 12-character commit SHA. To get the newest version, run `claude plugin marketplace update claude-code-speak`, then `claude plugin update speak@claude-code-speak`, then `/reload-plugins`. Auto-update is off by default for a marketplace you add yourself. To turn it on, open `/plugin`, then Marketplaces.

## Use the mod

- **Speaker control**: press the control under a reply to hear that reply. Press it again to stop.
  The control reads `Speak` with the speaker glyph. While the reply speaks, it reads `Stop` with the stop glyph. The control of an older reply speaks that older reply.
- **Hint**: a click is a real press only in the fullscreen layout.
  In other layouts, the dim hint `or type /speak last` shows on the same row, after the control.

The `/speak` command gives the same actions from the keyboard:

| Command | Result |
| --- | --- |
| `/speak last` | Speak the last reply of this session. Its speaker control reads `Stop`, and a press on it stops the speech. With no reply yet in this session, speak the saved last reply. |
| `/speak on` | Switch auto-speak on: each new reply is spoken with no press. The value is kept between sessions. |
| `/speak off` | Switch auto-speak off, and stop the speech that plays now. |
| `/speak stop` | Stop the speech that plays now. |
| `/speak status` | Show if auto-speak is on or off. `/speak` with no word does the same. |

Only one reply speaks at a time. A new speech stops the old speech first.

## Settings

Change the settings in `/config`, or with `/plugin configure speak@claude-code-speak` in a session. A changed setting stops a speech that plays.

| Setting | Default | Meaning |
| --- | --- | --- |
| `engine` | `phonon` | The program that makes the voice: `phonon` or `piper`. |
| `phononVoice` | `default` | The voice when the engine is Phonon. `default` is the voice that Phonon itself uses. See [Phonon voices](#phonon-voices). |
| `voice` | empty | The voice when the engine is Piper: the voice file name without `.onnx`. Empty means the first voice in the voice folder, in sort order. |
| `speechSpeed` | `1` | The speed as a factor: `1` is normal, `1.2` is 20% faster, `0.8` is 20% slower. The limits are `0.5` and `2`. Phonon goes only from about `0.8` to `1.2`. This setting replaces the older `speed` setting, where a lower value was faster. The mod ignores an old `speed` value. |
| `maxChars` | `0` | Cut a long reply at a sentence end, and then say "The rest is on screen." `0` means no cut. |
| `glyph` | U+F057E, `nf-md-volume_high` | The glyph before the word `Speak` on the speaker control. Empty means the plain Unicode glyph 🔊. |
| `stopGlyph` | U+F04DB, `nf-md-stop` | The glyph before the word `Stop` on the speaker control while speech plays. Empty means the plain Unicode glyph ⏹. |

### Phonon voices

In `/config`, the setting `phononVoice` is a list to pick from:

| Accent | Male | Female |
| --- | --- | --- |
| US | Trevor, Easton, Micah, Russell, Preston, Miles, Sterling | Zoey, Juniper, Everly, Harper, Hadley, Delia, Marlowe, Brooklyn |
| British | Spencer, Alfie, Hugh, Edwin, Toby, Teddy, Reuben | Maeve, Freya, Pippa, Elodie-Rose, Imogen, Lottie, Bryony, Tilly |

The first item, `default`, is the voice that comes with the Phonon model. The list also has 12 character voices, such as Captain Silas Blackwater and The Snow Queen.
You can hear a sample of each voice at https://huggingface.co/gradium/phonon-voices.

### Messages

If the engine, the Piper voice or `pw-play` is missing, the mod shows a toast and does not speak.

If Phonon cannot speak, for example because a new voice cannot download, a toast names the voice. Two more toasts show a failed speech. If the speech process cannot start, the toast says that the speech did not start, and gives the reason. If the wrapper script ends with an error code, the toast says that the speech stopped with an error, and gives the code. A stop by you shows no toast.

## Glyphs

The default glyphs are Nerd Font glyphs from the Material Design set (`nf-md-*`). They show only in a terminal font that has them. Use a Nerd Font, version 3 or later. For example, FiraCode Nerd Font v3 has both defaults.

If your terminal font has no Nerd Font glyphs, set plain Unicode glyphs:

| Setting | Code point | Character |
| --- | --- | --- |
| `glyph` | U+1F50A | 🔊 |
| `stopGlyph` | U+23F9 | ⏹ |

An empty setting uses the plain glyph of the table.

To set them, run `/plugin configure speak@claude-code-speak`, then enter the character in the field of the setting.

## Stop speech

You can stop speech in these ways:

- Press the speaker control again.
- Type `/speak stop` or `/speak off`.
- Start a new speech. A new speech stops the old speech first.

If you stop speech from a shell shortcut, run `scripts/speak-stop.sh` from the plugin folder.
A marketplace install puts the plugin folder at `~/.claude/plugins/cache/claude-code-speak/speak/<version>`.

## How a speech stops

Each speech runs through one small shell script, the wrapper script, `scripts/speak-wrapper.sh`.
It runs one engine process into one `pw-play` process. The engine is Piper, or `scripts/phonon-engine.sh`, which runs Phonon with the same arguments as Piper.
Phonon gives its audio only when a whole text is ready. So the mod cuts the text into short pieces of whole sentences, and the engine script makes the next piece while the current one plays.
The script reads named arguments, in any order: `--engine`, `--model`, `--sample-rate`, `--length-scale` and `--player`.
The text comes on standard input. A missing or unknown argument makes the script exit with code 2 and print one usage line.
The script writes its process id to this file:

```text
${XDG_RUNTIME_DIR:-/tmp}/speak-reply/pid
```

The folder is private (mode 0700) and the file is private (mode 0600).
If another wrapper still speaks at that moment, the script stops it first. A lock file in the same folder lets only one script at a time do this.

At exit, the script removes the file only if the file still holds its own process id.

The mod has its own stop script, `scripts/speak-stop.sh`. It reads that file. It stops the child processes of that process id, then the process itself, and then removes the file.
The stop script does two checks first. The file must hold only digits, a process id. And that process must be the wrapper script: its command line starts with `bash`, and its first argument ends in `/speak-wrapper.sh`. A process that only mentions the name, such as an editor with the script open, is not the wrapper script.
If the file holds no process id, the stop script prints one line on standard error, removes the file and exits with code 1.
If the process is not the wrapper script, the file is old: the stop script removes it, stops nothing and exits with code 0.
The file location and these two checks are defined once, in `scripts/speak-pid-rule.sh`. The wrapper and the stop script both read that file.

The mod saves the text of the last reply in `${XDG_STATE_HOME:-~/.local/state}/speak-reply/last-reply.txt`.
Only you can read it (folder mode 0700, file mode 0600). `/speak last` reads this file only when the session has no reply yet.

## Manual checks

Do these checks in a live session after you install the mod. Use the fullscreen layout, so that a click is a real press.

1. Press the speaker control under a reply. You hear the whole reply, and the control reads `Stop`.
2. Press the control again. The speech stops, and the control reads `Speak` again.
3. Start a speech, then type `/speak stop`. The speech stops.
4. Start a speech, then run `bash scripts/speak-stop.sh` from the plugin folder in a terminal. The speech stops.
5. Ask for a long reply (more than 6000 characters) and press its control. You hear all of it. With `maxChars` set, the speech ends with "The rest is on screen."
6. Get two replies in a row. Press the control of the first reply, then the control of the second reply. Only the second reply speaks.
7. Type `/speak on`, then send one prompt. The reply speaks with no press. Type `/speak off` after the check.

The automatic tests do not check these items in a live session:

- Real audio from Phonon, Piper and `pw-play`.
- A real mouse click on the control.
- The mod folder (`$.plugin.root`) that Claude Code gives the mod when it loads it.

## Remove the old Stop hook

Do this step only after the mod passes all the manual checks.

An older setup speaks each reply with a Stop hook that runs `$HOME/.local/bin/speak-reply`.
With that hook and auto-speak on, you hear each reply two times.
This fish command removes only that Stop hook from `~/.claude/settings.json`.
It keeps all other Stop hooks and all other settings.
It first makes a backup named `settings.json.bak-<date>`.
If `settings.json` is a link, the command changes the file that the link points to, and the backup is next to that file.

```fish
set settings (realpath ~/.claude/settings.json)
set backup $settings.bak-(date +%Y%m%d-%H%M%S)
set hook '$HOME/.local/bin/speak-reply'
if jq --exit-status --arg command $hook 'any(.hooks.Stop[]?.hooks[]?; .command == $command)' $settings >/dev/null
    cp --archive $settings $backup
    and jq --arg command $hook 'if .hooks.Stop then .hooks.Stop |= map(if any(.hooks[]?; .command == $command) then (.hooks |= map(select(.command != $command))) | select(.hooks | length > 0) else . end) else . end' $settings >$settings.tmp
    and chmod --reference=$settings $settings.tmp
    and mv $settings.tmp $settings
    and echo "Removed the speak-reply Stop hook. Backup: $backup"
else
    echo "Found no speak-reply Stop hook. Nothing changed."
end
```

If a Stop group holds only the speak-reply hook, the command removes the whole group.
To undo, copy the backup back to `~/.claude/settings.json`.

## Tests

Go to the mod folder first, install the development tools with Bun (Biome and TypeScript), then run the check command:

```sh
cd ~/src/claude-code-speak
bun install
bash tests/check.sh
```

With mise, `mise run check` runs the same command. `bun run check` does the same.

`tests/check.sh` is the check command. It runs these checks in order, and it stops at the first failed check with a non-zero exit code:

1. `bun run lint`: Biome checks the lint and the format of the TypeScript and JSON files. `bun run format` formats the files.
2. `bun run typecheck`: TypeScript checks the mod against the type files of Claude Code. The type files are in `.claude-plugin/types/`, which is git-ignored. Claude Code writes them when you load the mod from a folder in a session (`claude --plugin-dir .`). If the folder does not exist, the check prints a skip line and passes. CI has no such session, so the type check is local only.
3. `claude plugin validate .`
4. `claude plugin test .`
5. `bash tests/wrapper.check.sh`
6. `bash tests/phonon.check.sh`
7. `bash tests/save-reply.check.sh`

`tests/phonon.check.sh` runs the engine script of Phonon with a fake `ptts`.
`tests/wrapper.check.sh` runs the wrapper script with a fake Piper and a fake player, and stops it with the stop script of the mod, `scripts/speak-stop.sh`.
It also checks the pid rule: a stop ends only the wrapper script, and a pid file that holds no process id is removed with exit code 1.
The checks need no script in `~/.local/bin`.

## Security

The mod runs with your permissions. It is not sandboxed. It runs shell scripts and programs, such as `ptts`, Piper and `pw-play`, under your user account. The scripts can read and change the files that your user account can change. Read the code before you install the mod.

To report a security problem, see [SECURITY.md](SECURITY.md).

## License

GNU Affero General Public License, version 3. See `LICENSE`.
