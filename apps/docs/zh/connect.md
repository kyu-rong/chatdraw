# 连接 AI

执行一次对应工具的命令：

```bash
claude mcp add --scope user --transport http chatdraw https://chatdraw.app/mcp
codex mcp add chatdraw --url https://chatdraw.app/mcp
grok mcp add chatdraw https://chatdraw.app/mcp
```

在 ChatGPT、Claude、Cursor、VS Code 和 Antigravity 中，填入地址 `https://chatdraw.app/mcp` 即可。[chatdraw.app](https://chatdraw.app) 会说明每个应用应该填在哪里，以及连接不上时怎么办。

然后就可以让它画图了，不必特意提到 chatdraw。如果它仍然只用文字回答，请说“用 chatdraw 画出来”。

## 修改已有的图表

把编辑链接发给 AI，并说明要改什么。即使不是最初画图的那个 AI，也可以接着画。

## 工具能做什么

| MCP 工具 | 作用 |
|---|---|
| `create_diagram` | 新建图表，并返回查看链接和编辑链接 |
| `get_diagram` | 读取图表，包括你亲手修改的内容 |
| `edit_diagram` | 一次完成同一请求的所有修改，因此撤销一次即可还原 |
| `search_icons` | 查找产品和常见事物的图标 |
