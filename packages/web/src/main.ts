import './style.css'
import {
  TEXT_PAD,
  boxOf,
  buildScene,
  fills,
  iconsOf,
  isDark,
  linkSchema,
  sampleDoc,
  standIn,
  strokes,
  templateIn,
  templateOf,
  templates,
  zoneAt,
  themeOf,
  themes,
  titleOf,
  toSvg,
  visible,
  type Command,
  type Doc,
  type Node,
} from '@any-draw/core'
import { setupChat } from './chat.ts'
import { Editor, isMac, lookOf, presetOf, zoneOf, type Clip } from './editor.ts'
import { glyph } from './glyphs.ts'
import { lang, setupLanguage, t } from './i18n.ts'
import { setupPanel } from './panel.ts'
import { drawScene, iconUrl, room } from './renderer.ts'
import { bindShortcuts, keyOf, shortcuts, type Action, type Shortcut } from './shortcuts.ts'
import { SyncClient } from './sync.ts'
import { View } from './view.ts'

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!

/** 탭마다 다른 참여자로 본다. 새로고침해도 자기 작업을 취소할 수 있도록 탭 안에서는 유지한다. */
const userId = sessionStorage.getItem('user') ?? crypto.randomUUID()
sessionStorage.setItem('user', userId)

const overlay = $<HTMLCanvasElement>('#overlay')
const status = $('#status')
const title = $<HTMLInputElement>('#title')
const label = $<HTMLTextAreaElement>('#label')

let editor: Editor | undefined
/** 진행 기록에서 누른 것을 고르고 보이는 곳으로 옮긴다. 그 뒤에 지워졌으면 아무것도 하지 않는다. */
const goTo = (id: string) => {
  const shown = standIn(sync.doc, id)
  const shape = view.scene.shapes.find((s) => s.id === shown)
  if (!shape) return
  edit.select(id)
  view.reveal(shape.bounds)
}
/** AI에게 함께 보낼, 캔버스에서 고른 것의 이름 */
function target() {
  const id = editor?.selected
  if (!id) return
  const { nodes, edges, groups } = sync.doc
  const edge = edges[id]
  if (edge) return `${nameOf(nodes[edge.from]!)} → ${nameOf(nodes[edge.to]!)}`
  return nodes[id] ? nameOf(nodes[id]) : groups[id] && (groups[id].label || t().unnamed)
}
/** 빈 대화에서 바로 눌러 보낼 수 있는 말 */
function ideas() {
  if (!editor) return { drawn: false, ideas: [] }
  const { nodes, meta } = sync.doc
  if (Object.keys(nodes).length) return { drawn: true, ideas: t().changes }
  const usable = meta.chosen ? [templateOf(meta.template)] : Object.values(templates)
  return { drawn: false, ideas: usable.map((template) => template.example[lang()]) }
}
let opened = false
// 캔버스 크기를 재기 전에 패널의 자리를 먼저 잡는다.
const chat = setupChat({
  send(message) {
    if (message.type === 'chat') view.steered = false
    sync.send(message)
  },
  selected: () => editor?.selected,
  target,
  ideas,
  icon: (id) => `/icons/${room}/${encodeURIComponent(id)}`,
  leave: () => overlay.focus(),
  find: goTo,
})
const view = new View($('#base'), overlay, (ctx) => editor?.paint(ctx) ?? false)
const sync = new SyncClient(room, userId, {
  doc(change) {
    const wasEmpty = !view.hasScene || view.scene.shapes.length === 0
    editor!.refresh(change)
    renderChrome(sync.doc)
    const touched = new Set(change?.actor.kind === 'agent' ? change.patches.flatMap((p) => ('id' in p ? [p.id] : [])) : [])
    const offscreen = view.scene.shapes.some((s) => s.kind === 'node' && touched.has(s.id) && !view.contains(s.bounds))
    // AI가 접으면 그림이 작아지므로 화면을 다시 맞춘다.
    const folded = [...touched].some((id) => sync.doc.groups[id]?.folded)
    if (!opened || (wasEmpty && touched.size) || ((offscreen || folded) && !(chat.busy && view.steered))) view.fit()
    opened = true
  },
  cursor: (actor, at) => editor!.setCursor(actor.id, t().guest(actor.name), at),
  chat: chat.receive,
  status: (text) => (status.textContent = text),
})
editor = new Editor(overlay, view, sync)
const edit = editor
const panel = setupPanel(edit, sync)
$('#menu-open').innerHTML = glyph('menu')

$('#connect').textContent = `claude mcp add --transport http any-draw ${location.origin}/mcp`

for (const theme of Object.values(themes)) {
  const button = document.createElement('button')
  button.dataset['theme'] = theme.id
  button.innerHTML = glyph(theme.id)
  button.onclick = () => edit.run({ type: 'set_meta', theme: theme.id })
  $('#themes').append(button)
}

/** 구조를 고르면 내장 AI와 Claude Code 모두 그 구조를 따른다. */
for (const { id } of Object.values(templates)) {
  const button = document.createElement('button')
  button.dataset['structure'] = id
  // 작게 줄여도 선이 사라지지 않도록 선 굵기를 화면 기준으로 고정한다.
  const svg = toSvg(buildScene(sampleDoc(id)), () => undefined).replace(/(<svg[^>]*>)/, '$1<style>path{vector-effect:non-scaling-stroke}text{display:none}</style>')
  const image = new Image()
  image.alt = ''
  image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
  button.append(image, document.createElement('strong'), document.createElement('small'))
  button.onclick = () => {
    edit.run({ type: 'set_template', template: id }, { type: 'set_meta', lang: lang() })
    chat.toggle(true)
    $<HTMLDetailsElement>('#empty details').open = true
  }
  $('#structures').append(button)
}

/** 안내의 명령어는 클릭해서 복사할 수 있다. 그리는 중에는 클릭을 가로채지 않도록 숨긴다. */
const showGuide = () => ($('#empty').hidden = !sync.ready || edit.tool !== 'select' || !label.hidden || Object.keys(sync.doc.nodes).length > 0)

const nameOf = (n: Node) => n.label || t().unnamed

function renderChrome(doc: Doc) {
  const nodes = Object.values(doc.nodes)
  document.title = `${doc.meta.title} · any-draw`
  if (document.activeElement !== title) title.value = doc.meta.title
  showGuide()
  for (const b of document.querySelectorAll<HTMLElement>('[data-structure]')) {
    const template = templates[b.dataset['structure']!]!
    b.querySelector('strong')!.textContent = template.title[lang()]
    b.querySelector('small')!.textContent = template.about[lang()]
    b.setAttribute('aria-pressed', String(Boolean(doc.meta.chosen) && doc.meta.template === template.id))
  }
  $('#ask').textContent = t().ask(room, templateOf(doc.meta.chosen ? doc.meta.template : 'web-service').example[lang()])
  chat.guide()
  $('#summary').textContent =
    `${t().summary(nodes.length, nodes.map(nameOf).join(', '))} ` +
    Object.values(doc.edges)
      .map((e) => t().linkText(nameOf(doc.nodes[e.from]!), nameOf(doc.nodes[e.to]!), e.label))
      .join(', ')
  for (const b of document.querySelectorAll<HTMLElement>('[data-theme]')) {
    b.title = b.ariaLabel = themes[b.dataset['theme']!]!.title[lang()]
    b.setAttribute('aria-pressed', String(b.dataset['theme'] === doc.meta.theme))
  }
  panel.render()
}

edit.onChange = () => {
  chat.guide()
  for (const b of document.querySelectorAll<HTMLElement>('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset['action'] === edit.tool))
  showGuide()
  const lock = $('[data-action="lock"]')
  lock.setAttribute('aria-pressed', String(edit.locked))
  lock.querySelector('svg')!.outerHTML = glyph(edit.locked ? 'locked' : 'lock')
  panel.render()
  showHint()
}

/** 누르는 키의 이름. 안내와 도움말의 문장에 넣는다. */
const held = isMac ? { mod: '⌘', alt: '⌥', shift: '⇧' } : { mod: 'Ctrl', alt: 'Alt', shift: 'Shift' }
/** 지금 할 수 있는 조작을 도구 막대 아래에 한 줄로 알려 준다. */
function showHint() {
  const { nodes, edges, groups, zones } = edit.picked
  const count = nodes.length + edges.length + groups.length + zones.length
  const { doing, tool } = edit
  const kind =
    doing === 'draw' || doing === 'resize' || doing === 'turn' || doing === 'move' || doing === 'connect'
      ? doing
      : doing === 'grow' || doing === 'rewire'
        ? doing
        : tool === 'arrow' || tool === 'eraser' || tool === 'text'
          ? tool
          : tool !== 'select' && tool !== 'hand'
            ? 'shape'
            : count > 1
              ? 'many'
              : nodes.length
                ? 'one'
                : edges.length
                  ? 'edge'
                  : zones.length
                    ? 'zone'
                    : count
                      ? groups[0]?.folded
                        ? 'card'
                        : 'named'
                      : 'canvas'
  $('#hint').textContent = label.hidden ? t().hints(held)[kind] : t().hints(held)[label.classList.contains('free') ? 'writing' : 'typing']
}

// 이름 편집: 한글 조합 입력을 브라우저에 맡기기 위해 실제 input을 띄운다.
let commitLabel: ((text: string) => void) | undefined
/** 박스의 이름은 첫 줄에, 설명은 그 아래 줄에 쓴다. */
function openLabel(at: { x: number; y: number }, value: string, commit: (text: string) => void, size?: { w: number; h: number }) {
  closeLabel(true)
  const p = view.toScreen(at.x, at.y)
  const { zoom } = view.camera
  const [width, height] = size ? [Math.min(340, Math.max(150, size.w * zoom)), Math.min(110, Math.max(56, size.h * zoom))] : [160, 30]
  label.hidden = false
  edit.typing = true
  label.className = 'floating'
  label.maxLength = 161
  label.style.cssText = ''
  label.placeholder = size ? t().nameHint : ''
  showGuide()
  Object.assign(label.style, { left: `${p.x - width / 2}px`, top: `${p.y - height / 2}px`, width: `${width}px`, height: `${height}px`, fontSize: `${Math.min(18, Math.max(13, 14 * zoom))}px` })
  label.value = value
  commitLabel = commit
  showHint()
  // 포인터 이벤트가 끝나며 캔버스로 포커스가 돌아가는 것을 피한다.
  setTimeout(() => (label.focus(), label.select()))
}
/** 테두리 없는 글자는 캔버스에 놓일 모습 그대로 왼쪽 위에서부터 쓴다. Enter는 줄을 바꾼다. */
function openText(at: { x: number; y: number }, item: Pick<Node, 'size' | 'stroke' | 'w'>, value: string, commit: (text: string) => void) {
  openLabel(at, value, commit)
  const p = view.toScreen(at.x, at.y)
  const { zoom } = view.camera
  const { font, color } = themeOf(sync.doc.meta.theme)
  const size = item.size ?? 20
  label.className = 'floating bare free'
  label.maxLength = 5000
  Object.assign(label.style, {
    left: `${p.x}px`,
    top: `${p.y}px`,
    width: item.w ? `${item.w * zoom}px` : '',
    height: '',
    padding: `${TEXT_PAD * zoom}px`,
    whiteSpace: item.w ? 'pre-wrap' : 'pre',
    lineHeight: `${size * 1.3 * zoom}px`,
    fontSize: `${(size / font.advance) * zoom}px`,
    fontFamily: font.family,
    color: item.stroke ? (strokes[item.stroke] ?? item.stroke) : color.ink,
  })
  showHint()
}
/** 도형 위에 바로 쓰는 것처럼 보이도록 입력창의 테두리와 배경을 없앤다. */
const seeThrough = (fill = '#ffffff') => {
  label.classList.add('bare')
  const hex = fills[fill] ?? fill
  label.style.color = hex !== 'none' && isDark(hex) ? '#fff' : ''
}
const nameAndNote = (text: string) => {
  const [name = '', ...rest] = text.split('\n').map((line) => line.trim())
  return { label: name.slice(0, 80), note: rest.filter(Boolean).join(' ').slice(0, 80) || null }
}
function closeLabel(save: boolean) {
  const commit = commitLabel
  commitLabel = undefined
  if (!commit) return
  label.hidden = true
  edit.typing = false
  view.show(sync.doc)
  if (save) commit(label.value.trim())
  showGuide()
  showHint()
  overlay.focus()
}
label.onblur = () => closeLabel(true)
label.onkeydown = (e) => {
  e.stopPropagation()
  if (e.isComposing) return
  const free = label.classList.contains('free')
  const done = e.key === 'Escape' || (e.key === 'Enter' && (free ? e.metaKey || e.ctrlKey : !e.shiftKey))
  if (!done) return
  e.preventDefault()
  closeLabel(true)
}

const centerOf = (n: Node) => {
  const b = boxOf(n)
  return { x: b.x + b.w / 2, y: b.y + b.h / 2 }
}
edit.onDraw = (at, shape, { from, keepEmpty }) => {
  const id = crypto.randomUUID()
  const source = from ? sync.doc.nodes[from] : undefined
  const box = presetOf(shape, at)
  const draw = (label: string, note: string | null): Command => ({ type: 'draw_node', id, label, ...(note && { note }), shape, ...(source ? lookOf(source) : edit.look), ...box })
  openLabel(
    at,
    '',
    (text) => {
      const { label: name, note } = nameAndNote(text)
      if (!name && !keepEmpty) return
      edit.run(draw(name, note), ...(from && sync.doc.nodes[from] ? [{ type: 'connect', id: crypto.randomUUID(), from, to: id } as Command] : []))
      edit.select(id)
    },
    box,
  )
  // 이름을 쓰는 동안에도 어떤 도형이 생길지 보이게 한다.
  edit.show(draw('', null))
  seeThrough((source ?? edit.look).fill)
}

const drawText = (at: { x: number; y: number }, label: string) => {
  const id = crypto.randomUUID()
  edit.run({ type: 'draw_node', id, label, shape: 'text', ...edit.look, x: Math.round(at.x), y: Math.round(at.y) })
  edit.select(id)
}
edit.onText = (at) => openText(at, edit.look, '', (text) => text && drawText(at, text))

edit.onEdit = (id) => {
  const node = visible(sync.doc).nodes[id] && !sync.doc.groups[id] ? visible(sync.doc).nodes[id] : undefined
  if (node?.shape === 'text') {
    // ponytail: 돌린 글자도 고치는 동안에는 반듯하게 보여 준다.
    openText(node, node, node.label, (text) => {
      if (!text) edit.run({ type: 'remove', id })
      else if (text !== node.label) edit.run({ type: 'update_node', id, label: text })
    })
    edit.show({ type: 'update_node', id, label: '' })
    return
  }
  if (node?.set) {
    const { x, y, w, h } = titleOf(node)
    openLabel({ x: x + w / 2, y: y + h / 2 }, node.label, (text) => {
      const { label: name } = nameAndNote(text)
      if (name && name !== node.label) edit.run({ type: 'update_node', id, label: name })
    })
    return
  }
  if (node) {
    openLabel(
      centerOf(node),
      [node.label, node.note].filter(Boolean).join('\n'),
      (text) => {
        const next = nameAndNote(text)
        if (next.label !== node.label || next.note !== (node.note ?? null)) edit.run({ type: 'update_node', id, ...next })
      },
      boxOf(node),
    )
    edit.show({ type: 'update_node', id, label: '', note: null, icon: null })
    seeThrough(node.fill)
    return
  }
  const zone = zoneOf(id)
  const area = zone && view.scene.shapes.find((s) => s.id === id)?.bounds
  if (area) {
    const at = zoneAt(zone)
    const now = sync.doc.zones[zone]?.title ?? templateIn(sync.doc, at.section).zones.find((z) => z.id === at.zone)!.title[sync.doc.meta.lang]
    openLabel({ x: area.x + 14 + 80 / view.camera.zoom, y: area.y + 17 }, now, (text) => {
      const { label: title } = nameAndNote(text)
      if (title && title !== now) edit.run({ type: 'set_zone', id: zone, title })
    })
    return
  }
  const group = sync.doc.groups[id]
  const box = view.scene.shapes.find((s) => s.kind === 'group' && s.id === id)?.bounds
  if (group && box) {
    openLabel(group.folded ? { x: box.x + box.w / 2, y: box.y + box.h / 2 } : { x: box.x + 14 + 80 / view.camera.zoom, y: box.y + 20 }, group.label, (text) => {
      const { label: name } = nameAndNote(text)
      if (name && name !== group.label) edit.run({ type: 'update_group', id, label: name })
    })
    return
  }
  const edge = sync.doc.edges[id]
  const bounds = view.scene.shapes.find((s) => s.kind === 'edge' && s.id === id)?.bounds
  if (!edge || !bounds) return
  openLabel({ x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 }, edge.label ?? '', (text) => {
    const { label: name } = nameAndNote(text)
    if (name !== (edge.label ?? '')) edit.run({ type: 'update_edge', id, label: name || null })
  })
}

const icons = $<HTMLDialogElement>('#icons')
const query = $<HTMLInputElement>('#icon-query')
let searching = 0
const setIcon = (icon: string | null) => {
  const id = edit.selected
  if (id && sync.doc.nodes[id]) edit.run({ type: 'update_node', id, icon })
  else if (id && sync.doc.groups[id]) edit.run({ type: 'update_group', id, icon })
  icons.close()
}
const iconNote = $('#icon-note')
const findIcons = async () => {
  const turn = ++searching
  const found = (await (await fetch(`/api/icons?q=${encodeURIComponent(query.value)}`)).json()) as string[]
  if (turn !== searching) return // 늦게 도착한 이전 검색 결과
  iconNote.textContent = found.length ? '' : query.value.trim() ? t().noIcon : t().addIconHint
  $('#icon-results').replaceChildren(
    ...found.map((id) => {
      const button = document.createElement('button')
      const image = new Image()
      image.src = iconUrl(id)
      image.alt = button.title = id.split(':')[1]!.replace(id.startsWith('mine:') ? /-[0-9a-f]{8}$/ : '', '')
      button.append(image)
      button.onclick = () => setIcon(id)
      return button
    }),
  )
}
query.oninput = findIcons
const iconFile = $<HTMLInputElement>('#icon-file')
$('#icon-add').onclick = () => iconFile.click()
iconFile.onchange = async () => {
  const file = iconFile.files?.[0]
  iconFile.value = '' // 같은 파일을 다시 골라도 알 수 있게 한다.
  if (!file) return
  const res = await fetch('/api/icons', { method: 'POST', body: JSON.stringify({ name: file.name, svg: await file.text() }) }).catch(() => undefined)
  if (res?.ok) setIcon((await res.json()) as string)
  else iconNote.textContent = t().badIcon
}
$('#icon-clear').onclick = () => setIcon(null)
icons.onclick = (e) => e.target === icons && icons.close()

const reorder = (to: 'front' | 'back' | 'up' | 'down') => {
  const ids = edit.picked.nodes.map((n) => n.id)
  if (ids.length) edit.run({ type: 'reorder', ids, to })
}

const linkDialog = $<HTMLDialogElement>('#link')
const linkUrl = $<HTMLInputElement>('#link-url')
const linkNote = $('#link-note')
const setLink = (link: string | null) => {
  edit.run(...edit.picked.nodes.map(({ id }): Command => ({ type: 'style', id, link })))
  linkDialog.close()
}
linkDialog.querySelector('form')!.onsubmit = (e) => {
  e.preventDefault()
  const text = linkUrl.value.trim()
  if (!text) return setLink(null)
  const url = linkSchema.safeParse(/^[a-z][a-z\d+.-]*:/i.test(text) && !/^[^/]*:\d/.test(text) ? text : `https://${text}`)
  if (url.success) setLink(url.data)
  else linkNote.textContent = t().badLink
}
$('#link-clear').onclick = () => setLink(null)

const find = $<HTMLFormElement>('#find')
const findQuery = $<HTMLInputElement>('#find-query')
let findAt = 0
function seek(step: number) {
  const wanted = findQuery.value.trim().toLowerCase()
  const found = wanted ? Object.values(sync.doc.nodes).filter((n) => `${n.label} ${n.note ?? ''}`.toLowerCase().includes(wanted)) : []
  findAt = found.length ? (((step ? findAt + step : 0) % found.length) + found.length) % found.length : 0
  $('#find-count').textContent = wanted ? `${found.length ? findAt + 1 : 0} / ${found.length}` : ''
  const hit = found[findAt]
  edit.select(...(hit ? [hit.id] : []))
  // 접은 그룹 안에 있으면 그 카드를 보여 준다.
  if (hit) view.reveal(boxOf(visible(sync.doc).nodes[standIn(sync.doc, hit.id)]!))
}
findQuery.oninput = () => seek(0)
find.onsubmit = (e) => e.preventDefault()
findQuery.onkeydown = (e) => {
  e.stopPropagation()
  if (e.isComposing) return
  if (e.key === 'Enter') seek(e.shiftKey ? -1 : 1)
  if (e.key !== 'Escape') return
  find.hidden = true
  overlay.focus()
}

const help = $<HTMLDialogElement>('#help')
function showHelp() {
  const section = (title: string, rows: (readonly [string, string])[]) => {
    const box = document.createElement('section')
    const heading = document.createElement('h2')
    heading.textContent = title
    const list = document.createElement('dl')
    for (const [name, keys] of rows) {
      const [dt, dd] = [document.createElement('dt'), document.createElement('dd')]
      dt.textContent = name
      dd.textContent = keys
      list.append(dt, dd)
    }
    box.append(heading, list)
    return box
  }
  const m = t()
  const keys = (...names: Exclude<Shortcut, 'cancel'>[]) => names.map((name) => [m[name], shortcuts[name].map((_, i) => keyOf(name, i)).join(' · ')] as const)
  const columns = document.createElement('div')
  columns.append(
    section(m.tools, keys('select', 'hand', 'rect', 'diamond', 'ellipse', 'pill', 'arrow', 'text', 'eraser', 'lock')),
    section(m.gestures, m.moves(held)),
    section(m.edit, [
      ...keys('label', 'icon', 'emphasis', 'link', 'duplicate'),
      [m.clipboard, `${held.mod} C · X · V`],
      ...keys('copyLook', 'pasteLook', 'remove', 'selectAll', 'group', 'ungroup', 'fold', 'back', 'down', 'up', 'front', 'undo', 'redo'),
    ]),
    section(m.view, keys('fit', 'fitPicked', 'zoomIn', 'zoomOut', 'zoomReset', 'find', 'png', 'chat', 'effort', 'help')),
  )
  help.replaceChildren(columns)
  help.showModal()
}
for (const dialog of [help, linkDialog]) dialog.addEventListener('click', (e) => e.target === dialog && dialog.close())

const actions: Record<Action, () => void> = {
  select: () => edit.setTool('select'),
  hand: () => edit.setTool('hand'),
  rect: () => edit.setTool('rect'),
  diamond: () => edit.setTool('diamond'),
  ellipse: () => edit.setTool('ellipse'),
  pill: () => edit.setTool('pill'),
  arrow: () => edit.setTool('arrow'),
  text: () => edit.setTool('text'),
  eraser: () => edit.setTool('eraser'),
  lock() {
    edit.locked = !edit.locked
    edit.onChange()
  },
  label: () => edit.selected && edit.onEdit(edit.selected),
  icon() {
    if (!edit.selected || sync.doc.edges[edit.selected] || zoneOf(edit.selected)) return
    query.value = ''
    $('#icon-results').replaceChildren()
    icons.showModal()
    void findIcons()
  },
  emphasis() {
    const { nodes, edges } = sync.doc
    const ids = [...edit.selection].filter((id) => nodes[id] || edges[id])
    if (!ids.length) return
    const emphasis = !ids.every((id) => (nodes[id] ?? edges[id])!.emphasis)
    edit.run(...ids.map((id): Command => ({ type: nodes[id] ? 'update_node' : 'update_edge', id, emphasis })))
  },
  remove() {
    if (edit.selection.size) edit.run(...edit.removal(edit.selection))
  },
  /** 고른 도형을 이름 있는 경계로 묶는다. 이미 영역이 있는 구조에서는 묶지 않는다. */
  group() {
    const { nodes } = edit.picked
    if (!nodes.length || templateOf(sync.doc.meta.template).zones.length) return
    const id = crypto.randomUUID()
    const [parent] = nodes.every((n) => n.group === nodes[0]!.group) ? [nodes[0]!.group] : []
    edit.run(
      { type: 'add_group', id, label: t().groupName, ...(parent && { parent }) },
      // 자리를 먼저 고정해, 묶는 순간 배치가 바뀌지 않게 한다.
      ...nodes.flatMap(({ id: node, x, y }): Command[] => [
        { type: 'move_node', id: node, x, y },
        { type: 'update_node', id: node, group: id },
      ]),
    )
    edit.select(id)
    edit.onEdit(id)
  },
  ungroup() {
    const { nodes, groups } = edit.picked
    const ids = new Set([...groups.map((g) => g.id), ...nodes.flatMap((n) => n.group ?? [])])
    if (ids.size) edit.run(...[...ids].map((id): Command => ({ type: 'remove', id })))
  },
  fold: () => edit.fold(),
  cut: () => document.execCommand('cut'),
  copy: () => document.execCommand('copy'),
  paste: () => void navigator.clipboard?.readText().then(pasteText, () => {}),
  zoomIn: () => view.zoomTo(view.camera.zoom * 1.25),
  zoomOut: () => view.zoomTo(view.camera.zoom / 1.25),
  zoomReset: () => view.zoomTo(1),
  selectAll: edit.selectAll,
  fit: () => view.fit(),
  fitPicked: () => edit.bounds && view.fit(edit.bounds),
  duplicate() {
    const clip = edit.copy()
    if (clip) edit.paste(clip, true)
  },
  copyLook: panel.copyLook,
  pasteLook: panel.pasteLook,
  back: () => reorder('back'),
  down: () => reorder('down'),
  up: () => reorder('up'),
  front: () => reorder('front'),
  link() {
    const [first] = edit.picked.nodes
    if (!first) return
    linkUrl.value = first.link ?? ''
    linkNote.textContent = ''
    $('#link-clear').hidden = !first.link
    linkDialog.showModal()
    linkUrl.select()
  },
  find() {
    find.hidden = false
    findQuery.select()
  },
  png: savePng,
  svg: () => void saveSvg(),
  clear: () => Object.keys(sync.doc.nodes).length && edit.run({ type: 'clear' } as Command),
  help: showHelp,
  chat: () => chat.toggle(),
  effort: () => chat.pickEffort(),
  cancel: () => edit.escape(),
  undo: sync.undo,
  redo: sync.redo,
}
const menu = $('#menu')
menu.addEventListener('click', (e) => (e.target as HTMLElement).closest('[data-action]') && menu.hidePopover())
// 한글 자판에서는 ?를 누르는 자리가 같으므로 따로 처리할 것이 없다. 창이나 메뉴가 떠 있으면 단축키를 쉰다.
bindShortcuts(actions, () => !document.querySelector('dialog[open], :popover-open'))
// 버튼을 눌러도 초점은 캔버스에 남겨, 곧바로 방향키와 단축키를 쓸 수 있게 한다.
for (const area of document.querySelectorAll('header, #panel, #view-tools, #help-open')) {
  area.addEventListener('mousedown', (e) => {
    if (!(e.target as HTMLElement).closest('button')) return
    e.preventDefault()
    closeLabel(true)
    if (document.activeElement !== title) return
    title.blur()
    overlay.focus()
  })
}

/** 운영체제의 클립보드를 쓰므로 다른 그림이나 다른 창으로도 옮길 수 있다. */
const CLIP = 'any-draw/clip'
const typing = () => document.activeElement?.closest('input, textarea, select, dialog') || getSelection()?.toString()
function copyOut(e: ClipboardEvent) {
  const clip = typing() ? undefined : edit.copy()
  if (!clip) return
  e.preventDefault()
  e.clipboardData?.setData('text/plain', JSON.stringify({ type: CLIP, ...clip }))
  return true
}
document.addEventListener('copy', copyOut)
document.addEventListener('cut', (e) => copyOut(e) && actions.remove())
document.addEventListener('paste', (e) => {
  if (typing()) return
  e.preventDefault()
  pasteText(e.clipboardData?.getData('text/plain') ?? '')
})
function pasteText(text: string) {
  try {
    const clip = JSON.parse(text) as (Clip & { type: string }) | null
    if (clip?.type === CLIP) return clip.nodes.length ? edit.paste(clip) : undefined
  } catch {
    // 이 앱에서 복사한 것이 아니다.
  }
  // 다른 곳에서 복사한 글은 글자로 붙인다.
  if (text.trim()) drawText(edit.spot, text.trim().slice(0, 5000))
}

/** 오른쪽 클릭 메뉴. 고른 것에 맞는 항목만 보여 준다. */
const context = $('#context')
overlay.oncontextmenu = (e) => {
  e.preventDefault()
  closeLabel(true)
  edit.pick(e)
  const { nodes, edges, groups, zones } = edit.picked
  const kinds = [nodes.length && 'node', edges.length && 'edge', groups.length && 'group', zones.length && 'zone'].filter(Boolean)
  if (!kinds.length) kinds.push('canvas')
  const zoned = templateOf(sync.doc.meta.template).zones.length > 0
  const usable: Partial<Record<Action, boolean>> = {
    group: !zoned,
    ungroup: groups.length > 0 || nodes.some((n) => n.group),
    fold: groups.some((g) => edit.foldable(g.id)) || nodes.some((n) => n.group && edit.foldable(n.group)),
    label: Boolean(edit.selected),
  }
  for (const item of context.querySelectorAll<HTMLElement>('[data-for]'))
    item.hidden = !item.dataset['for']!.split(' ').some((k) => kinds.includes(k)) || usable[item.dataset['action'] as Action] === false
  context.showPopover()
  const { width, height } = context.getBoundingClientRect()
  Object.assign(context.style, { left: `${Math.max(8, Math.min(e.clientX, innerWidth - width - 8))}px`, top: `${Math.max(8, Math.min(e.clientY, innerHeight - height - 8))}px` })
  context.focus()
}
// macOS는 누르는 순간 메뉴가 열려, 자동으로 닫히는 popover는 손을 떼자마자 사라진다. 그래서 직접 닫는다.
const closeContext = () => context.matches(':popover-open') && (context.hidePopover(), overlay.focus())
addEventListener('pointerdown', (e) => !context.contains(e.target as globalThis.Node) && closeContext(), true)
addEventListener('blur', closeContext)
for (const button of context.querySelectorAll('button')) {
  const act = button.onclick!
  // 메뉴를 먼저 닫아야 이름 입력창이나 대화 상자가 초점을 받는다.
  button.onclick = (e) => (closeContext(), act.call(button, e))
}
context.onkeydown = (e) => {
  if (e.key === 'Escape' || e.key === 'Tab') closeContext()
  else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    const items = [...context.querySelectorAll('button')].filter((b) => b.offsetParent)
    const at = items.indexOf(document.activeElement as HTMLButtonElement)
    items.at(e.key === 'ArrowDown' ? (at + 1) % items.length : at < 0 ? -1 : at - 1)!.focus()
  } else return
  e.preventDefault()
}
view.onCamera = () => ($('#zoom').textContent = `${Math.round(view.camera.zoom * 100)}%`)
view.onCamera()

const showManual = () => ($('#empty-manual').textContent = t().emptyManual(keyOf('rect')))
setupLanguage($('#language'), () => (showManual(), chat.translate(), renderChrome(sync.doc), showHint()))
showManual()
chat.translate()
renderChrome(sync.doc)
showHint()

title.onchange = () => {
  const text = title.value.trim()
  if (text) edit.run({ type: 'set_meta', title: text })
  else title.value = sync.doc.meta.title
}
title.onkeydown = (e) => {
  if (e.key !== 'Enter' || e.isComposing) return
  e.preventDefault()
  title.blur()
}

function download(blob: Blob, extension: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${room}.${extension}`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
function savePng() {
  const scene = buildScene(sync.doc)
  const [pad, scale, b] = [24, 2, scene.bounds]
  const canvas = document.createElement('canvas')
  const size = { w: b.w + pad * 2, h: b.h + pad * 2 }
  canvas.width = size.w * scale
  canvas.height = size.h * scale
  drawScene(canvas.getContext('2d')!, scene, { x: b.x - pad, y: b.y - pad, zoom: 1 }, size, scale, () => {})
  canvas.toBlob((blob) => blob && download(blob, 'png'))
}
async function saveSvg() {
  const used = [...iconsOf(sync.doc)]
  const data = new Map(await Promise.all(used.map(async (id) => [id, `data:image/svg+xml,${encodeURIComponent(await (await fetch(iconUrl(id))).text())}`] as const)))
  download(new Blob([toSvg(buildScene(sync.doc), (id) => data.get(id))], { type: 'image/svg+xml' }), 'svg')
}
