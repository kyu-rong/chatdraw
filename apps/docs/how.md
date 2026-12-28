---
aside: false
---

# How it works

chatdraw is one program on your computer, and your browser shows it. We have no server that your drawings pass through.

![On your computer, the browser and your AI tool talk to chatdraw, which saves files. Only the request and the drawing go to the AI provider](picture:whole)

## From a sentence to a picture

The AI answers with a list of boxes and arrows, not with an image. The layout engine finds a place for each, and you see them while the answer is still arriving.

![You ask chatdraw, which sends the request and the drawing to your AI. The AI answers with boxes and arrows, the layout engine gives each a place, and chatdraw draws them as they arrive](picture:request)

## Why you may not need an API key

If you use Claude Code or Codex, it is already signed in on your computer. chatdraw starts that app with drawing tools only, and the app asks its provider by itself. chatdraw never reads the sign-in.

![chatdraw asks Claude Code whether it is signed in, then asks it to draw. Claude Code asks Anthropic with its own sign-in and answers with boxes and arrows](picture:signin)

## One order for every change

Every change goes through one Session, whether it comes from your mouse or an AI. It puts the changes in order, updates every screen and saves the file, so you can keep drawing while the AI does.

![You, the built-in chat and your AI tool send changes to one Session, which updates every screen and saves the file](picture:session)

## Inside the code

An arrow means "uses". `core` holds the commands and the layout, and knows nothing about browsers, networks, files or AI.

![cli uses server. server uses core and icons, icons uses people, and web uses core](picture:code)

[Architecture on GitHub](https://github.com/kyu-rong/chatdraw/blob/main/docs/architecture.md) has the rest.

## These pictures

chatdraw drew every picture on this page and on [Why chatdraw](./why) while this site was built. [The commands](https://github.com/kyu-rong/chatdraw/blob/main/apps/docs/.vitepress/pictures.ts) are the same ones an AI sends.
