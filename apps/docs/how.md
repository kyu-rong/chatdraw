---
aside: false
---

# How it works

chatdraw is one program on your computer, and your browser shows it. We have no server that your drawings pass through.

![On your computer, the browser and your AI tool talk to chatdraw, which saves files. Only the conversation and the drawing go to the AI provider](picture:whole)

## Any AI fits

The part that talks to an AI and the part that draws are separate. [pi](https://github.com/earendil-works/pi) joins them.

![An API key, an account and an installed app reach the drawing tools through pi-ai and pi-agent-core. A tool that supports MCP uses the drawing tools directly](picture:vendors)

| Part | What it does |
|---|---|
| `pi-ai` | Makes every provider look the same |
| `pi-agent-core` | Lets the AI use a tool and check the result, again and again until it is done |
| Drawing tools | Add and connect boxes, without knowing which AI is asking |

So you can change the AI in the middle of a conversation and keep drawing. Your own tool, connected over MCP, uses the same drawing tools without pi.

## From a sentence to a picture

The AI answers with a list of boxes and arrows, not with an image. The layout engine finds a place for each, and you see them while the answer is still arriving.

![You ask chatdraw, which sends the request and the drawing to your AI. The AI answers with boxes and arrows, the layout engine gives each a place, and chatdraw draws them as they arrive](picture:request)

## Why you may not need an API key

If you use Claude Code or Codex, it is already signed in on your computer. chatdraw starts that app with drawing tools only, and the app asks its provider by itself. chatdraw never reads the sign-in.

![chatdraw asks Claude Code whether it is signed in, then asks it to draw. Claude Code asks Anthropic with its own sign-in and answers with boxes and arrows](picture:signin)

## One order for every change

Every change goes through one Session, whether it comes from your mouse or an AI. It puts the changes in order, updates every screen and saves the file, so you can keep drawing while the AI does.

![You, the built-in chat and your AI tool send changes to one Session, which updates every screen and saves the file](picture:session)

## Inside the code

An arrow means "uses". `core` holds the commands and the layout, and knows nothing about browsers, networks, files or AI.

![cli uses server. server uses core and icons, icons uses people, and web uses core](picture:code)

[Architecture on GitHub](https://github.com/kyu-rong/chatdraw/blob/main/docs/architecture.md) has the rest.

## Built on open source

chatdraw exists thanks to these projects. This is what each one does in it.

![web uses TanStack Hotkeys and Pretendard and other fonts, core uses Rough.js and Zod, server uses pi, the MCP SDK and ws, and icons uses Lucide, SVG Logos and Simple Icons](picture:stack)

| Project | Used for | License |
|---|---|---|
| [pi](https://github.com/earendil-works/pi) | Connecting every AI and letting it use tools | MIT |
| [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) | Connecting tools such as Claude Code and Codex | MIT |
| [ws](https://github.com/websockets/ws) | Sending changes to every screen at once | MIT |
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
