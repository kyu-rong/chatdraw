# AI 연결

두 가지 방법이 있고, 함께 써도 됩니다.

## chatdraw 안에서 부탁하기

오른쪽 위의 AI 패널을 열고 하나를 고르세요.

| 가지고 있는 것 | 고를 것 |
|---|---|
| 이 컴퓨터에 설치한 Claude Code나 Codex | "이 컴퓨터에 설치된 앱"에 있는 앱. 그 앱의 로그인을 그대로 씁니다 |
| ChatGPT나 OpenRouter 계정 | 계정으로 로그인 |
| API 키 | 키를 발급한 제공사 |

## 쓰던 도구에서 부탁하기

chatdraw를 켜 둔 채 쓰는 도구의 명령을 한 번만 실행하세요.

```bash
claude mcp add --transport http chatdraw http://localhost:4747/mcp
codex mcp add chatdraw --url http://localhost:4747/mcp
grok mcp add chatdraw http://localhost:4747/mcp
```

그런 다음 chatdraw에 그려 달라고 부탁하세요. MCP를 지원하는 다른 도구도 같은 주소 `http://localhost:4747/mcp`로 연결할 수 있습니다.

### 도구가 할 수 있는 일

| MCP 도구 | 하는 일 |
|---|---|
| `open_diagram` | 그림을 열거나 새로 만들고 주소를 알려 줍니다 |
| `get_diagram` | 직접 고친 것까지 포함해 그림을 읽습니다 |
| `edit_diagram` | 한 요청의 변경을 한꺼번에 반영합니다. 그래서 실행 취소 한 번으로 되돌릴 수 있습니다 |
| `search_icons` | 제품이나 일반 사물의 아이콘을 찾습니다 |
