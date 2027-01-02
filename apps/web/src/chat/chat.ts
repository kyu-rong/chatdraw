import { MAX_IMAGES, efforts as levels, type AiStatus, type ChatItem, type ClientMessage, type DrawStep, type Effort, type Page, type ServerMessage } from '@chatdraw/core'
import { hosted, locked } from '../shared/access.ts'
import { $ } from '../shared/dom.ts'
import { glyph } from '../shared/glyphs.ts'
import { lang, t } from '../shared/i18n.ts'
import { keyOf } from '../ui/shortcuts.ts'
import { markdown } from './markdown.ts'
import { mentions, type Named } from './mentions.ts'
import { shrink } from './pictures.ts'
import { installPage, officialPage, problemOf } from './problem.ts'

const LOGOS: Record<string, string> = {
  'claude-code': 'logos:claude-icon',
  codex: 'logos:codex',
  anthropic: 'logos:anthropic-icon',
  openai: 'logos:openai-icon',
  google: 'logos:google-gemini-icon',
  xai: 'logos:grok-icon',
  openrouter: 'logos:openrouter-icon',
}

/** The ways to connect, easiest first */
const WAYS = ['app', 'login', 'key'] as const
type Way = (typeof WAYS)[number]

/** Explains a known error in the user's language, and shows any other as it came. */
const explain = (message: string, other: (reason: string) => string) => {
  const problem = problemOf(message)
  return problem ? t().problems[problem] : other(message)
}

/** A menu that opens right above a button. The browser handles opening, closing and Esc. */
function setupMenu(panel: HTMLElement, button: HTMLElement) {
  panel.addEventListener('toggle', (e) => {
    if ((e as ToggleEvent).newState !== 'open') return
    const at = button.getBoundingClientRect()
    Object.assign(panel.style, { left: `${Math.min(at.left, innerWidth - panel.offsetWidth - 20)}px`, bottom: `${innerHeight - at.top + 6}px` })
    ;(panel.querySelector<HTMLElement>('[aria-checked="true"]') ?? panel.querySelector('button'))?.focus()
  })
  panel.onkeydown = (e) => {
    const items = [...panel.querySelectorAll('button')]
    const at = items.indexOf(document.activeElement as HTMLButtonElement)
    const to = { ArrowDown: (at + 1) % items.length, ArrowUp: at < 1 ? items.length - 1 : at - 1, Home: 0, End: items.length - 1 }[e.key]
    if (to === undefined) return
    e.preventDefault()
    items[to]!.focus()
  }
}
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]>) => Object.assign(document.createElement(tag), props)
const choice = (label: string, checked: boolean, pick: () => void) => make('button', { role: 'menuitemradio', ariaChecked: String(checked), textContent: label, onclick: pick })

/** The logo for a product name, or null if there is none. Each name is asked for only once. */
const products = new Map<string, Promise<string | null>>()
const productIcon = (name: string) => {
  const known = products.get(name)
  if (known) return known
  const asked = fetch(`/api/icons?name=${encodeURIComponent(name)}`)
    .then(async (r) => (r.ok ? ((await r.json()) as string | null) : null))
    // Do not remember it as missing if the connection was lost.
    .catch(() => (products.delete(name), null))
  products.set(name, asked)
  return asked
}

/** The chat panel. The server holds the conversation, and this only shows it. */
export function setupChat(on: {
  send(message: ClientMessage): void
  selected(): string | undefined
  target(): string | undefined
  unselect(): void
  ideas(): { drawn: boolean; ideas: string[] }
  icon(id: string): string
  leave(): void
  /** Selects something in the diagram and brings it into view. */
  find(...ids: string[]): void
  /** Boxes and groups that text can refer to */
  names(): Map<string, Named>
  /** The AI finished a request that changed the diagram. */
  drawn(): void
}) {
  const log = $('#chat-log')
  const input = $<HTMLTextAreaElement>('#chat-input')
  const modelButton = $('#chat-model')
  const effortButton = $('#chat-effort')
  const models = $('#chat-models')
  const efforts = $('#chat-efforts')
  const keys = $<HTMLFormElement>('#chat-keys')
  const providers = $('#chat-providers')
  const connect = $('#chat-connect')
  const key = $<HTMLInputElement>('#chat-key')
  let items: ChatItem[] = []
  let busy = false
  let ai: AiStatus = { providers: [], models: [] }
  let editingKeys = false
  /** Pictures that go with the next message, as data URLs */
  let images: string[] = []
  /** Pictures still being made smaller */
  let adding = 0
  /** The connection screen is not shown before the connection state is known. */
  let checked = false
  /** When this page started watching the task */
  let since = 0
  /** The way to connect that is opened on the connection screen. One provider can offer several. */
  let opened: { way: Way; id: string } | undefined

  const model = () => ai.models.find((m) => m.id === localStorage.getItem('model')) ?? ai.models[0]
  /** If the model lacks the chosen level, uses the highest one below it. */
  const effort = () => {
    const want = levels.indexOf((localStorage.getItem('effort') ?? 'low') as Effort)
    return model()?.efforts.findLast((e) => levels.indexOf(e) <= want) ?? 'low'
  }
  const image = (icon: string) => make('img', { src: on.icon(icon), alt: '' })
  const logo = (id: string) => image(LOGOS[id] ?? '')

  let names = new Map<string, Named>()
  /** Shows names from the diagram as clickable chips, and adds logos to product names. */
  const write = (source: string) =>
    mentions(source, names).map((piece) => {
      if ('text' in piece) return piece.text
      const box = make('span', { className: 'mention' })
      if ('product' in piece) {
        box.append(piece.product)
        // General icons would also match ordinary English words in a sentence, so only product logos are used.
        void productIcon(piece.product).then((icon) => icon && !icon.startsWith('lucide:') && box.prepend(image(icon)))
        return box
      }
      const { ids, label, icon } = piece.named
      const block = make('button', { title: t().showOnCanvas, onclick: () => on.find(...ids) })
      if (icon) block.append(image(icon))
      block.append(label)
      box.append(block, piece.tail)
      return box
    })
  /** Adds the box's icon to a line of the progress list. */
  const dress = (box: Element) => {
    const icons = new Map([...names.values()].flatMap(({ ids, icon }) => ids.map((id) => [id, icon])))
    for (const button of box.querySelectorAll<HTMLElement>('li button')) {
      const icon = icons.get(button.dataset['id']!)
      const old = button.querySelector('img')
      if (!icon) old?.remove()
      else if (!old) button.querySelector('span')!.after(image(icon))
      else if (old.getAttribute('src') !== on.icon(icon)) old.src = on.icon(icon)
    }
  }

  /** The gateway Codex is set up to use instead of a ChatGPT account */
  const gateway = () => {
    const via = ai.providers.find((p) => p.id === 'codex')?.via
    return via === 'ChatGPT' ? undefined : via
  }
  const text = (item: ChatItem) => {
    if (item.role === 'tool') return item.steps?.length && item.state === 'done' ? t().drew(item.steps.length) : t().tool(item.name, item.state) + (item.detail ? `: ${item.detail}` : '')
    if (item.role === 'error')
      return { key: t().aiNeedsKey, limit: t().aiLimit, provider: gateway() && problemOf(item.text ?? '') === 'codex' ? t().gatewayRefused(gateway()!) : explain(item.text ?? '', t().aiFailed) }[
        item.code
      ]
    return item.text
  }
  const officialLink = (href: string) => make('a', { className: 'secondary', href, target: '_blank', rel: 'noopener noreferrer', textContent: t().officialPage })
  const pageLink = ({ url, title }: Page) => make('a', { href: url, target: '_blank', rel: 'noopener noreferrer', textContent: title, title: url })
  const line = (item: ChatItem) => {
    if (item.role === 'tool' && (item.steps || item.pages)) {
      const box = make('details', { className: 'tool', open: item.state === 'running' })
      box.dataset['state'] = item.state
      box.append(make('summary', { textContent: text(item) }), make('ol', {}))
      fillList(box, item)
      return box
    }
    const box = make('div', { className: item.role })
    if (item.role === 'tool') box.dataset['state'] = item.state
    if (item.role === 'user') box.append(...(item.images ?? []).map((src) => make('img', { className: 'picture', src, alt: t().picture })), ...write(item.text))
    else if (item.role !== 'assistant') box.textContent = text(item)
    if (item.role === 'question') {
      const answer = (label: string, note?: string) => {
        const button = make('button', { onclick: () => (send(label), input.focus()) })
        button.append(make('b', { textContent: label }), ...(note ? [make('small', { textContent: note })] : []))
        return button
      }
      const answers = make('div', { role: 'group', ariaLabel: item.text })
      answers.append(...item.options.map(({ label, note }) => answer(label, note)), answer(t().youDecide))
      box.append(answers)
    }
    if (item.role === 'error') {
      const reason = item.text ?? ''
      const problem = problemOf(reason)
      const connecting = item.code === 'key' || problem === 'key' || problem === 'plan' || problem === 'forbidden'
      const [label, action] = connecting
        ? [t().connectAi, () => editConnections(true)]
        : reason.includes('subscription_sharing_usage_limit')
          ? [t().manageUsage, () => void open('https://chatgpt.com/settings/usage', '_blank', 'noopener')]
          : [t().retry, () => send(asked().text, asked().images, true)]
      const buttons = make('div', {})
      box.append(buttons)
      buttons.append(make('button', { textContent: label, onclick: action }))
      if (problem === 'codex') buttons.append(make('button', { textContent: t().otherAi, onclick: () => modelButton.click() }))
      const page = item.code === 'provider' && officialPage(item.from, problem, lang())
      if (page) buttons.append(officialLink(page))
      if (problem) {
        const original = make('details', {})
        original.append(make('summary', { textContent: t().originalError }), make('code', { textContent: reason }))
        box.append(original)
      }
    }
    if (item.role === 'assistant') {
      const copy = make('button', { className: 'copy', innerHTML: glyph('copy'), title: t().copyAnswer, ariaLabel: t().copyAnswer })
      copy.onclick = async () => {
        await navigator.clipboard.writeText(item.text)
        copy.innerHTML = glyph('done')
        setTimeout(() => (copy.innerHTML = glyph('copy')), 1500)
      }
      box.append(markdown(item.text, write))
      if (item.sources) {
        const sources = make('p', { className: 'sources' })
        sources.append(t().sources, ...item.sources.map(pageLink))
        box.append(sources)
      }
      box.append(copy)
    }
    return box
  }
  /** Keeps the lines already there and only adds new ones, so that a line does not vanish as it is being clicked. */
  const addSteps = (box: Element, steps: DrawStep[]) => {
    const list = box.querySelector('ol')!
    for (const step of steps.slice(list.children.length)) {
      const button = document.createElement('button')
      button.append(Object.assign(document.createElement('span'), { textContent: t().step[step.type] }), ` ${step.text}`)
      button.dataset['id'] = step.id
      button.onclick = () => on.find(step.id)
      const li = document.createElement('li')
      li.append(button)
      list.append(li)
    }
    dress(box)
  }
  const fillList = (box: Element, { steps, pages }: Extract<ChatItem, { role: 'tool' }>) => {
    if (steps) return addSteps(box, steps)
    const items = (pages ?? []).map((page) => {
      const li = make('li', {})
      li.append(pageLink(page))
      return li
    })
    box.querySelector('ol')!.replaceChildren(...items)
  }
  const row = (item: ChatItem, index: number) => {
    const old = log.children[index]
    if (old instanceof HTMLDetailsElement && item.role === 'tool' && (item.steps || item.pages)) {
      const head = old.querySelector('summary')!
      if (head.textContent !== text(item)) head.textContent = text(item)
      // Folds when the drawing is done, so that the reply is visible right away.
      if (old.dataset['state'] === 'running' && item.state !== 'running') old.open = false
      old.dataset['state'] = item.state
      fillList(old, item)
    } else if (old) old.replaceWith(line(item))
    else log.append(line(item))
  }
  const asked = () => items.findLast((item) => item.role === 'user') ?? { text: '', images: [] }
  const wait = () => ($('#chat-wait').textContent = t().working(Math.floor((Date.now() - since) / 1000)))
  setInterval(() => busy && wait(), 1000)
  const atEnd = () => log.scrollHeight - log.scrollTop - log.clientHeight < 40
  const showDown = () => ($('#chat-down').hidden = log.hidden || atEnd())
  /** When names or icons in the diagram change, updates the chips in earlier messages too. */
  const relink = () => {
    const next = on.names()
    if (JSON.stringify([...next]) === JSON.stringify([...names])) return
    const before = names
    names = next
    items.forEach((item, i) => {
      const old = log.children[i]
      if (!old) return
      if (item.role === 'tool') dress(old)
      else if (item.role !== 'error' && JSON.stringify(mentions(item.text, before)) !== JSON.stringify(mentions(item.text, names))) old.replaceWith(line(item))
    })
  }
  /** The parts that depend on the selection and the contents of the diagram */
  const guide = () => {
    relink()
    const target = on.target()
    $('#chat-target').hidden = !target
    if (target) $('#chat-target span').textContent = t().about(target)
    // On the hosted server everyone asks in their own AI app, and what they asked is collected here.
    const { drawn, ideas } = hosted ? { drawn: false, ideas: [] } : on.ideas()
    input.placeholder = items.at(-1)?.role === 'question' ? t().answerPlaceholder : t().chatPlaceholder
    const start = $('#chat-start')
    start.hidden = items.length > 0 || !keys.hidden
    const key = ideas.join('\n')
    if (start.dataset['ideas'] === key) return
    start.dataset['ideas'] = key
    $('#chat-hello').textContent = hosted ? t().asksHere : t().hello(drawn)
    $('#chat-ideas').replaceChildren(...ideas.map((idea) => make('button', { textContent: idea, onclick: () => send(idea) })))
  }
  const controls = () => {
    const connected = ai.models.length > 0
    keys.hidden = hosted || ((connected || !checked) && !editingKeys)
    $('#chat-form').hidden = hosted || !keys.hidden
    const shown = !log.hidden
    log.hidden = !keys.hidden || !items.length
    // The scroll position is lost while hidden.
    if (!shown) log.scrollTop = log.scrollHeight
    $('#chat-wait').hidden = !busy || !keys.hidden
    $<HTMLButtonElement>('#chat-send').hidden = busy
    $<HTMLButtonElement>('#chat-send').disabled = adding > 0 || (!input.value.trim() && !images.length)
    $<HTMLButtonElement>('#chat-stop').hidden = !busy
    $<HTMLButtonElement>('#chat-new').disabled = !items.length
    const { name = '', login = '', app = '', connected: by } = ai.providers.find((p) => p.id === opened?.id) ?? {}
    const way = opened?.way
    const linked = way !== undefined && by === way
    connect.hidden = !way
    $('#chat-way').textContent = way === 'app' ? (linked ? t().wayApp(name) : t().wayAppMissing(name, app)) : linked ? '' : way === 'login' ? t().wayLogin(login) : t().wayKey
    if (way === 'app' && !linked) {
      if (navigator.userAgent.includes('Windows')) $('#chat-way').append(' ', t().wayAppWindows(name))
      const page = installPage(opened!.id, lang())
      if (page) $('#chat-way').append(' ', make('a', { href: page, target: '_blank', rel: 'noopener noreferrer', textContent: t().officialPage }))
    }
    $('#chat-login').hidden = way !== 'login' || linked
    $('#chat-login').textContent = t().continueWith(login)
    $('#chat-recheck').hidden = way !== 'app'
    key.hidden = $('#chat-key-save').hidden = way !== 'key'
    $('#chat-disconnect').hidden = !linked || way === 'app'
    $('#chat-plan').hidden = !keys.hidden || model()?.provider !== 'openai' || ai.providers.find((p) => p.id === 'openai')?.connected !== 'login'
    $('#chat-keys-close').hidden = !connected
    guide()
    showDown()
  }
  function showChoices() {
    const now = model()
    if (!now) return
    modelButton.replaceChildren(logo(now.provider), make('span', { textContent: now.name }))
    modelButton.ariaLabel = `${t().model}: ${now.name}`
    effortButton.hidden = !now.efforts.length
    effortButton.replaceChildren(t().efforts[effort()])
    effortButton.insertAdjacentHTML('beforeend', glyph('chevron'))
    effortButton.title = effortButton.ariaLabel = `${t().effort}: ${t().efforts[effort()]}`
    const pick = (key: 'model' | 'effort', value: string, menu: HTMLElement) => () => {
      localStorage.setItem(key, value)
      menu.hidePopover()
      showChoices()
      controls()
      input.focus()
    }
    models.replaceChildren(
      ...ai.providers.flatMap((p) => {
        const own = ai.models
          .filter((m) => m.provider === p.id)
          .map((m) => {
            const item = choice(m.name, m === now, pick('model', m.id, models))
            item.prepend(logo(p.id))
            return item
          })
        return own.length ? [make('h2', { textContent: p.name }), ...own] : []
      }),
      make('hr', {}),
      make('button', { role: 'menuitem', textContent: t().keySettings, onclick: () => (models.hidePopover(), editConnections(true)) }),
    )
    const title = make('h2', { textContent: t().effort })
    title.append(make('kbd', { textContent: keyOf('effort') }))
    efforts.replaceChildren(title, ...now.efforts.map((e) => choice(t().efforts[e], e === effort(), pick('effort', e, efforts))), make('p', { textContent: t().effortNote }))
  }
  /** The providers, grouped by how to connect. The details open right below the one clicked. */
  function listProviders() {
    const focused = [...providers.querySelectorAll('button[aria-expanded]')].indexOf(document.activeElement!)
    keys.append(connect) // Keeps it in the page while the list is replaced.
    providers.replaceChildren(
      ...WAYS.flatMap((way) => [
        make('h3', { textContent: t().ways[way] }),
        ...ai.providers
          .filter((p) => (way === 'key' ? !p.app : p[way]))
          .flatMap((p) => {
            const open = opened?.way === way && opened.id === p.id
            const button = make('button', { type: 'button', ariaExpanded: String(open) })
            const linked = p.connected === way
            if (linked) button.dataset['on'] = p.refused ? 'refused' : ''
            const state = !linked ? t().notConnected : p.refused ? (p.id === 'codex' && gateway() ? t().refusedBy(gateway()!) : t().signInAgain) : p.via ? t().using(p.via) : t().connectedBy[way]
            button.append(logo(p.id), (way === 'login' && p.login) || p.name, make('small', { textContent: state }))
            button.onclick = () => {
              opened = open ? undefined : { way, id: p.id }
              key.value = ''
              say('')
              listProviders()
            }
            return open ? [button, connect] : [button]
          }),
      ]),
    )
    if (focused >= 0) providers.querySelectorAll<HTMLElement>('button[aria-expanded]')[focused]?.focus()
    showChoices()
    controls()
  }
  const editConnections = (open: boolean) => {
    editingKeys = open
    opened = undefined
    listProviders()
    if (open) providers.querySelector('button')?.focus()
    else input.focus()
  }

  function showAi(next: AiStatus) {
    ai = next
    listProviders()
  }
  const status = $('#chat-key-status')
  const link = $<HTMLAnchorElement>('#chat-login-link')
  const say = (message: string, failed = false) => {
    status.textContent = message
    status.classList.toggle('failed', failed)
    link.hidden = true
  }
  /** Only the login started last is reported on screen. */
  let latest: object | undefined
  async function signIn() {
    const mine = (latest = {})
    const path = `/api/ai/login/${opened?.id}`
    try {
      say('')
      const started = await fetch(path, { method: 'POST' })
      if (!started.ok) throw new Error(await started.text())
      const { url } = (await started.json()) as { url: string }
      window.open(url, '_blank', 'noopener')
      say(t().loginWaiting)
      // Lets the user open it themselves if the browser blocked the new tab.
      link.href = url
      link.hidden = false
      const finished = await fetch(path)
      if (!finished.ok) throw new Error(await finished.text())
      showAi((await finished.json()) as AiStatus)
      if (mine !== latest) return
      say('')
      editingKeys = false
      controls()
    } catch (error) {
      if (mine !== latest) return
      const { message } = error as Error
      say(explain(message, t().loginFailed), true)
      const page = officialPage(path.split('/').at(-1), problemOf(message), lang())
      if (page) status.append(' ', make('a', { href: page, target: '_blank', rel: 'noopener noreferrer', textContent: t().officialPage }))
    }
  }
  async function request(method: 'GET' | 'PUT' | 'DELETE', path: string, body?: object) {
    say('')
    const response = await fetch(path, { method, body: body && JSON.stringify(body) }).catch(() => undefined)
    checked = true
    controls()
    if (!response?.ok) return say(t().keyFailed, true)
    showAi((await response.json()) as AiStatus)
    return true
  }

  setupMenu(models, modelButton)
  setupMenu(efforts, effortButton)
  $('#chat-login').onclick = () => void signIn()
  $('#chat-recheck').onclick = () => void request('GET', '/api/ai')
  keys.onsubmit = async (e) => {
    e.preventDefault()
    if (!(await request('PUT', `/api/ai/keys/${opened?.id}`, { key: key.value.trim() }))) return
    key.value = ''
    editingKeys = false
    controls()
    input.focus()
  }
  $('#chat-disconnect').onclick = () => void request('DELETE', `/api/ai/keys/${opened?.id}`)
  $('#chat-keys-close').onclick = () => editConnections(false)
  $('#chat-new').onclick = () => (on.send({ type: 'chat_reset' }), input.focus())
  $('#chat-stop').onclick = () => (on.send({ type: 'chat_stop' }), input.focus())
  function showPictures() {
    $('#chat-pictures').replaceChildren(
      ...images.map((src, i) => {
        const remove = make('button', { type: 'button', innerHTML: glyph('close'), title: t().removePicture, ariaLabel: t().removePicture })
        remove.onclick = () => (images.splice(i, 1), showPictures(), input.focus())
        const li = make('li', {})
        li.append(make('img', { src, alt: t().picture }), remove)
        return li
      }),
    )
    note('')
    controls()
  }
  const note = (message: string) => ($('#chat-picture-note').textContent = message)
  async function attach(files: File[]) {
    if (hosted) return
    toggle(true)
    adding++
    controls()
    const made = await Promise.allSettled(files.slice(0, MAX_IMAGES).map(shrink))
    adding--
    const added = [...images, ...made.flatMap((m) => (m.status === 'fulfilled' ? [m.value] : []))]
    images = added.slice(0, MAX_IMAGES)
    showPictures()
    if (made.some((m) => m.status === 'rejected')) note(t().pictureFailed)
    else if (added.length > MAX_IMAGES || files.length > MAX_IMAGES) note(t().pictureLimit(MAX_IMAGES))
  }
  function send(message: string, pictures: string[] = [], retry = false) {
    const now = model()
    if (!message || busy || !now) return
    on.send({ type: 'chat', text: message, model: now.id, effort: effort(), selected: on.selected(), images: pictures, retry })
    return true
  }
  const submit = () => {
    if (adding || !send(input.value.trim() || (images.length ? t().drawPicture : ''), images)) return
    input.value = ''
    images = []
    showPictures()
  }
  for (const button of document.querySelectorAll<HTMLElement>('#chat [data-glyph]')) button.innerHTML = glyph(button.dataset['glyph']!)
  $('#chat-close').onclick = () => toggle(false)
  // One Esc closes it wherever the focus is. Unsent text is kept. If the model list is open, that closes first.
  $('#chat').addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || e.isComposing || $('#chat').querySelector(':popover-open')) return
      e.stopPropagation()
      toggle(false)
    },
    true,
  )
  const picker = $<HTMLInputElement>('#chat-picker')
  $('#chat-attach').onclick = () => picker.click()
  picker.onchange = () => {
    void attach([...picker.files!])
    picker.value = '' // So that the same file can be picked again.
  }
  // A picture pasted or dropped anywhere on the page goes to the chat. Office apps copy text along with a picture of it, and then the text is meant.
  document.addEventListener('paste', (e) => {
    const files = [...(e.clipboardData?.files ?? [])].filter((file) => file.type.startsWith('image/'))
    if (!files.length || e.clipboardData!.getData('text/plain')) return
    e.preventDefault()
    void attach(files)
  })
  const drop = (over: boolean) => document.body.classList.toggle('dropping', over && !hosted)
  document.addEventListener('dragover', (e) => {
    if (!e.dataTransfer?.types.includes('Files')) return
    e.preventDefault() // Otherwise the browser leaves the page to open the file.
    drop(true)
  })
  document.addEventListener('dragleave', (e) => e.relatedTarget || drop(false))
  document.addEventListener('drop', (e) => {
    drop(false)
    if (!e.dataTransfer?.files.length) return
    e.preventDefault()
    void attach([...e.dataTransfer.files])
  })
  $('#chat-untarget').onclick = () => (on.unselect(), input.focus())
  $('#chat-down').onclick = () => (log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' }), input.focus())
  log.onscroll = showDown
  input.oninput = controls
  $('#chat-form').onsubmit = (e) => (e.preventDefault(), submit())
  input.onkeydown = (e) => {
    // The shortcut for the thinking level also works while typing.
    if (e.code !== 'Period' || !e.shiftKey) e.stopPropagation()
    if (e.isComposing) return
    // Pressing the up arrow in an empty input brings back the last message to edit and send again.
    if (e.key === 'ArrowUp' && !input.value) {
      e.preventDefault()
      input.value = asked().text
      images = [...(asked().images ?? [])]
      showPictures()
    }
    if (e.key !== 'Enter' || e.shiftKey) return
    e.preventDefault()
    submit()
  }

  const show = (open: boolean) => {
    document.body.classList.toggle('chat', open)
    $('#chat').hidden = !open
    $('[data-action="chat"]').setAttribute('aria-pressed', String(open))
  }
  const toggle = (open = Boolean($('#chat').hidden)) => {
    localStorage.setItem('chat', open ? 'open' : 'closed')
    show(open)
    if (open && hosted) log.focus()
    else if (open) (keys.hidden ? input : providers.querySelector('button'))?.focus()
    else on.leave()
  }
  // Where there is room, everyone sees right away what was asked.
  show(!locked && (localStorage.getItem('chat') ?? (hosted && innerWidth > 900 ? 'open' : '')) === 'open')
  $('#chat-new').hidden = hosted
  if (!hosted) void request('GET', '/api/ai')

  return {
    get busy() {
      return busy
    },
    receive(message: Extract<ServerMessage, { type: 'chat' }>) {
      // A message the user just sent is shown right away, even if they were scrolled up.
      const follow = atEnd() || message.items.some((item) => item.role === 'user')
      if (message.busy && !busy) since = Date.now()
      items = [...items.slice(0, message.from), ...message.items]
      const ended = busy && !message.busy
      busy = message.busy
      while (log.children.length > items.length) log.lastChild!.remove()
      message.items.forEach((item, i) => row(item, message.from + i))
      log.ariaBusy = String(busy)
      wait()
      controls()
      // Only a request shows whether Codex's key works.
      if (ended && model()?.provider === 'codex') void request('GET', '/api/ai').then(() => log.lastElementChild && row(items.at(-1)!, items.length - 1))
      if (ended && items.slice(items.findLastIndex((i) => i.role === 'user')).some((i) => i.role === 'tool' && i.name === 'edit_diagram' && i.state === 'done')) on.drawn()
      if (follow) log.scrollTop = log.scrollHeight
      showDown()
    },
    guide,
    translate() {
      log.replaceChildren(...items.map(line))
      delete $('#chat-start').dataset['ideas']
      listProviders()
    },
    pickEffort() {
      if ($('#chat').hidden) toggle(true)
      if (keys.hidden && !effortButton.hidden) efforts.showPopover()
    },
    toggle,
    /** Sends a message from elsewhere. If it cannot be sent now, it is left in the input. */
    ask(message: string) {
      toggle(true)
      if (!send(message)) input.value = message
      controls()
    },
  }
}
