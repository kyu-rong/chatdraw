<!-- Title: release: x.y.z   From: main   Into: release -->

## What changes for users

<!--
This part becomes the notes of the GitHub release. Write it for someone who decides whether to update.
Name the pull request and who made it under each change. GitHub adds the full list of both by itself at the end.
-->

<!-- One or two sentences: what is this version about? -->

[chatdraw.app](https://chatdraw.app) already has this version. To run it on your own computer:

```bash
npx chatdraw@latest
```

### 1. <!-- What is better now, in the words of a user -->

<!-- What was annoying before, and what is possible now. How to use it, step by step. -->

| Before | Now |
|---|---|
| <!-- picture --> | <!-- picture --> |

*#<!-- pull request --> by @<!-- who made it -->*

### Good to know

<!-- What still does not work well, and what comes next. Thank people who reported or suggested something: GitHub only lists those who wrote code. -->

## Before merging

- [ ] The version in `packages/cli/package.json` is new on npm
- [ ] CI passes
- [ ] The built package installs and runs in an empty folder

## After merging

- [ ] chatdraw.app runs the new version, and an AI can draw over MCP
- [ ] `npx chatdraw@latest` runs the new version
