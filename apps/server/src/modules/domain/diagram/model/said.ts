import type { DrawStep } from '@chatdraw/core'

/** What someone asked an AI, what it answered, and what it changed for that */
export interface Said {
  text: string
  reply: string
  steps: DrawStep[]
}

/** Requests that stay next to a diagram */
export const KEPT_SAID = 50

/** An AI repeats the request when it needs several calls, and that stays one. */
export function addSaid(all: Said[], { text, reply, steps }: Said): Said[] {
  const last = all.at(-1)
  if (last?.text === text) return [...all.slice(0, -1), { text, reply, steps: [...last.steps, ...steps].slice(-200) }]
  return [...all, { text, reply, steps }].slice(-KEPT_SAID)
}

/** People paste the edit link into what they ask. Whoever only has the view link reads that too, so no link may stay in it. */
export const withoutLinks = (text: string) =>
  text
    .replace(/(?:https?:\/\/)?\S*[/=][\w-]{32}(?![\w-])\S*/g, '')
    .replace(/(?<![\w-])[\w-]{32}(?![\w-])/g, '')
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
