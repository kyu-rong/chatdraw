---
aside: false
---

# 작동 방식

chatdraw는 내 컴퓨터에서 실행되고, 브라우저로 엽니다. 그림을 모아 두는 서버는 따로 없습니다.

![내 컴퓨터에서 브라우저와 쓰던 AI 도구가 chatdraw에 연결되고, 그림은 파일로 저장된다. AI 회사에는 요청과 그림만 전달된다](picture:whole)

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

## 이 페이지의 그림도 chatdraw로 그렸습니다

[만든 이유](./why)에 있는 그림까지 모두 chatdraw가 사이트를 빌드할 때 직접 그립니다. AI가 보내는 것과 똑같은 명령을 쓰며, [원본 코드](https://github.com/kyu-rong/chatdraw/blob/main/apps/docs/.vitepress/pictures.ts)도 공개되어 있습니다.
