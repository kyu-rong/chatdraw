import { type Scene, scene } from '../scene.ts'
import type { Pose } from '../body/pose.ts'
import { clothes, colors, hairColors, palette, skins, tone } from '@chatdraw/colors'
import { prop as p } from '../props.ts'
import { w, f, st, HANG, step, L, seat, chair, ring, g, bolt, beer } from './kit.ts'
import { bar, line } from '../pen.ts'
export const scenes: Scene[] = [
  scene({
    name: 'bow',
    ko: '고개 숙여 인사한다',
    en: 'Bowing',
    zh: '鞠躬',
    looks: { person: { pants: clothes.charcoal, top: 'jacket', shirt: clothes.sky } },
    box: [-52, 20, 168, 202],
    draw: ({ person }) =>
      [4, -9]
        .map((x) => g(x, 206, line('M-7.500 -2.500H7Q8 1 13 2Q18.500 3.500 18 8.500H-7.500Z', { fill: palette.gray[700] }) + line('M-6 5.500H16', { w: 1.6, stroke: colors.metalShadow })))
        .join('') +
      line('M-5 127Q-23 128 -21 149L-17.500 174V203.500H12V170L13 146Z', f(person.look.pants)) +
      line('M-2.500 160V202', { w: 2.6 }) +
      g(
        -4,
        142,
        '<g transform="translate(4 -142)">' +
          person({
            side: true,
            whole: true,
            hip: [-2, 142],
            legs: false,
            far: [false, true],
            arms: [
              { hand: [34, 128], elbow: [18, 109], shoulder: -4, shape: 'flat', angle: 38 },
              { hand: [41, 122], elbow: [24, 105], shape: 'flat', angle: 38 },
            ],
            nod: [8, -1],
            tilt: 8,
            look: 4,
            up: 4,
            face: 'sleep',
          }) +
          '</g>',
        52,
      ),
  }),
  scene({
    name: 'facepalm',
    ko: '이마를 짚는다',
    en: 'Facepalming',
    zh: '扶额',
    box: [-66, 0, 132, 222],
    draw: ({ person }) => person({ arms: [L, { hand: [14, 36], elbow: [40, 62], shape: 'flat', angle: 195 }], nod: [1, 4], face: 'sad' }),
  }),
  scene({
    name: 'shrug',
    ko: '어깨를 으쓱한다',
    en: 'Shrugging',
    zh: '耸肩',
    box: [-76, 0, 152, 222],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-50, 98], elbow: [-32, 114], shape: 'open' },
          { hand: [50, 98], elbow: [32, 114], shape: 'open' },
        ],
        face: 'doubt',
      }) +
      p.q(-44, 56) +
      p.q(44, 56),
  }),
  scene({
    name: 'no',
    ko: '안 된다고 손을 X로 엇갈린다',
    en: 'Saying no with crossed arms',
    zh: '双臂交叉说不',
    looks: { person: { top: 'turtle' } },
    box: [-70, 0, 140, 222],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [19, 76], elbow: [-24, 108], shape: 'open' },
          { hand: [-19, 76], elbow: [24, 108], shape: 'open' },
        ],
        face: 'calm',
      }) + g(44, 30, ring(0, 0, 14, colors.danger) + line('M-5 -5l10 10M5 -5l-10 10', { w: 3.6, stroke: palette.white })),
  }),
  scene({
    name: 'ok',
    ko: '머리 위로 동그라미를 그린다',
    en: 'Making an OK sign overhead',
    zh: '双臂举过头顶比圈',
    looks: { person: { top: 'turtle' } },
    box: [-72, -14, 164, 236],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-13, 0], elbow: [-45, 28], shape: 'flat', angle: 20 },
          { hand: [13, 0], elbow: [45, 28], shape: 'flat', angle: 160 },
        ],
        face: 'grin',
      }) + g(70, 8, ring(0, 0, 14, colors.success) + line('M-6 0l4.500 5l8 -9', { w: 3.8, stroke: palette.white })),
  }),
  scene({
    name: 'usher',
    ko: '이쪽이라고 안내한다',
    en: 'Showing the way in',
    zh: '引导入内',
    box: [-62, -36, 248, 264],
    draw: ({ person }) =>
      '<g transform="translate(20 0)">' +
      line('M66 2H136V212H66Z', f(colors.wood)) +
      line('M74 11H128V212H74Z', f(colors.door)) +
      line('M74 186H128', { w: 2, stroke: colors.wood }) +
      line('M128 11L160 23V219L128 212Z', f(colors.lightWood)) +
      line('M134 38l20 7v78l-20 -4zM134 134l20 3v70l-20 -4z', { w: 2, fill: palette.sand[200] }) +
      ring(152, 130, 3, colors.gold) +
      line('M82 -32H120V-6H82Z', f(colors.sign)) +
      line('M101 -27V-16M95 -20L101 -12L107 -20', { w: 3, stroke: palette.white }) +
      '</g>' +
      person({
        arms: [
          { hand: [-20, 132], elbowNear: [-40, 110] },
          { hand: [52, 104], elbow: [34, 118], shape: 'open' },
        ],
        look: 4,
        face: 'smile',
      }),
  }),
  scene({
    name: 'propose',
    ko: '무릎 꿇고 청혼한다',
    en: 'Proposing',
    zh: '单膝跪地求婚',
    people: ['proposer', 'partner'],
    box: [-104, 0, 202, 222],
    draw: ({ proposer, partner }) =>
      partner({
        ...st,
        at: 53,
        flip: true,
        arms: [
          { hand: [14, 74], elbow: [16, 104] },
          { hand: [24, 74], elbow: [26, 104] },
        ],
        face: 'surprise',
      }) +
      proposer({
        ...st,
        at: -46,
        hip: [-4, 175],
        lean: 2,
        heel: 0,
        feet: [
          [-38, 196],
          [20, 206],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        arms: [
          { hand: [40, 114], elbowNear: [18, 136], shape: 'grip', angle: 0 },
          { hand: [56, 114], elbow: [36, 138], shape: 'grip', angle: 0, onTop: true },
        ],
        up: -4,
        face: 'smile',
        must: { bottom: 'pants' },
        held:
          line('M35 99L26 80Q25 77 28 76L54 73Q58 73 59 77L61 99Z', f(palette.red[600])) +
          line('M38 96L31 81H53L56 96Z', { fill: palette.sand[100], w: 2 }) +
          line('M35 99H61V111H35Z', f(palette.red[600])) +
          line('M46 101a6.500 6.500 0 1 1 .1 0', { w: 5 }) +
          line('M46 101a6.500 6.500 0 1 1 .1 0', { w: 2.2, stroke: colors.gold }) +
          line('M41 81H51L54 85L46 92L38 85Z', { fill: palette.sky[100], w: 2.2 }) +
          line('M38 85H54M46 92L43.500 85L46 81L48.500 85Z', { w: 1.2 }) +
          line('M35 101H61V111H35Z', f(palette.red[600])),
      }) +
      p.heart(-6, 40),
  }),
  scene({
    name: 'kiss',
    ko: '손키스를 보낸다',
    en: 'Blowing a kiss',
    zh: '飞吻',
    looks: { person: { top: 'turtle' } },
    box: [-50, 0, 138, 222],
    draw: ({ person }) =>
      person({ ...st, arms: [{ hand: [33, 72], elbowNear: [15, 98], shape: 'flat', angle: -10 }, 'rest'], face: 'kiss', look: 6 }) +
      g(54, 62, p.heart(0, 0, colors.heart), 12, 0.6) +
      g(70, 40, p.heart(0, 0), -10, 0.9),
  }),
  scene({
    name: 'point',
    ko: '손가락으로 가리킨다',
    en: 'Pointing',
    zh: '用手指指',
    looks: { person: { hair: 'fringe', dye: hairColors.darkBrown, specs: false, bottom: 'pants' } },
    box: [-50, 0, 204, 222],
    draw: ({ person }) =>
      person({ ...st, lean: 4, arms: [{ hand: [57, 83], elbowNear: [28, 94], shape: 'point', angle: -6 }, 'rest'], look: 6, face: 'talk' }) +
      line('M84 76H98', { w: 3.4, dash: '1 8' }) +
      line('M122 108Q104 88 104 74A18 18 0 0 1 140 74Q140 88 122 108Z', f(palette.red[300])) +
      ring(122, 74, 6.5),
  }),
  scene({
    name: 'selfie',
    ko: '셀카를 찍는다',
    en: 'Taking a selfie',
    zh: '自拍',
    box: [-74, 0, 140, 222],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-47, 66], elbow: [-41, 98], shape: 'grip', angle: 88 },
          { hand: [37, 76], elbow: [42, 108], shape: 'vee' },
        ],
        look: -3,
        nod: [-2, 0],
        face: 'grin',
        held: p.phone(-47, 50),
      }),
  }),
  scene({
    name: 'pray',
    ko: '두 손 모아 빈다',
    en: 'Praying',
    zh: '双手合十祈祷',
    box: [-64, 0, 128, 222],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-4.2, 113], elbow: [-33, 126], shape: 'palm', angle: -89 },
          { hand: [4.2, 113], elbow: [33, 126], shape: 'palm', angle: -91 },
        ],
        nod: [0, 2],
        face: 'sleep',
      }),
  }),
  scene({
    name: 'laugh',
    ko: '배를 잡고 웃는다',
    en: 'Laughing out loud',
    zh: '捧腹大笑',
    box: [-76, 0, 144, 222],
    draw: ({ person }) =>
      person({
        lean: -3,
        arms: [
          { hand: [-9, 124], elbow: [-38, 114], shape: 'flat' },
          { hand: [9, 133], elbow: [36, 116], shape: 'flat' },
        ],
        nod: [-4, 2],
        tilt: -12,
        face: 'grin',
      }) + line('M34 40q7 4 6 12M42 34q10 7 9 18M-46 46q-6 5 -5 12M-54 40q-10 7 -8 19', { w: 3 }),
  }),
  scene({
    name: 'cheers',
    ko: '건배한다',
    en: 'Making a toast',
    zh: '干杯',
    people: ['one', 'other'],
    looks: { one: { top: 'sweater' } },
    box: [-102, 0, 204, 222],
    draw: ({ one, other }) => {
      const a: Pose = { ...st, at: -54, arms: [{ hand: [28, 84], elbowNear: [18, 110], shape: 'grip', angle: 90 }, 'rest'], face: 'grin' },
        b: Pose = { ...st, at: 54, flip: true, arms: [HANG, { hand: [28, 84], elbow: [20, 110], shape: 'grip', angle: 90 }], face: 'smile' }
      return (
        one.body(a) +
        other.body(b) +
        g(-11, 78, beer(0, 0), 6, 1, true) +
        g(12, 78, beer(0, 0, 0), -6) +
        one.arms(a) +
        other.arms(b) +
        other.hands([{ at: [29, 84], shape: 'grip', angle: 90 }], { at: 54, flip: true }) +
        line('M0 46v-11M-11 49l-6 -9M11 49l6 -9', { w: 3 })
      )
    },
  }),
  scene({
    name: 'cough',
    ko: '기침한다',
    en: 'Coughing',
    zh: '咳嗽',
    box: [-54, 0, 148, 222],
    draw: ({ person }) =>
      person({ ...st, lean: 9, nod: [4, 3], arms: [{ hand: [24, 67], elbowNear: [30, 102] }, 'rest'], look: 4, face: 'wince' }) +
      line('M50 60l12 -6M52 68h14M50 76l12 6', { w: 3 }) +
      line('M72 52h.1M78 68h.1M72 84h.1', { w: 5 }),
  }),
  scene({
    name: 'headache',
    ko: '머리가 아프다',
    en: 'Having a headache',
    zh: '头痛',
    box: [-70, -10, 140, 232],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-22, 46], elbow: [-41, 74] },
          { hand: [22, 46], elbow: [41, 74] },
        ],
        nod: [0, 4],
        face: 'wince',
      }) +
      bolt(-26, 20, -35) +
      bolt(26, 20, 35) +
      bolt(0, 10),
  }),
  scene({
    name: 'stomachache',
    ko: '배가 아프다',
    en: 'Having a stomachache',
    zh: '肚子痛',
    box: [-74, 0, 148, 222],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-8, 130], elbow: [-37, 114] },
          { hand: [9, 126], elbow: [37, 114] },
        ],
        nod: [2, 7],
        up: 2,
        face: 'worry',
      }) +
      bolt(-43, 144, -60) +
      bolt(43, 144, 60) +
      p.sweat(32, 24),
  }),
  scene({
    name: 'backache',
    ko: '허리가 아프다',
    en: 'Having a backache',
    zh: '腰痛',
    box: [-66, 0, 136, 222],
    draw: ({ person }) =>
      person({
        ...st,
        lean: 15,
        hip: [-6, 142],
        nod: [4, 3],
        arms: [
          { hand: [-15, 124], elbow: [-27, 107] },
          { hand: [24, 148], elbowNear: [26, 118] },
        ],
        face: 'worry',
      }) +
      bolt(-44, 118, -70) +
      bolt(-42, 140, -110),
  }),
  scene({
    name: 'nausea',
    ko: '속이 메스껍다',
    en: 'Feeling sick',
    zh: '恶心想吐',
    looks: { person: { hair: 'bun', dye: hairColors.black } },
    box: [-68, 0, 140, 222],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-6, 132], elbow: [-37, 114] },
          { hand: [3, 67], elbow: [42, 97] },
        ],
        nod: [0, 5],
        face: 'worry',
      }) +
      line('M43 26q0 -5 5 -5t5 6t-8 7t-10 -9t13 -11t13 14', { w: 3 }) +
      p.sweat(-32, 24),
  }),
  scene({
    name: 'fever',
    ko: '열이 나서 담요를 두른다',
    en: 'Having a fever',
    zh: '发烧裹着毯子',
    looks: { person: { bottom: 'pants' } },
    box: [-76, -20, 152, 242],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-10, 118], elbow: [-30, 112], shape: 'none' },
          { hand: [10, 118], elbow: [30, 112], shape: 'none' },
        ],
        nod: [0, 2],
        face: 'sleep',
        grips: [
          { at: [-5, 110], shape: 'grip', angle: 80 },
          { at: [9, 121], shape: 'grip', angle: 100 },
        ],
        over:
          line('M-13 72Q-34 76 -40 104L-46 162Q-22 172 2 167Q24 172 46 162L40 104Q34 76 13 72Q8 90 0 97Q-8 90 -13 72Z', f(palette.red[300])) +
          line('M-41.500 118Q-20 126 3 122Q22 126 41.500 118M-44 142Q-22 150 2 146Q24 150 44 142', { w: 5, stroke: palette.sand[100] }) +
          line('M-28 82Q-34 124 -33 165M-13 94Q-19 130 -17 168M20 80Q25 124 23 167M33 90Q38 126 37 164', { w: 3, stroke: palette.sand[100] }) +
          line('M-13 72Q-34 76 -40 104L-46 162Q-22 172 2 167Q24 172 46 162L40 104Q34 76 13 72Q8 90 0 97Q-8 90 -13 72Z', { w: 3 }) +
          line('M0 97Q10 118 5 134Q10 150 2 167', { w: 3 }) +
          line('M-13 71Q-26 74 -36 88Q-22 84 -14 94L0 112L14 94Q22 84 36 88Q26 74 13 71Q12 88 0 99Q-12 88 -13 71Z', { fill: palette.red[200], w: 2.6 }) +
          line('M-42 165v6M-32 168v6M-21 169v6M-10 169v6M1 169v6M12 170v6M23 169v6M33 167v6M42 165v6', { w: 4.4, stroke: palette.orange[400] }) +
          bar(6, 63, 27, 56, 6.5, palette.white) +
          line('M14 60.500L25 57', { w: 2.4, stroke: colors.fire }),
      }) +
      line('M-58 92l-7 5l7 6l-7 5M58 92l7 5l-7 6l7 5', { w: 2.8 }) +
      line('M-9 6q-5 -6 0 -11t0 -10M9 6q-5 -6 0 -11t0 -10', { w: 3, stroke: colors.fire }),
  }),
  scene({
    name: 'crutches',
    ko: '목발을 짚고 걷는다',
    en: 'Walking on crutches',
    zh: '拄拐杖走路',
    box: [-72, 0, 144, 222],
    draw: ({ person }) =>
      [-1, 1].map((k) => bar(k * 48, 116, k * 54, 206, 5.5, colors.metal) + line(`M${k * 50} 209h${k * 5}`, { w: 8 })).join('') +
      person({
        arms: [
          { hand: [-37, 146], elbow: [-35, 116], shape: 'grip', angle: 0 },
          { hand: [37, 146], elbow: [35, 116], shape: 'grip', angle: 0 },
        ],
        feet: [
          [-10, 206],
          [20, 202],
        ],
        plaster: 1,
        face: 'worry',
        must: { bottom: 'pants' },
        held: [-1, 1].map((k) => bar(k * 28, 148, k * 50, 148, 5, colors.darkPlastic)).join(''),
        over: [-1, 1].map((k) => line(`M${k * 27} 122Q${k * 36} 127 ${k * 48} 120`, { w: 7 }) + line(`M${k * 27} 122Q${k * 36} 127 ${k * 48} 120`, { w: 2.6, stroke: palette.red[300] })).join(''),
      }),
  }),
  scene({
    name: 'wheelchair',
    ko: '휠체어를 타고 간다',
    en: 'Using a wheelchair',
    zh: '坐轮椅出行',
    box: [-68, 0, 140, 222],
    draw: ({ person }) => {
      const a: Pose = {
        ...seat,
        hip: [-14, 152],
        feet: [
          [31, 185],
          [25, 185],
        ],
        arms: [
          { hand: [8, 150], elbowNear: [-6, 124] },
          { hand: [-4, 138], elbow: [-5, 114], shape: 'none' },
        ],
        face: 'smile',
      }
      return (
        bar(-31, 158, -37, 104, 5.5, colors.darkPlastic) +
        line('M-51 104h15', { w: 7 }) +
        line('M-38 108H-29L-25 152H-35Z', f(palette.blue[400])) +
        bar(-30, 162, 14, 162, 5.5, colors.darkPlastic) +
        bar(12, 162, 28, 194, 5.5, colors.darkPlastic) +
        bar(17, 166, 17, 198, 4.6, colors.darkPlastic) +
        ring(17, 206, 6.5, colors.darkPlastic) +
        ring(17, 206, 1.5) +
        bar(24, 197, 54, 197, 5, colors.darkPlastic) +
        person.body(a) +
        line('M-30 150H-4V158H-30Z', f(palette.blue[400])) +
        bar(-32, 133, 2, 133, 5.5, colors.darkPlastic) +
        bar(0, 134, 0, 156, 4.6, colors.darkPlastic) +
        (
          [
            [30, 8, colors.outline],
            [30, 2.6, colors.metal],
            [23.5, 3.6, colors.outline],
            [23.5, 1.2, colors.metal],
          ] as const
        )
          .map(([r, W, c]) => `<circle cx="-18" cy="181" r="${r}" fill="none" stroke="${c}" stroke-width="${W}"/>`)
          .join('') +
        [0, 45, 90, 135].map((d) => g(-18, 181, line('M-22 0H22', { w: 1.5, stroke: colors.printedText }), d)).join('') +
        ring(-18, 181, 4, colors.metal) +
        person.arms({
          ...a,
          arms: [
            { hand: [2, 156], elbowNear: [-8, 126] },
            { hand: [-4, 138], elbow: [-5, 114], shape: 'none' },
          ],
        })
      )
    },
  }),
  scene({
    name: 'white-cane',
    ko: '흰 지팡이로 길을 살핀다',
    en: 'Using a white cane',
    zh: '用盲杖探路',
    box: [-54, 0, 158, 222],
    draw: ({ person }) =>
      person({
        ...step,
        arms: [
          { hand: [33, 122], elbowNear: [14, 114] },
          { hand: [-22, 137], elbowNear: [-17, 112] },
        ],
        face: 'smile',
        held: bar(29, 108, 72, 194, 6.5, palette.white) + bar(70, 190, 78.5, 208, 6.5, palette.red[400]) + line('M29 108L36 122', { w: 7 }),
      }) + line('M62 212.500h34', { w: 2.6 }),
  }),
  scene({
    name: 'walker',
    ko: '보행기를 밀며 걷는다',
    en: 'Using a walker',
    zh: '推着助行器走路',
    looks: { person: { dye: palette.gray[100] } },
    box: [-52, 0, 144, 222],
    draw: ({ person }) => {
      const U = (d: string, c: string) => line(d, { w: 8.4 }) + line(d, { w: 2.6, stroke: c })
      return (
        person({
          ...step,
          lean: 8,
          nod: [3, 3],
          feet: [
            [-26, 199],
            [2, 206],
          ],
          arms: [
            { hand: [40, 125], elbowNear: [14, 120] },
            { hand: [49, 119], elbowNear: [18, 120] },
          ],
          face: 'smile',
          behind: U('M43 198L45 126Q45 122 49 122H64Q68 122 69 126L82 198', colors.metalShadow),
          held:
            U('M31 206L34 132Q34 128 38 128H54Q58 128 59 132L73 206', colors.metal) +
            U('M33 168H66', colors.metal) +
            U('M66 168L76 160', colors.metal) +
            line('M36 128H50', { w: 9 }) +
            line('M37 128H49', { w: 3.4, stroke: colors.darkPlastic }),
        }) +
        ring(31, 208, 5, colors.darkPlastic) +
        ring(73, 208, 5, colors.darkPlastic)
      )
    },
  }),
  scene({
    name: 'sign-language',
    ko: '수어로 이야기한다',
    en: 'Talking in sign language',
    zh: '用手语交流',
    people: ['one', 'other'],
    box: [-104, 0, 208, 222],
    draw: ({ one, other }) =>
      one({
        ...st,
        at: -54,
        arms: [
          { hand: [34, 98], elbowNear: [14, 116], shape: 'flat', angle: -12 },
          { hand: [34, 72], elbow: [28, 102], shoulder: 8, shape: 'open', angle: -80 },
        ],
        face: 'smile',
      }) +
      other({
        ...st,
        at: 54,
        flip: true,
        arms: [
          { hand: [36, 104], elbowNear: [14, 118], shape: 'point', angle: -8 },
          { hand: [34, 74], elbow: [28, 104], shoulder: 8, shape: 'open', angle: -75 },
        ],
        face: 'smile',
      }) +
      line('M-10 118q-3 7 -11 7M10 124q6 5 13 1M-8 38q8 -6 16 0', { w: 2.6 }),
  }),
  scene({
    name: 'vaccinate',
    ko: '예방접종을 한다',
    en: 'Getting a vaccine',
    zh: '接种疫苗',
    people: ['nurse', 'patient'],
    looks: { nurse: { skin: skins.bronze }, patient: { skin: skins.pale, specs: false, beard: false, shirt: clothes.mint, hair: 'bun', dye: hairColors.red } },
    box: [-76, 0, 188, 222],
    draw: ({ nurse, patient }) =>
      patient({
        ...seat,
        at: 50,
        flip: true,
        arms: [
          { hand: [6, 151], elbow: [3, 130] },
          { hand: [15, 152], elbow: [-2, 132] },
        ],
        rolled: true,
        whole: true,
        look: -2,
        face: 'worry',
        behind: chair,
        must: { top: 'tee', bottom: 'pants' },
      }) +
      nurse({
        ...st,
        at: -31,
        lean: 7,
        arms: [{ hand: [38, 119], elbowNear: [16, 119], shape: 'grip', angle: 0 }, 'rest'],
        up: 4,
        face: 'calm',
        must: { top: 'scrubs', shirt: clothes.sky, bottom: 'pants', pants: clothes.sky },
        held: g(
          38,
          119,
          line('M-13 0H4', { w: 3 }) +
            line('M-13 -4v8', { w: 3.4 }) +
            line('M2 -3.500h26v7h-26z', w) +
            line('M16 -3.500h12v7h-12z', f(palette.teal[200])) +
            line('M12 -3.500v3M16 -3.500v3M20 -3.500v3M24 -3.500v3', { w: 1.5 }) +
            line('M28 0h11', { w: 1.8 }),
          1,
        ),
      }),
  }),
  scene({
    name: 'cpr',
    ko: '심폐소생술을 한다',
    en: 'Giving CPR',
    zh: '做心肺复苏',
    people: ['rescuer', 'patient'],
    looks: {
      rescuer: { skin: skins.brown, hair: 'curly', dye: hairColors.black, specs: false, top: 'tee', shirt: clothes.coral, pants: clothes.navy },
      patient: { skin: skins.light, hair: 'side', dye: hairColors.brown, specs: false, beard: false, top: 'sweater', shirt: clothes.lilac, pants: clothes.charcoal },
    },
    box: [-114, 26, 228, 190],
    draw: ({ rescuer, patient }) => {
      const a: Pose = {
        at: -24,
        legs: false,
        hip: [0, 172],
        nod: [0, 7],
        up: 4,
        arms: [
          { hand: [-2, 169], elbow: [-11, 142], shape: 'flat', angle: 75 },
          { hand: [4, 166], elbow: [11, 142], shape: 'flat', angle: 105 },
        ],
        face: 'worry',
        must: { bottom: 'pants' },
      }
      return (
        line('M-104 204H104Q108 204 108 208T104 212H-104Q-108 212 -108 208T-104 204Z', f(palette.blue[400])) +
        rescuer.body(a) +
        g(
          -122,
          187,
          patient({
            ...st,
            lean: 0,
            hip: [-3, 142],
            nod: [7, 0],
            arms: [
              { hand: [-4, 146], elbowNear: [-7, 116] },
              { hand: [14, 148], elbowNear: [10, 120] },
            ],
            feet: [
              [-10, 206],
              [-9, 206],
            ],
            face: 'sleep',
            must: { bottom: 'pants' },
          }),
          -90,
        ) +
        rescuer.arms(a) +
        p.heart(52, 116, colors.heart) +
        line('M40 116h7l3 -6l4 11l3 -5h8', { w: 2, stroke: palette.white })
      )
    },
  }),
  scene({
    name: 'pregnant',
    ko: '임신한 배를 쓰다듬는다',
    en: 'Being pregnant',
    zh: '抚摸孕肚',
    looks: { person: { hair: 'bob', dye: hairColors.darkBrown, top: 'jacket', shirt: clothes.coral, pants: clothes.navy } },
    box: [-50, 0, 130, 222],
    draw: ({ person }) =>
      person({
        ...st,
        lean: 1,
        whole: true,
        arms: [
          { hand: [25, 134], elbow: [2, 126], shape: 'flat', angle: -12 },
          { hand: [35, 110], elbow: [29, 92], shoulder: 8 },
        ],
        grips: [{ at: [34, 108], shape: 'flat', angle: 72 }],
        nod: [2, 3],
        up: 5,
        face: 'smile',
        must: { bottom: 'pants' },
        held: line('M15.500 94C24 101 37 110 37 126Q36 147 9 147.500', f(person.look.shirt)) + line('M32.500 121q1 8 -3 14', { w: 2, stroke: tone(person.look.shirt) }),
      }) + g(56, 92, p.heart(0, 0), 0, 0.8),
  }),
  scene({
    name: 'mask',
    ko: '마스크를 쓴다',
    en: 'Wearing a mask',
    zh: '戴口罩',
    box: [-72, 0, 144, 222],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-39, 58], elbow: [-48, 88], shape: 'pinch', angle: -12 },
          { hand: [39, 58], elbow: [48, 88], shape: 'pinch', angle: 192 },
        ],
        face: 'calm',
        held:
          line('M-13 57Q-24 49 -30 55M-13 65Q-24 67 -30 58M13 57Q24 49 30 55M13 65Q24 67 30 58', { w: 2.2 }) +
          line('M-14 56Q0 51.500 14 56V65Q9 74 0 74T-14 65Z', f(palette.blue[100])) +
          line('M-9 60H9M-9 65H9', { w: 1.8, stroke: palette.blue[300] }),
      }),
  }),
  scene({
    name: 'smoke',
    ko: '담배를 피운다',
    en: 'Smoking',
    zh: '抽烟',
    looks: { person: { top: 'turtle' } },
    box: [-50, 0, 132, 222],
    draw: ({ person }) =>
      person({
        ...st,
        arms: [{ hand: [33, 72], elbowNear: [21, 108], shape: 'cigarette', angle: -98 }, 'rest'],
        look: 4,
        face: 'calm',
        over:
          line('M34 57L46.500 55.400', { w: 7, cap: 'butt' }) +
          line('M33 57.200L44 55.800', { w: 3.2, stroke: palette.white, cap: 'butt' }) +
          line('M43 56L45 55.700', { w: 3.6, stroke: palette.red[300] }),
        held:
          line('M15 59.500L45 55.600', { w: 7 }) +
          line('M15 59.500L45 55.600', { w: 3.2, stroke: palette.white }) +
          line('M15 59.500L21 58.700', { w: 3.2, stroke: palette.yellow[400] }) +
          line('M42 56L44.500 55.700', { w: 3.6, stroke: palette.red[300] }),
      }) + line('M51 46q-7 -8 0 -16t0 -16M61 42q-6 -7 0 -14t0 -12', { w: 3, stroke: colors.metalShadow }),
  }),
]
