---
aside: false
---

# How it works

Your AI app asks chatdraw to draw, and your browser shows the drawing. chatdraw has no AI of its own.

![Your AI app asks the chatdraw server to draw over MCP, and the browser shows it. The server keeps the diagrams. The AI app asks its own provider](picture:whole)

## Any AI fits

The drawing tools do not know which AI is asking. An AI app reaches them over [MCP](https://modelcontextprotocol.io), a standard way to give an AI tools. When you run chatdraw [on your own computer](./local), its own chat reaches them too, and [pi](https://github.com/earendil-works/pi) connects the AI.

![An API key, an account and an installed app reach the drawing tools through pi-ai and pi-agent-core. A tool that supports MCP uses the drawing tools directly](picture:vendors)

| Part | What it does |
|---|---|
| `pi-ai` | Makes every provider look the same |
| `pi-agent-core` | Lets the AI use a tool and check the result, again and again until it is done |
| Drawing tools | Add and connect boxes, without knowing which AI is asking |

So another AI can go on with a diagram that the first one started.

## From a sentence to a picture

The AI answers with a list of boxes and arrows, not with an image. The layout engine finds a place for each, and everyone who has the link open sees them appear.

![You ask your AI app, which sends boxes and arrows to chatdraw. The layout engine gives each a place, and chatdraw shows the drawing in your browser](picture:request)

## Without an API key on your own computer

On the web, you ask in an AI app that is already signed in. On your own computer it works in chatdraw's chat as well: chatdraw starts Claude Code or Codex with drawing tools only, and the app asks its provider by itself. chatdraw never reads the sign-in.

![chatdraw asks Claude Code whether it is signed in, then asks it to draw. Claude Code asks Anthropic with its own sign-in and answers with boxes and arrows](picture:signin)

## One order for every change

Every change goes through one Session, whether it comes from a mouse or an AI. It puts the changes in order, updates every screen and saves the diagram, so people and AIs can draw at the same time.

![You, another person and your AI app send changes to one Session, which updates every screen and saves the diagram](picture:session)

## Inside the code

An arrow means "uses". `core` holds the commands and the layout, and knows nothing about browsers, networks, files or AI.

![server and npx-server use tools, tools uses core and icons, and web uses core. cli uses npx-server](picture:code)

[Architecture on GitHub](https://github.com/kyu-rong/chatdraw/blob/main/docs/architecture.md) has the rest.

## Built on open source

chatdraw exists thanks to these projects. This is what each one does in it.

![web uses TanStack Hotkeys and Pretendard and other fonts, core uses Rough.js and Zod, server uses NestJS, Prisma, the MCP SDK and ws, npx-server uses pi, and icons uses Lucide, SVG Logos and Simple Icons](picture:stack)

| Project | Used for | License |
|---|---|---|
| [pi](https://github.com/earendil-works/pi) | Connecting every AI and letting it use tools | MIT |
| [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) | Connecting tools such as Claude Code and Codex | MIT |
| [ws](https://github.com/websockets/ws) | Sending changes to every screen at once | MIT |
| [NestJS](https://github.com/nestjs/nest) | The server of chatdraw.app | MIT |
| [Prisma](https://github.com/prisma/prisma) | Saving diagrams in [PostgreSQL](https://www.postgresql.org) | Apache-2.0 |
| [Zod](https://github.com/colinhacks/zod) | Checking the commands from the AI and the editor | MIT |
| [Rough.js](https://github.com/rough-stuff/rough) | The lines of the hand-drawn themes | MIT |
| [TanStack Hotkeys](https://github.com/TanStack/hotkeys) | Keyboard shortcuts | MIT |
| [Lucide](https://lucide.dev) | Plain icons | ISC |
| [SVG Logos](https://github.com/gilbarbara/logos) | Product logos | CC0 |
| [Simple Icons](https://simpleicons.org) | Product logos in one color | CC0 |
| [Pretendard](https://github.com/orioncactus/pretendard), [Gaegu](https://fonts.google.com/specimen/Gaegu), [Gowun Batang](https://fonts.google.com/specimen/Gowun+Batang), [Gowun Dodum](https://fonts.google.com/specimen/Gowun+Dodum), [Jua](https://fonts.google.com/specimen/Jua), [Galmuri](https://github.com/quiple/galmuri), [D2Coding](https://github.com/naver/d2codingfont) | The letters on the screen and in drawings | OFL |

Drawing by hand is inspired by [Excalidraw](https://github.com/excalidraw/excalidraw), and this site is made with [VitePress](https://github.com/vuejs/vitepress). The full licenses are inside the `chatdraw` npm package. Product logos are trademarks of their owners.

## These pictures

chatdraw drew every picture on this page and on [Why chatdraw](./why) while this site was built. [The commands](https://github.com/kyu-rong/chatdraw/blob/main/apps/docs/.vitepress/pictures.ts) are the same ones an AI sends.
