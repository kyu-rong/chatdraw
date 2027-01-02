# 내 컴퓨터에서만 쓰기

그림을 밖에 올릴 수 없을 때 쓰는 방법입니다. [Node](https://nodejs.org) 24 이상이 필요합니다.

```bash
npx chatdraw
```

실행하면 브라우저에 `http://localhost:4747`이 열립니다. 터미널에서 `Ctrl+C`를 누르면 꺼집니다. 여기서는 chatdraw 안의 채팅창에서도 AI에게 말할 수 있습니다. 내 컴퓨터에서만 열리므로 링크로 공유할 수는 없습니다.

## AI 연결하기

오른쪽 위에서 AI 패널을 열고, 내 상황에 맞는 것을 고르세요.

| 이런 경우라면 | 이렇게 연결하세요 |
|---|---|
| Claude Code나 Codex를 쓰고 있다 | "이 컴퓨터에 설치된 앱"에서 고르기. 로그인은 다시 하지 않아도 됩니다 |
| ChatGPT나 OpenRouter 계정이 있다 | 계정으로 로그인 |
| API 키가 있다 | 키를 발급받은 곳을 골라 등록 |

쓰던 도구에서 시키고 싶다면 chatdraw를 켜 둔 상태에서 한 번만 연결하세요.

```bash
claude mcp add --transport http chatdraw http://localhost:4747/mcp
codex mcp add chatdraw --url http://localhost:4747/mcp
grok mcp add chatdraw http://localhost:4747/mcp
```

요청한 말과 나눈 대화, 그림 내용은 고른 AI 회사로만 전달됩니다.

## 로그인했는데도 앱에 연결되지 않아요

chatdraw를 실행한 터미널에서 앱도 실행되는지 확인하세요. 버전이 나오지 않으면 chatdraw도 그 앱을 찾지 못합니다.

```bash
claude --version
codex --version
```

방금 설치했다면 터미널을 새로 열고 chatdraw를 다시 실행하세요. Windows에서 npm으로 설치한 앱은 아직 연결되지 않으므로 쓰던 도구에서 시키거나 API 키를 등록해 주세요.

## 저장 위치

그림과 대화는 `~/.chatdraw/diagrams`에 저장됩니다. 다른 곳에 두고 싶다면 폴더를 지정하세요. 목록에는 지금 열어 둔 폴더의 그림만 나옵니다.

```bash
npx chatdraw ./diagrams
```

## 업데이트와 삭제

`npx chatdraw@latest`로 실행하면 새 버전을 받습니다. 지우려면 필요한 그림을 따로 옮기고 chatdraw를 끈 뒤 `~/.chatdraw` 폴더를 지우세요. 추가한 아이콘, 등록한 키와 로그인 정보도 이 폴더에 있습니다.
