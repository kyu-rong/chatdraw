<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
  <img src="docs/images/logo-light.svg" width="72" alt="">
</picture>

# chatdraw

English | [한국어](README.ko.md) | [简体中文](README.zh-CN.md)

**Diagrams, drawn with the AI you already use.**

Ask for a diagram in your own words, then move, rename or delete anything yourself. [See more on the website](https://kyu-rong.github.io/chatdraw/).

![Design concert ticketing on AWS for a million people arriving at once. Keep them in line, never sell a seat twice, and keep selling when the payment provider or a whole region goes down.](docs/images/readme/en.gif)

<sub>Claude Opus 5.6 drew this with high reasoning. Only the time it spent thinking is shortened, and nothing is sped up.</sub>

## Start

```bash
npx chatdraw
```

You need [Node](https://nodejs.org) 24 or later. Your browser opens. Connect an AI in the panel at the top right: Claude Code or Codex on your computer, a ChatGPT or OpenRouter account, or an API key. Then ask for a diagram.

Diagrams and sign-ins stay on your computer. Only the conversation and the drawing go to the AI you chose.

## Why chatdraw

The best AI this year may not be the best one next year, so chatdraw is not tied to any company. [pi](https://github.com/earendil-works/pi) connects them all, and your drawings stay the same when you switch.

![Claude, GPT, Gemini, Grok and the next AI all reach chatdraw through pi](docs/images/readme/swap-en.png)

- **You can do everything the AI can.** Both use the same commands on the same canvas, starting from an empty one.
- **The AI decides what to draw, and a layout engine decides where.** Each does what it is good at.
- **One undo takes back a whole request.** What you changed yourself stays.

## More drawings from one request

| One table holds the order number, customer, address, products, categories and quantities. Show step by step how it splits from first to third normal form. | Draw the sequence of signing in with Google using OAuth with PKCE, including token refresh. |
| --- | --- |
| [![One table holds the order number, customer, address, products, categories and quantities. Show step by step how it splits from first to third normal form.](docs/images/examples/normal-en.svg)](docs/images/examples/normal-en.svg) | [![Draw the sequence of signing in with Google using OAuth with PKCE, including token refresh.](docs/images/examples/login-en.svg)](docs/images/examples/login-en.svg) |
| **Draw a new developer's first day as a story with people: arriving, greeting the team, a meeting, lunch and going home.** | **Compare what product managers, designers and developers do in a Venn diagram, including what they share.** |
| [![Draw a new developer's first day as a story with people: arriving, greeting the team, a meeting, lunch and going home.](docs/images/examples/story-en.svg)](docs/images/examples/story-en.svg) | [![Compare what product managers, designers and developers do in a Venn diagram, including what they share.](docs/images/examples/venn-en.svg)](docs/images/examples/venn-en.svg) |

## Ask from your own tool

Keep chatdraw running and connect the tool you use once:

```bash
claude mcp add --transport http chatdraw http://localhost:4747/mcp
codex mcp add chatdraw --url http://localhost:4747/mcp
grok mcp add chatdraw http://localhost:4747/mcp
```

Then ask it to draw in chatdraw. Other tools that support MCP can use the same address.

## Develop

```bash
pnpm install
pnpm dev      # http://localhost:4747
pnpm verify   # all checks
```

[How to contribute](CONTRIBUTING.md) · [Architecture](docs/architecture.md) · [Comparison with other tools](https://kyu-rong.github.io/chatdraw/compare)

## Thanks

Inspired by [Excalidraw](https://github.com/excalidraw/excalidraw). [pi](https://github.com/earendil-works/pi) connects the AI providers and runs the AI, and drawings use [Rough.js](https://github.com/rough-stuff/rough), [Lucide](https://lucide.dev), [SVG Logos](https://github.com/gilbarbara/logos), [Simple Icons](https://simpleicons.org) and open fonts. [Every project and its license](apps/docs/how.md#built-on-open-source).

[MIT license](LICENSE)
