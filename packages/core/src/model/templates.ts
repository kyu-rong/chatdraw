import type { Localized } from './locale.ts'

/** A small example for the preview on the picker. A scene is a picture of people and the name of each person in it. */
interface Sample {
  groups?: [id: string, parent?: string][]
  nodes: [id: string, where?: string, shape?: 'pill' | 'diamond', scene?: [icon: string, ...people: string[]]][]
  links: [from: string, to: string][]
}

export interface Zone {
  id: string
  title: Localized
  /** How the AI decides which zone an element belongs in */
  hint: string
}

/**
 * A template is not a finished diagram but a set of rules about what goes roughly where.
 * columns: zones run from left to right. lanes: zones are stacked from top to bottom and the flow runs to the right.
 * layers: splits nodes into layers along the connections and nests the groups declared by the AI (region, VPC and so on).
 * sets: overlaps circles and puts each item where the circles it belongs to overlap.
 * sequence: lines up participants horizontally and stacks messages downward in the order they happen.
 * free: has no zones, and the engine tidies the rough cells given by the AI.
 */
export interface Template {
  id: string
  title: Localized
  /** The description on the picker, and the example sentence in the chat input */
  about: Localized
  example: Localized
  /** How the AI chooses a template */
  useFor: string
  flow: 'columns' | 'lanes' | 'layers' | 'sets' | 'sequence' | 'free'
  /** Always flows downward, whatever the screen size. */
  down?: true
  zones: Zone[]
  sample: Sample
}

export const templates: Record<string, Template> = {
  cloud: {
    id: 'cloud',
    title: { en: 'Cloud', ko: '클라우드 구조', zh: '云架构' },
    about: { en: 'Regions and networks as nested boundaries', ko: '리전과 네트워크를 경계로 묶어서', zh: '用嵌套边界表示区域和网络' },
    example: { en: 'Draw an AWS setup with a VPC, ECS and RDS', ko: 'VPC 안에 ECS와 RDS가 있는 AWS 구조를 그려줘', zh: '画一个 VPC 中包含 ECS 和 RDS 的 AWS 架构' },
    useFor: 'Cloud or network infrastructure (AWS, GCP, Kubernetes) where boundaries such as region, VPC or cluster matter. Declare boundaries with add_group',
    flow: 'layers',
    zones: [],
    sample: {
      groups: [['cloud'], ['net', 'cloud']],
      nodes: [['user'], ['lb', 'cloud'], ['app', 'net'], ['db', 'net']],
      links: [
        ['user', 'lb'],
        ['lb', 'app'],
        ['app', 'db'],
      ],
    },
  },
  'web-service': {
    id: 'web-service',
    title: { en: 'Service', ko: '서비스 구조', zh: '服务架构' },
    about: { en: 'From client to data', ko: '화면부터 데이터까지', zh: '从客户端到数据' },
    example: { en: 'Draw an online store with login and payment', ko: '로그인과 결제가 있는 쇼핑몰을 그려줘', zh: '画一个带登录和支付的网店架构' },
    useFor: 'Client, gateway, services and databases of a web or mobile product',
    flow: 'columns',
    zones: [
      { id: 'client', title: { en: 'Client', ko: '클라이언트', zh: '客户端' }, hint: 'browsers, mobile apps, end users' },
      { id: 'edge', title: { en: 'Edge', ko: '진입', zh: '接入层' }, hint: 'CDN, load balancer, API gateway, auth proxy' },
      { id: 'service', title: { en: 'Services', ko: '서비스', zh: '服务' }, hint: 'application servers, workers, functions' },
      { id: 'data', title: { en: 'Data', ko: '데이터', zh: '数据' }, hint: 'databases, caches, queues, object storage' },
      { id: 'external', title: { en: 'External', ko: '외부', zh: '外部服务' }, hint: 'third-party APIs and SaaS' },
    ],
    sample: {
      nodes: [
        ['web', 'client'],
        ['app', 'client'],
        ['api', 'service'],
        ['job', 'service'],
        ['db', 'data'],
      ],
      links: [
        ['web', 'api'],
        ['app', 'api'],
        ['api', 'db'],
        ['job', 'db'],
      ],
    },
  },
  'event-pipeline': {
    id: 'event-pipeline',
    title: { en: 'Data flow', ko: '데이터 흐름', zh: '数据流' },
    about: { en: 'From source to dashboard', ko: '발생부터 활용까지', zh: '从数据来源到看板' },
    example: { en: 'Draw how click logs reach the dashboard', ko: '클릭 로그가 대시보드에 닿는 과정을 그려줘', zh: '画出点击日志如何到达数据看板' },
    useFor: 'Event streaming, ETL and analytics data flows',
    flow: 'columns',
    zones: [
      { id: 'source', title: { en: 'Sources', ko: '발생', zh: '来源' }, hint: 'producers of events or raw data' },
      { id: 'broker', title: { en: 'Ingest', ko: '수집', zh: '采集' }, hint: 'brokers, streams, ingestion endpoints' },
      { id: 'process', title: { en: 'Process', ko: '처리', zh: '处理' }, hint: 'consumers, stream or batch processors' },
      { id: 'store', title: { en: 'Store', ko: '저장', zh: '存储' }, hint: 'warehouses, lakes, databases' },
      { id: 'consume', title: { en: 'Consume', ko: '활용', zh: '应用' }, hint: 'dashboards, alerts, downstream apps' },
    ],
    sample: {
      nodes: [
        ['a', 'source'],
        ['b', 'source'],
        ['q', 'broker'],
        ['p', 'process'],
        ['s', 'store'],
      ],
      links: [
        ['a', 'q'],
        ['b', 'q'],
        ['q', 'p'],
        ['p', 's'],
      ],
    },
  },
  workflow: {
    id: 'workflow',
    title: { en: 'Workflow', ko: '업무 흐름', zh: '业务流程' },
    about: { en: 'Who does what, and the result', ko: '누가, 무엇을, 그 결과는', zh: '谁做什么，产出什么' },
    example: { en: 'Draw how a refund is approved', ko: '환불이 승인되는 과정을 그려줘', zh: '画出退款的审批流程' },
    useFor: 'Who does what, in which order, and what comes out of it. Use when roles or deliverables matter',
    flow: 'lanes',
    zones: [
      { id: 'actor', title: { en: 'Actors', ko: '주체', zh: '参与者' }, hint: 'people, teams or agents that start or decide something' },
      { id: 'process', title: { en: 'Process', ko: '과정', zh: '流程' }, hint: 'steps and decisions, in order' },
      { id: 'output', title: { en: 'Outputs', ko: '결과물', zh: '产出' }, hint: 'objects and artifacts that are used or produced' },
    ],
    sample: {
      nodes: [
        ['who', 'actor'],
        ['ask', 'process'],
        ['check', 'process'],
        ['done', 'output'],
      ],
      links: [
        ['who', 'ask'],
        ['ask', 'check'],
        ['check', 'done'],
      ],
    },
  },
  flowchart: {
    id: 'flowchart',
    title: { en: 'Flowchart', ko: '플로우 차트', zh: '流程图' },
    about: { en: 'Steps and yes/no decisions', ko: '단계와 갈림길을 순서대로', zh: '步骤与是非判断' },
    example: { en: 'Draw a flowchart of logging in with a password reset', ko: '비밀번호 찾기가 있는 로그인 과정을 플로우 차트로 그려줘', zh: '用流程图画出包含找回密码的登录过程' },
    useFor:
      'Step-by-step logic with decisions and branches: algorithms, user flows, troubleshooting. Shapes: "pill" for the start and each end, "diamond" for a decision phrased as a short question, a plain box for a step. Label every arrow that leaves a decision (Yes/No in the user\'s language). Usually no icons and no groups',
    flow: 'layers',
    down: true,
    zones: [],
    sample: {
      nodes: [['start', undefined, 'pill'], ['ask', undefined, 'diamond'], ['yes'], ['no']],
      links: [
        ['start', 'ask'],
        ['ask', 'yes'],
        ['ask', 'no'],
      ],
    },
  },
  sequence: {
    id: 'sequence',
    title: { en: 'Sequence', ko: '시퀀스 다이어그램', zh: '时序图' },
    about: { en: 'Who calls whom, in order', ko: '누가 누구를 부르는지 순서대로', zh: '按顺序展示谁调用谁' },
    example: { en: 'Draw the sequence of a card payment', ko: '카드 결제가 승인되는 과정을 시퀀스 다이어그램으로 그려줘', zh: '用时序图画出银行卡支付的过程' },
    useFor:
      'Messages between participants in time order: API calls, login handshakes, payments. add_node for each participant from left to right (3 to 6), then connect for every message in the order it happens. Every message has a label of 1-5 words. A reply is dashed: true. A participant can message itself (from and to are the same)',
    flow: 'sequence',
    zones: [],
    sample: {
      nodes: [['a'], ['b'], ['c']],
      links: [
        ['a', 'b'],
        ['b', 'c'],
        ['c', 'b'],
        ['b', 'a'],
      ],
    },
  },
  storyboard: {
    id: 'storyboard',
    title: { en: 'Storyboard', ko: '스토리보드', zh: '故事板' },
    about: { en: 'People and what they do, scene by scene', ko: '사람들의 일을 장면으로', zh: '用一幕幕画面展示人物在做什么' },
    example: { en: 'Draw a customer ordering coffee at a cafe', ko: '카페에서 커피를 주문하고 받는 과정을 그려줘', zh: '画出在咖啡馆点咖啡的过程' },
    useFor:
      'What people do, one scene after another: a customer journey, a service from order to delivery, onboarding, a day at work. Every box is a scene with a "people:" picture, 3 to 8 scenes. Give each a cell {col,row} in the order things happen, up to 4 in a row, and connect each scene to the next. label says what happens in 1-4 words, and note names who does it. No groups',
    flow: 'free',
    zones: [],
    sample: {
      nodes: [
        ['a', undefined, undefined, ['people:pay-0-0', 'buyer', 'seller']],
        ['b', undefined, undefined, ['people:unbox-0', 'buyer']],
      ],
      links: [['a', 'b']],
    },
  },
  erd: {
    id: 'erd',
    title: { en: 'Database', ko: 'DB 설계', zh: '数据库设计' },
    about: { en: 'Tables, columns and relations', ko: '테이블과 컬럼, 그 사이의 관계', zh: '表、列以及它们的关系' },
    example: { en: 'Design the database of an online store', ko: '쇼핑몰의 DB를 설계해줘', zh: '设计一个网店的数据库' },
    useFor:
      'Database design: tables, columns and foreign keys (ERD, schema, SQL DDL). add_node for each table with "columns": the primary key first, then the rest in order. label is the table name in snake_case English and note is what it holds in the user\'s language. For every foreign key, connect the referenced table to the table that holds the key, with relation; no label. Split a many-to-many into a join table. A table that refers to itself is connected to itself. No icons',
    flow: 'layers',
    zones: [],
    sample: {
      nodes: [['a'], ['b'], ['c']],
      links: [
        ['a', 'b'],
        ['b', 'c'],
      ],
    },
  },
  venn: {
    id: 'venn',
    title: { en: 'Venn diagram', ko: '벤 다이어그램', zh: '维恩图' },
    about: { en: 'What overlaps and what does not', ko: '겹치는 것과 다른 것을 한눈에', zh: '一眼看出异同' },
    example: { en: 'Compare product managers and designers in a Venn diagram', ko: '기획자와 디자이너가 하는 일을 벤 다이어그램으로 비교해줘', zh: '用维恩图比较产品经理和设计师的工作' },
    useFor:
      'What 2 or 3 things share and how they differ, or set operations such as SQL joins. First add_set for each circle, then add_node for each item with "in" listing every circle it belongs to. Items are plain text of 1-4 words, 1-4 per area: no notes, icons or arrows. "emphasis" on an item shades its whole area: use it on every area that is the answer (LEFT JOIN: left-only and shared), and on none when just comparing. To show several cases, draw one figure per case side by side: add_group with a title and a note for each, then its own circles (unique ids) with that group',
    flow: 'sets',
    zones: [],
    sample: { groups: [['a'], ['b'], ['c']], nodes: [], links: [] },
  },
  free: {
    id: 'free',
    title: { en: 'Free layout', ko: '자유 배치', zh: '自由布局' },
    about: { en: 'No fixed frame', ko: '정해진 틀 없이', zh: '没有固定框架' },
    example: { en: 'Draw how these modules depend on each other', ko: '모듈 사이의 의존 관계를 그려줘', zh: '画出这些模块之间的依赖关系' },
    useFor: 'Simple figures of up to 6 boxes on any subject, and anything the other templates do not fit. Give each node a rough cell {col,row}',
    flow: 'free',
    zones: [],
    sample: {
      nodes: [['a'], ['b'], ['c'], ['d']],
      links: [
        ['a', 'b'],
        ['a', 'c'],
        ['c', 'd'],
      ],
    },
  },
}

export const templateOf = (id: string): Template => templates[id] ?? templates['free']!
