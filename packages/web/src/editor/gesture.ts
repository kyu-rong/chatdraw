import type { Box, Edge, EdgeRoute, Group, LabelSpot, Node, Pt, ShapeName } from '@any-draw/core'

/** 도구, 그리고 누르고 끄는 동안의 상태 */

export type Tool = 'select' | 'hand' | 'arrow' | 'eraser' | ShapeName
export type Boxy = Exclude<ShapeName, 'text'>
export type Point = { x: number; y: number }
export type Edges = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
export type Grip = Edges | 'turn'
export type End = 'from' | 'to'
/** 고른 도형을 감싸는 네모. 하나만 골랐으면 도형과 함께 기울어진다. */
export interface Frame extends Box {
  angle: number
}

/** 끌 수 있는 선의 한 부분. 이름이면 from이 이름의 가운데이다. */
export type Leg = { edge: Edge; points: Pt[] } & ({ leg: number } | { leg: 'label'; from: Point })

export type Gesture =
  | { kind: 'pan'; last: Point }
  | { kind: 'marquee'; start: Point; at: Point; base: string[]; under?: string }
  | { kind: 'connect'; id: string; from: string; at: Point; over?: string }
  | { kind: 'rewire'; edge: Edge; end: End; at: Point; over?: string }
  | { kind: 'grow'; from: Node; way: [number, number]; ids: { node: string; edge: string }[] }
  /** 시퀀스의 메시지를 위아래로 끌어 순서를 바꾼다. after가 undefined면 그대로이다. */
  | { kind: 'order'; edge: Edge; after?: string | null }
  /** 선의 한 부분이나 이름을 끌어 옮긴다. */
  | { kind: 'bend'; on: Leg; start: Point; next?: { route: EdgeRoute } | { labelAt: LabelSpot } }
  | { kind: 'erase'; ids: Set<string>; last: Point }
  | { kind: 'draw'; shape: ShapeName; id: string; start: Point; box?: Box }
  | { kind: 'resize'; grip: Edges; nodes: Node[]; zone?: string; frame: Frame; hold: Point; next?: Frame }
  | { kind: 'turn'; node: Node; frame: Frame; angle?: number }
  | {
      kind: 'move'
      nodes: Node[]
      zones: { id: string; box: Box }[]
      edges: Edge[]
      groups: Group[]
      start: Point
      by?: Point
      boxes: { id: string; bounds: Box }[]
      into?: string
      whole: boolean
      keys: boolean
      copy: boolean
      ids: Map<string, string>
    }
