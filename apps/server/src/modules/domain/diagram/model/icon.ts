/** An icon that someone uploaded to a diagram, without the picture itself */
export interface OwnIcon {
  id: string
  size: number
}

export const MAX_ICONS = 50
export const MAX_ICON_BYTES = 2_000_000
