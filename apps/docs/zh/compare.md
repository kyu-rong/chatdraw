# 与其他工具的比较

每个工具擅长的事情不同。本页只比较两点：AI 绘图时由谁决定方框的位置，以及怎样手动修改结果。大多数工具也可以让 AI 来修改。

| 工具 | 由谁安排 AI 所画内容的位置 | 手动修改的方式 | 许可证 |
|---|---|---|---|
| **chatdraw** | 部分类型由 AI 选择区域或大致位置，其余由布局引擎计算 | 在与 AI 相同的画布上 | MIT |
| Excalidraw | 文字转图表功能会经过 Mermaid，自动布局 | 在画布上 | MIT |
| Excalidraw MCP | AI | 在全屏编辑器中 | MIT（见软件包信息） |
| draw.io MCP | Mermaid、PlantUML 和大多数 CSV 由 draw.io 决定；draw.io XML 由 AI 决定，可选择自动整理；快速模式下由 AI 指定行和列 | 在 draw.io 编辑器中 | AGPL-3.0，编辑器代码为 Apache-2.0 |
| Mermaid | 自带的布局引擎 | 修改文本 | MIT |
| Eraser Diagrams | 方框由 AI 放置，连线路径由引擎规划 | 修改数据后重新渲染 | MIT |
| Archify | 部分类型由 AI 选择行、列或泳道，其余由渲染器计算 | 在生成的 HTML 中，10 种类型中有 7 种可以移动方框 | Apache-2.0 |

## 其他工具更合适的情况

- **想把图表长期保存在网上。** chatdraw.app 目前还没有账号和图表列表，最后一次修改 30 天后，图表会被删除。
- **用画笔自由画草图。** chatdraw 没有画笔，Excalidraw 更适合这类工作。
- **想把图表以文本形式放在代码旁边。** Mermaid 用文本编写，在 GitHub 的 Markdown 文件中会显示为图表。
- **已经有 draw.io 文件。** chatdraw 无法打开它们。

## chatdraw 合适的情况

- **想先用语言描述，再亲手修改。** 你和 AI 在同一画布上工作，除非你要求移动或整理，你移动过的内容会留在原处。
- **想自己选择 AI。** 把同一个链接发给另一个 AI，它就会接着画。
- **想放心地撤销。** 通常撤销一次即可收回整个请求，你的其他修改会保留。不过，连接在被撤销方框上的箭头会一并消失。

## 有多少来自 Excalidraw？

亲手绘图的体验有很多都来自 Excalidraw。工具栏的样式、工具的顺序和大部分快捷键都沿用了它，因为很多人已经熟悉，而且确实好用。感谢 Excalidraw。

不同之处在于 AI 的绘图方式。使用 Excalidraw 的 MCP 时由 AI 决定方框的位置，Excalidraw 自带的文字转图表功能则经过 Mermaid 布局。在 chatdraw 中，AI 和你发送相同的命令，布局引擎会保留你移动过的内容，再安排其余部分。

## 本页的核对方式

我们于 2026-12-28 阅读了各工具的官方页面：[Excalidraw](https://github.com/excalidraw/excalidraw)、[Excalidraw MCP](https://github.com/excalidraw/excalidraw-mcp)、[draw.io](https://github.com/jgraph/drawio)、[draw.io MCP](https://github.com/jgraph/drawio-mcp)、[Mermaid](https://github.com/mermaid-js/mermaid)、[Eraser Diagrams](https://github.com/eraserlabs/eraser-diagrams)、[Archify](https://github.com/tt-a1i/archify)。这些工具更新很快，如果发现错误或过时的内容，请[告诉我们](https://github.com/kyu-rong/chatdraw/issues/new/choose)，我们会更正。
