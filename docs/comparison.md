# Comparison with other tools

Checked on 2026-12-26 against the official READMEs: Archify 3.4.0, Excalidraw MCP 0.3.2, draw.io MCP (latest commit) and Eraser Diagrams 0.8.2. "Not mentioned" means the documents we read do not say, not that the feature is missing.

| | Archify | Excalidraw MCP | draw.io MCP | Eraser Diagrams | chatdraw |
|---|---|---|---|---|---|
| **Layout** | The AI decides. Architecture diagrams can opt into automatic placement | The AI gives coordinates | Mermaid, PlantUML and CSV are laid out by the server. For draw.io XML, the AI gives coordinates, with optional ELK layout and libavoid routing | The AI gives coordinates, the engine routes connections | Templates and an engine. Positions set by a person are kept |
| **Color** | 8 presets, light and dark | A palette suggested to the AI | A calm default theme, other themes and styles by prompt | Palette or any CSS color, can be restricted | Neutral with one accent. Up to three pale backgrounds when boxes are of different kinds |
| **Icons** | 107 built-in brand marks | Not mentioned | Search over 10,000+ shapes, including AWS, Azure, GCP and Kubernetes, plus an icon service | By name, from a hosted catalog | Search over product logos and general icons, plus your own SVGs |
| **Editing by hand** | Direct Edit inside the generated HTML | Fullscreen editing | draw.io editor | Edited as data and rendered again. No graphical editor mentioned | Same canvas as the AI, at the same time |
| **AI connection** | Skill | Remote and local MCP | Remote and local MCP, plugins | CLI, Node API | Built-in chat with your own AI, local MCP |
| **License** | Apache-2.0 | MIT | AGPL-3.0 | MIT | MIT |

## What we borrowed

- **Archify:** a fixed structure for each kind of diagram, and rejecting invalid input with an explanation that helps to fix it.
- **Excalidraw:** drawing right away with the `R`, `A` and `V` shortcuts, and the hand-drawn look.
- **draw.io:** having the AI search for icons and use their exact names.
- **Eraser:** leaving arrow paths and label positions to the engine.

## Interaction

Tried by hand on 2026-12-24 with Excalidraw 0.18.1, tldraw 5.7.0 and draw.io on the web. These were still the latest releases of Excalidraw and tldraw on 2026-12-26. `-` means not checked.

| Action | Excalidraw | tldraw | draw.io | chatdraw |
|---|---|---|---|---|
| Double-click on empty space | Text | Text | Shape picker | Text |
| Area selection | Only what is fully inside | Anything it touches | - | Only what is fully inside |
| Selecting an arrow | Handles at both ends | Handles at both ends | - | Handles at both ends, to connect it to another shape |
| Dropping an arrow on empty space | Loose arrow | - | - | Creates a new shape and connects it |
| `Cmd` + arrow key | Faint preview, added on release | - | - | Same as Excalidraw |
| Right-click | Edit menu | Edit menu | - | Edit menu |

An arrow in chatdraw always connects two shapes. With loose arrows, the AI could not read the structure, and the arrows would not follow when shapes move.

## What we avoid

- Many colors at once. Zones and titles tell most things apart, and color is a quiet addition.
- Gradients, shadows and glow.
- Leaving pixel coordinates to the AI.

## Use of code

draw.io MCP is under the AGPL, so we took no code from it and only read its public documentation. No code from the tools above is in this repository. The hand-drawn look uses Rough.js, an MIT library.

## Sources

- https://github.com/tt-a1i/archify
- https://github.com/excalidraw/excalidraw-mcp
- https://github.com/jgraph/drawio-mcp
- https://github.com/eraserlabs/eraser-diagrams
- https://www.eraser.io/blog/open-sourcing-eraser-diagrams
