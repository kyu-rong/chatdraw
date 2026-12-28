# Start

You need [Node](https://nodejs.org) 24 or later.

```bash
npx chatdraw
```

Your browser opens `http://localhost:4747`. To stop, press `Ctrl+C` in the terminal.

## Your first diagram

1. Open the AI panel at the top right and connect an AI. If you use Claude Code or Codex on this computer, it is often ready already.
2. Ask for a diagram, such as "Draw the login flow of a web app".
3. Drag, rename or delete anything you want to change. What you moved stays where you put it.

If you do not like what the AI did, one undo takes back the whole request.

## Where your diagrams are

They are files on your computer, in `~/.chatdraw/diagrams`. To use another folder, name it:

```bash
npx chatdraw ./diagrams
```

There is no chatdraw account or server. When you ask the AI, only the conversation and the drawing are sent to it.
