# Compared with other tools

Each of these tools is good at something different. This page is about two things: who decides where the boxes go when an AI draws, and how you change the result by hand. With most of them you can also ask the AI for changes.

| Tool | Who places what the AI draws | How you change it by hand | License |
|---|---|---|---|
| **chatdraw** | The AI chooses areas or rough places for some kinds, the layout engine does the rest | On the same canvas as the AI | MIT |
| Excalidraw | Its text to diagram goes through Mermaid, which is laid out automatically | On its canvas | MIT |
| Excalidraw MCP | The AI | In a full-screen editor | MIT, stated in its package |
| draw.io MCP | draw.io for Mermaid, PlantUML and most CSV. The AI for draw.io XML, with an optional layout step. In its fast mode the AI gives rows and columns | In the draw.io editor | AGPL-3.0. The code of the editor is Apache-2.0 |
| Mermaid | Its layout engine | In the text | MIT |
| Eraser Diagrams | The AI places the boxes, the engine routes the lines | In the data, then render again | MIT |
| Archify | The AI chooses rows, columns or lanes for some kinds, its renderer does the rest | In the generated HTML. Boxes can be moved in 7 of 10 kinds | Apache-2.0 |

## When another tool fits better

- **You want to keep drawings in the cloud for good.** chatdraw.app has no accounts or list of drawings yet, and deletes a diagram 30 days after its last change.
- **You sketch freehand.** chatdraw has no pen, and Excalidraw is made for this.
- **You want the diagram as text next to your code.** Mermaid is text, and GitHub shows it in Markdown files.
- **You already have draw.io files.** chatdraw cannot open them.

## When chatdraw fits

- **You want to describe a diagram and then fix it yourself.** You and the AI work on the same canvas, and what you moved stays where you put it, unless you ask to move or tidy it.
- **You want to choose the AI.** Give the same link to another AI and it goes on with the drawing.
- **You want to undo safely.** One undo normally takes back a whole request and leaves your other work. Arrows you attached to a box that goes away go with it.

## How much of it comes from Excalidraw?

A lot of what it feels like to draw by hand. The toolbar, the order of the tools and most of their shortcuts follow Excalidraw, because many people already know them and they work well. We are grateful for it.

What differs is how an AI draws. With Excalidraw's MCP the AI places the boxes, and Excalidraw's own text to diagram lays them out through Mermaid. In chatdraw the AI and you send the same commands, and a layout engine arranges the drawing around what you moved.

## How this page was checked

We read the official pages of each tool on 2026-12-28: [Excalidraw](https://github.com/excalidraw/excalidraw), [Excalidraw MCP](https://github.com/excalidraw/excalidraw-mcp), [draw.io](https://github.com/jgraph/drawio), [draw.io MCP](https://github.com/jgraph/drawio-mcp), [Mermaid](https://github.com/mermaid-js/mermaid), [Eraser Diagrams](https://github.com/eraserlabs/eraser-diagrams), [Archify](https://github.com/tt-a1i/archify). These tools change quickly. If something here is wrong or out of date, please [tell us](https://github.com/kyu-rong/chatdraw/issues/new/choose) and we will correct it.
