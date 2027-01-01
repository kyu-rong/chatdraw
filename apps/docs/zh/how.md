---
aside: false
---

# 工作原理

由你的 AI 应用请 chatdraw 画图，浏览器显示结果。chatdraw 本身不包含 AI。

![你的 AI 应用通过 MCP 请 chatdraw 服务器画图，浏览器显示图表。服务器保存图表，AI 应用与自己的服务商通信](picture:whole)

## 任何 AI 都能接入

绘图工具不需要知道是哪个 AI 在使用。AI 应用通过 [MCP](https://modelcontextprotocol.io) 连接，这是为 AI 提供工具的标准方式。[在自己的电脑上](./local)运行时，chatdraw 的聊天也使用同样的工具，并由 [pi](https://github.com/earendil-works/pi) 连接 AI。

![API 密钥、账号登录和已安装的应用经过 pi-ai 和 pi-agent-core 使用绘图工具。支持 MCP 的工具直接使用绘图工具](picture:vendors)

| 部分 | 作用 |
|---|---|
| `pi-ai` | 统一各家服务商不同的连接方式 |
| `pi-agent-core` | 让 AI 使用工具并查看结果，重复这个过程直到完成 |
| 绘图工具 | 添加并连接方框，不需要知道是哪个 AI 在使用 |

因此，一个 AI 开始画的图，可以由另一个 AI 接着画。

## 从一句话到一张图

AI 返回的不是图片，而是方框和箭头的列表。布局引擎为每一项安排位置，所有打开链接的人都会看到它们出现。

![你向 AI 应用提出请求，它把方框和箭头发给 chatdraw。布局引擎安排位置，chatdraw 在浏览器中显示图表](picture:request)

## 在自己的电脑上为什么也不需要 API 密钥

在网页版中，你是在已经登录的 AI 应用里提出请求的。在自己的电脑上，也可以在 chatdraw 的聊天中提出：chatdraw 启动 Claude Code 或 Codex 时只提供绘图工具，由应用自己向服务商发出请求。chatdraw 不会读取登录信息。

![chatdraw 询问 Claude Code 是否已登录，然后请它画图。Claude Code 用自己的登录向 Anthropic 发出请求，并返回方框和箭头](picture:signin)

## 所有修改按顺序生效

无论是用鼠标修改，还是 AI 修改，都会经过同一个 Session。它确定顺序，更新所有屏幕，并保存图表，所以多个人和 AI 可以同时画图。

![你、其他人和你的 AI 应用把修改发给同一个 Session，它更新所有屏幕并保存图表](picture:session)

## 代码结构

箭头表示“使用”。`core` 包含命令和布局，对浏览器、网络、文件和 AI 一无所知。

![server 和 npx-server 使用 tools，tools 使用 core 和 icons，web 使用 core，cli 使用 npx-server](picture:code)

更多内容请看 [GitHub 上的架构文档](https://github.com/kyu-rong/chatdraw/blob/main/docs/architecture.zh-CN.md)。

## 使用的开源项目

chatdraw 的诞生离不开这些开源项目。这里列出它们各自的用途。

![web 使用 TanStack Hotkeys 和 Pretendard 等字体，core 使用 Rough.js 和 Zod，server 使用 NestJS、Prisma、MCP SDK 和 ws，npx-server 使用 pi，icons 使用 Lucide、SVG Logos 和 Simple Icons](picture:stack)

| 项目 | 用途 | 许可证 |
|---|---|---|
| [pi](https://github.com/earendil-works/pi) | 连接各种 AI，并让 AI 使用工具 | MIT |
| [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) | 连接 Claude Code、Codex 等工具 | MIT |
| [ws](https://github.com/websockets/ws) | 把修改实时发送到所有屏幕 | MIT |
| [NestJS](https://github.com/nestjs/nest) | chatdraw.app 的服务器 | MIT |
| [Prisma](https://github.com/prisma/prisma) | 把图表保存到 [PostgreSQL](https://www.postgresql.org) | Apache-2.0 |
| [Zod](https://github.com/colinhacks/zod) | 检查 AI 和编辑器发送的命令格式 | MIT |
| [Rough.js](https://github.com/rough-stuff/rough) | 手绘主题的线条 | MIT |
| [TanStack Hotkeys](https://github.com/TanStack/hotkeys) | 键盘快捷键 | MIT |
| [Lucide](https://lucide.dev) | 通用图标 | ISC |
| [SVG Logos](https://github.com/gilbarbara/logos) | 产品标志 | CC0 |
| [Simple Icons](https://simpleicons.org) | 单色产品标志 | CC0 |
| [Pretendard](https://github.com/orioncactus/pretendard), [Gaegu](https://fonts.google.com/specimen/Gaegu), [Gowun Batang](https://fonts.google.com/specimen/Gowun+Batang), [Gowun Dodum](https://fonts.google.com/specimen/Gowun+Dodum), [Jua](https://fonts.google.com/specimen/Jua), [Galmuri](https://github.com/quiple/galmuri), [D2Coding](https://github.com/naver/d2codingfont) | 界面和图中的字体 | OFL |

手动绘图的体验受到 [Excalidraw](https://github.com/excalidraw/excalidraw) 的启发，本网站使用 [VitePress](https://github.com/vuejs/vitepress) 制作。完整的许可证文本包含在 `chatdraw` npm 包中。产品标志的商标权归各公司所有。

## 这些图

本页和[为什么做 chatdraw](./why) 中的图，都是 chatdraw 在构建本网站时画的。[绘图命令](https://github.com/kyu-rong/chatdraw/blob/main/apps/docs/.vitepress/pictures.ts)与 AI 发送的命令相同。
