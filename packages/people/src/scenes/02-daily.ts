import { type Scene, scene } from '../scene.ts'
import type { Pose } from '../body/pose.ts'
import { clothes, colors, hairColors, palette, skins } from '@chatdraw/colors'
import { prop as p } from '../props.ts'
import { bubble, w, st, HANG, step, seat, chair } from './kit.ts'
import { bar, line } from '../pen.ts'
const mug = (x: number, y: number, c = palette.red[100]) => `<g transform="translate(${x} ${y})">${line('M-8 -9H8V6Q8 10 4 10H-4Q-8 10 -8 6Z', { fill: c })}${line('M8 -5Q16 -5 14 2Q13 6 8 5')}</g>`
const steam = (x: number, y: number) => line(`M${x - 4} ${y}q-3 -4 0 -7M${x + 4} ${y}q-3 -4 0 -7`, { w: 2.2 })
const sheet = (x: number, y: number, a = 0) => `<g transform="translate(${x} ${y}) rotate(${a})">${line('M-11 -14H11V14H-11Z', w)}${line('M-6 -7H6M-6 -1H6M-6 5H1', { w: 2 })}</g>`
const box = (x: number, y: number, W: number, H: number) => line(`M${x - W / 2} ${y - H / 2}h${W}v${H}h${-W}z`, { fill: colors.cardboard }) + line(`M${x - 7} ${y - H / 2}v13h14v-13`)
const up = (s: string, y: number) => `<g transform="translate(0 ${y})">${s}</g>`
const nope = (x: number) => bubble(x, line('M-6 -34L6 -22M6 -34L-6 -22', { w: 4 }))
export const scenes: Scene[] = [
  scene({
    name: 'walk-phone',
    ko: '걸으며 휴대폰을 본다',
    en: 'Walking with a phone',
    zh: '边走边看手机',
    looks: { person: { top: 'jacket' } },
    box: [-70, 0, 140, 222],
    draw: ({ person }) => person({ ...step, arms: [{ hand: [34, 86], elbowNear: [12, 112] }, 'rest'], tilt: 7, nod: [3, 2], up: 7, face: 'calm', held: p.mobile(39, 72) }),
  }),
  scene({
    name: 'coffee-work',
    ko: '커피를 마시며 일한다',
    en: 'Working over coffee',
    zh: '边喝咖啡边工作',
    box: [-60, 20, 170, 202],
    draw: ({ person }) =>
      person({
        ...seat,
        arms: [
          { hand: [13, 88], elbowNear: [6, 118], shape: 'grip', angle: 90 },
          { hand: [38, 133], elbowNear: [4, 132] },
        ],
        face: 'smile',
        behind: chair,
        held: '<g transform="translate(28 86) scale(-1 1)">' + mug(0, 0) + '</g>' + steam(28, 69),
      }) +
      p.desk(16, 142, 76) +
      p.laptop(46, 140),
  }),
  scene({
    name: 'call-note',
    ko: '통화하며 받아 적는다',
    en: 'Taking notes on a call',
    zh: '边打电话边记录',
    box: [-85, 10, 170, 212],
    draw: ({ person }) => {
      const a: Pose = {
        legs: false,
        hip: [0, 150],
        arms: [
          { hand: [-8, 137], elbow: [-29, 121], shape: 'grip', angle: -55 },
          { hand: [24, 66], elbow: [36, 110] },
        ],
        look: -2,
        up: 2,
        face: 'talk',
        held: `<g transform="rotate(8 25 60)">${p.phone(25, 60)}</g>`,
      }
      return person.body(a) + p.table(78) + line('M-42 141H4L8 156H-47Z', w) + line('M-35 146h14M-37 151h10', { w: 1.8 }) + p.pen(-19, 152, 2, 122) + person.arms(a)
    },
  }),
  scene({
    name: 'ponder',
    ko: '화면을 보며 고민한다',
    en: 'Puzzling over a screen',
    zh: '对着屏幕发愁',
    box: [-60, -54, 170, 276],
    draw: ({ person }) =>
      person({
        ...seat,
        lean: 12,
        arms: [
          { hand: [10, 88], elbow: [18, 121] },
          { hand: [36, 134], elbowNear: [10, 132] },
        ],
        nod: [1, 1],
        face: 'doubt',
        behind: chair,
      }) +
      p.desk(16, 142, 80) +
      p.laptop(52, 140) +
      up(p.thinks(4), 12),
  }),
  scene({
    name: 'run-paper',
    ko: '서류를 들고 뛰어간다',
    en: 'Running with documents',
    zh: '拿着文件奔跑',
    looks: { person: { top: 'tee', shirt: clothes.coral, bottom: 'pants', pants: clothes.navy } },
    box: [-90, 0, 180, 222],
    draw: ({ person }) =>
      person({
        side: true,
        lean: 14,
        arms: [
          { hand: [-15, 133], elbow: [-25, 107] },
          { hand: [60, 99], elbowNear: [34, 114] },
        ],
        far: [false, true],
        feet: [
          [-46, 182],
          [32, 196],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        look: 6,
        face: 'worry',
        behind: sheet(68, 87, 12),
      }) +
      p.motion(-52, 70) +
      p.sweat(50, 22),
  }),
  scene({
    name: 'stairs',
    ko: '상자를 들고 계단을 오른다',
    en: 'Carrying a box upstairs',
    zh: '搬箱子上楼',
    box: [-64, 0, 178, 222],
    draw: ({ person }) =>
      line('M2 190H36V168H70V146H104V212H2Z', { fill: colors.lightWood }) +
      line('M-2 187H38V194H-2ZM32 165H72V172H32ZM66 143H108V150H66Z', { fill: colors.wood }) +
      line('M-56 213H108') +
      person({
        ...st,
        lean: 3,
        arms: [
          { hand: [30, 125], elbowNear: [4, 116], shape: 'clutch', angle: -12 },
          { hand: [43, 125], elbowNear: [8, 116] },
        ],
        feet: [
          [-23, 203],
          [18, 183],
        ],
        face: 'calm',
        held: box(38, 106, 44, 37),
      }) +
      p.sweat(40, 30),
  }),
  scene({
    name: 'umbrella',
    ko: '우산을 쓰고 기다린다',
    en: 'Waiting under an umbrella',
    zh: '撑伞等待',
    looks: { person: { hair: 'bob', dye: hairColors.darkBrown } },
    box: [-70, -48, 180, 270],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-25, 142], elbowNear: [-27, 114] },
          { hand: [35.5, 93], elbow: [40, 117], shape: 'grip', angle: 85 },
        ],
        face: 'calm',
        look: -3,
        up: -3,
        held:
          bar(37, 112, 24, -34, 6, colors.wood) +
          line('M37 112q1 9 -5 9t-5.500 -5', { w: 8 }) +
          line('M37 112q1 9 -5 9t-5.500 -5', { w: 3, stroke: colors.wood }) +
          line('M-36 8Q-26 -34 24 -36Q70 -32 84 8Q74 -2 64 6Q54 -4 44 5Q34 -5 24 5Q14 -5 4 5Q-6 -4 -16 6Q-26 -2 -36 8Z', { fill: palette.blue[100] }) +
          line('M24 -36v-6'),
      }) + line('M-52 30l-5 14M-44 74l-5 14M96 30l-5 14M92 86l-5 14M-56 122l-5 14M98 140l-5 14', { w: 2.2, stroke: palette.blue[400] }),
  }),
  scene({
    name: 'late',
    ko: '시계를 보며 서두른다',
    en: 'Running late',
    zh: '看着表赶时间',
    looks: { person: { top: 'plain', shirt: clothes.sky } },
    box: [-80, 0, 168, 222],
    draw: ({ person }) =>
      person({
        ...step,
        lean: 8,
        arms: [{ hand: [38, 84], elbowNear: [18, 112] }, 'rest'],
        tilt: 8,
        nod: [4, 4],
        up: 7,
        face: 'worry',
        over:
          line('M30.500 97.500h14', { w: 5.4 }) +
          `<circle cx="37.500" cy="97.500" r="5.600" fill="${palette.white}" stroke="${colors.outline}" stroke-width="2.200"/>` +
          line('M37.500 95.500v2.200h1.600', { w: 1.4 }),
      }) +
      p.clock(66, 22) +
      p.motion(-52, 84),
  }),
  scene({
    name: 'give',
    ko: '물건을 건네준다',
    en: 'Handing something over',
    zh: '递东西',
    people: ['giver', 'receiver'],
    box: [-100, 0, 200, 222],
    draw: ({ giver, receiver }) => {
      const a: Pose = {
          ...st,
          at: -51,
          arms: [
            { hand: [33, 116], elbowNear: [8, 118], shape: 'clutch', angle: -12 },
            { hand: [39, 115], elbowNear: [10, 118] },
          ],
          face: 'smile',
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
      return giver.body(a) + receiver.body(b) + box(0, 99, 50, 34) + giver.arms(a) + receiver.arms(b)
    },
  }),
  scene({
    name: 'carry-both',
    ko: '함께 옮긴다',
    en: 'Carrying together',
    zh: '一起搬东西',
    people: ['one', 'other'],
    looks: { one: { top: 'jacket', shirt: clothes.coral, bottom: 'pants', pants: clothes.navy }, other: { top: 'turtle', shirt: clothes.olive, pants: clothes.brown } },
    box: [-115, 0, 230, 222],
    draw: ({ one, other }) => {
      const a: Pose = {
          ...st,
          at: -62,
          lean: -3,
          arms: [
            { hand: [34, 128], elbowNear: [6, 117], shape: 'clutch', angle: -12 },
            { hand: [40, 127], elbowNear: [8, 117] },
          ],
          feet: [
            [-20, 204],
            [14, 206],
          ],
          face: 'calm',
        },
        b: Pose = {
          ...a,
          at: 62,
          flip: true,
          feet: [
            [-14, 206],
            [20, 204],
          ],
        }
      return one.body(a) + other.body(b) + box(0, 102, 74, 54) + one.arms(a) + other.arms(b)
    },
  }),
  scene({
    name: 'teach',
    ko: '화면을 가리키며 알려 준다',
    en: 'Showing how on a screen',
    zh: '指着屏幕教人',
    people: ['teacher', 'student'],
    box: [-60, 0, 212, 222],
    draw: ({ teacher, student }) => {
      const t: Pose = {
        at: 74,
        arms: [
          { hand: [-25, 142], elbowNear: [-27, 114] },
          { hand: [18, 114], elbow: [42, 127], shape: 'point', angle: 168 },
        ],
        far: [true, false],
        look: -4,
        up: 5,
        nod: [-2, 2],
        face: 'talk',
      }
      return (
        teacher.body(t) +
        student({
          ...seat,
          at: 0,
          arms: [
            { hand: [30, 133], elbowNear: [0, 132] },
            { hand: [38, 133], elbowNear: [4, 132] },
          ],
          up: 4,
          face: 'smile',
          behind: chair,
        }) +
        p.desk(16, 142, 112) +
        p.laptop(40, 140) +
        teacher.arms(t)
      )
    },
  }),
  scene({
    name: 'present',
    ko: '발표하고 질문을 받는다',
    en: 'Presenting and taking questions',
    zh: '演示并回答提问',
    people: ['presenter', 'asker', 'listener'],
    box: [-142, 0, 318, 222],
    draw: ({ presenter, asker, listener }) =>
      `<g transform="translate(-92 0)">${p.board(52, 24)}</g>` +
      presenter({
        at: -92,
        arms: [
          { hand: [-20, 132], elbowNear: [-40, 110] },
          { hand: [48, 88], elbowNear: [40, 112], shape: 'point', angle: -28 },
        ],
        face: 'talk',
        look: 4,
      }) +
      asker({ ...st, at: 140, flip: true, arms: [HANG, { hand: [35, 38], elbowNear: [30, 66], shape: 'open' }], face: 'smile' }) +
      listener({ ...st, at: 68, flip: true, arms: [HANG, 'rest'], face: 'calm' }),
  }),
  scene({
    name: 'comfort',
    ko: '위로한다',
    en: 'Comforting a friend',
    zh: '安慰朋友',
    people: ['friend', 'sad'],
    looks: {
      friend: { skin: skins.brown, hair: 'curly', dye: hairColors.black, specs: false, top: 'shirt', shirt: clothes.sky },
      sad: { skin: skins.light, hair: 'side', dye: hairColors.brown, top: 'stripe', shirt: clothes.white, second: clothes.navy, specs: false },
    },
    box: [-90, 0, 200, 222],
    draw: ({ friend, sad }) =>
      sad({
        at: 50,
        arms: [
          { hand: [-20, 145], elbowNear: [-21, 116] },
          { hand: [24, 145], elbowNear: [26, 116] },
        ],
        nod: [-1, 7],
        up: 4,
        look: -3,
        face: 'sad',
      }) +
      friend({
        at: -34,
        arms: [
          { hand: [-25, 142], elbowNear: [-27, 114] },
          { hand: [62, 92], elbowNear: [42, 114], shape: 'clutch', angle: 20 },
        ],
        nod: [3, 1],
        look: 6,
        up: 2,
        face: 'smile',
      }),
  }),
  scene({
    name: 'refuse',
    ko: '부탁을 거절한다',
    en: 'Turning down a request',
    zh: '拒绝请求',
    people: ['refuser', 'asker'],
    box: [-114, -46, 232, 268],
    draw: ({ refuser, asker }) =>
      asker({
        ...st,
        at: -62,
        lean: 8,
        arms: [
          { hand: [27, 120], elbowNear: [4, 128], shape: 'open', angle: -25 },
          { hand: [37, 101], elbowNear: [20, 122], shape: 'open', angle: -35 },
        ],
        face: 'worry',
      }) +
      refuser({ ...st, at: 60, flip: true, lean: -2, arms: [HANG, { hand: [29, 90], elbowNear: [16, 114], shape: 'open' }], look: -2, face: 'calm' }) +
      nope(62),
  }),
  scene({
    name: 'high-five',
    ko: '하이파이브한다',
    en: 'High-fiving',
    zh: '击掌',
    people: ['one', 'other'],
    box: [-106, 0, 212, 222],
    draw: ({ one, other }) =>
      other({
        ...st,
        at: 47,
        flip: true,
        arms: [
          { hand: [-3, 130], elbowNear: [-22, 110] },
          { hand: [41, 52], elbow: [30, 86], shape: 'flat', angle: -86 },
        ],
        face: 'grin',
      }) +
      one({ ...st, at: -47, arms: [{ hand: [41, 52], elbow: [30, 86], shape: 'flat', angle: -86 }, 'rest'], face: 'grin' }) +
      line('M0 26v-12M-10 30l-6 -9M10 30l6 -9'),
  }),
  scene({
    name: 'pay',
    ko: '카드로 계산한다',
    en: 'Paying by card',
    zh: '刷卡付款',
    people: ['customer', 'clerk'],
    box: [-112, 0, 236, 222],
    draw: ({ customer, clerk }) =>
      clerk({ ...st, at: 50, flip: true, arms: [HANG, { hand: [45, 110], elbowNear: [18, 116], shape: 'hold', angle: -4 }], face: 'smile' }) +
      p.counter(-4, 122) +
      line('M78 125V108H108V125Z', { fill: colors.metal }) +
      line('M83 108V96H103V108Z', w) +
      line('M83 114h4M91 114h4M99 114h4M83 119h4M91 119h4M99 119h4', { w: 2.2 }) +
      customer({
        ...st,
        at: -68,
        arms: [{ hand: [38, 111], elbowNear: [6, 118], shape: 'hold', angle: -4 }, 'rest'],
        face: 'smile',
        held:
          '<g transform="translate(11 0)">' +
          line('M34 102H56Q58 102 58 104V113Q58 115 56 115H34Q32 115 32 113V104Q32 102 34 102Z', { fill: palette.blue[300], w: 2.4 }) +
          line('M33 106H57', { w: 2.4, stroke: palette.blue[600] }) +
          line('M41 109h5v3h-5z', { fill: colors.gold, w: 1 }) +
          '</g>',
      }),
  }),
  scene({
    name: 'interview',
    ko: '이야기를 듣고 받아 적는다',
    en: 'Interviewing and taking notes',
    zh: '采访并记录',
    people: ['interviewer', 'speaker'],
    box: [-106, -46, 212, 268],
    draw: ({ interviewer, speaker }) =>
      interviewer({
        ...st,
        at: 50,
        flip: true,
        arms: [
          { hand: [27, 99], elbowNear: [2, 118], shape: 'grip', angle: 55 },
          { hand: [31, 113], elbowNear: [10, 118] },
        ],
        up: 3,
        nod: [1, 1],
        face: 'calm',
        held: `<g transform="rotate(-14 34 100)">${sheet(34, 100)}</g>` + p.pen(38, 111, 20, 85),
      }) +
      speaker({ ...st, at: -50, arms: [{ hand: [29, 103], elbowNear: [7, 117] }, 'rest'], face: 'talk' }) +
      p.speaks(-47),
  }),
  scene({
    name: 'queue',
    ko: '줄을 서서 기다린다',
    en: 'Standing in line',
    zh: '排队',
    people: ['front', 'middle', 'back'],
    box: [-132, 0, 272, 222],
    draw: ({ front, middle, back }) =>
      (
        [
          [-120, -42],
          [-42, 44],
          [44, 126],
        ] as const
      )
        .map(([from, to]) => `M${from} 134Q${(from + to) / 2} 156 ${to} 134`)
        .map((rope) => line(rope, { w: 7 }) + line(rope, { w: 3, stroke: palette.red[400] }))
        .join('') +
      [-120, -42, 44, 126].map((x) => bar(x, 130, x, 208, 5, colors.metal) + line(`M${x - 9} 211h18`, { w: 5 }) + line(`M${x} 127h.1`, { w: 10 })).join('') +
      back({ ...st, at: -76, arms: [{ hand: [32, 84], elbowNear: [8, 110] }, 'rest'], tilt: 7, nod: [3, 2], up: 7, face: 'calm', held: p.mobile(37, 70) }) +
      middle({ ...st, at: 0, arms: [HANG, 'rest'], up: -3, face: 'doubt' }) +
      front({ ...st, at: 76, arms: [HANG, 'rest'], face: 'calm' }),
  }),
]
