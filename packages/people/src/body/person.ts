import type { Figure, Pose } from './pose.ts'
import { arm } from './arms.ts'
import { grip } from './hands.ts'
import { backHair, head, neck } from './head.ts'
import { belt, legs } from './legs.ts'
import { figure } from './pose.ts'
import { details, torso } from './torso.ts'
const both = (f: (i: 0 | 1) => string) => f(0) + f(1)
const grips = ({ grips, skin }: Figure) => grips.map((g) => grip(g, skin)).join('')
/** What is in front of the body, and of a thing that the person stands behind */
const near = (fig: Figure) => both((i) => (fig.far[i] ? '' : arm(fig, i, 'over'))) + (fig.top1 ? arm(fig, 1, 'hand') : '') + fig.over + grips(fig)
/** From the back to the front */
const body = (fig: Figure) =>
  fig.behind +
  backHair(fig) +
  both((i) => arm(fig, i, fig.far[i] ? 'all' : 'under')) +
  legs(fig) +
  neck(fig) +
  torso(fig) +
  both((i) => (fig.far[i] ? '' : arm(fig, i, 'join'))) +
  details(fig) +
  (fig.satba ? belt(fig) : '') +
  head(fig) +
  fig.held
const parts: Record<Figure['part'], (fig: Figure) => string> = {
  all: (fig) => body(fig) + near(fig),
  body,
  arms: near,
  grips,
  head: (fig) => backHair(fig) + neck(fig) + head(fig),
}
/** Draws a person. A pose says only where the hands and feet go; `pose.mjs` lists everything that it can say. */
export const person = (pose: Pose) => {
  const fig = figure(pose)
  return `<g transform="translate(${fig.at} 0)${fig.flip ? ' scale(-1 1)' : ''}">${parts[fig.part](fig)}</g>`
}
