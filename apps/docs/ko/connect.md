# AI 연결하기

chatdraw 안에서 말해도 되고, 평소 쓰던 도구에서 시켜도 됩니다. 둘 다 써도 괜찮습니다.

## chatdraw에서 바로 말하기

오른쪽 위에서 AI 패널을 열고, 내 상황에 맞는 것을 고르세요.

| 이런 경우라면 | 이렇게 연결하세요 |
|---|---|
| Claude Code나 Codex를 쓰고 있다 | "이 컴퓨터에 설치된 앱"에서 고르기. 로그인은 다시 하지 않아도 됩니다 |
| ChatGPT나 OpenRouter 계정이 있다 | 계정으로 로그인 |
| API 키가 있다 | 키를 발급받은 곳을 골라 등록 |

## 쓰던 도구에서 시키기 {#your-own-tool}

chatdraw를 켜 둔 상태에서, 쓰는 도구에 맞는 명령을 한 번만 실행하세요.

```bash
claude mcp add --transport http chatdraw http://localhost:4747/mcp
codex mcp add chatdraw --url http://localhost:4747/mcp
grok mcp add chatdraw http://localhost:4747/mcp
```

이제 그 도구에 "chatdraw에 그려 줘"라고 말하면 됩니다. MCP를 지원하는 도구라면 무엇이든 `http://localhost:4747/mcp`로 연결할 수 있습니다.

### 제공하는 MCP 도구

| MCP 도구 | 하는 일 |
|---|---|
| `open_diagram` | 그림을 열거나 새로 만들고, 주소를 돌려줍니다 |
| `get_diagram` | 지금 그림을 읽습니다. 손으로 수정한 내용도 들어 있습니다 |
| `edit_diagram` | 요청받은 변경을 한 번에 반영합니다. 실행 취소도 한 번이면 됩니다 |
| `search_icons` | 제품 로고나 일반 아이콘을 찾습니다 |
