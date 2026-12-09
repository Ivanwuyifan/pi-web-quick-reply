# pi-web-quick-reply

One-click replies for [pi](https://github.com/earendil-works/pi) and [PI WEB](https://github.com/Gang-of-Beads/pi-web).

When an agent needs you to reply with an exact phrase, such as an approval like `approve deploy a1b2c3`, you normally copy the phrase from its message and type it back. With this package the agent offers the replies instead, and PI WEB shows them as buttons. Pressing one sends that text as your own message, exactly as if you had typed it.

## Install

```bash
pi install npm:pi-web-quick-reply
```

Or from a checkout:

```bash
pi install /path/to/pi-web-quick-reply
```

PI WEB finds the browser plugin (`quick-reply`) in installed pi packages. Reload the PI WEB tab after installing, and start a new session (or `/reload`) so the session loads the tool.

## How it works

The package adds one tool, `offer_reply`:

```json
{ "prompt": "Approve the deploy", "replies": ["approve deploy a1b2c3", "cancel"] }
```

| Field | Rule |
|---|---|
| `prompt` | Optional. One short line shown above the buttons. |
| `replies` | 1-4 exact messages. Each is sent verbatim; whitespace is collapsed and duplicates are dropped. |

- The tool records the replies as a `quick-reply-offer` session entry and returns at once. Its result tells the agent that nothing is approved yet and that it should end its turn and act on your next message.
- In PI WEB the entry is drawn as buttons; the first is the primary one. A press sends the reply through PI WEB's normal send path, so the message is yours: it carries the same identity as a typed message.
- The card reads the transcript to know whether it was answered. Once your next message arrives it shows `Sent "…"`, or "Answered with another message" if you typed something else, and the buttons disappear. Every tab and every reload agree.
- A press is sent once while it is in flight; a failed send can be pressed again.
- On a PI WEB that cannot send for a card, the button puts the text in the composer instead.
- In pi's terminal the entry shows `Reply with: …`, the phrase to type.

The tool never answers for you. That is the point: approvals that must come from a person keep coming from a person, with one click instead of copy and paste.

## Compatibility

- pi 1.x. The terminal entry and the PI WEB card need pi's entry renderers; on a host without them only the tool result remains.
- PI WEB with the browser plugin API v2 and `sendMessage` on message renderers.
- Do not install it next to another package that registers a tool named `offer_reply`.

## Development

```bash
npm ci
npm run check
```

`check` runs the type check, the unit tests, a smoke test that loads the extension through the real pi host, and a rebuild of `dist/browser/pi-web-plugin.js` that fails if the committed bundle is stale. Commit the rebuilt bundle with any change under `src/`.

## License

MIT
