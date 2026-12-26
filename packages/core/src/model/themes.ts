import rough from 'roughjs'
import type { Localized } from './locale.ts'

/**
 * A theme changes only the look. It cannot change coordinates or the rules for emphasis.
 * There is a single accent color. Other colors appear only as box backgrounds, when a person picks them or the AI tells kinds apart.
 */
export interface Theme {
  id: string
  title: Localized
  /** advance: text width relative to the default font */
  font: { family: string; scale: number; weight: number; advance: number }
  color: { paper: string; surface: string; ink: string; muted: string; line: string; accent: string; grid?: string }
  stroke: {
    width: number
    /** 0 draws the corners of boxes sharp as well. */
    radius: number
    /** How hand-drawn it looks when no person has chosen */
    rough: 0 | 1
    /** Takes a clean path and returns one with the look of this theme. */
    trace(d: string, seed: number, amount?: number, once?: boolean): string[]
  }
}

const generator = rough.generator()
/** Makes a line look hand-drawn. Drawing a dashed line twice would misalign its pattern, so it is drawn only once. */
export const scribble = (d: string, seed: number, amount = 1, once = false) =>
  generator.toPaths(generator.path(d, { seed, roughness: 0.9 * amount, bowing: 0.8 * amount, preserveVertices: true, disableMultiStroke: once })).map((p) => p.d)

/** The color from with to mixed in by amount (0 to 1) */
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

/** Background of groups and zones. It gets darker further in, to show what is inside what. */
export const shadeOf = ({ color }: Theme, depth: number) => mix(color.paper, color.ink, 1 - 0.957 ** Math.min(depth, 5))

/** Perceived brightness, 0 to 255 */
const lightOf = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
  return r! * 0.299 + g! * 0.587 + b! * 0.114
}
/** Text on a dark background is light. */
export const isDark = (hex: string) => lightOf(hex) < 130

/** Colors a person can pick. Their saturation is low to keep diagrams calm. The same name gives a dark color on a dark background. */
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

/** A purely black logo would vanish on a dark background, so it is painted with ink. Logos with other colors are left alone. */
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
    title: { en: 'Clean', ko: '반듯하게', zh: '简洁' },
    font: { family: "'Pretendard Variable', Pretendard, system-ui, sans-serif", scale: 1, weight: 600, advance: 1 },
    color: { paper: '#ffffff', surface: '#ffffff', ink: '#1c1c1c', muted: '#666666', line: '#d9d9d9', accent: '#2f5fe0' },
    stroke: { width: 1.25, radius: 8, rough: 0, trace: (d) => [d] },
  },
  sketch: {
    id: 'sketch',
    title: { en: 'Sketch', ko: '손그림', zh: '手绘' },
    font: { family: "Gaegu, 'Comic Sans MS', cursive", scale: 1.28, weight: 700, advance: 0.82 },
    color: { paper: '#fdfcf9', surface: '#fdfcf9', ink: '#262626', muted: '#605c56', line: '#cfcac0', accent: '#c2452d' },
    stroke: { width: 1.4, radius: 10, rough: 1, trace: scribble },
  },
  night: {
    id: 'night',
    title: { en: 'Night', ko: '밤', zh: '夜间' },
    font: { family: "'Pretendard Variable', Pretendard, system-ui, sans-serif", scale: 1, weight: 600, advance: 1 },
    color: { paper: '#161616', surface: '#1f1f1f', ink: '#ededed', muted: '#a3a3a3', line: '#3a3a3a', accent: '#7ea2ff' },
    stroke: { width: 1.25, radius: 8, rough: 0, trace: (d) => [d] },
  },
  blueprint: {
    id: 'blueprint',
    title: { en: 'Blueprint', ko: '청사진', zh: '蓝图' },
    font: { family: 'D2Coding, monospace', scale: 1, weight: 700, advance: 1.04 },
    color: { paper: '#1c4587', surface: '#1c4587', ink: '#f2f6ff', muted: '#b9cbec', line: '#4a6eab', accent: '#ffd76a', grid: '#2e5493' },
    stroke: { width: 1.2, radius: 0, rough: 0, trace: (d) => [d] },
  },
  mono: {
    id: 'mono',
    title: { en: 'Code', ko: '코드', zh: '代码' },
    font: { family: 'D2Coding, monospace', scale: 1, weight: 700, advance: 1.04 },
    color: { paper: '#ffffff', surface: '#ffffff', ink: '#111111', muted: '#5f5f5f', line: '#d4d4d4', accent: '#0a7f4f' },
    stroke: { width: 1.25, radius: 0, rough: 0, trace: (d) => [d] },
  },
  marker: {
    id: 'marker',
    title: { en: 'Marker', ko: '마커', zh: '马克笔' },
    font: { family: 'Jua, sans-serif', scale: 1.06, weight: 400, advance: 0.95 },
    color: { paper: '#ffffff', surface: '#ffffff', ink: '#1f2430', muted: '#5d6372', line: '#c9ccd3', accent: '#e0452f' },
    stroke: { width: 2.6, radius: 14, rough: 1, trace: (d, seed, amount = 1) => scribble(d, seed, amount * 0.7, true) },
  },
  chalk: {
    id: 'chalk',
    title: { en: 'Chalkboard', ko: '칠판', zh: '黑板' },
    font: { family: "Gaegu, 'Comic Sans MS', cursive", scale: 1.28, weight: 700, advance: 0.82 },
    color: { paper: '#1e2422', surface: '#1e2422', ink: '#f1efe6', muted: '#b3b5a9', line: '#444b47', accent: '#ffd166' },
    stroke: { width: 1.5, radius: 10, rough: 1, trace: scribble },
  },
  terminal: {
    id: 'terminal',
    title: { en: 'Terminal', ko: '터미널', zh: '终端' },
    font: { family: 'D2Coding, monospace', scale: 1, weight: 700, advance: 1.04 },
    color: { paper: '#0c0c0c', surface: '#0c0c0c', ink: '#d7f5dc', muted: '#7fa588', line: '#2b3a2f', accent: '#3ddc84' },
    stroke: { width: 1.25, radius: 0, rough: 0, trace: (d) => [d] },
  },
  poster: {
    id: 'poster',
    title: { en: 'Poster', ko: '포스터', zh: '海报' },
    font: { family: "'Pretendard Variable', Pretendard, system-ui, sans-serif", scale: 1, weight: 800, advance: 1 },
    color: { paper: '#f4f1ea', surface: '#ffffff', ink: '#000000', muted: '#3d3d3d', line: '#000000', accent: '#e8481c' },
    stroke: { width: 2.6, radius: 0, rough: 0, trace: (d) => [d] },
  },
  book: {
    id: 'book',
    title: { en: 'Book', ko: '책', zh: '书籍' },
    font: { family: "'Gowun Batang', serif", scale: 1, weight: 700, advance: 1 },
    color: { paper: '#fbfaf7', surface: '#fbfaf7', ink: '#1e1b18', muted: '#6b645c', line: '#d5cfc6', accent: '#8c2f2f' },
    stroke: { width: 1, radius: 0, rough: 0, trace: (d) => [d] },
  },
  soft: {
    id: 'soft',
    title: { en: 'Soft', ko: '부드럽게', zh: '柔和' },
    font: { family: "'Pretendard Variable', Pretendard, system-ui, sans-serif", scale: 1, weight: 600, advance: 1 },
    color: { paper: '#f3f4f6', surface: '#ffffff', ink: '#30343b', muted: '#5c626c', line: '#dfe2e7', accent: '#3d6ee0' },
    stroke: { width: 0.75, radius: 14, rough: 0, trace: (d) => [d] },
  },
  ink: {
    id: 'ink',
    title: { en: 'One ink', ko: '한 가지 잉크', zh: '单色墨水' },
    font: { family: "'Gowun Dodum', sans-serif", scale: 1, weight: 700, advance: 1 },
    color: { paper: '#fdfbf5', surface: '#fdfbf5', ink: '#23408e', muted: '#4c629f', line: '#b9c4e0', accent: '#d93a40' },
    stroke: { width: 1.6, radius: 6, rough: 0, trace: (d) => [d] },
  },
  pixel: {
    id: 'pixel',
    title: { en: 'Pixel', ko: '픽셀', zh: '像素' },
    font: { family: 'Galmuri11, monospace', scale: 0.96, weight: 700, advance: 1.06 },
    color: { paper: '#ffffff', surface: '#ffffff', ink: '#222034', muted: '#696a6a', line: '#cbdbfc', accent: '#d95763' },
    stroke: { width: 2, radius: 0, rough: 0, trace: (d) => [d] },
  },
}

export const themeOf = (id: string): Theme => themes[id] ?? themes['clean']!

/**
 * Fonts to compare when deciding the size of a box: the default one and the one whose text takes the most room.
 * Adding a theme with a wider font than this changes the box sizes in existing diagrams.
 */
const roomy = ({ font }: Theme) => font.scale * font.advance
export const widest = Object.values(themes).reduce((a, b) => (roomy(b) > roomy(a) ? b : a))
export const sizing = [themes['clean']!, widest]
