# any-draw

AI와 함께 그리고, 아쉬운 몇 군데만 직접 고치는 다이어그램 편집기.

```bash
pnpm install
pnpm dev     # http://localhost:4747
claude mcp add --transport http any-draw http://localhost:4747/mcp   # Claude Code로 그릴 때
```

화면의 AI 패널(`C`)에 Anthropic, OpenAI, Google, OpenRouter 가운데 하나의 API 키를 넣으면 Claude Code 없이도 그릴 수 있다.

그림은 실행한 폴더의 `diagrams/<이름>.anydraw.json`에 저장된다.

| 명령 | 하는 일 |
|---|---|
| `pnpm test` | 코어, 서버, MCP 테스트 |
| `pnpm typecheck` | 타입 검사 |
| `node packages/core/test/bench.ts` | 끌기 한 프레임의 계산 시간 측정 |

- [설계](docs/architecture.md)
- [기존 도구 비교](docs/comparison.md)
