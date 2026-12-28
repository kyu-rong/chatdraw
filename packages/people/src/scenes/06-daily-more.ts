import { type Scene, scene } from '../scene.ts'
import type { Pose } from '../body/pose.ts'
import { clothes, colors, hairColors, palette, skins } from '@chatdraw/colors'
import { prop as p } from '../props.ts'
import { w, f, st, step, seat, ring, g, trousers } from './kit.ts'
import { bar, line } from '../pen.ts'
const pole = (x: number) =>
  bar(x, 30, x, 34, 7, colors.darkPlastic) +
  line(`M${x - 7} 36h14v44h-14z`, w) +
  line(`M${x - 3.8} 45.500l7.600 -5.300M${x - 3.8} 59.500l7.600 -5.300M${x - 3.8} 73.500l7.600 -5.300`, { w: 3.6, stroke: palette.red[300], cap: 'butt' }) +
  bar(x, 82, x, 85, 7, colors.darkPlastic)
const drop = (x: number, y: number, k = 1) => g(x, y, line('M0 -6q-7 9 0 12q7 -3 0 -12z', { fill: colors.water, w: 2.2 }), 0, k)
const foam = (x: number, y: number, r = 5) => ring(x, y, r)
const sheet = (x: number, y: number, a = 0, W = 22, H = 28) =>
  g(x, y, line(`M${-W / 2} ${-H / 2}h${W}v${H}h${-W}z`, w) + line(`M${-W / 2 + 4} ${-H / 2 + 7}h${W - 8}M${-W / 2 + 4} ${-H / 2 + 13}h${W - 8}M${-W / 2 + 4} ${-H / 2 + 19}h${W - 14}`, { w: 1.8 }), a)
export const scenes: Scene[] = [
  scene({
    name: 'haircut',
    ko: '머리를 자른다',
    en: 'Getting a haircut',
    zh: '理发',
    people: ['barber', 'customer'],
    looks: { customer: { dye: palette.brown[300], specs: false, bottom: 'pants', hair: 'side' } },
    box: [-90, 0, 204, 222],
    draw: ({ barber, customer }) =>
      customer({
        ...seat,
        at: 38,
        hip: [-14, 156],
        arms: [
          { hand: [4, 140], elbow: [-14, 130], shape: 'none' },
          { hand: [4, 140], elbow: [-6, 128], shape: 'none' },
        ],
        face: 'smile',
        behind:
          bar(-14, 170, -14, 204, 8, colors.metal) +
          bar(-34, 208, 8, 208, 7, colors.metal) +
          line('M-40 112Q-40 103 -31 105L-26 158H-35Z', f(palette.red[300])) +
          line('M-35 168H16Q20 168 20 173T16 178H-35Z', f(palette.red[300])),
        over:
          line('M-19 94Q-32 100 -33 118L-37 166Q-28 172 -18 168T2 170T20 173Q31 174 31 163Q31 154 24 150Q14 142 12 124Q12 102 1 94Q-9 101 -19 94Z', f(palette.blue[200])) +
          line('M-19 92Q-9 99 1 92', { w: 7 }) +
          line('M-19 92Q-9 99 1 92', { w: 2.6, stroke: palette.white }) +
          line('M-17 116Q-6 122 -5 140Q-2 152 12 154', { w: 2.4, stroke: palette.blue[400] }) +
          line('M-26 126Q-29 148 -27 164M16 156Q22 162 24 170', { w: 2, stroke: palette.blue[400] }),
      }) +
      barber({
        ...st,
        at: -54,
        whole: true,
        lean: 5,
        arms: [
          { hand: [32, 78], elbow: [22, 106], shape: 'none' },
          { hand: [58, 95], elbow: [40, 117], shoulder: 12, shape: 'flat' },
        ],
        look: 5,
        up: 2,
        face: 'smile',
      }) +
      '' +
      g(
        -7,
        64,
        line('M4 -2.500L36 -9Q38 -5 34 -4L6 3ZM4 2.500L36 5Q38 1 34 0L6 -3Z', { fill: palette.gray[50], w: 2.4 }) +
          line('M-3 -4.500L12 1.500M-3 4.500L12 -1.500', { w: 6 }) +
          line('M-3 -4.500L12 1.500M-3 4.500L12 -1.500', { w: 2.6, stroke: colors.metal }) +
          line('M9 0h.1', { w: 4.5 }) +
          [-6.5, 6.5]
            .map(
              (y) =>
                `<circle cx="-7" cy="${y}" r="5" fill="none" stroke="${colors.outline}" stroke-width="6"/><circle cx="-7" cy="${y}" r="5" fill="none" stroke="${palette.red[300]}" stroke-width="2.600"/>`,
            )
            .join(''),
        -42,
      ) +
      barber.hands([{ at: [32, 77.5] }], { at: -54 }) +
      line('M-22 80L-26 90', { w: 8.8, stroke: barber.look.skin, cap: 'butt' }) +
      g(
        -7,
        64,
        line('M-25 5L-16 10', { w: 9.5 }) +
          line('M-29 2L-16 10', { w: 3.8, stroke: barber.look.skin }) +
          line('M-16 -5L-7 -6.500M-16 4.500L-7 6.500', { w: 9 }) +
          line('M-22 -3.500L-7 -6.500M-22 3L-7 6.500', { w: 4, stroke: barber.look.skin }),
        -42,
      ) +
      g(-7, 64, line('M-26 0L-19 5', { w: 5.5, stroke: barber.look.skin }), -42) +
      line('M20 118l4 2M34 128l3 -3M26 142l4 1M14 134l3 3', { w: 2.2, stroke: palette.brown[400] }) +
      pole(100),
  }),
  scene({
    name: 'massage',
    ko: '마사지를 받는다',
    en: 'Getting a massage',
    zh: '做按摩',
    people: ['client', 'therapist'],
    looks: { client: { skin: skins.light, hair: 'short', dye: hairColors.darkBrown, specs: false, beard: false } },
    box: [-106, 8, 218, 212],
    draw: ({ client, therapist }) => {
      const m: Pose = {
          at: -6,
          hip: [0, 142],
          nod: [0, 5],
          up: 4,
          arms: [
            { hand: [-13, 142], elbow: [-26, 114], shape: 'flat', angle: 70 },
            { hand: [13, 141], elbow: [26, 114], shape: 'flat', angle: 110 },
          ],
          face: 'smile',
          must: { top: 'scrubs', shirt: clothes.white },
        },
        { skin } = client.look
      return (
        therapist.body(m) +
        line('M-96 168H96Q100 168 100 174T96 180H-96Q-100 180 -100 174T-96 168Z', f(palette.teal[200])) +
        bar(-80, 184, -86, 210, 7, colors.wood) +
        bar(80, 184, 86, 210, 7, colors.wood) +
        line('M-94 168Q-96 158 -84 157H-60Q-50 159 -50 168Z', w) +
        line('M86 154H98Q106 156 105 170L102 184Q96 188 93 182L90 168H84Z', { fill: skin }) +
        g(-117, 143, client.head({ face: 'sleep', must: { top: 'tee' } }), -90) +
        line('M-52 167Q-60 141 -40 136Q-6 134 30 146V167Z', { fill: skin }) +
        line('M-22 154Q-6 150 14 154', { w: 2, stroke: palette.brown[200] }) +
        line('M22 167V147Q24 141 32 142Q66 146 92 154V167Z', f(palette.sand[100])) +
        line('M34 150Q60 152 84 160', { w: 2, stroke: palette.brown[100] }) +
        line('M-42 148L-56 163H-88', { w: 15 }) +
        line('M-36 145L-56 163H-88', { w: 9, stroke: skin }) +
        line('M-93 160.500h5M-93 164.500h5', { w: 1.6 }) +
        therapist.arms(m)
      )
    },
  }),
  scene({
    name: 'sauna',
    ko: '사우나를 한다',
    en: 'In a sauna',
    zh: '蒸桑拿',
    box: [-88, 20, 202, 210],
    draw: ({ person }) =>
      line('M-84 60H108M-84 90H108M-84 120H108M-84 150H108', { w: 2.2, stroke: palette.sand[300] }) +
      line('M-84 172H54V182H-84Z', f(colors.lightWood)) +
      line('M-76 182H47V220H-76Z', f(colors.wood)) +
      line('M-76 201H47', { w: 2, stroke: colors.lightWood }) +
      person({
        hip: [0, 172],
        legs: 'sit',
        floor: 215,
        arms: [
          { hand: [-20, 172], elbow: [-33, 142] },
          { hand: [20, 172], elbow: [33, 142] },
        ],
        face: 'sleep',
        shoes: 'none',
        must: { hat: true, top: 'tee', shirt: palette.yellow[200], bottom: 'shorts', pants: palette.yellow[200] },
        over: line('M-22 66Q-24 46 0 44Q24 46 22 66Q0 58 -22 66Z', w) + line('M-20 60Q0 52 20 60', { w: 2, stroke: palette.red[300] }),
      }) +
      drop(-16, 82, 0.6) +
      drop(16, 80, 0.6) +
      line('M64 212v10M102 212v10', { w: 6 }) +
      line('M60 176H106V212H60Z', f(colors.darkPlastic)) +
      line('M68 186H98V204H68Z', { fill: palette.yellow[300], w: 2.4 }) +
      line('M74 187v16M80 187v16M86 187v16M92 187v16', { w: 2.4 }) +
      ring(74, 158, 7, palette.red[300]) +
      ring(88, 157, 8, palette.orange[400]) +
      ring(98, 161, 6, palette.red[300]) +
      ring(67, 166, 7, palette.orange[400]) +
      ring(81, 167, 7.5, palette.red[300]) +
      ring(94, 167, 7, palette.orange[400]) +
      line('M58 174H108', { w: 8 }) +
      line('M58 174H108', { w: 2.6, stroke: colors.metal }) +
      line('M-52 60q-7 -8 0 -16t0 -16M52 60q-7 -8 0 -16t0 -16M-64 66q-6 -7 0 -14t0 -12M66 66q-6 -7 0 -14t0 -12', { w: 3, stroke: colors.metalShadow }),
  }),
  scene({
    name: 'bath',
    ko: '거품 목욕을 한다',
    en: 'Taking a bubble bath',
    zh: '泡泡浴',
    looks: { person: { specs: false, shirt: clothes.white } },
    box: [-98, 54, 204, 162],
    draw: ({ person }) =>
      person({
        at: -34,
        hip: [0, 188],
        legs: false,
        nod: [0, 2],
        arms: [
          { hand: [-34, 160], elbow: [-30, 146], shape: 'none' },
          { hand: [30, 160], elbow: [30, 146], shape: 'none' },
        ],
        face: 'smile',
        must: { top: 'tee' },
      }) +
      (
        [
          [-66, 140, 12],
          [-52, 130, 12],
          [-34, 134, 13],
          [-16, 130, 12],
          [-2, 140, 12],
          [16, 138, 10],
          [34, 144, 11],
          [54, 142, 10],
          [70, 146, 8],
        ] as const
      )
        .map(([x, y, r]) => foam(x, y, r))
        .join('') +
      line('M-84 146H92V152Q92 200 62 202H-54Q-84 200 -84 152Z', f(palette.blue[50])) +
      line('M-88 146H96', { w: 9 }) +
      line('M-88 146H96', { w: 3.4, stroke: palette.white }) +
      line('M-60 204v7M66 204v7', { w: 8 }) +
      line('M96 146V116Q96 104 84 104H78V112', { w: 9 }) +
      line('M96 144V116Q96 104 84 104H78V111', { w: 3.4, stroke: colors.metal }) +
      drop(78, 124, 0.9) +
      g(
        24,
        122,
        line('M-9 5Q-14 -4 -4 -6Q-4 -14 5 -13Q12 -12 10 -5Q14 6 2 8H-4Q-8 8 -9 5Z', f(palette.yellow[100])) +
          line('M10 -9l6 2l-6 2', { fill: palette.red[300], w: 1.3 }) +
          `<circle cx="5" cy="-8" r="1.300" fill="${colors.outline}"/>`,
      ) +
      foam(50, 112, 6) +
      foam(62, 98, 4.5) +
      foam(44, 96, 3.5),
  }),
  scene({
    name: 'diaper',
    ko: '기저귀를 갈아 준다',
    en: 'Changing a diaper',
    zh: '换尿布',
    looks: { person: { specs: false, top: 'plain' } },
    box: [-104, 4, 208, 212],
    draw: ({ person }) => {
      const a: Pose = {
          hip: [0, 140],
          legs: false,
          nod: [0, 1],
          up: 5,
          arms: [
            { hand: [-25, 117], elbow: [-44, 101] },
            { hand: [16, 113], elbow: [42, 101] },
          ],
          face: 'smile',
        },
        SK = palette.sand[100],
        limb = (d: string, k = 9) => line(d, { w: k + 3 }) + line(d, { w: k - 3, stroke: SK }),
        baby =
          limb('M-12 -2Q-24 -6 -22 -20') +
          limb('M12 -2Q24 -6 22 -20') +
          [-1, 1].map((k) => limb(`M${k * 8} 28L${k * 17} 40L${k * 13} 53`, 10) + `<ellipse cx="${k * 14}" cy="58" rx="6" ry="5" fill="${SK}" stroke="${colors.outline}" stroke-width="3"/>`).join('') +
          line('M0 -16V-4', { w: 14 }) +
          line('M0 -16V-4', { w: 8, stroke: SK }) +
          line('M-13 -8Q-17 8 -14 18H14Q17 8 13 -8L7 -9Q0 -3 -7 -9Z', f(palette.yellow[100])) +
          line('M-16 13Q0 18 16 13L18 25Q10 27 7 36H-7Q-10 27 -18 25Z', w) +
          line('M-16 15l8 1v6l-9 -1zM16 15l-8 1v6l9 -1z', { fill: palette.red[300], w: 1.8 }) +
          ring(-17, -31, 3.5, SK) +
          ring(17, -31, 3.5, SK) +
          ring(0, -31, 17, SK) +
          line('M-6 -31h.1M6 -31h.1', { w: 4 }) +
          line('M-5 -24q5 5 10 0', { w: 2.4 }) +
          line('M-1 -48q1 -7 6 -5q3 3 -1 5', { w: 2.4 })
      return (
        person.body(a) +
        line('M-84 112Q-84 104 -76 104H76Q84 104 84 112L90 150Q90 156 84 156H-84Q-90 156 -90 150Z', f(palette.blue[100])) +
        line('M-74 111H74L80 149H-80Z', { w: 1.8, stroke: palette.blue[300] }) +
        line('M-98 156H98V166H-98Z', f(colors.lightWood)) +
        line('M-92 166H92V212H-92Z', f(colors.wood)) +
        line('M-84 172H-4V206H-84ZM4 172H84V206H4Z', { w: 2, fill: colors.lightWood }) +
        line('M-50 188h12M38 188h12', { w: 3 }) +
        g(-30, 130, baby, -90) +
        person.arms({
          ...a,
          arms: [
            { hand: [-25, 117], elbow: [-44, 101], shape: 'pinch', angle: 8 },
            { hand: [16, 113], elbow: [42, 101], shape: 'clutch', angle: 150 },
          ],
        }) +
        [116, 125, 134].map((y) => `<rect x="52" y="${y}" width="24" height="9" rx="4" fill="${palette.white}" stroke="${colors.outline}" stroke-width="3"/>`).join('') +
        line('M57 120.500h6M57 129.500h6M57 138.500h6', { w: 2, stroke: palette.blue[300] })
      )
    },
  }),
  scene({
    name: 'feed-baby',
    ko: '아기에게 우유를 먹인다',
    en: 'Bottle-feeding a baby',
    zh: '给宝宝喂奶',
    box: [-62, 0, 124, 222],
    draw: ({ person }) => {
      const a: Pose = {
        arms: [
          { hand: [15, 122], elbow: [-32, 114] },
          { hand: [14, 104], elbow: [36, 118] },
        ],
        nod: [-2, 1],
        up: 4,
        look: -3,
        face: 'smile',
      }
      return (
        person({
          ...a,
          over:
            line('M-25 101Q-25 87 -10 88L6 92Q20 98 20 114Q10 126 -8 121Q-25 116 -25 101Z', f(palette.red[100])) +
            ring(-14, 97, 12, palette.brown[200]) +
            line('M-20 93h.1M-11 93h.1', { w: 3.2 }) +
            line('M-8.500 103H-4', { w: 7 }) +
            line('M-8.500 103H-3', { w: 3.4, stroke: palette.sand[100] }) +
            line('M-4 97.500H18V108.500H-4Z', w) +
            line('M4 97.500v4M9 97.500v4M14 97.500v4', { w: 1.6 }) +
            line('M-2.500 104H16.500V107H-2.500Z', { fill: palette.sand[100], w: 0, stroke: palette.sand[100] }),
          grips: [{ at: [14, 122], shape: 'clutch', angle: 0 }],
        }) +
        person.arms({ ...a, far: [true, false] }) +
        p.heart(46, 56, palette.red[100])
      )
    },
  }),
  scene({
    name: 'stroller',
    ko: '유아차를 밀며 걷는다',
    en: 'Pushing a stroller',
    zh: '推婴儿车',
    box: [-50, 0, 170, 222],
    draw: ({ person }) =>
      person({
        ...step,
        arms: [
          { hand: [38, 120], elbowNear: [16, 118] },
          { hand: [42, 120], elbowNear: [20, 118] },
        ],
        face: 'smile',
      }) +
      bar(38, 118, 58, 176, 5.5, colors.darkPlastic) +
      bar(28, 119, 50, 119, 5.5, colors.darkPlastic) +
      person.hands([
        { at: [44, 120], shape: 'grip', angle: 0 },
        { at: [35, 120], shape: 'grip', angle: 0 },
      ]) +
      line('M50 150H112Q112 184 84 186H74Q52 182 50 150Z', f(palette.blue[400])) +
      line('M112 150Q114 112 78 112V150Z', f(palette.blue[600])) +
      line('M112 150L78 112M94 116L79 149', { w: 2 }) +
      ring(74, 139, 11, skins.pale) +
      line('M70 137h.1M78 137h.1', { w: 3 }) +
      line('M71 142q3 3 6 0', { w: 2 }) +
      line('M53 156Q58 150 72 151.500Q88 148 96 155Z', f(palette.yellow[100])) +
      bar(66, 184, 100, 200, 5, colors.darkPlastic) +
      bar(94, 184, 62, 200, 5, colors.darkPlastic) +
      p.wheel(60, 202, 10, 6) +
      p.wheel(102, 202, 10, 6),
  }),
  scene({
    name: 'wash-hands',
    ko: '손을 씻는다',
    en: 'Washing hands',
    zh: '洗手',
    looks: { person: { top: 'plain', shirt: clothes.teal } },
    box: [-44, 0, 160, 222],
    draw: ({ person }) =>
      line('M22 130H104Q102 156 78 158H50Q26 156 22 130Z', f(palette.blue[50])) +
      line('M54 158H74L78 212H50Z', f(palette.blue[50])) +
      line('M18 130H108', { w: 9 }) +
      line('M18 130H108', { w: 3.4, stroke: palette.white }) +
      line('M92 128V96Q92 86 80 86H66V94', { w: 9 }) +
      line('M92 127V96Q92 86 80 86H66V93', { w: 3.4, stroke: colors.metal }) +
      line('M84 82h14', { w: 6 }) +
      person({
        ...st,
        at: 8,
        lean: 7,
        nod: [2, 2],
        up: 5,
        arms: [
          { hand: [64, 115], elbow: [32, 128], shape: 'clutch', angle: -8 },
          { hand: [72, 108], elbow: [46, 102], shoulder: 10, shape: 'flat', angle: 14, onTop: true },
        ],
        face: 'smile',
      }) +
      line('M66 96V101', { w: 6, stroke: palette.blue[300] }) +
      line('M52 123l-2 4M84 119l2 5M57 101l-5 -3', { w: 2.8, stroke: colors.waterEdge }) +
      foam(56, 100, 3) +
      line('M98 128v-10h12v10z', f(palette.red[100])) +
      line('M104 117v-6h-5', { w: 2.8 }),
  }),
  scene({
    name: 'laundry',
    ko: '빨래를 넌다',
    en: 'Hanging up laundry',
    zh: '晾衣服',
    looks: { person: { top: 'turtle' } },
    box: [-94, 0, 214, 218],
    draw: ({ person }) =>
      bar(-84, 10, -84, 210, 6, colors.wood) +
      bar(110, 10, 110, 210, 6, colors.wood) +
      line('M-84 14Q12 26 110 14', { w: 3 }) +
      g(
        4,
        -31,
        line('M22 52L36 53Q42 60 50 54L64 53L76 66L66 73V108H22V73L11 66Z', f(palette.red[300])) +
          line('M34 58v-12M58 58v-10', { w: 6 }) +
          line('M34 57v-10M58 57v-8', { w: 2.6, stroke: palette.yellow[100] }),
      ) +
      line('M85 18H102V62H85Z', f(palette.blue[100])) +
      line('M91.500 23v-9', { w: 6 }) +
      line('M91.500 22v-7', { w: 2.6, stroke: palette.yellow[100] }) +
      person({ ...st, at: -14, lean: 0, arms: [{ hand: [48, 30], elbow: [30, 64], shape: 'grip', angle: 90 }, 'rest'], up: -4, nod: [-3, 0], face: 'smile' }) +
      line('M-78 184H-46L-50 211H-74Z', f(colors.lightWood)) +
      line('M-76 192h28M-75 200h26', { w: 2, stroke: colors.wood }) +
      line('M-76 184Q-74 172 -64 176Q-54 170 -48 184Z', f(palette.green[100])),
  }),
  scene({
    name: 'choose-clothes',
    ko: '옷을 고른다',
    en: 'Choosing clothes',
    zh: '挑衣服',
    box: [-74, 0, 202, 222],
    draw: ({ person }) =>
      bar(26, 60, 26, 208, 6, colors.metal) +
      bar(108, 60, 108, 208, 6, colors.metal) +
      bar(18, 58, 116, 58, 6, colors.metal) +
      line('M18 210h16M100 210h16', { w: 6 }) +
      (
        [
          [44, palette.teal[200]],
          [66, palette.yellow[100]],
          [90, palette.red[300]],
        ] as const
      )
        .map(([x, c]) => line(`M${x} 68V62q0 -5 4 -4`, { w: 2.6 }) + line(`M${x - 4} 69Q${x} 74 ${x + 4} 69L${x + 12} 74L${x + 13} 88L${x + 8} 88V126H${x - 8}V88L${x - 13} 88L${x - 12} 74Z`, f(c)))
        .join('') +
      person({ ...st, at: -22, arms: [{ hand: [52, 88], elbowNear: [24, 104] }, 'rest'], up: -1, face: 'calm' }) +
      p.q(-52, 40),
  }),
  scene({
    name: 'escalator',
    ko: '에스컬레이터를 타고 올라간다',
    en: 'Riding an escalator',
    zh: '乘自动扶梯',
    box: [-98, -34, 206, 266],
    draw: ({ person }) =>
      line('M-88 226V196H-60V184H-36V172H-12V160H12V148H36V136H60V124H100V226Z', f(palette.gray[100])) +
      line('M-60 196H-88M-36 184H-60M-12 172H-36M12 160H-12M36 148H12M60 136H36M100 124H60', { w: 5 }) +
      (
        [
          [-60, 184],
          [-36, 172],
          [-12, 160],
          [12, 148],
          [36, 136],
        ] as const
      )
        .map(([x, y]) => line(`M${x + 5} ${y + 2}v9M${x + 10} ${y + 2}v9M${x + 15} ${y + 2}v9M${x + 20} ${y + 2}v9`, { w: 1.8, stroke: colors.printedText }))
        .join('') +
      person({
        ...st,
        at: -2,
        hip: [0, 96],
        feet: [
          [-6, 154],
          [10, 154],
        ],
        arms: [{ hand: [36, 86], elbowNear: [14, 76] }, 'rest'],
        face: 'smile',
      }) +
      line('M-88 158L76 76Q84 72 92 72H100', { w: 9 }) +
      line('M-88 158L76 76Q84 72 92 72H100', { w: 3.4, stroke: palette.red[300] }) +
      line('M-88 162V212L60 139H100V80Q88 78 80 82Z', { fill: palette.sky[100], cover: 0.45, w: 2.4 }) +
      person.hands([{ at: [36, 86], shape: 'grip', angle: -26 }], { at: -2 }) +
      line('M-88 211L60 138H100V152H64L-88 226Z', f(colors.metal)) +
      p.arrow(46, 46, 60, 39, 74, 32, 3.6),
  }),
  scene({
    name: 'elevator',
    ko: '엘리베이터를 기다린다',
    en: 'Waiting for an elevator',
    zh: '等电梯',
    box: [-112, -4, 222, 226],
    draw: ({ person }) =>
      line('M-2 18H104V212H-2Z', f(palette.gray[100])) +
      line('M8 25H94V212H8Z', f(palette.gray[50])) +
      line('M51 25V212', { w: 3 }) +
      line('M16 60v140M86 60v140', { w: 1.8, stroke: colors.metal }) +
      line('M34 0H68Q72 0 72 4V12Q72 16 68 16H34Q30 16 30 12V4Q30 0 34 0Z', f(colors.darkPlastic)) +
      line('M44 11l5 -7l5 7z', { fill: colors.light, w: 0, stroke: colors.light }) +
      line('M60 4v7', { w: 3, stroke: colors.light }) +
      line('M-23 103h17v34h-17z', f(palette.gray[50])) +
      ring(-14.5, 113, 5, palette.orange[300]) +
      ring(-14.5, 127, 5) +
      person({ ...st, at: -81, arms: [{ hand: [42, 116], elbowNear: [20, 122], shape: 'point', angle: -2 }, 'rest'], face: 'calm' }),
  }),
  scene({
    name: 'newspaper',
    ko: '신문을 읽는다',
    en: 'Reading a newspaper',
    zh: '看报纸',
    looks: { person: { dye: hairColors.gray } },
    box: [-80, 20, 160, 204],
    draw: ({ person }) =>
      line('M-56 208V120Q-56 108 -44 108H44Q56 108 56 120V211Z', f(palette.orange[400])) +
      line('M-46 172H46V186H-46Z', f(palette.red[200])) +
      line('M-46 186H46V208H-46Z', f(palette.sand[300])) +
      person({
        hip: [0, 172],
        legs: 'sit',
        floor: 214,
        arms: [
          { hand: [-40, 122], elbow: [-50, 146] },
          { hand: [40, 122], elbow: [50, 146] },
        ],
        up: 4,
        face: 'calm',
        grips: [
          { at: [-40, 122], shape: 'grip', angle: 90 },
          { at: [40, 122], shape: 'grip', angle: -90 },
        ],
        over:
          line('M-40 96L0 102L40 96V146L0 152L-40 146Z', w) +
          line('M0 102V152', { w: 2.4 }) +
          line('M-34 104L-6 108', { w: 5 }) +
          line('M-34 114L-20 116M-34 121L-20 123M-34 128L-20 130M-34 135L-20 137M6 108L34 104M6 115L34 111M6 136L34 132M6 143L20 141', { w: 1.8, stroke: colors.printedText }) +
          line('M-15 115L-6 116.500V138L-15 137Z', { fill: palette.blue[100], w: 1.8 }) +
          line('M7 121L33 117V125L7 129Z', { fill: palette.yellow[100], w: 1.8 }),
      }) +
      line('M-70 158H-50Q-46 158 -46 164V211H-70ZM70 158H50Q46 158 46 164V211H70Z', f(palette.orange[400])) +
      line('M-64 208v10M64 208v10', { w: 7 }),
  }),
  scene({
    name: 'trip',
    ko: '걷다가 넘어진다',
    en: 'Tripping over',
    zh: '走路绊倒',
    box: [-108, -6, 206, 226],
    draw: ({ person }) =>
      g(
        20,
        29,
        person({
          side: true,
          lean: 14,
          hip: [-6, 130],
          far: [false, true],
          feet: [
            [-44, 164],
            [14, 178],
          ],
          knee: [-1, -1],
          toes: [-1, 1],
          look: 5,
          nod: [4, 4],
          arms: [
            { hand: [60, 98], elbow: [36, 104], shape: 'open' },
            { hand: [58, 70], elbow: [34, 80], shape: 'open' },
          ],
          face: 'surprise',
          must: trousers,
        }),
        24,
      ) +
      line('M-30 212q1 -14 14 -13t13 13z', f(colors.metal)) +
      line('M-96 213H84', { w: 3 }) +
      sheet(72, 60, 24, 18, 22) +
      sheet(48, 26, -18, 18, 22) +
      line('M-70 110q-8 12 -4 26M-58 100l-6 -6', { w: 3 }),
  }),
  scene({
    name: 'letter',
    ko: '편지를 쓴다',
    en: 'Writing a letter',
    zh: '写信',
    looks: { person: { dye: hairColors.gray } },
    box: [-84, 10, 168, 206],
    draw: ({ person }) =>
      person.body({
        legs: false,
        hip: [0, 150],
        arms: [
          { hand: [-26, 141], elbow: [-33, 119] },
          { hand: [17, 133], elbow: [33, 115], shape: 'grip', angle: -62 },
        ],
        nod: [1, 4],
        up: 6,
        face: 'smile',
      }) +
      p.table(78) +
      line('M-26 136H18L22 154H-30Z', w) +
      line('M-20 141H10M-21 146H4', { w: 1.8 }) +
      line('M34 138H62L66 152H36Z', f(palette.sand[100])) +
      line('M34 138L50 146L62 138', { w: 2 }) +
      ring(50, 146, 2.5, palette.red[300]) +
      person.arms({
        legs: false,
        hip: [0, 150],
        arms: [
          { hand: [-26, 141], elbow: [-33, 119] },
          { hand: [17, 133], elbow: [33, 115], shape: 'none' },
        ],
        nod: [1, 4],
      }) +
      line('M8 147L20 124', { w: 5 }) +
      line('M10 143L19 126', { w: 1.8, stroke: palette.sky[200] }) +
      person.hands([{ at: [17, 133], shape: 'grip', angle: -62 }]) +
      p.heart(46, 64, palette.red[100]),
  }),
  scene({
    name: 'mail',
    ko: '편지를 부친다',
    en: 'Mailing a letter',
    zh: '寄信',
    box: [-66, 0, 166, 222],
    draw: ({ person }) =>
      line('M40 88Q40 66 64 66T88 88V190H40Z', f(palette.red[400])) +
      line('M34 190H94V212H34Z', f(palette.red[500])) +
      line('M40 88H88', { w: 2.4 }) +
      line('M47 98H82V110H47Z', f(colors.outline)) +
      line('M52 122H76V146H52Z', w) +
      line('M56 129h16M56 135h16M56 141h9', { w: 1.8 }) +
      person({
        ...st,
        at: -30,
        arms: [{ hand: [45, 104], elbowNear: [16, 118], shape: 'hold', angle: 0 }, 'rest'],
        face: 'smile',
        held: '<g transform="translate(14 0)">' + line('M36 99H70V109H36Z', w) + line('M36 99L51 105L62 99', { w: 1.8 }) + '</g>',
      }) +
      line('M50 98H82V110H50Z', f(colors.outline)),
  }),
  scene({
    name: 'donate',
    ko: '모금함에 기부한다',
    en: 'Donating',
    zh: '往募捐箱捐款',
    box: [-62, 0, 150, 222],
    draw: ({ person }) =>
      p.stand(16, 148, 66) +
      line('M24 104H74V148H24Z', { fill: palette.sky[100] }) +
      line('M20 100H78V108H20Z', f(palette.blue[400])) +
      line('M26 94H72L78 100H20Z', f(palette.blue[100])) +
      line('M40 97.500H60', { w: 3 }) +
      p.heart(49, 126, colors.heart) +
      person({
        ...st,
        at: -26,
        arms: [{ hand: [56, 82], elbowNear: [27, 104], shape: 'pinch', angle: 6 }, 'rest'],
        up: 4,
        face: 'smile',
        over: ring(74, 82, 8.5, colors.gold) + line('M77.500 78v8', { w: 2 }) + line('M60 86.500L69 85', { w: 8 }) + line('M54 86.500L69 85', { w: 3.4, stroke: person.look.skin }),
      }) +
      line('M48 65v-8M37 69l-6 -6M59 69l6 -6', { w: 2.8 }),
  }),
  scene({
    name: 'atm',
    ko: '현금을 찾는다',
    en: 'Withdrawing cash',
    zh: '取现金',
    box: [-56, 0, 164, 222],
    draw: ({ person }) =>
      line('M28 44H98V212H28Z', f(palette.sky[300])) +
      line('M34 28H92V44H34Z', f(palette.blue[600])) +
      line('M44 36h38', { w: 3.4, stroke: palette.white }) +
      line('M38 54H88V84H38Z', f(palette.blue[100])) +
      line('M46 64h24M46 72h16', { w: 2.6, stroke: palette.blue[600] }) +
      line('M24 94H102L98 112H28Z', f(colors.metal)) +
      [0, 1, 2].map((i) => [0, 1, 2].map((j) => line(`M${42 + i * 8} ${98 + j * 5}h2`, { w: 3 })).join('')).join('') +
      line('M74 103H92', { w: 5 }) +
      line('M74 103H92', { w: 1.8, stroke: colors.success }) +
      line('M40 125H86V131H40Z', f(colors.outline)) +
      line('M39 129H79V148H39Z', f(palette.teal[200])) +
      ring(63, 139, 4) +
      line('M36 160H90V200H36Z', { w: 2.2, stroke: palette.sky[400] }) +
      person({ ...st, at: -11, lean: 6, arms: [{ hand: [42, 141], elbowNear: [22, 122], shape: 'hold', angle: 2 }, 'rest'], up: 4, face: 'smile' }),
  }),
  scene({
    name: 'draw',
    ko: '그림을 그린다',
    en: 'Drawing a picture',
    zh: '画画',
    box: [-62, 0, 182, 222],
    draw: ({ person }) =>
      '<g transform="translate(12 0)">' +
      bar(60, 48, 60, 206, 5, colors.wood) +
      bar(38, 62, 24, 210, 6, colors.wood) +
      bar(82, 62, 96, 210, 6, colors.wood) +
      bar(60, 42, 60, 54, 6, colors.wood) +
      line('M26 52H94V120H26Z', w) +
      line('M27.500 118.500V100Q42 86 56 100T92.500 94V118.500Z', { fill: colors.grass, stroke: 'none' }) +
      line('M28 99.500Q42 86 56 100T92 94', { w: 2 }) +
      ring(82, 62, 6, palette.yellow[100]) +
      line('M31 74Q37 63 44 69T57 67', { w: 4, stroke: palette.red[400] }) +
      line('M22 120H98V126H22Z', f(colors.wood)) +
      '</g>' +
      person({
        ...st,
        at: -26,
        arms: [
          { hand: [52, 108], elbowNear: [22, 112], shape: 'pinch', angle: -44 },
          { hand: [31, 137], elbow: [25, 112], shoulder: 9 },
        ],
        look: 6,
        whole: true,
        face: 'smile',
        held: bar(52, 108, 82, 79, 5, colors.wood) + bar(81, 80, 86, 75, 6.5, colors.metal) + line('M83.500 72.500Q90 68 95 66Q93 72 88.500 77.500Z', { fill: palette.red[400], w: 2.2 }),
      }) +
      g(
        20,
        137,
        line('M-16 0Q-14 -11 2 -10T16 2Q12 10 2 7Q-4 4 -6 8Q-16 8 -16 0Z', f(colors.lightWood)) +
          line('M-8 -3h.1', { w: 5, stroke: palette.red[300] }) +
          line('M1 -5h.1', { w: 5, stroke: palette.blue[400] }) +
          line('M9 0h.1', { w: 5, stroke: palette.yellow[300] }) +
          `<ellipse cx="-6" cy="-3" rx="4.6" ry="3.8" fill="${colors.paper}" stroke="${colors.outline}" stroke-width="2"/>` +
          line('M-13 1.500Q-10 1 -7.500 -1.500', { w: 7 }) +
          line('M-17 1.500Q-10 1 -7.500 -1.500', { w: 3, stroke: person.look.skin }) +
          '',
      ),
  }),
  scene({
    name: 'trash',
    ko: '쓰레기를 분리해 버린다',
    en: 'Sorting the trash',
    zh: '垃圾分类',
    box: [-52, 0, 178, 222],
    draw: ({ person }) =>
      line('M22 144H60V154H22Z', f(colors.outline)) +
      line('M24 148h34l-4 63h-26z', f(palette.blue[400])) +
      line('M19 144H63V152H19Z', f(palette.blue[400])) +
      line('M23 146H59', { w: 4 }) +
      line('M62 146L72 112Q74 107 78 110L79 114L69 148Z', f(palette.blue[400])) +
      line('M82 148h34l-4 63h-26z', f(palette.green[400])) +
      line('M79 140h40v9h-40z', f(palette.green[400])) +
      g(41, 182, line('M-3 -11H3V-7Q6 -5 6 -1V11H-6V-1Q-6 -5 -3 -7Z', { fill: palette.white, w: 2 })) +
      g(99, 180, line('M-8 -10H4L8 -6V10H-8Z', { fill: palette.white, w: 2 }) + line('M-4 -3H4M-4 2H4', { w: 1.6 })) +
      g(39, 117, line('M-5 -14H5V-9Q8 -6 8 -2V12Q8 15 5 15H-5Q-8 15 -8 12V-2Q-8 -6 -5 -9Z', f(colors.glass)) + line('M-8 2h16', { w: 2 })) +
      person({ ...st, at: -16, lean: 4, arms: [{ hand: [47, 120], elbowNear: [22, 114], shape: 'clutch', angle: 0 }, 'rest'], up: 4, face: 'smile' }) +
      line('M55 120v12M50 127l5 6l5 -6', { w: 2.8 }),
  }),
]
