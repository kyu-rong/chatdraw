<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
  <img src="docs/images/logo-light.svg" width="72" alt="">
</picture>

# chatdraw

English | [한국어](README.ko.md) | [简体中文](README.zh-CN.md)

Draw diagrams with the AI you already use, then fix the details by hand. Inspired by [Excalidraw](https://github.com/excalidraw/excalidraw).

[![Asking for a diagram, changing its look and exporting it](docs/demo.gif)](docs/demo.mp4)

## Start

```bash
npx chatdraw   # Node 24 or later
```

Connect Claude Code, Codex, ChatGPT, OpenRouter or an API key in the panel at the top right, and ask for a diagram. Press `/` to see everything else you can do.

Diagrams and logins stay on your computer. Only what you ask the AI is sent to it.

To draw from Claude Code, Codex or Grok Build, keep chatdraw running and connect it once:

```bash
claude mcp add --transport http chatdraw http://localhost:4747/mcp
codex mcp add chatdraw --url http://localhost:4747/mcp
grok mcp add chatdraw http://localhost:4747/mcp
```

Other tools that support MCP can use the same address.

## Examples

Each was drawn from the single request below it.

| <img src="docs/images/aws-multi-region.svg" width="420" alt="Design a multi-region online store on AWS that survives a region failure."> | <img src="docs/images/aws-rag.svg" width="420" alt="Design a RAG chatbot on AWS with Bedrock: document ingestion, embeddings, vector search, guardrails, chat API and monitoring."> |
| --- | --- |
| Design a multi-region online store on AWS that survives a region failure. | Design a RAG chatbot on AWS with Bedrock: document ingestion, embeddings, vector search, guardrails, chat API and monitoring. |

<img src="docs/images/db-marketplace.svg" width="860" alt="Design the database of an online marketplace: users, sellers, products, variants, carts, orders, payments, shipments and reviews.">

Design the database of an online marketplace: users, sellers, products, variants, carts, orders, payments, shipments and reviews.

<img src="docs/images/sequence-login.svg" width="640" alt="Draw the sequence of signing in with Google using OAuth with PKCE, including token refresh.">

Draw the sequence of signing in with Google using OAuth with PKCE, including token refresh.

## Develop

```bash
pnpm install
pnpm dev      # http://localhost:4747
pnpm verify   # all checks
```

[Architecture](docs/architecture.md) · [Comparison with other tools](docs/comparison.md) · [MIT license](LICENSE)
