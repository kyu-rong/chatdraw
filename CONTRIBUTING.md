# Contributing

For a bug or a small fix, open a pull request. For a new feature or a new dependency, open an issue first.

## Set up

Needs Node 24 or later and pnpm.

```bash
pnpm install
pnpm dev      # http://localhost:4747
pnpm verify   # all checks, the same as CI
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

People run chatdraw with `npx`, so what we merge runs on their computers. Changes to dependencies, install scripts, `.github` or the code that handles logins get a closer review.
