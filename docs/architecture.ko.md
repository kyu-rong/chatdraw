# 아키텍처

[English](architecture.md) | 한국어 | [简体中文](architecture.zh-CN.md)

사람과 AI는 같은 **명령**을 보냅니다. 서버의 Session 하나가 명령의 순서를 정한 뒤, 모든 화면을 갱신하고 파일에 저장합니다.

![사용자, Claude Code, 내장 채팅이 하나의 Session에 명령을 보내고, Session이 모든 화면을 갱신하고 파일에 저장하는 구조](images/overview.svg)

## 패키지

`apps/`에는 사람이 브라우저로 여는 것이 있습니다. `web`은 편집기이고 `docs`는 웹사이트입니다. 같은 폴더의 `server`는 chatdraw.app이며, 그림을 Postgres에 저장하고 그림마다 보기 링크와 수정 링크를 만듭니다. `packages/`에는 다른 코드가 가져다 쓰는 것이 있습니다.

![cli는 npx-server와 icons를, npx-server는 tools와 icons를, tools와 web은 core를 불러오며, cli에는 빌드된 웹 파일도 들어 있는 구조](images/packages.svg)

`core`는 브라우저, 네트워크, 파일, AI를 전혀 알지 못합니다. npm에는 나머지를 하나로 묶은 `cli`만 올립니다.

### 폴더와 의존 방향

폴더는 자기보다 위에 있는 폴더만 불러올 수 있습니다. 이 규칙은 `pnpm lint`가 검사합니다.

![core: model, geometry, routing, layout, commands, render. npx-server: rooms, ai, http. web: shared, canvas, editor, ui, chat](images/layers.svg)

## 내장 채팅

![메시지가 Chat을 거쳐 pi Agent로 가고, pi Agent가 pi-ai에 묻고 agent-tools.ts를 실행하면 명령이 Session으로 가는 구조](images/harness.svg)

[pi](https://github.com/earendil-works/pi)가 여러 AI 회사를 연결하고 반복 실행을 맡습니다. 도구는 MCP로 연결했을 때와 같습니다.

### 설정 없이 쓰는 Claude Code와 Codex

![페이지를 열면 chatdraw가 같은 컴퓨터의 Claude Code나 Codex에 로그인 여부를 묻고, 요청마다 그리기 도구만 주고 실행하면 그 앱이 자기 로그인으로 Anthropic이나 OpenAI에 요청하는 순서](images/local-apps.svg)

chatdraw는 사용자의 컴퓨터에서 실행되므로 그 컴퓨터에 설치된 앱을 실행할 수 있습니다. 로그인되어 있는지만 물어보고, 로그인 정보 자체는 읽지 않습니다. 웹사이트로 배포하면 이 방식을 쓸 수 없는 이유이기도 합니다.

## 지켜야 할 규칙

- **사람과 AI는 같은 명령을 씁니다.** 명령이나 항목, 고를 수 있는 값을 새로 만들면 화면 조작도 함께 만들어야 합니다. `apps/web/test/hands.test.ts`가 실제 앱을 마우스와 키보드로 조작해 보고, AI가 만드는 것을 사람이 하나라도 만들지 못하면 실패합니다. 도구 막대와 + 목록이 짧게 유지되는지는 `controls.test.ts`가 확인합니다.
- **위치는 배치 엔진이 계산합니다.** AI는 구조나 대략적인 칸을 정하고, 정확한 위치는 사용자가 요청할 때만 정합니다.
- **사람이 옮긴 것은 그대로 둡니다.** 엔진과 AI는 그 주위에 다른 것을 배치합니다.
- **요청 하나는 한 번에 취소됩니다.** 그 요청의 변경만 되돌리고, 다른 사람의 작업은 건드리지 않습니다.
- **테마는 위치를 바꾸지 않습니다.** 겉모습만 바꿉니다.
- **저장한 그림은 계속 열려야 합니다.** `core/src/commands/protocol.ts`의 `FORMAT`은 파일을 적는 방식을 `MAJOR.MINOR.PATCH`로 나타냅니다. 속성을 추가하면 MINOR를 올립니다. 예전 chatdraw도 파일을 열고, 모르는 내용은 그대로 보관합니다. 예전 버전이 제대로 읽을 수 없는 변화에만 MAJOR를 올립니다. 그러면 파일을 열지 않고 업데이트를 안내합니다.

## 기능을 추가하는 위치

| 추가할 것 | 고칠 곳 |
|---|---|
| 편집 기능 | `core/src/commands` |
| 템플릿, 테마 | `core/src/model/templates.ts`, `themes.ts` |
| 배치 방식 | `core/src/layout` |
| 웹사이트 페이지 | `apps/docs`, 세 언어 모두 |
| 언어 | `core/src/model/locale.ts` |
| AI 도구 | `tools/src/agent-tools.ts` |
| 사람이 하는 행동 | `people/src/scenes` |
| 사람의 옷, 머리, 표정, 손 모양 | `people/src/clothes`, `people/src/body` |
| 사람 그림의 색 | `colors/src`: 의미가 있는 색은 `semantic.ts`, 색 자체는 `palette.ts` |

## 한계

- `npx chatdraw`에는 인증 기능이 없으므로 `localhost` 밖으로 공개하면 안 됩니다. 웹에서 쓰는 서버는 `apps/server`입니다.
