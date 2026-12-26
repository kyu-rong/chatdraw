<img src="packages/web/logo.svg" width="72" alt="">

# chatdraw

[English](README.md)

AI와 함께 그리고, 아쉬운 몇 군데만 직접 고치는 다이어그램 편집기. Excalidraw에서 영감을 받았다.

이미 쓰는 AI로 그린다(Bring your own AI). 그림과 로그인 정보는 이 컴퓨터에만 있고, AI에게 요청할 때만 그 내용이 AI 회사로 간다.

[![그림을 부탁하고, 모양을 바꾸고, 내보내는 모습](docs/demo.gif)](docs/demo.mp4)

```bash
npx chatdraw   # 아직 npm에 올리지 않았다. Node 24 이상
claude mcp add --transport http chatdraw http://localhost:4747/mcp   # Claude Code로 그릴 때
```

![사용자, Claude Code, 내장 채팅이 같은 그림을 고친다](docs/images/overview.svg)

저장소에서 개발할 때는 다음과 같이 켠다. 그림은 저장소의 `diagrams`에 저장된다.

```bash
pnpm install
pnpm dev     # http://localhost:4747, 코드를 고치면 저절로 반영된다
```

화면 오른쪽 위의 AI 패널에서 이미 쓰는 AI를 연결한다.

| 연결 | 방법 |
|---|---|
| Claude Code | 이 컴퓨터에 설치하고 로그인해 두면 자동으로 연결된다. API 키가 필요 없다. |
| OpenAI | ChatGPT 계정으로 로그인하거나 API 키를 넣는다. |
| OpenRouter | OpenRouter 계정으로 로그인하거나 API 키를 넣는다. |
| Google, Anthropic | API 키를 넣는다. |

모델과 추론 강도는 입력창 아래에서 바로 고른다. 추론 강도는 글을 쓰는 중에도 `Cmd+Shift+.`로 연다.

첫 화면에 모든 그림이 모이고, `N`을 누르면 새 그림을 연다. 편집 화면에서 `/`를 누르면 할 수 있는 일이 나오며, 맞는 기능이 없으면 쓴 말을 AI에게 보낸다.

그림은 `~/.chatdraw/diagrams/<이름>.chatdraw.json`에 저장된다. 다른 폴더를 쓰려면 `npx chatdraw <폴더>`로 켠다. 메뉴의 작업 기록에서 지난 그림을 보고 되돌릴 수 있으며, 기록은 그 안의 `.history`에 있다. 회사 로고처럼 내장되지 않은 아이콘은 아이콘 창(`I`)에서 추가하거나 `~/.chatdraw/icons`에 SVG 파일로 넣는다.

`R`, `D`, `O`를 누르고 끌면 네모, 마름모, 원을 원하는 크기로 그린다. 빈 곳을 두 번 클릭하면 글자를 쓰고, 화살표를 고른 뒤 끝을 끌면 다른 도형에 다시 이어진다. 화살표의 가운데나 이름을 끌면 그 자리에 고정된다. 모든 단축키와 Shift, Alt, Cmd(Ctrl) 조작은 화면에서 `?`를 누르면 나온다.

| 명령 | 하는 일 |
|---|---|
| `pnpm verify` | 아래 다섯을 동시에 실행하고 무엇이 실패했는지 요약. 바뀐 것이 없는 단계는 건너뜀 |
| `pnpm format` | 코드 정렬 확인. 고치려면 `pnpm vp fmt` |
| `pnpm lint` | 린트 |
| `pnpm types` | 타입 검사 |
| `pnpm test` | 코어, 서버, MCP 테스트 |
| `pnpm build` | 화면을 빌드하고 `packages/cli`를 npm에 올릴 수 있게 묶기 |
| `node packages/core/test/bench.ts` | 끌기 한 프레임의 계산 시간 측정 |

- [설계](docs/architecture.md) (영어)
- [기존 도구 비교](docs/comparison.md) (영어)

## 라이선스

[MIT](LICENSE). 제품 로고의 상표권은 각 회사에 있다.
