# 只在自己的电脑上使用

适合不能离开你电脑的图表。需要 [Node](https://nodejs.org) 24 或更高版本。

```bash
npx chatdraw
```

浏览器会打开 `http://localhost:4747`。要停止运行，请在终端按 `Ctrl+C`。在这里，你还可以直接在 chatdraw 中向 AI 提出请求。由于只有你的电脑能打开，所以没有可分享的链接。

## 连接 AI

打开右上角的 AI 面板，选择其中一项。

| 你已有 | 选择 |
|---|---|
| 这台电脑上的 Claude Code 或 Codex | “这台电脑上的应用”中的对应应用，直接使用它现有的登录 |
| ChatGPT 或 OpenRouter 账号 | 使用账号登录 |
| API 密钥 | 密钥所属的服务商 |

如果想在常用的工具中提出请求，请保持 chatdraw 运行，并连接一次：

```bash
claude mcp add --transport http chatdraw http://localhost:4747/mcp
codex mcp add chatdraw --url http://localhost:4747/mcp
grok mcp add chatdraw http://localhost:4747/mcp
```

你的请求、对话和图表内容只会发送给你选择的 AI 服务商。

## 已经登录，但应用连接不上

请确认在启动 chatdraw 的终端里也能运行该应用。如果没有显示版本号，chatdraw 也找不到它。

```bash
claude --version
codex --version
```

如果刚刚安装，请打开新的终端，重新启动 chatdraw。在 Windows 上，通过 npm 安装的应用暂时无法连接，请在常用的工具中提出请求，或使用 API 密钥。

## 文件在哪里

图表和对话保存在 `~/.chatdraw/diagrams` 中。要使用其他文件夹，请写上它的名称。列表只显示当前文件夹中的图表。

```bash
npx chatdraw ./diagrams
```

## 更新和删除

运行 `npx chatdraw@latest` 即可使用最新版本。要删除 chatdraw，请先把需要的图表移到别处，关闭程序，再删除 `~/.chatdraw` 文件夹。你添加的图标、密钥和登录信息也在其中。
