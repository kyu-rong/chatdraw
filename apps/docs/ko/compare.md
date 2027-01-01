# 다른 도구와 비교

도구마다 잘하는 일이 다릅니다. 이 페이지에서는 두 가지만 비교합니다. AI가 그릴 때 상자의 위치를 누가 정하는지, 그리고 그 결과를 손으로 어떻게 고치는지입니다. 대부분의 도구에서는 AI에게 고쳐 달라고 할 수도 있습니다.

| 도구 | AI가 그린 것의 위치를 정하는 쪽 | 손으로 고치는 방법 | 라이선스 |
|---|---|---|---|
| **chatdraw** | 일부 종류는 AI가 영역이나 대략적인 자리를 고르고, 나머지는 배치 엔진이 계산 | AI와 같은 캔버스에서 | MIT |
| Excalidraw | 글을 도식으로 바꾸는 기능은 Mermaid를 거쳐 자동으로 배치 | 캔버스에서 | MIT |
| Excalidraw MCP | AI | 전체 화면 편집기에서 | MIT(패키지 정보에 표기) |
| draw.io MCP | Mermaid, PlantUML과 대부분의 CSV는 draw.io, draw.io XML은 AI. XML은 자동 정리를 고를 수 있고, 빠른 모드에서는 AI가 행과 열을 지정 | draw.io 편집기에서 | AGPL-3.0. 편집기 코드는 Apache-2.0 |
| Mermaid | 자체 배치 엔진 | 텍스트를 수정 | MIT |
| Eraser Diagrams | 상자는 AI, 연결선의 경로는 엔진 | 데이터를 고친 뒤 다시 그리기 | MIT |
| Archify | 일부 종류는 AI가 행, 열, 레인을 고르고, 나머지는 렌더러가 계산 | 생성된 HTML에서. 10종 중 7종은 상자도 옮길 수 있음 | Apache-2.0 |

## 다른 도구가 더 잘 맞을 때

- **그림을 웹에 계속 보관하고 싶을 때.** chatdraw.app에는 아직 계정과 그림 목록이 없고, 마지막으로 수정한 지 30일이 지난 그림은 삭제됩니다.
- **펜으로 자유롭게 스케치할 때.** chatdraw에는 펜이 없습니다. 이런 작업에는 Excalidraw가 잘 맞습니다.
- **그림을 코드 옆에 텍스트로 두고 싶을 때.** Mermaid는 텍스트로 쓰고, GitHub의 Markdown 파일에서 그림으로 보입니다.
- **이미 draw.io 파일이 있을 때.** chatdraw에서는 열 수 없습니다.

## chatdraw가 잘 맞을 때

- **말로 설명한 뒤 직접 고치고 싶을 때.** AI와 같은 캔버스에서 작업하고, 옮기거나 정리해 달라고 하지 않는 한 손으로 옮긴 것은 그 자리에 남습니다.
- **AI를 직접 고르고 싶을 때.** 같은 링크를 다른 AI에게 주면 이어서 그립니다.
- **마음 편히 되돌리고 싶을 때.** 보통은 실행 취소 한 번이면 요청 하나가 통째로 되돌아가고, 다른 작업은 그대로 남습니다. 다만 사라지는 상자에 연결해 둔 화살표는 함께 사라집니다.

## Excalidraw에서 얼마나 가져왔나요?

직접 그리는 사용 경험은 정말 많은 부분을 가져왔습니다. 도구 막대의 모양과 도구 순서, 대부분의 단축키가 Excalidraw를 따릅니다. 이미 많은 사람에게 익숙하고, 쓰기에도 좋기 때문입니다. 좋은 도구를 만들어 준 Excalidraw에 감사드립니다.

다른 점은 AI가 그리는 방식입니다. Excalidraw의 MCP에서는 AI가 상자의 위치를 정하고, Excalidraw에 들어 있는 글을 도식으로 바꾸는 기능은 Mermaid를 거쳐 배치합니다. chatdraw에서는 AI와 사람이 같은 명령을 보내고, 배치 엔진이 손으로 옮긴 것을 그대로 둔 채 나머지를 배치합니다.

## 확인한 방법

2026-12-28에 각 도구의 공식 페이지를 읽고 확인했습니다. [Excalidraw](https://github.com/excalidraw/excalidraw), [Excalidraw MCP](https://github.com/excalidraw/excalidraw-mcp), [draw.io](https://github.com/jgraph/drawio), [draw.io MCP](https://github.com/jgraph/drawio-mcp), [Mermaid](https://github.com/mermaid-js/mermaid), [Eraser Diagrams](https://github.com/eraserlabs/eraser-diagrams), [Archify](https://github.com/tt-a1i/archify). 이 도구들은 빠르게 바뀝니다. 틀렸거나 오래된 내용이 있으면 [알려 주세요](https://github.com/kyu-rong/chatdraw/issues/new/choose). 바로잡겠습니다.
