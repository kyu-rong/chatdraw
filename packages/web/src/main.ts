import './style.css'
import { NODE_H, NODE_W, buildScene, iconsOf, sampleDoc, templateOf, templates, themes, toSvg, type Command, type Doc } from '@any-draw/core'
import { formatForDisplay } from '@tanstack/hotkeys'
import { setupChat } from './chat.ts'
import { Editor } from './editor.ts'
import { lang, setupLanguage, t } from './i18n.ts'
import { drawScene, iconUrl, room } from './renderer.ts'
import { bindShortcuts, shortcuts, type Action } from './shortcuts.ts'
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
let opened = false
// 캔버스 크기를 재기 전에 패널의 자리를 먼저 잡는다.
const chat = setupChat({ send: (message) => sync.send(message), selected: () => editor?.selected, example: () => editor && sync.doc.meta.chosen ? templateOf(sync.doc.meta.template).example[lang()] : undefined, leave: () => overlay.focus() })
const view = new View($('#base'), overlay, (ctx) => editor?.paint(ctx) ?? false)
const sync = new SyncClient(room, userId, {
  doc(change) {
    const wasEmpty = !view.hasScene || view.scene.shapes.length === 0
    editor!.refresh(change)
    renderChrome(sync.doc)
    const touched = new Set(change?.actor.kind === 'agent' ? change.patches.flatMap((p) => ('id' in p ? [p.id] : [])) : [])
    const offscreen = view.scene.shapes.some((s) => s.kind === 'node' && touched.has(s.id) && !view.contains(s.bounds))
    if (!opened || (wasEmpty && touched.size) || offscreen) view.fit()
    opened = true
  },
  cursor: (actor, at) => editor!.setCursor(actor.id, t().guest(actor.name), at),
  chat: chat.receive,
  status: (text) => (status.textContent = text),
})
editor = new Editor(overlay, view, sync)
const edit = editor

$('#connect').textContent = `claude mcp add --transport http any-draw ${location.origin}/mcp`

for (const theme of Object.values(themes)) {
  const button = document.createElement('button')
  button.dataset['theme'] = theme.id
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
    `${t().summary(nodes.length, nodes.map((n) => n.label).join(', '))} ` +
    Object.values(doc.edges).map((e) => t().link(doc.nodes[e.from]!.label, doc.nodes[e.to]!.label, e.label)).join(', ')
  for (const b of document.querySelectorAll<HTMLElement>('[data-theme]')) {
    b.textContent = themes[b.dataset['theme']!]!.title[lang()]
    b.setAttribute('aria-pressed', String(b.dataset['theme'] === doc.meta.theme))
  }
}

edit.onChange = () => {
  for (const b of document.querySelectorAll<HTMLElement>('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset['action'] === edit.tool))
  showGuide()
  const picked = [...edit.selection]
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-needs-selection]')) {
    const action = b.dataset['action']
    b.disabled = !picked.length || (action === 'label' && picked.length > 1) || (action === 'icon' && !(edit.selected && !sync.doc.edges[edit.selected]))
  }
}

// 이름 편집: 한글 조합 입력을 브라우저에 맡기기 위해 실제 input을 띄운다.
let commitLabel: ((text: string) => void) | undefined
/** 박스의 이름은 첫 줄에, 설명은 그 아래 줄에 쓴다. */
function openLabel(at: { x: number; y: number }, value: string, commit: (text: string) => void, box = false) {
  const p = view.toScreen(at.x, at.y)
  const { zoom } = view.camera
  const [width, height] = box ? [Math.max(150, NODE_W * zoom), Math.max(56, NODE_H * zoom)] : [160, 30]
  label.hidden = false
  label.placeholder = box ? t().nameHint : ''
  showGuide()
  Object.assign(label.style, { left: `${p.x - width / 2}px`, top: `${p.y - height / 2}px`, width: `${width}px`, height: `${height}px`, fontSize: `${Math.min(18, Math.max(13, 14 * zoom))}px` })
  label.value = value
  commitLabel = commit
  // 포인터 이벤트가 끝나며 캔버스로 포커스가 돌아가는 것을 피한다.
  setTimeout(() => (label.focus(), label.select()))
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
  if (save) commit(label.value.trim())
  showGuide()
  overlay.focus()
}
label.onblur = () => closeLabel(true)
label.onkeydown = (e) => {
  e.stopPropagation()
  if (e.isComposing) return
  if ((e.key !== 'Enter' || e.shiftKey) && e.key !== 'Escape') return
  e.preventDefault()
  closeLabel(e.key === 'Enter')
}

edit.onDraw = (at, from) =>
  openLabel({ x: at.x + NODE_W / 2, y: at.y + NODE_H / 2 }, '', (text) => {
    const { label: name, note } = nameAndNote(text)
    if (!name) return
    const id = crypto.randomUUID()
    edit.run(
      { type: 'draw_node', id, label: name, x: Math.round(at.x), y: Math.round(at.y) },
      ...(note ? [{ type: 'update_node', id, note } as Command] : []),
      ...(from && sync.doc.nodes[from] ? [{ type: 'connect', id: crypto.randomUUID(), from, to: id } as Command] : []),
    )
    edit.select(id)
  }, true)

edit.onEdit = (id) => {
  const node = sync.doc.nodes[id]
  if (node) {
    openLabel({ x: node.x + NODE_W / 2, y: node.y + NODE_H / 2 }, [node.label, node.note].filter(Boolean).join('\n'), (text) => {
      const next = nameAndNote(text)
      if (next.label && (next.label !== node.label || next.note !== (node.note ?? null))) edit.run({ type: 'update_node', id, ...next })
    }, true)
    return
  }
  const group = sync.doc.groups[id]
  const box = view.scene.shapes.find((s) => s.kind === 'group' && s.id === id)?.bounds
  if (group && box) {
    openLabel({ x: box.x + 14 + 80 / view.camera.zoom, y: box.y + 20 }, group.label, (text) => {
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

const actions: Record<Action, () => void> = {
  select: () => edit.setTool('select'),
  hand: () => edit.setTool('hand'),
  box: () => edit.setTool('box'),
  arrow: () => edit.setTool('arrow'),
  label: () => edit.selected && edit.onEdit(edit.selected),
  icon() {
    if (!edit.selected || sync.doc.edges[edit.selected]) return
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
    // 박스를 지우면 선도 함께 사라지므로 선부터 지운다.
    const ids = [...edit.selection].sort((a, b) => Number(Boolean(sync.doc.edges[b])) - Number(Boolean(sync.doc.edges[a])))
    if (ids.length) edit.run(...ids.map((id): Command => ({ type: 'remove', id })))
  },
  zoomIn: () => view.zoomTo(view.camera.zoom * 1.25),
  zoomOut: () => view.zoomTo(view.camera.zoom / 1.25),
  zoomReset: () => view.zoomTo(1),
  selectAll: edit.selectAll,
  fit: () => view.fit(),
  chat: () => chat.toggle(),
  cancel: () => (edit.cancel(), edit.select()),
  undo: sync.undo,
  redo: sync.redo,
}
for (const b of document.querySelectorAll<HTMLElement>('[data-action]')) b.onclick = () => actions[b.dataset['action'] as Action]()
bindShortcuts(actions, () => !icons.open)
view.onCamera = () => ($('#zoom').textContent = `${Math.round(view.camera.zoom * 100)}%`)
view.onCamera()

const showManual = () => ($('#empty-manual').textContent = t().emptyManual(formatForDisplay(shortcuts.box[0])))
setupLanguage($('#language'), () => (showManual(), chat.translate(), renderChrome(sync.doc)))
showManual()
chat.translate()
renderChrome(sync.doc)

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
$('#png').onclick = () => {
  const scene = buildScene(sync.doc)
  const [pad, scale, b] = [24, 2, scene.bounds]
  const canvas = document.createElement('canvas')
  const size = { w: b.w + pad * 2, h: b.h + pad * 2 }
  canvas.width = size.w * scale
  canvas.height = size.h * scale
  drawScene(canvas.getContext('2d')!, scene, { x: b.x - pad, y: b.y - pad, zoom: 1 }, size, scale, () => {})
  canvas.toBlob((blob) => blob && download(blob, 'png'))
}
$('#svg').onclick = async () => {
  const used = [...iconsOf(sync.doc)]
  const data = new Map(
    await Promise.all(used.map(async (id) => [id, `data:image/svg+xml,${encodeURIComponent(await (await fetch(iconUrl(id))).text())}`] as const)),
  )
  download(new Blob([toSvg(buildScene(sync.doc), (id) => data.get(id))], { type: 'image/svg+xml' }), 'svg')
}
