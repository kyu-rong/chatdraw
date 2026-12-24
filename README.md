# any-draw

AI와 함께 그리고, 아쉬운 몇 군데만 직접 고치는 다이어그램 편집기.

```bash
pnpm install
pnpm dev     # http://localhost:4747
claude mcp add --transport http any-draw http://localhost:4747/mcp
```

그림은 실행한 폴더의 `diagrams/<이름>.anydraw.json`에 저장된다.

| 명령 | 하는 일 |
|---|---|
| `pnpm test` | 코어, 서버, MCP 테스트 |
| `pnpm typecheck` | 타입 검사 |
| `node packages/core/test/bench.ts` | 끌기 한 프레임의 계산 시간 측정 |

- [설계](docs/architecture.md)
- [기존 도구 비교](docs/comparison.md)
