import type { VersionInfo } from '@chatdraw/core'

/** An earlier state of a diagram, without its contents. at is when it was last changed, or when someone gave it a name. */
export interface Version extends VersionInfo {
  revision: number
  size: number
}

/** The oldest ones without a name make room for new ones. Nobody loses one that they named, so naming stops instead. */
export const KEPT_UNNAMED = 50
export const KEPT_NAMED = 50
export const KEPT_BYTES = 10_000_000
