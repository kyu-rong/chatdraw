---
aside: false
---

# 工作原理

chatdraw 是运行在你电脑上的一个程序，由浏览器显示界面。你的图表不会经过我们的任何服务器。

![在你的电脑上，浏览器和你的 AI 工具与 chatdraw 通信，chatdraw 保存文件。只有请求和图会发送给 AI 服务商](picture:whole)

## 从一句话到一张图

AI 返回的不是图片，而是方框和箭头的列表。布局引擎为每一项安排位置，回答还没接收完，画面上就已经开始绘制。

![你向 chatdraw 提出请求，它把请求和当前的图发给你的 AI。AI 返回方框和箭头，布局引擎安排位置，chatdraw 边接收边绘制](picture:request)

## 为什么可以不用 API 密钥

如果你在使用 Claude Code 或 Codex，它已经在你的电脑上登录了。chatdraw 启动该应用时只提供绘图工具，由应用自己向服务商发出请求。chatdraw 不会读取登录信息。

![chatdraw 询问 Claude Code 是否已登录，然后请它画图。Claude Code 用自己的登录向 Anthropic 发出请求，并返回方框和箭头](picture:signin)

## 所有修改按顺序生效

无论是你用鼠标修改，还是 AI 修改，都会经过同一个 Session。它确定顺序，更新所有屏幕，并保存文件，所以 AI 画图时你也可以一起画。

![你、内置聊天和你的 AI 工具把修改发给同一个 Session，它更新所有屏幕并保存文件](picture:session)

## 代码结构

箭头表示“使用”。`core` 包含命令和布局，对浏览器、网络、文件和 AI 一无所知。

![cli 使用 server。server 使用 core 和 icons，icons 使用 people，web 使用 core](picture:code)

更多内容请看 [GitHub 上的架构文档](https://github.com/kyu-rong/chatdraw/blob/main/docs/architecture.zh-CN.md)。

## 这些图

本页和[为什么做 chatdraw](./why) 中的图，都是 chatdraw 在构建本网站时画的。[绘图命令](https://github.com/kyu-rong/chatdraw/blob/main/apps/docs/.vitepress/pictures.ts)与 AI 发送的命令相同。
