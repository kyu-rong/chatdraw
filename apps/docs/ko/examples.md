# 예시

이 페이지의 그림은 모두 빈 화면에서 요청 한 번으로 나왔습니다. 2026-12-28에 Claude Opus 5.6이 추론 강도 "보통"으로 그렸고, 상자를 손으로 옮기지 않았습니다. 요청은 영어로 했습니다. 그림을 누르면 크게 볼 수 있습니다.

| 그림 | 걸린 시간 | 상자 | 화살표 |
|---|---|---|---|
| 쿠버네티스 플랫폼 | 22.0초 | 29 | 35 |
| 차량 호출 앱 | 21.2초 | 16 | 21 |
| 영상 스트리밍 | 17.2초 | 22 | 25 |
| 카드 사기 탐지 | 15.4초 | 12 | 15 |

## 쿠버네티스 플랫폼

> Draw a production Kubernetes platform on AWS: GitOps, service mesh, autoscaling, secrets, observability and disaster recovery across two regions. Show every box, fold nothing.

<video src="/examples/kubernetes.mp4" poster="/examples/kubernetes.jpg" aria-label="쿠버네티스 플랫폼이 22초 만에 그려지는 녹화" controls muted playsinline preload="none" width="1920" height="1080"></video>

실제 속도 그대로 녹화했습니다. 초시계를 넣고, 완성된 장면을 조금 더 길게 보여 주기만 했습니다.

## 차량 호출 앱

> Design the backend of a ride-hailing app like Uber: live driver locations, matching, surge pricing, trips, payments and fraud checks, all built on Kafka.

<video src="/examples/uber.mp4" poster="/examples/uber.jpg" aria-label="차량 호출 앱의 백엔드가 21초 만에 그려지는 녹화" controls muted playsinline preload="none" width="1920" height="1080"></video>

첫 상자가 나오기 전까지만 5배 빠르게 재생됩니다. 초시계는 실제 시간을 보여 줍니다.

## 영상 스트리밍

> Design a video streaming service like Netflix on AWS for 200 million viewers: upload, transcoding, CDN, playback, recommendations and region failover. Show every box, fold nothing.

[![예비 리전을 갖춘 AWS 영상 스트리밍 구조](/examples/netflix.svg)](/examples/netflix.svg){target="_blank"}

한 리전이 멈추면 예비 리전이 이어받고, 시청 기록은 추천에 쓰입니다.

## 카드 사기 탐지

> Design real-time card fraud detection for a bank as a streaming pipeline: Kafka, Flink, a feature store, ML scoring in under 100 ms, case review, and retraining from analyst feedback. Show every box, fold nothing.

[![결제부터 재학습까지 이어지는 카드 사기 탐지 구조](/examples/fraud.svg)](/examples/fraud.svg){target="_blank"}

분석가가 내린 판단이 다시 모델 학습에 쓰입니다.

## 직접 해 보기

마음에 드는 요청을 복사해 AI 패널에 보내 보세요. 한국어로 바꿔서 요청해도 됩니다. AI가 매번 새로 판단하므로 똑같은 그림이 나오지는 않습니다. 쿠버네티스 요청은 네 번 해 보니 21초에서 24초가 걸렸습니다. 다른 AI를 쓰거나 추론 강도를 높이면 걸리는 시간도 달라집니다.

내용이 많으면 AI가 세부 내용을 카드로 접어 두기도 합니다. 카드는 +를 누르면 펼쳐집니다. 처음부터 다 보고 싶다면 요청 끝에 "접지 말고 모두 보여 줘"라고 덧붙이세요.

다른 녹화는 [첫 페이지](./)에 있습니다.
