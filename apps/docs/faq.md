# Questions and answers

## Is it really free?

Yes. chatdraw is open source under the MIT license, and there is no paid version. The AI is not part of it: a request uses the plan or credits of the account you connect, or is charged to your API key. Drawing by hand uses no AI at all.

## Why do I not need an API key?

If you are signed in to Claude Code or Codex on this computer, chatdraw can ask that app to draw. The app uses your account as it always does. chatdraw does not read or store that sign-in. It only asks whether you are signed in and, for Codex, which service its settings use. An API key is only one of the [ways to connect](./connect).

## Where do my diagrams go?

They stay in a folder on your computer, and so does the conversation about each diagram. The conversation is in a separate file, so sending someone a diagram does not send it. **New chat** removes it. chatdraw has no server of its own and collects nothing about how you use it. When you ask the AI, your request, the conversation so far with its pictures, and the drawing go to the provider you chose. If you change the AI, the new one gets them too. If Codex is set up to use another service, they go there. Claude Code and Codex can also search the web when a drawing depends on facts.

## Can I use it at work?

The license allows it, also for commercial work. What you send still goes to the AI provider, so follow the same rules as for any other use of that AI in your company.

## Can several people draw together?

Not yet. chatdraw only answers on your own computer and has no sign-in, so do not put it on the internet through another tool. To share a drawing, [save it as a picture](./edit#save-a-picture).

## Can I use it without AI?

Yes. Everything the AI can make, you can make by hand from an empty canvas.

## Why is the drawing different every time?

The AI decides again what to draw for each request. If you like a result, keep it and ask for changes instead of starting over. What you moved by hand stays where it is, unless you ask to move or tidy it.

## How do I get the newest version?

```bash
npx chatdraw@latest
```

## How do I remove it?

chatdraw keeps its files in `~/.chatdraw`: your diagrams and their older versions, the icons you added, and the keys and sign-ins you gave it. Move the diagrams you need somewhere else, stop chatdraw, then delete that folder. Diagrams in a folder you chose yourself stay there. If you connected your own tool, remove chatdraw from its MCP servers too.
