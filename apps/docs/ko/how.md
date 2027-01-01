---
aside: false
---

# 작동 방식

쓰던 AI가 chatdraw에 그림을 부탁하고, 결과는 브라우저에서 봅니다. chatdraw에는 따로 AI가 들어 있지 않습니다.

![쓰던 AI 앱이 MCP로 chatdraw 서버에 그리기를 요청하고, 브라우저가 그림을 보여 준다. 그림은 서버가 저장하고, AI 앱은 자기 AI 회사와 통신한다](picture:whole)

## 어떤 AI든 연결되는 구조

그리기 도구는 어떤 AI가 쓰는지 알지 못합니다. AI 앱은 AI에게 도구를 주는 표준 방식인 [MCP](https://modelcontextprotocol.io)로 연결됩니다. [내 컴퓨터에서](./local) 실행할 때는 chatdraw의 채팅창도 같은 도구를 쓰고, 이때 AI 연결은 [pi](https://github.com/earendil-works/pi)가 맡습니다.

![API 키, 계정 로그인, 설치된 앱은 pi-ai와 pi-agent-core를 거쳐 그리기 도구를 쓴다. MCP를 지원하는 도구는 그리기 도구를 바로 쓴다](picture:vendors)

| 부분 | 맡은 일 |
|---|---|
| `pi-ai` | 회사마다 다른 연결 방식을 하나로 맞춥니다 |
| `pi-agent-core` | AI가 도구를 쓰고 결과를 확인하는 과정을 끝날 때까지 반복합니다 |
| 그리기 도구 | 상자를 넣고 잇습니다. 어떤 AI가 쓰는지는 알지 못합니다 |

덕분에 한 AI가 그리던 그림을 다른 AI가 이어서 그릴 수 있습니다.

## 말 한마디가 그림이 되기까지

AI는 이미지를 만들지 않습니다. 어떤 상자가 필요하고 무엇끼리 이어지는지만 알려 줍니다. 그러면 배치 엔진이 자리를 잡고, 링크를 열어 둔 모두의 화면에 나타납니다.

![내가 AI 앱에 말하면 앱이 상자와 화살표 목록을 chatdraw에 보낸다. 배치 엔진이 위치를 정하고, chatdraw가 브라우저에 그림을 보여 준다](picture:request)

## 내 컴퓨터에서도 API 키가 필요 없는 이유

웹에서는 이미 로그인된 AI 앱에서 요청합니다. 내 컴퓨터에서 실행할 때는 chatdraw의 채팅창에서도 됩니다. chatdraw가 Claude Code나 Codex에 그림을 맡기고, AI 회사와의 통신은 앱이 알아서 합니다. chatdraw가 로그인 정보를 들여다보는 일은 없습니다.

![chatdraw가 Claude Code의 로그인을 확인하고 그리기를 요청한다. Claude Code는 내 계정으로 Anthropic에 요청하고, 상자와 화살표 목록을 돌려준다](picture:signin)

## AI와 동시에 그려도 꼬이지 않는 이유

사람이 마우스로 옮기든 AI가 새로 그리든, 모든 변경은 Session이라는 한곳에 모입니다. 여기서 순서를 정해 모든 화면에 반영하고 저장합니다. 여러 사람과 AI가 함께 그려도 기다릴 필요가 없습니다.

![나, 다른 사람, 쓰던 AI 앱의 변경이 Session에 모여 모든 화면에 반영되고 저장된다](picture:session)

## 코드 구조

화살표는 어떤 패키지가 무엇을 가져다 쓰는지 보여 줍니다. 핵심은 `core`입니다. 명령과 배치만 다루고 브라우저, 네트워크, 파일, AI와는 완전히 분리되어 있습니다.

![server와 npx-server는 tools를, tools는 core와 icons를, web은 core를, cli는 npx-server를 가져다 쓴다](picture:code)

더 자세한 내용은 [아키텍처 문서](https://github.com/kyu-rong/chatdraw/blob/main/docs/architecture.ko.md)에서 볼 수 있습니다.

## 함께 쓰는 오픈소스

chatdraw는 여러 오픈소스 덕분에 만들 수 있었습니다. 어떤 것을 어디에 쓰는지 밝혀 둡니다.

![web은 TanStack Hotkeys와 Pretendard 등 글꼴을, core는 Rough.js와 Zod를, server는 NestJS와 Prisma, MCP SDK, ws를, npx-server는 pi를, icons는 Lucide와 SVG Logos, Simple Icons를 쓴다](picture:stack)

| 오픈소스 | 쓰는 곳 | 라이선스 |
|---|---|---|
| [pi](https://github.com/earendil-works/pi) | 여러 AI를 연결하고, AI가 도구를 쓰게 함 | MIT |
| [MCP TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk) | Claude Code나 Codex 같은 도구와 연결 | MIT |
| [ws](https://github.com/websockets/ws) | 변경을 모든 화면에 실시간으로 전달 | MIT |
| [NestJS](https://github.com/nestjs/nest) | chatdraw.app 서버 | MIT |
| [Prisma](https://github.com/prisma/prisma) | 그림을 [PostgreSQL](https://www.postgresql.org)에 저장 | Apache-2.0 |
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
