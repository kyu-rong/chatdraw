import { type Scene, scene } from '../scene.ts'
import type { Actor } from '../body/person.ts'
import type { Pose } from '../body/pose.ts'
import { clothes, colors, hairColors, palette, skins } from '@chatdraw/colors'
import { prop as p } from '../props.ts'
import { w, f, st, HANG, step, seat, chair, ring, g, bubble } from './kit.ts'
import { bar, line } from '../pen.ts'
const F: Omit<Pose, 'arms'> = { legs: false, hip: [0, 150] },
  REST: Pose['arms'] = [
    { hand: [-8, 142], elbow: [-27, 121] },
    { hand: [8, 142], elbow: [27, 121] },
  ]
const steam = (x: number, y: number) => line(`M${x - 5} ${y}q-4 -5 0 -9t0 -8M${x + 5} ${y}q-4 -5 0 -9t0 -8`, { w: 2.2 })
const box = (x: number, y: number, W: number, H: number, c = palette.yellow[100]) => line(`M${x - W / 2} ${y - H / 2}h${W}v${H}h${-W}z`, f(c)) + line(`M${x - 6} ${y - H / 2}v11h12v-11`)
const star = (x: number, y: number, r = 7, fill = colors.gold) => {
  let d = ''
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5,
      k = i % 2 ? r * 0.45 : r
    d += (i ? 'L' : 'M') + (x + Math.cos(a) * k).toFixed(1) + ' ' + (y + Math.sin(a) * k).toFixed(1)
  }
  return line(d + 'Z', { fill, w: 2 })
}
/** People behind a table, seen from the front: bodies, the table, what lies on it, then the arms on top. */
const table = (half: number, people: [Actor, Pose][], on = '', front = '') =>
  people.map(([who, pose]) => who.body({ ...F, ...pose })).join('') + p.table(half) + on + people.map(([who, pose]) => who.arms({ ...F, ...pose })).join('') + front
const tiny = (x: number, y: number, c: string) =>
  `<circle cx="${x}" cy="${y - 3}" r="4.500" fill="${c}" stroke="${colors.outline}" stroke-width="2"/>` + line(`M${x - 7} ${y + 8}q0 -7 7 -7t7 7`, { w: 2 })
const bag = (x: number, y: number) =>
  line(`M${x - 7} ${y}v-6q0 -3 3 -3h8q3 0 3 3v6`, { w: 3 }) +
  line(`M${x - 14} ${y}h28q3 0 3 3v19q0 3 -3 3h-28q-3 0 -3 -3v-19q0 -3 3 -3z`, f(palette.brown[300])) +
  line(`M${x - 17} ${y + 10}Q${x} ${y + 16} ${x + 17} ${y + 10}`, { w: 2.4 }) +
  line(`M${x - 3} ${y + 9}h6v7h-6z`, { fill: palette.yellow[100], w: 2 })
export const scenes: Scene[] = [
  // Work
  scene({
    name: 'whiteboard',
    ko: '화이트보드에 그리며 의논한다',
    en: 'Discussing at a whiteboard',
    zh: '在白板前讨论',
    people: ['speaker', 'listener'],
    looks: { listener: { top: 'jacket', shirt: clothes.coral, bottom: 'pants', pants: clothes.navy } },
    box: [-90, 0, 232, 222],
    draw: ({ speaker, listener }) =>
      bar(68, 112, 56, 210, 6, colors.metal) +
      bar(116, 112, 128, 210, 6, colors.metal) +
      line('M46 22h92v92h-92z', f(colors.metal)) +
      line('M52 28h80v80h-80z', { fill: colors.paper, w: 2.2 }) +
      line('M64 46h20v14h-20zM100 78h20v14h-20zM84 53h26v25', { w: 2.4, stroke: palette.blue[600] }) +
      line('M58 114h68v6h-68z', f(colors.metal)) +
      line('M70 112h10', { w: 4, stroke: palette.red[300] }) +
      line('M88 112h10', { w: 4, stroke: palette.blue[600] }) +
      speaker({ ...st, at: 8, arms: [{ hand: [41, 78], elbowNear: [20, 104], shape: 'grip', angle: -45 }, 'rest'], face: 'talk', held: p.pen(33, 86, 56, 62, palette.blue[600]) }) +
      listener({ ...st, at: -52, arms: [{ hand: [14, 71], elbow: [24, 100] }, HANG], face: 'doubt' }),
  }),
  scene({
    name: 'pair',
    ko: '한 화면을 같이 본다',
    en: 'Sharing one screen',
    zh: '一起看屏幕',
    people: ['speaker', 'listener'],
    box: [-108, 0, 216, 222],
    draw: ({ speaker, listener }) =>
      table(
        98,
        [
          [
            speaker,
            {
              at: -46,
              arms: [
                { hand: [-12, 143], elbow: [-28, 122] },
                { hand: [36, 137], elbow: [33, 116] },
              ],
              look: 6,
              up: 6,
              nod: [2, 2],
              face: 'talk',
            },
          ],
          [
            listener,
            {
              at: 46,
              arms: [
                { hand: [-12, 142], elbow: [-28, 122] },
                { hand: [12, 142], elbow: [28, 122] },
              ],
              look: -6,
              up: 6,
              nod: [-2, 2],
              face: 'smile',
            },
          ],
        ],
        '',
        line('M-20 150l4 -30h32l4 30z', w) + ring(0, 136, 2.5),
      ),
  }),
  scene({
    name: 'video',
    ko: '화상 회의를 한다',
    en: 'On a video call',
    zh: '视频会议',
    box: [-60, 10, 190, 212],
    draw: ({ person }) =>
      person({
        ...seat,
        arms: [
          { hand: [29, 136], elbowNear: [0, 132] },
          { hand: [38, 136], elbowNear: [4, 132] },
        ],
        face: 'talk',
        behind: p.keys(24, 143) + chair,
      }) +
      p.desk(16, 142, 104) +
      p.keys(22, 142, 32) +
      person.arms({
        ...seat,
        arms: [
          { hand: [29, 136], elbowNear: [0, 132] },
          { hand: [38, 136], elbowNear: [4, 132] },
        ],
      }) +
      p.screen(56, line('M85 84v44M56 106h58', { w: 2.2 }) + tiny(70, 97, skins.light) + tiny(100, 97, skins.deep) + tiny(70, 119, skins.tan) + tiny(100, 119, skins.pale)),
  }),
  scene({
    name: 'overtime',
    ko: '밤늦게까지 일한다',
    en: 'Working late',
    zh: '加班到深夜',
    box: [-60, 4, 180, 218],
    draw: ({ person }) =>
      line('M42 14h58v52h-58z', f(palette.blue[600])) +
      line('M71 14v52M42 40h58', { w: 2.2 }) +
      `<path d="M92 24a9 9 0 1 0 0 13a7 7 0 1 1 0 -13z" fill="${colors.light}"/>` +
      person({
        ...seat,
        lean: 8,
        arms: [
          { hand: [34, 134], elbowNear: [4, 132] },
          { hand: [40, 133], elbowNear: [8, 132] },
        ],
        nod: [3, 6],
        up: 4,
        face: 'tired',
        behind: chair,
      }) +
      p.desk(16, 142, 92) +
      p.laptop(44, 140) +
      (
        [
          [0, palette.red[600], 28],
          [8, palette.green[500], 24],
          [16, palette.yellow[100], 27],
        ] as const
      )
        .map(([d, c, l]) => line(`M${86 + (28 - l) / 2} ${133 - d}h${l}v8h${0 - l}z`, { fill: c, w: 2.4 }) + line(`M${90 + (28 - l) / 2} ${137 - d}h${l - 8}`, { w: 1.6, stroke: palette.white }))
        .join(''),
  }),
  scene({
    name: 'incident',
    ko: '장애 알림에 깜짝 놀란다',
    en: 'Alarmed by an outage alert',
    zh: '收到故障警报',
    looks: { person: { top: 'turtle', pants: clothes.navy } },
    box: [-60, 10, 190, 212],
    draw: ({ person }) =>
      person({
        ...seat,
        lean: -1,
        arms: [
          { hand: [27, 76], elbow: [22, 108], shape: 'open', angle: -105 },
          { hand: [47, 84], elbow: [40, 113], shoulder: 10, shape: 'open', angle: -72 },
        ],
        face: 'surprise',
        behind: chair,
      }) +
      p.desk(22, 142, 98) +
      p.screen(56, line('M85 92l15 27h-30z', f(colors.danger)) + line('M85 102v7M85 114v.1', { w: 3.4 })) +
      line('M62 72l-4 -8M85 70v-9M108 72l4 -8', { w: 3 }),
  }),
  scene({
    name: 'sign',
    ko: '계약서에 서명한다',
    en: 'Signing a contract',
    zh: '签合同',
    people: ['signer', 'partner'],
    box: [-108, 0, 216, 222],
    draw: ({ signer, partner }) =>
      table(
        96,
        [
          [
            signer,
            {
              at: -44,
              arms: [
                { hand: [-20, 142], elbow: [-29, 121] },
                { hand: [17, 137], elbow: [30, 117] },
              ],
              look: 3,
              up: 4,
              face: 'calm',
            },
          ],
          [partner, { at: 46, arms: REST, look: -4, face: 'smile' }],
        ],
        g(-42, 146, line('M-18 -7h40l3.500 14.500h-47z', w) + line('M-12 -4h22', { w: 1.8, stroke: colors.printedText }) + line('M-4 5q3 -6 5 -1t5 -1t6 0', { w: 2, stroke: palette.blue[600] })),
        p.pen(-34, 150, -20, 127) + signer.hands([{ at: [17, 138], shape: 'grip', angle: -58 }], { at: -44 }),
      ),
  }),
  scene({
    name: 'notes',
    ko: '메모를 벽에 붙인다',
    en: 'Putting up sticky notes',
    zh: '贴便利贴',
    box: [-50, 0, 180, 222],
    draw: ({ person }) =>
      line('M40 14h84v112h-84z', f(colors.wood)) +
      line('M46 20h72v100h-72z', { fill: colors.lightWood, w: 2.2 }) +
      (
        [
          [54, 28, palette.yellow[100]],
          [80, 28, palette.red[100]],
          [98, 54, palette.green[100]],
          [74, 60, palette.blue[100]],
          [56, 88, palette.red[100]],
          [92, 90, palette.yellow[100]],
        ] as const
      )
        .map(([x, y, c]) => line(`M${x} ${y}h15v15h-15z`, { fill: c, w: 2.2 }))
        .join('') +
      person({ ...st, at: 0, arms: [HANG, { hand: [50, 64], elbowNear: [30, 90], shape: 'flat', angle: -50 }], face: 'smile', behind: line('M52 46h16v16h-16z', { fill: palette.blue[100], w: 2.2 }) }),
  }),
  scene({
    name: 'job-interview',
    ko: '면접을 본다',
    en: 'In a job interview',
    zh: '参加面试',
    people: ['candidate', 'interviewer'],
    box: [-136, 20, 272, 202],
    draw: ({ candidate, interviewer }) =>
      candidate({
        ...seat,
        at: -74,
        arms: [
          { hand: [4, 150], elbowNear: [-14, 132] },
          { hand: [13, 152], elbow: [9, 130] },
        ],
        face: 'talk',
        behind: chair,
      }) +
      interviewer({
        ...seat,
        at: 74,
        flip: true,
        arms: [
          { hand: [26, 122], elbowNear: [0, 130] },
          { hand: [30, 128], elbowNear: [4, 132] },
        ],
        up: 2,
        face: 'calm',
        behind: chair,
        held: g(33, 114, line('M-10 -13H10V13H-10Z', w) + line('M-6 -8H0V-1H-6Z', { fill: palette.blue[100], w: 1.6 }) + line('M3 -7H6M3 -3H6M-6 4H6M-6 8H3', { w: 1.7 }), -12),
      }) +
      p.stand(-36, 142, 72),
  }),
  scene({
    name: 'award',
    ko: '상을 받고 축하받는다',
    en: 'Winning an award',
    zh: '获奖并接受祝贺',
    people: ['winner', 'friend', 'colleague'],
    box: [-130, -8, 268, 230],
    draw: ({ winner, friend, colleague }) =>
      friend({
        ...st,
        at: -92,
        arms: [
          { hand: [29, 107], elbowNear: [7, 121], shape: 'open' },
          { hand: [37, 95], elbowNear: [18, 116] },
        ],
        face: 'grin',
      }) +
      colleague({
        ...st,
        at: 100,
        flip: true,
        arms: [
          { hand: [29, 107], elbowNear: [7, 121], shape: 'open' },
          { hand: [37, 95], elbowNear: [18, 116] },
        ],
        face: 'smile',
      }) +
      winner({
        at: 0,
        arms: [
          { hand: [-20, 132], elbowNear: [-40, 110] },
          { hand: [45, 38], elbowNear: [47, 68], shape: 'grip', angle: 90 },
        ],
        face: 'grin',
        held: g(
          45,
          30,
          line('M-3 4h6v15h-6z', f(colors.gold)) + line('M-11 -16q-8 0 -6 7q2 5 8 4M11 -16q8 0 6 7q-2 5 -8 4') + line('M-12 -20H12Q12 3 0 5Q-12 3 -12 -20Z', f(colors.gold)) + star(0, -9, 5.5),
        ),
      }) +
      line('M-45 91l6 -4M-49 80l3 -7M51 95h-6M51 103l-5 4', { w: 2.4 }),
  }),
  scene({
    name: 'leave',
    ko: '인사하고 퇴근한다',
    en: 'Leaving work',
    zh: '下班告别',
    box: [-70, 0, 140, 222],
    draw: ({ person }) =>
      person({
        ...step,
        arms: [
          { hand: [-20, 137], elbowNear: [-17, 112], shape: 'grip', angle: 180 },
          { hand: [38, 54], elbowNear: [30, 86], shape: 'open' },
        ],
        face: 'smile',
        held: bag(-20, 151),
      }),
  }),
  // Service
  scene({
    name: 'support',
    ko: '전화로 상담한다',
    en: 'Helping a customer by phone',
    zh: '电话客服',
    box: [-95, -46, 190, 268],
    draw: ({ person }) =>
      table(
        82,
        [
          [
            person,
            {
              at: 0,
              arms: [
                { hand: [-13, 140], elbow: [-28, 121] },
                { hand: [13, 140], elbow: [28, 121] },
              ],
              face: 'talk',
              held:
                line('M-24 58A24.500 27 0 0 1 24 58', { w: 7 }) +
                line('M-24 58A24.500 27 0 0 1 24 58', { w: 2.6, stroke: palette.yellow[100] }) +
                line('M-28 52h7v14h-7zM21 52h7v14h-7z', f(palette.yellow[100])) +
                line('M-24 67Q-21 79 -9 72', { w: 2.4 }),
            },
          ],
        ],
        '',
        line('M-20 150l4 -30h32l4 30z', w) + ring(0, 136, 2.5),
      ) + bubble(0, line('M-10 -28h.1M0 -28h.1M10 -28h.1', { w: 5 })),
  }),
  scene({
    name: 'complain',
    ko: '불만을 듣고 사과한다',
    en: 'Handling a complaint',
    zh: '处理投诉并道歉',
    people: ['clerk', 'customer'],
    looks: { clerk: { top: 'tee', shirt: clothes.coral, bottom: 'pants', pants: clothes.navy } },
    box: [-107, -46, 225, 268],
    draw: ({ clerk, customer }) =>
      clerk({
        ...st,
        at: 54,
        flip: true,
        lean: 18,
        nod: [3, 5],
        up: 7,
        arms: [
          { hand: [21, 115], elbowNear: [0, 122] },
          { hand: [21, 114], elbowNear: [2, 122], shape: 'none' },
        ],
        face: 'sad',
      }) +
      p.counter(-2, 112) +
      customer({ ...st, at: -63, lean: 5, arms: [{ hand: [41, 92], elbowNear: [18, 114] }, 'rest'], face: 'angry' }) +
      bubble(-57, line('M0 -36v9M0 -21v.1', { w: 4 })),
  }),
  scene({
    name: 'delivery',
    ko: '택배를 받는다',
    en: 'Receiving a package',
    zh: '收快递',
    people: ['receiver', 'courier'],
    box: [-90, 0, 222, 224],
    draw: ({ receiver, courier }) => {
      const a: Pose = {
          ...st,
          at: -51,
          arms: [
            { hand: [33, 116], elbowNear: [8, 118], shape: 'clutch', angle: -12 },
            { hand: [39, 115], elbowNear: [10, 118] },
          ],
          face: 'smile',
          must: { hat: 'cap', top: 'vest', shirt: clothes.navy, second: clothes.sky, bottom: 'pants' },
        },
        b: Pose = {
          ...st,
          at: 51,
          flip: true,
          arms: [
            { hand: [33, 116], elbowNear: [8, 118], shape: 'clutch', angle: -12 },
            { hand: [39, 115], elbowNear: [10, 118] },
          ],
          face: 'grin',
        }
      return (
        line('M6 212V2H96V212Z', f(colors.wood)) +
        line('M15 212V11H87V212Z', f(colors.door)) +
        line('M15 186H87', { w: 2, stroke: colors.wood }) +
        line('M87 11L121 24V219L87 212Z', f(colors.lightWood)) +
        line('M94 26l20 7v66l-20 -4zM94 110l20 3v84l-20 -4z', { w: 2, fill: palette.sand[200] }) +
        ring(114, 120, 3, colors.gold) +
        courier.body(a) +
        receiver.body(b) +
        box(0, 99, 50, 34) +
        courier.arms(a) +
        receiver.arms(b)
      )
    },
  }),
  scene({
    name: 'survey',
    ko: '설문에 답한다',
    en: 'Filling in a survey',
    zh: '填写问卷',
    looks: { person: { top: 'jacket', shirt: clothes.coral } },
    box: [-88, 10, 176, 206],
    draw: ({ person }) =>
      table(
        78,
        [
          [
            person,
            {
              at: 0,
              arms: [
                { hand: [-27, 141], elbow: [-38, 118] },
                { hand: [17, 134], elbow: [40, 119], shape: 'grip', angle: -62 },
              ],
              nod: [0, 4],
              up: 7,
              face: 'calm',
            },
          ],
        ],
        line('M-23 138H25L29.500 152.500H-28Z', w) +
          (
            [
              [-16, 140.5],
              [-18, 148],
            ] as const
          )
            .map(([x, y]) => line(`M${x} ${y - 2}h5v4.500h-5z`, { w: 1.6 }) + line(`M${x + 9} ${y}h${y > 145 ? 6 : 14}`, { w: 1.8 }))
            .join('') +
          line('M-15 140.500l1.800 1.800l4 -5', { w: 2, stroke: palette.green[500] }) +
          p.pen(5, 150, 24, 116),
      ),
  }),
  scene({
    name: 'compare',
    ko: '둘을 들고 비교한다',
    en: 'Comparing two things',
    zh: '比较两样东西',
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-41, 96], elbowNear: [-32, 117], shape: 'grip', angle: -90 },
          { hand: [41, 96], elbowNear: [32, 117], shape: 'grip', angle: 90 },
        ],
        face: 'doubt',
        look: 3,
        held:
          '<g transform="translate(0 21)">' +
          line('M-50 58h18v34h-18z', f(palette.red[100])) +
          line('M-46 58v-7h10v7M-50 70h18') +
          line('M32 58h18v34h-18z', f(palette.green[100])) +
          line('M36 58v-7h10v7M32 70h18') +
          '</g>',
      }) +
      p.q(-41, 28) +
      p.q(41, 28),
  }),
  scene({
    name: 'guide',
    ko: '길을 알려 준다',
    en: 'Giving directions',
    zh: '指路',
    people: ['guide', 'asker'],
    box: [-138, 0, 238, 222],
    draw: ({ guide, asker }) =>
      '<g transform="translate(-10 0)">' +
      bar(-94, 44, -94, 209, 7, colors.metal) +
      line('M-106 212h24', { w: 5 }) +
      line('M-73 22h-36l-13 15l13 15h36q2 0 2 -2v-26q0 -2 -2 -2z', f(colors.sign)) +
      line('M-78 37h-26M-96 30l-8 7l8 7', { w: 3.4, stroke: palette.white }) +
      '</g>' +
      asker({ ...st, at: 58, flip: true, arms: [HANG, 'rest'], up: -1, face: 'calm' }) +
      guide({
        at: -24,
        arms: [
          { hand: [-54, 84], elbow: [-43, 112], shape: 'point', angle: -150 },
          { hand: [22, 142], elbowNear: [24, 114] },
        ],
        look: 5,
        face: 'talk',
      }),
  }),
  scene({
    name: 'refund',
    ko: '환불을 요청한다',
    en: 'Asking for a refund',
    zh: '申请退款',
    people: ['customer', 'clerk'],
    box: [-90, -46, 210, 268],
    draw: ({ customer, clerk }) =>
      clerk({ ...st, at: 58, flip: true, arms: [HANG, 'rest'], face: 'calm' }) +
      p.counter(-14, 126) +
      box(18, 108, 36, 30) +
      customer({
        ...st,
        at: -52,
        arms: [{ hand: [31, 100], elbowNear: [8, 118], shape: 'hold', angle: -70 }, 'rest'],
        face: 'worry',
        held: line('M28 78h15v22l-3 -3l-4 3l-4 -3l-4 3z', w) + line('M32 84h7M32 89h7', { w: 1.8 }),
      }) +
      bubble(-50, line('M-11 -21H5Q11 -21 11 -26.500T5 -32H-3', { w: 3 }) + line('M-12 -32L-4 -36.500V-27.500Z', { w: 1.6, fill: colors.outline })),
  }),
  scene({
    name: 'stars',
    ko: '별점을 남긴다',
    en: 'Leaving a star rating',
    zh: '打星评价',
    box: [-70, -46, 140, 268],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-15, 111], elbow: [-32, 118] },
          { hand: [15, 111], elbow: [32, 118] },
        ],
        nod: [0, 4],
        up: 6,
        face: 'smile',
        held: p.phone(0, 103),
        grips: [
          { at: [-15, 111], shape: 'clutch', angle: 0 },
          { at: [15, 111], shape: 'clutch', angle: 180 },
        ],
      }) + bubble(0, [-36, -18, 0, 18, 36].map((x, i) => star(x, -28, 7, i > 3 ? palette.white : colors.gold)).join(''), 52),
  }),
  scene({
    name: 'unbox',
    ko: '선물 상자를 열어 본다',
    en: 'Opening a gift',
    zh: '拆礼物',
    box: [-90, 10, 180, 212],
    draw: ({ person }) =>
      table(
        78,
        [
          [
            person,
            {
              at: 0,
              arms: [
                { hand: [-28, 132], elbow: [-36, 116], shape: 'none' },
                { hand: [28, 132], elbow: [36, 116], shape: 'none' },
              ],
              up: 4,
              face: 'grin',
            },
          ],
        ],
        '',
        line('M-18 103L-13 90H13L18 103Z', f(colors.cardboard)) +
          line('M-24 114L-18 103H18L24 114Z', f(palette.brown[300])) +
          star(0, 106, 13) +
          '' +
          line('M-24 114H24V149H-24Z', f(colors.cardboard)) +
          line('M0 115.500V147.500', { w: 6, stroke: palette.red[300], cap: 'butt' }),
      ) +
      person.hands([
        { at: [-28, 132], shape: 'clutch', angle: 0 },
        { at: [28, 132], shape: 'clutch', angle: 180 },
      ]) +
      line('M-50 84l-8 -6M50 84l8 -6M-46 70l-5 -8M46 70l5 -8', { w: 2.6 }),
  }),
  scene({
    name: 'waiting',
    ko: '앉아서 순서를 기다린다',
    en: 'Sitting in a waiting room',
    zh: '坐着等候叫号',
    people: ['one', 'other'],
    box: [-104, 6, 192, 216],
    draw: ({ one, other }) =>
      one({
        ...seat,
        at: -44,
        arms: [
          { hand: [4, 150], elbowNear: [-14, 132] },
          { hand: [11, 150], elbow: [0, 130] },
        ],
        up: -3,
        face: 'tired',
        behind: chair,
      }) +
      other({
        ...seat,
        at: 46,
        arms: [
          { hand: [18, 114], elbow: [0, 130] },
          { hand: [24, 120], elbow: [16, 130], shoulder: 6 },
        ],
        nod: [2, 2],
        up: 6,
        face: 'calm',
        behind: chair,
        held: p.mobile(25, 102),
      }) +
      p.clock(0, 28),
  }),
  // Daily life
  scene({
    name: 'cook',
    ko: '요리한다',
    en: 'Cooking',
    zh: '做饭',
    looks: { person: { shirt: clothes.white, bottom: 'pants' } },
    box: [-50, 0, 156, 222],
    draw: ({ person }) =>
      line('M34 142h64v70h-64z', f(colors.metal)) +
      line('M30 138h72v7h-72z', f(colors.darkPlastic)) +
      [46, 60, 74, 86].map((x) => ring(x, 154, 3)).join('') +
      line('M34 163h64', { w: 2.2 }) +
      line('M42 176h48v26h-48z', { fill: colors.darkPlastic, w: 2.4 }) +
      line('M48 182l8 12M56 182l5 8', { w: 2, stroke: colors.metal }) +
      line('M44 169.500h44', { w: 4 }) +
      line('M40 212v3M92 212v3', { w: 5 }) +
      person({
        ...st,
        arms: [
          { hand: [32, 128], elbowNear: [4, 118] },
          { hand: [47, 112], elbowNear: [16, 118] },
        ],
        up: 3,
        face: 'smile',
        must: { top: 'apron' },
        behind: bar(47, 110, 62, 131, 5, colors.wood),
        held: bar(34, 130, 50, 130, 5, colors.darkPlastic),
      }) +
      line('M48 126H88Q88 137.500 78 137.500H58Q48 137.500 48 126Z', f(colors.darkPlastic)) +
      line('M53 125.500q3 -8 9 -4q5 -6 11 -1q7 -2 9 5z', { fill: palette.yellow[100], w: 2.4 }) +
      line('M52 139.500h32', { w: 3, stroke: colors.fire }) +
      steam(72, 112),
  }),
  scene({
    name: 'sweep',
    ko: '바닥을 쓴다',
    en: 'Sweeping the floor',
    zh: '扫地',
    box: [-50, 0, 166, 222],
    draw: ({ person }) =>
      person({
        ...st,
        lean: 6,
        arms: [
          { hand: [37, 126], elbowNear: [8, 120], shape: 'grip', angle: 78 },
          { hand: [33, 104], elbowNear: [18, 120] },
        ],
        grips: [{ at: [33, 104], shape: 'grip', angle: 78 }],
        up: 5,
        face: 'calm',
        held:
          bar(29, 82, 51, 188, 6.5, colors.wood) +
          line('M43 189L58 185L61 193L44 197Z', f(palette.red[300])) +
          line('M44 197L61 193L72 209H38Z', f(palette.yellow[100])) +
          line('M48 199l-1 8M53 198l2 9M58 197l6 10', { w: 1.8, stroke: palette.yellow[400] }),
      }) +
      line('M76 210Q78 200 87 202Q94 195 101 203Q109 203 110 210Z', { fill: colors.metal, w: 2.4 }) +
      line('M72 196h.1M84 191h.1M112 198h.1M98 190h.1', { w: 3.4 }),
  }),
  scene({
    name: 'baby',
    ko: '아기를 안아 달랜다',
    en: 'Soothing a baby',
    zh: '哄宝宝',
    box: [-60, 0, 120, 222],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [15, 120], elbow: [-32, 114] },
          { hand: [18, 102], elbow: [35, 116] },
        ],
        grips: [
          { at: [15, 120], shape: 'clutch', angle: -10 },
          { at: [17, 101], shape: 'clutch', angle: 200 },
        ],
        nod: [-2, 1],
        up: 4,
        look: -3,
        face: 'smile',
        over: g(
          0,
          -5,
          line('M-25 104Q-25 90 -10 91L18 97Q29 103 23 117Q10 128 -8 122Q-25 118 -25 104Z', f(palette.yellow[100])) +
            ring(-14, 101, 14.5, palette.yellow[100]) +
            line('M2 95Q8 106 2 122M12 98Q17 108 12 121', { w: 2, stroke: palette.yellow[400] }) +
            ring(-14, 101, 10, skins.brown) +
            line('M-20 101q2.500 2 5 0M-13 101q2.500 2 5 0M-15.500 107h3', { w: 1.9 }),
        ),
      }) +
      '<g transform="translate(10 -8)">' +
      line('M36 62v-14l9 -3v13', { w: 2.4 }) +
      `<circle cx="33.500" cy="62" r="3" fill="${colors.outline}"/><circle cx="42.500" cy="58" r="3" fill="${colors.outline}"/></g>`,
  }),
  scene({
    name: 'dog',
    ko: '강아지를 산책시킨다',
    en: 'Walking a dog',
    zh: '遛狗',
    box: [-60, 0, 196, 222],
    draw: ({ person }) =>
      // Under the hand, so that the hand holds it
      line('M37 124Q60 170 95 171', { w: 2.6, stroke: palette.red[600] }) +
      person({
        ...step,
        arms: [
          { hand: [-20, 137], elbowNear: [-17, 112] },
          { hand: [38, 126], elbow: [23, 108] },
        ],
        face: 'smile',
      }) +
      p.puppy(42),
  }),
  scene({
    name: 'bike',
    ko: '자전거를 탄다',
    en: 'Riding a bike',
    zh: '骑自行车',
    looks: { person: { pants: clothes.navy } },
    box: [-96, -4, 180, 220],
    draw: ({ person }) =>
      p.wheel(-38, 184, 24) +
      p.wheel(50, 184, 24) +
      (
        [
          [-38, 184, 6, 184],
          [-38, 184, -13, 150],
          [6, 184, -15, 146],
          [6, 184, 35, 150],
          [-13, 150, 33, 146],
          [31, 138, 50, 184],
        ] as const
      )
        .map(([x1, y1, x2, y2]) => bar(x1, y1, x2, y2, 6.5, palette.red[300]))
        .join('') +
      bar(-15, 146, -17, 140, 5, colors.metal) +
      line('M-37 140Q-30 134 -8 139Q-14 146 -30 146Z', f(colors.darkPlastic)) +
      ring(6, 184, 8, colors.metal) +
      line('M6 184L-3 197M6 184L17 178', { w: 4.5 }) +
      bar(31, 138, 30, 128, 5, colors.metal) +
      bar(23, 127, 65, 121, 6, colors.darkPlastic) +
      person({
        side: true,
        hip: [-10, 136],
        lean: 15,
        far: [false, true],
        arms: [
          { hand: [34, 123], elbowNear: [14, 114], shape: 'grip', angle: -8 },
          { hand: [50, 120], elbowNear: [24, 114], shape: 'grip', angle: -8 },
        ],
        feet: [
          [-6, 193],
          [17, 172],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        look: 3,
        face: 'grin',
        must: { bottom: 'pants' },
      }) +
      line('M13 180.500h18M-13 202.500h18', { w: 6 }) +
      p.motion(-70, 96),
  }),
  scene({
    name: 'lift',
    ko: '역기를 든다',
    en: 'Lifting weights',
    zh: '举重',
    box: [-84, -16, 168, 238],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-28, 14], elbow: [-32, 50] },
          { hand: [28, 14], elbow: [32, 50] },
        ],
        feet: [
          [-16, 206],
          [16, 206],
        ],
        face: 'worry',
        held:
          bar(-70, 13, 70, 13, 6, colors.metal) +
          [-1, 1]
            .map(
              (k) =>
                line(`M${k * 50 - 4} -9h8q2 0 2 2v40q0 2 -2 2h-8q-2 0 -2 -2v-40q0 -2 2 -2z`, f(palette.red[300])) +
                line(`M${k * 61 - 3} -2h6q2 0 2 2v26q0 2 -2 2h-6q-2 0 -2 -2v-26q0 -2 2 -2z`, f(colors.darkPlastic)),
            )
            .join(''),
      }),
  }),
  scene({
    name: 'doctor',
    ko: '진찰을 받는다',
    en: 'Seeing a doctor',
    zh: '看医生',
    people: ['patient', 'doctor'],
    looks: {
      patient: { skin: skins.light, hair: 'side', dye: hairColors.brown, specs: false, beard: false, top: 'sweater', shirt: clothes.mustard, bottom: 'pants', pants: clothes.navy },
      doctor: { skin: skins.deep, hair: 'braids', dye: hairColors.black, specs: false, beard: false },
    },
    box: [-72, 0, 176, 222],
    draw: ({ patient, doctor }) =>
      patient({
        ...seat,
        at: 42,
        flip: true,
        arms: [
          { hand: [4, 150], elbowNear: [-14, 132] },
          { hand: [19, 148], elbow: [9, 126] },
        ],
        face: 'worry',
        behind: chair,
      }) +
      doctor({
        ...st,
        at: -27,
        lean: 6,
        arms: [{ hand: [48, 112], elbowNear: [24, 114], shape: 'none' }, 'rest'],
        up: 3,
        face: 'calm',
        must: { top: 'cardigan', shirt: clothes.white, second: clothes.sky, bottom: 'pants', pants: clothes.sky },
        held: line('M-5 78Q-4 91 7 93Q17 91 15 79M7 93Q9 106 26 108L42 110', { w: 6 }) + line('M-5 78Q-4 91 7 93Q17 91 15 79M7 93Q9 106 26 108L42 110', { w: 2.6, stroke: palette.blue[400] }),
        over: ring(65.5, 113, 5.5, colors.metal),
        grips: [{ at: [48, 112], shape: 'pinch', angle: 4 }],
      }),
  }),
  scene({
    name: 'bus',
    ko: '손잡이를 잡고 버스를 탄다',
    en: 'Riding a bus',
    zh: '坐公交车',
    people: ['passenger', 'sleeper', 'driver'],
    box: [-230, -30, 500, 268],
    draw: ({ passenger, sleeper, driver }) => {
      const Y = palette.yellow[100],
        strap = (x: number) => line(`M${x} 8V20M${x} 20l-9 14h18z`, { fill: palette.white, w: 2.6 }),
        wheel = (x: number) => ring(x, 200, 27, colors.darkPlastic) + ring(x, 200, 11)
      // The body and the glass, then the people, then the lower half of the body in front of them
      return (
        line('M-168 -18H204Q224 -18 229 6L242 104V186Q242 200 228 200H-166Q-180 200 -180 186V-4Q-180 -18 -166 -18Z', f(Y)) +
        line('M-164 2H-58V124H-164ZM-46 2H60V124H-46ZM130 2H203Q211 2 213 14L227 124H130Z', w) +
        line('M-46 8H60', { w: 3 }) +
        strap(-26) +
        strap(33) +
        line('M-140 126V72Q-140 60 -128 60H-94Q-82 60 -82 72V126Z', f(palette.blue[400])) +
        sleeper({
          at: -111,
          legs: false,
          hip: [0, 172],
          arms: [
            { hand: [-20, 170], elbow: [-26, 150] },
            { hand: [20, 170], elbow: [26, 150] },
          ],
          nod: [4, 3],
          face: 'sleep',
        }) +
        passenger({
          at: 0,
          legs: false,
          arms: [
            { hand: [-22, 142], elbowNear: [-27, 114] },
            { hand: [33, 35], elbowNear: [38, 64] },
          ],
          face: 'smile',
          look: 3,
        }) +
        driver({
          at: 170,
          side: true,
          legs: false,
          lean: 3,
          hip: [0, 166],
          far: [false, true],
          arms: [
            { hand: [40, 112], elbowNear: [14, 130], shape: 'grip', angle: 80 },
            { hand: [44, 122], elbowNear: [22, 130], shape: 'none' },
          ],
          look: 6,
          face: 'calm',
          must: { hat: 'cap', top: 'shirt', shirt: clothes.navy },
          behind: line('M40 92Q47 90 52 106T50 128Q42 130 38 114T40 92Z', { w: 4.5 }),
        }) +
        line('M-180 124H242V186Q242 200 228 200H-166Q-180 200 -180 186Z', f(Y)) +
        line('M-178.500 146H66.500M123.500 146H240.500', { w: 7, stroke: palette.blue[600], cap: 'butt' }) +
        line('M68 2H122V196H68Z', f(palette.blue[100])) +
        line('M95 2V196') +
        line('M88 104v14M102 104v14') +
        ring(231, 170, 7) +
        line('M-178 162h9v14h-9z', { fill: palette.red[300], w: 2.4 }) +
        wheel(-104) +
        wheel(176) +
        line('M-206 228H262') +
        line('M-196 172h-18M-196 188h-28', { w: 2.6 })
      )
    },
  }),
  scene({
    name: 'sleep',
    ko: '잠을 잔다',
    en: 'Sleeping',
    zh: '睡觉',
    looks: { person: { top: 'tee', hair: 'side', dye: hairColors.brown } },
    box: [-110, 50, 220, 168],
    draw: ({ person }) =>
      line('M-98 98Q-98 90 -91 90T-84 98V212H-98Z', f(colors.wood)) +
      line('M-84 176H86V194H-84Z', f(colors.wood)) +
      line('M-84 154H86V180H-84Z', f(palette.gray[50])) +
      line('M-83 118Q-84 110 -74 112Q-50 116 -28 112Q-20 114 -22 126Q-16 146 -24 153Q-50 158 -78 154Q-86 152 -83 140Z', f(palette.blue[100])) +
      g(-106, 130, person.head({ face: 'sleep' }), -90) +
      line('M-32 124Q-14 108 8 116Q22 124 34 119Q48 113 60 124Q70 106 82 112L86 118V198Q72 206 58 199T30 199T2 199T-26 199L-34 200Q-42 160 -32 124Z', f(palette.blue[300])) +
      line('M8 117Q14 134 6 158M34 120Q28 146 34 180M60 125Q54 146 58 170M-4 172Q2 186 -2 194', { w: 2, stroke: palette.blue[500] }) +
      line('M-38 126Q-30 114 -12 115Q-18 128 -20 150Q-20 178 -16 201Q-26 206 -36 200Q-46 160 -38 126Z', f(palette.sand[100])) +
      line('M86 122Q86 112 92 112T98 122V212H86Z', f(colors.wood)) +
      line('M-30 88h10l-10 12h10M-10 64h14l-14 16h14', { w: 2.8 }),
  }),
  scene({
    name: 'eat',
    ko: '밥을 먹는다',
    en: 'Eating a meal',
    zh: '吃饭',
    looks: { person: { top: 'sweater', shirt: clothes.olive, pants: clothes.brown } },
    box: [-88, 10, 176, 212],
    draw: ({ person }) =>
      table(
        76,
        [
          [
            person,
            {
              at: 0,
              arms: [
                { hand: [-24, 139], elbow: [-33, 119] },
                { hand: [18, 86], elbow: [39, 111] },
              ],
              up: 2,
              whole: true,
              face: 'talk',
              held:
                bar(19, 88, 8, 74, 4, colors.metal) +
                `<ellipse cx="4" cy="71" rx="5.500" ry="3.800" fill="${colors.metal}" stroke="${colors.outline}" stroke-width="2"/>` +
                line('M2 70q2 -2 4 0', { w: 3, stroke: palette.white }),
            },
          ],
        ],
        line('M28 143H58Q56 152 43 152T28 143Z', w) + line('M31 143q3 -7 8 -3q4 -6 8 -1q6 -3 8 4z', { fill: palette.red[300], w: 2 }),
        line('M-20 133Q0 118 20 133Z', w) + line('M-24 133H24Q20 152 0 152Q-20 152 -24 133Z', f(palette.red[100])),
      ) +
      person.hands([{ at: [-24, 139] }]) +
      line('M-6 114q-4 -5 0 -9t0 -8M6 114q-4 -5 0 -9t0 -8', { w: 2.6, stroke: colors.metal }),
  }),
  scene({
    name: 'hug',
    ko: '포옹한다',
    en: 'Hugging',
    zh: '拥抱',
    people: ['one', 'other'],
    looks: { one: { top: 'jacket', shirt: clothes.sky }, other: { top: 'turtle', shirt: clothes.mustard } },
    box: [-80, -14, 160, 236],
    draw: ({ one, other }) => {
      const a: Pose = {
          ...st,
          at: -21,
          lean: 4,
          nod: [-8, 1],
          arms: [
            { hand: [54, 99], elbow: [26, 106] },
            { hand: [2, 134], elbow: [2, 112], shape: 'none' },
          ],
          face: 'smile',
        },
        b: Pose = {
          ...st,
          at: 21,
          flip: true,
          lean: 4,
          nod: [-8, 1],
          arms: [
            { hand: [52, 121], elbow: [25, 117] },
            { hand: [2, 134], elbow: [2, 112], shape: 'none' },
          ],
          face: 'smile',
        }
      return other.body(b) + one.body(a) + other.arms(b) + one.arms(a) + p.heart(0, 4)
    },
  }),
  scene({
    name: 'travel',
    ko: '캐리어를 끌고 떠난다',
    en: 'Leaving on a trip',
    zh: '拖着行李箱出发',
    looks: { person: { top: 'tee', shirt: clothes.coral, bottom: 'pants', pants: clothes.navy } },
    box: [-106, 0, 166, 222],
    draw: ({ person }) =>
      p.suitcase(-74) +
      person({
        ...step,
        arms: [
          { hand: [-41, 125], elbowNear: [-22, 107], shape: 'grip', angle: 22 },
          { hand: [38, 133], elbowNear: [24, 108] },
        ],
        face: 'grin',
      }),
  }),
  scene({
    name: 'photo',
    ko: '사진을 찍어 준다',
    en: "Taking someone's photo",
    zh: '给人拍照',
    people: ['photographer', 'model'],
    looks: { photographer: { top: 'turtle' } },
    box: [-98, 0, 214, 222],
    draw: ({ photographer, model }) =>
      model({
        at: 64,
        arms: [
          { hand: [-20, 132], elbowNear: [-40, 110] },
          { hand: [35, 66], elbowNear: [40, 96] },
        ],
        look: -3,
        face: 'grin',
      }) +
      photographer({
        ...st,
        at: -58,
        arms: [
          { hand: [25, 67], elbow: [12, 102] },
          { hand: [38, 66], elbow: [32, 102], shoulder: 8 },
        ],
        look: 6,
        up: 1,
        face: 'smile',
        held:
          line('M27 44l2 -5h9l2 5', f(colors.darkPlastic)) +
          line('M22 43H44Q46 43 46 45V59Q46 61 44 61H22Q20 61 20 59V45Q20 43 22 43Z', f(colors.darkPlastic)) +
          line('M46 46h8v12h-8z', f(colors.metal)) +
          line('M25 48h5', { w: 2.4, stroke: palette.white }),
      }) +
      line('M6 55l7 -6M9 64h9M6 73l7 6', { w: 2.4 }),
  }),
  scene({
    name: 'water',
    ko: '화분에 물을 준다',
    en: 'Watering a plant',
    zh: '浇花',
    box: [-50, 0, 158, 222],
    draw: ({ person }) =>
      person({
        ...st,
        lean: 5,
        arms: [
          { hand: [45, 91], elbow: [22, 113], shape: 'grip', angle: 14 },
          { hand: [36, 133], elbow: [17, 124], shoulder: 11, shape: 'flat', angle: 14 },
        ],
        up: 3,
        face: 'smile',
        held:
          '<g transform="rotate(14 45 91)">' +
          line('M54 112L66 98L73 104L56 122Z', f(palette.blue[400])) +
          line('M63 94L78 107L74 111L60 99Z', f(palette.indigo[400])) +
          line('M35 102H54Q57 102 57 105V123Q57 127 53 127H37Q33 127 33 123V105Q33 102 35 102Z', f(palette.blue[400])) +
          line('M36 102Q38 90 45 90T54 102', { w: 7 }) +
          line('M36 101Q38 90 45 90T54 101', { w: 2.8, stroke: palette.indigo[400] }) +
          line('M34 109H56', { w: 2, stroke: palette.indigo[400] }) +
          line('M33 106Q24 110 33 121', { w: 3 }) +
          '</g>',
      }) +
      line('M72 114l2 8M78 112l3 9M74 127l2 7M82 126l2 7', { w: 2.4, stroke: palette.blue[400] }) +
      line('M82 176V150M82 166Q66 164 66 150Q80 150 82 166ZM82 160Q98 158 98 142Q84 144 82 160Z', f(palette.green[100])) +
      line('M82 158Q72 150 74 140Q84 144 82 158Z', f(palette.green[200])) +
      line('M68 180h28l-4 31h-20z', f(palette.orange[400])) +
      line('M65 173h34v8h-34z', f(palette.red[300])) +
      line('M73 188l1.500 15', { w: 2, stroke: palette.brown[300] }),
  }),
]
