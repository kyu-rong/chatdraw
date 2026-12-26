<img src="packages/web/logo.svg" width="72" alt="">

# chatdraw

English | [한국어](README.ko.md) | [简体中文](README.zh-CN.md)

Draw diagrams with the AI you already use, then fix the details by hand. Inspired by [Excalidraw](https://github.com/excalidraw/excalidraw).

[![Asking for a diagram, changing its look and exporting it](docs/demo.gif)](docs/demo.mp4)

## Start

```bash
npx chatdraw   # Node 24 or later. Not on npm yet
```

Connect Claude Code, ChatGPT, OpenRouter or an API key in the panel at the top right, and ask for a diagram. Press `/` to see everything else you can do.

Diagrams and logins stay on your computer. Only what you ask the AI is sent to it.

To draw from Claude Code:

```bash
claude mcp add --transport http chatdraw http://localhost:4747/mcp
```

## Develop

```bash
pnpm install
pnpm dev      # http://localhost:4747
pnpm verify   # all checks
```

[Architecture](docs/architecture.md) · [Comparison with other tools](docs/comparison.md) · [MIT license](LICENSE)
