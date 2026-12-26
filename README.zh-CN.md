<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
  <img src="docs/images/logo-light.svg" width="72" alt="">
</picture>

# chatdraw

[English](README.md) | [한국어](README.ko.md) | 简体中文

用你已有的 AI 绘制图表，再亲手调整细节。灵感来自 [Excalidraw](https://github.com/excalidraw/excalidraw)。

[![请 AI 画图、更换外观并导出](docs/demo.gif)](docs/demo.mp4)

## 开始使用

```bash
npx chatdraw   # 需要 Node 24 或更高版本
```

在右上角的面板中连接 Claude Code、Codex、ChatGPT、OpenRouter 或 API 密钥，然后告诉 AI 你想画什么。按 `/` 可查看其他所有功能。

图表和登录信息只保存在你的电脑上，只有请求所需的内容会发送给 AI。

如需直接在 Claude Code、Codex 或 Grok Build 中画图，请保持 chatdraw 运行，并执行一次对应的命令：

```bash
claude mcp add --transport http chatdraw http://localhost:4747/mcp
codex mcp add chatdraw --url http://localhost:4747/mcp
grok mcp add chatdraw http://localhost:4747/mcp
```

其他支持 MCP 的工具也可以使用同一地址。

## 示例

每张图都只发送了一次图下方的请求（原文为英文）。

| <img src="docs/images/aws-multi-region.svg" width="420" alt="在 AWS 上设计一个能承受单个区域故障的多区域网店。"> | <img src="docs/images/aws-rag.svg" width="420" alt="用 Bedrock 在 AWS 上设计一个 RAG 聊天机器人，包括文档导入、嵌入、向量搜索、防护机制、聊天 API 和监控。"> |
| --- | --- |
| 在 AWS 上设计一个能承受单个区域故障的多区域网店。 | 用 Bedrock 在 AWS 上设计一个 RAG 聊天机器人，包括文档导入、嵌入、向量搜索、防护机制、聊天 API 和监控。 |

<img src="docs/images/db-marketplace.svg" width="860" alt="设计一个在线市场的数据库，包括用户、卖家、商品、规格、购物车、订单、支付、配送和评价。">

设计一个在线市场的数据库，包括用户、卖家、商品、规格、购物车、订单、支付、配送和评价。

<img src="docs/images/sequence-login.svg" width="640" alt="画出使用 OAuth 和 PKCE 登录 Google 的时序图，包括令牌刷新。">

画出使用 OAuth 和 PKCE 登录 Google 的时序图，包括令牌刷新。

## 开发

```bash
pnpm install
pnpm dev      # http://localhost:4747
pnpm verify   # 运行全部检查
```

[架构](docs/architecture.zh-CN.md) · [与其他工具的比较](docs/comparison.zh-CN.md) · [MIT 许可证](LICENSE)
