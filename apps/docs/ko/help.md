# 문제 해결

## 실행이 안 돼요

- `node --version`을 실행해 24 이상인지 확인하세요.
- 포트가 이미 쓰이고 있다면 다른 번호로 실행하세요.

```bash
PORT=4848 npx chatdraw                # macOS and Linux
$env:PORT=4848; npx chatdraw          # Windows PowerShell
```

## AI가 연결되지 않아요

Claude Code나 Codex는 터미널에서 먼저 로그인한 다음, AI 패널에서 "다시 확인"을 누르세요.

```bash
claude
codex login
```

Windows에서는 아직 AI 패널로 연결되지 않을 수 있습니다. 그럴 때는 API 키를 등록하거나 [쓰던 도구에서 시켜 보세요](./connect#your-own-tool).

## 계정이 거절됐다고 나와요

무료 요금제나 회사 요금제에서는 막혀 있을 수 있습니다. 다른 계정으로 로그인하거나 API 키를 등록해 보세요.

## 그려 둔 그림이 안 보여요

목록에는 지금 열어 둔 폴더의 그림만 나옵니다. 전에 폴더를 지정해서 실행했다면 이번에도 같은 폴더로 실행하세요.

## 그래도 해결되지 않는다면

[GitHub에 남겨 주세요](https://github.com/kyu-rong/chatdraw/issues/new/choose). API 키는 적지 않도록 주의하세요.
