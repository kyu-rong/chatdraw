# 连接 AI

有两种方式，也可以同时使用。

## 在 chatdraw 中提出请求

打开右上角的 AI 面板，选择其中一项。

| 你已有 | 选择 |
|---|---|
| 这台电脑上的 Claude Code 或 Codex | “这台电脑上的应用”中的对应应用，直接使用它现有的登录 |
| ChatGPT 或 OpenRouter 账号 | 使用账号登录 |
| API 密钥 | 密钥所属的服务商 |

## 在你常用的工具中提出请求

保持 chatdraw 运行，并执行一次对应工具的命令：

```bash
claude mcp add --transport http chatdraw http://localhost:4747/mcp
codex mcp add chatdraw --url http://localhost:4747/mcp
grok mcp add chatdraw http://localhost:4747/mcp
```

然后让它在 chatdraw 中画图。其他支持 MCP 的工具也可以使用同一地址 `http://localhost:4747/mcp`。

### 工具能做什么

| MCP 工具 | 作用 |
|---|---|
| `open_diagram` | 打开或新建图表，并返回地址 |
| `get_diagram` | 读取图表，包括你亲手修改的内容 |
| `edit_diagram` | 一次完成同一请求的所有修改，因此撤销一次即可还原 |
| `search_icons` | 查找产品和常见事物的图标 |
