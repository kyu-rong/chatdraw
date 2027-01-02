# Architecture

English | [한국어](architecture.ko.md) | [简体中文](architecture.zh-CN.md)

People and AI send the same **commands**. One Session on the server puts them in order, then updates every screen and saves the file.

![You, Claude Code and the built-in chat send commands to one Session, which updates every screen and saves the file](images/overview.svg)

## Packages

`apps/` holds what people open in a browser: `web`, the editor, and `docs`, the website. `server` in the same folder is chatdraw.app: it saves diagrams in Postgres and gives each one a view link and an edit link. `packages/` holds what other code uses.

![cli imports npx-server and icons, npx-server imports tools and icons, and tools and web import core. cli also ships the built web files](images/packages.svg)

`core` knows nothing about the browser, network, files or AI. Only `cli` goes to npm, with the others bundled in.

### Folders and dependency direction

A folder can import only from the ones above it. `pnpm lint` checks this.

![core: model, geometry, routing, layout, commands, render. npx-server: rooms, ai, http. web: shared, canvas, editor, ui, chat](images/layers.svg)

## Built-in chat

![A message goes to Chat, then to the pi Agent, which asks pi-ai and runs agent-tools.ts, whose commands go to the Session](images/harness.svg)

[pi](https://github.com/earendil-works/pi) connects the AI providers and runs the loop. The tools are the same as over MCP.

### Claude Code and Codex without setup

![When the page opens, chatdraw asks Claude Code or Codex on the same computer whether it is signed in. For each request it starts that app with drawing tools only, and the app asks Anthropic or OpenAI with its own sign-in](images/local-apps.svg)

chatdraw runs on your computer, so it can start the apps installed there. It only asks whether they are signed in and never reads the sign-in itself. This is why a hosted website could not do the same.

## Rules to keep

- **People and the AI use the same commands.** A new command, field or value also needs a control on screen. `apps/web/test/hands.test.ts` uses the real app with a pointer and a keyboard, and fails until a person can make everything that the AI can. `controls.test.ts` keeps the toolbar and the + list short.
- **The layout engine computes positions.** The AI gives the structure or rough cells, and an exact place only when the user asks for one.
- **What a person moved stays.** The engine and the AI place other things around it.
- **One request is one undo.** Undo reverts only those changes, not the work of others.
- **Themes never move anything.** They change only the look.
- **Saved diagrams keep opening.** `FORMAT` in `core/src/commands/protocol.ts` says how a file is written, as `MAJOR.MINOR.PATCH`. New fields raise MINOR: an older chatdraw opens the file and keeps what it does not know. Only what it could not read right raises MAJOR: it then asks to update instead of opening the file.

## Where to add things

| To add | Change |
|---|---|
| An editing feature | `core/src/commands` |
| A template or theme | `core/src/model/templates.ts`, `themes.ts` |
| A layout method | `core/src/layout` |
| A page of the website | `apps/docs`, in all three languages |
| A language | `core/src/model/locale.ts` |
| An AI tool | `tools/src/agent-tools.ts` |
| Something a person can do | `people/src/scenes` |
| Clothes, hair, a face or a hand for people | `people/src/clothes`, `people/src/body` |
| A color for people and their things | `colors/src`: a meaning in `semantic.ts`, a plain color in `palette.ts` |

## Limits

- `npx chatdraw` has no authentication, so do not expose it beyond `localhost`. `apps/server` is the one for the web.
