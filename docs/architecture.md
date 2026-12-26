# Architecture

The pictures are drawn with chatdraw. To change one, open its `.chatdraw.json` in `docs/images` with `node packages/cli/src/main.ts docs/images`, then export it as SVG over the old one.

## In one sentence

People, Claude Code and the built-in harness all send the same **commands**. A single **Session** puts them in order and sends the resulting **changes** back to everyone.

![You, Claude Code and the built-in chat send commands to one Session, which updates every screen and saves the file](images/overview.svg)

## Packages and dependency direction

![cli imports server and icons, server imports core and icons, and web imports core. cli also ships the built web files](images/packages.svg)

| Package | Responsible for | Knows nothing about |
|---|---|---|
| `core` | Document, commands, layout, routing, themes, scene | Browser, network, files, AI |
| `icons` | Searching the icon library and the original SVGs | Diagrams, network |
| `server` | Storage, sync, AI tools | Screen |
| `web` | Turning input into commands and drawing the scene on a canvas | AI providers, files |
| `cli` | The `npx chatdraw` executable. Picks the folder and port, then opens the browser | Diagrams, AI |

### Folders and dependency direction

The folders of each package form layers. A folder can import only from the ones above it in the picture. Imports in the other direction and circular imports fail in `pnpm lint` and CI. The order is set by `layers` in `vite.config.ts`, so add new folders there too.

![core: model, geometry, routing, layout, commands, render. server: rooms, ai, http. web: shared, canvas, editor, ui, chat](images/layers.svg)

| Folder | Responsible for |
|---|---|
| `core/model` | Document format, structures (templates), themes, languages, sections |
| `core/geometry` | Sizes of shapes and text, borders of groups and zones, geometry of messages, circles and tables |
| `core/routing` | Paths of arrows and places for their labels |
| `core/layout` | Layout of each structure. `index.ts` picks the method, and each other file handles one |
| `core/commands` | Commands, undo, and the protocol with the server |
| `core/render` | Shapes to draw, folding, SVG |
| `server/rooms` | Storing diagrams and editing them together |
| `server/ai` | AI providers, chat, AI tools, live drawing |
| `server/http` | HTTP routes and MCP |
| `web/shared` | Server connection, translations, interface icons |
| `web/canvas` | Zooming, panning and drawing on the canvas |
| `web/editor` | What is pointed at (`targets`), dragging (`editor`), snapping (`snapping`), turning gestures into commands (`commands`), selection marks (`overlay`), copying (`clip`) |
| `web/ui` | Styling bar, menus, dialogs, text input, shortcuts |
| `web/chat` | Chat panel |

Files directly in the `src` of a package (`index.ts`, `main.ts` and so on) tie the folders together, so they can import from all of them. Files inside folders cannot import these.

## Where to extend

| To add | Change | What follows by itself |
|---|---|---|
| An editing feature | One entry in `core/commands/commands.ts` | Input validation, MCP schema, undo, sync |
| A layout method | One file in `core/layout`, and the condition that picks it in `layout/index.ts` | Laying out each section on its own, running once after the commands |
| A theme | One entry in `core/model/themes.ts`. A new font also needs `web/style.css` and `THIRD-PARTY-LICENSES.txt` | Theme list, PNG and SVG export |
| A template | One entry in `core/model/templates.ts` | Structure picker and its preview, the choices given to the AI, zone layout |
| A language | One line in `core/model/locale.ts`, then the translations the type checker asks for | Interface, zone titles, the language choices given to the AI |
| A shortcut | The table in `web/ui/shortcuts.ts` | Keys per operating system, marks on buttons, help |
| A shape | `shapes` in `core/model/model.ts`, `depth` in `core/geometry/geometry.ts`, `outlineOf` in `core/render/scene.ts`. For the toolbar, also the shortcut, icon and name in `web` | Selecting, resizing, rotating, connection points, PNG and SVG export |
| An icon source (a set or a remote store) | One implementation of `IconSource` in `icons` | Icon search for the AI and people |
| An export format | A function that draws the three kinds of `Prim` (path, text, icon) | All themes and shapes |
| A way to connect an AI | An adapter around the list in `server/ai/agent-tools.ts` | All tools and their instructions |

## Key decisions

### The server decides the order (no CRDT)

A client shows its own commands at once and sends them to the server. The screen is always `the document confirmed by the server + my commands not confirmed yet`.

- The layout engine depends on the current state, for example to find a free spot. Running commands in order in one place keeps shapes from overlapping.
- Conflicts are settled per property, and the last change wins. If one person changes a name and another the position, both stay.
- The cost: it does not suit long offline editing that is merged later. If that is ever needed, consider a CRDT such as Yjs.

### Undo reverts changes, not the whole document

The session keeps the document before and after each change and applies the difference in reverse. Properties that someone else changed since then are left alone. People can undo only their own changes and those of the AI. When the AI handles one request in several steps, consecutive changes with the same `request` are undone together.

The AI in the built-in chat passes on who asked (`onBehalfOf`), so only that person can undo its work. An AI connected over MCP does not say who asked, so anyone can undo it.

### Versions are whole files

Undo is lost when the server stops, so anything worth keeping goes to `diagrams/.history/<id>/<time>.json`. A version is kept when work resumes, after 3 minutes without changes, and right before the AI edits. It is skipped if nothing changed. Only the latest 100 unnamed versions of each diagram are kept, and named ones are never removed. Versions use the same format as diagrams, so the same code reads and draws them. Restoring is a change like any other, so `Cmd+Z` undoes it.

### The built-in harness only wraps the tools

![A message goes to Chat, then to the pi Agent, which asks pi-ai and runs agent-tools.ts, whose commands go to the Session](images/harness.svg)

- The tools are the same as for MCP. `chat.ts` turns them into pi's format, leaves out `diagram` and `request`, and lets the server fill those in. The AI can edit only the open diagram, and one request is always undone in one step.
- **One call to the AI is enough.** Running a tool takes less than 0.1 seconds, and nearly all the time goes to waiting for the AI. So `edit_diagram` in the chat takes the frame (`start`), the changes (`changes`) and the reply to show at the end (`reply`) together. The AI is called again only if something was wrong.
  - `start` and `reply` are declared as required. If they were optional, the AI would leave them out or draw in several calls. If `reply` is still missing, the drawing is kept and the AI is called once more. If `start` is missing on an empty diagram, the call is rejected.
  - The AI gives icons by name, and `IconLibrary.pick` finds them. It accepts only a certain match, so that a box never gets a wrong logo, and otherwise leaves the icon out. Over MCP, the names it could not find are returned as `iconsNotFound`.
- Each request carries the current diagram and selection, which saves the AI from reading the diagram again after a person edits it. The cost is that input grows with the conversation. For now, "New chat" clears it.
- One request calls the AI at most 12 times, so that endless tool calls cannot run up costs.
- Keys are stored in `~/.chatdraw/credentials.json`, readable only by the owner. Environment variables of the shell are not read, and responses never contain keys.
- Models differ in the thinking levels they offer, so `aiStatus` reads the levels from pi's model data. The model and level are sent with every message, so they can change in the middle of a conversation.

### Logins follow what each company allows

Checked against the official pages on 2026-12-26. Check them again before selling anything.

- **ChatGPT:** pi signs in with OpenAI's [Sign in with ChatGPT](https://developers.openai.com/siwc/token-sharing-open-source) flow. Using a ChatGPT plan this way is open to open-source and locally hosted apps. Paid or remotely hosted apps have to apply to OpenAI. The available models depend on the plan, so chatdraw asks OpenAI for the list and falls back to `CHATGPT_MODELS`.
- **OpenRouter:** pi's browser login is used as is.
- **Claude subscription:** Anthropic does not let other products offer Claude login or route requests through a user's plan credentials. So chatdraw runs the unmodified Claude Code that the user installed and logged in to, and never reads the login. [Offering Claude Code in a product](https://code.claude.com/docs/en/legal-and-compliance) requires agreeing to the Commercial Terms, and usage cannot be resold.
- **Google and Anthropic API:** API keys only.

### Claude Code is one more provider

`claude-code.ts` wraps `claude -p` as a provider for pi. Claude Code normally calls tools and loops on its own. In chatdraw pi has to run the loop, so that live drawing, the call limit and undo work the same as with other models.

![Claude Code writes a tool call and waits on an MCP request. claude-code.ts passes the call to pi, pi runs it on the Session, and the result answers the waiting request](images/claude-code.svg)

- Every request starts a new process, and the earlier conversation is passed as text. The conversation continues even after switching to another company's model.
- The built-in tools for files and commands are turned off, and the user's other MCP servers and hooks are not loaded.

### Drawing while the AI writes

The built-in chat does not wait for the whole `edit_diagram` call. `drawing.ts` puts each change on the diagram as soon as it is complete. `Session.draft` does not append changes. Each time, it runs all changes that have arrived again from the original document, because in some templates appending gives a different layout from drawing at once. Edits made by people in the meantime are put back on top.

- The tool still makes the final decision. If any change is invalid, everything drawn so far is removed and the AI is told why.
- Stopping keeps what has been drawn. Undoing while it draws removes everything and stops the request.
- Changes that arrive all at once (as with Google models) are spread over at most about 1.5 seconds.
- If `start` comes after the changes, drawing waits until everything has arrived.
- Live drawing happens only when `edit_diagram` is the first tool call in a message, because an earlier tool could change the diagram.
- Over MCP, tool calls arrive complete, so this does not apply.

### The AI never sees coordinates

Commands with `audience: 'human'` do not appear in the MCP schema. The AI decides zones and connections, and the engine computes positions. A node moved by a person becomes `pinned`, and the AI's command to move it is rejected unless the user explicitly asked.

### People can pick the structure first

A structure picked on the empty canvas is stored as `meta.chosen`, and from then on the AI cannot change the template. The built-in chat and MCP use the same commands, so this holds for both. The previews come from the real layout engine (`sampleDoc`), so they always match the result.

### Layout: everything at first, only free spots after a person's edit

Until a person moves something, every structure except `free` is laid out again as a whole after each change. That is why drawing in several steps gives the same result as drawing at once. After a person moves anything, existing nodes stay and only new nodes get a place. The one exception is inserting between two adjacent nodes, which moves the later one, since otherwise the arrow would run backwards. Nodes moved by a person stay put even then.

- **Direction:** `cloud` and `workflow` are laid out both rightward and downward, and the one that appears larger on screen is used. A flowchart always runs downward.
- **Box width** fits the text (`fit.ts`). If widening by up to 64px saves a line break, the box widens. If the text still takes two lines, they are split evenly. In structures with aligned columns, all boxes widen together. Boxes that a person moved or resized do not change.
- **Checking the result:** `flaws` counts hidden labels, labels that wrap although they would fit on one line, lines through boxes, labels that cross the border of an area, and lines that overlap each other or a border. If it finds any, the layout is tried again with wider spacing and the best one is kept.
- **Free layout:** the AI gives rough cells, and `openUp` pushes columns apart until the labels between neighboring boxes fit on one line.
- **Lanes:** the order within a lane is found by swapping places and counting how the real arrows cross. Above 24 nodes this takes too long and is skipped.
- **Detours:** if an arrow going back would cross a shape on every path, the router also looks for a way around the outside (`detours`).
- **Groups** (region, VPC and so on) are laid out from the inside, each as one block. Borders are not stored. They are computed from the nodes inside, so they follow when nodes move.
- **Zones** of a template (actors, process and so on) are also computed from the nodes inside at first. Once a person moves or resizes one, the places of all visible zones are stored in `doc.zones`, so that the others do not move along. Titles, styling and removal are stored there too. If the AI later adds a node, only the border widens to wrap it.
- **Sections** (`sections.ts`): one canvas can hold several structures. Each group with a `template` is a section. The engine lays it out as a separate document (`slice`, `merge`) and then places the sections without overlap (`settle`). Sections touched by a person do not move. Zones inside a section are stored as `section--zone`.
- **Venn diagrams** (`layout/sets.ts`) store only which circles an item belongs to. The circles grow until every text fits in its area. The limit is 3 circles, since 4 circles cannot show every intersection. Each group is one figure. All figures on a canvas get the same circle size and are arranged in the number of columns that appears largest. Areas with emphasized items are shaded (`areaOf`), which is how SQL joins show their answer.
- **Sequences** (`geometry/messages.ts`, `layout/sequence.ts`): the order (`Edge.step`) decides where a message goes, so the router is not involved. The AI gives the order as "after this message" (`after`) instead of `step`.
- **Database tables** (`geometry/table.ts`) store columns as lines such as `user_id bigint FK`. The size follows from the content and is not stored. Arrows between tables have a `relation` (1:1, 1:N, N:M) instead of arrowheads.

### Folding changes only the view

A folded group or section shows as a small card (`folding.ts`). Stored coordinates are always those of the unfolded state, so the layout engine and the AI know nothing about folding, and unfolding restores everything exactly. The two axes shrink separately without changing the order. The editor works in view coordinates, and `unfoldedMoves` turns them into stored ones. Lines touching a card are merged into one per other end.

### Arrows moved by a person are kept relative to their shapes

A moved path is stored as the sides at both ends and its bends (`Edge.route`), and a moved label as a point on the line and a distance (`Edge.labelAt`). The engine draws these first and routes the rest around them. If a stored path would cross its own shape, the engine finds another path for the time being but keeps the stored one. Connecting the arrow to another shape, or a large move by the AI, removes it (`routing/bends.ts`).

### Diagrams keep their own icons

The SVGs used in a diagram are stored in its file under `icons`. The diagram stays the same if an icon set renames or drops an icon, or if it is opened on another computer. The library (`IconLibrary`) is used only for picking new icons.

- Originals never change, so they stay out of the edit history, undo and sync messages. The page loads them from `/icons/<diagram>/<id>`.
- The user's own SVGs live in `~/.chatdraw/icons`. They are added in the app or put in the folder directly. The id contains a hash of the contents, so an edited file becomes a new icon and existing diagrams keep the old one.
- An SVG can contain scripts. The page shows SVGs only as images, and a CSP keeps scripts from running even when the address is opened directly.

### Themes change only the look

Switching the theme never changes coordinates. Themes differ in fonts, colors, corners and how hand-drawn the lines look. Each theme has one accent color. Text width is an estimate, not a measurement, so the server and every browser get the same result in every theme.

Groups and zones are pale areas without a border, darker further in. A border would look like the arrows running beside it. `Surroundings.apart` keeps arrows 12px away from group edges and other arrows where there is room.

### Styling is mostly for people

Commands that change line color, line width, size, rotation and order are `audience: 'human'`, so the AI does not see them. The AI can set only the background of a box (`fill`), from four palette colors. Its instructions tell it to do so only when boxes are of different kinds, and to use at most three colors per diagram.

- Styling that was not set is not stored. So it follows the theme, and older files look the same as before. Colors are names or `#rrggbb` only. Named colors turn dark on a dark theme.
- The geometry of shapes is only in `core/geometry/geometry.ts`. Arrows attach to the real border whatever the shape and angle.
- The preview during a drag and the final change use the same commands. They are sent once, on release, so one undo reverts them.
- `lookKeys` in `core/model/model.ts` decides what can be styled on each kind of target. The commands and the styling bar share this table.
- The size of borderless text (`shape: 'text'`) is computed from its content and font size. Lines wrap only if a width was set.
- A shape with a transparent background is selected by its border or text, so that a large box drawn around others does not cover them.

### Interface language and diagram language are separate

Buttons and hints follow the viewer's language, which is stored in the browser. Zone titles follow `meta.lang` stored in the diagram, so everyone sees the same diagram. Tool descriptions and errors read by the AI are in English only.

The bundled fonts were chosen for Latin and Korean. Other scripts may fall back to system fonts, so adding a language also means choosing fonts for it. Right-to-left languages also need a check of the interface layout.

## Development server

`pnpm dev` starts Vite on port 4747 and the chatdraw server on port 4748. Vite serves the interface and passes `/api`, `/ws`, `/mcp` and the other server routes on (`packages/web/vite.config.ts`). CSS changes apply in place, other interface changes reload the page, and server changes restart only the server. A restart clears the chat, because conversations live in memory.

## npm package

Only `packages/cli` is meant for npm. Our own packages (`core`, `server`, `icons`) are bundled into one file, and external packages are installed as dependencies. pi loads its login code at runtime by file location, so bundling it would break login. When you add an external package to `core`, `server` or `icons`, add it to the `dependencies` of `cli` too.

The web files include external libraries and fonts. When you add one to `web` or `core`, add its license to `packages/cli/THIRD-PARTY-LICENSES.txt`.

## Rendering

What is already done:

- Unchanged nodes stay the same objects, so a `WeakMap` reuses their shapes.
- `Path2D` objects are created once per shape, and arrow labels are measured once per theme.
- A spatial index (`grid.ts`) limits routing and label placement to nearby nodes and lines, and a candidate is dropped as soon as it is worse than the best one.
- Shapes outside the view are not drawn.
- The diagram and the selection are on two canvases, so moving the cursor does not redraw the diagram.
- Each frame draws once and builds the scene at most once.
- Transitions move and fade the old and new shapes without computing paths again. They are off when the operating system asks for reduced motion.

Time to build the scene while dragging one node (Apple Silicon Mac, Node 24, median, measured on 2026-12-26 with `node packages/core/test/bench.ts`):

| Nodes | Arrows | Time |
|---|---|---|
| 20 | 21 | 0.6ms |
| 100 | 120 | 1.7ms |
| 500 | 637 | 6.7ms |
| 1000 | 1291 | 12.5ms |

A frame at 60fps is about 16.7ms. The table does not include drawing on the canvas, so 1000 nodes may drop below 60fps. If that matters, recompute only the arrows near the moved node. To measure in the browser, add `?perf` to the address and look for `chatdraw:scene` and `chatdraw:draw` in the Performance tab.

## Where to start reading

1. **Harness:** compare `mcp.ts` and `chat.ts`, which wrap the same tools. Over MCP, Claude Code handles the conversation, loop, stopping, errors and limits. `chat.ts` handles them itself. The tests in `server/test` check this for free with a scripted AI.
2. **Canvas performance:** see how `grid.ts` narrows down what to compare, then try recomputing only the arrows near the moved node. Compare with `bench.ts`.
3. **Editing together:** `core/commands/session.ts` and `web/shared/sync.ts`. Still open are authentication, receiving only the missed changes after reconnecting, and running several servers.

## Not done yet

- Conversations live only in memory and are lost when the server restarts. Long ones are not summarized.
- chatdraw does not sell AI usage. Only the user's own login or API key works.
- The server listens only on `localhost`. Clients choose their own participant id, so it must not be exposed without authentication.
- If the file of an open diagram is changed from outside, the screen does not update and the next save overwrites it.
- SVG exports embed whole font files. Themes that use D2Coding make files of about 5MB, because that font does not come in smaller pieces.
- Trademark terms for product logos have to be checked with each company before selling anything. They are separate from the licenses of the icon files.
