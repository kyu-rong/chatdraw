import type { Scene } from '../scene.ts'
import { clothes, colors, hairColors, palette } from '@chatdraw/colors'
import { person as P } from '../body/person.ts'
import { prop as p } from '../props.ts'
import { bar, line } from '../pen.ts'
export const scenes: Scene[] = [
  {
    name: 'think',
    ko: '생각한다',
    en: 'Thinking',
    zh: '思考',
    box: [-80, -62, 160, 284],
    draw: () =>
      P({
        hands: [
          [15, 113, -27, 115, 1],
          [11, 66, 35, 107, 1],
        ],
        face: 'calm',
        look: 3,
        up: -2,
      }) + p.thinks(0),
  },
  {
    name: 'doubt',
    ko: '의심한다',
    en: 'Having doubts',
    zh: '怀疑',
    draw: () =>
      P({
        hands: [
          [23, 107, -28, 111, 3],
          [-13, 115, 28, 114, 1],
        ],
        face: 'doubt',
      }),
  },
  {
    name: 'wonder',
    ko: '궁금해한다',
    en: 'Wondering',
    zh: '感到好奇',
    draw: () =>
      P({
        hands: [
          [-25, 142, -28, 114],
          [27, 29, 50, 60],
        ],
        nod: [3, 1],
        face: 'surprise',
        up: -2,
        look: -2,
      }) + p.q(-42, 34),
  },
  {
    name: 'idea',
    ko: '떠올린다',
    en: 'Having an idea',
    zh: '想到主意',
    box: [-70, -45, 160, 267],
    draw: () =>
      P({
        gesture: [null, { kind: 'point', angle: -88 }],
        hands: [
          [-20, 132, -40, 110],
          [40, 44, 42, 76],
        ],
        face: 'grin',
      }) + p.bulb(48, -4),
  },
  {
    name: 'worry',
    ko: '걱정한다',
    en: 'Worrying',
    zh: '担心',
    draw: () =>
      P({
        hands: [
          [-22, 60, -35, 106, 1],
          [22, 60, 35, 106, 1],
        ],
        face: 'worry',
      }) + p.sweat(38, 16),
  },
  {
    name: 'happy',
    ko: '기뻐한다',
    en: 'Jumping for joy',
    zh: '开心',
    draw: () =>
      P({
        open: 2,
        hands: [
          [-42, 34, -40, 66],
          [42, 34, 40, 66],
        ],
        face: 'grin',
        feet: [
          [-20, 186],
          [16, 196],
        ],
      }) + line('M-22 218h44'),
  },
  {
    name: 'angry',
    ko: '화낸다',
    en: 'Getting angry',
    zh: '生气',
    draw: () =>
      P({
        hands: [
          [-20, 132],
          [20, 132],
        ],
        face: 'angry',
      }) +
      p.steam(-40, 30) +
      p.steam(30, 30),
  },
  {
    name: 'sad',
    ko: '실망한다',
    en: 'Feeling let down',
    zh: '失望',
    draw: () =>
      P({
        hands: [
          [-20, 146, -20, 116],
          [26, 146, 28, 116],
        ],
        lean: 4,
        nod: [1, 4],
        face: 'sad',
        up: 4,
        look: 2,
      }),
  },
  {
    name: 'surprise',
    ko: '놀란다',
    en: 'Being surprised',
    zh: '吃惊',
    draw: () =>
      P({
        hands: [
          [-31, 63, -40, 103, 1],
          [31, 63, 40, 103, 1],
        ],
        open: 2,
        face: 'surprise',
      }) + p.bang(46, 24),
  },
  {
    name: 'explain',
    ko: '설명한다',
    en: 'Explaining',
    zh: '讲解',
    box: [-50, 0, 178, 222],
    draw: () =>
      p.board(52, 24) +
      P({
        hands: [
          [-20, 132, -40, 110],
          [48, 88, 40, 112],
        ],
        gesture: [null, { kind: 'point', angle: -28 }],
        face: 'talk',
        look: 4,
      }),
  },
  {
    name: 'work',
    ko: '일한다',
    en: 'Working',
    zh: '工作',
    looks: { person: { top: 'tee', shirt: clothes.coral, bottom: 'pants', pants: clothes.navy } },
    box: [-60, 20, 170, 202],
    draw: () =>
      P({
        hip: [-14, 158],
        lean: 5,
        side: true,
        hands: [
          [30, 133, 0, 132],
          [38, 133, 4, 132],
        ],
        far: [false, true],
        feet: [
          [3, 206],
          [13, 206],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        look: 5,
        up: 1,

        face: 'calm',
        behind: p.chair(-16, 166),
      }) +
      p.desk(16, 142, 76) +
      p.laptop(46, 140),
  },
  {
    name: 'phone',
    ko: '휴대폰을 본다',
    en: 'Using a phone',
    zh: '看手机',
    draw: () =>
      P({
        hands: [
          [-25, 142, -27, 114],
          [43, 85, 38, 114, 1],
        ],
        gesture: [null, { kind: 'grip', angle: 90 }],
        nod: [2, 1],
        up: 7,
        tilt: 5,
        look: 6,
        face: 'smile',
        held: p.mobile(45, 72),
      }),
  },
  {
    name: 'read',
    ko: '읽는다',
    en: 'Reading',
    zh: '阅读',
    looks: { person: { hair: 'bob', dye: hairColors.darkBrown } },
    draw: () =>
      P({
        hands: [
          [-26, 116, -42, 112, 1],
          [26, 116, 42, 112, 1],
        ],
        nod: [0, -1],
        up: 7,

        face: 'calm',
        over:
          p.book(0, 107) +
          P({
            hands: [
              [0, 0],
              [0, 0],
            ],
            part: 'grips',
            grips: [
              [-27, 117, { kind: 'clutch', angle: -10 }],
              [27, 117, { kind: 'clutch', angle: 190 }],
            ],
          }),
      }),
  },
  {
    name: 'walk',
    ko: '걷는다',
    en: 'Walking',
    zh: '走路',
    draw: () =>
      P({
        lean: 3,
        side: true,
        hands: [
          [-20, 137, -17, 112],
          [38, 133, 24, 108],
        ],
        far: [false, true],
        feet: [
          [-26, 198.5],
          [24, 206],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        look: 5,
        face: 'smile',
      }),
  },
  {
    name: 'run',
    ko: '서두른다',
    en: 'Hurrying',
    zh: '赶路',
    looks: { person: { top: 'sweater' } },
    box: [-90, 0, 170, 222],
    draw: () =>
      P({
        lean: 14,
        side: true,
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

        face: 'surprise',
      }) + p.motion(-52, 70),
  },
  {
    name: 'carry',
    ko: '옮긴다',
    en: 'Carrying a box',
    zh: '搬东西',
    box: [-60, 0, 150, 222],
    draw: () =>
      P({
        lean: -4,
        side: true,
        gesture: [{ kind: 'clutch', angle: -12 }, null],
        hands: [
          [30, 125, 4, 116],
          [43, 125, 8, 116],
        ],
        far: [false, true],
        feet: [
          [-20, 206],
          [18, 206],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        look: 4,
        face: 'calm',
        held: p.box(37, 107),
      }),
  },
  {
    name: 'shop',
    ko: '장을 본다',
    en: 'Shopping for groceries',
    zh: '买菜',
    box: [-55, 0, 187, 222],
    draw: () =>
      P({
        lean: 5,
        side: true,
        hands: [
          [45, 127, 10, 119],
          [58, 127, 24, 118],
        ],
        gesture: [
          { kind: 'grip', angle: 0 },
          { kind: 'grip', angle: 0 },
        ],
        far: [false, true],
        feet: [
          [-22, 204],
          [14, 206],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        look: 5,
        face: 'smile',
        held: p.cart(82, 212) + bar(36, 129, 68, 129, 7, palette.red[300]),
      }),
  },
  {
    name: 'search',
    ko: '찾는다',
    en: 'Searching',
    zh: '查找',
    box: [-60, 0, 150, 222],
    draw: () =>
      P({
        lean: 7,
        hands: [
          [-14, 132, -32, 108],
          [47, 77, 38, 103, 1],
        ],
        nod: [3, 2],
        look: 5,
        face: 'doubt',
        gesture: [null, { kind: 'grip', angle: -50 }],
        held: p.glass(39, 66.5) + `<ellipse cx="30" cy="55" rx="4.2" ry="5.6" fill="${colors.outline}"/>`,
      }),
  },
  {
    name: 'wait',
    ko: '기다린다',
    en: 'Waiting',
    zh: '等待',
    draw: () =>
      P({
        hands: [
          [23, 107, -28, 111, 3],
          [-13, 115, 28, 114, 1],
        ],
        face: 'calm',
        look: 7,
        up: -5,
      }) + p.clock(50, 34),
  },
  {
    name: 'love',
    ko: '좋아한다',
    en: 'Loving it',
    zh: '喜欢',
    looks: { person: { top: 'tee', shirt: clothes.coral, bottom: 'pants', pants: clothes.navy } },
    draw: () =>
      P({
        hands: [
          [-22, 112, -33, 118, 1],
          [22, 112, 33, 118, 1],
        ],

        face: 'grin',
        over:
          '<g transform="translate(0 100) scale(1.55)">' +
          p.heart(0, 0).replace('stroke-width="3"', 'stroke-width="1.95"') +
          '</g>' +
          P({
            hands: [
              [0, 0],
              [0, 0],
            ],
            part: 'grips',
            grips: [
              [-21, 112, { kind: 'clutch', angle: -25 }],
              [21, 112, { kind: 'clutch', angle: 205 }],
            ],
          }),
      }),
  },
  {
    name: 'handshake',
    ko: '합의한다',
    en: 'Shaking hands',
    zh: '握手达成一致',
    people: ['one', 'other'],
    box: [-104, 0, 208, 222],
    draw: () =>
      P({
        who: 'other',
        at: 47,
        flip: true,
        side: true,
        lean: 2,
        gesture: [null, { kind: 'flat', angle: -10 }],
        far: [false, true],
        hands: [
          [-10, 145, -13, 117],
          [42, 111, 24, 119, 1, 11],
        ],
        feet: [
          [-9, 206],
          [8, 206],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        look: 5,
        face: 'smile',
      }) +
      P({
        who: 'one',
        at: -47,
        side: true,
        lean: 2,
        top1: true,
        gesture: [null, { kind: 'clutch', angle: -2 }],
        far: [false, true],
        hands: [
          [-7, 145, -11, 117],
          [45, 110, 24, 119, 1, 11],
        ],
        feet: [
          [-9, 206],
          [8, 206],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        look: 5,
        face: 'smile',
      }),
  },
  {
    name: 'talk',
    ko: '대화한다',
    en: 'Talking',
    zh: '交谈',
    people: ['speaker', 'listener'],
    box: [-100, -46, 200, 268],
    draw: () =>
      P({
        who: 'speaker',
        at: -42,
        side: true,
        lean: 2,
        far: [false, true],
        feet: [
          [-9, 206],
          [8, 206],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        look: 5,
        hands: [[31, 100, 9, 117], 'rest'],
        face: 'talk',
      }) +
      P({
        who: 'listener',
        at: 42,
        flip: true,
        side: true,
        lean: 2,
        far: [false, true],
        feet: [
          [-9, 206],
          [8, 206],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        look: 5,
        hands: [
          [-10, 145, -13, 117],
          [34, 108, 22, 107, 1],
        ],
        face: 'smile',
      }) +
      p.speaks(-39),
  },
  {
    name: 'meet',
    ko: '회의한다',
    en: 'Having a meeting',
    zh: '开会',
    people: ['speaker', 'listener', 'colleague'],
    box: [-138, 0, 276, 222],
    draw: () =>
      P({
        who: 'speaker',
        at: -84,
        legs: false,
        hip: [0, 152],
        look: 4,
        face: 'talk',
        hands: [
          [-9, 143, -27, 125, 1],
          [35, 98, 28, 125, 1],
        ],
        part: 'body',
      }) +
      P({
        who: 'listener',
        at: 0,
        legs: false,
        hip: [0, 146],
        face: 'smile',
        hands: [
          [-7, 140, -27, 119, 1],
          [7, 140, 27, 119, 1],
        ],
        part: 'body',
      }) +
      P({
        who: 'colleague',
        at: 84,
        legs: false,
        hip: [0, 152],
        look: -4,
        face: 'calm',
        hands: [
          [-10, 144, -27, 125, 1],
          [10, 143, 27, 125, 1],
        ],
        part: 'body',
      }) +
      p.table(132) +
      p.paper(54, 147) +
      line('M46 144h9M44 148h8', { w: 1.6 }) +
      p.pen(66, 149, 78, 128) +
      p.cup(-42, 146) +
      P({
        who: 'speaker',
        at: -84,
        legs: false,
        hip: [0, 152],
        look: 4,
        face: 'talk',
        hands: [
          [-9, 143, -27, 125, 1],
          [35, 98, 28, 125, 1],
        ],
        part: 'arms',
      }) +
      P({
        who: 'listener',
        at: 0,
        legs: false,
        hip: [0, 146],
        face: 'smile',
        hands: [
          [-7, 140, -27, 119, 1],
          [7, 140, 27, 119, 1],
        ],
        part: 'arms',
      }) +
      P({
        who: 'colleague',
        at: 84,
        legs: false,
        hip: [0, 152],
        look: -4,
        face: 'calm',
        hands: [
          [-10, 144, -27, 125, 1],
          [10, 143, 27, 125, 1],
        ],
        part: 'arms',
      }),
  },
  {
    name: 'argue',
    ko: '다툰다',
    en: 'Arguing',
    zh: '争吵',
    people: ['one', 'other'],
    box: [-100, 0, 200, 222],
    draw: () =>
      P({
        who: 'one',
        at: -46,
        side: true,
        lean: 4,
        far: [false, true],
        feet: [
          [-9, 206],
          [8, 206],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        look: 5,
        hands: [[34, 87, 13, 115], 'rest'],
        face: 'angry',
      }) +
      P({
        who: 'other',
        at: 46,
        flip: true,
        side: true,
        lean: 4,
        far: [false, true],
        feet: [
          [-9, 206],
          [8, 206],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        look: 5,
        hands: [
          [-3, 132, -24, 111],
          [34, 89, 13, 115],
        ],
        face: 'angry',
      }) +
      line('M4 14l-9 14h12l-9 14', { w: 4 }),
  },
]
