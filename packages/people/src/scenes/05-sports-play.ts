import { type Scene, scene } from '../scene.ts'
import type { Actor } from '../body/person.ts'
import type { Grip } from '../body/hands.ts'
import type { Must, Pose } from '../body/pose.ts'
import { clothes, colors, hairColors, palette } from '@chatdraw/colors'
import { prop as p } from '../props.ts'
import { w, f, st, step, R, seat, chair, ring, g, trousers, sporty, ground, wave, note, ball, PAD } from './kit.ts'
import { bar, line, type Point } from '../pen.ts'
export const scenes: Scene[] = [
  scene({
    name: 'swim',
    ko: '자유형으로 수영한다',
    en: 'Swimming',
    zh: '自由泳',
    box: [-104, 30, 216, 174],
    draw: ({ person }) =>
      `<g transform="translate(12 130) rotate(82) translate(0 -90)">${person({
        ...st,
        lean: 0,
        arms: [
          { hand: [-6, 2], elbow: [-27, 46] },
          { hand: [2, 134], elbow: [2, 112], shape: 'none' },
        ],
        feet: [
          [18, 200],
          [28, 196],
        ],
        tilt: -70,
        look: 4,
        face: 'smile',
        must: { top: 'jacket', shirt: clothes.navy, bottom: 'pants', pants: clothes.navy, hair: 'bald', specs: false, beard: false },
        held: g(1, 48, line('M-22 -4Q-23 -27 0 -28Q23 -27 22 -4Q0 -13 -22 -4Z', f(palette.red[300])) + line('M-15 -17Q-7 -22 2 -22', { w: 2.2, stroke: palette.white }), -70),
      })}</g>` +
      line('M-104 134Q-92 124 -80 134T-56 134T-32 134T-8 134T16 134T40 134T64 134T88 134T112 134V204H-104Z', { fill: colors.water, stroke: 'none' }) +
      line('M-104 134Q-92 124 -80 134T-56 134T-32 134T-8 134T16 134T40 134T64 134T88 134T112 134', { w: 3, stroke: colors.waterEdge }) +
      (
        [
          [-54, 128, 6],
          [-44, 121, 8],
          [-33, 127, 7],
          [-43, 132, 7],
          [21, 133, 5],
          [27, 130, 6],
          [33, 135, 5],
        ] as const
      )
        .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${palette.sky[100]}" stroke="${colors.waterEdge}" stroke-width="2.6"/>`)
        .join('') +
      wave(-88, 154, 3) +
      wave(24, 160, 2) +
      wave(-40, 180, 4) +
      line('M-78 116l-6 -12M-66 112l1 -14M-86 124l-10 -7M74 74l8 -7M82 84l11 -1', { w: 3, stroke: colors.waterEdge }),
  }),
  scene({
    name: 'meditate',
    ko: '명상한다',
    en: 'Meditating',
    zh: '冥想',
    box: [-70, 12, 140, 204],
    draw: ({ person }) =>
      line('M-58 204Q-58 198 -50 198H50Q58 198 58 204T50 211H-50Q-58 211 -58 204Z', f(palette.purple[100])) +
      person({
        hip: [0, 170],
        arms: [
          { hand: [-38, 176], elbow: [-34, 144] },
          { hand: [38, 176], elbow: [34, 144] },
        ],
        legs: 'cross',
        face: 'sleep',
        must: { bottom: 'pants' },
      }),
  }),
  scene({
    name: 'tai-chi',
    ko: '태극권을 한다',
    en: 'Doing tai chi',
    zh: '打太极拳',
    box: [-72, 12, 162, 210],
    draw: ({ person }) =>
      person({
        hip: [8, 154],
        lean: -2,
        arms: [
          { hand: [-34, 140], elbow: [-36, 112], shape: 'open' },
          { hand: [62, 96], elbow: [40, 106], shape: 'open' },
        ],
        feet: [
          [-34, 204],
          [26, 206],
        ],
        look: 4,
        face: 'calm',
        must: { top: 'jacket', shirt: palette.gray[50], bottom: 'pants', pants: palette.gray[50] },
        worn: line('M7 90V150', { w: 1.8, stroke: colors.metalShadow }) + [98, 112, 126, 140].map((y) => line(`M2 ${y}h10`, { w: 3 })).join(''),
      }) + line('M-58 128q-8 14 4 24M74 78q8 12 4 24', { w: 2.8, stroke: palette.blue[300] }),
  }),
  scene({
    name: 'ballet',
    ko: '발레를 한다',
    en: 'Dancing ballet',
    zh: '跳芭蕾',
    box: [-70, -20, 140, 240],
    draw: ({ person }) =>
      person({
        hip: [0, 130],
        arms: [
          { hand: [-9, -2], elbow: [-40, 32] },
          { hand: [9, -2], elbow: [40, 32] },
        ],
        feet: [
          [-2, 196],
          [2, 170],
        ],
        knee: [1, -1],
        shoes: 'none',
        face: 'smile',
        must: { top: 'turtle', shirt: clothes.peach, bottom: 'pants', pants: clothes.peach },
        held: line('M-11 186Q-2 190 7 186L5 201L1 214Q-2 217 -5 214L-9 201Z', f(palette.red[300])) + line('M10 160Q14 168 8 175L-6 181Q-15 183 -12 176L0 163Z', f(palette.red[300])),
        over:
          line('M-17 124Q-44 122 -52 134Q-42 143 -34 138Q-26 147 -14 140Q-4 149 6 141Q18 148 28 139Q40 143 52 134Q44 122 17 124Q0 130 -17 124Z', f(palette.red[100])) +
          line('M-12 129L-24 138M0 130V142M12 129L24 137', { w: 1.8, stroke: palette.red[300] }),
      }),
  }),
  scene({
    name: 'hike',
    ko: '배낭을 메고 산을 오른다',
    en: 'Hiking',
    zh: '背包登山',
    box: [-84, 0, 196, 216],
    draw: ({ person }) =>
      line('M-40 212L22 70L46 108L62 88L112 212Z', { fill: palette.green[100], w: 2.6 }) +
      line('M22 70L9 100L20 94L27 104L35 90Z', { fill: palette.white, w: 2.4 }) +
      line('M-84 212L-10 206L40 190L112 178V212Z', f(colors.grass)) +
      person({
        ...step,
        at: -14,
        lean: 8,
        feet: [
          [-22, 198],
          [24, 188],
        ],
        arms: [
          { hand: [35, 122], elbowNear: [14, 116], shape: 'grip', angle: 80 },
          { hand: [50, 112], elbow: [30, 122], shoulder: 6, shape: 'grip', angle: 80 },
        ],
        face: 'smile',
        must: trousers,
        behind:
          '<g transform="translate(9 0)">' +
          bar(41, 92, 58, 186, 5, colors.wood) +
          bar(-38, 76, -20, 76, 8, palette.indigo[400]) +
          line('M-18 80H-34Q-42 80 -42 90V124Q-42 132 -34 132H-14Z', f(palette.blue[400])) +
          line('M-42 108H-30V126H-42', { w: 2.4 }) +
          '</g>',
        held:
          line('M8 90Q17 98 14 110Q10 125 -11 126', { w: 7, cap: 'butt' }) +
          line('M8 90Q17 98 14 110Q10 125 -11 126', { cap: 'butt', w: 3, stroke: palette.blue[400] }) +
          bar(33, 106, 46, 192, 5, colors.wood),
      }),
  }),
  scene({
    name: 'ski',
    ko: '스키를 탄다',
    en: 'Skiing',
    zh: '滑雪',
    box: [-98, 4, 204, 212],
    draw: ({ person }) =>
      line('M-96 178L104 214H-96Z', { fill: colors.snow, w: 3 }) +
      line('M-36 182L62 200Q72 201 75 193', { w: 9 }) +
      line('M-36 182L62 200Q72 201 75 193', { w: 3.4, stroke: palette.red[400] }) +
      g(
        -2,
        -13,
        person({
          ...st,
          hip: [-8, 146],
          lean: 16,
          feet: [
            [-4, 194],
            [8, 196],
          ],
          arms: [
            { hand: [34, 126], elbowNear: [14, 122], shape: 'grip', angle: 133 },
            { hand: [38, 120], elbowNear: [18, 118], shape: 'grip', angle: 133 },
          ],
          shoes: 'none',
          face: 'grin',
          must: { ...trousers, specs: false },
          behind: bar(45, 109, -34, 176, 3.8, colors.darkPlastic) + ring(-27, 170, 4, colors.darkPlastic),
          held: bar(41, 118, -22, 186, 3.8, colors.darkPlastic) + ring(-16, 180, 4, colors.darkPlastic),
          over:
            line('M-9 45H33', { w: 5, stroke: colors.darkPlastic }) +
            line('M-5 40H29Q31 40 31 44V49Q31 53 27 53H16L12 49L8 53H-1Q-5 53 -5 49Z', f(palette.orange[200])) +
            line('M0 45h7M17 45h7', { w: 2, stroke: palette.white }) +
            line('M-4 40H28', { w: 1.8, stroke: colors.metal }),
        }),
      ) +
      g(-7, 180, line('M-9 -12H6V-1L13 1Q16 3 15 8H-9Z', f(colors.darkPlastic)) + line('M-8 -5H5', { w: 2, stroke: palette.white }), 10) +
      g(10, 178, line('M-9 -12H6V-1L13 1Q16 3 15 8H-9Z', f(colors.darkPlastic)) + line('M-8 -5H5', { w: 2, stroke: palette.white }), 10) +
      line('M-46 188L54 206Q64 207 67 199', { w: 9 }) +
      line('M-46 188L54 206Q64 207 67 199', { w: 3.4, stroke: palette.red[300] }) +
      line('M-70 160h-14M-62 146h-18M-60 200l-14 -8M-54 204l-10 2', { w: 3 }),
  }),
  scene({
    name: 'snowboard',
    ko: '스노보드를 탄다',
    en: 'Snowboarding',
    zh: '单板滑雪',
    box: [-98, 4, 204, 212],
    draw: ({ person }) =>
      line('M-96 184L104 214H-96Z', { fill: colors.snow, w: 3 }) +
      person({
        hip: [0, 140],
        lean: 6,
        arms: [
          { hand: [-56, 98], elbow: [-34, 109] },
          { hand: [57, 90], elbow: [37, 107] },
        ],
        feet: [
          [-24, 188],
          [26, 196],
        ],
        toes: [1, 1],
        knee: [1, -1],
        look: 5,
        shoes: 'none',
        face: 'smile',
        must: { ...trousers, specs: false },
        over: line('M-9 39H22Q24 39 24 42V47Q24 50 21 50H11L7 47L3 50H-6Q-9 50 -9 47Z', f(palette.orange[200])),
      }) +
      line('M-60 180Q-54 189 -44 190L48 206Q60 208 66 202', { w: 11 }) +
      line('M-60 180Q-54 189 -44 190L48 206Q60 208 66 202', { w: 5, stroke: palette.teal[200] }) +
      (
        [
          [-24, 181],
          [26, 190],
        ] as const
      )
        .map(([x, y]) =>
          g(
            x,
            y,
            line('M-9 -13H7V-1L13 1Q16 3 15 8H-9Z', f(colors.darkPlastic)) +
              line('M-9 -6H7', { w: 2, stroke: palette.white }) +
              line('M-10 2H12', { w: 5 }) +
              line('M-10 2H12', { w: 2, stroke: palette.red[300] }),
            9,
          ),
        )
        .join('') +
      line('M-70 178l-14 -8M-66 192h-16M-60 200l-10 8', { w: 3 }),
  }),
  scene({
    name: 'throw',
    ko: '공을 던진다',
    en: 'Throwing a ball',
    zh: '投球',
    looks: { person: { bottom: 'pants' } },
    box: [-74, -14, 148, 236],
    draw: ({ person }) =>
      person({
        ...step,
        lean: -6,
        arms: [
          { hand: [-47, 55], elbow: [-38, 92] },
          { hand: [46, 95], elbowNear: [23, 106] },
        ],
        face: 'calm',
      }) +
      line('M-54 50L-55 37.500M-47 50L-46.500 36M-41 52L-38 41', { w: 8 }) +
      line('M-54 50L-55 37.500M-47 50L-46.500 36M-41 52L-38 41', { w: 3.4, stroke: person.look.skin }) +
      ball(-48, 47, 9.5, palette.white, line('M-6 -7q5 7 0 14M6 -7q-5 7 0 14', { w: 1.8, stroke: palette.red[400] })) +
      '' +
      p.arrow(-55, 26, -24, -16, 46, 12),
  }),
  scene({
    name: 'basketball',
    ko: '농구공을 튀긴다',
    en: 'Dribbling a basketball',
    zh: '运篮球',
    box: [-54, 0, 138, 218],
    draw: ({ person }) =>
      person({
        ...step,
        lean: 8,
        arms: [
          { hand: [38, 126], elbowNear: [18, 114], shape: 'open', angle: 62 },
          { hand: [-20, 134], elbowNear: [-16, 110] },
        ],
        up: 4,
        face: 'smile',
        must: sporty,
      }) +
      ball(44, 170, 16, palette.yellow[400], line('M-15 0H15M0 -15V15M-11 -11Q-3 0 -11 11M11 -11Q3 0 11 11', { w: 2 })) +
      line('M67 150v-9M73 160v-9', { w: 3 }) +
      ground(-46, 76, 215),
  }),
  scene({
    name: 'golf',
    ko: '골프를 친다',
    en: 'Playing golf',
    zh: '打高尔夫',
    looks: { person: { bottom: 'pants', top: 'plain', shirt: clothes.sky, pants: clothes.navy } },
    box: [-72, 10, 180, 208],
    draw: ({ person }) =>
      line('M-70 212Q-10 203 104 208V216H-70Z', { fill: colors.grass, w: 2.6 }) +
      line('M88 207V150', { w: 3 }) +
      line('M88 150L70 157L88 164Z', { fill: palette.red[300], w: 2.4 }) +
      person({
        hip: [0, 142],
        nod: [2, 3],
        up: 5,
        feet: [
          [-30, 204],
          [30, 204],
        ],
        arms: [
          { hand: [5, 131], elbow: [-20, 112] },
          { hand: [8, 121], elbow: [27, 106], shape: 'grip', angle: 97 },
        ],
        face: 'calm',
        held: bar(8, 114, -9, 197, 4, colors.metal) + line('M-12 194L-4 196L1 202Q2 207 -3 207H-14Z', f(colors.darkPlastic)),
      }) +
      ring(6, 206, 4.5),
  }),
  scene({
    name: 'climb',
    ko: '암벽을 오른다',
    en: 'Rock climbing',
    zh: '攀岩',
    looks: { person: { top: 'turtle', shirt: clothes.teal } },
    box: [-70, -6, 164, 222],
    draw: ({ person }) =>
      line('M22 -6H92V214H8L20 160L6 120L24 76L12 34Z', { fill: palette.sand[400], w: 3 }) +
      line('M40 20l14 10M66 70l12 -8M44 118l16 6M64 170l14 -10M34 190l10 6', { w: 2.4, stroke: palette.brown[300] }) +
      (
        [
          [4, 206, palette.teal[200]],
          [12, 184, palette.yellow[100]],
          [46, 58, palette.blue[400]],
          [58, 140, palette.red[300]],
          [40, 152, palette.yellow[100]],
        ] as const
      )
        .map(([x, y, c]) => line(`M${x} ${y}q4 -8 12 -5t8 9q-8 6 -16 3z`, f(c)))
        .join('') +
      (
        [
          [20, 47, palette.red[300]],
          [16, 87, palette.yellow[100]],
        ] as const
      )
        .map(([x, y, c]) => g(x, y, line('M0 0q4 -8 12 -5t8 9q-8 6 -16 3z', { fill: c, w: 1.6 }), 0, 1.9))
        .join('') +
      person({
        ...st,
        at: -20,
        hip: [-4, 136],
        lean: 8,
        feet: [
          [20, 197],
          [32, 174],
        ],
        arms: [
          { hand: [47, 41], elbowNear: [31, 70], shape: 'grip', angle: 12 },
          { hand: [43, 80], elbow: [24, 98], shape: 'grip', angle: 12, onTop: true },
        ],
        up: -4,
        face: 'calm',
        must: { bottom: 'pants' },
        over: line('M-14 130H11M-10 150Q0 156 12 148', { w: 7 }) + line('M-14 130H11M-10 150Q0 156 12 148', { w: 2.6, stroke: palette.red[300] }) + ring(6, 134, 4, palette.yellow[100]),
      }) +
      line('M-14 136Q-50 172 -44 212', { w: 3, stroke: palette.red[600] }),
  }),
  scene({
    name: 'cartwheel',
    ko: '옆돌기를 한다',
    en: 'Doing a cartwheel',
    zh: '侧手翻',
    looks: { person: { top: 'turtle' } },
    box: [-128, -20, 234, 250],
    draw: ({ person }) =>
      ground(-90, 86, 217) +
      '<g transform="rotate(-16 -34 206)">' +
      `<g transform="translate(0 109) rotate(180) translate(0 -108)">${person({
        arms: [
          { hand: [-34, 26], elbow: [-33, 54] },
          { hand: [35, 4], elbow: [34, 45] },
        ],
        feet: [
          [-54, 182],
          [54, 182],
        ],
        knee: [1, -1],
        face: 'grin',
        must: { bottom: 'pants' },
      })}</g>` +
      '</g>' +
      p.arrow(-78, 40, -60, 2, -20, -8),
  }),
  scene({
    name: 'surf',
    ko: '서핑을 한다',
    en: 'Surfing',
    zh: '冲浪',
    box: [-96, 0, 212, 216],
    draw: ({ person }) =>
      line('M-96 188Q-84 66 -6 36Q-34 70 -14 122Q12 178 116 192V214H-96Z', f(colors.water)) +
      line('M-32 62Q-12 28 8 31Q20 36 12 50Q6 42 -1 46Q0 57 -9 60Q-15 54 -21 62Q-25 72 -31 72Z', { fill: palette.blue[50], w: 2.8 }) +
      line('M-78 190Q-64 110 -34 78M-52 194Q-46 150 -32 122M-22 180Q-28 168 -28 156', { w: 2.4, stroke: palette.white }) +
      person({
        at: 46,
        hip: [0, 144],
        lean: 6,
        arms: [
          { hand: [-53, 93], elbow: [-34, 108] },
          { hand: [55, 86], elbow: [36, 103] },
        ],
        feet: [
          [-22, 186],
          [24, 192],
        ],
        knee: [1, -1],
        look: 4,
        face: 'grin',
        shoes: 'bare',
        must: sporty,
      }) +
      g(46, 199, line('M-54 -6Q-20 -8 44 -2Q58 0 60 -6Q58 8 40 8Q-30 8 -54 -6Z', f(palette.yellow[100])) + line('M-34 0Q0 2 44 3', { w: 2.2, stroke: palette.red[300] })) +
      wave(-90, 206, 3) +
      line('M-24 192l-12 -6M-22 200h-14M94 188l8 -8', { w: 3, stroke: palette.white }),
  }),
  scene({
    name: 'row',
    ko: '배에서 노를 젓는다',
    en: 'Rowing a boat',
    zh: '划船',
    looks: { person: { top: 'turtle' } },
    box: [-106, 22, 206, 194],
    draw: ({ person }) => {
      const a: Pose = {
        ...seat,
        at: -8,
        hip: [-6, 166],
        lean: -8,
        feet: [
          [24, 190],
          [20, 190],
        ],
        arms: [
          { hand: [44, 111], elbowNear: [18, 122] },
          { hand: [29, 123], elbowNear: [4, 128] },
        ],
        face: 'smile',
        must: { bottom: 'pants' },
      }
      return (
        person(a) +
        line('M-66 168H80Q78 200 56 204H-42Q-62 200 -66 168Z', f(colors.wood)) +
        line('M-61 180H78', { w: 2.2, stroke: colors.lightWood }) +
        bar(52, 97, -76, 200, 5, colors.lightWood) +
        line('M-66 186L-60 194L-88 214Q-98 218 -96 208Z', f(colors.lightWood)) +
        line('M-40 160q0 9 7 9t7 -9M-33 169v5', { w: 4 }) +
        person.hands(
          [
            { at: [44, 111], shape: 'grip', angle: 141 },
            { at: [29, 123], shape: 'grip', angle: 141 },
          ],
          { at: -8 },
        ) +
        line('M-108 202Q-96 192 -84 202T-60 202T-36 202T-12 202T12 202T36 202T60 202T84 202T108 202V218H-108Z', { fill: colors.water, w: 3, stroke: colors.waterEdge })
      )
    },
  }),
  scene({
    name: 'juggle',
    ko: '저글링을 한다',
    en: 'Juggling',
    zh: '抛接杂耍',
    box: [-66, -18, 132, 240],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-51, 92], elbow: [-36, 117], shape: 'open', angle: -95 },
          { hand: [51, 88], elbow: [36, 115], shape: 'open', angle: -85 },
        ],
        up: -4,
        face: 'smile',
      }) +
      ring(-53, 66, 9, palette.red[300]) +
      ring(-22, 8, 9, palette.yellow[100]) +
      ring(14, -4, 9, palette.teal[200]) +
      ring(40, 34, 9, palette.blue[400]) +
      line('M-50 48q3 -14 13 -25M48 54q2 8 0 14M-6 -8q4 -3 8 -3', { w: 2.6 }),
  }),
  scene({
    name: 'dance',
    ko: '신나게 춤춘다',
    en: 'Dancing',
    zh: '跳舞',
    box: [-76, 0, 150, 222],
    draw: ({ person }) =>
      person({
        hip: [2, 142],
        lean: -6,
        nod: [-3, 2],
        arms: [
          { hand: [-40, 50], elbow: [-44, 84] },
          { hand: [42, 120], elbow: [36, 104] },
        ],
        feet: [
          [-10, 206],
          [30, 190],
        ],
        knee: [1, -1],
        face: 'grin',
        must: trousers,
      }) +
      note(44, 42) +
      note(60, 72, 0.85) +
      note(-58, 28, 0.9) +
      line('M-34 214h40M-52 118q-8 8 -4 18M54 134q8 8 2 18', { w: 3 }),
  }),
  scene({
    name: 'fence',
    ko: '펜싱을 한다',
    en: 'Fencing',
    zh: '击剑',
    people: ['one', 'other'],
    box: [-116, 8, 232, 214],
    draw: ({ one, other }) => {
      const mask = g(
          1.5,
          56,
          line('M-13 14Q1 24 15 14L14 30Q1 37 -12 30Z', { fill: palette.white, w: 2.6 }) +
            line('M-16 -7Q-15 -19 0 -19T17 -7V5Q14 18 2 19Q-13 17 -16 5Z', f(palette.gray[500])) +
            line('M-9 -14V11M-2 -17V15M5 -17V16M11 -14V12M-14 -8H15M-14 0H15M-13 8H13', { w: 1.3 }),
        ),
        a: Pose = {
          ...st,
          lean: 6,
          hip: [-6, 150],
          feet: [
            [-36, 204],
            [30, 206],
          ],
          arms: [
            { hand: [37, 108], elbowNear: [16, 116], shape: 'grip', angle: -27 },
            { hand: [-30, 90], elbow: [-33, 113], shoulder: -7 },
          ],
          face: 'none',
          glove: palette.gray[50],
          must: { top: 'jacket', shirt: clothes.white, bottom: 'pants', pants: palette.gray[50], hair: 'bald', specs: false, beard: false },
        }
      return (
        one({ ...a, at: -64, held: mask }) +
        other({
          ...a,
          at: 64,
          flip: true,
          arms: [
            { hand: [-30, 90], elbow: [-33, 113], shoulder: -7 },
            { hand: [37, 112], elbowNear: [16, 118], shape: 'grip', angle: -27 },
          ],
          far: [true, false],
          held: mask,
        }) +
        line('M-14 104L35 79M14 108L-35 83', { w: 4 }) +
        line('M-14 104L33 80M14 108L-33 84', { w: 1.4, stroke: colors.metal }) +
        '<ellipse cx="-15" cy="104.500" rx="3.6" ry="8" transform="rotate(-27 -15 104.500)" fill="' +
        colors.metal +
        '" stroke="' +
        colors.outline +
        '" stroke-width="3"/><ellipse cx="15" cy="108.500" rx="3.6" ry="8" transform="rotate(27 15 108.500)" fill="' +
        colors.metal +
        '" stroke="' +
        colors.outline +
        '" stroke-width="3"/>' +
        line('M0 78v-11M-9 81l-6 -9M9 81l6 -9', { w: 3 })
      )
    },
  }),
  scene({
    name: 'wrestle',
    ko: '씨름을 한다',
    en: 'Wrestling',
    zh: '摔跤',
    people: ['one', 'other'],
    looks: { one: { hair: 'fringe', dye: hairColors.brown }, other: { hair: 'bun' } },
    box: [-108, 14, 216, 206],
    draw: ({ one, other }) => {
      const wear: Must = { top: 'jacket', bottom: 'shorts', pants: palette.sky[100], specs: false, beard: false },
        G = (k: number): Omit<Grip, 'at'> => ({ shape: 'grip', angle: k }),
        // Points of the hands in the picture: each one grips the belt and the thigh strap of the other
        a: Pose = {
          ...st,
          at: -30,
          hip: [-26, 152],
          lean: 33,
          nod: [-8.5, 2],
          tilt: 5,
          up: 1,
          feet: [
            [-50, 201],
            [0, 206],
          ],
          toes: [1, 1],
          face: 'calm',
          shoes: 'bare',
          arms: [
            { hand: [44, 143], elbow: [19, 127], ...G(0) },
            { hand: [42, 163], elbow: [27, 133], shoulder: 8, ...G(10) },
          ],
          must: { ...wear, shirt: clothes.peach },
        },
        b: Pose = { ...a, at: 30, flip: true, must: { ...wear, shirt: palette.blue[100] } }
      const low = (who: Actor, { at, flip }: Pose) => who.hands([{ at: [42, 163], ...G(10) }], { at, flip })
      return (
        line('M-104 207Q0 196 104 207Q96 217 0 218Q-96 217 -104 207Z', { fill: palette.sand[200], w: 2.6 }) +
        one.body({ ...a, satba: palette.red[300] }) +
        other.body({ ...b, satba: palette.blue[400] }) +
        low(other, b) +
        low(one, a) +
        other.arms(b) +
        one.arms(a) +
        line('M-90 194l-9 -4M90 194l9 -4', { w: 3 })
      )
    },
  }),
  scene({
    name: 'skate',
    ko: '롤러스케이트를 탄다',
    en: 'Roller skating',
    zh: '轮滑',
    box: [-86, -6, 160, 224],
    draw: ({ person }) =>
      person({
        ...st,
        hip: [-2, 130],
        lean: 14,
        nod: [1, 1],
        look: 6,
        arms: [
          { hand: [-36, 116], elbow: [-28, 92] },
          { hand: [52, 92], elbowNear: [32, 106] },
        ],
        feet: [
          [-42, 160],
          [20, 186],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        skates: true,
        face: 'grin',
        must: trousers,
      }) +
      p.motion(-62, 84) +
      ground(-56, 66, 212),
  }),
  scene({
    name: 'swing',
    ko: '그네를 탄다',
    en: 'On a swing',
    zh: '荡秋千',
    looks: { person: { bottom: 'pants' } },
    box: [-88, 0, 212, 218],
    draw: ({ person }) =>
      bar(-66, 8, 102, 8, 8, colors.wood) +
      bar(-60, 10, -76, 212, 8, colors.wood) +
      bar(92, 10, 112, 212, 8, colors.wood) +
      g(
        3,
        8,
        person({
          side: true,
          lean: -17,
          hip: [-6, 152],
          nod: [-3, 1],
          feet: [
            [38, 172],
            [34, 176],
          ],
          knee: [-1, -1],
          toes: [1, 1],
          far: [false, true],
          look: 5,
          arms: [
            { hand: [4, 112], elbow: [-9, 134], shape: 'grip', angle: 90 },
            { hand: [15, 88], elbow: [7, 114], shoulder: 6, shape: 'grip', angle: 90, onTop: true },
          ],
          face: 'grin',
          must: { bottom: 'pants' },
          behind: line('M15 0L15 160', { w: 5 }) + line('M15 0L15 160', { w: 1.6, stroke: colors.lightWood }) + bar(-22, 162, 20, 162, 7, palette.red[300]),
          held: line('M4 0L4 160', { w: 5 }) + line('M4 0L4 160', { w: 1.6, stroke: colors.lightWood }),
        }),
        -12,
      ) +
      line('M-56 172q-9 -12 -7 -26M-44 188q-6 -4 -9 -9', { w: 3 }),
  }),
  scene({
    name: 'dog-play',
    ko: '강아지와 뛰논다',
    en: 'Playing with a dog',
    zh: '和小狗玩耍',
    looks: { person: { bottom: 'pants' } },
    box: [-80, 0, 186, 218],
    draw: ({ person }) =>
      person({
        at: -26,
        hip: [0, 136],
        lean: 8,
        arms: [
          { hand: [-22, 136], elbowNear: [-32, 112] },
          { hand: [47, 68], elbow: [45, 99] },
        ],
        feet: [
          [-38, 186],
          [14, 206],
        ],
        knee: [-1, -1],
        toes: [1, 1],
        look: 3,
        up: -3,
        face: 'grin',
      }) +
      `<g transform="translate(6 -26) rotate(-14 60 180)">${p.puppy(18, true)}</g>` +
      line('M-60 214h150', { w: 3 }) +
      line('M28 56Q46 26 70 34', { w: 2.4, dash: '1 6' }) +
      ring(78, 38, 7, palette.red[300]),
  }),
  scene({
    name: 'lie-phone',
    ko: '누워서 휴대폰을 본다',
    en: 'Lying down with a phone',
    zh: '躺着看手机',
    looks: { person: { bottom: 'pants', hair: 'side' } },
    box: [-110, 98, 222, 126],
    draw: ({ person }) =>
      line('M-104 150Q-104 140 -94 140T-84 150V206H-104Z', f(palette.teal[300])) +
      line('M-88 192Q-96 172 -80 170Q-60 166 -40 170Q-30 180 -36 192Z', f(palette.yellow[100])) +
      g(
        -112,
        172,
        person({
          ...st,
          lean: 0,
          arms: [
            { hand: [49, 71], elbow: [24, 94], shape: 'grip', angle: 90 },
            { hand: [53, 75], elbow: [28, 96], shape: 'grip', angle: 90 },
          ],
          shoes: 'none',
          feet: [
            [-8, 206],
            [-5, 205],
          ],
          knee: [-1, -1],
          look: 6,
          nod: [9, 1],
          face: 'smile',
          held:
            '<g transform="translate(0 9)">' +
            line('M50 38H52.500Q54.500 38 54.500 41V78Q54.500 81 52.500 81H50Q48 81 48 78V41Q48 38 50 38Z', f(palette.gray[500])) +
            line('M48.500 44v28', { w: 3, stroke: colors.litScreen }) +
            '</g>',
        }),
        -90,
      ) +
      line('M28 187V166Q28 157 38 157H88Q102 157 102 170V187Z', f(palette.yellow[100])) +
      line('M28 170H102', { w: 2, stroke: palette.yellow[400] }) +
      line('M-88 184H106V194H-88Z', w) +
      line('M-88 192H106V210H-88Z', f(palette.teal[200])) +
      line('M-94 210v7M96 210v7', { w: 7 }),
  }),
  scene({
    name: 'music',
    ko: '헤드폰으로 음악을 듣는다',
    en: 'Listening to music',
    zh: '戴耳机听音乐',
    box: [-66, 0, 136, 222],
    draw: ({ person }) =>
      person({
        nod: [2, 1],
        arms: [{ hand: [-24, 48], elbow: [-42, 80] }, R],
        face: 'smile',
        over:
          line('M-19 40Q-17 24 2 24T23 40', { w: 8 }) +
          line('M-19 40Q-17 24 2 24T23 40', { w: 3.4, stroke: palette.red[300] }) +
          line('M-24 40h7v18h-7q-3 0 -3 -3v-12q0 -3 3 -3zM21 40h7q3 0 3 3v12q0 3 -3 3h-7z', f(palette.red[300])),
        grips: [{ at: [-27, 53], shape: 'clutch', angle: -25 }],
      }) +
      note(44, 34) +
      note(58, 60, 0.8) +
      note(-46, 24, 0.85),
  }),
  scene({
    name: 'ice-cream',
    ko: '아이스크림을 먹는다',
    en: 'Eating ice cream',
    zh: '吃冰淇淋',
    box: [-46, 0, 120, 222],
    draw: ({ person }) =>
      person({
        ...st,
        arms: [{ hand: [41, 97], elbowNear: [30, 120] }, 'rest'],
        look: 3,
        face: 'talk',
        held: g(
          10,
          4,
          line('M20 74H42L32 116L30 116Z', f(palette.yellow[400])) +
            line('M24 80L34 95M37 80L28 95', { w: 1.7, stroke: palette.brown[300] }) +
            line('M20 75Q14 62 23 57Q23 45 33 46Q43 47 40 58Q49 66 41 75Q31 80 20 75Z', f(palette.red[100])) +
            ring(33, 42, 4, palette.red[300]),
        ),
      }),
  }),
  scene({
    name: 'pet-dog',
    ko: '강아지를 쓰다듬는다',
    en: 'Petting a dog',
    zh: '抚摸小狗',
    box: [-94, 40, 192, 176],
    draw: ({ person }) =>
      person({
        ...st,
        at: -34,
        hip: [-8, 170],
        lean: 12,
        heel: 0,
        toes: [1, 1],
        feet: [
          [-33, 193],
          [16, 206],
        ],
        nod: [3, 3],
        up: 4,
        arms: [{ hand: [55, 132], elbowNear: [24, 126] }, 'rest'],
        face: 'smile',
        must: trousers,
      }) +
      g(84, 0, p.puppy(0), 0, 1, true) +
      person.arms({ ...st, at: -34, hip: [-8, 170], lean: 12, arms: [{ hand: [55, 132], elbowNear: [24, 126] }, 'rest'], must: trousers }) +
      p.heart(56, 102, colors.heart),
  }),
  scene({
    name: 'video-game',
    ko: '소파에 앉아 게임을 한다',
    en: 'Playing a video game',
    zh: '坐在沙发上玩游戏',
    box: [-84, 20, 168, 198],
    draw: ({ person }) =>
      line('M-60 212V124Q-60 112 -48 112H48Q60 112 60 124V212Z', f(palette.teal[300])) +
      line('M-46 176H46V206H-46Z', f(palette.teal[200])) +
      person({
        hip: [0, 170],
        floor: 207,
        arms: [
          { hand: [-25, 151], elbow: [-40, 136] },
          { hand: [25, 151], elbow: [40, 136] },
        ],
        legs: 'sit',
        face: 'grin',
        up: 2,
        must: { bottom: 'pants' },
        over: g(0, 146, PAD(0, 0), 0, 1.35),
        grips: [
          { at: [-26, 152], shape: 'clutch', angle: 0 },
          { at: [26, 152], shape: 'clutch', angle: 180 },
        ],
      }) +
      line('M-74 160H-52Q-48 160 -48 166V208H-74ZM74 160H52Q48 160 48 166V208H74Z', f(palette.teal[300])) +
      line('M-68 210v4M68 210v4', { w: 7 }),
  }),
  scene({
    name: 'vr',
    ko: 'VR을 체험한다',
    en: 'Trying VR',
    zh: '体验 VR',
    box: [-78, 0, 156, 222],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-46, 92], elbow: [-38, 112], shape: 'open' },
          { hand: [48, 78], elbow: [38, 104], shape: 'open' },
        ],
        nod: [0, -1],
        face: 'talk',
        must: { specs: false },
        over:
          line('M-19 35H19Q22 35 22 38V48Q22 51 19 51H6L0 47L-6 51H-19Q-22 51 -22 48V38Q-22 35 -19 35Z', f(colors.darkPlastic)) +
          line('M-15 40H15', { w: 2.2, stroke: palette.blue[400] }) +
          line('M-22 43L-19 40M22 43L19 40', { w: 6 }),
      }) +
      g(-58, 62, line('M-7 -7h14v14h-14z', f(palette.yellow[100])), 14) +
      ring(60, 46, 7, palette.green[100]) +
      line('M-52 36l5 -9l5 9z', f(palette.red[300])) +
      line('M50 116l5 5M44 122l3 6', { w: 2.6 }),
  }),
  scene({
    name: 'chess',
    ko: '체스를 둔다',
    en: 'Playing chess',
    zh: '下国际象棋',
    people: ['one', 'other'],
    looks: { other: { dye: hairColors.gray }, one: { top: 'tee', shirt: clothes.coral, bottom: 'pants', pants: clothes.navy } },
    box: [-128, 0, 256, 222],
    draw: ({ one, other }) => {
      const a: Pose = {
          ...seat,
          at: -72,
          arms: [
            { hand: [4, 150], elbowNear: [-14, 132] },
            { hand: [51, 111], elbow: [27, 106], shoulder: 10, onTop: true },
          ],
          up: 4,
          face: 'calm',
          behind: chair,
        },
        b: Pose = {
          ...seat,
          at: 72,
          flip: true,
          arms: [
            { hand: [4, 150], elbowNear: [-14, 132] },
            { hand: [7, 88], elbow: [22, 114] },
          ],
          up: 4,
          face: 'calm',
          behind: chair,
        },
        D = palette.sky[400],
        pawn = (x: number, y: number, c: string) => g(x, y, line('M-6 0Q-2 -5 -2.500 -11H2.500Q2 -5 6 0Z', { fill: c, w: 2.2 }) + ring(0, -14, 4.2, c, 2.2)),
        king = (x: number, y: number, c: string) => g(x, y, line('M-7 0Q-3 -8 -5 -18H5Q3 -8 7 0Z', { fill: c, w: 2.2 }) + line('M0 -18V-27M-3.500 -23.500H3.500', { w: 2.6 }))
      return (
        other(b) +
        one(a) +
        p.stand(-40, 152, 80) +
        line('M-30 140H30L37 151H-37Z', f(palette.sand[100])) +
        [0, 1, 2]
          .map((r) =>
            [...Array(8)]
              .map((_, c) => {
                if ((r + c) % 2) return ''
                const p = (u: number, v: number) => `${(-30 - 7 * v + (60 + 14 * v) * u).toFixed(1)} ${(140 + 11 * v).toFixed(1)}`
                return line(`M${p(c / 8, r / 3)}L${p((c + 1) / 8, r / 3)}L${p((c + 1) / 8, (r + 1) / 3)}L${p(c / 8, (r + 1) / 3)}Z`, { fill: palette.gray[400], stroke: 'none' })
              })
              .join(''),
          )
          .join('') +
        line('M-30 140H30L37 151H-37Z', { w: 2.6 }) +
        g(29, 147, line('M-6 0L-5 -13H-7V-19H-3.500V-16.500H-1.500V-19H1.500V-16.500H3.500V-19H7V-13H5L6 0Z', { fill: D, w: 2.2 })) +
        king(18, 146, D) +
        pawn(6, 149, D) +
        g(-13, 146, pawn(0, 0, palette.white), 0, 1.45) +
        one.arms({
          ...a,
          arms: [
            { hand: [4, 150], elbowNear: [-14, 132] },
            { hand: [51, 111], elbow: [27, 106], shoulder: 10, shape: 'pinch', angle: 42, onTop: true },
          ],
        })
      )
    },
  }),
  scene({
    name: 'sing',
    ko: '노래를 부른다',
    en: 'Singing',
    zh: '唱歌',
    box: [-70, 0, 144, 222],
    draw: ({ person }) =>
      person({
        arms: [
          { hand: [-46, 92], elbow: [-38, 114], shape: 'open' },
          { hand: [31, 92], elbow: [42, 119] },
        ],
        nod: [-1, -1],
        face: 'talk',
        held: bar(36, 101, 13, 71, 6.5, colors.darkPlastic) + ring(9, 65, 7, colors.metal) + line('M4 65h10M9 60v10', { w: 1.5, stroke: colors.darkPlastic }),
      }) +
      note(44, 30) +
      note(58, 56, 0.85) +
      note(-48, 40, 0.9),
  }),
  scene({
    name: 'guitar',
    ko: '기타를 친다',
    en: 'Playing the guitar',
    zh: '弹吉他',
    looks: { person: { top: 'turtle' } },
    box: [-66, 0, 150, 222],
    draw: ({ person }) => {
      const a: Pose = {
          arms: [
            { hand: [-13, 139], elbow: [-39, 118] },
            { hand: [49, 103], elbow: [34, 119] },
          ],
          nod: [-1, 2],
          look: 3,
          up: 3,
          face: 'smile',
        },
        on = (t: number, k: number): Point => [12 + 48 * t + 0.59 * k, 118 - 35 * t + 0.807 * k]
      return (
        person.body(a) +
        line('M17 79Q2 100 -22 126', { w: 8.5, cap: 'butt' }) +
        line('M17 79Q2 100 -22 126', { w: 3.4, cap: 'butt', stroke: palette.brown[300] }) +
        person.arms({ ...a, far: [true, false], grips: [{ at: [49, 103] }] }) +
        g(
          -5,
          130,
          line('M-27 0C-27 -21 -8 -21 -1 -13C4 -18 19 -17 20 0C19 17 4 18 -1 13C-8 21 -27 21 -27 0Z', f(palette.yellow[400])) + ring(6, 0, 6.5, palette.brown[600]) + line('M-15 -6V6', { w: 4 }),
          -36,
          1.18,
        ) +
        bar(12, 118, 60, 83, 8.5, colors.wood) +
        [0.12, 0.25, 0.38, 0.5].map((t) => line(`M${on(t, -2.4).join()}L${on(t, 2.4).join()}`, { w: 1.4, stroke: palette.brown[600] })).join('') +
        line('M57 76L68 67L76 78L64 88Z', f(palette.brown[300])) +
        (
          [
            [60, 70],
            [66, 65],
            [73, 85],
            [79, 80],
          ] as const
        )
          .map(([x, y]) => ring(x, y, 3, palette.white))
          .join('') +
        line('M-17 137.500L65 78M-15 140.500L67 81', { w: 1.3, stroke: palette.sand[100] }) +
        [0.58, 0.71, 0.84]
          .map((t) => {
            const [x1, y1] = on(t, 7),
              [x2, y2] = on(t, -3)
            return bar(x1, y1, x2, y2, 6.6, person.look.skin)
          })
          .join('') +
        person.arms({
          ...a,
          far: [false, true],
          arms: [
            { hand: [-13, 139], elbow: [-39, 118], shape: 'strum', angle: -28 },
            { hand: [49, 103], elbow: [34, 119] },
          ],
        }) +
        note(-46, 40, 0.85) +
        note(52, 30)
      )
    },
  }),
  scene({
    name: 'drums',
    ko: '드럼을 친다',
    en: 'Playing the drums',
    zh: '打鼓',
    box: [-118, 4, 246, 216],
    draw: ({ person }) => {
      const a: Pose = {
          hip: [0, 140],
          legs: false,
          arms: [
            { hand: [-50, 128], elbow: [-41, 102] },
            { hand: [50, 84], elbow: [42, 110] },
          ],
          nod: [0, 2],
          face: 'grin',
        },
        M = palette.red[300],
        lug = (x: number, y: number, h: number) => line(`M${x} ${y}v${h}`, { w: 3.4 }) + line(`M${x} ${y}v${h}`, { w: 1.2, stroke: colors.metal }),
        drum = (x: number, y: number, W: number, H: number) =>
          line(`M${x - W / 2} ${y}V${y + H}Q${x} ${y + H + W * 0.2} ${x + W / 2} ${y + H}V${y}Z`, f(M)) +
          line(`M${x - W / 2} ${y + H - 3}Q${x} ${y + H - 3 + W * 0.2} ${x + W / 2} ${y + H - 3}`, { w: 2, stroke: palette.white }) +
          [-0.32, 0, 0.32].map((k) => lug(x + k * W, y + W * (0.12 - Math.abs(k) * 0.12) + 2, H - 3)).join('') +
          `<ellipse cx="${x}" cy="${y}" rx="${W / 2}" ry="${W * 0.15}" fill="${palette.white}" stroke="${colors.outline}" stroke-width="3"/><ellipse cx="${x}" cy="${y}" rx="${W / 2 - 4}" ry="${W * 0.15 - 2.5}" fill="none" stroke="${colors.metal}" stroke-width="1.5"/>`,
        cymbal = (x: number, y: number, r: number, t: number) =>
          g(
            x,
            y,
            `<ellipse rx="${r}" ry="5" fill="${colors.gold}" stroke="${colors.outline}" stroke-width="3"/><ellipse rx="${r * 0.6}" ry="2.600" fill="none" stroke="${palette.yellow[400]}" stroke-width="1.4"/>` +
              line('M-5 -3Q0 -9 5 -3Z', { fill: palette.yellow[300], w: 2.4 }) +
              line('M0 -7v-4', { w: 3 }),
            t,
          ),
        stand = (x: number, y: number) => bar(x, y, x, 206, 4.4, colors.metal) + line(`M${x - 12} 213L${x} 199L${x + 12} 213`, { w: 4.4 }),
        stick = (x1: number, y1: number, x2: number, y2: number) => bar(x1, y1, x2, y2, 4.6, colors.lightWood) + ring(x2, y2, 3.4, colors.lightWood)
      return (
        person(a) +
        stand(-92, 132) +
        stand(100, 84) +
        g(-92, 131, `<ellipse rx="20" ry="4" fill="${palette.yellow[300]}" stroke="${colors.outline}" stroke-width="3"/>`) +
        cymbal(-92, 123, 20, 0) +
        cymbal(98, 78, 24, -14) +
        bar(-58, 172, -68, 211, 4.4, colors.metal) +
        bar(-50, 172, -42, 211, 4.4, colors.metal) +
        drum(-54, 152, 42, 16) +
        bar(40, 176, 38, 211, 4.4, colors.metal) +
        bar(80, 176, 82, 211, 4.4, colors.metal) +
        drum(60, 154, 46, 38) +
        line('M-12 148L-6 160M12 148L6 160', { w: 6 }) +
        drum(-19, 130, 36, 20) +
        drum(19, 130, 36, 20) +
        ring(0, 182, 31, M) +
        ring(0, 182, 25) +
        [0, 60, 120, 180, 240, 300].map((t) => g(0, 182, line('M0 -33v6', { w: 4 }), t)).join('') +
        line('M0 168l4 9l10 1l-7.500 6.500l2.300 9.700l-8.800 -5.200l-8.800 5.200l2.300 -9.700l-7.500 -6.500l10 -1z', { fill: colors.gold, w: 2.2 }) +
        line('M-24 206l-8 8M24 206l8 8', { w: 5 }) +
        stick(-42, 118, -65, 148) +
        stick(44, 90, 80, 74) +
        person.arms({
          ...a,
          arms: [
            { hand: [-50, 128], elbow: [-41, 102], shape: 'grip', angle: 128 },
            { hand: [50, 84], elbow: [42, 110], shape: 'grip', angle: -24 },
          ],
        }) +
        line('M76 62l-4 -7M86 61l3 -8', { w: 3 })
      )
    },
  }),
  scene({
    name: 'child-ball',
    ko: '아이와 공놀이를 한다',
    en: 'Playing ball with a child',
    zh: '和孩子玩球',
    people: ['adult', 'child'],
    looks: { child: { top: 'tee', shirt: clothes.butter, bottom: 'shorts', pants: clothes.blue } },
    box: [-92, 0, 190, 222],
    draw: ({ adult, child }) =>
      adult({
        ...st,
        at: -54,
        arms: [
          { hand: [34, 116], elbowNear: [12, 120], shape: 'open' },
          { hand: [38, 122], elbowNear: [16, 122], shape: 'open' },
        ],
        up: 3,
        face: 'smile',
      }) +
      g(
        62,
        58,
        child({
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
            { hand: [40, 90], elbowNear: [20, 107], shape: 'open' },
            { hand: [42, 72], elbowNear: [26, 94], shape: 'open' },
          ],
          face: 'grin',
        }),
        0,
        0.72,
        true,
      ) +
      ball(6, 88, 14, palette.red[300], line('M-13 -3Q0 6 13 -3M-4 -13Q4 0 -3 13', { w: 2, stroke: palette.white })) +
      line('M-10 76q-8 1 -13 7M-15 90q-6 0 -10 4', { w: 2.6 }),
  }),
]
