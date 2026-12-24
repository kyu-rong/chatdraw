import './style.css'
import { NODE_H, NODE_W, buildScene, themes, toSvg, type Doc } from '@any-draw/core'
import { formatForDisplay } from '@tanstack/hotkeys'
import { setupChat } from './chat.ts'
import { Editor } from './editor.ts'
import { lang, setupLanguage, t } from './i18n.ts'
import { drawScene, iconUrl } from './renderer.ts'
import { bindShortcuts, shortcuts, type Action } from './shortcuts.ts'
import { SyncClient } from './sync.ts'
import { View } from './view.ts'

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!
const room = location.pathname.split('/')[2] || 'untitled'

/** 탭마다 다른 참여자로 본다. 새로고침해도 자기 작업을 취소할 수 있도록 탭 안에서는 유지한다. */
const userId = sessionStorage.getItem('user') ?? crypto.randomUUID()
sessionStorage.setItem('user', userId)

const overlay = $<HTMLCanvasElement>('#overlay')
const status = $('#status')
const title = $<HTMLInputElement>('#title')
const label = $<HTMLInputElement>('#label')

let editor: Editor | undefined
let opened = false
// 캔버스 크기를 재기 전에 패널의 자리를 먼저 잡는다.
const chat = setupChat({ send: (message) => sync.send(message), selected: () => editor?.selected, leave: () => overlay.focus() })
const view = new View($('#base'), overlay, (ctx) => editor?.paint(ctx) ?? false)
const sync = new SyncClient(room, userId, {
  doc(change) {
    const wasEmpty = !view.scene || view.scene.shapes.length === 0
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

/** 안내의 명령어는 클릭해서 복사할 수 있다. 그리는 중에는 클릭을 가로채지 않도록 숨긴다. */
const showGuide = () => ($('#empty').hidden = !sync.ready || edit.tool !== 'select' || !label.hidden || Object.keys(sync.doc.nodes).length > 0)

function renderChrome(doc: Doc) {
  const nodes = Object.values(doc.nodes)
  document.title = `${doc.meta.title} · any-draw`
  if (document.activeElement !== title) title.value = doc.meta.title
  showGuide()
  $('#summary').textContent =
    `${t().summary(nodes.length, nodes.map((n) => n.label).join(', '))} ` +
    Object.values(doc.edges).map((e) => t().link(doc.nodes[e.from]!.label, doc.nodes[e.to]!.label, e.label)).join(', ')
  for (const b of document.querySelectorAll<HTMLElement>('[data-theme]')) {
    b.textContent = themes[b.dataset['theme']!]!.title[lang()]
    b.setAttribute('aria-pressed', String(b.dataset['theme'] === doc.meta.theme))
  }
}

edit.onChange = () => {
  overlay.style.cursor = edit.tool === 'select' ? 'default' : 'crosshair'
  for (const b of document.querySelectorAll<HTMLElement>('[data-tool]')) b.setAttribute('aria-pressed', String(b.dataset['action'] === edit.tool))
  showGuide()
  const selected = edit.selected
  for (const b of document.querySelectorAll<HTMLButtonElement>('[data-needs-selection]')) {
    b.disabled = !selected || (b.dataset['action'] === 'icon' && !sync.doc.nodes[selected])
  }
}

// 이름 편집: 한글 조합 입력을 브라우저에 맡기기 위해 실제 input을 띄운다.
let commitLabel: ((text: string) => void) | undefined
function openLabel(at: { x: number; y: number }, value: string, commit: (text: string) => void) {
  const p = view.toScreen(at.x, at.y)
  const width = Math.max(140, NODE_W * view.camera.zoom)
  label.hidden = false
  showGuide()
  Object.assign(label.style, { left: `${p.x - width / 2}px`, top: `${p.y - 16}px`, width: `${width}px` })
  label.value = value
  commitLabel = commit
  // 포인터 이벤트가 끝나며 캔버스로 포커스가 돌아가는 것을 피한다.
  setTimeout(() => (label.focus(), label.select()))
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
  if (e.key !== 'Enter' && e.key !== 'Escape') return
  e.preventDefault()
  closeLabel(e.key === 'Enter')
}

edit.onDraw = (at) =>
  openLabel({ x: at.x + NODE_W / 2, y: at.y + NODE_H / 2 }, '', (text) => {
    if (!text) return
    const id = crypto.randomUUID()
    edit.run({ type: 'draw_node', id, label: text, x: Math.round(at.x), y: Math.round(at.y) })
    edit.select(id)
  })

edit.onEdit = (id) => {
  const node = sync.doc.nodes[id]
  if (node) {
    openLabel({ x: node.x + NODE_W / 2, y: node.y + NODE_H / 2 }, node.label, (text) => {
      if (text && text !== node.label) edit.run({ type: 'update_node', id, label: text })
    })
    return
  }
  const edge = sync.doc.edges[id]
  const bounds = view.scene.shapes.find((s) => s.kind === 'edge' && s.id === id)?.bounds
  if (!edge || !bounds) return
  openLabel({ x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 }, edge.label ?? '', (text) => {
    if (text !== (edge.label ?? '')) edit.run({ type: 'update_edge', id, label: text || null })
  })
}

const icons = $<HTMLDialogElement>('#icons')
const query = $<HTMLInputElement>('#icon-query')
let searching = 0
const setIcon = (icon: string | null) => {
  if (edit.selected && sync.doc.nodes[edit.selected]) edit.run({ type: 'update_node', id: edit.selected, icon })
  icons.close()
}
query.oninput = async () => {
  const turn = ++searching
  const found = (await (await fetch(`/api/icons?q=${encodeURIComponent(query.value)}`)).json()) as string[]
  if (turn !== searching) return // 늦게 도착한 이전 검색 결과
  $('#icon-results').replaceChildren(
    ...found.map((id) => {
      const button = document.createElement('button')
      const image = new Image()
      image.src = iconUrl(id)
      image.alt = button.title = id.split(':')[1]!
      button.append(image)
      button.onclick = () => setIcon(id)
      return button
    }),
  )
}
$('#icon-clear').onclick = () => setIcon(null)
icons.onclick = (e) => e.target === icons && icons.close()

const actions: Record<Action, () => void> = {
  select: () => edit.setTool('select'),
  box: () => edit.setTool('box'),
  arrow: () => edit.setTool('arrow'),
  label: () => edit.selected && edit.onEdit(edit.selected),
  icon() {
    if (!edit.selected || !sync.doc.nodes[edit.selected]) return
    query.value = ''
    $('#icon-results').replaceChildren()
    icons.showModal()
  },
  emphasis() {
    const id = edit.selected
    if (!id) return
    const node = sync.doc.nodes[id]
    if (node) edit.run({ type: 'update_node', id, emphasis: !node.emphasis })
    else edit.run({ type: 'update_edge', id, emphasis: !sync.doc.edges[id]?.emphasis })
  },
  remove: () => edit.selected && edit.run({ type: 'remove', id: edit.selected }),
  fit: () => view.fit(),
  chat: chat.toggle,
  cancel: () => (edit.cancel(), edit.select()),
  undo: sync.undo,
  redo: sync.redo,
}
for (const b of document.querySelectorAll<HTMLElement>('[data-action]')) b.onclick = () => actions[b.dataset['action'] as Action]()
bindShortcuts(actions, () => !icons.open)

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
  const used = [...new Set(Object.values(sync.doc.nodes).flatMap((n) => n.icon ?? []))]
  const data = new Map(
    await Promise.all(used.map(async (id) => [id, `data:image/svg+xml,${encodeURIComponent(await (await fetch(iconUrl(id))).text())}`] as const)),
  )
  download(new Blob([toSvg(buildScene(sync.doc), (id) => data.get(id))], { type: 'image/svg+xml' }), 'svg')
}
