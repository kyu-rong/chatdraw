# 기존 도구 비교

2026-12-24에 공식 README와 로컬에 설치된 Archify 2.17을 기준으로 확인했다. "언급 없음"은 읽은 문서에 없다는 뜻이며, 기능이 없다는 뜻은 아니다.

| | Archify | Excalidraw MCP | draw.io MCP | Eraser Diagrams | any-draw 프로토타입 |
|---|---|---|---|---|---|
| **배치** | 유형별 렌더러, 아키텍처는 AI가 위치 지정 | 언급 없음 | AI 좌표, ELK와 자체 자동 배치 | AI가 좌표 지정 | 템플릿 + 엔진, 사람이 옮긴 위치 보존 |
| **색** | 종류 7개마다 다른 색 | 제한하는 테마 언급 없음 | 강제하는 기능 언급 없음 | 허용 색 제한 가능 | 무채색 + 강조색 하나 |
| **아이콘** | 브랜드 107개(Simple Icons) | 언급 없음 | 도형 1만 개 이상, AWS·GCP·K8s 포함 | 이름으로 지정, 범위 언급 없음 | 제품 로고와 일반 아이콘 검색 |
| **직접 편집** | HTML 뷰어 | 전체 화면 편집 | draw.io 편집기 | GUI 편집기 언급 없음 | 같은 화면에서 AI와 동시 편집 |
| **AI 연결** | 스킬 | 원격·로컬 MCP | 원격·로컬 MCP, 스킬 | CLI, Node API | 로컬 MCP |
| **라이선스** | MIT | MIT | AGPL-3.0 | MIT | 비공개 |

## 차용한 점

- **Archify:** 유형마다 정해진 구조를 두고 잘못된 입력을 고칠 수 있는 설명과 함께 거절한다.
- **Excalidraw:** `R`, `A`, `V` 단축키로 바로 그리는 흐름과 손그림 질감.
- **draw.io:** 아이콘을 먼저 검색하고 정확한 이름으로 사용하게 하는 도구 구성.
- **Eraser:** 연결선 경로와 이름의 위치를 엔진이 맡는 분담.

## 피한 점

- 종류를 색으로 구분하지 않는다. 영역의 테두리와 제목으로 구분한다.
- 그라데이션, 그림자, 발광 효과를 쓰지 않는다.
- AI에게 픽셀 좌표를 맡기지 않는다.

## 코드 사용 원칙

draw.io MCP는 AGPL이므로 코드를 가져오지 않고 공개된 기능 설명만 참고했다. 위 도구의 코드는 이 저장소에 들어 있지 않다. 손그림 효과에는 MIT 라이브러리인 Rough.js를 사용한다.

## 출처

- https://github.com/excalidraw/excalidraw-mcp
- https://github.com/jgraph/drawio-mcp
- https://github.com/eraserlabs/eraser-diagrams
- https://www.eraser.io/blog/open-sourcing-eraser-diagrams
