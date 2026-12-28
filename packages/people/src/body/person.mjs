import { bar } from '../pen.mjs'
import { arm } from './arms.mjs'
import { grip } from './hands.mjs'
import { backHair, head, neck } from './head.mjs'
import { belt, legs } from './legs.mjs'
import { figure } from './pose.mjs'
import { details, torso } from './torso.mjs'
const both = (f) => f(0) + f(1)
const grips = ({ grips, skin }) => grips.map((g) => grip(g, skin)).join('')
/** What is in front of the body, and of a thing that the person stands behind */
const near = (fig) =>
  fig.fingers.map(([x1, y1, x2, y2, w = 7]) => bar(x1, y1, x2, y2, w, fig.skin)).join('') +
  both((i) => (fig.far[i] ? '' : arm(fig, i, 'over'))) +
  (fig.top1 ? arm(fig, 1, 'hand') : '') +
  fig.over +
  grips(fig)
/** From the back to the front */
const body = (fig) =>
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
const parts = {
  all: (fig) => body(fig) + near(fig),
  body,
  arms: near,
  grips,
  head: (fig) => backHair(fig) + neck(fig) + head(fig),
}
/** Draws a person. A pose says only where the hands and feet go; `pose.mjs` lists everything that it can say. */
export const person = (pose) => {
  const fig = figure(pose)
  return `<g transform="translate(${fig.at} 0)${fig.flip ? ' scale(-1 1)' : ''}">${parts[fig.part](fig)}</g>`
}
