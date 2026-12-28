# 문제 해결

## 실행되지 않습니다

- `node --version`이 24 이상인지 확인하세요.
- 다른 프로그램이 포트를 쓰고 있다면 다른 번호를 고르세요.

```bash
PORT=4848 npx chatdraw                # macOS and Linux
$env:PORT=4848; npx chatdraw          # Windows PowerShell
```

## AI가 연결되지 않습니다

Claude Code나 Codex라면 터미널에서 그 앱에 먼저 로그인한 뒤, AI 패널에서 다시 확인하세요.

```bash
claude
codex login
```

Windows에서는 아직 AI 패널이 이 앱들을 실행하지 못할 수 있습니다. 그럴 때는 API 키를 쓰거나 [쓰던 도구에서 부탁하세요](./connect#쓰던-도구에서-부탁하기).

## 제공사가 내 계정을 거절합니다

무료 요금제나 조직의 요금제에서는 안 될 수 있습니다. 다른 계정이나 API 키를 쓰세요.

## 목록에 내 그림이 없습니다

목록에는 폴더 하나의 그림만 나옵니다. 전에 폴더 이름을 적어서 실행했다면 같은 이름으로 다시 실행하세요.

## 그 밖의 문제

[GitHub에 알려 주세요](https://github.com/kyu-rong/chatdraw/issues/new/choose). API 키는 절대 적지 마세요.
