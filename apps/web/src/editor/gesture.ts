import type { Sides, Box, Edge, EdgeRoute, Group, LabelSpot, Node, Pt, ShapeName } from '@chatdraw/core'

/** Tools, and the state while pressing and dragging */

export type Tool = 'select' | 'hand' | 'arrow' | 'eraser' | 'area' | ShapeName
export type Boxy = Exclude<ShapeName, 'text'>
export type Point = { x: number; y: number }
export type Edges = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
export type Grip = Edges | 'turn'
export type End = 'from' | 'to'
export type Side = NonNullable<Sides['from']>
/** The rectangle around the selection. With a single shape it rotates with the shape. */
export interface Frame extends Box {
  angle: number
}

/** A draggable part of an arrow. For a label, from is its middle. */
export type Leg = { edge: Edge; points: Pt[] } & ({ leg: number } | { leg: 'label'; from: Point })

export type Gesture =
  | { kind: 'pan'; last: Point }
  | { kind: 'marquee'; start: Point; at: Point; base: string[]; under?: string }
  | { kind: 'connect'; id: string; from: string; side?: Side; at: Point; over?: string; onto?: Side }
  | { kind: 'rewire'; edge: Edge; end: End; at: Point; over?: string; onto?: Side }
  | { kind: 'grow'; from: Node; way: [number, number]; ids: { node: string; edge: string }[] }
  /** Dragging a message of a sequence up or down to reorder it. If after is undefined, nothing changes. */
  | { kind: 'order'; edge: Edge; after?: string | null }
  /** Dragging a part of an arrow or its label. */
  | { kind: 'bend'; on: Leg; start: Point; next?: { route: EdgeRoute } | { labelAt: LabelSpot } }
  | { kind: 'erase'; ids: Set<string>; last: Point }
  | { kind: 'draw'; shape: ShapeName | 'area'; id: string; start: Point; box?: Box }
  | { kind: 'resize'; grip: Edges; nodes: Node[]; zone?: string; group?: string; frame: Frame; hold: Point; next?: Frame }
  | { kind: 'turn'; node: Node; frame: Frame; angle?: number }
  | {
      kind: 'move'
      nodes: Node[]
      zones: { id: string; box: Box }[]
      edges: Edge[]
      groups: Group[]
      /** The groups whose boxes all move, which come along */
      full: Set<string>
      /** Areas drawn by a person that move along, and the outermost groups that move as one and can go into another */
      spans: { id: string; box: Box }[]
      lifted: { id: string; parent?: string; bounds?: Box }[]
      start: Point
      by?: Point
      boxes: { id: string; bounds: Box }[]
      /** The group under the pointer, for groups that are picked by themselves */
      into?: string
      /** The zones as they were at the start */
      areas: { id: string; bounds: Box }[]
      whole: boolean
      keys: boolean
      copy: boolean
      ids: Map<string, string>
    }
