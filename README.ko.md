<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
  <img src="docs/images/logo-light.svg" width="72" alt="">
</picture>

# chatdraw

[English](README.md) | 한국어 | [简体中文](README.zh-CN.md)

**쓰던 AI 그대로, 함께 그리는 다이어그램.**

그리고 싶은 것을 말로 설명하면 AI가 그려 줍니다. 아쉬운 부분은 그 자리에서 옮기고, 이름을 바꾸고, 지우면 됩니다. [웹사이트에서 더 보기](https://kyu-rong.github.io/chatdraw/ko/)

![100만 명이 동시에 몰리는 콘서트 예매를 AWS로 설계해 줘. 대기열로 순서를 지키고, 같은 좌석이 두 번 팔리지 않고, 결제사가 멈추거나 리전 하나가 죽어도 예매가 이어져야 해.](docs/images/readme/ko.gif)

<sub>Claude Opus 5.6이 추론 강도 "높음"으로 실제로 그렸습니다. AI가 생각하는 시간만 줄였고, 빨리 감지 않았습니다.</sub>

## 시작하기

```bash
npx chatdraw
```

[Node](https://nodejs.org) 24 이상이 필요합니다. 브라우저가 열리면 오른쪽 위 패널에서 AI를 연결하고 그리고 싶은 것을 말해 주세요. 컴퓨터에 설치된 Claude Code나 Codex, ChatGPT나 OpenRouter 계정, API 키 중 가진 것을 쓰면 됩니다.

그림과 로그인 정보는 내 컴퓨터에만 저장됩니다. 고른 AI에게는 나눈 대화와 그림 내용만 전달됩니다.

## chatdraw를 만든 이유

올해 가장 좋은 AI가 내년에도 가장 좋으리라는 보장은 없습니다. 그래서 어느 회사의 AI에도 묶이지 않게 만들었습니다. 연결은 [pi](https://github.com/earendil-works/pi)가 맡고 있어서, AI를 바꿔도 그려 둔 그림은 그대로입니다.

![Claude, GPT, Gemini, Grok, 그리고 다음에 나올 AI까지 모두 pi를 거쳐 chatdraw에 연결된다](docs/images/readme/swap-ko.png)

- **AI가 하는 일은 사람도 모두 할 수 있습니다.** 같은 캔버스에서 같은 명령을 쓰고, 빈 화면에서 직접 시작할 수도 있습니다.
- **무엇을 그릴지는 AI가, 어디에 그릴지는 배치 엔진이 정합니다.** 각자 잘하는 일만 맡습니다.
- **실행 취소 한 번이면 요청 하나가 통째로 되돌아갑니다.** 그 사이에 직접 수정한 부분은 그대로 남습니다.

## 한 번의 요청으로 그린 그림

| 주문번호, 고객, 배송지, 상품, 카테고리, 수량이 한 테이블에 다 들어 있어. 제1정규형부터 제3정규형까지 어떻게 나뉘는지 단계별로 보여 줘. | 구글 로그인 과정을 시퀀스로 그려 줘. OAuth에 PKCE를 쓰고, 토큰 갱신까지. |
| --- | --- |
| [![주문번호, 고객, 배송지, 상품, 카테고리, 수량이 한 테이블에 다 들어 있어. 제1정규형부터 제3정규형까지 어떻게 나뉘는지 단계별로 보여 줘.](docs/images/examples/normal-ko.svg)](docs/images/examples/normal-ko.svg) | [![구글 로그인 과정을 시퀀스로 그려 줘. OAuth에 PKCE를 쓰고, 토큰 갱신까지.](docs/images/examples/login-ko.svg)](docs/images/examples/login-ko.svg) |
| **신입 개발자의 첫 출근 날을 사람 그림으로 순서대로 그려 줘. 출근, 인사, 회의, 점심, 퇴근까지.** | **기획자, 디자이너, 개발자가 하는 일을 벤 다이어그램으로 비교해 줘. 겹치는 일도 보여 줘.** |
| [![신입 개발자의 첫 출근 날을 사람 그림으로 순서대로 그려 줘. 출근, 인사, 회의, 점심, 퇴근까지.](docs/images/examples/story-ko.svg)](docs/images/examples/story-ko.svg) | [![기획자, 디자이너, 개발자가 하는 일을 벤 다이어그램으로 비교해 줘. 겹치는 일도 보여 줘.](docs/images/examples/venn-ko.svg)](docs/images/examples/venn-ko.svg) |

## 쓰던 도구에서 시키기

chatdraw를 켜 둔 채, 쓰는 도구에 맞는 명령을 한 번만 실행하세요.

```bash
claude mcp add --transport http chatdraw http://localhost:4747/mcp
codex mcp add chatdraw --url http://localhost:4747/mcp
grok mcp add chatdraw http://localhost:4747/mcp
```

이제 그 도구에 chatdraw로 그려 달라고 하면 됩니다. MCP를 지원하는 다른 도구도 같은 주소로 연결할 수 있습니다.

## 개발하기

```bash
pnpm install
pnpm dev      # http://localhost:4747
pnpm verify   # 전체 검사
```

[기여 방법](CONTRIBUTING.md) · [아키텍처](docs/architecture.ko.md) · [다른 도구와 비교](https://kyu-rong.github.io/chatdraw/ko/compare)

## 도움받은 오픈소스

[Excalidraw](https://github.com/excalidraw/excalidraw)에서 영감을 받았습니다. AI 연결과 실행은 [pi](https://github.com/earendil-works/pi)가 맡고, 그림에는 [Rough.js](https://github.com/rough-stuff/rough), [Lucide](https://lucide.dev), [SVG Logos](https://github.com/gilbarbara/logos), [Simple Icons](https://simpleicons.org)와 공개 글꼴을 씁니다. [전체 목록과 라이선스](apps/docs/ko/how.md)도 정리해 두었습니다.

[MIT 라이선스](LICENSE)
