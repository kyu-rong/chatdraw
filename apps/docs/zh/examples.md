# 示例

本页的每张图都是在空白画布上用一次请求画出来的。由 Claude Opus 5.6 于 2026-12-28 以“中”思考强度绘制，没有手动移动过任何方框。请求使用的是英文。点击图片可查看大图。

| 图表 | 用时 | 方框 | 箭头 |
|---|---|---|---|
| Kubernetes 平台 | 22.0 秒 | 29 | 35 |
| 网约车应用 | 21.2 秒 | 16 | 21 |
| 视频流媒体 | 17.2 秒 | 22 | 25 |
| 银行卡欺诈检测 | 15.4 秒 | 12 | 15 |

## Kubernetes 平台

> Draw a production Kubernetes platform on AWS: GitOps, service mesh, autoscaling, secrets, observability and disaster recovery across two regions. Show every box, fold nothing.

<video src="/examples/kubernetes.mp4" poster="/examples/kubernetes.jpg" aria-label="22 秒画出 Kubernetes 平台的录像" controls muted playsinline preload="none" width="1920" height="1080"></video>

录像为实际速度，只额外加上了秒表，并让完成的画面多停留了一会儿。

## 网约车应用

> Design the backend of a ride-hailing app like Uber: live driver locations, matching, surge pricing, trips, payments and fraud checks, all built on Kafka.

<video src="/examples/uber.mp4" poster="/examples/uber.jpg" aria-label="21 秒画出网约车后端的录像" controls muted playsinline preload="none" width="1920" height="1080"></video>

第一个方框出现之前的等待以 5 倍速播放，秒表显示的是实际时间。

## 视频流媒体

> Design a video streaming service like Netflix on AWS for 200 million viewers: upload, transcoding, CDN, playback, recommendations and region failover. Show every box, fold nothing.

[![带有备用区域的 AWS 视频流媒体架构](/examples/netflix.svg)](/examples/netflix.svg){target="_blank"}

某个区域发生故障时由备用区域接管，观看记录用于推荐。

## 银行卡欺诈检测

> Design real-time card fraud detection for a bank as a streaming pipeline: Kafka, Flink, a feature store, ML scoring in under 100 ms, case review, and retraining from analyst feedback. Show every box, fold nothing.

[![从支付到重新训练的银行卡欺诈检测架构](/examples/fraud.svg)](/examples/fraud.svg){target="_blank"}

分析师的判断会再次用于训练模型。

## 自己试一试

复制一条请求，发送到 AI 面板即可，也可以改用中文。AI 每次都会重新判断，所以画出来的图不会完全相同。Kubernetes 的请求试了四次，用时在 21 到 24 秒之间。换用其他 AI 或提高思考强度，用时也会不同。

内容较多时，AI 可能会把细节折叠成卡片，点击 + 即可展开。如果想一开始就看到全部内容，请在请求末尾加上“不要折叠，全部显示”。

更多录像请看[首页](./)。
