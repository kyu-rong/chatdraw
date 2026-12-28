---
aside: false
---

# 어떻게 움직이나요

chatdraw는 내 컴퓨터에서 실행되는 프로그램 하나이고, 화면은 브라우저가 보여 줍니다. 그림이 거쳐 가는 chatdraw 서버는 없습니다.

![내 컴퓨터 안에서 브라우저와 쓰던 AI 도구가 chatdraw와 이야기하고, chatdraw는 파일을 저장한다. AI 제공사에는 요청과 그림만 간다](picture:whole)

## 한 문장이 그림이 되기까지

AI는 이미지가 아니라 상자와 화살표 목록으로 답합니다. 배치 엔진이 각각의 자리를 잡고, 답이 다 오기 전부터 화면에 그려집니다.

![내가 chatdraw에 부탁하면 요청과 지금 그림이 내 AI에게 간다. AI가 상자와 화살표로 답하면 배치 엔진이 자리를 잡고, chatdraw는 도착하는 대로 그린다](picture:request)

## API 키가 없어도 되는 이유

Claude Code나 Codex를 쓰고 있다면 그 앱은 이미 내 컴퓨터에 로그인되어 있습니다. chatdraw는 그 앱을 그리기 도구만 주고 실행하고, 앱이 직접 제공사에 요청합니다. chatdraw는 로그인 정보를 읽지 않습니다.

![chatdraw가 Claude Code에 로그인되어 있는지 묻고 그려 달라고 한다. Claude Code는 자기 로그인으로 Anthropic에 요청하고 상자와 화살표로 답한다](picture:signin)

## 모든 변경은 순서대로 반영됩니다

마우스로 바꾸든 AI가 바꾸든 모든 변경은 Session 하나를 거칩니다. Session이 순서를 정하고, 모든 화면을 바꾸고, 파일을 저장합니다. 그래서 AI가 그리는 동안에도 함께 그릴 수 있습니다.

![나, 내장 채팅, 쓰던 AI 도구가 변경을 Session 하나에 보내고, Session은 모든 화면을 바꾸고 파일을 저장한다](picture:session)

## 코드 구조

화살표는 "사용한다"는 뜻입니다. `core`에는 명령과 배치가 있으며, 브라우저나 네트워크, 파일, AI에 대해서는 아무것도 모릅니다.

![cli는 server를 쓴다. server는 core와 icons를, icons는 people을, web은 core를 쓴다](picture:code)

더 자세한 내용은 [GitHub의 아키텍처 문서](https://github.com/kyu-rong/chatdraw/blob/main/docs/architecture.ko.md)에 있습니다.

## 이 그림들

이 페이지와 [왜 만들었나요](./why)의 그림은 모두 이 사이트를 만들 때 chatdraw가 그린 것입니다. [그림을 그린 명령](https://github.com/kyu-rong/chatdraw/blob/main/apps/docs/.vitepress/pictures.ts)은 AI가 보내는 것과 같습니다.
