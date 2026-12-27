<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/logo-dark.svg">
  <img src="docs/images/logo-light.svg" width="72" alt="">
</picture>

# chatdraw

[English](README.md) | 한국어 | [简体中文](README.zh-CN.md)

쓰던 AI로 다이어그램을 그리고, 아쉬운 부분만 직접 고쳐 보세요. [Excalidraw](https://github.com/excalidraw/excalidraw)에서 영감을 받았습니다.

[![그림을 부탁하고, 모양을 바꾸고, 내보내는 모습](docs/demo.gif)](docs/demo.mp4)

## 시작하기

```bash
npx chatdraw   # Node 24 이상이 필요합니다
```

오른쪽 위 패널에서 Claude Code, Codex, ChatGPT, OpenRouter나 API 키를 연결한 뒤, 그리고 싶은 것을 말해 주세요. 다른 기능은 `/`를 누르면 모두 볼 수 있습니다.

그림과 로그인 정보는 내 컴퓨터에만 저장됩니다. AI에게는 요청에 필요한 내용만 전송됩니다.

Claude Code, Codex, Grok Build에서 바로 그리려면 chatdraw를 켜 둔 채 쓰는 도구의 명령을 한 번만 실행해 주세요.

```bash
claude mcp add --transport http chatdraw http://localhost:4747/mcp
codex mcp add chatdraw --url http://localhost:4747/mcp
grok mcp add chatdraw http://localhost:4747/mcp
```

MCP를 지원하는 다른 도구도 같은 주소로 연결할 수 있습니다.

## 예시

모두 그림 아래의 요청을 영어로 한 번만 보내서 그렸습니다.

| <img src="docs/images/aws-multi-region.svg" width="420" alt="리전 하나가 멈춰도 운영되는 쇼핑몰을 AWS로 설계해 줘."> | <img src="docs/images/aws-rag.svg" width="420" alt="Bedrock을 쓰는 RAG 챗봇을 AWS로 설계해 줘. 문서 수집, 임베딩, 벡터 검색, 가드레일, 채팅 API, 모니터링을 포함해 줘."> |
| --- | --- |
| 리전 하나가 멈춰도 운영되는 쇼핑몰을 AWS로 설계해 줘. | Bedrock을 쓰는 RAG 챗봇을 AWS로 설계해 줘. 문서 수집, 임베딩, 벡터 검색, 가드레일, 채팅 API, 모니터링을 포함해 줘. |

<img src="docs/images/db-marketplace.svg" width="860" alt="온라인 마켓의 데이터베이스를 설계해 줘. 사용자, 판매자, 상품, 옵션, 장바구니, 주문, 결제, 배송, 리뷰를 포함해 줘.">

온라인 마켓의 데이터베이스를 설계해 줘. 사용자, 판매자, 상품, 옵션, 장바구니, 주문, 결제, 배송, 리뷰를 포함해 줘.

<img src="docs/images/sequence-login.svg" width="640" alt="OAuth와 PKCE로 Google에 로그인하는 순서를 토큰 갱신까지 그려 줘.">

OAuth와 PKCE로 Google에 로그인하는 순서를 토큰 갱신까지 그려 줘.

## 개발하기

```bash
pnpm install
pnpm dev      # http://localhost:4747
pnpm verify   # 전체 검사
```

[아키텍처](docs/architecture.ko.md) · [다른 도구와 비교](docs/comparison.ko.md) · [MIT 라이선스](LICENSE)
