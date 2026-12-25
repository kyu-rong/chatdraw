import rough from 'roughjs'
import type { Localized } from './locale.ts'

/**
 * 테마는 질감만 바꾼다. 좌표와 강조 규칙은 테마가 바꿀 수 없다.
 * 강조색 자리는 accent 하나뿐이다. 그 밖의 색은 사람이 직접 고른 도형에만 쓴다.
 */
export interface Theme {
  id: string
  title: Localized
  /** advance: 기본 글꼴과 비교한 글자 폭의 비율 */
  font: { family: string; scale: number; weight: number; advance: number }
  color: { paper: string; surface: string; ink: string; muted: string; line: string; accent: string }
  stroke: {
    width: number
    radius: number
    /** 반듯한 경로를 받아 이 테마의 질감을 입힌 경로로 바꾼다. */
    trace(d: string, seed: number, amount?: number, once?: boolean): string[]
  }
}

const generator = rough.generator()
/** 선을 손으로 그은 듯 흩뜨린다. 끊긴 선은 두 번 그으면 무늬가 어긋나므로 한 번만 긋는다. */
export const scribble = (d: string, seed: number, amount = 1, once = false) =>
  generator.toPaths(generator.path(d, { seed, roughness: 0.9 * amount, bowing: 0.8 * amount, preserveVertices: true, disableMultiStroke: once })).map((p) => p.d)

/** from 위에 to를 amount(0에서 1)만큼 섞은 색 */
export function mix(from: string, to: string, amount: number) {
  const at = (hex: string, i: number) => parseInt(hex.slice(i, i + 2), 16)
  return `#${[1, 3, 5]
    .map((i) =>
      Math.round(at(from, i) * (1 - amount) + at(to, i) * amount)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`
}

/** 그룹과 영역의 바탕색. 안쪽일수록 진해서 무엇이 무엇 안에 있는지 보인다. */
export const shadeOf = ({ color }: Theme, depth: number) => mix(color.paper, color.ink, 1 - 0.957 ** Math.min(depth, 5))

/** 사람이 고를 수 있는 색. 그림이 어수선해지지 않도록 채도를 낮췄다. */
export const strokes: Record<string, string> = { red: '#c2352b', green: '#2c7a4b', blue: '#2563b8', orange: '#c46a12' }
export const fills: Record<string, string> = { red: '#f9dcd9', green: '#d8eedd', blue: '#d8e8f8', yellow: '#fbedb8' }

export const themes: Record<string, Theme> = {
  clean: {
    id: 'clean',
    title: { en: 'Clean', ko: '반듯하게' },
    font: { family: "'Pretendard Variable', Pretendard, system-ui, sans-serif", scale: 1, weight: 600, advance: 1 },
    color: { paper: '#ffffff', surface: '#ffffff', ink: '#1c1c1c', muted: '#666666', line: '#d9d9d9', accent: '#2f5fe0' },
    stroke: { width: 1.25, radius: 8, trace: (d) => [d] },
  },
  sketch: {
    id: 'sketch',
    title: { en: 'Sketch', ko: '손그림' },
    font: { family: "Gaegu, 'Comic Sans MS', cursive", scale: 1.28, weight: 700, advance: 0.82 },
    color: { paper: '#fdfcf9', surface: '#fdfcf9', ink: '#262626', muted: '#605c56', line: '#cfcac0', accent: '#c2452d' },
    stroke: {
      width: 1.4,
      radius: 10,
      trace: scribble,
    },
  },
}

export const themeOf = (id: string): Theme => themes[id] ?? themes['clean']!
