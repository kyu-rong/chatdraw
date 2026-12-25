import { efforts as levels, type AiStatus, type ChatItem, type ClientMessage, type DrawStep, type Effort, type ServerMessage } from '@any-draw/core'
import { $ } from '../shared/dom.ts'
import { glyph } from '../shared/glyphs.ts'
import { t } from '../shared/i18n.ts'
import { keyOf } from '../ui/shortcuts.ts'
import { markdown } from './markdown.ts'
import { mentions, type Named } from './mentions.ts'

const LOGOS: Record<string, string> = {
  'claude-code': 'logos:claude-icon',
  anthropic: 'logos:anthropic-icon',
  openai: 'logos:openai-icon',
  google: 'logos:google-gemini-icon',
  openrouter: 'logos:openrouter-icon',
}

/** 버튼 바로 위에 열리는 선택 메뉴. 열고 닫기와 Esc는 브라우저가 맡는다. */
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

/** 제품 이름의 로고. 없으면 null이다. 같은 이름은 한 번만 물어본다. */
const products = new Map<string, Promise<string | null>>()
const productIcon = (name: string) => {
  const known = products.get(name)
  if (known) return known
  const asked = fetch(`/api/icons?name=${encodeURIComponent(name)}`)
    .then(async (r) => (r.ok ? ((await r.json()) as string | null) : null))
    // 끊겼을 때 못 찾은 것으로 기억하지 않는다.
    .catch(() => (products.delete(name), null))
  products.set(name, asked)
  return asked
}

/** 채팅 패널. 대화의 상태는 서버가 갖고, 여기서는 보여 주기만 한다. */
export function setupChat(on: {
  send(message: ClientMessage): void
  selected(): string | undefined
  target(): string | undefined
  unselect(): void
  ideas(): { drawn: boolean; ideas: string[] }
  icon(id: string): string
  leave(): void
  /** 그림에 있는 것을 고르고 보여 준다. */
  find(...ids: string[]): void
  /** 글에서 가리킬 수 있는 블록과 묶음 */
  names(): Map<string, Named>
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
  /** 연결 상태를 받기 전에는 연결 화면을 보여 주지 않는다. */
  let checked = false
  /** 이 화면이 작업을 보기 시작한 때 */
  let since = 0
  /** 연결 화면에서 펼친 제공사 */
  let opened = ''

  const model = () => ai.models.find((m) => m.id === localStorage.getItem('model')) ?? ai.models[0]
  /** 고른 단계가 이 모델에 없으면 그보다 낮은 단계 가운데 가장 높은 것을 쓴다. */
  const effort = () => {
    const want = levels.indexOf((localStorage.getItem('effort') ?? 'low') as Effort)
    return model()?.efforts.findLast((e) => levels.indexOf(e) <= want) ?? 'low'
  }
  const image = (icon: string) => make('img', { src: on.icon(icon), alt: '' })
  const logo = (id: string) => image(LOGOS[id] ?? '')

  let names = new Map<string, Named>()
  /** 그림에 있는 이름은 누를 수 있는 블록으로, 제품 이름은 로고를 붙여 보여 준다. */
  const write = (source: string) =>
    mentions(source, names).map((piece) => {
      if ('text' in piece) return piece.text
      const box = make('span', { className: 'mention' })
      if ('product' in piece) {
        box.append(piece.product)
        // 일반적인 그림은 문장 속 영어 낱말에도 붙으므로 제품 로고만 쓴다.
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
  /** 진행 기록의 줄에 그 블록의 아이콘을 붙인다. */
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

  const text = (item: ChatItem) => {
    if (item.role === 'tool') return item.steps?.length && item.state === 'done' ? t().drew(item.steps.length) : t().tool(item.name, item.state) + (item.detail ? `: ${item.detail}` : '')
    if (item.role === 'error') return { key: t().aiNeedsKey, rejected: t().aiRejected, limit: t().aiLimit, provider: t().aiFailed(item.text ?? '') }[item.code]
    return item.text
  }
  const line = (item: ChatItem) => {
    if (item.role === 'tool' && item.steps) {
      const box = make('details', { className: 'tool', open: item.state === 'running' })
      box.dataset['state'] = item.state
      box.append(make('summary', { textContent: text(item) }), make('ol', {}))
      addSteps(box, item.steps)
      return box
    }
    const box = make('div', { className: item.role })
    if (item.role === 'tool') box.dataset['state'] = item.state
    if (item.role === 'user') box.append(...write(item.text))
    else if (item.role !== 'assistant') box.textContent = text(item)
    if (item.role === 'error') {
      const connecting = item.code === 'key' || item.code === 'rejected'
      box.append(make('button', { textContent: connecting ? t().connectAi : t().retry, onclick: () => (connecting ? editConnections(true) : send(asked())) }))
    }
    if (item.role === 'assistant') {
      const copy = make('button', { className: 'copy', innerHTML: glyph('copy'), title: t().copyAnswer, ariaLabel: t().copyAnswer })
      copy.onclick = async () => {
        await navigator.clipboard.writeText(item.text)
        copy.innerHTML = glyph('done')
        setTimeout(() => (copy.innerHTML = glyph('copy')), 1500)
      }
      box.append(markdown(item.text, write), copy)
    }
    return box
  }
  /** 이미 적은 줄은 그대로 두고 새 줄만 더한다. 그래야 누르려던 줄이 사라지지 않는다. */
  const addSteps = (box: Element, steps: DrawStep[]) => {
    const list = box.querySelector('ol')!
    for (const step of steps.slice(list.children.length)) {
      const button = document.createElement('button')
      button.append(Object.assign(document.createElement('span'), { textContent: t().step[step.type] ?? step.type }), ` ${step.text}`)
      button.dataset['id'] = step.id
      button.onclick = () => on.find(step.id)
      const li = document.createElement('li')
      li.append(button)
      list.append(li)
    }
    dress(box)
  }
  const row = (item: ChatItem, index: number) => {
    const old = log.children[index]
    if (old instanceof HTMLDetailsElement && item.role === 'tool' && item.steps) {
      const head = old.querySelector('summary')!
      if (head.textContent !== text(item)) head.textContent = text(item)
      // 다 그리면 접어서 답이 바로 보이게 한다.
      if (old.dataset['state'] === 'running' && item.state !== 'running') old.open = false
      old.dataset['state'] = item.state
      addSteps(old, item.steps)
    } else if (old) old.replaceWith(line(item))
    else log.append(line(item))
  }
  const asked = () => items.flatMap((item) => (item.role === 'user' ? [item.text] : [])).at(-1) ?? ''
  const wait = () => ($('#chat-wait').textContent = t().working(Math.floor((Date.now() - since) / 1000)))
  setInterval(() => busy && wait(), 1000)
  const atEnd = () => log.scrollHeight - log.scrollTop - log.clientHeight < 40
  const showDown = () => ($('#chat-down').hidden = log.hidden || atEnd())
  /** 그림의 이름이나 아이콘이 바뀌면 지난 대화의 블록도 맞춘다. */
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
  /** 캔버스에서 고른 것과 그림의 내용에 따라 달라지는 부분 */
  const guide = () => {
    relink()
    const target = on.target()
    $('#chat-target').hidden = !target
    if (target) $('#chat-target span').textContent = t().about(target)
    const { drawn, ideas } = on.ideas()
    input.placeholder = t().chatPlaceholder
    const start = $('#chat-start')
    start.hidden = items.length > 0 || !keys.hidden
    const key = ideas.join('\n')
    if (start.dataset['ideas'] === key) return
    start.dataset['ideas'] = key
    $('#chat-hello').textContent = t().hello(drawn)
    $('#chat-ideas').replaceChildren(...ideas.map((idea) => make('button', { textContent: idea, onclick: () => send(idea) })))
  }
  const controls = () => {
    const connected = ai.models.length > 0
    keys.hidden = (connected || !checked) && !editingKeys
    $('#chat-form').hidden = !keys.hidden
    const shown = !log.hidden
    log.hidden = !keys.hidden || !items.length
    // 숨긴 동안에는 스크롤 위치가 사라진다.
    if (!shown) log.scrollTop = log.scrollHeight
    $('#chat-wait').hidden = !busy || !keys.hidden
    $<HTMLButtonElement>('#chat-send').hidden = busy
    $<HTMLButtonElement>('#chat-send').disabled = !input.value.trim()
    $<HTMLButtonElement>('#chat-stop').hidden = !busy
    $<HTMLButtonElement>('#chat-new').disabled = !items.length
    const chosen = ai.providers.find((p) => p.id === opened)
    const app = chosen?.id === 'claude-code'
    const by = chosen?.connected
    connect.hidden = !chosen
    $('#chat-way').textContent = by ? (app ? t().wayApp : '') : app ? t().wayAppMissing : chosen?.login ? t().wayLogin(chosen.login) : t().wayKey
    const signIn = $('#chat-login')
    signIn.hidden = !chosen?.login || by === 'login'
    signIn.textContent = t().continueWith(chosen?.login ?? '')
    $('#chat-recheck').hidden = !app
    key.hidden = $('#chat-key-save').hidden = app
    $('#chat-key-save').classList.toggle('primary', signIn.hidden)
    $('#chat-disconnect').hidden = !by || app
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
  /** 제공사 목록. 누른 제공사 바로 아래에 연결 방법을 펼친다. */
  function listProviders() {
    const focused = ai.providers.findIndex((p) => document.activeElement === rows.get(p.id))
    rows = new Map(
      ai.providers.map((p) => {
        const button = make('button', { type: 'button', ariaExpanded: String(p.id === opened) })
        if (p.connected) button.dataset['on'] = ''
        button.append(logo(p.id), p.name, make('small', { textContent: p.connected ? t().connectedBy[p.connected] : t().notConnected }))
        button.onclick = () => {
          opened = opened === p.id ? '' : p.id
          key.value = ''
          say('')
          listProviders()
        }
        return [p.id, button]
      }),
    )
    providers.replaceChildren(...[...rows].flatMap(([id, button]) => (id === opened ? [button, connect] : [button])))
    if (!opened) keys.append(connect)
    if (focused >= 0) [...rows.values()][focused]?.focus()
    showChoices()
    controls()
  }
  let rows = new Map<string, HTMLButtonElement>()
  const editConnections = (open: boolean) => {
    editingKeys = open
    opened = ''
    listProviders()
    if (open) rows.values().next().value?.focus()
    else input.focus()
  }

  function showAi(next: AiStatus) {
    ai = next
    listProviders()
  }
  const status = $('#chat-key-status')
  const link = $<HTMLAnchorElement>('#chat-login-link')
  const say = (message: string) => {
    status.textContent = message
    link.hidden = true
  }
  /** 가장 나중에 시작한 로그인만 화면에 알린다. */
  let latest: object | undefined
  async function signIn() {
    const mine = (latest = {})
    const path = `/api/ai/login/${opened}`
    try {
      say('')
      const started = await fetch(path, { method: 'POST' })
      if (!started.ok) throw new Error(await started.text())
      const { url } = (await started.json()) as { url: string }
      window.open(url, '_blank', 'noopener')
      say(t().loginWaiting)
      // 브라우저가 새 탭을 막았을 때 직접 열 수 있게 한다.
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
      if (mine === latest) say(t().loginFailed((error as Error).message))
    }
  }
  async function request(method: 'GET' | 'PUT' | 'DELETE', path: string, body?: object) {
    say('')
    const response = await fetch(path, { method, body: body && JSON.stringify(body) }).catch(() => undefined)
    checked = true
    controls()
    if (!response?.ok) return void (status.textContent = t().keyFailed)
    showAi((await response.json()) as AiStatus)
    return true
  }

  setupMenu(models, modelButton)
  setupMenu(efforts, effortButton)
  $('#chat-login').onclick = () => void signIn()
  $('#chat-recheck').onclick = () => void request('GET', '/api/ai')
  keys.onsubmit = async (e) => {
    e.preventDefault()
    if (!(await request('PUT', `/api/ai/keys/${opened}`, { key: key.value.trim() }))) return
    key.value = ''
    editingKeys = false
    controls()
    input.focus()
  }
  $('#chat-disconnect').onclick = () => void request('DELETE', `/api/ai/keys/${opened}`)
  $('#chat-keys-close').onclick = () => editConnections(false)
  $('#chat-new').onclick = () => (on.send({ type: 'chat_reset' }), input.focus())
  $('#chat-stop').onclick = () => (on.send({ type: 'chat_stop' }), input.focus())
  function send(message: string) {
    const now = model()
    if (!message || busy || !now) return
    on.send({ type: 'chat', text: message, model: now.id, effort: effort(), selected: on.selected() })
    return true
  }
  const submit = () => {
    if (!send(input.value.trim())) return
    input.value = ''
    controls()
  }
  for (const button of document.querySelectorAll<HTMLElement>('#chat [data-glyph]')) button.innerHTML = glyph(button.dataset['glyph']!)
  $('#chat-close').onclick = () => toggle(false)
  // 어디에 초점이 있든 Esc 한 번이면 닫힌다. 쓰던 글은 남는다. 모델 목록이 열려 있으면 그것부터 닫는다.
  $('#chat').addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape' || e.isComposing || $('#chat').querySelector(':popover-open')) return
      e.stopPropagation()
      toggle(false)
    },
    true,
  )
  $('#chat-untarget').onclick = () => (on.unselect(), input.focus())
  $('#chat-down').onclick = () => (log.scrollTo({ top: log.scrollHeight, behavior: 'smooth' }), input.focus())
  log.onscroll = showDown
  input.oninput = controls
  $('#chat-form').onsubmit = (e) => (e.preventDefault(), submit())
  input.onkeydown = (e) => {
    // 추론 강도 단축키는 글을 쓰는 중에도 쓸 수 있다.
    if (e.code !== 'Period' || !e.shiftKey) e.stopPropagation()
    if (e.isComposing) return
    // 빈 입력창에서 위 화살표를 누르면 방금 보낸 말을 고쳐서 다시 보낼 수 있다.
    if (e.key === 'ArrowUp' && !input.value) {
      e.preventDefault()
      input.value = asked()
      controls()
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
    if (open) (keys.hidden ? input : rows.values().next().value)?.focus()
    else on.leave()
  }
  show(localStorage.getItem('chat') === 'open')
  void request('GET', '/api/ai')

  return {
    get busy() {
      return busy
    },
    receive(message: Extract<ServerMessage, { type: 'chat' }>) {
      // 직접 보낸 말은 위쪽을 보고 있었더라도 바로 보여 준다.
      const follow = atEnd() || message.items.some((item) => item.role === 'user')
      if (message.busy && !busy) since = Date.now()
      items = [...items.slice(0, message.from), ...message.items]
      busy = message.busy
      while (log.children.length > items.length) log.lastChild!.remove()
      message.items.forEach((item, i) => row(item, message.from + i))
      log.ariaBusy = String(busy)
      wait()
      controls()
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
    /** 밖에서 받은 말을 보낸다. 바로 보낼 수 없으면 입력창에 남겨 둔다. */
    ask(message: string) {
      toggle(true)
      if (!send(message)) input.value = message
      controls()
    },
  }
}
