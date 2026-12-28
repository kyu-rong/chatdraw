import { colors, palette } from '@chatdraw/colors'
import { line, n } from '../pen.ts'
export const eye = (x: number, y: number) => `<ellipse cx="${n(x)}" cy="${n(y)}" rx="2.2" ry="2.8" fill="${colors.outline}" stroke="none"/>`
interface Features {
  eyes: string
  mouth: (svg: string) => string
  brow: (svg: string) => string
}
/** One entry per face. `e.eyes` are open eyes; `e.mouth` and `e.brow` make room for glasses and hair. */
const FACES = {
  calm: (e) => e.eyes + e.mouth(line('M-4 10h8')),
  smile: (e) => e.eyes + e.mouth(line('M-6 8q6 6 12 0')),
  grin: (e) => line('M-10 -1q3 -4 6 0M4 -1q3 -4 6 0') + e.mouth(line('M-7 6h14q-1 9 -7 9t-7 -9z', { fill: palette.white })),
  sad: (e) => e.eyes + e.brow(line('M-12 -7l6 -3M12 -7l-6 -3')) + e.mouth(line('M-5 12q5 -5 10 0')),
  worry: (e) => e.eyes + e.brow(line('M-12 -7l6 -3M12 -7l-6 -3')) + e.mouth(line('M-7 10q2.500 -4 5 0t5 0t4 -1')),
  angry: (e) => e.eyes + e.brow(line('M-12 -10l7 4M12 -10l-7 4')) + e.mouth(line('M-5 12q5 -5 10 0')),
  surprise: (e) => e.eyes + e.brow(line('M-11 -9q3 -3 6 -1M11 -9q-3 -3 -6 -1')) + e.mouth(`<ellipse cy="10" rx="3.500" ry="4.500" fill="${colors.outline}" stroke="none"/>`),
  doubt: (e) => e.eyes + e.brow(line('M-11 -7.400h7M4 -10q4 -3 7 1')) + e.mouth(line('M-5 11l9 -3')),
  kiss: (e) => line('M-10 -1q3 3 6 0') + eye(7, -1) + e.mouth(`<ellipse cx="3" cy="10" rx="2.600" ry="3" fill="${palette.red[400]}" stroke="${colors.outline}" stroke-width="2"/>`),
  wince: (e) => line('M-11 -4l6 3l-6 3M11 -4l-6 3l6 3') + e.mouth(`<ellipse cy="10" rx="4.500" ry="4" fill="${colors.outline}" stroke="none"/>`),
  sleep: (e) => line('M-11 0q3.500 3 7 0M4 0q3.500 3 7 0') + e.mouth(line('M-3 10h6')),
  tired: (e) => e.eyes + e.brow(line('M-12 -4.500l7 -2.500M12 -4.500l-7 -2.500')) + e.mouth(line('M-3.500 11h7')),
  talk: (e) => e.eyes + e.mouth(line('M-5 7h10q-1 7 -5 7t-5 -7z', { fill: colors.outline })),
} satisfies Record<string, (e: Features) => string>

export type FaceName = keyof typeof FACES
export const faces: Record<FaceName, (e: Features) => string> = FACES
export const glasses =
  `<g fill="${palette.white}" fill-opacity=".6" stroke="${colors.outline}" stroke-width="2.4"><circle cx="-8" cy="-1" r="5.800"/><circle cx="8" cy="-1" r="5.800"/></g>` +
  line('M-2 -3q2 -1.500 4 0M-14 -3l-5.300 -1M14 -3l2.500 -.5', { w: 2.4 })
