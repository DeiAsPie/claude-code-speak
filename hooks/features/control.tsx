import { atom, read } from "claude-code";
import type { On, PluginOptions } from "claude-code";

import { controlLabel, hintFor } from "../../src/control";
import { replyForRow } from "../../src/replies";
import { toggleSpeech } from "../speech";
import type { Reply, Speaking } from "../../types";

// The state library reads each atom from a const of the file that uses it.
const replies = atom(
  { plugin: "speak", key: "replies" } as const,
  [] as Reply[],
  { shape: "replies-1" },
);
const speaking = atom(
  { plugin: "speak", key: "speaking" } as const,
  null as Speaking | null,
  { shape: "speaking-2" },
);

/** Draw the speaker control under the last block of a finished reply. */
export const registerControl = (on: On, options: PluginOptions): void => {
  on("ui.render", { component: "AssistantMessage" }, async ($, e, next) => {
    const reply = replyForRow(await read($, replies), {
      requestId: e.requestId,
      text: e.props.text,
    });
    if (reply === undefined) return next(e);

    const { Box, Button, Text } = $.ui.resolve(e);
    const isSpeaking = (await read($, speaking))?.id === reply.id;
    const hint = hintFor(e.viewport);

    return (
      <Box flexDirection="column">
        {await next(e)}
        <Box flexDirection="row" paddingLeft={2} gap={1} marginTop={1}>
          <Button
            key="speak"
            plain
            label={controlLabel(
              String(options.glyph ?? ""),
              String(options.stopGlyph ?? ""),
              isSpeaking,
            )}
            onPress={() => toggleSpeech($, reply, options)}
          />
          {hint === undefined ? null : <Text dimColor>{hint}</Text>}
        </Box>
      </Box>
    );
  });
};
