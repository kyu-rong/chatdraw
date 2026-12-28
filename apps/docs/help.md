# When something is wrong

chatdraw tells you why and what to do where the problem happens, and links to the official page of the provider that refused. Come here when that did not help.

## Signed in, but the app does not connect

Check that the app runs in the terminal where you started chatdraw. If no version appears, chatdraw cannot find the app either.

```bash
claude --version
codex --version
```

If you have just installed it, open a new terminal and start chatdraw again. On Windows, apps installed with npm do not connect yet, so [ask from your own tool](./connect#ask-from-your-own-tool) or use an API key.

## Still refused after following the official page

Send the same request with another AI. If that works, the cause is the account, so ask its provider. If every AI fails, it may be chatdraw, so [tell us](#tell-us).

## My diagrams are not in the list

The list shows one folder. If you started chatdraw with a folder name before, start it with the same name.

## Tell us {#tell-us}

Copy the "Original message" in the chat and [post it on GitHub](https://github.com/kyu-rong/chatdraw/issues/new/choose). Never include API keys.
