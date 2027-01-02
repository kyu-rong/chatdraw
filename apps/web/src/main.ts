import './style.css'
import { buildScene, isBlank, partsOf, sampleDoc, standIn, templateOf, templates, themeOf, themes, toSvg, type Command, type Doc, type Node } from '@chatdraw/core'
import { room } from './canvas/renderer.ts'
import { View } from './canvas/view.ts'
import { setupChat } from './chat/chat.ts'
import type { Named } from './chat/mentions.ts'
import { Editor } from './editor/editor.ts'
import { unitsOf } from './editor/targets.ts'
import { hosted, locked } from './shared/access.ts'
import { $ } from './shared/dom.ts'
import { glyph } from './shared/glyphs.ts'
import { lang, setupLanguage, t, titleOf } from './shared/i18n.ts'
import { SyncClient } from './shared/sync.ts'
import { setupAdd } from './ui/add.ts'
import { setupBundle } from './ui/bundle.ts'
import { setupClipboard } from './ui/clipboard.ts'
import { setupCommand } from './ui/command.ts'
import { setupContext } from './ui/context.ts'
import { savePng, saveSvg } from './ui/export.ts'
import { setupFigures } from './ui/figures.ts'
import { setupFind } from './ui/find.ts'
import { showHelp } from './ui/help.ts'
import { showHint } from './ui/hint.ts'
import { setupHistory } from './ui/history.ts'
import { setupIcons } from './ui/icons.ts'
import { setupLabel } from './ui/label.ts'
import { setupLink } from './ui/link.ts'
import { setupPanel } from './ui/panel.ts'
import { setupPeople } from './ui/people.ts'
import { openShare } from './ui/share.ts'
import { bindShortcuts, keyOf, type Action } from './ui/shortcuts.ts'
import { setupStar } from './ui/star.ts'
import { setupTools } from './ui/tools.ts'
import { setupWorking } from './ui/working.ts'

/** Each tab counts as a different participant. It is kept within the tab, so that the user can still undo their work after a reload. */
const userId = sessionStorage.getItem('user') ?? crypto.randomUUID()
sessionStorage.setItem('user', userId)

const overlay = $<HTMLCanvasElement>('#overlay')
const status = $('#status')
const title = $<HTMLInputElement>('#title')

let editor: Editor | undefined
/** Selects what was clicked in the progress list and brings it into view. If it has been removed since, nothing happens. */
const goTo = (...ids: string[]) => {
  const shown = new Set(ids.map((id) => standIn(sync.doc, id)))
  const shape = view.scene.shapes.find((s) => shown.has(s.id))
  if (!shape) return
  edit.select(...ids)
  edit.flash(...ids)
  view.reveal(shape.bounds)
}
/** Names that chat text can refer to. Equal names are merged into one. */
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
/** Names of the selection on the canvas, sent along to the AI */
function target() {
  const id = editor?.selected
  if (!id) return
  const { nodes, edges, groups } = sync.doc
  const edge = edges[id]
  if (edge) return `${endName(edge.from)} → ${endName(edge.to)}`
  return nodes[id] || groups[id] ? endName(id) : undefined
}
/** Suggestions to send with one click in an empty conversation */
function ideas() {
  if (!editor) return { drawn: false, ideas: [] }
  const { nodes, meta } = sync.doc
  if (Object.keys(nodes).length) return { drawn: true, ideas: t().changes }
  const usable = meta.chosen ? [templateOf(meta.template)] : Object.values(templates)
  return { drawn: false, ideas: usable.map((template) => template.example[lang()]) }
}
const icon = (id: string) => `/icons/${room}/${encodeURIComponent(id)}`
let opened = false
/** The place of the drawing in progress is known and on screen, so the view stays still until it is complete. */
let framed = false
// Places the panel before measuring the canvas.
const chat = setupChat({
  send(message) {
    if (message.type === 'chat') view.steered = false
    sync.send(message)
  },
  selected: () => editor?.selected,
  target,
  unselect: () => edit.select(),
  ideas,
  icon,
  leave: () => overlay.focus(),
  find: goTo,
  names,
  drawn: setupStar(),
})
const working = setupWorking()
const view = new View($('#base'), overlay, (ctx) => editor?.paint(ctx) ?? false)
const sync = new SyncClient(room, userId, {
  doc(change) {
    const wasEmpty = !view.hasScene || view.scene.shapes.length === 0
    editor!.refresh(change)
    label.redraw()
    renderChrome(sync.doc)
    const touched = new Set(change?.actor.kind === 'agent' ? change.patches.flatMap((p) => ('id' in p ? [p.id] : [])) : [])
    // What is inside a folded group shows as the card of the group.
    const seen = new Set(touched)
    for (const id of touched) for (let g = sync.doc.nodes[id]?.group ?? sync.doc.groups[id]?.parent; g; g = sync.doc.groups[g]?.parent) seen.add(g)
    const offscreen = view.scene.shapes.some((s) => s.kind === 'node' && seen.has(s.id) && !view.contains(s.bounds))
    // When the AI folds groups the diagram gets smaller, so fit the view again.
    const folded = [...touched].some((id) => sync.doc.groups[id]?.folded)
    const drawing = (chat.busy || hosted) && opened
    if (!opened || (!framed && ((wasEmpty && touched.size) || ((offscreen || folded) && !(drawing && view.steered))))) view.fit()
    opened = true
    if (change?.actor.kind === 'agent') working.done()
  },
  drawing: working.start,
  cursor: (actor, at) => editor!.setCursor(actor.id, t().guest(actor.name), at),
  chat(message) {
    chat.receive(message)
    const last = message.items.findLast((item) => item.role === 'tool' && item.frame)
    const drawing = last?.role === 'tool' ? last : undefined
    const now = message.busy && (drawing ? drawing.state === 'running' : framed)
    if (now === framed) return
    framed = now
    if (view.steered) return
    if (now) view.fit(drawing!.frame)
    else if (!view.contains(view.scene.bounds)) view.fit()
  },
  status(text, unopened = false) {
    status.textContent = text
    status.classList.toggle('unopened', unopened)
  },
})
editor = new Editor(overlay, view, sync)
const edit = editor
const panel = setupPanel(edit, view, sync)
$('#menu-open').innerHTML = glyph('menu')
$('#theme-open').innerHTML = glyph('theme')

setupTools(icon)

for (const theme of Object.values(themes)) {
  const button = document.createElement('button')
  button.dataset['theme'] = theme.id
  const { color, font, stroke } = theme
  const sample = document.createElement('i')
  sample.style.cssText = `background:${color.surface};color:${color.ink};border:${Math.max(1, stroke.width)}px solid ${color.accent};border-radius:${stroke.radius / 2}px;font:${font.weight} ${13 * font.scale}px ${font.family}`
  const swatch = document.createElement('span')
  swatch.style.background = color.paper
  swatch.append(sample)
  button.append(swatch, document.createElement('small'))
  button.onclick = () => edit.run({ type: 'set_meta', theme: theme.id })
  $('#themes').append(button)
}

/** Once a structure is chosen, both the built-in AI and Claude Code follow it. */
for (const { id } of Object.values(templates)) {
  const button = document.createElement('button')
  button.dataset['structure'] = id
  // Line widths are fixed to the screen, so that lines do not vanish at a small size.
  const svg = toSvg(buildScene(sampleDoc(id)), () => undefined).replace(/(<svg[^>]*>)/, '$1<style>path{vector-effect:non-scaling-stroke}text{display:none}</style>')
  const image = new Image()
  image.alt = ''
  image.src = `data:image/svg+xml,${encodeURIComponent(svg)}`
  button.append(image, document.createElement('strong'), document.createElement('small'))
  button.onclick = () => {
    edit.run({ type: 'set_template', template: id }, { type: 'set_meta', lang: lang() })
    chat.toggle(true)
  }
  $('#structures').append(button)
}

/** Commands in the hints can be copied with a click. They are hidden while drawing so that they do not catch clicks. */
const showGuide = () => ($('#empty').hidden = !sync.ready || (edit.tool !== 'select' && !locked) || !$('#label').hidden || !isBlank(sync.doc))

const nameOf = (n: Node) => n.label || t().unnamed
/** The name of a shape or a group */
const endName = (id: string) => (sync.doc.nodes[id] ?? sync.doc.groups[id])?.label || t().unnamed

/** For an untitled diagram the field is left empty, so that a name can be typed right away. */
const titled = (doc: Doc) => (titleOf(doc.meta.title) === t().untitled ? '' : doc.meta.title)

function renderChrome(doc: Doc) {
  const nodes = Object.values(doc.nodes)
  document.title = `${titleOf(doc.meta.title)} · chatdraw`
  title.placeholder = t().untitled
  if (document.activeElement !== title) title.value = titled(doc)
  showGuide()
  for (const b of document.querySelectorAll<HTMLElement>('[data-structure]')) {
    const template = templates[b.dataset['structure']!]!
    b.querySelector('strong')!.textContent = template.title[lang()]
    b.querySelector('small')!.textContent = template.about[lang()]
    b.setAttribute('aria-pressed', String(Boolean(doc.meta.chosen) && doc.meta.template === template.id))
  }
  $('#ask').textContent = t().ask(hosted ? location.href : room, templateOf(doc.meta.chosen ? doc.meta.template : 'web-service').example[lang()])
  chat.guide()
  $('#summary').textContent =
    `${t().summary(nodes.length, nodes.map(nameOf).join(', '))} ` +
    Object.values(doc.edges)
      .map((e) => t().linkText(endName(e.from), endName(e.to), e.label))
      .join(', ')
  for (const b of document.querySelectorAll<HTMLElement>('[data-theme]')) {
    b.querySelector('i')!.textContent = { en: 'Aa', ko: '가A', zh: '文A' }[lang()]
    b.querySelector('small')!.textContent = themes[b.dataset['theme']!]!.title[lang()]
    b.setAttribute('aria-pressed', String(b.dataset['theme'] === doc.meta.theme))
  }
  // Text placed directly on the diagram without a card follows the colors of the theme.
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
const adding = setupAdd(edit, view, sync)
const openIcons = setupIcons(edit, sync, () => void openPeople())
const openPeople = setupPeople(edit, sync, () => openIcons())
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
  icon: () => (partsOf(sync.doc.nodes[edit.selected ?? '']?.icon) ? void openPeople() : openIcons()),
  add: adding.open,
  newArea: () => edit.setTool('area'),
  newTable: adding.table,
  newPerson: () => void openPeople(adding.add),
  newIcon: () => openIcons(adding.add),
  emphasis() {
    const { nodes, edges, groups } = sync.doc
    const ids = [...edit.selection].filter((id) => nodes[id] || edges[id] || groups[id])
    if (!ids.length) return
    const emphasis = !ids.every((id) => (nodes[id] ?? edges[id] ?? groups[id])!.emphasis)
    edit.run(...ids.map((id): Command => ({ type: nodes[id] ? 'update_node' : edges[id] ? 'update_edge' : 'update_group', id, emphasis })))
  },
  remove() {
    if (edit.selection.size) edit.run(...edit.removal(edit.selection))
  },
  /** Groups the selected shapes in a named boundary. Not available in structures that already have zones. */
  group() {
    const { parent, nodes, groups, apart } = unitsOf(sync.doc, edit.picked)
    if (!(nodes.length + groups.length) || templateOf(sync.doc.meta.template).zones.length) return
    const id = crypto.randomUUID()
    if (apart) edit.run({ type: 'add_group', id, label: t().groupName, around: nodes.map((n) => n.id) })
    else
      edit.run(
        { type: 'add_group', id, label: t().groupName, ...(parent && { parent }) },
        // Pins the positions first, so that grouping does not change the layout.
        ...nodes.map(({ id: node, x, y }): Command => ({ type: 'update_node', id: node, x, y, group: id })),
        ...groups.map((g): Command => ({ type: 'update_group', id: g.id, parent: id })),
      )
    edit.select(id)
    edit.onEdit(id)
  },
  ungroup() {
    const { nodes, groups } = edit.picked
    const ids = new Set([...groups.map((g) => g.id), ...nodes.flatMap((n) => n.group ?? [])])
    if (ids.size) edit.run(...[...ids].map((id): Command => ({ type: 'remove', id, contents: 'keep' })))
  },
  tidy() {
    // With figures selected, only those are tidied.
    const picked = edit.picked.groups.filter((g) => g.template)
    if (picked.length) return edit.run(...picked.map(({ id }): Command => ({ type: 'tidy', id })))
    if (!Object.keys(sync.doc.nodes).length) return
    edit.run({ type: 'tidy' })
    view.fit()
  },
  addFigure: setupFigures(edit, view),
  fold: () => edit.fold(),
  cut: () => document.execCommand('cut'),
  copy: () => document.execCommand('copy'),
  paste: () => void navigator.clipboard?.readText().then(paste, () => {}),
  zoomIn: () => view.zoomBy(1.25),
  zoomOut: () => view.zoomBy(1 / 1.25),
  zoomReset: () => view.zoomTo(1),
  selectAll: edit.selectAll,
  fit() {
    // From here on the view follows the AI again.
    if (hosted) view.steered = false
    view.fit()
  },
  fitPicked: () => edit.bounds && view.fit(edit.bounds),
  duplicate() {
    const clip = edit.copy()
    if (clip) edit.paste(clip, true)
  },
  reverse: () => edit.run(...edit.picked.edges.map(({ id, from, to }): Command => ({ type: 'update_edge', id, from: to, to: from }))),
  autoRoute: () => edit.run(...edit.picked.edges.map(({ id }): Command => ({ type: 'update_edge', id, route: null, sides: null, labelAt: null }))),
  copyLook: panel.copyLook,
  pasteLook: panel.pasteLook,
  back: () => reorder('back'),
  down: () => reorder('down'),
  up: () => reorder('up'),
  front: () => reorder('front'),
  link: setupLink(edit),
  find: setupFind(edit, view, sync),
  png: () => savePng(sync.doc),
  pngPicked() {
    panel.close()
    savePng(sync.doc, edit.selection)
  },
  svgPicked() {
    panel.close()
    void saveSvg(sync.doc, edit.selection)
  },
  svg: () => void saveSvg(sync.doc),
  clear: () => !isBlank(sync.doc) && edit.run({ type: 'clear' } as Command),
  help: showHelp,
  chat: () => chat.toggle(),
  command: setupCommand(
    edit,
    sync,
    () => actions,
    (text) => chat.ask(text),
  ),
  /** On the web it opens in a new tab, because the link is the only way back to this diagram. */
  newDiagram: () => (hosted ? $<HTMLFormElement>('#new').submit() : location.assign('/new')),
  home: () => location.assign('/'),
  history: () => void openHistory(),
  share: () => void openShare(),
  renew: () => $<HTMLDialogElement>('#renew').showModal(),
  effort: () => chat.pickEffort(),
  /** Closes one thing at a time, the most recently opened first. */
  cancel() {
    if (panel.close()) return
    if (!edit.doing && edit.tool === 'select' && !edit.selection.size && !$('#chat').hidden) chat.toggle(false)
    else edit.escape()
  },
  undo: sync.undo,
  redo: sync.redo,
}
$('#renew form').setAttribute('action', `${location.pathname.replace(/\/$/, '')}/renew`)
$('#locked').insertAdjacentHTML('afterbegin', glyph('locked'))
if (locked) {
  for (const button of document.querySelectorAll<HTMLButtonElement>('#theme-open, #add-open')) button.disabled = true
  title.readOnly = true
  const own = $<HTMLAnchorElement>('#make-own')
  own.href = `/?lang=${lang()}`
  own.hidden = false
  view.corner = own
  for (const name of ['claude', 'chatgpt', 'cursor', 'antigravity']) own.firstElementChild!.append(Object.assign(new Image(), { src: `/live/i/${name}.svg`, alt: '' }))
}
const menu = $('#menu')
menu.addEventListener('click', (e) => (e.target as HTMLElement).closest('[data-action]') && menu.hidePopover())
// On a Korean keyboard ? is on the same key, so nothing special is needed. Shortcuts rest while a dialog or menu is open.
bindShortcuts(actions, () => !document.querySelector('dialog[open], :popover-open'))
// A pinch arrives as a wheel event with Ctrl. Outside the canvas it would zoom the whole page, buttons and all.
addEventListener('wheel', (e) => e.ctrlKey && e.preventDefault(), { passive: false })
// Clicking a button leaves the focus on the canvas, so that arrow keys and shortcuts work right away.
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
edit.onBundle = setupBundle(edit, view, sync, endName)
view.onCamera = () => {
  $('#zoom').textContent = `${Math.round(view.camera.zoom * 100)}%`
  label.place()
  panel.place()
}
view.onCamera()

const showManual = () => ($('#empty-manual').textContent = t().emptyManual(keyOf('rect')))
setupLanguage(() => (showManual(), chat.translate(), renderChrome(sync.doc), showHint(edit)))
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
