import rough from 'roughjs'
import type { Localized } from './locale.ts'

/**
 * 테마는 질감만 바꾼다. 좌표와 강조 규칙은 테마가 바꿀 수 없다.
 * 강조색 자리는 accent 하나뿐이다. 그 밖의 색은 사람이 고르거나 AI가 종류를 나눌 때 상자 바탕에만 쓴다.
 */
export interface Theme {
  id: string
  title: Localized
  /** advance: 기본 글꼴과 비교한 글자 폭의 비율 */
  font: { family: string; scale: number; weight: number; advance: number }
  color: { paper: string; surface: string; ink: string; muted: string; line: string; accent: string; grid?: string }
  stroke: {
    width: number
    /** 0이면 상자의 모서리도 각지게 그린다. */
    radius: number
    /** 사람이 정하지 않았을 때의 손그림 정도 */
    rough: 0 | 1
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

/** 사람이 느끼는 밝기. 0에서 255 */
const lightOf = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return r! * 0.299 + g! * 0.587 + b! * 0.114
}
/** 어두운 배경 위의 글자는 밝게 쓴다. */
export const isDark = (hex: string) => lightOf(hex) < 130

/** 사람이 고를 수 있는 색. 그림이 어수선해지지 않도록 채도를 낮췄다. 같은 이름이라도 어두운 바탕에서는 어두운 색으로 칠한다. */
interface Palette {
  strokes: Record<string, string>
  fills: Record<string, string>
}
const day: Palette = {
  strokes: { red: '#c2352b', green: '#2c7a4b', blue: '#2563b8', orange: '#c46a12' },
  fills: { red: '#f9dcd9', green: '#d8eedd', blue: '#d8e8f8', yellow: '#fbedb8' },
}
const night: Palette = {
  strokes: { red: '#ef8178', green: '#72c794', blue: '#7fb2f0', orange: '#eba15a' },
  fills: { red: '#4a2624', green: '#213d2d', blue: '#1f3552', yellow: '#443a18' },
}
export const paletteOf = ({ color }: Theme) => (isDark(color.paper) ? night : day)

/** 검은색뿐인 로고는 어두운 바탕에서 사라지므로 ink로 칠한다. 다른 색이 섞인 로고는 그대로 둔다. */
export function inked(svg: string, ink: string) {
  const paint = /((?:fill|stroke|stop-color)\s*[=:]\s*["']?\s*)(#[0-9a-f]{3,8}\b|[a-z]+\b(?!\())/gi
  const full = (hex: string) => (hex.length < 6 ? `#${[...hex.slice(1, 4)].map((c) => c + c).join('')}` : hex)
  const isInk = (value: string) => value === 'black' || (value.startsWith('#') && lightOf(full(value)) < 60)
  const free = new Set(['none', 'currentcolor', 'inherit', 'transparent', 'url'])
  const used = [...svg.matchAll(paint)].map((m) => m[2]!.toLowerCase()).filter((value) => !free.has(value))
  if (!used.every(isInk)) return svg
  const painted = svg.replace(paint, (whole, name: string, value: string) => (free.has(value.toLowerCase()) ? whole : name + ink))
  const [root = ''] = painted.match(/<svg[^>]*>/) ?? []
  return /\sfill=/.test(root) ? painted : painted.replace('<svg', `<svg fill="${ink}"`)
}

export const themes: Record<string, Theme> = {
  clean: {
    id: 'clean',
    title: { en: 'Clean', ko: '반듯하게' },
    font: { family: "'Pretendard Variable', Pretendard, system-ui, sans-serif", scale: 1, weight: 600, advance: 1 },
    color: { paper: '#ffffff', surface: '#ffffff', ink: '#1c1c1c', muted: '#666666', line: '#d9d9d9', accent: '#2f5fe0' },
    stroke: { width: 1.25, radius: 8, rough: 0, trace: (d) => [d] },
  },
  sketch: {
    id: 'sketch',
    title: { en: 'Sketch', ko: '손그림' },
    font: { family: "Gaegu, 'Comic Sans MS', cursive", scale: 1.28, weight: 700, advance: 0.82 },
    color: { paper: '#fdfcf9', surface: '#fdfcf9', ink: '#262626', muted: '#605c56', line: '#cfcac0', accent: '#c2452d' },
    stroke: { width: 1.4, radius: 10, rough: 1, trace: scribble },
  },
  night: {
    id: 'night',
    title: { en: 'Night', ko: '밤' },
    font: { family: "'Pretendard Variable', Pretendard, system-ui, sans-serif", scale: 1, weight: 600, advance: 1 },
    color: { paper: '#161616', surface: '#1f1f1f', ink: '#ededed', muted: '#a3a3a3', line: '#3a3a3a', accent: '#7ea2ff' },
    stroke: { width: 1.25, radius: 8, rough: 0, trace: (d) => [d] },
  },
  blueprint: {
    id: 'blueprint',
    title: { en: 'Blueprint', ko: '청사진' },
    font: { family: 'D2Coding, monospace', scale: 1, weight: 700, advance: 1.04 },
    color: { paper: '#1c4587', surface: '#1c4587', ink: '#f2f6ff', muted: '#b9cbec', line: '#4a6eab', accent: '#ffd76a', grid: '#2e5493' },
    stroke: { width: 1.2, radius: 0, rough: 0, trace: (d) => [d] },
  },
  mono: {
    id: 'mono',
    title: { en: 'Code', ko: '코드' },
    font: { family: 'D2Coding, monospace', scale: 1, weight: 700, advance: 1.04 },
    color: { paper: '#ffffff', surface: '#ffffff', ink: '#111111', muted: '#5f5f5f', line: '#d4d4d4', accent: '#0a7f4f' },
    stroke: { width: 1.25, radius: 0, rough: 0, trace: (d) => [d] },
  },
  marker: {
    id: 'marker',
    title: { en: 'Marker', ko: '마커' },
    font: { family: 'Jua, sans-serif', scale: 1.06, weight: 400, advance: 0.95 },
    color: { paper: '#ffffff', surface: '#ffffff', ink: '#1f2430', muted: '#5d6372', line: '#c9ccd3', accent: '#e0452f' },
    stroke: { width: 2.6, radius: 14, rough: 1, trace: (d, seed, amount = 1) => scribble(d, seed, amount * 0.7, true) },
  },
  chalk: {
    id: 'chalk',
    title: { en: 'Chalkboard', ko: '칠판' },
    font: { family: "Gaegu, 'Comic Sans MS', cursive", scale: 1.28, weight: 700, advance: 0.82 },
    color: { paper: '#1e2422', surface: '#1e2422', ink: '#f1efe6', muted: '#b3b5a9', line: '#444b47', accent: '#ffd166' },
    stroke: { width: 1.5, radius: 10, rough: 1, trace: scribble },
  },
  terminal: {
    id: 'terminal',
    title: { en: 'Terminal', ko: '터미널' },
    font: { family: 'D2Coding, monospace', scale: 1, weight: 700, advance: 1.04 },
    color: { paper: '#0c0c0c', surface: '#0c0c0c', ink: '#d7f5dc', muted: '#7fa588', line: '#2b3a2f', accent: '#3ddc84' },
    stroke: { width: 1.25, radius: 0, rough: 0, trace: (d) => [d] },
  },
  poster: {
    id: 'poster',
    title: { en: 'Poster', ko: '포스터' },
    font: { family: "'Pretendard Variable', Pretendard, system-ui, sans-serif", scale: 1, weight: 800, advance: 1 },
    color: { paper: '#f4f1ea', surface: '#ffffff', ink: '#000000', muted: '#3d3d3d', line: '#000000', accent: '#e8481c' },
    stroke: { width: 2.6, radius: 0, rough: 0, trace: (d) => [d] },
  },
  book: {
    id: 'book',
    title: { en: 'Book', ko: '책' },
    font: { family: "'Gowun Batang', serif", scale: 1, weight: 700, advance: 1 },
    color: { paper: '#fbfaf7', surface: '#fbfaf7', ink: '#1e1b18', muted: '#6b645c', line: '#d5cfc6', accent: '#8c2f2f' },
    stroke: { width: 1, radius: 0, rough: 0, trace: (d) => [d] },
  },
  soft: {
    id: 'soft',
    title: { en: 'Soft', ko: '부드럽게' },
    font: { family: "'Pretendard Variable', Pretendard, system-ui, sans-serif", scale: 1, weight: 600, advance: 1 },
    color: { paper: '#f3f4f6', surface: '#ffffff', ink: '#30343b', muted: '#5c626c', line: '#dfe2e7', accent: '#3d6ee0' },
    stroke: { width: 0.75, radius: 14, rough: 0, trace: (d) => [d] },
  },
  ink: {
    id: 'ink',
    title: { en: 'One ink', ko: '한 가지 잉크' },
    font: { family: "'Gowun Dodum', sans-serif", scale: 1, weight: 700, advance: 1 },
    color: { paper: '#fdfbf5', surface: '#fdfbf5', ink: '#23408e', muted: '#4c629f', line: '#b9c4e0', accent: '#d93a40' },
    stroke: { width: 1.6, radius: 6, rough: 0, trace: (d) => [d] },
  },
  pixel: {
    id: 'pixel',
    title: { en: 'Pixel', ko: '픽셀' },
    font: { family: 'Galmuri11, monospace', scale: 0.96, weight: 700, advance: 1.06 },
    color: { paper: '#ffffff', surface: '#ffffff', ink: '#222034', muted: '#696a6a', line: '#cbdbfc', accent: '#d95763' },
    stroke: { width: 2, radius: 0, rough: 0, trace: (d) => [d] },
  },
}

export const themeOf = (id: string): Theme => themes[id] ?? themes['clean']!

/**
 * 상자의 크기를 정할 때 견주는 글꼴. 기본 글꼴과, 글자가 자리를 가장 많이 차지하는 글꼴이다.
 * 이보다 넓은 글꼴을 쓰는 테마를 더하면 기존 그림의 상자 크기가 달라진다.
 */
const roomy = ({ font }: Theme) => font.scale * font.advance
export const widest = Object.values(themes).reduce((a, b) => (roomy(b) > roomy(a) ? b : a))
export const sizing = [themes['clean']!, widest]
