<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
  <img src="docs/images/logo-light.svg" width="72" alt="">
</picture>

# chatdraw

[English](README.md) | [한국어](README.ko.md) | 简体中文

**用你现有的 AI，一起画图表。**

用自己的话说出想画的内容，AI 就会画出来。不满意的地方，可以亲手移动、改名或删除。[在网站上了解更多](https://kyu-rong.github.io/chatdraw/zh/)

![在 AWS 上设计一个百万人同时抢票的演唱会售票系统。要按顺序排队，同一座位不能卖两次，支付服务商或整个区域故障时也要能继续售票。](docs/images/readme/zh.gif)

<sub>这是 Claude Opus 5.6 以“高”思考强度真实画出的，只缩短了 AI 思考的时间，没有加速。</sub>

## 开始使用

把你常用的 AI 应用连接一次即可。Claude Code 用的是这一行：

```bash
claude mcp add --scope user --transport http chatdraw https://chatdraw.app/mcp
```

Codex、ChatGPT、Cursor 等其他应用的连接方法，请看 [chatdraw.app](https://chatdraw.app)。之后说出想画的内容，AI 就会用链接来回答，打开即可编辑和分享。无需安装，也无需注册。

任何拿到链接的人都能看到图表，最后一次修改 30 天后会被删除。如果图表不能离开你的电脑，可以用 `npx chatdraw` [只在自己的电脑上](https://kyu-rong.github.io/chatdraw/zh/local)使用。

## 为什么做 chatdraw

今年最好的 AI，明年未必还是最好的，所以 chatdraw 不依赖任何一家公司。所有 AI 都通过 [pi](https://github.com/earendil-works/pi) 连接，更换 AI 后，画好的图不会改变。

![Claude、GPT、Gemini、Grok 以及下一个 AI 都通过 pi 连接到 chatdraw](docs/images/readme/swap-zh.png)

- **AI 能做的，你都能做。** 双方在同一画布上使用相同的命令，也可以从空白画布开始亲手画。
- **画什么由 AI 决定，画在哪里由布局引擎决定。** 各自只做擅长的事。
- **撤销一次，就能还原整个请求。** 你亲手修改的部分会保留。

## 一次请求画出的图

| 订单号、客户、地址、商品、类别和数量都放在一张表里。请一步步展示从第一范式到第三范式是怎样拆分的。 | 画出使用 OAuth 和 PKCE 登录 Google 的时序图，包括令牌刷新。 |
| --- | --- |
| [![订单号、客户、地址、商品、类别和数量都放在一张表里。请一步步展示从第一范式到第三范式是怎样拆分的。](docs/images/examples/normal-zh.svg)](docs/images/examples/normal-zh.svg) | [![画出使用 OAuth 和 PKCE 登录 Google 的时序图，包括令牌刷新。](docs/images/examples/login-zh.svg)](docs/images/examples/login-zh.svg) |
| **用人物画出新人开发者第一天上班的过程：到公司、打招呼、开会、吃午饭、下班。** | **用韦恩图比较产品经理、设计师和开发者的工作，也要画出重叠的部分。** |
| [![用人物画出新人开发者第一天上班的过程：到公司、打招呼、开会、吃午饭、下班。](docs/images/examples/story-zh.svg)](docs/images/examples/story-zh.svg) | [![用韦恩图比较产品经理、设计师和开发者的工作，也要画出重叠的部分。](docs/images/examples/venn-zh.svg)](docs/images/examples/venn-zh.svg) |

## 开发

```bash
pnpm install
pnpm dev      # http://localhost:4747
pnpm verify   # 运行全部检查
```

[贡献指南](CONTRIBUTING.md) · [架构](docs/architecture.zh-CN.md) · [与其他工具的比较](https://kyu-rong.github.io/chatdraw/zh/compare)

## 致谢

灵感来自 [Excalidraw](https://github.com/excalidraw/excalidraw)。AI 的连接和运行由 [pi](https://github.com/earendil-works/pi) 负责，图中使用了 [Rough.js](https://github.com/rough-stuff/rough)、[Lucide](https://lucide.dev)、[SVG Logos](https://github.com/gilbarbara/logos)、[Simple Icons](https://simpleicons.org) 和开源字体。[完整列表和许可证](apps/docs/zh/how.md)。

[MIT 许可证](LICENSE)
