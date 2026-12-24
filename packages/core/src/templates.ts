export interface Zone {
  id: string
  title: string
  /** AI가 요소를 어느 영역에 넣을지 판단하는 기준 */
  hint: string
}

/**
 * 템플릿은 완성된 그림이 아니라 "무엇을 어디쯤 두는가"에 대한 규칙이다.
 * columns: 영역이 왼쪽에서 오른쪽으로 놓인다. lanes: 영역이 위에서 아래로 놓이고 흐름이 오른쪽으로 간다.
 * free: 영역이 없고 AI가 준 대략적인 칸(cell)을 엔진이 정돈한다.
 */
export interface Template {
  id: string
  title: string
  useFor: string
  flow: 'columns' | 'lanes' | 'free'
  zones: Zone[]
}

export const templates: Record<string, Template> = {
  'web-service': {
    id: 'web-service',
    title: '웹 서비스 아키텍처',
    useFor: 'Client, gateway, services and databases of a web or mobile product',
    flow: 'columns',
    zones: [
      { id: 'client', title: '클라이언트', hint: 'browsers, mobile apps, end users' },
      { id: 'edge', title: '진입', hint: 'CDN, load balancer, API gateway, auth proxy' },
      { id: 'service', title: '서비스', hint: 'application servers, workers, functions' },
      { id: 'data', title: '데이터', hint: 'databases, caches, queues, object storage' },
      { id: 'external', title: '외부', hint: 'third-party APIs and SaaS' },
    ],
  },
  'event-pipeline': {
    id: 'event-pipeline',
    title: '이벤트 파이프라인',
    useFor: 'Event streaming, ETL and analytics data flows',
    flow: 'columns',
    zones: [
      { id: 'source', title: '발생', hint: 'producers of events or raw data' },
      { id: 'broker', title: '수집', hint: 'brokers, streams, ingestion endpoints' },
      { id: 'process', title: '처리', hint: 'consumers, stream or batch processors' },
      { id: 'store', title: '저장', hint: 'warehouses, lakes, databases' },
      { id: 'consume', title: '활용', hint: 'dashboards, alerts, downstream apps' },
    ],
  },
  workflow: {
    id: 'workflow',
    title: '워크플로우',
    useFor: 'Who does what, in which order, and what comes out of it',
    flow: 'lanes',
    zones: [
      { id: 'actor', title: '주체', hint: 'people, teams or agents that start or decide something' },
      { id: 'process', title: '과정', hint: 'steps and decisions, in order' },
      { id: 'output', title: '결과물', hint: 'objects and artifacts that are used or produced' },
    ],
  },
  free: {
    id: 'free',
    title: '자유 배치',
    useFor: 'Anything the other templates do not fit. Give each node a rough cell {col,row}',
    flow: 'free',
    zones: [],
  },
}

export const templateOf = (id: string): Template => templates[id] ?? templates['free']!
