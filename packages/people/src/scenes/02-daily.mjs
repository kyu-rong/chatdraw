import { person as P, prop as p, bar, WOOD } from '../figure.mjs'
import { st, HANG, HID } from '../kit.mjs'
import { line, C, INK } from '../pen.mjs'
const w = { fill: '#fff' },
  S = (name, ko, svg, box) => ({ name, ko, svg, box })
// Facing right, standing still. The far arm hangs behind the body unless a scene says otherwise.
const step = {
  ...st,
  lean: 3,
  feet: [
    [-26, 198.5],
    [24, 206],
  ],
}
const seat = {
  ...st,
  hip: [-14, 158],
  lean: 5,
  feet: [
    [3, 206],
    [13, 206],
  ],
  up: 1,
}
const chair = p.chair(-16, 166)
const mug = (x, y, c = C.pink) => `<g transform="translate(${x} ${y})">${line('M-8 -9H8V6Q8 10 4 10H-4Q-8 10 -8 6Z', { fill: c })}${line('M8 -5Q16 -5 14 2Q13 6 8 5')}</g>`
const steam = (x, y) => line(`M${x - 4} ${y}q-3 -4 0 -7M${x + 4} ${y}q-3 -4 0 -7`, { w: 2.2 })
const sheet = (x, y, a = 0) => `<g transform="translate(${x} ${y}) rotate(${a})">${line('M-11 -14H11V14H-11Z', w)}${line('M-6 -7H6M-6 -1H6M-6 5H1', { w: 2 })}</g>`
const box = (x, y, W, H) => line(`M${x - W / 2} ${y - H / 2}h${W}v${H}h${-W}z`, { fill: C.yellow }) + line(`M${x - 7} ${y - H / 2}v13h14v-13`)
const up = (s, y) => `<g transform="translate(0 ${y})">${s}</g>`
const nope = (x) => p.speaks(x).replace(/<path d="M-10 -28h.*?<\/g>$/, line('M-6 -34L6 -22M6 -34L-6 -22', { w: 4 }) + '</g>')
export const make = () => [
  S(
    'walk-phone',
    '걸으며 휴대폰을 본다',
    P({ ...step, hands: [[34, 86, 12, 112], HID], tilt: 7, nod: [3, 2], up: 7, must: { top: 'jacket' }, face: 'calm', hair: 'short', held: p.mobile(39, 72) }),
    [-70, 0, 140, 222],
  ),
  S(
    'coffee-work',
    '커피를 마시며 일한다',
    P({
      ...seat,
      hands: [
        [13, 88, 6, 118],
        [38, 133, 4, 132],
      ],
      face: 'smile',
      hair: 'bun',
      behind: chair,
      gesture: [{ kind: 'grip', angle: 90 }],
      held: '<g transform="translate(28 86) scale(-1 1)">' + mug(0, 0) + '</g>' + steam(28, 69),
    }) +
      p.desk(16, 142, 76) +
      p.laptop(46, 140),
    [-60, 20, 170, 202],
  ),
  S(
    'call-note',
    '통화하며 받아 적는다',
    (() => {
      const a = {
        legs: false,
        hip: [0, 150],
        gesture: [{ kind: 'grip', angle: -55 }],
        hands: [
          [-8, 137, -29, 121, 1],
          [24, 66, 36, 110, 1],
        ],
        look: -2,
        up: 2,
        face: 'talk',
        hair: 'side',
        held: `<g transform="rotate(8 25 60)">${p.phone(25, 60)}</g>`,
      }
      return P({ ...a, part: 'body' }) + p.table(78) + line('M-42 141H4L8 156H-47Z', w) + line('M-35 146h14M-37 151h10', { w: 1.8 }) + p.pen(-19, 152, 2, 122) + P({ ...a, part: 'arms' })
    })(),
    [-85, 10, 170, 212],
  ),
  S(
    'ponder',
    '화면을 보며 고민한다',
    P({
      ...seat,
      lean: 12,
      hands: [
        [10, 88, 18, 121, 1],
        [36, 134, 10, 132],
      ],
      nod: [1, 1],
      face: 'doubt',
      hair: 'curly',
      behind: chair,
    }) +
      p.desk(16, 142, 80) +
      p.laptop(52, 140) +
      up(p.thinks(4), 12),
    [-60, -54, 170, 276],
  ),
  S(
    'run-paper',
    '서류를 들고 뛰어간다',
    P({
      side: true,
      lean: 14,
      hands: [
        [-15, 133, -25, 107, 1],
        [60, 99, 34, 114],
      ],
      far: [false, true],
      feet: [
        [-46, 182],
        [32, 196],
      ],
      knee: [-1, -1],
      toes: [1, 1],
      look: 6,
      must: { top: 'tee', shirt: '#f08f7a', bottom: 'pants', pants: '#4a6291' },
      face: 'worry',
      hair: 'tail',
      behind: sheet(68, 87, 12),
    }) +
      p.motion(-52, 70) +
      p.sweat(50, 22),
    [-90, 0, 180, 222],
  ),
  S(
    'stairs',
    '상자를 들고 계단을 오른다',
    line('M2 190H36V168H70V146H104V212H2Z', { fill: '#ecc793' }) +
      line('M-2 187H38V194H-2ZM32 165H72V172H32ZM66 143H108V150H66Z', { fill: '#cf9a62' }) +
      line('M-56 213H108') +
      P({
        ...st,
        lean: 3,
        gesture: [{ kind: 'clutch', angle: -12 }, null],
        hands: [
          [30, 125, 4, 116],
          [43, 125, 8, 116],
        ],
        feet: [
          [-23, 203],
          [18, 183],
        ],
        face: 'calm',
        hair: 'messy',
        held: box(38, 106, 44, 37),
      }) +
      p.sweat(40, 30),
    [-64, 0, 178, 222],
  ),
  S(
    'umbrella',
    '우산을 쓰고 기다린다',
    P({
      hands: [
        [-25, 142, -27, 114],
        [35.5, 93, 40, 117, 1],
      ],
      gesture: [null, { kind: 'grip', angle: 85 }],
      must: { hair: 'bob', dye: '#5b3a28' },
      face: 'calm',
      look: -3,
      up: -3,
      hair: 'bob',
      held:
        bar(37, 112, 24, -34, 6, WOOD) +
        line('M37 112q1 9 -5 9t-5.500 -5', { w: 8 }) +
        line('M37 112q1 9 -5 9t-5.500 -5', { w: 3, stroke: WOOD }) +
        line('M-36 8Q-26 -34 24 -36Q70 -32 84 8Q74 -2 64 6Q54 -4 44 5Q34 -5 24 5Q14 -5 4 5Q-6 -4 -16 6Q-26 -2 -36 8Z', { fill: C.blue }) +
        line('M24 -36v-6'),
    }) + line('M-52 30l-5 14M-44 74l-5 14M96 30l-5 14M92 86l-5 14M-56 122l-5 14M98 140l-5 14', { w: 2.2, stroke: '#7fa3dc' }),
    [-70, -48, 180, 270],
  ),
  S(
    'late',
    '시계를 보며 서두른다',
    P({
      ...step,
      lean: 8,
      hands: [[38, 84, 18, 112], HID],
      tilt: 8,
      nod: [4, 4],
      up: 7,
      must: { top: 'plain', shirt: '#cfe0ff' },
      face: 'worry',
      hair: 'pomp',
      over: line('M30.500 97.500h14', { w: 5.4 }) + `<circle cx="37.500" cy="97.500" r="5.600" fill="#fff" stroke="${INK}" stroke-width="2.200"/>` + line('M37.500 95.500v2.200h1.600', { w: 1.4 }),
    }) +
      p.clock(66, 22) +
      p.motion(-52, 84),
    [-80, 0, 168, 222],
  ),
  S(
    'give',
    '물건을 건네준다',
    (() => {
      const a = {
          ...st,
          at: -51,
          gesture: [{ kind: 'clutch', angle: -12 }, null],
          hands: [
            [33, 116, 8, 118],
            [39, 115, 10, 118],
          ],
          face: 'smile',
          hair: 'short',
        },
        b = {
          ...st,
          at: 51,
          flip: true,
          gesture: [{ kind: 'clutch', angle: -12 }, null],
          hands: [
            [33, 116, 8, 118],
            [39, 115, 10, 118],
          ],
          face: 'grin',
          hair: 'bob',
        }
      return P({ ...a, part: 'body' }) + P({ ...b, part: 'body' }) + box(0, 99, 50, 34) + P({ ...a, part: 'arms' }) + P({ ...b, part: 'arms' })
    })(),
    [-100, 0, 200, 222],
  ),
  S(
    'carry-both',
    '함께 옮긴다',
    (() => {
      const a = {
          ...st,
          at: -62,
          lean: -3,
          gesture: [{ kind: 'clutch', angle: -12 }, null],
          hands: [
            [34, 128, 6, 117],
            [40, 127, 8, 117],
          ],
          feet: [
            [-20, 204],
            [14, 206],
          ],
          must: { top: 'jacket', shirt: '#f08f7a', bottom: 'pants', pants: '#4a6291' },
          face: 'calm',
          hair: 'short',
        },
        b = {
          ...a,
          at: 62,
          flip: true,
          feet: [
            [-14, 206],
            [20, 204],
          ],
          must: { top: 'turtle', shirt: '#8b9560', pants: '#a57c58' },
          hair: 'tail',
        }
      return P({ ...a, part: 'body' }) + P({ ...b, part: 'body' }) + box(0, 102, 74, 54) + P({ ...a, part: 'arms' }) + P({ ...b, part: 'arms' })
    })(),
    [-115, 0, 230, 222],
  ),
  S(
    'teach',
    '화면을 가리키며 알려 준다',
    (() => {
      const t = {
        at: 74,
        gesture: [null, { kind: 'point', angle: 168 }],
        far: [true, false],
        hands: [
          [-25, 142, -27, 114],
          [18, 114, 42, 127, 1],
        ],
        look: -4,
        up: 5,
        nod: [-2, 2],
        face: 'talk',
        hair: 'wavy',
      }
      return (
        P({ ...t, part: 'body' }) +
        P({
          ...seat,
          at: 0,
          hands: [
            [30, 133, 0, 132],
            [38, 133, 4, 132],
          ],
          up: 4,
          face: 'smile',
          hair: 'short',
          behind: chair,
        }) +
        p.desk(16, 142, 112) +
        p.laptop(40, 140) +
        P({ ...t, part: 'arms' })
      )
    })(),
    [-60, 0, 212, 222],
  ),
  S(
    'present',
    '발표하고 질문을 받는다',
    `<g transform="translate(-92 0)">${p.board(52, 24)}</g>` +
      P({
        at: -92,
        hands: [
          [-20, 132, -40, 110],
          [48, 88, 40, 112],
        ],
        gesture: [null, { kind: 'point', angle: -28 }],
        face: 'talk',
        look: 4,
        hair: 'bun',
      }) +
      P({ ...st, at: 140, flip: true, hands: [HANG, [35, 38, 30, 66]], open: 1, face: 'smile', hair: 'curly' }) +
      P({ ...st, at: 68, flip: true, hands: [HANG, HID], face: 'calm', hair: 'short' }),
    [-142, 0, 318, 222],
  ),
  S(
    'comfort',
    '위로한다',
    P({
      at: 50,
      must: { skin: '#f8cda9', hair: 'side', dye: '#7a4a2a', top: 'stripe', shirt: '#ffffff', second: '#4a6291', specs: false },
      hands: [
        [-20, 145, -21, 116],
        [24, 145, 26, 116],
      ],
      nod: [-1, 7],
      up: 4,
      look: -3,
      face: 'sad',
      hair: 'long',
    }) +
      P({
        at: -34,
        must: { skin: '#b0764b', hair: 'curly', dye: INK, specs: false, top: 'shirt', shirt: '#cfe0ff' },
        hands: [
          [-25, 142, -27, 114],
          [62, 92, 42, 114],
        ],
        gesture: [null, { kind: 'clutch', angle: 20 }],
        nod: [3, 1],
        look: 6,
        up: 2,
        face: 'smile',
        hair: 'short',
      }),
    [-90, 0, 200, 222],
  ),
  S(
    'refuse',
    '부탁을 거절한다',
    P({
      ...st,
      at: -62,
      lean: 8,
      hands: [
        [27, 120, 4, 128],
        [37, 101, 20, 122],
      ],
      gesture: [
        { kind: 'open', angle: -25 },
        { kind: 'open', angle: -35 },
      ],
      face: 'worry',
      hair: 'side',
    }) +
      P({ ...st, at: 60, flip: true, lean: -2, hands: [HANG, [29, 90, 16, 114]], open: 1, look: -2, face: 'calm', hair: 'bob' }) +
      nope(62),
    [-114, -46, 232, 268],
  ),
  S(
    'high-five',
    '하이파이브한다',
    P({
      ...st,
      at: 47,
      flip: true,
      hands: [
        [-3, 130, -22, 110],
        [41, 52, 30, 86, 1],
      ],
      gesture: [null, { kind: 'flat', angle: -86 }],
      face: 'grin',
      hair: 'curly',
    }) +
      P({ ...st, at: -47, hands: [[41, 52, 30, 86, 1], HID], gesture: [{ kind: 'flat', angle: -86 }], face: 'grin', hair: 'messy' }) +
      line('M0 26v-12M-10 30l-6 -9M10 30l6 -9'),
    [-106, 0, 212, 222],
  ),
  S(
    'pay',
    '카드로 계산한다',
    P({ ...st, at: 50, flip: true, gesture: [null, { kind: 'hold', angle: -4 }], hands: [HANG, [45, 110, 18, 116]], face: 'smile', hair: 'tail' }) +
      p.counter(-4, 122) +
      line('M78 125V108H108V125Z', { fill: '#c6cad1' }) +
      line('M83 108V96H103V108Z', w) +
      line('M83 114h4M91 114h4M99 114h4M83 119h4M91 119h4M99 119h4', { w: 2.2 }) +
      P({
        ...st,
        at: -68,
        gesture: [{ kind: 'hold', angle: -4 }],
        hands: [[38, 111, 6, 118], HID],
        face: 'smile',
        hair: 'short',
        held:
          '<g transform="translate(11 0)">' +
          line('M34 102H56Q58 102 58 104V113Q58 115 56 115H34Q32 115 32 113V104Q32 102 34 102Z', { fill: '#8fb4e8', w: 2.4 }) +
          line('M33 106H57', { w: 2.4, stroke: '#4a6291' }) +
          line('M41 109h5v3h-5z', { fill: C.yellow, w: 1 }) +
          '</g>',
      }),
    [-112, 0, 236, 222],
  ),
  S(
    'interview',
    '이야기를 듣고 받아 적는다',
    P({
      ...st,
      at: 50,
      flip: true,
      hands: [
        [27, 99, 2, 118],
        [31, 113, 10, 118],
      ],
      up: 3,
      nod: [1, 1],
      face: 'calm',
      hair: 'bun',
      held: `<g transform="rotate(-14 34 100)">${sheet(34, 100)}</g>` + p.pen(38, 111, 20, 85),
      gesture: [{ kind: 'grip', angle: 55 }],
    }) +
      P({ ...st, at: -50, hands: [[29, 103, 7, 117], HID], face: 'talk', hair: 'curly' }) +
      p.speaks(-47),
    [-106, -46, 212, 268],
  ),
  S(
    'queue',
    '줄을 서서 기다린다',
    [-120, -42, 44, 126]
      .map((x, i, all) =>
        i < 3 ? line(`M${x} 134Q${(x + all[i + 1]) / 2} 156 ${all[i + 1]} 134`, { w: 7 }) + line(`M${x} 134Q${(x + all[i + 1]) / 2} 156 ${all[i + 1]} 134`, { w: 3, stroke: '#e2604a' }) : '',
      )
      .join('') +
      [-120, -42, 44, 126].map((x) => bar(x, 130, x, 208, 5, '#c6cad1') + line(`M${x - 9} 211h18`, { w: 5 }) + line(`M${x} 127h.1`, { w: 10 })).join('') +
      P({ ...st, at: -76, hands: [[32, 84, 8, 110], HID], tilt: 7, nod: [3, 2], up: 7, face: 'calm', hair: 'short', held: p.mobile(37, 70) }) +
      P({ ...st, at: 0, hands: [HANG, HID], up: -3, face: 'doubt', hair: 'bob' }) +
      P({ ...st, at: 76, hands: [HANG, HID], face: 'calm', hair: 'short' }),
    [-132, 0, 272, 222],
  ),
]
