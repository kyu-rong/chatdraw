import type { TopName } from '../clothes/tops.ts'
import type { Scene } from '../scene.ts'
import type { Must, Pose } from '../body/pose.ts'
import { clothes, colors, hairColors, palette, skins } from '@chatdraw/colors'
import { lookOf } from '../cast.ts'
import { person as P } from '../body/person.ts'
import { prop as p } from '../props.ts'
import { w, f, st, HANG, HID, step, L, R, ring, g } from './kit.ts'
import { bar, line } from '../pen.ts'

/** Head gear, drawn in the coordinates of a head whose middle is at x, y */
const hardhat = (x: number, y: number, c = colors.helmet) =>
  g(x, y, line('M-22 -5Q-23 -27 0 -28Q23 -27 22 -5Z', f(c)) + line('M-26 -5H28', { w: 7 }) + line('M-25 -5H27', { w: 2.4, stroke: c }) + line('M-4 -27V-8M4 -27V-8', { w: 2 }))
const cap = (x: number, y: number, c: string, badge = '') =>
  g(x, y, line('M-22 -8Q-26 -26 0 -27Q26 -26 22 -8Z', f(c)) + line('M-20 -8H27', { w: 7 }) + line('M-19 -8H26', { w: 2.2, stroke: colors.darkPlastic }) + badge)
const badge = line('M2 -21l2 4l4 .5l-3 3l1 4l-4 -2l-4 2l1 -4l-3 -3l4 -.5z', { fill: colors.gold, w: 1.6 })
const vestOn = (x = 0) =>
  line(`M${x - 19} 84L${x - 7} 80L${x - 4} 100V141H${x - 17}ZM${x + 19} 84L${x + 7} 80L${x + 4} 100V141H${x + 17}Z`, { fill: palette.yellow[50], w: 2.6 }) +
  line(`M${x - 17.5} 122H${x - 4}M${x + 4} 122H${x + 17.5}`, { w: 4, stroke: colors.metal, cap: 'butt' })
const uni = (top: TopName, shirt: string, pants: string): Must => ({ top, shirt, bottom: 'pants', pants })
export const scenes: Scene[] = [
  {
    name: 'build',
    ko: '망치로 못을 박는다',
    en: 'Hammering a nail',
    zh: '用锤子钉钉子',
    looks: { person: { bottom: 'pants', top: 'turtle', shirt: clothes.orange } },
    box: [-60, 0, 174, 222],
    draw: () =>
      bar(56, 142, 52, 210, 7, colors.wood) +
      bar(94, 142, 98, 210, 7, colors.wood) +
      line('M44 128H106V138H44Z', f(colors.lightWood)) +
      line('M50 104H100V128H50Z', f(colors.wood)) +
      line('M56 112h30M60 120h34', { w: 1.8, stroke: colors.lightWood }) +
      line('M80 104V93M76 93h8', { w: 3 }) +
      P({
        ...st,
        at: -20,
        lean: 5,
        whole: true,
        hands: [
          [41, 80, 15, 112, 1],
          [70, 108, 38, 116, 1, 6],
        ],
        gesture: [
          { kind: 'grip', angle: -50 },
          { kind: 'clutch', angle: 20 },
        ],
        up: 5,
        face: 'calm',
        must: { hat: true },
        held: hardhat(4, 48) + bar(29, 95, 62, 55, 5.5, colors.wood) + g(63, 54, line('M-5 -5Q-6 -15 4 -19Q1 -11 5 -5V7H8V14H-8V7H-5Z', f(colors.darkPlastic)), -140 + 90),
      }),
  },
  {
    name: 'farm',
    ko: '밭을 맨다',
    en: 'Working in a field',
    zh: '锄地',
    looks: { person: { bottom: 'pants' } },
    box: [-78, 0, 190, 222],
    draw: () =>
      line('M-72 208Q-54 200 -36 206T0 207T40 207T80 206T106 206V216H-72Z', f(palette.brown[300])) +
      (
        [
          [66, 1],
          [94, 0.9],
        ] as const
      )
        .map(([x, k]) => g(x, 209, line('M0 0V-18', { w: 3 }) + line('M0 -9Q-14 -11 -13 -23Q-1 -21 0 -9ZM0 -13Q12 -15 12 -27Q1 -25 0 -13Z', f(colors.grass)), 0, k))
        .join('') +
      P({
        ...st,
        at: -24,
        lean: 14,
        hip: [-6, 140],
        nod: [3, 4],
        up: 5,
        feet: [
          [-20, 202],
          [12, 204],
        ],
        hands: [
          [42, 128, 20, 126, 1],
          [35, 106, 30, 122, 1, 9],
        ],
        gesture: [
          { kind: 'grip', angle: 66 },
          { kind: 'grip', angle: 66 },
        ],
        top1: true,
        face: 'smile',

        held: bar(28, 86, 64, 195, 5, colors.wood) + line('M70 188Q58 190 48 201L46 212L58 205Q66 200 72 196Z', f(colors.darkPlastic)),
        over:
          line('M-20 42Q12 30 46 42Q50 47 40 47H-14Q-25 47 -20 42Z', f(palette.yellow[200])) +
          line('M-9 41Q-9 18 13 18T35 41Z', f(palette.yellow[200])) +
          line('M-8 37Q13 43 34 37', { w: 3, stroke: palette.red[300] }),
      }),
  },
  {
    name: 'firefight',
    ko: '불을 끈다',
    en: 'Putting out a fire',
    zh: '灭火',
    box: [-92, 0, 214, 222],
    draw: () =>
      g(
        84,
        204,
        line('M-160 11H34', { w: 3 }) +
          line('M0 0Q-34 -4 -28 -36Q-24 -50 -14 -60Q-12 -46 -4 -44Q-10 -72 12 -92Q12 -70 24 -58Q36 -42 32 -22Q28 -2 0 0Z', f(palette.orange[300])) +
          line('M2 -4Q-16 -8 -12 -26Q-6 -38 2 -44Q4 -32 14 -26Q20 -8 2 -4Z', f(palette.yellow[100])) +
          line('M-24 -8H26V11H-24Z', f(colors.darkWood)) +
          line('M-24 1H26M-8 -8V1M10 1V11', { w: 2 }),
      ) +
      P({
        ...st,
        at: -46,
        lean: -2,
        feet: [
          [-20, 204],
          [16, 206],
        ],
        hands: [
          [38, 116, 14, 122],
          [25, 130, 24, 128, 1, 9],
        ],
        gesture: [
          { kind: 'grip', angle: -45 },
          { kind: 'grip', angle: -45 },
        ],
        top1: true,
        face: 'calm',
        must: { ...uni('shirt', palette.yellow[400], palette.yellow[400]), hat: true },
        held:
          line('M-15 116H14M-14 133H13', { w: 7, cap: 'butt' }) +
          line('M-15 116H14M-14 133H13', { w: 4, stroke: palette.yellow[50], cap: 'butt' }) +
          line('M22 134Q2 150 -14 170T-40 208', { w: 9 }) +
          line('M22 134Q2 150 -14 170T-40 208', { w: 3.4, stroke: colors.fire }) +
          bar(22, 132, 46, 108, 8, colors.darkPlastic) +
          g(
            3.5,
            48,
            line('M-22 -4Q-23 -27 0 -28Q23 -27 22 -4Z', f(colors.fire)) +
              line('M-34 -3Q-26 -7 -20 -5H28', { w: 7 }) +
              line('M-32 -3Q-26 -6 -20 -5H27', { w: 2.6, stroke: colors.fire }) +
              ring(8, -15, 5, palette.yellow[100]),
          ),
      }) +
      line('M2 103Q32 84 66 112L92 146Q76 158 60 150Q42 118 4 111Z', { fill: colors.water, w: 2.8, stroke: colors.waterEdge }) +
      line('M14 101Q36 96 58 118L72 140', { w: 2.4, stroke: palette.white }) +
      (
        [
          [54, 154, 7],
          [68, 160, 9],
          [84, 156, 9],
          [97, 148, 7],
        ] as const
      )
        .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${palette.sky[100]}" stroke="${colors.waterEdge}" stroke-width="2.6"/>`)
        .join(''),
  },
  {
    name: 'repair',
    ko: '기계를 고친다',
    en: 'Repairing a machine',
    zh: '修理机器',
    looks: { person: { bottom: 'pants', top: 'tee', shirt: clothes.teal, pants: clothes.navy } },
    box: [-58, 0, 172, 222],
    draw: () =>
      line('M34 122H106V206H34Z', f(colors.metal)) +
      line('M40 128H100V178H40Z', { fill: palette.gray[50], w: 2.4 }) +
      `<g transform="translate(66 152)">${[0, 45, 90, 135].map((a) => `<g transform="rotate(${a})">${line('M-17 0H17', { w: 9 })}${line('M-17 0H17', { w: 4, stroke: palette.yellow[300] })}</g>`).join('')}${ring(0, 0, 13, palette.yellow[300])}</g>` +
      line('M40 188h20M84 188h.1M92 188h.1', { w: 4 }) +
      line('M44 206v5M96 206v5', { w: 7 }) +
      (() => {
        const a: Pose = {
          ...st,
          at: -22,
          lean: 12,
          nod: [2, 3],
          up: 5,
          hands: [
            [60, 129, 32, 136, 1],
            [49, 119, 34, 108, 1, 10],
          ],
          gesture: [
            { kind: 'grip', angle: 40 },
            { kind: 'grip', angle: 40 },
          ],
          top1: true,
          face: 'calm',
        }
        return (
          P(a) +
          bar(21, 113, 58, 145, 6, colors.metal) +
          g(66, 152, line('M-12 -5H-4L-1 -8H10V-4.500H4V4.500H10V8H-1L-4 5H-12Z', f(colors.metal)), 39) +
          g(68.5, 154, line('M0 -4.500L4 -2.200V2.200L0 4.500L-4 2.200V-2.200Z', { fill: palette.yellow[100], w: 2 }), 39) +
          P({
            ...a,
            part: 'grips',
            grips: [
              [60, 129, { kind: 'grip', angle: 40 }],
              [49, 119, { kind: 'grip', angle: 40 }],
            ],
          })
        )
      })(),
  },
  {
    name: 'factory',
    ko: '공장에서 물건을 포장한다',
    en: 'Packing goods in a factory',
    zh: '在工厂打包',
    looks: { person: { top: 'scrubs', shirt: clothes.blue, bottom: 'pants', pants: clothes.navy } },
    box: [-52, 8, 176, 208],
    draw: () => {
      const a: Pose = {
          at: 14,
          hip: [0, 142],
          nod: [1, 3],
          up: 5,
          hands: [
            [-12, 119, -33, 112, 1],
            [12, 119, 33, 112, 1],
          ],
          gesture: [
            { kind: 'clutch', angle: 0 },
            { kind: 'clutch', angle: 180 },
          ],
          face: 'smile',
          must: { hat: true },
        },
        b = (x: number) => line(`M${x - 13} 124h26v26h-26z`, f(colors.cardboard)) + line(`M${x - 4} 124v8h8v-8`, { w: 2.4 })
      return (
        P({ ...a, held: hardhat(1, 51), part: 'body' }) +
        line('M-34 150H112V166H-34Z', f(colors.darkPlastic)) +
        line('M-26 158h.1M-8 158h.1M10 158h.1M28 158h.1M46 158h.1M64 158h.1M82 158h.1M100 158h.1', { w: 7, stroke: colors.metal }) +
        bar(-27, 170, -27, 208, 7, colors.metal) +
        bar(96, 170, 96, 208, 7, colors.metal) +
        b(55) +
        b(92) +
        line('M1 126H27V150H1Z', f(colors.cardboard)) +
        line('M1 126L-8 119M27 126L36 119', { w: 7 }) +
        line('M1 126L-8 119M27 126L36 119', { w: 2.6, stroke: colors.cardboard }) +
        line('M6 126V108Q6 103 10 101V92H18V101Q22 103 22 108V126Z', f(colors.glass)) +
        line('M9 92H19V97H9Z', { fill: palette.red[300], w: 2 }) +
        line('M6 111H22V119H6Z', { fill: palette.yellow[100], w: 2 }) +
        line('M80 14H104V40H80Z', f(palette.sky[300])) +
        line('M66 14H118', { w: 7 }) +
        bar(92, 44, 92, 82, 7, colors.metal) +
        line('M76 88V104M108 88V104M76 88H108', { w: 6 }) +
        P({ ...a, part: 'arms' })
      )
    },
  },
  {
    name: 'experiment',
    ko: '실험을 한다',
    en: 'Doing an experiment',
    zh: '做实验',
    box: [-106, 10, 212, 206],
    draw: () => {
      const a: Pose = {
        legs: false,
        hip: [0, 150],
        hands: [
          [-42, 96, -40, 124, 1],
          [52, 117, 46, 140, 1],
        ],
        gesture: [
          { kind: 'grip', angle: 84 },
          { kind: 'clutch', angle: 0 },
        ],
        up: 2,
        look: -3,
        face: 'smile',
        must: { top: 'cardigan', shirt: clothes.white, second: clothes.sky },
      }
      return (
        P({ ...a, part: 'body' }) +
        p.table(100) +
        line('M55 106h12M58 107V120L47 143Q45 148 51 148H71Q77 148 75 143L64 120V107', w) +
        line('M51 136H71L74 143Q76 147 71 147H51Q46 147 48 143Z', { fill: palette.teal[200], w: 2 }) +
        ring(62, 140, 2.4) +
        ring(57, 130, 2) +
        line('M61 100q-4 -5 0 -9t0 -8', { w: 2.6, stroke: colors.metalShadow }) +
        line('M-86 124H-56V130H-86ZM-82 130V148M-60 130V148M-88 148H-54', { w: 3, fill: colors.lightWood }) +
        (
          [
            [-78, palette.yellow[100]],
            [-71, palette.blue[400]],
            [-64, palette.teal[200]],
          ] as const
        )
          .map(([x, c]) => line(`M${x - 2.5} 112h5v24q-2.500 3 -5 0z`, { fill: c, w: 2 }))
          .join('') +
        P({
          ...a,
          part: 'arms',
          grips: [[-42, 97, { kind: 'grip', angle: 84 }]],
          over: g(-44, 82, line('M-4 -18H4V10Q0 16 -4 10Z', w) + line('M-4 -4H4V10Q0 16 -4 10Z', { fill: palette.red[300], w: 2 }), -6),
        })
      )
    },
  },
  {
    name: 'judge',
    ko: '판결을 내린다',
    en: 'Giving a verdict',
    zh: '法官宣判',
    box: [-90, 16, 180, 200],
    draw: () =>
      line('M-50 60H50V212H-50Z', f(palette.brown[300])) +
      line('M-42 68H42V140H-42Z', { w: 2, stroke: palette.brown[200] }) +
      P({
        hip: [0, 152],
        legs: false,
        nod: [0, 1],
        hands: [
          [-26, 142, -34, 122, 1],
          [46, 92, 38, 118, 1],
        ],
        face: 'calm',
        must: { top: 'turtle', shirt: palette.gray[800] },
        held: line('M-7 88L0 94L7 88L5 108H-5Z', w),
        part: 'all',
      }) +
      line('M-84 144H84V156H-84Z', f(colors.wood)) +
      line('M-78 156H78V212H-78Z', f(palette.brown[300])) +
      line('M-68 164H-28V204H-68ZM-20 164H20V204H-20ZM28 164H68V204H28Z', { w: 2, fill: colors.wood }) +
      line('M40 138h24v6h-24z', f(colors.lightWood)) +
      P({
        hip: [0, 152],
        legs: false,
        hands: [
          [-26, 142, -34, 122, 1],
          [46, 92, 38, 118, 1],
        ],
        part: 'grips',
        grips: [[-26, 142]],
      }) +
      bar(40, 101, 58, 74, 5, colors.wood) +
      g(61, 69, line('M-12 -7H12V7H-12Z', f(colors.lightWood)) + line('M-6 -7v14M6 -7v14', { w: 2 }), 33) +
      P({ hip: [0, 152], hands: [HANG, HANG], part: 'grips', grips: [[46, 92, { kind: 'grip', angle: -56 }]] }),
  },
  {
    name: 'traffic',
    ko: '교통정리를 한다',
    en: 'Directing traffic',
    zh: '指挥交通',
    box: [-100, 0, 202, 222],
    draw: () =>
      P({
        hands: [
          [-56, 84, -38, 92, 1],
          [46, 58, 42, 92, 1],
        ],
        open: 1,
        gesture: [{ kind: 'grip', angle: 12 }],
        face: 'calm',
        must: { ...uni('shirt', palette.blue[300], clothes.suit), hat: true },
        held: cap(0, 48, clothes.suit, badge) + vestOn(0) + bar(-49, 85, -90, 76, 6.5, palette.red[300]) + line('M-76 79h.1', { w: 3, stroke: palette.white }),
      }) +
      g(
        78,
        0,
        bar(0, 130, 0, 210, 6, colors.darkPlastic) +
          line('M-12 68H12Q14 68 14 71V131Q14 134 12 134H-12Q-14 134 -14 131V71Q-14 68 -12 68Z', f(colors.darkPlastic)) +
          ring(0, 81, 7, palette.red[400]) +
          ring(0, 101, 7, colors.light) +
          ring(0, 121, 7, colors.success) +
          line('M-10 212h20', { w: 6 }),
      ),
  },
  {
    name: 'drive-truck',
    ko: '트럭을 운전한다',
    en: 'Driving a truck',
    zh: '开卡车',
    box: [-146, 40, 282, 174],
    draw: () =>
      line('M-110 60H36V180H-110Z', f(palette.white)) +
      line('M-108.500 82H34.500', { w: 6, stroke: palette.blue[400], cap: 'butt' }) +
      line('M-74 104H0V146H-74Z', { w: 2.4 }) +
      line('M-48 114h22v22h-22zM-41 114v7h8v-7', { fill: colors.cardboard, w: 2.4 }) +
      line('M36 88H82Q90 88 94 96L108 128Q124 130 124 142V180H36Z', f(palette.red[300])) +
      line('M48 98H78Q84 98 86 103L97 130H48Z', w) +
      `<g transform="translate(63 83) scale(.44)">${P({
        at: 0,
        side: true,
        legs: false,
        lean: 3,
        hip: [0, 166],
        far: [false, true],
        hands: [
          [36, 96, 16, 122],
          [38, 94, 18, 120],
        ],
        look: 5,
        face: 'smile',
        must: { hat: 'cap' },
      })}</g>` +
      `<ellipse cx="83" cy="125" rx="2.600" ry="8" transform="rotate(24 83 125)" fill="none" stroke="${colors.outline}" stroke-width="3"/>` +
      line('M36 130H112L124 142V180H36Z', f(palette.red[300])) +
      line('M48 138H60', { w: 3.4 }) +
      line('M42 132V178M84 132V178', { w: 2 }) +
      line('M117 146h7v12h-7z', f(colors.light)) +
      line('M-114 180H126V188H-114Z', f(colors.darkPlastic)) +
      [-78, -46, 84].map((x) => ring(x, 190, 18, colors.darkPlastic) + ring(x, 190, 7)).join('') +
      line('M-124 210H132', { w: 3 }) +
      line('M-122 100h-14M-122 116h-20', { w: 3 }),
  },
  {
    name: 'guard',
    ko: '문 앞을 지킨다',
    en: 'Guarding a door',
    zh: '站岗守门',
    box: [-98, 0, 198, 222],
    draw: () =>
      line('M-20 40H92V212H-20Z', f(palette.sand[300])) +
      line('M-10 52H82V212H-10Z', f(palette.sky[300])) +
      line('M36 52V212', { w: 3 }) +
      line('M28 130v18M44 130v18', { w: 4.4 }) +
      line('M2 18H70V34H2Z', f(colors.darkPlastic)) +
      line('M14 26h44', { w: 3.4, stroke: colors.gold }) +
      P({
        at: -60,
        hands: [
          [-6, 120, -33, 108, 1],
          [6, 119, 33, 108, 1],
        ],
        face: 'calm',
        must: { ...uni('shirt', clothes.suit, palette.gray[800]), hat: true },
        held:
          cap(0, 48, clothes.suit, badge) +
          line('M-16.500 137H16.500', { w: 8, cap: 'butt' }) +
          line('M-16.500 137H16.500', { w: 3.6, cap: 'butt', stroke: colors.darkWood }) +
          line('M-4 133h8v8h-8z', { fill: colors.gold, w: 2 }),
      }),
  },
  {
    name: 'mine',
    ko: '곡괭이로 캔다',
    en: 'Digging with a pickaxe',
    zh: '用镐挖矿',
    looks: { person: { bottom: 'pants', top: 'tee', shirt: palette.orange[400], pants: palette.sky[400] } },
    box: [-66, 0, 188, 218],
    draw: () =>
      line('M42 214L36 170L52 134L46 104L64 70L110 52V214Z', f(palette.gray[500])) +
      line('M60 120l16 8M80 90l12 -6M64 176l18 -8M92 140l10 8', { w: 2.4, stroke: palette.gray[600] }) +
      (
        [
          [72, 106],
          [88, 168],
          [62, 152],
        ] as const
      )
        .map(([x, y]) => line(`M${x - 6} ${y}l5 -7l8 2l2 7l-6 5z`, f(colors.gold)))
        .join('') +
      P({
        ...st,
        at: -26,
        lean: 6,
        feet: [
          [-22, 204],
          [16, 206],
        ],
        gesture: [
          { kind: 'grip', angle: -55 },
          { kind: 'grip', angle: -55 },
        ],
        hands: [
          [21, 118, -2, 116, 1],
          [42, 88, 36, 113, 1, 10],
        ],
        top1: true,
        face: 'calm',
        must: { hat: true },
        held: line('M42 34Q56 44 64 56Q74 66 84 82Q70 72 58 63Q46 50 42 34Z', f(colors.metal)) + bar(12, 131, 67, 53, 5.5, colors.wood),
        over: line('M88 76l6 -7M92 84l9 -2M86 90l5 6', { w: 2.8 }) + hardhat(5, 48) + ring(20, 33, 5, palette.sand[100]),
      }),
  },
  {
    name: 'teach-class',
    ko: '수업을 한다',
    en: 'Teaching a class',
    zh: '上课',
    box: [-104, 0, 232, 218],
    draw: () =>
      line('M-34 22H116V112H-34Z', f(colors.wood)) +
      line('M-28 28H110V106H-28Z', { fill: palette.green[500], w: 2.4 }) +
      line('M20 42v18M30 51h12M36 45v12M50 45q9 -7 10 2q0 5 -10 13h11M69 48h10M69 55h10M88 43q9 -4 9 3q-1 4 -5 4q6 0 6 6q-1 6 -11 4M20 86h30M58 86h16', { w: 3, stroke: palette.white }) +
      P({
        at: -56,
        hands: [
          [-20, 132, -40, 110],
          [40, 74, 38, 104, 1],
        ],
        look: 4,
        gesture: [null, { kind: 'grip', angle: -35 }],
        face: 'talk',
        held: bar(34, 79, 66, 56, 4, colors.lightWood),
      }) +
      (
        [
          [22, palette.teal[200], palette.brown[600], skins.pale, 'M-15 -2Q-17 -17 0 -17T15 -2Q17 14 12 16H-12Q-17 14 -15 -2Z'],
          [62, palette.yellow[100], colors.outline, palette.brown[400], 'M-14 0Q-15 -16 0 -16T14 0Q12 12 0 12T-14 0Z'],
          [100, palette.red[300], palette.yellow[200], skins.light, 'M-15 0Q-16 -15 -2 -16L3 -20L4 -15Q16 -13 15 0Q12 12 0 12T-15 0Z'],
        ] as const
      )
        .map(([x, c, h, sk, d]) =>
          g(
            x,
            0,
            line('M-20 168H20V175H-20Z', f(colors.lightWood)) +
              bar(-17, 178, -17, 206, 4.6, colors.wood) +
              bar(17, 178, 17, 206, 4.6, colors.wood) +
              line('M-14 196Q-17 160 0 160T14 196Z', f(c)) +
              (x === 22 ? '' : ring(-14, 146, 4, sk) + ring(14, 146, 4, sk)) +
              ring(0, 144, 14, sk) +
              g(0, 143, line(d, f(h))) +
              line('M-13 180H13V190H-13Z', f(colors.wood)) +
              bar(-11, 193, -12, 211, 4.6, colors.wood) +
              bar(11, 193, 12, 211, 4.6, colors.wood),
          ),
        )
        .join(''),
  },
  {
    name: 'speech',
    ko: '연단에서 연설한다',
    en: 'Giving a speech',
    zh: '在讲台上演讲',
    looks: { person: { top: 'suit', shirt: clothes.suit, bottom: 'pants', pants: clothes.suit, specs: true } },
    box: [-84, 0, 184, 242],
    draw: () =>
      P({
        legs: false,
        hands: [
          [-50, 86, -38, 110, 1],
          [28, 128, 36, 114, 1],
        ],
        open: 0,
        face: 'talk',
      }) +
      line('M-30 126H34L30 136H-26Z', f(colors.lightWood)) +
      line('M-24 136H28L24 208H-20Z', f(colors.wood)) +
      line('M-30 208H34V214H-30Z', f(colors.wood)) +
      line('M-12 150H16V178H-12Z', { w: 2, fill: colors.lightWood }) +
      line('M2 155l3 6l7 1l-5 5l1 7l-6 -3l-6 3l1 -7l-5 -5l7 -1z', { fill: colors.gold, w: 2 }) +
      bar(-8, 126, -11, 99, 3.4, colors.metal) +
      line('M-11 98L-12 88', { w: 9 }) +
      line('M-11 97L-12 89', { w: 4, stroke: colors.metal }) +
      P({
        hands: [
          [-50, 86, -38, 110, 1],
          [28, 128, 36, 114, 1],
        ],
        part: 'grips',
        grips: [[28, 127, { kind: 'clutch', angle: 180 }]],
      }) +
      line('M30 62q8 -4 8 -12M36 72q14 -6 14 -22', { w: 2.8 }) +
      [-62, -34, -6, 22, 50, 78]
        .map(
          (x, i) =>
            line(`M${x - 15} 236Q${x - 15} 218 ${x} 218T${x + 15} 236Z`, f([palette.blue[400], palette.red[300], palette.yellow[100], palette.teal[200], palette.purple[100], colors.grass][i])) +
            ring(x, 210, 10, [colors.outline, palette.brown[300], palette.brown[600], colors.outline, palette.yellow[200], palette.brown[600]][i]),
        )
        .join(''),
  },
  {
    name: 'fired',
    ko: '해고당해 짐을 싸서 나간다',
    en: 'Leaving after being laid off',
    zh: '被解雇后收拾离开',
    looks: { person: { bottom: 'pants', skin: skins.bronze, hair: 'side', dye: hairColors.darkBrown, specs: false } },
    box: [-98, 0, 242, 224],
    draw: () =>
      line('M44 40H112V212H44Z', f(colors.wood)) +
      line('M52 50H104V212H52Z', f(colors.door)) +
      line('M52 186H104', { w: 2, stroke: colors.wood }) +
      line('M104 50L136 62V220L104 212Z', f(colors.lightWood)) +
      line('M110 66l20 7v56l-20 -4zM110 138l20 3v64l-20 -4z', { w: 2, fill: palette.sand[200] }) +
      ring(129, 134, 3, colors.gold) +
      line('M62 14H94V36H62Z', { fill: palette.sky[300], w: 2.6 }) +
      line('M68 21h4M76 21h4M84 21h4M68 28h4M76 28h4M84 28h4', { w: 3, stroke: palette.white }) +
      P({
        ...step,
        at: -26,
        flip: true,
        lean: 5,
        nod: [3, 2],
        up: 5,
        hands: [
          [34, 124, 8, 122],
          [40, 124, 12, 124],
        ],
        face: 'sad',

        held: '',
      }).replace('', '') +
      g(
        -60,
        0,
        line('M10 98Q0 84 4 72Q16 78 14 98M-20 98Q-24 86 -18 78Q-10 86 -12 98', { fill: palette.green[500], w: 2.6 }) +
          line('M-14 98L-10 80H2L0 98', w) +
          line('M-24 98H20V130H-24Z', f(colors.lightWood)) +
          line('M-10 98V106H6V98', { w: 2.4 }),
      ) +
      P({
        ...step,
        at: -26,
        flip: true,
        lean: 5,
        hands: [
          [34, 124, 8, 122],
          [40, 124, 12, 124, 3],
        ],
        part: 'arms',
        over: [112, 118.5, 125].map((y) => line(`M55 ${y}h6`, { w: 8 })).join('') + [112, 118.5, 125].map((y) => line(`M55 ${y}h6`, { w: 4, stroke: lookOf().skin })).join(''),
      }) +
      line('M-34 18q-8 -2 -8 -8M30 96l8 -4M30 106h9', { w: 0, stroke: 'none' }),
  },
  {
    name: 'puzzle',
    ko: '함께 퍼즐을 맞춘다',
    en: 'Solving a puzzle together',
    zh: '一起拼拼图',
    people: ['one', 'other'],
    box: [-114, 0, 228, 222],
    draw: () =>
      (() => {
        const a: Pose = { ...st, who: 'one', at: -66, hands: [[35, 102, 18, 115], HID], gesture: [{ kind: 'hold', angle: 0 }], face: 'smile' },
          b: Pose = { ...st, who: 'other', at: 66, flip: true, hands: [[32, 102, 17, 115], HID], gesture: [{ kind: 'hold', angle: 0 }], face: 'smile' }
        const pieces = line('M-32 86H-4V96Q6 92 6 102T-4 108V118H-32Z', f(palette.yellow[100])) + line('M36 86H10V94Q20 90 20 102T10 110V118H36Z', f(palette.teal[200]))
        return pieces + P({ ...a, part: 'body' }) + P({ ...b, part: 'body' }) + P({ ...a, part: 'arms' }) + P({ ...b, part: 'arms' })
      })() + line('M2 72v-10M-9 74l-6 -8M13 74l6 -8', { w: 3 }),
  },
  {
    name: 'face-scan',
    ko: '얼굴로 출입 인증을 한다',
    en: 'Scanning a face to enter',
    zh: '刷脸进门',
    looks: { person: { top: 'hoodie' } },
    box: [-62, 0, 172, 222],
    draw: () =>
      line('M46 40H86Q90 40 90 44V102Q90 106 86 106H46Q42 106 42 102V44Q42 40 46 40Z', f(colors.darkPlastic)) +
      line('M48 47H84V99H48Z', f(palette.blue[100])) +
      `<g transform="translate(77 47) scale(.52)">${P({ at: -26, hands: [HANG, HID], side: false, face: 'smile', part: 'head' })}</g>` +
      line('M52 60V52H60M72 52H80V60M80 82V90H72M60 90H52V82', { w: 2.6, stroke: palette.blue[600] }) +
      bar(66, 108, 66, 206, 8, colors.metal) +
      line('M52 210h28', { w: 8 }) +
      P({ ...st, at: -26, hands: [HANG, HID], face: 'smile' }) +
      line('M40 58L4 38M40 80L0 66', { w: 2.4, stroke: palette.blue[500], dash: '5 5' }) +
      ring(92, 38, 11, colors.success) +
      line('M87 38l4 4l7 -8', { w: 3, stroke: palette.white }),
  },
  {
    name: 'disinfect',
    ko: '소독약을 뿌린다',
    en: 'Spraying disinfectant',
    zh: '喷洒消毒液',
    box: [-72, 0, 184, 222],
    draw: () =>
      P({
        ...st,
        at: -26,
        glove: palette.blue[400],
        gesture: [{ kind: 'grip', angle: -22 }],
        hands: [[40, 106, 16, 114], HID],
        face: 'calm',
        must: { ...uni('turtle', palette.white, palette.gray[50]) },
        behind: line('M-34 82H-12V134H-34Q-40 134 -40 128V88Q-40 82 -34 82Z', f(palette.teal[200])) + line('M-32 82v-6h10v6', { w: 3 }) + line('M-34 100h14', { w: 2.4 }),
        held:
          line('M-3 60L-14 52M-3 66L-15 60', { w: 2.2 }) +
          line('M-3 58Q8 54 21 58V67Q16 75 8 75T-3 67Z', f(palette.blue[100])) +
          line('M-13 84Q2 82 5 96Q7 114 -12 126', { w: 8.4, cap: 'butt' }) +
          line('M-13 84Q2 82 5 96Q7 114 -12 126', { w: 3.8, cap: 'butt', stroke: palette.teal[200] }) +
          line('M-20 122Q-6 138 14 126T38 110', { w: 8 }) +
          line('M-20 122Q-6 138 14 126T38 110', { w: 3, stroke: palette.yellow[400] }) +
          bar(38, 108, 68, 96, 5, colors.metal) +
          line('M64 93L74 86L79 99L68 101Z', f(colors.darkPlastic)),
      }) +
      line('M54 92l12 -9M57 98h15M54 104l12 7', { w: 2.8, stroke: colors.waterEdge }) +
      (
        [
          [92, 66],
          [98, 112],
        ] as const
      )
        .map(([x, y]) => line(`M${x - 8} ${y}H${x + 8}M${x} ${y - 8}V${y + 8}M${x - 6} ${y - 6}l12 12M${x + 6} ${y - 6}l-12 12`, { w: 2.2 }) + ring(x, y, 5, palette.green[200]))
        .join('') +
      line('M76 78h.1M82 90h.1M84 102h.1M78 114h.1M94 98h.1M90 110h.1', { w: 5, stroke: palette.blue[300] }),
  },
  {
    name: 'fly-plane',
    ko: '비행기를 조종한다',
    en: 'Flying a plane',
    zh: '驾驶飞机',
    looks: { person: { skin: skins.tan, dye: hairColors.black } },
    box: [-164, 50, 286, 160],
    draw: () =>
      line('M-100 108L-122 62H-98L-62 94Z', f(palette.red[300])) +
      line('M-110 114Q-104 94 -64 91L46 82Q92 80 114 112Q118 130 86 138L-60 144Q-104 142 -110 114Z', f(palette.white)) +
      line('M-105 122.500Q0 134 110 122.500', { w: 6, stroke: palette.blue[400], cap: 'butt' }) +
      line('M-104 112L-130 104H-112L-86 110Z', f(palette.red[300])) +
      line('M50 115V90Q50 83 58 83H74Q92 85 105 115Z', f(palette.blue[100])) +
      '<clipPath id="cockpit"><path d="M50 115V90Q50 83 58 83H74Q92 85 105 115Z"/></clipPath><g clip-path="url(#cockpit)">' +
      line('M54 118Q55 108 64 107H70Q78 109 78 118Z', { fill: palette.white, w: 2.4 }) +
      `<g transform="translate(66 75) scale(.42)">${P({ at: 0, hands: [L, R], look: 6, face: 'smile', part: 'head', must: { hat: true } }) + cap(0, 48, clothes.suit, badge)}</g>` +
      line('M93 116L90 105M86 106L95 103', { w: 3 }) +
      line('M72 112L80 113L88 107', { w: 7.5 }) +
      line('M72 112L80 113L87 107.500', { w: 3.6, stroke: palette.white }) +
      ring(88, 106, 2.6, lookOf().skin).replace('stroke-width="3"', 'stroke-width="2"') +
      '</g>' +
      line('M50 115V90Q50 83 58 83H74Q92 85 105 115Z') +
      [-70, -46, -22, 2, 26].map((x) => ring(x, 107, 6, palette.blue[100])).join('') +
      line('M-34 132H22L-24 182H-50Z', f(colors.metal)) +
      line('M-20 160H12Q18 160 18 166T12 174H-20Q-27 172 -27 167T-20 160Z', f(colors.darkPlastic)) +
      line('M12 161Q8 167 12 173', { w: 2.2 }) +
      g(-96, 196, line('M-20 0Q-28 -12 -14 -14Q-8 -26 6 -18Q22 -20 20 -6Q26 0 18 0Z', { fill: palette.white, w: 2.6 })) +
      g(82, 184, line('M-20 0Q-28 -12 -14 -14Q-8 -26 6 -18Q22 -20 20 -6Q26 0 18 0Z', { fill: palette.white, w: 2.6 })) +
      line('M-140 118h-14M-138 132h-22', { w: 3 }),
  },
  {
    name: 'coach',
    ko: '호루라기를 불며 지도한다',
    en: 'Coaching with a whistle',
    zh: '吹哨指导训练',
    looks: { person: { bottom: 'pants', top: 'tee', shirt: clothes.coral } },
    box: [-78, 0, 162, 222],
    draw: () =>
      P({
        hands: [
          [-54, 82, -40, 104, 1],
          [20, 132, 40, 110, 1],
        ],
        gesture: [{ kind: 'point', angle: -168 }],
        face: 'calm',
        must: { hat: true },
        held: cap(0, 48, palette.blue[600]) + line('M-8 81Q0 90 7 69', { w: 2 }) + line('M-5 57.500H12V62A5 5 0 1 1 3.500 62H-5Z', { fill: colors.gold, w: 2.4 }),
      }) +
      line('M24 56l11 -4M25 64h12', { w: 3 }) +
      line('M50 210L58 182H64L72 210Z', f(palette.orange[300])) +
      line('M55 198H67', { w: 4, stroke: palette.white }) +
      line('M46 211H76', { w: 5 }) +
      ring(-46, 202, 10) +
      line('M-46 197l5 3.500l-2 5.500h-6l-2 -5.500z', { fill: colors.outline, w: 1 }),
  },
]
