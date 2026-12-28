import { type Scene, scene } from '../scene.ts'
import { clothes, colors, hairColors, palette } from '@chatdraw/colors'
import { prop as p } from '../props.ts'
import { bar, line } from '../pen.ts'
export const scenes: Scene[] = [
  scene({
    name: 'think',
    ko: '생각한다',
    en: 'Thinking',
    zh: '思考',
    box: [-80, -62, 160, 284],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [15, 113], elbow: [-27, 115] },
          { hand: [11, 66], elbow: [35, 107] },
        ],
        face: 'calm',
        look: 3,
        up: -2,
      }) + p.thinks(0),
  }),
  scene({
    name: 'doubt',
    ko: '의심한다',
    en: 'Having doubts',
    zh: '怀疑',
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [25, 101], elbow: [-29, 112], shape: 'wrap', onTop: true },
          { hand: [-15, 117], elbow: [29, 114] },
        ],
        face: 'doubt',
      }),
  }),
  scene({
    name: 'wonder',
    ko: '궁금해한다',
    en: 'Wondering',
    zh: '感到好奇',
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-25, 142], elbowNear: [-28, 114] },
          { hand: [22, 32], elbow: [47, 60] },
        ],
        nod: [3, 1],
        face: 'surprise',
        up: -2,
        look: -2,
      }) + p.q(-42, 34),
  }),
  scene({
    name: 'idea',
    ko: '떠올린다',
    en: 'Having an idea',
    zh: '想到主意',
    box: [-70, -45, 160, 267],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-20, 132], elbowNear: [-40, 110] },
          { hand: [40, 44], elbowNear: [42, 76], shape: 'point', angle: -88 },
        ],
        face: 'grin',
      }) + p.bulb(48, -4),
  }),
  scene({
    name: 'worry',
    ko: '걱정한다',
    en: 'Worrying',
    zh: '担心',
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-22, 60], elbow: [-35, 106] },
          { hand: [22, 60], elbow: [35, 106] },
        ],
        face: 'worry',
      }) + p.sweat(38, 16),
  }),
  scene({
    name: 'happy',
    ko: '기뻐한다',
    en: 'Jumping for joy',
    zh: '开心',
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-42, 34], elbowNear: [-40, 66], shape: 'open' },
          { hand: [42, 34], elbowNear: [40, 66], shape: 'open' },
        ],
        face: 'grin',
        feet: [
          [-20, 186],
          [16, 196],
        ],
      }) + line('M-22 218h44'),
  }),
  scene({
    name: 'angry',
    ko: '화낸다',
    en: 'Getting angry',
    zh: '生气',
    draw: ({ person }) =>
      person({
        arms: [
          [-20, 132],
          [20, 132],
        ],
        face: 'angry',
      }) +
      p.steam(-40, 30) +
      p.steam(30, 30),
  }),
  scene({
    name: 'sad',
    ko: '실망한다',
    en: 'Feeling let down',
    zh: '失望',
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-20, 146], elbowNear: [-20, 116] },
          { hand: [26, 146], elbowNear: [28, 116] },
        ],
        lean: 4,
        nod: [1, 4],
        face: 'sad',
        up: 4,
        look: 2,
      }),
  }),
  scene({
    name: 'surprise',
    ko: '놀란다',
    en: 'Being surprised',
    zh: '吃惊',
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-31, 63], elbow: [-40, 103], shape: 'open' },
          { hand: [31, 63], elbow: [40, 103], shape: 'open' },
        ],
        face: 'surprise',
      }) + p.bang(46, 24),
  }),
  scene({
    name: 'explain',
    ko: '설명한다',
    en: 'Explaining',
    zh: '讲解',
    box: [-50, 0, 178, 222],
    draw: ({ person }) =>
      p.board(52, 24) +
      person({
        arms: [
          { hand: [-20, 132], elbowNear: [-40, 110] },
          { hand: [48, 88], elbowNear: [40, 112], shape: 'point', angle: -28 },
        ],
        face: 'talk',
        look: 4,
      }),
  }),
  scene({
    name: 'work',
    ko: '일한다',
    en: 'Working',
    zh: '工作',
    looks: { person: { top: 'tee', shirt: clothes.coral, bottom: 'pants', pants: clothes.navy } },
    box: [-60, 20, 170, 202],
    draw: ({ person }) =>
      person({
        hip: [-14, 158],
        lean: 5,
        side: true,
        arms: [
          { hand: [27, 135], elbowNear: [0, 132] },
          { hand: [43, 131], elbowNear: [6, 130] },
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
  }),
  scene({
    name: 'phone',
    ko: '휴대폰을 본다',
    en: 'Using a phone',
    zh: '看手机',
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-25, 142], elbowNear: [-27, 114] },
          { hand: [43, 85], elbow: [38, 114], shape: 'grip', angle: 90 },
        ],
        nod: [2, 1],
        up: 7,
        tilt: 5,
        look: 6,
        face: 'smile',
        held: p.mobile(45, 72),
      }),
  }),
  scene({
    name: 'read',
    ko: '읽는다',
    en: 'Reading',
    zh: '阅读',
    looks: { person: { hair: 'bob', dye: hairColors.darkBrown } },
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-26, 116], elbow: [-42, 112] },
          { hand: [26, 116], elbow: [42, 112] },
        ],
        nod: [0, -1],
        up: 7,
        face: 'calm',
        over:
          p.book(0, 107) +
          person.hands([
            { at: [-27, 117], shape: 'clutch', angle: -10 },
            { at: [27, 117], shape: 'clutch', angle: 190 },
          ]),
      }),
  }),
  scene({
    name: 'walk',
    ko: '걷는다',
    en: 'Walking',
    zh: '走路',
    draw: ({ person }) =>
      person({
        lean: 3,
        side: true,
        arms: [
          { hand: [-20, 137], elbowNear: [-17, 112] },
          { hand: [38, 133], elbowNear: [24, 108] },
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
  }),
  scene({
    name: 'run',
    ko: '서두른다',
    en: 'Hurrying',
    zh: '赶路',
    looks: { person: { top: 'sweater' } },
    box: [-90, 0, 170, 222],
    draw: ({ person }) =>
      person({
        lean: 14,
        side: true,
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
        face: 'surprise',
      }) + p.motion(-52, 70),
  }),
  scene({
    name: 'carry',
    ko: '옮긴다',
    en: 'Carrying a box',
    zh: '搬东西',
    box: [-60, 0, 150, 222],
    draw: ({ person }) =>
      person({
        lean: -4,
        side: true,
        arms: [
          { hand: [30, 125], elbowNear: [4, 116], shape: 'clutch', angle: -12 },
          { hand: [43, 125], elbowNear: [8, 116] },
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
  }),
  scene({
    name: 'shop',
    ko: '장을 본다',
    en: 'Shopping for groceries',
    zh: '买菜',
    box: [-55, 0, 187, 222],
    draw: ({ person }) =>
      person({
        lean: 5,
        side: true,
        arms: [
          { hand: [45, 127], elbowNear: [10, 119], shape: 'grip', angle: 0 },
          { hand: [58, 127], elbowNear: [24, 118], shape: 'grip', angle: 0 },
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
  }),
  scene({
    name: 'search',
    ko: '찾는다',
    en: 'Searching',
    zh: '查找',
    box: [-60, 0, 150, 222],
    draw: ({ person }) =>
      person({
        lean: 7,
        arms: [
          { hand: [-14, 132], elbowNear: [-32, 108] },
          { hand: [47, 77], elbow: [38, 103], shape: 'grip', angle: -50 },
        ],
        nod: [3, 2],
        look: 5,
        face: 'doubt',
        held: p.glass(39, 66.5) + `<ellipse cx="30" cy="55" rx="4.2" ry="5.6" fill="${colors.outline}"/>`,
      }),
  }),
  scene({
    name: 'wait',
    ko: '기다린다',
    en: 'Waiting',
    zh: '等待',
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [25, 101], elbow: [-29, 112], shape: 'wrap', onTop: true },
          { hand: [-15, 117], elbow: [29, 114] },
        ],
        face: 'calm',
        look: 7,
        up: -5,
      }) + p.clock(50, 34),
  }),
  scene({
    name: 'love',
    ko: '좋아한다',
    en: 'Loving it',
    zh: '喜欢',
    looks: { person: { top: 'tee', shirt: clothes.coral, bottom: 'pants', pants: clothes.navy } },
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-22, 112], elbow: [-46, 119] },
          { hand: [22, 112], elbow: [46, 119] },
        ],
        face: 'grin',
        over:
          '<g transform="translate(0 100) scale(1.55)">' +
          p.heart(0, 0, palette.red[100], 1.95) +
          '</g>' +
          person.hands([
            { at: [-21, 112], shape: 'clutch', angle: -25 },
            { at: [21, 112], shape: 'clutch', angle: 205 },
          ]),
      }),
  }),
  scene({
    name: 'handshake',
    ko: '합의한다',
    en: 'Shaking hands',
    zh: '握手达成一致',
    people: ['one', 'other'],
    box: [-104, 0, 208, 222],
    draw: ({ one, other }) =>
      other({
        at: 47,
        flip: true,
        side: true,
        lean: 2,
        arms: [
          { hand: [-10, 145], elbowNear: [-13, 117] },
          { hand: [42, 111], elbow: [24, 119], shoulder: 11, shape: 'flat', angle: -10 },
        ],
        far: [false, true],
        feet: [
          [-9, 206],
          [8, 206],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        look: 5,
        face: 'smile',
      }) +
      one({
        at: -47,
        side: true,
        lean: 2,
        arms: [
          { hand: [-7, 145], elbowNear: [-11, 117] },
          { hand: [45, 110], elbow: [24, 119], shoulder: 11, shape: 'clutch', angle: -2, onTop: true },
        ],
        far: [false, true],
        feet: [
          [-9, 206],
          [8, 206],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        look: 5,
        face: 'smile',
      }),
  }),
  scene({
    name: 'talk',
    ko: '대화한다',
    en: 'Talking',
    zh: '交谈',
    people: ['speaker', 'listener'],
    box: [-100, -46, 200, 268],
    draw: ({ speaker, listener }) =>
      speaker({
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
        arms: [{ hand: [31, 100], elbowNear: [9, 117] }, 'rest'],
        face: 'talk',
      }) +
      listener({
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
        arms: [
          { hand: [-10, 145], elbowNear: [-13, 117] },
          { hand: [34, 108], elbow: [22, 107] },
        ],
        face: 'smile',
      }) +
      p.speaks(-39),
  }),
  scene({
    name: 'meet',
    ko: '회의한다',
    en: 'Having a meeting',
    zh: '开会',
    people: ['speaker', 'listener', 'colleague'],
    box: [-138, 0, 276, 222],
    draw: ({ speaker, listener, colleague }) =>
      speaker.body({
        at: -84,
        legs: false,
        hip: [0, 152],
        look: 4,
        face: 'talk',
        arms: [
          { hand: [-9, 143], elbow: [-27, 125] },
          { hand: [35, 98], elbow: [28, 125] },
        ],
      }) +
      listener.body({
        at: 0,
        legs: false,
        hip: [0, 146],
        face: 'smile',
        arms: [
          { hand: [-7, 140], elbow: [-27, 119] },
          { hand: [7, 140], elbow: [27, 119] },
        ],
      }) +
      colleague.body({
        at: 84,
        legs: false,
        hip: [0, 152],
        look: -4,
        face: 'calm',
        arms: [
          { hand: [-12, 139], elbow: [-28, 121], shape: 'grip', angle: -60 },
          { hand: [10, 143], elbow: [27, 125] },
        ],
      }) +
      p.table(132) +
      p.paper(61, 147) +
      line('M54 144h7M52 148h7', { w: 1.6 }) +
      p.pen(66, 149, 78, 128) +
      p.cup(-42, 146) +
      speaker.arms({
        at: -84,
        legs: false,
        hip: [0, 152],
        look: 4,
        face: 'talk',
        arms: [
          { hand: [-9, 143], elbow: [-27, 125] },
          { hand: [35, 98], elbow: [28, 125] },
        ],
      }) +
      listener.arms({
        at: 0,
        legs: false,
        hip: [0, 146],
        face: 'smile',
        arms: [
          { hand: [-7, 140], elbow: [-27, 119] },
          { hand: [7, 140], elbow: [27, 119] },
        ],
      }) +
      colleague.arms({
        at: 84,
        legs: false,
        hip: [0, 152],
        look: -4,
        face: 'calm',
        arms: [
          { hand: [-12, 139], elbow: [-28, 121], shape: 'grip', angle: -60 },
          { hand: [10, 143], elbow: [27, 125] },
        ],
      }),
  }),
  scene({
    name: 'argue',
    ko: '다툰다',
    en: 'Arguing',
    zh: '争吵',
    people: ['one', 'other'],
    box: [-100, 0, 200, 222],
    draw: ({ one, other }) =>
      one({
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
        arms: [{ hand: [34, 87], elbowNear: [13, 115] }, 'rest'],
        face: 'angry',
      }) +
      other({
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
        arms: [
          { hand: [-3, 132], elbowNear: [-24, 111] },
          { hand: [34, 89], elbowNear: [13, 115] },
        ],
        face: 'angry',
      }) +
      line('M4 14l-9 14h12l-9 14', { w: 4 }),
  }),
]
