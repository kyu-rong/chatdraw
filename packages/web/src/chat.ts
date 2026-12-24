import type { AiStatus, ChatItem, ClientMessage, DrawStep, ServerMessage } from '@any-draw/core'
import { t } from './i18n.ts'

const $ = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!

/** 채팅 패널. 대화의 상태는 서버가 갖고, 여기서는 보여 주기만 한다. */
export function setupChat(on: { send(message: ClientMessage): void; selected(): string | undefined; example(): string | undefined; leave(): void; find(id: string): void }) {
  const log = $('#chat-log')
  const input = $<HTMLTextAreaElement>('#chat-input')
  const model = $<HTMLSelectElement>('#chat-model')
  const keys = $<HTMLFormElement>('#chat-keys')
  const provider = $<HTMLSelectElement>('#chat-provider')
  const key = $<HTMLInputElement>('#chat-key')
  let items: ChatItem[] = []
  let busy = false
  let ai: AiStatus = { providers: [], models: [] }
  let editingKeys = false

  const text = (item: ChatItem) => {
    if (item.role === 'tool') return t().tool(item.name, item.state) + (item.detail ? `: ${item.detail}` : '')
    if (item.role === 'error') return { key: t().aiNeedsKey, rejected: t().aiRejected, limit: t().aiLimit, provider: t().aiFailed(item.text ?? '') }[item.code]
    return item.text
  }
  const line = (item: ChatItem) => {
    const p = document.createElement('p')
    p.className = item.role
    p.textContent = text(item)
    if (item.role !== 'tool') return p
    p.dataset['state'] = item.state
    if (!item.steps) return p
    const box = document.createElement('div')
    box.append(p, document.createElement('ol'))
    addSteps(box, item.steps)
    return box
  }
  /** 이미 적은 줄은 그대로 두고 새 줄만 더한다. 그래야 누르려던 줄이 사라지지 않는다. */
  const addSteps = (box: Element, steps: DrawStep[]) => {
    const list = box.querySelector('ol')!
    for (const step of steps.slice(list.children.length)) {
      const button = document.createElement('button')
      button.append(Object.assign(document.createElement('span'), { textContent: t().step[step.type] ?? step.type }), ` ${step.text}`)
      button.onclick = () => on.find(step.id)
      const li = document.createElement('li')
      li.append(button)
      list.append(li)
    }
  }
  const row = (item: ChatItem, index: number) => {
    const old = log.children[index]
    if (old?.querySelector('ol') && item.role === 'tool' && item.steps) {
      const head = old.querySelector('p')!
      if (head.textContent !== text(item)) head.textContent = text(item)
      head.dataset['state'] = item.state
      addSteps(old, item.steps)
    } else if (old) old.replaceWith(line(item))
    else log.append(line(item))
  }
  const controls = () => {
    const connected = ai.models.length > 0
    keys.hidden = connected && !editingKeys
    $('#chat-form').hidden = !keys.hidden
    $<HTMLButtonElement>('#chat-send').hidden = busy
    $<HTMLButtonElement>('#chat-stop').hidden = !busy
    $<HTMLButtonElement>('#chat-new').disabled = !items.length
    $('#chat footer').hidden = !connected
    const chosen = ai.providers.find((p) => p.id === provider.value)
    const app = chosen?.id === 'claude-code'
    const by = chosen?.connected
    $('#chat-way').textContent = by ? t().connectedBy[by] : app ? t().wayAppMissing : chosen?.login ? t().wayLogin(chosen.login) : t().wayKey
    const signIn = $('#chat-login')
    signIn.hidden = !chosen?.login || by === 'login'
    signIn.textContent = t().continueWith(chosen?.login ?? '')
    $('#chat-recheck').hidden = !app
    key.hidden = $('#chat-key-save').hidden = app
    $('#chat-key-save').classList.toggle('primary', signIn.hidden)
    $('#chat-disconnect').hidden = !by || app
    $('#chat-plan').hidden = !model.value.startsWith('openai/') || ai.providers.find((p) => p.id === 'openai')?.connected !== 'login'
    input.placeholder = on.example() ?? t().chatPlaceholder
  }

  function showAi(next: AiStatus) {
    ai = next
    const chosen = localStorage.getItem('model')
    const groups = new Map<string, HTMLOptGroupElement>()
    for (const m of ai.models) {
      const group = groups.get(m.provider) ?? document.createElement('optgroup')
      group.label = m.provider
      group.append(new Option(m.name, m.id, false, m.id === chosen))
      groups.set(m.provider, group)
    }
    model.replaceChildren(...groups.values())
    const current = provider.value
    provider.replaceChildren(...ai.providers.map((p) => new Option(p.connected ? `${p.name} ✓` : p.name, p.id, false, p.id === current)))
    controls()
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
    const path = `/api/ai/login/${provider.value}`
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
    if (!response?.ok) return void (status.textContent = t().keyFailed)
    showAi((await response.json()) as AiStatus)
    return true
  }

  model.onchange = () => (localStorage.setItem('model', model.value), controls())
  provider.onchange = () => (say(''), controls())
  $('#chat-login').onclick = () => void signIn()
  $('#chat-recheck').onclick = () => void request('GET', '/api/ai')
  keys.onsubmit = async (e) => {
    e.preventDefault()
    if (!(await request('PUT', `/api/ai/keys/${provider.value}`, { key: key.value.trim() }))) return
    key.value = ''
    editingKeys = false
    controls()
    input.focus()
  }
  $('#chat-disconnect').onclick = () => void request('DELETE', `/api/ai/keys/${provider.value}`)
  $('#chat-keys-open').onclick = () => {
    editingKeys = !editingKeys
    controls()
    if (editingKeys) key.focus()
  }
  $('#chat-new').onclick = () => (on.send({ type: 'chat_reset' }), input.focus())
  $('#chat-stop').onclick = () => (on.send({ type: 'chat_stop' }), input.focus())
  const submit = () => {
    const message = input.value.trim()
    if (!message || busy || !model.value) return
    on.send({ type: 'chat', text: message, model: model.value, selected: on.selected() })
    input.value = ''
  }
  $('#chat-form').onsubmit = (e) => (e.preventDefault(), submit())
  input.onkeydown = (e) => {
    e.stopPropagation()
    if (e.isComposing) return
    if (e.key === 'Escape') on.leave()
    if (e.key !== 'Enter' || e.shiftKey) return
    e.preventDefault()
    submit()
  }

  const show = (open: boolean) => {
    document.body.classList.toggle('chat', open)
    $('#chat').hidden = !open
    $('[data-action="chat"]').setAttribute('aria-pressed', String(open))
  }
  show(localStorage.getItem('chat') === 'open')
  void request('GET', '/api/ai')

  return {
    get busy() {
      return busy
    },
    receive(message: Extract<ServerMessage, { type: 'chat' }>) {
      const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40
      items = [...items.slice(0, message.from), ...message.items]
      busy = message.busy
      while (log.children.length > items.length) log.lastChild!.remove()
      message.items.forEach((item, i) => row(item, message.from + i))
      log.ariaBusy = String(busy)
      if (atEnd) log.scrollTop = log.scrollHeight
      controls()
    },
    guide: controls,
    translate() {
      log.replaceChildren(...items.map(line))
      controls()
    },
    toggle(open = Boolean($('#chat').hidden)) {
      localStorage.setItem('chat', open ? 'open' : 'closed')
      show(open)
      if (open) (keys.hidden ? input : key).focus()
      else on.leave()
    },
  }
}
