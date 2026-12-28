import { colors, palette } from '@chatdraw/colors'
import { bar, line, n, W } from './pen.ts'
const w = { fill: palette.white }

export const prop = {
  /** Right above a head whose middle is at x */
  thinks: (x: number) =>
    `<g transform="translate(${x} 0)"><circle cy="-1" r="3" fill="${colors.paper}" stroke="${colors.outline}" stroke-width="${W}"/><circle cy="-13" r="4.500" fill="${colors.paper}" stroke="${colors.outline}" stroke-width="${W}"/>${line('M-14 -28C-26 -31 -24 -46 -12 -46C-8 -57 9 -57 13 -48C26 -50 29 -33 18 -29C13 -22 -6 -21 -14 -28Z', w)}${line('M-9 -38h.1M1 -38h.1M11 -38h.1', { w: 5 })}</g>`,
  speaks: (x: number) =>
    `<g transform="translate(${x} 0)">${line('M-20 -42H20Q26 -42 26 -36V-20Q26 -14 20 -14H6L0 -3L-6 -14H-20Q-26 -14 -26 -20V-36Q-26 -42 -20 -42Z', w)}${line('M-10 -28h.1M0 -28h.1M10 -28h.1', { w: 5 })}</g>`,
  /** An arrow along a curve; the head follows its direction */
  arrow: (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, w = 3.4) => {
    const l = Math.hypot(x1 - cx, y1 - cy) || 1,
      u = (x1 - cx) / l,
      v = (y1 - cy) / l,
      q = (a: number, b: number) => `${n(x1 - u * a - v * b)} ${n(y1 - v * a + u * b)}`
    return line(`M${x0} ${y0}Q${cx} ${cy} ${q(8, 0)}`, { w }) + line(`M${n(x1)} ${n(y1)}L${q(12, 6)}L${q(12, -6)}Z`, { w: 2.4, fill: colors.outline })
  },
  q: (x: number, y: number) => line(`M${x - 7} ${y - 8}q0 -8 7 -8t7 7q0 5 -7 9v5M${x} ${y + 14}v.1`, { w: 4 }),
  bang: (x: number, y: number) => line(`M${x} ${y - 14}v16M${x} ${y + 11}v.1`, { w: 4 }),
  bulb: (x: number, y: number) =>
    line(`M${x - 6} ${y + 12}V${y + 8}C${x - 22} ${y - 6} ${x - 10} ${y - 22} ${x} ${y - 22}S${x + 22} ${y - 6} ${x + 6} ${y + 8}V${y + 12}ZM${x - 4} ${y + 18}h8`, { fill: colors.light }) +
    line(`M${x - 26} ${y - 10}h-6M${x + 26} ${y - 10}h6M${x} ${y - 31}v-5M${x - 19} ${y - 27}l-4 -4M${x + 19} ${y - 27}l4 -4`),
  laptop: (x: number, y: number) =>
    line(`M${x + 1} ${y - 1}l8 -27q.6 -2 2.600 -2h30q2.600 0 2 2.400l-7.400 26.600z`, { fill: colors.metal }) +
    line(`M${x + 7} ${y - 4}l6 -20h26l-5.500 20z`, { fill: colors.paper, w: 2 }) +
    bar(x - 21, y, x + 36, y, 6, colors.metal),
  /** A phone seen from behind: the person holding it sees the screen, we see the case and the lenses */
  phone: (x: number, y: number) =>
    line(`M${x - 5} ${y - 16}h10q3 0 3 3v24q0 3 -3 3h-10q-3 0 -3 -3v-24q0 -3 3 -3z`, { fill: palette.gray[500] }) +
    line(`M${x - 5.5} ${y - 13.5}h5q1 0 1 1v6q0 1 -1 1h-5z`, { fill: colors.darkPlastic, w: 1.4 }) +
    `<circle cx="${x - 3}" cy="${y - 9.8}" r="1.300" fill="${palette.white}"/><circle cx="${x + 3.6}" cy="${y - 11.5}" r="1.100" fill="${palette.yellow[100]}"/>` +
    line(`M${x - 1.5} ${y + 3}h3`, { w: 2, stroke: colors.metal }),
  /** A phone turned toward the person on its left: we see its edge and the lit screen */
  mobile: (x: number, y: number) =>
    line(`M${x - 4} ${y - 14}L${x + 4} ${y - 17}Q${x + 6} ${y - 17} ${x + 6} ${y - 15}V${y + 12}Q${x + 6} ${y + 14} ${x + 4} ${y + 14.5}L${x - 4} ${y + 17}Z`, { fill: palette.gray[500] }) +
    line(`M${x - 1.4} ${y - 11}V${y + 11.5}`, { w: 3, stroke: colors.litScreen }),
  book: (x: number, y: number) =>
    line(`M${x} ${y + 17}H${x - 27}V${y - 9}H${x + 27}V${y + 17}Z`, { fill: palette.red[600] }) +
    line(`M${x} ${y - 10}q-12 -8 -24 -2v24q12 -5 24 2q12 -7 24 -2v-24q-12 -6 -24 2z`, w) +
    line(`M${x} ${y - 10}v24`) +
    line(`M${x - 19} ${y - 7}q7 -3 14 1M${x - 19} ${y - 1}q7 -3 14 1M${x + 5} ${y - 6}q7 -4 14 -1M${x + 5} ${y}q7 -4 14 -1`, { w: 1.7, stroke: colors.printedText }),
  box: (x: number, y: number, s = 44) => line(`M${x - s / 2} ${y - s / 2}h${s}v${s * 0.85}h${-s}z`, { fill: colors.cardboard }) + line(`M${x - 6} ${y - s / 2}v12h12v-12`),
  board: (x: number, y: number) =>
    bar(x + 32, y + 54, x + 32, 202, 5, colors.metal) +
    bar(x + 13, y + 54, x + 7, 208, 6, colors.metal) +
    bar(x + 51, y + 54, x + 57, 208, 6, colors.metal) +
    line(`M${x - 3} ${y - 3}h70v58h-70z`, { fill: colors.metal }) +
    line(`M${x + 2} ${y + 2}h60v48h-60z`, { fill: colors.paper, w: 2.2 }) +
    line(`M${x + 8} ${y + 42}h48`, { w: 2 }) +
    (
      [
        [12, 10, palette.blue[100]],
        [24, 18, palette.green[100]],
        [36, 14, palette.yellow[100]],
        [48, 26, palette.red[300]],
      ] as const
    )
      .map(([a, h, c]) => line(`M${x + a - 3} ${y + 42}v${0 - h}h8v${h}z`, { fill: c, w: 2 }))
      .join(''),
  glass: (x: number, y: number) =>
    bar(x + 1, y + 1, x + 16, y + 21, 6.5, palette.red[600]) +
    `<circle cx="${x - 9}" cy="${y - 11}" r="14" fill="${palette.blue[100]}" stroke="${colors.outline}" stroke-width="${W}"/>` +
    line(`M${x - 16} ${y - 15}q2 -5 7 -6`, { w: 2.4, stroke: palette.white }),
  clock: (x: number, y: number) =>
    `<circle cx="${x}" cy="${y}" r="18" fill="${palette.red[300]}" stroke="${colors.outline}" stroke-width="${W}"/><circle cx="${x}" cy="${y}" r="13" fill="${palette.white}" stroke="${colors.outline}" stroke-width="2"/>` +
    line(`M${x} ${y - 10}v1.500M${x} ${y + 8.5}v1.500M${x - 10} ${y}h1.500M${x + 8.5} ${y}h1.500`, { w: 1.8 }) +
    line(`M${x} ${y - 6.5}v6.500l5 3`, { w: 2.4 }),
  heart: (x: number, y: number, c = palette.red[100], width = W) =>
    line(`M${x} ${y + 11}C${x - 24} ${y - 4} ${x - 11} ${y - 18} ${x} ${y - 7}C${x + 11} ${y - 18} ${x + 24} ${y - 4} ${x} ${y + 11}Z`, { fill: c, w: width }),
  cart: (x: number, y: number) =>
    line(`M${x - 9} ${y - 70}q2 -12 11 -11t9 11M${x + 13} ${y - 68}l5 -17q8 -2 9 3l-4 14`, { fill: palette.green[100] }) +
    line(`M${x - 2} ${y - 68}l3 -19q5 -4 9 0l3 19`, { fill: colors.lightWood }) +
    line(`M${x - 25} ${y - 72}H${x + 38}L${x + 29} ${y - 26}H${x - 14}Z`, { fill: palette.gray[50] }) +
    line(`M${x - 22} ${y - 57}H${x + 35}M${x - 19} ${y - 42}H${x + 32}M${x - 11} ${y - 71}L${x - 4} ${y - 27}M${x + 5} ${y - 71}V${y - 27}M${x + 21} ${y - 71}L${x + 14} ${y - 27}`, {
      w: 1.7,
      stroke: colors.printedText,
    }) +
    line(`M${x - 36} ${y - 82}h10l15 62h42`) +
    bar(x - 41, y - 82, x - 25, y - 82, 7, palette.red[300]) +
    [x - 8, x + 24]
      .map(
        (c) =>
          line(`M${c} ${y - 19}v6`, { w: 4 }) +
          `<circle cx="${c}" cy="${y - 6}" r="6.500" fill="${colors.darkPlastic}" stroke="${colors.outline}" stroke-width="${W}"/><circle cx="${c}" cy="${y - 6}" r="1.800" fill="${palette.white}"/>`,
      )
      .join(''),
  paper: (x: number, y: number) => line(`M${x - 9} ${y - 7}h22l-4 14h-22z`, w),
  cup: (x: number, y: number) => line(`M${x + 6} ${y - 5}q8 0 7 5q-1 4 -7 3`, { w: 3 }) + line(`M${x - 7} ${y - 9}h14v12q0 3 -3 3h-8q-3 0 -3 -3z`, { fill: palette.red[100] }),
  /** A desk from the side: a thick top, a leg near the person and drawers at the far end */
  desk: (x: number, y: number, l: number) =>
    bar(x + 27, y + 8, x + 27, 210, 8, colors.wood) +
    line(`M${x + l - 36} ${y + 6}H${x + l - 3}V212H${x + l - 36}Z`, { fill: colors.wood }) +
    [0, 1, 2].map((i) => line(`M${x + l - 31} ${y + 13 + i * 19}h23v14h-23z`, { fill: colors.lightWood, w: 2.2 }) + line(`M${x + l - 23} ${y + 20 + i * 19}h7`, { w: 2.6 })).join('') +
    line(`M${x - 1} ${y}H${x + l + 2}V${y + 8}H${x - 1}Z`, { fill: colors.lightWood }) +
    line(`M${x + 8} ${y + 4.2}h${l * 0.35}`, { w: 1.6, stroke: colors.wood }),
  /** A puppy looking right, its paws on the floor at y = 210. The collar is at (x + 53, 172). */
  puppy: (x: number, leap = false) => {
    const coat = palette.brown[200],
      dark = palette.brown[300],
      cream = palette.sand[100],
      leg = (a: number, c: string) => {
        if (leap) {
          const d = a > 30 ? 17 : -17
          return (
            line(`M${a} 186L${a + d} 197`, { w: 11 }) +
            line(`M${a} 186L${a + d} 197`, { w: 5, stroke: c }) +
            line(`M${a + d} 197l${d * 0.3} 2.500`, { w: 9 }) +
            line(`M${a + d} 197l${d * 0.3} 2.500`, { w: 3.6, stroke: cream })
          )
        }
        return line(`M${a} 188V204`, { w: 11 }) + line(`M${a} 188V204`, { w: 5, stroke: c }) + line(`M${a - 3} 206.500h8`, { w: 9 }) + line(`M${a - 2.5} 206h7`, { w: 3.6, stroke: cream })
      }
    return (
      `<g transform="translate(${x} 0)">${line('M12 178Q-2 174 2 157', { w: 10 })}${line('M12 178Q-2 174 2 157', { w: 4.2, stroke: coat })}${leg(21, dark)}${leg(43, dark)}${line('M9 184Q8 170 24 169H40Q48 169 50 160L64 172Q59 180 56 186Q53 197 41 196H22Q10 196 9 184Z', { fill: coat })}${line('M24 194.500Q34 189 45 194.500', { w: 2, stroke: cream })}${line('M20 171Q26 180 36 171Z', { fill: dark, w: 2 })}${leg(14, coat)}${leg(50, coat)}` +
      line('M45 166Q54 176 66 173', { w: 8 }) +
      line('M45 166Q54 176 66 173', { w: 3.4, stroke: palette.red[300] }) +
      `<circle cx="56" cy="178" r="3.200" fill="${palette.yellow[100]}" stroke="${colors.outline}" stroke-width="2"/>` +
      line('M42 154Q42 138 58 138Q71 138 73 150Q84 151 84 159Q84 168 72 168Q66 171 58 170Q42 168 42 154Z', { fill: coat }) +
      line('M66 157Q72 150 80 152Q85 155 83 161Q80 167.500 71 167Q64 164 66 157Z', { fill: cream, stroke: cream, w: 1 }) +
      line('M70 162Q75 166 81 161M72 163.500Q73 171 77 170T78.500 163', { w: 2, fill: palette.red[300] }) +
      `<ellipse cx="81" cy="153" rx="4" ry="3.200" fill="${colors.outline}"/><circle cx="66" cy="151" r="2.600" fill="${colors.outline}"/><circle cx="66.900" cy="150.100" r=".9" fill="${palette.white}"/>` +
      line('M53 141Q41 139 39 151Q38 164 46 165Q54 162 55 149Z', { fill: dark }) +
      '</g>'
    )
  },
  /** A hard case on wheels, tilted toward the hand that pulls it. The grip is at (x + 32, 127). */
  suitcase: (x: number) =>
    `<g transform="translate(${x} 205) rotate(22)">${line('M-7 -58V-86M7 -58V-86', { w: 6 })}${line('M-7 -58V-85M7 -58V-85', { w: 2, stroke: colors.metal })}${line('M-9 -87H9', { w: 8 })}${line('M-13 -5v5M13 -5v5', { w: 5 })}<circle cx="-13" cy="2" r="4.500" fill="${colors.darkPlastic}" stroke="${colors.outline}" stroke-width="2.600"/><circle cx="13" cy="2" r="4.500" fill="${colors.darkPlastic}" stroke="${colors.outline}" stroke-width="2.600"/>${line('M-13 -60H13Q20 -60 20 -53V-13Q20 -6 13 -6H-13Q-20 -6 -20 -13V-53Q-20 -60 -13 -60Z', { fill: palette.blue[400] })}${line('M-11 -53V-13M-3.700 -53V-13M3.700 -53V-13M11 -53V-13', { w: 2, stroke: palette.indigo[400] })}${line('M-19 -48V-53Q-19 -59 -13 -59H-9L-19 -48ZM19 -48V-53Q19 -59 13 -59H9ZM-19 -18V-13Q-19 -7 -13 -7H-9ZM19 -18V-13Q19 -7 13 -7H9Z', { fill: palette.blue[600], w: 1.6 })}${line('M-6 -60v-4h12v4', { w: 2.6 })}${line('M-7 -37h14v9h-14z', { fill: palette.yellow[100], w: 2 })}</g>`,
  /** A bicycle wheel */
  wheel: (x: number, y: number, r: number, tire = 7) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${palette.white}" stroke="${colors.outline}" stroke-width="${tire}"/><circle cx="${x}" cy="${y}" r="${r}" fill="none" stroke="${colors.darkPlastic}" stroke-width="2.200"/>` +
    [0, 30, 60, 90, 120, 150]
      .map((a) => {
        const c = Math.cos((a * Math.PI) / 180) * (r - 4),
          d = Math.sin((a * Math.PI) / 180) * (r - 4)
        return line(`M${n(x - c)} ${n(y - d)}L${n(x + c)} ${n(y + d)}`, { w: 1.3, stroke: colors.printedText })
      })
      .join('') +
    `<circle cx="${x}" cy="${y}" r="4" fill="${colors.metal}" stroke="${colors.outline}" stroke-width="2.400"/>`,
  /** A chair from the side: a padded back that leans a little, a cushion and four legs */
  chair: (x: number, y: number) =>
    bar(x + 12, y + 10, x + 16, 210, 7, colors.wood) +
    bar(x - 15, y + 10, x - 21, 210, 7, colors.wood) +
    bar(x - 16, y + 28, x + 12, y + 28, 5, colors.wood) +
    line(`M${x - 19} ${y + 6}L${x - 25} ${y - 46}Q${x - 26} ${y - 54} ${x - 31} ${y - 53}Q${x - 36} ${y - 52} ${x - 35} ${y - 45}L${x - 29} ${y + 8}Z`, { fill: colors.chairSeat }) +
    line(`M${x - 30} ${y - 42}L${x - 25} ${y - 2}`, { w: 1.8, stroke: palette.green[400] }) +
    line(`M${x - 26} ${y}H${x + 15}Q${x + 21} ${y} ${x + 21} ${y + 5}T${x + 15} ${y + 10}H${x - 26}Q${x - 31} ${y + 10} ${x - 31} ${y + 5}T${x - 26} ${y}Z`, { fill: colors.chairSeat }) +
    line(`M${x - 20} ${y + 6.5}H${x + 12}`, { w: 1.8, stroke: palette.green[400] }),
  /** A table from the front, for people sitting behind it */
  table: (half: number) =>
    bar(-half + 17, 164, -half + 13, 210, 9, colors.wood) +
    bar(half - 17, 164, half - 13, 210, 9, colors.wood) +
    line(`M${-half + 10} 160H${half - 10}V172H${-half + 10}Z`, { fill: colors.wood }) +
    line(`M${-half + 12} 134H${half - 12}L${half} 156H${-half}Z`, { fill: colors.lightWood }) +
    line(`M${-half} 156H${half}V164H${-half}Z`, { fill: colors.wood }) +
    line(`M${-half + 22} 141H${-half * 0.45}M${half * 0.5} 150H${half - 14}M${-half + 16} 151h14`, { w: 1.7, stroke: colors.wood }) +
    line(`M${-half + 24} 172H${half - 24}V205H${-half + 24}Z`, { fill: colors.lightWood }) +
    line(`M${-half + 31} 179H${half - 31}V198H${-half + 31}Z`, { w: 1.8, stroke: colors.wood }),
  /** A keyboard seen from the side, lying on a desk whose top is at y */
  keys: (x: number, y: number, l = 30) => line(`M${x} ${y - 5}h${l}l2 4h${-l - 4}z`, { fill: colors.metal, w: 2.2 }),
  pen: (x1: number, y1: number, x2: number, y2: number, c = palette.red[300]) => bar(x1, y1, x2, y2, 4.4, c),
  /** A small table from the side */
  stand: (x: number, y: number, l: number) =>
    bar(x + 9, y + 8, x + 6, 210, 8, colors.wood) +
    bar(x + l - 9, y + 8, x + l - 6, 210, 8, colors.wood) +
    line(`M${x + 8} ${y + 7}H${x + l - 8}V${y + 17}H${x + 8}Z`, { fill: colors.wood }) +
    line(`M${x} ${y}H${x + l}V${y + 8}H${x}Z`, { fill: colors.lightWood }),
  /** A shop counter with panels, a worktop and a plinth */
  counter: (x: number, l: number) =>
    line(`M${x + 7} 134h${l - 14}v76h${14 - l}z`, { fill: colors.lightWood }) +
    [0, 1]
      .map((i) => {
        const pw = (l - 14 - 24) / 2
        return line(`M${x + 7 + 8 + i * (pw + 8)} 144h${pw}v50h${-pw}z`, { fill: palette.sand[100], w: 2.2 })
      })
      .join('') +
    line(`M${x + 7} 203h${l - 14}v12h${14 - l}z`, { fill: colors.wood }) +
    line(`M${x} 125h${l}v10h${-l}z`, { fill: colors.wood }),
  /** A screen on a foot. What it shows is drawn from (x, 84) to (x + 58, 128). */
  screen: (x: number, on = '') =>
    line(`M${x + 25} 130h8v9h-8z`, { fill: colors.metal, w: 2.4 }) +
    bar(x + 15, 141, x + 43, 141, 5, colors.metal) +
    line(`M${x - 4} 80h66q2 0 2 2v48q0 2 -2 2h-66q-2 0 -2 -2v-48q0 -2 2 -2z`, { fill: colors.darkPlastic }) +
    line(`M${x} 84h58v44h-58z`, { fill: colors.paper, w: 2 }) +
    on,
  motion: (x: number, y: number) => line(`M${x} ${y}h-14M${x + 3} ${y + 14}h-20M${x} ${y + 28}h-12`),
  sweat: (x: number, y: number) => line(`M${x} ${y}q-10 13 0 17q10 -4 0 -17z`, { fill: palette.blue[100] }),
  steam: (x: number, y: number) => line(`M${x} ${y}q-4 -5 0 -9t0 -9M${x + 10} ${y}q-4 -5 0 -9t0 -9`),
}
