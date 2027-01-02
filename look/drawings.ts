import type { Command, Doc } from '../packages/core/src/index.ts'

/**
 * Drawings to look at when the layout or the arrows change, next to the example of every template.
 * Each one is a situation that once looked bad. Make them up: never copy a real drawing of a company.
 */

type Box = Omit<Extract<Command, { type: 'add_node' }>, 'type' | 'id' | 'label'>
/** What the AI sends for one request, or what a person does by hand */
type Step = Command[] | { byHand: Command[] }
export interface Drawing {
  template: Doc['meta']['template']
  steps: Step[]
}

const box = (id: string, label: string, more: Box = {}): Command => ({ type: 'add_node', id, label, ...more })
const arrow = (from: string, to: string, label?: string, dashed?: boolean): Command => ({ type: 'connect', from, to, ...(label && { label }), ...(dashed && { dashed }) })
const group = (id: string, label: string, parent?: string): Command => ({ type: 'add_group', id, label, ...(parent && { parent }) })
const at = (col: number, row: number) => ({ cell: { col, row } })

const table = (id: string, label: string, columns: string[]): Command => box(id, label, { columns })

const kitchen: Command[] = [
  box('guest', '손님', { icon: 'user', ...at(0, 1) }),
  box('app', '배달 앱', { icon: 'smartphone', fill: 'blue', ...at(1, 1) }),
  box('cook', '주방', { icon: 'chef-hat', emphasis: true, ...at(2, 1) }),
  box('market', '식자재 가게', { icon: 'truck', fill: 'blue', ...at(0, 2) }),
  arrow('guest', 'app', '주문'),
  arrow('app', 'cook', '주문 전달'),
  arrow('market', 'cook', '납품'),
]
const dishes = ['수프', '샐러드', '파스타', '생선', '케이크'].map((label, i) => box(`dish${i}`, label, { group: 'menu' }))
const riders = ['민지', '준호', '서연', '도윤'].map((label, i) => box(`rider${i}`, label, { group: 'riders', icon: 'bike' }))

export const drawings: Record<string, Drawing> = {
  'a long arrow past other boxes': {
    template: 'free',
    steps: [
      {
        byHand: [
          box('loans', '대출 기록', { x: 0, y: 0 }),
          box('shelf', '서가', { x: 96, y: 148 }),
          box('desk', '안내 데스크', { x: 94, y: 296 }),
          box('copy', '대출 기록 사본', { x: 98, y: 444 }),
          arrow('shelf', 'desk'),
          arrow('desk', 'copy'),
          arrow('loans', 'copy', '복제'),
        ],
      },
    ],
  },
  'a group added to a drawing': { template: 'free', steps: [kitchen, [group('menu', '5가지 메뉴'), ...dishes, arrow('cook', 'menu', '조리')]] },
  'an arrow past the title of a group': {
    template: 'free',
    steps: [
      [...kitchen.slice(0, 3), box('market', '식자재 가게', { fill: 'blue', ...at(3, 1) }), arrow('guest', 'app', '주문'), arrow('app', 'cook', '주문 전달'), arrow('market', 'cook', '납품')],
      [group('menu', '5가지 메뉴'), ...dishes.map((c, i) => ({ ...c, ...at(i % 4, 2 + Math.floor(i / 4)) }) as Command), arrow('cook', 'menu')],
      [group('riders', '배달 기사'), ...riders.map((c, i) => ({ ...c, ...at(-1, i) }) as Command), arrow('app', 'riders', '배달 요청')],
    ],
  },
  'a group added after a box was moved by hand': {
    template: 'free',
    steps: [kitchen, { byHand: [{ type: 'update_node', id: 'market', x: 40, y: 330 }] }, [group('menu', '5가지 메뉴'), ...dishes, arrow('cook', 'menu', '조리')]],
  },
  'groups next to each other': {
    template: 'free',
    steps: [
      [
        ...(['책 고르기', '빌리기', '돌려주기'] as const).flatMap((label, g) => [
          group(`g${g}`, label),
          ...[
            ['검색', '서가 찾기'],
            ['회원증 확인', '대출 기록', '반납일 안내'],
            ['반납함', '상태 확인'],
          ][g]!.map((name, i) => box(`b${g}${i}`, name, { group: `g${g}`, ...at(g, i) })),
        ]),
        arrow('b00', 'b01'),
        arrow('b01', 'b10'),
        arrow('b10', 'b11'),
        arrow('b11', 'b12'),
        arrow('b12', 'b20', '2주 뒤'),
        arrow('b20', 'b21'),
        arrow('b21', 'b00', '다시 서가로', true),
      ],
    ],
  },
  'two zones in a cloud': {
    template: 'cloud',
    steps: [
      [
        group('region', 'Region'),
        group('vpc', 'VPC', 'region'),
        ...['A', 'B'].flatMap((z) => [group(`az${z}`, `Zone ${z}`, 'vpc'), group(`pub${z}`, 'Public subnet', `az${z}`), group(`pri${z}`, 'Private subnet', `az${z}`)]),
        box('user', 'User', { icon: 'user' }),
        box('lb', 'Load balancer', { group: 'vpc', scale: 'wide' }),
        ...['A', 'B'].flatMap((z) => [
          box(`nat${z}`, 'NAT', { group: `pub${z}` }),
          box(`api${z}`, 'API', { group: `pri${z}`, emphasis: z === 'A' }),
          box(`db${z}`, z === 'A' ? 'Database' : 'Replica', { group: `pri${z}`, icon: 'postgresql', fill: 'green' }),
        ]),
        box('pay', 'Payment service', { icon: 'stripe', fill: 'blue' }),
        arrow('user', 'lb'),
        arrow('lb', 'azA'),
        arrow('lb', 'azB'),
        arrow('apiA', 'dbA'),
        arrow('apiB', 'dbB'),
        arrow('dbA', 'dbB', 'copy', true),
        arrow('apiA', 'natA'),
        arrow('natA', 'pay', 'charge'),
      ],
    ],
  },
  'two branches of a library': {
    template: 'cloud',
    steps: [
      [
        box('reader', 'Reader app'),
        box('staff', 'Librarian app'),
        group('city', 'City library'),
        box('gate', 'Nearest branch', { group: 'city', emphasis: true }),
        ...['north', 'south'].map((id) => ({ ...group(id, `${id === 'north' ? 'North' : 'South'} branch`, 'city'), note: 'Open day and night', line: 'dashed' }) as Command),
        group('hall', 'Reading hall', 'north'),
        box('door', 'Front door', { group: 'hall' }),
        ...['A', 'B', 'C', 'D'].flatMap((r) => [
          { ...group(`room${r}`, `Room ${r}`, 'hall'), line: 'dashed' } as Command,
          box(`desk${r}`, 'Loans', { group: `room${r}` }),
          box(`list${r}`, 'Shelf list', { group: `room${r}`, fill: 'green' }),
          arrow('door', `desk${r}`),
          arrow(`desk${r}`, `list${r}`),
        ]),
        box('south-door', 'Front door', { group: 'south' }),
        box('south-loans', 'Loans', { group: 'south' }),
        box('south-shelf', 'Shelf cache', { group: 'south', fill: 'green' }),
        ...['north', 'south'].flatMap((b) => [
          box(`${b}-members`, 'Members', { group: b, fill: 'green' }),
          box(`${b}-events`, 'Events', { group: b, fill: 'green' }),
          box(`${b}-fees`, 'Late fees', { group: b }),
          box(`${b}-history`, 'History', { group: b, fill: 'green' }),
        ]),
        arrow('reader', 'gate'),
        arrow('staff', 'gate'),
        arrow('gate', 'door'),
        arrow('gate', 'south-door'),
        arrow('hall', 'north-members'),
        arrow('hall', 'north-events'),
        arrow('south-door', 'south-loans'),
        ...['shelf', 'members', 'events', 'history'].map((b) => arrow('south-loans', `south-${b}`)),
        ...['north', 'south'].flatMap((b) => [arrow(`${b}-events`, `${b}-fees`), arrow(`${b}-fees`, `${b}-history`)]),
        ...['members', 'history'].map((b) => ({ ...arrow(`north-${b}`, `south-${b}`, 'copy'), heads: 'both' }) as Command),
      ],
    ],
  },
  'many arrows between services': {
    template: 'web-service',
    steps: [
      [
        box('web', 'Web', { zone: 'client', icon: 'react' }),
        box('ios', 'iOS app', { zone: 'client', icon: 'apple' }),
        box('gate', 'Gateway', { zone: 'edge', emphasis: true }),
        ...['Orders', 'Search', 'Reviews', 'Mail'].map((l) => box(l, l, { zone: 'service' })),
        box('pg', 'PostgreSQL', { zone: 'data', icon: 'postgresql', fill: 'green' }),
        box('redis', 'Redis', { zone: 'data', icon: 'redis', fill: 'green' }),
        box('kafka', 'Kafka', { zone: 'data', icon: 'kafka', fill: 'green' }),
        arrow('web', 'gate'),
        arrow('ios', 'gate'),
        ...['Orders', 'Search', 'Reviews'].map((l) => arrow('gate', l)),
        arrow('Orders', 'pg', 'save'),
        arrow('Reviews', 'pg'),
        arrow('Search', 'redis', 'look up'),
        arrow('Orders', 'kafka', 'order placed', true),
        arrow('kafka', 'Mail', undefined, true),
      ],
    ],
  },
  'a tidied canvas with a Venn diagram': {
    template: 'free',
    steps: [
      [
        { type: 'add_section', id: 'drinks', label: '차와 커피', template: 'venn' },
        ...['차', '커피'].map((label): Command => ({ type: 'add_set', id: label, label, group: 'drinks' })),
        ...(
          [
            ['잎', ['차']],
            ['다양한 색', ['차']],
            ['원두', ['커피']],
            ['에스프레소', ['커피']],
            ['뜨거운 물', ['차', '커피']],
            ['카페인', ['차', '커피']],
          ] as const
        ).map(([label, sets]) => box(label, label, { in: [...sets], group: 'drinks' })),
        { type: 'add_section', id: 'brew', label: '커피 내리기', template: 'free' },
        ...['원두 갈기', '물 붓기', '기다리기'].map((label, i) => box(`brew${i}`, label, { group: 'brew', ...at(i, 0) })),
        arrow('brew0', 'brew1'),
        arrow('brew1', 'brew2'),
      ],
      { byHand: [{ type: 'remove', id: 'drinks', contents: 'keep' }, { type: 'tidy' }] },
    ],
  },
  'a flow with choices': {
    template: 'flowchart',
    steps: [
      [
        box('open', '도서관 방문', { shape: 'pill' }),
        box('find', '책 검색'),
        box('free', '대출 가능?', { shape: 'diamond' }),
        box('wait', '예약 신청', { note: '반납되면 알림' }),
        box('card', '회원증 있음?', { shape: 'diamond' }),
        box('make', '회원증 만들기'),
        box('lend', '대출 처리', { emphasis: true }),
        box('end', '집으로', { shape: 'pill' }),
        arrow('open', 'find'),
        arrow('find', 'free'),
        arrow('free', 'card', '예'),
        arrow('free', 'wait', '아니요'),
        arrow('wait', 'find', '반납 후'),
        arrow('card', 'lend', '예'),
        arrow('card', 'make', '아니요'),
        arrow('make', 'lend'),
        arrow('lend', 'end'),
      ],
    ],
  },
  'tables of a database': {
    template: 'erd',
    steps: [
      [
        table('member', '회원', ['id', 'name', 'email']),
        table('book', '책', ['id', 'title', 'author_id']),
        table('author', '저자', ['id', 'name']),
        table('loan', '대출', ['id', 'member_id', 'book_id', 'due_on']),
        table('review', '서평', ['id', 'member_id', 'book_id', 'stars']),
        arrow('member', 'loan', '1:N'),
        arrow('book', 'loan', '1:N'),
        arrow('author', 'book', '1:N'),
        arrow('member', 'review', '1:N'),
        arrow('book', 'review', '1:N'),
      ],
    ],
  },
  'messages in order': {
    template: 'sequence',
    steps: [
      [
        box('guest', '손님', { icon: 'user' }),
        box('app', '앱'),
        box('server', '서버', { emphasis: true }),
        box('pay', '결제 서비스', { icon: 'stripe' }),
        arrow('guest', 'app', '주문하기'),
        arrow('app', 'server', '주문 만들기'),
        arrow('server', 'pay', '결제 요청'),
        arrow('pay', 'server', '승인', true),
        arrow('server', 'server', '주문 저장'),
        arrow('server', 'app', '주문 번호', true),
        arrow('app', 'guest', '완료 화면', true),
      ],
    ],
  },
  'a pipeline': {
    template: 'event-pipeline',
    steps: [
      [
        box('shop', 'Shop', { zone: 'source' }),
        box('sensor', 'Sensors', { zone: 'source' }),
        box('kafka', 'Kafka', { zone: 'broker', icon: 'kafka', emphasis: true }),
        box('clean', 'Clean up', { zone: 'process' }),
        box('alert', 'Find outliers', { zone: 'process' }),
        box('lake', 'Data lake', { zone: 'store', fill: 'green' }),
        box('ware', 'Warehouse', { zone: 'store', fill: 'green' }),
        box('board', 'Dashboard', { zone: 'consume' }),
        box('page', 'On-call phone', { zone: 'consume' }),
        arrow('shop', 'kafka', 'orders'),
        arrow('sensor', 'kafka', 'readings'),
        arrow('kafka', 'clean'),
        arrow('kafka', 'alert'),
        arrow('clean', 'lake', 'raw'),
        arrow('clean', 'ware', 'daily'),
        arrow('ware', 'board'),
        arrow('alert', 'page', 'wake up'),
      ],
    ],
  },
  'people and what they do': {
    template: 'workflow',
    steps: [
      [
        box('writer', '글쓴이', { zone: 'actor', icon: 'user' }),
        box('editor', '편집자', { zone: 'actor', icon: 'user' }),
        box('draft', '초안 쓰기', { zone: 'process' }),
        box('check', '검토', { zone: 'process', emphasis: true }),
        box('fix', '고치기', { zone: 'process' }),
        box('print', '인쇄', { zone: 'process' }),
        box('book', '책', { zone: 'output', icon: 'book' }),
        arrow('writer', 'draft'),
        arrow('draft', 'check', '보내기'),
        arrow('editor', 'check'),
        arrow('check', 'fix', '고칠 점'),
        arrow('fix', 'check', '다시 보내기'),
        arrow('check', 'print', '통과'),
        arrow('print', 'book'),
      ],
    ],
  },
}
