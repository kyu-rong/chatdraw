<img src="packages/web/logo.svg" width="72" alt="">

# chatdraw

[한국어](README.ko.md)

Draw diagrams with the AI you already have, then fix the few spots you don't like by hand. Inspired by [Excalidraw](https://github.com/excalidraw/excalidraw).

**Bring your own AI.** chatdraw runs on your computer. Your diagrams and logins stay there, and only what you ask the AI about is sent to the AI provider you chose.

[![Asking for a diagram, changing its look and exporting it](docs/demo.gif)](docs/demo.mp4)

```bash
npx chatdraw   # not on npm yet. Requires Node 24 or later
```

Your browser opens. Connect an AI in the panel at the top right, then ask for a diagram.

| AI | How to connect |
|---|---|
| Claude Code | Detected automatically if it is installed and logged in. No API key needed. |
| OpenAI | Log in with ChatGPT or enter an API key. |
| OpenRouter | Log in with OpenRouter or enter an API key. |
| Google, Anthropic | Enter an API key. |

You can also draw from Claude Code itself:

```bash
claude mcp add --transport http chatdraw http://localhost:4747/mcp
```

## Using it

- Press `/` to see everything you can do. If nothing matches, your words go to the AI.
- `Cmd+Z` (`Ctrl+Z`) undoes a whole AI request at once. Things you moved by hand stay where you put them.
- Hold and drag after `R`, `D` or `O` to draw a rectangle, diamond or ellipse. Press `?` for all shortcuts.
- Export as PNG or SVG.

![You, Claude Code and the built-in chat edit the same diagram](docs/images/overview.svg)

Diagrams are saved in `~/.chatdraw/diagrams`. To use another folder, run `npx chatdraw <folder>`. To add your own icons, press `I` or put SVG files in `~/.chatdraw/icons`.

## Development

```bash
pnpm install
pnpm dev      # http://localhost:4747, diagrams are saved in ./diagrams, code changes show up by themselves
pnpm verify   # format, lint, types, tests and build
```

Design documents: [architecture](docs/architecture.md), [comparison with other tools](docs/comparison.md).

## License

[MIT](LICENSE). Product logos are trademarks of their owners.
