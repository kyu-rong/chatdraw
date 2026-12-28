# Connect an AI

There are two ways, and you can use both.

## Ask inside chatdraw

Open the AI panel at the top right and choose one.

| You have | Choose |
|---|---|
| Claude Code or Codex on this computer | The app under "Apps on this computer". It uses the sign-in the app already has |
| A ChatGPT or OpenRouter account | Sign in with the account |
| An API key | The provider of the key |

## Ask from your own tool

Keep chatdraw running and connect the tool you use once:

```bash
claude mcp add --transport http chatdraw http://localhost:4747/mcp
codex mcp add chatdraw --url http://localhost:4747/mcp
grok mcp add chatdraw http://localhost:4747/mcp
```

Then ask it to draw in chatdraw. Other tools that support MCP can use the same address, `http://localhost:4747/mcp`.

### What the tool can do

| MCP tool | What it does |
|---|---|
| `open_diagram` | Opens a diagram or creates one, and returns its address |
| `get_diagram` | Reads the diagram, including what you changed by hand |
| `edit_diagram` | Makes all changes of one request together, so one undo takes them back |
| `search_icons` | Finds icons of products and general things |
