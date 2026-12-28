# When something is wrong

## It does not start

- Check that `node --version` shows 24 or later.
- If the port is used by another program, choose another one:

```bash
PORT=4848 npx chatdraw                # macOS and Linux
$env:PORT=4848; npx chatdraw          # Windows PowerShell
```

## The AI does not connect

For Claude Code or Codex, sign in to the app in your terminal first, then check again in the AI panel.

```bash
claude
codex login
```

On Windows, the AI panel may not be able to start these apps yet. [Ask from your own tool](./connect#ask-from-your-own-tool) or use an API key instead.

## The provider refuses my account

Free plans and plans of an organization may not allow it. Use another account or an API key.

## My diagrams are not in the list

The list shows one folder. If you started chatdraw with a folder name before, start it with the same name.

## Something else

[Tell us on GitHub](https://github.com/kyu-rong/chatdraw/issues/new/choose). Never include API keys.
