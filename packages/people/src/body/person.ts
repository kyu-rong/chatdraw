import type { Look } from '../look.ts'
import { arm } from './arms.ts'
import { grip, type Grip } from './hands.ts'
import { backHair, head, neck } from './head.ts'
import { belt, legs } from './legs.ts'
import { type Figure, figure, type Pose } from './pose.ts'
import { details, torso } from './torso.ts'
const both = (f: (i: 0 | 1) => string) => f(0) + f(1)
/** What is in front of the body, and of a thing that the person stands behind */
const near = (fig: Figure) =>
  both((i) => (fig.far[i] ? '' : arm(fig, i, 'over'))) + both((i) => (fig.arms[i].onTop ? arm(fig, i, 'hand') : '')) + fig.over + fig.grips.map((g) => grip(g, fig.skin)).join('')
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
  fig.worn +
  (fig.satba ? belt(fig) : '') +
  head(fig) +
  fig.held
const stand = (at: number, flip: boolean, svg: string) => `<g transform="translate(${at} 0)${flip ? ' scale(-1 1)' : ''}">${svg}</g>`

/** Someone who plays in a scene, drawn by calling them with a pose. A pose says only where the hands and feet go; `pose.ts` lists everything that it can say. */
export interface Actor {
  (pose: Pose): string
  /** The parts, to put a thing such as a table between them */
  body(pose: Pose): string
  arms(pose: Pose): string
  head(pose: Omit<Pose, 'arms'>): string
  /** Only hands, over a thing that they hold */
  hands(grips: Grip[], place?: { at?: number; flip?: boolean }): string
  /** For what a scene draws by itself, such as a finger or a sleeve */
  look: Look
}
export function actor(look: Look): Actor {
  const part = (draw: (fig: Figure) => string) => (pose: Pose) => {
    const fig = figure(pose, look)
    return stand(fig.at, fig.flip, draw(fig))
  }
  const headOnly = part((fig) => backHair(fig) + neck(fig) + head(fig))
  return Object.assign(
    part((fig) => body(fig) + near(fig)),
    {
      body: part(body),
      arms: part(near),
      // Arms that hang down, because raised ones push the hair together
      head: (pose: Omit<Pose, 'arms'>) =>
        headOnly({
          ...pose,
          arms: [
            [-22, 142],
            [22, 142],
          ],
        }),
      hands: (grips: Grip[], { at = 0, flip = false } = {}) => stand(at, flip, grips.map((g) => grip(g, look.skin)).join('')),
      look,
    },
  )
}
