---
aside: false
---

# 작동 방식

chatdraw는 내 컴퓨터에서 실행되고, 브라우저로 엽니다. 그림을 모아 두는 서버는 따로 없습니다.

![내 컴퓨터에서 브라우저와 쓰던 AI 도구가 chatdraw에 연결되고, 그림은 파일로 저장된다. AI 회사에는 대화와 그림만 전달된다](picture:whole)

## 어떤 AI든 연결되는 구조

AI와 맞닿는 부분과 그림을 그리는 부분을 나눴습니다. 가운데에서 둘을 이어 주는 것이 [pi](https://github.com/earendil-works/pi)입니다.

![API 키, 계정 로그인, 설치된 앱은 pi-ai와 pi-agent-core를 거쳐 그리기 도구를 쓴다. MCP를 지원하는 도구는 그리기 도구를 바로 쓴다](picture:vendors)

| 부분 | 맡은 일 |
|---|---|
| `pi-ai` | 회사마다 다른 연결 방식을 하나로 맞춥니다 |
| `pi-agent-core` | AI가 도구를 쓰고 결과를 확인하는 과정을 끝날 때까지 반복합니다 |
| 그리기 도구 | 상자를 넣고 잇습니다. 어떤 AI가 쓰는지는 알지 못합니다 |

덕분에 대화 도중에 AI를 바꿔도 이어서 그릴 수 있습니다. 쓰던 도구에서 MCP로 연결하면 pi를 거치지 않고 같은 그리기 도구를 바로 씁니다.

## 말 한마디가 그림이 되기까지

AI는 이미지를 만들지 않습니다. 어떤 상자가 필요하고 무엇끼리 이어지는지만 알려 줍니다. 그러면 배치 엔진이 자리를 잡아 주고, AI의 답이 끝나기 전부터 화면에 하나씩 나타납니다.

![내가 말하면 chatdraw가 요청과 현재 그림을 AI에게 보낸다. AI가 상자와 화살표 목록을 보내면 배치 엔진이 위치를 정하고, 화면에 하나씩 그려진다](picture:request)

## API 키 없이도 쓸 수 있는 이유

Claude Code나 Codex를 쓰고 있다면 컴퓨터에 이미 로그인이 되어 있습니다. chatdraw는 그 앱에 그림을 맡기고, AI 회사와의 통신은 앱이 알아서 합니다. chatdraw가 로그인 정보를 들여다보는 일은 없습니다.

![chatdraw가 Claude Code의 로그인을 확인하고 그리기를 요청한다. Claude Code는 내 계정으로 Anthropic에 요청하고, 상자와 화살표 목록을 돌려준다](picture:signin)

## AI와 동시에 그려도 꼬이지 않는 이유

내가 마우스로 옮기든 AI가 새로 그리든, 모든 변경은 Session이라는 한곳에 모입니다. 여기서 순서를 정해 모든 화면에 반영하고 파일로 저장합니다. AI가 그리는 동안 기다릴 필요가 없습니다.

![나, 채팅창, 쓰던 AI 도구의 변경이 Session에 모여 모든 화면에 반영되고 파일로 저장된다](picture:session)

## 코드 구조

화살표는 어떤 패키지가 무엇을 가져다 쓰는지 보여 줍니다. 핵심은 `core`입니다. 명령과 배치만 다루고 브라우저, 네트워크, 파일, AI와는 완전히 분리되어 있습니다.

![cli는 server를, server는 core와 icons를, icons는 people을, web은 core를 가져다 쓴다](picture:code)

더 자세한 내용은 [아키텍처 문서](https://github.com/kyu-rong/chatdraw/blob/main/docs/architecture.ko.md)에서 볼 수 있습니다.

## 함께 쓰는 오픈소스

chatdraw는 여러 오픈소스 덕분에 만들 수 있었습니다. 어떤 것을 어디에 쓰는지 밝혀 둡니다.

![web은 TanStack Hotkeys와 Pretendard 등 글꼴을, core는 Rough.js와 Zod를, server는 pi와 MCP SDK와 ws를, icons는 Lucide와 SVG Logos, Simple Icons를 쓴다](picture:stack)

| 오픈소스 | 쓰는 곳 | 라이선스 |
|---|---|---|
| [pi](https://github.com/earendil-works/pi) | 여러 AI를 연결하고, AI가 도구를 쓰게 함 | MIT |
| [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) | Claude Code나 Codex 같은 도구와 연결 | MIT |
| [ws](https://github.com/websockets/ws) | 변경을 모든 화면에 실시간으로 전달 | MIT |
| [Zod](https://github.com/colinhacks/zod) | AI와 화면이 보낸 명령의 형식 검사 | MIT |
| [Rough.js](https://github.com/rough-stuff/rough) | 손그림 테마의 선 | MIT |
| [TanStack Hotkeys](https://github.com/TanStack/hotkeys) | 단축키 | MIT |
| [Lucide](https://lucide.dev) | 일반 아이콘 | ISC |
| [SVG Logos](https://github.com/gilbarbara/logos) | 제품 로고 | CC0 |
| [Simple Icons](https://simpleicons.org) | 한 가지 색 제품 로고 | CC0 |
| [Pretendard](https://github.com/orioncactus/pretendard), [Gaegu](https://fonts.google.com/specimen/Gaegu), [Gowun Batang](https://fonts.google.com/specimen/Gowun+Batang), [Gowun Dodum](https://fonts.google.com/specimen/Gowun+Dodum), [Jua](https://fonts.google.com/specimen/Jua), [Galmuri](https://github.com/quiple/galmuri), [D2Coding](https://github.com/naver/d2codingfont) | 화면과 그림의 글꼴 | OFL |

직접 그리는 경험은 [Excalidraw](https://github.com/excalidraw/excalidraw)에서 영감을 받았습니다. 이 사이트는 [VitePress](https://github.com/vuejs/vitepress)로 만들었습니다. 라이선스 전문은 `chatdraw` npm 패키지에 들어 있습니다. 제품 로고의 상표권은 각 회사에 있습니다.

## 이 페이지의 그림도 chatdraw로 그렸습니다

[만든 이유](./why)에 있는 그림까지 모두 chatdraw가 사이트를 빌드할 때 직접 그립니다. AI가 보내는 것과 똑같은 명령을 쓰며, [원본 코드](https://github.com/kyu-rong/chatdraw/blob/main/apps/docs/.vitepress/pictures.ts)도 공개되어 있습니다.
