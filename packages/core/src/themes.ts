import rough from 'roughjs'
import type { Localized } from './locale.ts'

/**
 * 테마는 질감만 바꾼다. 좌표, 색의 개수, 강조 규칙은 테마가 바꿀 수 없다.
 * 강조색 자리가 accent 하나뿐이므로 어떤 테마도 색을 늘릴 수 없다.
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
    trace(d: string, seed: number): string[]
  }
}

const generator = rough.generator()

export const themes: Record<string, Theme> = {
  clean: {
    id: 'clean',
    title: { en: 'Clean', ko: '반듯하게' },
    font: { family: "'Pretendard Variable', Pretendard, system-ui, sans-serif", scale: 1, weight: 600, advance: 1 },
    color: { paper: '#ffffff', surface: '#ffffff', ink: '#1c1c1c', muted: '#767676', line: '#d9d9d9', accent: '#2f5fe0' },
    stroke: { width: 1.25, radius: 8, trace: (d) => [d] },
  },
  sketch: {
    id: 'sketch',
    title: { en: 'Sketch', ko: '손그림' },
    font: { family: "Gaegu, 'Comic Sans MS', cursive", scale: 1.28, weight: 700, advance: 0.82 },
    color: { paper: '#fdfcf9', surface: '#fdfcf9', ink: '#262626', muted: '#6f6b64', line: '#cfcac0', accent: '#c2452d' },
    stroke: {
      width: 1.4,
      radius: 10,
      trace: (d, seed) =>
        generator.toPaths(generator.path(d, { seed, roughness: 0.9, bowing: 0.8, preserveVertices: true })).map((p) => p.d),
    },
  },
}

export const themeOf = (id: string): Theme => themes[id] ?? themes['clean']!
