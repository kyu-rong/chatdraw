import './style.css'
import { buildScene, sampleDoc, standIn, templateOf, templates, themeOf, themes, toSvg, type Command, type Doc, type Node } from '@any-draw/core'
import { room } from './canvas/renderer.ts'
import { View } from './canvas/view.ts'
import { setupChat } from './chat/chat.ts'
import type { Named } from './chat/mentions.ts'
import { Editor } from './editor/editor.ts'
import { $ } from './shared/dom.ts'
import { glyph } from './shared/glyphs.ts'
import { lang, setupLanguage, t, titleOf } from './shared/i18n.ts'
import { SyncClient } from './shared/sync.ts'
import { setupBundle } from './ui/bundle.ts'
import { setupClipboard } from './ui/clipboard.ts'
import { setupCommand } from './ui/command.ts'
import { setupContext } from './ui/context.ts'
import { savePng, saveSvg } from './ui/export.ts'
import { setupFind } from './ui/find.ts'
import { showHelp } from './ui/help.ts'
import { showHint } from './ui/hint.ts'
import { setupHistory } from './ui/history.ts'
import { setupIcons } from './ui/icons.ts'
import { setupLabel } from './ui/label.ts'
import { setupLink } from './ui/link.ts'
import { setupPanel } from './ui/panel.ts'
import { bindShortcuts, keyOf, type Action } from './ui/shortcuts.ts'

/** 탭마다 다른 참여자로 본다. 새로고침해도 자기 작업을 취소할 수 있도록 탭 안에서는 유지한다. */
const userId = sessionStorage.getItem('user') ?? crypto.randomUUID()
sessionStorage.setItem('user', userId)

const overlay = $<HTMLCanvasElement>('#overlay')
const status = $('#status')
const title = $<HTMLInputElement>('#title')

let editor: Editor | undefined
/** 진행 기록에서 누른 것을 고르고 보이는 곳으로 옮긴다. 그 뒤에 지워졌으면 아무것도 하지 않는다. */
const goTo = (...ids: string[]) => {
  const shown = new Set(ids.map((id) => standIn(sync.doc, id)))
  const shape = view.scene.shapes.find((s) => shown.has(s.id))
  if (!shape) return
  edit.select(...ids)
  edit.flash(...ids)
  view.reveal(shape.bounds)
}
/** 채팅의 글에서 가리킬 수 있는 이름. 같은 이름은 하나로 모은다. */
function names() {
  const found = new Map<string, Named>()
  if (!editor) return found
  for (const { id, label, icon } of [...Object.values(sync.doc.nodes), ...Object.values(sync.doc.groups)]) {
    const name = label.trim()
    const same = found.get(name)
    if (same) same.ids.push(id)
    else if (name) found.set(name, { ids: [id], label: name, icon })
  }
  return found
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
  unselect: () => edit.select(),
  ideas,
  icon: (id) => `/icons/${room}/${encodeURIComponent(id)}`,
  leave: () => overlay.focus(),
  find: goTo,
  names,
})
const view = new View($('#base'), overlay, (ctx) => editor?.paint(ctx) ?? false)
const sync = new SyncClient(room, userId, {
  doc(change) {
    const wasEmpty = !view.hasScene || view.scene.shapes.length === 0
    editor!.refresh(change)
    label.redraw()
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
const panel = setupPanel(edit, view, sync)
$('#menu-open').innerHTML = glyph('menu')

$('#connect').textContent = `claude mcp add --transport http any-draw ${location.origin}/mcp`

for (const theme of Object.values(themes)) {
  const button = document.createElement('button')
  button.dataset['theme'] = theme.id
  const { color, font, stroke } = theme
  const sample = document.createElement('i')
  sample.textContent = '가A'
  sample.style.cssText = `background:${color.surface};color:${color.ink};border:${Math.max(1, stroke.width)}px solid ${color.accent};border-radius:${stroke.radius / 2}px;font:${font.weight} ${13 * font.scale}px ${font.family}`
  const swatch = document.createElement('span')
  swatch.style.background = color.paper
  swatch.append(sample)
  button.append(swatch, document.createElement('small'))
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
const showGuide = () => ($('#empty').hidden = !sync.ready || edit.tool !== 'select' || !$('#label').hidden || Object.keys(sync.doc.nodes).length > 0)

const nameOf = (n: Node) => n.label || t().unnamed

/** 이름을 붙이지 않은 그림은 칸을 비워, 바로 이름을 쓸 수 있게 한다. */
const titled = (doc: Doc) => (titleOf(doc.meta.title) === t().untitled ? '' : doc.meta.title)

function renderChrome(doc: Doc) {
  const nodes = Object.values(doc.nodes)
  document.title = `${titleOf(doc.meta.title)} · any-draw`
  title.placeholder = t().untitled
  if (document.activeElement !== title) title.value = titled(doc)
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
    b.querySelector('small')!.textContent = themes[b.dataset['theme']!]!.title[lang()]
    b.setAttribute('aria-pressed', String(b.dataset['theme'] === doc.meta.theme))
  }
  // 카드 없이 그림 위에 바로 놓인 글자는 테마의 색을 따른다.
  const { color } = themeOf(doc.meta.theme)
  for (const key of ['paper', 'ink', 'muted'] as const) document.body.style.setProperty(`--on-${key}`, color[key])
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
  showHint(edit)
}

const label = setupLabel(edit, view, sync, () => (showGuide(), showHint(edit), panel.render()))
const paste = setupClipboard(edit, { remove: () => actions.remove(), drawText: label.drawText })

const reorder = (to: 'front' | 'back' | 'up' | 'down') => {
  const ids = edit.picked.nodes.map((n) => n.id)
  if (ids.length) edit.run({ type: 'reorder', ids, to })
}

const openHistory = setupHistory(userId)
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
  icon: setupIcons(edit, sync),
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
  paste: () => void navigator.clipboard?.readText().then(paste, () => {}),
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
  autoRoute: () => edit.run(...edit.picked.edges.map(({ id }): Command => ({ type: 'bend_edge', id, route: null, labelAt: null }))),
  copyLook: panel.copyLook,
  pasteLook: panel.pasteLook,
  back: () => reorder('back'),
  down: () => reorder('down'),
  up: () => reorder('up'),
  front: () => reorder('front'),
  link: setupLink(edit),
  find: setupFind(edit, view, sync),
  png: () => savePng(sync.doc),
  svg: () => void saveSvg(sync.doc),
  clear: () => Object.keys(sync.doc.nodes).length && edit.run({ type: 'clear' } as Command),
  help: showHelp,
  chat: () => chat.toggle(),
  command: setupCommand(
    edit,
    sync,
    () => actions,
    (text) => chat.ask(text),
  ),
  newDiagram: () => location.assign('/new'),
  home: () => location.assign('/'),
  history: () => void openHistory(),
  effort: () => chat.pickEffort(),
  /** 가장 나중에 연 것부터 하나씩 물러난다. */
  cancel() {
    if (panel.close()) return
    if (!edit.doing && edit.tool === 'select' && !edit.selection.size && !$('#chat').hidden) chat.toggle(false)
    else edit.escape()
  },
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
    if (!(e.target as HTMLElement).closest('button, summary')) return
    e.preventDefault()
    label.close(true)
    if (document.activeElement !== title) return
    title.blur()
    overlay.focus()
  })
}

setupContext(edit, sync, label.close)
edit.onIcon = actions.icon
edit.onBundle = setupBundle(edit, view, sync, nameOf)
view.onCamera = () => {
  $('#zoom').textContent = `${Math.round(view.camera.zoom * 100)}%`
  label.place()
  panel.place()
}
view.onCamera()

const showManual = () => ($('#empty-manual').textContent = t().emptyManual(keyOf('rect')))
setupLanguage($('#language'), () => (showManual(), chat.translate(), renderChrome(sync.doc), showHint(edit)))
showManual()
chat.translate()
renderChrome(sync.doc)
showHint(edit)

title.onchange = () => {
  const text = title.value.trim()
  if (text) edit.run({ type: 'set_meta', title: text })
  else title.value = titled(sync.doc)
}
title.onkeydown = (e) => {
  if (e.key !== 'Enter' || e.isComposing) return
  e.preventDefault()
  title.blur()
}
