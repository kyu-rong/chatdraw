# On your own computer

For diagrams that may not leave your computer. You need [Node](https://nodejs.org) 24 or later.

```bash
npx chatdraw
```

Your browser opens `http://localhost:4747`. To stop, press `Ctrl+C` in the terminal. Here you can also ask the AI inside chatdraw. There are no links to share, because only your computer can open it.

## Connect an AI

Open the AI panel at the top right and choose one.

| You have | Choose |
|---|---|
| Claude Code or Codex on this computer | The app under "Apps on this computer". It uses the sign-in the app already has |
| A ChatGPT or OpenRouter account | Sign in with the account |
| An API key | The provider of the key |

To ask from your own tool instead, keep chatdraw running and connect it once:

```bash
claude mcp add --transport http chatdraw http://localhost:4747/mcp
codex mcp add chatdraw --url http://localhost:4747/mcp
grok mcp add chatdraw http://localhost:4747/mcp
```

What you ask, the conversation and the drawing go to the provider of the AI you chose, and nowhere else.

## Signed in, but the app does not connect

Check that the app runs in the terminal where you started chatdraw. If no version appears, chatdraw cannot find the app either.

```bash
claude --version
codex --version
```

If you have just installed it, open a new terminal and start chatdraw again. On Windows, apps installed with npm do not connect yet, so ask from your own tool or use an API key.

## Where the files are

Diagrams and their conversations are in `~/.chatdraw/diagrams`. To use another folder, name it. The list shows one folder at a time.

```bash
npx chatdraw ./diagrams
```

## Update and remove

`npx chatdraw@latest` starts the newest version. To remove chatdraw, move the diagrams you need somewhere else, stop it, then delete `~/.chatdraw`. That folder also has the icons, keys and sign-ins you added.
