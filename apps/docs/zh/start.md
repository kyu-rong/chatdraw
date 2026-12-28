# 开始使用

需要 [Node](https://nodejs.org) 24 或更高版本。

```bash
npx chatdraw
```

浏览器会打开 `http://localhost:4747`。要停止运行，请在终端按 `Ctrl+C`。

## 画第一张图

1. 打开右上角的 AI 面板并连接 AI。如果你在这台电脑上使用 Claude Code 或 Codex，它可能已经连接好了。
2. 告诉 AI 你想画什么，例如“画出网页应用的登录流程”。
3. 拖动、重命名或删除任何想改的内容。你移动过的内容会留在原处。

如果不满意 AI 的修改，撤销一次即可还原整个请求。

## 图表保存在哪里

图表以文件形式保存在你电脑的 `~/.chatdraw/diagrams` 中。要使用其他文件夹，请写上它的名称：

```bash
npx chatdraw ./diagrams
```

chatdraw 没有账号，也没有服务器，向 AI 提出请求时，只会发送请求和当前的图。
