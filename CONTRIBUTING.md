# Contributing

For a bug or a small fix, open a pull request. For a new feature or a new dependency, open an issue first. If the change is hard to undo or touches several parts, choose the RFC form.

## Set up

Needs Node 24 or later and pnpm.

```bash
pnpm install
pnpm dev      # http://localhost:4747
pnpm verify   # all checks
pnpm smoke    # after a build: installs the package in an empty folder and starts it
```

[Architecture](docs/architecture.md) shows where things are.

## Using AI

Code written with AI is welcome. You are responsible for it, just like code you wrote by hand.

- Read and understand every line before you ask for a review.
- Run it yourself. For a change on screen, attach a screenshot.
- Check that every package it adds is real and needed.
- Never paste API keys or login details into a prompt, an issue or a pull request.

## Pull requests

- Change one thing, and say why.
- Add a test when behavior changes.
- Write code comments and commit messages in English.

## Security

What we merge runs on people's computers with `npx chatdraw`, and on chatdraw.app, where their shared diagrams are. Changes to dependencies, install scripts, `.github` or the code that handles logins and links get a closer review.

- The published package contains everything it needs, in the versions of `pnpm-lock.yaml`. `npx` installs nothing else.
- A new version of a dependency can be used 3 days after its release.
- Report a vulnerability in private, with **Report a vulnerability** in the Security tab, not in an issue.
