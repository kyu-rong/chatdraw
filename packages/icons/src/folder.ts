import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Icon, IconSource } from './index.ts'

export const MAX_SVG = 200_000
/** XML 선언, 주석, DOCTYPE 뒤에 svg 요소가 오는지만 본다. 화면에는 항상 이미지로 넣으므로 안의 스크립트는 실행되지 않는다. */
const isSvg = (text: string) => text.length <= MAX_SVG && /^\uFEFF?\s*(<\?xml[^>]*>\s*|<!--[\s\S]*?-->\s*|<!DOCTYPE[^>[]*(\[[^\]]*\])?[^>]*>\s*)*<svg[\s>]/i.test(text)
const slug = (name: string) =>
  name
    .normalize('NFC')
    .toLowerCase()
    .replace(/\.svg$/, '')
    .replace(/[^\p{L}\p{M}\p{N}]+/gu, '-')
    .slice(0, 40)
    .replace(/^-|-$/g, '') || 'icon'

/** 사용자의 SVG 파일이 든 폴더. 화면에서 올리거나 폴더에 직접 넣는다. */
export class Folder implements IconSource {
  rank = 2
  private dir: string
  private read = new Map<string, { stamp: string; icon?: Icon; svg: string }>()

  constructor(dir: string) {
    this.dir = dir
  }

  /** 켜 둔 채로 파일을 넣어도 보이도록 매번 폴더를 살피고, 바뀐 파일만 다시 읽는다. */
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
          // 내용이 바뀌면 id도 바뀐다. 이미 그린 그림은 예전 것을, 새로 고르면 새 것을 쓴다.
          const icon = isSvg(svg) ? { id: `mine:${name}-${createHash('sha256').update(svg).digest('hex').slice(0, 8)}`, name } : undefined
          this.read.set(file, (entry = { stamp, icon, svg }))
        }
        return entry.icon ? [{ icon: entry.icon, svg: entry.svg, file }] : []
      } catch {
        return [] // 읽는 사이에 지워졌거나 열 수 없는 파일
      }
    })
  }

  list = () => this.files().map((f) => f.icon)
  svg = (id: string) => (id.startsWith('mine:') ? this.files().find((f) => f.icon.id === id)?.svg : undefined)

  /** SVG가 아니면 undefined. 이미 있는 파일은 덮어쓰지 않는다. */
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
