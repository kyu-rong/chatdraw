# AI 연결하기

쓰는 도구에 맞는 명령을 한 번만 실행하세요.

```bash
claude mcp add --scope user --transport http chatdraw https://chatdraw.app/mcp
codex mcp add chatdraw --url https://chatdraw.app/mcp
grok mcp add chatdraw https://chatdraw.app/mcp
```

ChatGPT, Claude, Cursor, VS Code, Antigravity에는 `https://chatdraw.app/mcp` 주소를 넣으면 됩니다. 앱마다 어디에 넣는지, 안 될 때는 어떻게 하는지 [chatdraw.app](https://chatdraw.app)에서 알려 드립니다.

이제 그림을 부탁해 보세요. chatdraw라고 말하지 않아도 됩니다. 그래도 글로만 답한다면 "chatdraw로 그려 줘"라고 말하세요.

## 이미 있는 그림 고치기

AI에게 수정 링크를 주고 바꿀 내용을 말하세요. 처음 그린 AI가 아니어도 이어서 그릴 수 있습니다.

## 제공하는 MCP 도구

| MCP 도구 | 하는 일 |
|---|---|
| `create_diagram` | 그림을 새로 만들고 보기 링크와 수정 링크를 돌려줍니다 |
| `get_diagram` | 지금 그림을 읽습니다. 손으로 수정한 내용도 들어 있습니다 |
| `edit_diagram` | 요청받은 변경을 한 번에 반영합니다. 실행 취소도 한 번이면 됩니다 |
| `search_icons` | 제품 로고나 일반 아이콘을 찾습니다 |
