# Architecture

English | [한국어](architecture.ko.md) | [简体中文](architecture.zh-CN.md)

People and AI send the same **commands**. Each diagram has one Session on the server. It puts the commands in order, updates every screen and saves the diagram.

![You, your AI app and the built-in chat send commands to the Session of a diagram, which updates every screen and saves to Postgres or a file](images/overview.svg)

There are two servers, and both use the same engine and the same AI tools:

| | `apps/server` | `packages/npx-server` |
|---|---|---|
| Runs | On chatdraw.app | On your own computer, with `npx chatdraw` |
| Saves | In Postgres, until 30 days after the last change | In files, until you delete them |
| Who can open a diagram | Anyone with its view or edit link | Only this computer |
| The AI | Your AI app, over MCP | The same, or the built-in chat |

## Packages

`apps/` holds what people open in a browser: `web`, the editor, `server`, which is chatdraw.app, and `docs`, the website. `packages/` holds what other code uses.

![server and npx-server import tools, tools and web import core, and cli imports npx-server](images/packages.svg)

Both servers also use `icons`, the icon library, and serve the built files of `web`.
`core` knows nothing about the browser, network, files or AI. Only `cli` goes to npm, with the others bundled in.

### Folders and dependency direction

A folder can import only from the ones above it. `pnpm lint` checks this.

![core: model, geometry, routing, layout, commands, render. npx-server: rooms, ai, http. web: shared, canvas, editor, ui, chat](images/layers.svg)

## The web server

`api` and `infra` import `domain`, and `domain` imports neither. So the rules of links and diagrams do not depend on NestJS, Prisma or MCP. `pnpm lint` checks this too.

![api, with MCP, pages and live changes, and infra, with Postgres and the drawing threads, both import domain, which holds the rules of links and diagrams](images/server.svg)

- **Links are the only key.** The database keeps a hash of each link, so nobody can get a link out of a leaked database.
- **Drawing runs in its own threads.** One that takes too long is stopped, and everyone else goes on.
- **Only what is saved counts.** An AI's drawing shows while it is being made, and if it cannot be saved, every screen goes back to what is stored.
- **A migration may only add things.** The last version still runs while the database changes, and comes back if the new one does not work.
- **Use is counted, not watched.** The `uses` table holds numbers per day, without addresses or anything that was drawn or asked. `apps/server/aws/usage.sh` shows them. Google Analytics is only on the first page, and only when `GA_ID` is set, because the address of a diagram is the key to it.

Inside them, a folder says what its files do: `controller`, `usecase`, `live`, `limit` and `page` in `api`, and `model`, `repository`, `service` and `gateway` in `domain`. `repository` and `gateway` only say what is needed, and `infra` does it.

`bootstrap` puts the parts together, and `aws/` describes the machine and how a release gets there. No key is in this repository. The one that lets CloudFront reach the machine is in AWS, which writes it to the machine. A release signs in to AWS and npm as this workflow on GitHub, so there is no key to store.

## Built-in chat

Only in `npx chatdraw`.

![A message goes to Chat, then to the pi Agent, which asks pi-ai and runs agent-tools.ts, whose commands go to the Session](images/harness.svg)

[pi](https://github.com/earendil-works/pi) connects the AI providers and runs the loop. The tools are the same as over MCP.

### Claude Code and Codex without setup

![When the page opens, chatdraw asks Claude Code or Codex on the same computer whether it is signed in. For each request it starts that app with drawing tools only, and the app asks Anthropic or OpenAI with its own sign-in](images/local-apps.svg)

chatdraw runs on your computer, so it can start the apps installed there. It only asks whether they are signed in and never reads the sign-in itself. A website cannot do that, so chatdraw.app has no chat of its own.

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
| A rule for links, versions or how long a diagram stays | `apps/server/src/modules/domain` |
| Something a person can do | `people/src/scenes` |
| Clothes, hair, a face or a hand for people | `people/src/clothes`, `people/src/body` |
| A color for people and their things | `colors/src`: a meaning in `semantic.ts`, a plain color in `palette.ts` |

## Limits

- `npx chatdraw` has no authentication, so do not expose it beyond `localhost`. `apps/server` is the one for the web.
- `apps/server` runs as one process. Limits, live changes and undo are in its memory, so a second machine would need a shared place for them.
