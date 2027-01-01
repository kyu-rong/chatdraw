# 架构

[English](architecture.md) | [한국어](architecture.ko.md) | 简体中文

人和 AI 发送相同的**命令**。服务器上的一个 Session 负责确定命令顺序，然后更新所有屏幕并保存文件。

![你、Claude Code 和内置聊天向同一个 Session 发送命令，由它更新所有屏幕并保存文件](images/overview.svg)

## 包

`apps/` 存放在浏览器中打开的内容：`web` 是编辑器，`docs` 是网站。同一文件夹中的 `server` 就是 chatdraw.app，它把图表保存在 Postgres 中，并为每张图表提供查看链接和编辑链接。`packages/` 存放供其他代码使用的内容。

![cli 引用 npx-server 和 icons，npx-server 引用 tools 和 icons，tools 和 web 引用 core，cli 还包含构建好的网页文件](images/packages.svg)

`core` 不涉及浏览器、网络、文件或 AI。只有 `cli` 会发布到 npm，其他包都打包在其中。

### 文件夹与依赖方向

每个文件夹只能引用位于其上方的文件夹，由 `pnpm lint` 检查。

![core：model、geometry、routing、layout、commands、render。npx-server：rooms、ai、http。web：shared、canvas、editor、ui、chat](images/layers.svg)

## 内置聊天

![消息经 Chat 传给 pi Agent，后者向 pi-ai 发出请求并运行 agent-tools.ts，由此产生的命令进入 Session](images/harness.svg)

[pi](https://github.com/earendil-works/pi) 负责连接各家 AI 并运行循环。所用工具与通过 MCP 连接时相同。

### 无需设置即可使用 Claude Code 和 Codex

![打开页面时，chatdraw 询问同一台电脑上的 Claude Code 或 Codex 是否已登录；每次请求时只提供画图工具并启动该应用，由它用自己的登录信息向 Anthropic 或 OpenAI 发出请求](images/local-apps.svg)

chatdraw 在你的电脑上运行，因此可以启动电脑上已安装的应用。它只询问是否已登录，不会读取登录信息。这也是部署成网站后无法使用这种方式的原因。

## 需要遵守的规则

- **人和 AI 使用相同的命令。** 新增命令、字段或可选值时，也要在界面上提供对应的操作。`apps/web/test/hands.test.ts` 会用鼠标和键盘操作真实的应用，只要有一样东西 AI 能做而人做不到，测试就会失败。`controls.test.ts` 会检查工具栏和 + 列表是否保持简短。
- **位置由布局引擎计算。** AI 给出结构或大致的格子，只有在用户要求时才指定准确位置。
- **人移动过的内容保持不变。** 引擎和 AI 会在其周围安排其他内容。
- **一个请求对应一次撤销。** 只还原该请求的修改，不影响他人的工作。
- **主题不改变位置。** 只改变外观。
- **已保存的图必须始终能打开。** `core/src/commands/protocol.ts` 中的 `FORMAT` 以 `MAJOR.MINOR.PATCH` 表示文件的写法。新增字段时提高 MINOR：旧版 chatdraw 仍能打开文件，并保留它不认识的内容。只有旧版无法正确读取时才提高 MAJOR：此时旧版不会打开文件，而是提示更新。

## 在哪里添加功能

| 要添加的内容 | 修改位置 |
|---|---|
| 编辑功能 | `core/src/commands` |
| 模板、主题 | `core/src/model/templates.ts`、`themes.ts` |
| 布局方式 | `core/src/layout` |
| 网站页面 | `apps/docs`，三种语言都要写 |
| 语言 | `core/src/model/locale.ts` |
| AI 工具 | `tools/src/agent-tools.ts` |
| 人物的动作 | `people/src/scenes` |
| 人物的衣服、发型、表情和手势 | `people/src/clothes`、`people/src/body` |
| 人物图片的颜色 | `colors/src`：有含义的颜色放在 `semantic.ts`，单纯的颜色放在 `palette.ts` |

## 限制

- `npx chatdraw` 没有身份验证，请勿在 `localhost` 之外公开。网页版使用的是 `apps/server`。
