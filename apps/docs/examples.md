# Examples

Each drawing on this page came from one request on an empty canvas. Claude Opus 5.6 drew them with medium reasoning on 2026-12-28, and no box was moved by hand. Click a drawing to see it at full size.

| Drawing | Time | Boxes | Arrows |
|---|---|---|---|
| Kubernetes platform | 22.0 s | 29 | 35 |
| Ride-hailing app | 21.2 s | 16 | 21 |
| Video streaming | 17.2 s | 22 | 25 |
| Card fraud detection | 15.4 s | 12 | 15 |

## Kubernetes platform

> Draw a production Kubernetes platform on AWS: GitOps, service mesh, autoscaling, secrets, observability and disaster recovery across two regions. Show every box, fold nothing.

<video src="/examples/kubernetes.mp4" poster="/examples/kubernetes.jpg" aria-label="Recording of a Kubernetes platform being drawn in 22 seconds" controls muted playsinline preload="none" width="1920" height="1080"></video>

This recording runs in real time. Only the stopwatch was added, and the finished drawing is held a little longer.

## Ride-hailing app

> Design the backend of a ride-hailing app like Uber: live driver locations, matching, surge pricing, trips, payments and fraud checks, all built on Kafka.

<video src="/examples/uber.mp4" poster="/examples/uber.jpg" aria-label="Recording of a ride-hailing backend being drawn in 21 seconds" controls muted playsinline preload="none" width="1920" height="1080"></video>

The wait before the first box is played 5 times faster. The stopwatch shows the real time.

## Video streaming

> Design a video streaming service like Netflix on AWS for 200 million viewers: upload, transcoding, CDN, playback, recommendations and region failover. Show every box, fold nothing.

[![Video streaming on AWS with a failover region](/examples/netflix.svg)](/examples/netflix.svg){target="_blank"}

A failover region stands by, and what people watch feeds the recommendations.

## Card fraud detection

> Design real-time card fraud detection for a bank as a streaming pipeline: Kafka, Flink, a feature store, ML scoring in under 100 ms, case review, and retraining from analyst feedback. Show every box, fold nothing.

[![Card fraud detection from payment to retraining](/examples/fraud.svg)](/examples/fraud.svg){target="_blank"}

What the analysts decide goes back into training the model.

## Try them yourself

Copy a request and send it in the AI panel. Your drawing will not be the same, because the AI decides again each time. The Kubernetes request took between 21 and 24 seconds in four tries. Another AI, or a higher reasoning level, takes a different amount of time.

For a big subject the AI may fold details into cards that open with +. To see everything at once, end your request with "Show every box, fold nothing."

There are more recordings on the [first page](./).
