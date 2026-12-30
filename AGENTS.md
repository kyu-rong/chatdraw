# Working on chatdraw

For any AI coding agent. People should start with [CONTRIBUTING.md](CONTRIBUTING.md), and its rules apply to you too.

- [docs/architecture.md](docs/architecture.md) shows where things are and the rules to keep.
- Run tasks with `vpr`, as CI does: `vpr ci` for all checks, `vpr test` for one. Without a global `vpr`, use `pnpm exec vpr`.
- Run `vpr ci` before you say that something works.
- When the layout or the arrows change, run `vpr look` and let the user pick the better pictures before you open a pull request. Numbers cannot tell what looks good.
- Whatever the AI can make or change, a person can too, starting from an empty canvas. Add the control in the same change, and put rare things in the + list or behind a search so that few choices show at once.
- Everything a person can read or search by has natural English, Korean and Chinese in the same change. Look at the screen in all three. An internal name is not a caption. `lint.mjs` and `apps/web/test/languages.test.ts` check what they can.
- Never change files in `diagrams/`. They are the user's own drawings.
- Do not push or open a pull request until the user says so. Always open it as a draft (`gh pr create --draft`), and mark it ready or merge it only when the user says so.

## Draw every pull request

Every pull request has a picture near the top, drawn with chatdraw itself, so that a reader understands it before reading code.

- **The structure changes** (parts, how they connect, or the order in which things happen): show the structure with what changed standing out.
- **It stays the same**: show what makes the change easy to understand, such as what went wrong and what happens now. For a change on screen, screenshots from before and after do this.

1. Start chatdraw with a folder of its own: `PORT=4900 pnpm dlx chatdraw --no-open /tmp/pr-diagrams`
2. Draw through MCP at `http://localhost:4900/mcp`: call `open_diagram` with the id `pr-<branch>`, then `edit_diagram`.
3. Save the picture: `curl -f --retry 5 --retry-all-errors -o pr-<branch>.svg http://localhost:4900/thumbs/pr-<branch>.svg`
   Then make a PNG of it, with the width and height that the SVG starts with: `<chrome> --headless --hide-scrollbars --force-device-scale-factor=2 --window-size=<width>,<height> --screenshot=pr-<branch>.png pr-<branch>.svg`
   Only the PNG goes into the pull request. GitHub blocks the icons of an SVG when someone clicks on it.
4. Look at the picture. Fix it if a reader could not tell what changed.
5. Show it to the user together with the draft of the pull request.

What to draw:

- All words in English, also in screenshots of the app
- Only the parts that the pull request touches and what they connect to, in 8 boxes or fewer
- New parts in green, changed parts in yellow, removed parts in red with a dashed border, everything else without color. Say under the picture what the colors mean
- `sequence` when the order matters, `free` otherwise

Pictures go on the `pr-diagrams` branch, not in the pull request, so that they never add to the size of `main`. If you cannot push there, ask the user to drag the file into the description.
