import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Icon, IconSource } from './index.ts'

export const MAX_SVG = 200_000
/** Someone who adds an icon wants that one rather than a built-in one with the same name. */
export const OWN_RANK = 2
/** Only checks that an svg element follows any XML declaration, comments and DOCTYPE. It is always shown as an image, so scripts inside never run. */
const isSvg = (text: string) => text.length <= MAX_SVG && /^\uFEFF?\s*(<\?xml[^>]*>\s*|<!--[\s\S]*?-->\s*|<!DOCTYPE[^>[]*(\[[^\]]*\])?[^>]*>\s*)*<svg[\s>]/i.test(text)
/** The id of an SVG that someone adds, or undefined if it is not one. Other contents get another id, so a diagram that uses the old one stays as it is. */
export const idOfOwn = (name: string, svg: string) => (isSvg(svg) ? `mine:${slug(name)}-${createHash('sha256').update(svg).digest('hex').slice(0, 8)}` : undefined)
const slug = (name: string) =>
  name
    .normalize('NFC')
    .toLowerCase()
    .replace(/\.svg$/, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .slice(0, 40)
    .replace(/^-|-$/g, '') || 'icon'

/** The folder with the user's SVG files. They are uploaded from the app or put in the folder directly. */
export class Folder implements IconSource {
  rank = OWN_RANK
  private dir: string
  private read = new Map<string, { stamp: string; icon: Icon | undefined; svg: string }>()

  constructor(dir: string) {
    this.dir = dir
  }

  /** Looks at the folder every time, so files added while running show up, and reads only the ones that changed. */
  private files() {
    let names: string[] = []
    try {
      names = readdirSync(this.dir)
        .filter((f) => /\.svg$/i.test(f))
        .sort()
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('Cannot read icons:', error)
    }
    return names.flatMap((file) => {
      try {
        const { mtimeMs, size } = statSync(join(this.dir, file))
        const stamp = `${mtimeMs}/${size}`
        let entry = this.read.get(file)
        if (entry?.stamp !== stamp) {
          const svg = size <= MAX_SVG * 4 ? readFileSync(join(this.dir, file), 'utf8') : ''
          const name = slug(file)
          const id = idOfOwn(file, svg)
          this.read.set(file, (entry = { stamp, icon: id ? { id, name } : undefined, svg }))
        }
        return entry.icon ? [{ icon: entry.icon, svg: entry.svg, file }] : []
      } catch {
        return [] // A file deleted in the meantime, or one that cannot be opened
      }
    })
  }

  list = () => this.files().map((f) => f.icon)
  svg = (id: string) => (id.startsWith('mine:') ? this.files().find((f) => f.icon.id === id)?.svg : undefined)

  /** Returns undefined if it is not an SVG. Existing files are never overwritten. */
  add(name: string, svg: string): string | undefined {
    if (!isSvg(svg)) return
    const same = this.files().find((f) => f.svg === svg)
    if (same) return same.icon.id
    mkdirSync(this.dir, { recursive: true })
    for (let n = 1; ; n++) {
      const file = `${slug(name)}${n > 1 ? `-${n}` : ''}.svg`
      try {
        writeFileSync(join(this.dir, file), svg, { flag: 'wx' })
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'EEXIST') continue
        throw error
      }
      return this.files().find((f) => f.file === file)?.icon.id
    }
  }
}
