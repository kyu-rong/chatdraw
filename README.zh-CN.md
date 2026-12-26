<img src="packages/web/logo.svg" width="72" alt="">

# chatdraw

[English](README.md) | [한국어](README.ko.md) | 简体中文

用你已有的 AI 绘制图表，再亲手调整细节。灵感来自 [Excalidraw](https://github.com/excalidraw/excalidraw)。

[![请 AI 画图、更换外观并导出](docs/demo.gif)](docs/demo.mp4)

## 开始使用

```bash
npx chatdraw   # 需要 Node 24 或更高版本，尚未发布到 npm
```

在右上角的面板中连接 Claude Code、ChatGPT、OpenRouter 或 API 密钥，然后告诉 AI 你想画什么。按 `/` 可查看其他所有功能。

图表和登录信息只保存在你的电脑上，只有请求所需的内容会发送给 AI。

如需直接在 Claude Code 中画图，请运行：

```bash
claude mcp add --transport http chatdraw http://localhost:4747/mcp
```

## 开发

```bash
pnpm install
pnpm dev      # http://localhost:4747
pnpm verify   # 运行全部检查
```

[架构](docs/architecture.zh-CN.md) · [与其他工具的比较](docs/comparison.zh-CN.md) · [MIT 许可证](LICENSE)
