# Connect an AI

Run the line for your tool once:

```bash
claude mcp add --scope user --transport http chatdraw https://chatdraw.app/mcp
codex mcp add chatdraw --url https://chatdraw.app/mcp
grok mcp add chatdraw https://chatdraw.app/mcp
```

ChatGPT, Claude, Cursor, VS Code and Antigravity take the address `https://chatdraw.app/mcp`. [chatdraw.app](https://chatdraw.app) shows where to put it in each app, and what to do when it does not work.

Then ask for a diagram. You do not have to name chatdraw. If your AI answers with text anyway, say "Draw it with chatdraw".

## Change a diagram that is already there

Give your AI the edit link and say what to change. It works with another AI than the one that started the diagram, too.

## What your AI can do with it

| MCP tool | What it does |
|---|---|
| `create_diagram` | Starts a diagram and returns its view link and its edit link |
| `get_diagram` | Reads the diagram, including what you changed by hand |
| `edit_diagram` | Makes all changes of one request together, so one undo takes them back |
| `search_icons` | Finds icons of products and general things |
