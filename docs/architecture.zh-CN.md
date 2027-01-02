# 架构

[English](architecture.md) | [한국어](architecture.ko.md) | 简体中文

人和 AI 发送相同的**命令**。每张图表在服务器上都有一个 Session，由它确定命令顺序、更新所有屏幕并保存图表。

![你、你的 AI 应用和内置聊天向图表的 Session 发送命令，由它更新所有屏幕并保存到 Postgres 或文件](images/overview.svg)

服务器有两个，使用相同的引擎和 AI 工具：

| | `apps/server` | `packages/npx-server` |
|---|---|---|
| 运行位置 | chatdraw.app | 你自己的电脑，通过 `npx chatdraw` 运行 |
| 保存 | Postgres，保留到最后一次修改后 30 天 | 文件，直到你删除 |
| 谁能打开图表 | 拥有查看链接或编辑链接的人 | 仅限这台电脑 |
| AI | 通过 MCP 连接你的 AI 应用 | 同左，或使用内置聊天 |

## 包

`apps/` 存放在浏览器中打开的内容：`web` 是编辑器，`server` 是 chatdraw.app，`docs` 是网站。`packages/` 存放供其他代码使用的内容。

![server 和 npx-server 引用 tools，tools 和 web 引用 core，cli 引用 npx-server](images/packages.svg)

两个服务器还使用图标库 `icons`，并向浏览器提供构建好的 `web` 文件。

`core` 不涉及浏览器、网络、文件或 AI。只有 `cli` 会发布到 npm，其他包都打包在其中。

### 文件夹与依赖方向

每个文件夹只能引用位于其上方的文件夹，由 `pnpm lint` 检查。

![core：model、geometry、routing、layout、commands、render。npx-server：rooms、ai、http。web：shared、canvas、editor、ui、chat](images/layers.svg)

## 网页服务器

`api` 和 `infra` 引用 `domain`，而 `domain` 不引用它们。因此，链接和图表的规则不依赖 NestJS、Prisma 或 MCP。这一点同样由 `pnpm lint` 检查。

![负责 MCP、页面和实时修改的 api，以及负责 Postgres 和绘图线程的 infra，都引用包含链接和图表规则的 domain](images/server.svg)

- **链接是唯一的钥匙。** 数据库只保存链接的哈希值，即使数据库泄露，也无法从中得到链接。
- **绘图在单独的线程中进行。** 耗时过长时会被中止，其他人不受影响。
- **只有保存成功的内容才会保留。** AI 绘图的过程会立即显示，但如果无法保存，所有屏幕都会恢复到已保存的状态。
- **数据库变更只能增加内容。** 变更期间旧版本仍在运行，如果新版本无法工作，就会恢复旧版本。
- **使用情况只统计数字。** `uses` 表只保存每天的数字，不含 IP 地址、图表内容或请求内容，用 `apps/server/aws/usage.sh` 查看。图表的地址就是钥匙，所以 Google Analytics 只放在首页，并且只在设置了 `GA_ID` 时启用。

其中的文件夹名称说明文件的作用：`api` 中有 `controller`、`usecase`、`live`、`limit` 和 `page`，`domain` 中有 `model`、`repository`、`service` 和 `gateway`。`repository` 和 `gateway` 只定义需要什么，由 `infra` 来实现。

`bootstrap` 负责把各部分连接起来，服务器配置和发布流程在 `aws/` 中。这个仓库里没有任何密钥。只允许 CloudFront 访问服务器的密钥保存在 AWS 中，由 AWS 写入服务器。发布时以 GitHub 上这个工作流的身份登录 AWS 和 npm，所以没有需要保存的密钥。

## 内置聊天

仅 `npx chatdraw` 提供。

![消息经 Chat 传给 pi Agent，后者向 pi-ai 发出请求并运行 agent-tools.ts，由此产生的命令进入 Session](images/harness.svg)

[pi](https://github.com/earendil-works/pi) 负责连接各家 AI 并运行循环。所用工具与通过 MCP 连接时相同。

### 无需设置即可使用 Claude Code 和 Codex

![打开页面时，chatdraw 询问同一台电脑上的 Claude Code 或 Codex 是否已登录；每次请求时只提供画图工具并启动该应用，由它用自己的登录信息向 Anthropic 或 OpenAI 发出请求](images/local-apps.svg)

chatdraw 在你的电脑上运行，因此可以启动电脑上已安装的应用。它只询问是否已登录，不会读取登录信息。网站做不到这一点，因此 chatdraw.app 没有自己的聊天。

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
| 链接、历史版本和保留时间的规则 | `apps/server/src/modules/domain` |
| 人物的动作 | `people/src/scenes` |
| 人物的衣服、发型、表情和手势 | `people/src/clothes`、`people/src/body` |
| 人物图片的颜色 | `colors/src`：有含义的颜色放在 `semantic.ts`，单纯的颜色放在 `palette.ts` |

## 限制

- `npx chatdraw` 没有身份验证，请勿在 `localhost` 之外公开。网页版使用的是 `apps/server`。
- `apps/server` 以单个进程运行。用量限制、实时修改和撤销记录都在内存中，要增加第二台服务器，就需要一个共享它们的地方。
