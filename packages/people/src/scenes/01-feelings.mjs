import { person as P, prop as p, bar } from '../figure.mjs'
import { line, INK } from '../pen.mjs'
const S = (name, ko, svg, box = [-80, 0, 160, 222]) => ({ name, ko, svg, box })
export const make = () => [
  S(
    'think',
    '생각한다',
    P({
      hands: [
        [15, 113, -27, 115, 1],
        [11, 66, 35, 107, 1],
      ],
      face: 'calm',
      look: 3,
      up: -2,
      hair: 'bob',
      shirt: 'blue',
    }) + p.thinks(0),
    [-80, -62, 160, 284],
  ),
  S(
    'doubt',
    '의심한다',
    P({
      hands: [
        [23, 107, -28, 111, 3],
        [-13, 115, 28, 114, 1],
      ],
      face: 'doubt',
      hair: 'bun',
      shirt: 'pink',
    }),
  ),
  S(
    'wonder',
    '궁금해한다',
    P({
      hands: [
        [-25, 142, -28, 114],
        [27, 29, 50, 60],
      ],
      nod: [3, 1],
      face: 'surprise',
      up: -2,
      look: -2,
      hair: 'curly',
      shirt: 'yellow',
    }) + p.q(-42, 34),
  ),
  S(
    'idea',
    '떠올린다',
    P({
      gesture: [null, { kind: 'point', angle: -88 }],
      hands: [
        [-20, 132, -40, 110],
        [40, 44, 42, 76],
      ],
      face: 'grin',
      hair: 'side',
      shirt: 'green',
    }) + p.bulb(48, -4),
    [-70, -45, 160, 267],
  ),
  S(
    'worry',
    '걱정한다',
    P({
      hands: [
        [-22, 60, -35, 106, 1],
        [22, 60, 35, 106, 1],
      ],
      face: 'worry',
      hair: 'long',
      shirt: 'violet',
    }) + p.sweat(38, 16),
  ),
  S(
    'happy',
    '기뻐한다',
    P({
      open: 2,
      hands: [
        [-42, 34, -40, 66],
        [42, 34, 40, 66],
      ],
      face: 'grin',
      hair: 'curly',
      shirt: 'yellow',
      feet: [
        [-20, 186],
        [16, 196],
      ],
    }) + line('M-22 218h44'),
  ),
  S(
    'angry',
    '화낸다',
    P({
      hands: [
        [-20, 132],
        [20, 132],
      ],
      bend: [1, -1],
      face: 'angry',
      hair: 'short',
      shirt: 'pink',
    }) +
      p.steam(-40, 30) +
      p.steam(30, 30),
  ),
  S(
    'sad',
    '실망한다',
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
      hair: 'side',
      shirt: 'blue',
    }),
  ),
  S(
    'surprise',
    '놀란다',
    P({
      hands: [
        [-31, 63, -40, 103, 1],
        [31, 63, 40, 103, 1],
      ],
      open: 2,
      face: 'surprise',
      hair: 'bob',
      shirt: 'green',
    }) + p.bang(46, 24),
  ),
  S(
    'explain',
    '설명한다',
    p.board(52, 24) +
      P({
        hands: [
          [-20, 132, -40, 110],
          [48, 88, 40, 112],
        ],
        gesture: [null, { kind: 'point', angle: -28 }],
        face: 'talk',
        look: 4,
        hair: 'bun',
        shirt: 'blue',
      }),
    [-50, 0, 178, 222],
  ),
  S(
    'work',
    '일한다',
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
      must: { top: 'tee', shirt: '#f08f7a', bottom: 'pants', pants: '#4a6291' },
      face: 'calm',
      hair: 'short',
      shirt: 'green',
      behind: p.chair(-16, 166),
    }) +
      p.desk(16, 142, 76) +
      p.laptop(46, 140),
    [-60, 20, 170, 202],
  ),
  S(
    'phone',
    '휴대폰을 본다',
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
      hair: 'long',
      shirt: 'yellow',
      held: p.mobile(45, 72),
    }),
  ),
  S(
    'read',
    '읽는다',
    P({
      hands: [
        [-26, 116, -42, 112, 1],
        [26, 116, 42, 112, 1],
      ],
      nod: [0, -1],
      up: 7,
      must: { hair: 'bob', dye: '#5b3a28' },
      face: 'calm',
      hair: 'tail',
      shirt: 'violet',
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
  ),
  S(
    'walk',
    '걷는다',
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
      hair: 'cap',
      shirt: 'blue',
    }),
  ),
  S(
    'run',
    '서두른다',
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
      must: { top: 'sweater' },
      face: 'surprise',
      hair: 'tail',
      shirt: 'pink',
    }) + p.motion(-52, 70),
    [-90, 0, 170, 222],
  ),
  S(
    'carry',
    '옮긴다',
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
      hair: 'short',
      shirt: 'green',
      held: p.box(37, 107),
    }),
    [-60, 0, 150, 222],
  ),
  S(
    'shop',
    '장을 본다',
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
      hair: 'bob',
      shirt: 'yellow',
      held: p.cart(82, 212) + bar(36, 129, 68, 129, 7, '#f08f7a'),
    }),
    [-55, 0, 187, 222],
  ),
  S(
    'search',
    '찾는다',
    P({
      lean: 7,
      hands: [
        [-14, 132, -32, 108],
        [47, 77, 38, 103, 1],
      ],
      nod: [3, 2],
      look: 5,
      face: 'doubt',
      hair: 'side',
      shirt: 'violet',
      gesture: [null, { kind: 'grip', angle: -50 }],
      held: p.glass(39, 66.5) + `<ellipse cx="30" cy="55" rx="4.2" ry="5.6" fill="${INK}"/>`,
    }),
    [-60, 0, 150, 222],
  ),
  S(
    'wait',
    '기다린다',
    P({
      hands: [
        [23, 107, -28, 111, 3],
        [-13, 115, 28, 114, 1],
      ],
      face: 'calm',
      look: 7,
      up: -5,
      hair: 'bald',
      shirt: 'green',
    }) + p.clock(50, 34),
  ),
  S(
    'love',
    '좋아한다',
    P({
      hands: [
        [-22, 112, -33, 118, 1],
        [22, 112, 33, 118, 1],
      ],
      must: { top: 'tee', shirt: '#f08f7a', bottom: 'pants', pants: '#4a6291' },
      face: 'grin',
      hair: 'long',
      shirt: 'white',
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
  ),
  S(
    'handshake',
    '합의한다',
    P({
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
      hair: 'bob',
      shirt: 'yellow',
    }) +
      P({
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
        hair: 'short',
        shirt: 'blue',
      }),
    [-104, 0, 208, 222],
  ),
  S(
    'talk',
    '대화한다',
    P({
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
      hair: 'curly',
      shirt: 'green',
    }) +
      P({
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
        hair: 'bun',
        shirt: 'pink',
      }) +
      p.speaks(-39),
    [-100, -46, 200, 268],
  ),
  S(
    'meet',
    '회의한다',
    P({
      at: -84,
      legs: false,
      hip: [0, 152],
      look: 4,
      face: 'talk',
      hair: 'side',
      shirt: 'blue',
      hands: [
        [-9, 143, -27, 125, 1],
        [35, 98, 28, 125, 1],
      ],
      part: 'body',
    }) +
      P({
        at: 0,
        legs: false,
        hip: [0, 146],
        face: 'smile',
        hair: 'long',
        shirt: 'yellow',
        hands: [
          [-7, 140, -27, 119, 1],
          [7, 140, 27, 119, 1],
        ],
        part: 'body',
      }) +
      P({
        at: 84,
        legs: false,
        hip: [0, 152],
        look: -4,
        face: 'calm',
        hair: 'short',
        shirt: 'green',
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
        at: -84,
        legs: false,
        hip: [0, 152],
        look: 4,
        face: 'talk',
        hair: 'side',
        shirt: 'blue',
        hands: [
          [-9, 143, -27, 125, 1],
          [35, 98, 28, 125, 1],
        ],
        part: 'arms',
      }) +
      P({
        at: 0,
        legs: false,
        hip: [0, 146],
        face: 'smile',
        hair: 'long',
        shirt: 'yellow',
        hands: [
          [-7, 140, -27, 119, 1],
          [7, 140, 27, 119, 1],
        ],
        part: 'arms',
      }) +
      P({
        at: 84,
        legs: false,
        hip: [0, 152],
        look: -4,
        face: 'calm',
        hair: 'short',
        shirt: 'green',
        hands: [
          [-10, 144, -27, 125, 1],
          [10, 143, 27, 125, 1],
        ],
        part: 'arms',
      }),
    [-138, 0, 276, 222],
  ),
  S(
    'argue',
    '다툰다',
    P({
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
      hair: 'short',
      shirt: 'pink',
    }) +
      P({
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
        hair: 'tail',
        shirt: 'violet',
      }) +
      line('M4 14l-9 14h12l-9 14', { w: 4 }),
    [-100, 0, 200, 222],
  ),
]
