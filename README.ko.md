<img src="packages/web/logo.svg" width="72" alt="">

# chatdraw

[English](README.md) | 한국어 | [简体中文](README.zh-CN.md)

쓰던 AI로 다이어그램을 그리고, 아쉬운 부분만 직접 고쳐 보세요. [Excalidraw](https://github.com/excalidraw/excalidraw)에서 영감을 받았습니다.

[![그림을 부탁하고, 모양을 바꾸고, 내보내는 모습](docs/demo.gif)](docs/demo.mp4)

## 시작하기

```bash
npx chatdraw   # Node 24 이상이 필요합니다. 아직 npm에는 올리지 않았습니다
```

오른쪽 위 패널에서 Claude Code, ChatGPT, OpenRouter나 API 키를 연결한 뒤, 그리고 싶은 것을 말해 주세요. 다른 기능은 `/`를 누르면 모두 볼 수 있습니다.

그림과 로그인 정보는 내 컴퓨터에만 저장됩니다. AI에게는 요청에 필요한 내용만 전송됩니다.

Claude Code에서 바로 그리려면 다음 명령을 실행해 주세요.

```bash
claude mcp add --transport http chatdraw http://localhost:4747/mcp
```

## 개발하기

```bash
pnpm install
pnpm dev      # http://localhost:4747
pnpm verify   # 전체 검사
```

[아키텍처](docs/architecture.ko.md) · [다른 도구와 비교](docs/comparison.ko.md) · [MIT 라이선스](LICENSE)
