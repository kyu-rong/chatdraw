import { buildScene, emptyDoc, execute, inked, themes, toSvg, type Command } from '@chatdraw/core'
import { IconLibrary } from '@chatdraw/icons'

/**
 * The pictures on the pages, drawn by the engine of chatdraw while the site is built. They are given as the same commands an AI sends.
 * A page shows one with ![what it shows](picture:door).
 */

type Lang = 'en' | 'ko' | 'zh'
/** The same words in every language */
type Words = [en: string, ko: string, zh: string]
type Say = (...words: Words) => string
type Box = Omit<Extract<Command, { type: 'add_node' }>, 'type' | 'id' | 'label'>
type Arrow = Omit<Extract<Command, { type: 'connect' }>, 'type' | 'from' | 'to' | 'label'>

const box = (id: string, label: string, more: Box = {}): Command => ({ type: 'add_node', id, label, ...more })
const arrow = (from: string, to: string, label?: string, more: Arrow = {}): Command => ({ type: 'connect', from, to, ...(label && { label }), ...more })
const group = (id: string, label: string): Command => ({ type: 'add_group', id, label })
const at = (col: number, row: number) => ({ cell: { col, row } })

interface Picture {
  template?: string
  theme?: keyof typeof themes
  draw(say: Say): Command[]
}

const order = (theme: keyof typeof themes): Picture => ({
  theme,
  draw: (say) => [
    box('order', say('Order', '주문', '下单'), { icon: 'lucide:shopping-cart', ...at(0, 0) }),
    box('pay', say('Pay', '결제', '支付'), { icon: 'lucide:credit-card', emphasis: true, ...at(1, 0) }),
    box('ship', say('Ship', '배송', '发货'), { icon: 'lucide:truck', ...at(2, 0) }),
    arrow('order', 'pay'),
    arrow('pay', 'ship'),
  ],
})

const pictures: Record<string, Picture> = {
  // Why

  meet: {
    template: 'venn',
    draw: (say) => [
      { type: 'add_set', id: 'fast', label: say('Fast', '빠르다', '快') },
      { type: 'add_set', id: 'yours', label: say('Easy to change', '고치기 쉽다', '容易修改') },
      { type: 'add_set', id: 'tidy', label: say('Tidy', '정돈되어 있다', '整齐') },
      box('image', say('AI image', 'AI가 만든 이미지', 'AI 生成的图片'), { in: ['fast'] }),
      box('board', say('Whiteboard', '화이트보드', '白板'), { in: ['yours'] }),
      box('code', say('Diagram code', '코드로 쓴 그림', '用代码写的图'), { in: ['tidy'] }),
      box('chatdraw', 'chatdraw', { in: ['fast', 'yours', 'tidy'], emphasis: true }),
    ],
  },

  door: {
    draw: (say) => [
      box('you', say('You draw', '사람이 그린다', '你来画'), { icon: 'people:draw', people: [say('You', '나', '你')], ...at(0, 0) }),
      box('ai', say('AI draws', 'AI가 그린다', 'AI 来画'), { icon: 'lucide:sparkles', ...at(0, 2) }),
      box('commands', say('Same commands', '같은 명령', '相同的命令'), {
        note: say('Add, move, connect, color', '추가, 이동, 연결, 색', '添加、移动、连接、上色'),
        emphasis: true,
        scale: 'large',
        ...at(1, 1),
      }),
      box('canvas', say('One canvas', '하나의 그림', '同一张图'), { note: say('Both see every change', '서로의 변경이 바로 보임', '双方都能看到每处修改'), icon: 'lucide:shapes', ...at(2, 1) }),
      arrow('you', 'commands'),
      arrow('ai', 'commands'),
      arrow('commands', 'canvas'),
    ],
  },

  roles: {
    draw: (say) => [
      box('ai', say('AI', 'AI', 'AI'), { note: say('What belongs together', '무엇이 이어지는지', '决定内容和关系'), icon: 'lucide:sparkles', ...at(0, 0) }),
      box('engine', say('Engine', '배치 엔진', '布局引擎'), { note: say('Where everything goes', '어디에 놓을지', '决定位置'), icon: 'lucide:layout-dashboard', ...at(1, 0) }),
      box('you', say('You', '나', '你'), { note: say('The last word', '마지막 결정', '最后由你决定'), icon: 'lucide:pointer', emphasis: true, ...at(2, 0) }),
      arrow('ai', 'engine'),
      arrow('engine', 'you'),
    ],
  },

  undo: {
    draw: (say) => [
      box('before', say('Before', '요청 전', '请求之前'), at(0, 1)),
      group('request', say('"Add payments"', '"결제를 추가해 줘"', '“加上支付”')),
      box('boxes', say('3 new boxes', '상자 3개 추가', '新增 3 个方框'), { group: 'request', ...at(1, 0) }),
      box('arrows', say('4 new arrows', '화살표 4개 추가', '新增 4 个箭头'), { group: 'request', ...at(1, 1) }),
      box('name', say('1 new name', '이름 1개 변경', '修改 1 个名称'), { group: 'request', ...at(1, 2) }),
      box('after', say('After', '요청 후', '请求之后'), at(2, 1)),
      arrow('before', 'request'),
      arrow('request', 'after'),
      arrow('after', 'before', say('Undo once', '실행 취소 한 번', '撤销一次'), { id: 'undo', emphasis: true }),
      { type: 'update_edge', id: 'undo', route: { from: 'b', to: 'b', via: [205] } },
    ],
  },

  'look-clean': order('clean'),
  'look-sketch': order('sketch'),
  'look-blueprint': order('blueprint'),
  'look-chalk': order('chalk'),

  // How

  whole: {
    draw: (say) => [
      group('computer', say('Your computer', '내 컴퓨터', '你的电脑')),
      box('browser', say('Browser', '브라우저', '浏览器'), { note: say('Where you draw', '그리는 곳', '画图的地方'), icon: 'lucide:app-window', group: 'computer', ...at(0, 0) }),
      box('tool', say('Your AI tool', '쓰던 AI 도구', '你的 AI 工具'), { note: 'Claude Code, Codex', icon: 'lucide:terminal', group: 'computer', ...at(0, 1) }),
      box('chatdraw', 'chatdraw', { note: 'npx chatdraw', icon: 'lucide:message-square', emphasis: true, scale: 'large', group: 'computer', ...at(1, 0) }),
      box('files', say('Files', '파일', '文件'), { note: '~/.chatdraw', icon: 'lucide:folder', fill: 'green', group: 'computer', ...at(1, 1) }),
      box('provider', say('AI provider', 'AI 제공사', 'AI 服务商'), { note: 'Anthropic, OpenAI…', icon: 'lucide:cloud', fill: 'blue', ...at(2, 0) }),
      arrow('browser', 'chatdraw'),
      arrow('tool', 'chatdraw', 'MCP'),
      arrow('chatdraw', 'files', say('Saves', '저장', '保存')),
      arrow('chatdraw', 'provider', say('Request and drawing', '요청과 그림', '请求和图')),
    ],
  },

  request: {
    template: 'sequence',
    draw: (say) => [
      box('you', say('You', '나', '你'), { icon: 'lucide:user' }),
      box('chatdraw', 'chatdraw', { icon: 'lucide:message-square', emphasis: true }),
      box('ai', say('Your AI', '내 AI', '你的 AI'), { icon: 'lucide:sparkles' }),
      box('engine', say('Layout engine', '배치 엔진', '布局引擎'), { icon: 'lucide:layout-dashboard' }),
      arrow('you', 'chatdraw', say('"Add payments"', '"결제를 추가해 줘"', '“加上支付”'), { id: 'a' }),
      arrow('chatdraw', 'ai', say('Request and drawing', '요청과 지금 그림', '请求和当前的图'), { id: 'b' }),
      arrow('ai', 'chatdraw', say('Boxes and arrows', '상자와 화살표', '方框和箭头'), { id: 'c', dashed: true }),
      arrow('chatdraw', 'engine', say('Where do they go?', '어디에 놓을까요?', '放在哪里？'), { id: 'd' }),
      arrow('engine', 'chatdraw', say('A place for each', '각각의 자리', '各自的位置'), { id: 'e', dashed: true }),
      arrow('chatdraw', 'you', say('Drawn as it arrives', '도착하는 대로 그리기', '边接收边绘制'), { id: 'f', dashed: true }),
    ],
  },

  signin: {
    template: 'sequence',
    draw: (say) => [
      box('chatdraw', 'chatdraw', { note: say('On your computer', '내 컴퓨터', '在你的电脑上'), icon: 'lucide:message-square', emphasis: true }),
      box('app', 'Claude Code', { note: say('On your computer', '내 컴퓨터', '在你的电脑上'), icon: 'logos:claude-icon' }),
      box('provider', 'Anthropic', { note: say('Your account', '내 계정', '你的账号'), icon: 'lucide:cloud', fill: 'blue' }),
      arrow('chatdraw', 'app', say('Are you signed in?', '로그인되어 있나요?', '登录了吗？'), { id: 'a' }),
      arrow('app', 'chatdraw', say('Yes', '네', '是'), { id: 'b', dashed: true }),
      arrow('chatdraw', 'app', say('Draw this', '이 그림을 그려 주세요', '画这个'), { id: 'c' }),
      arrow('app', 'provider', say('Asks with its own sign-in', '자기 로그인으로 요청', '用自己的登录发出请求'), { id: 'd', emphasis: true }),
      arrow('provider', 'app', say('Answer', '답변', '回答'), { id: 'e', dashed: true }),
      arrow('app', 'chatdraw', say('Boxes and arrows', '상자와 화살표', '方框和箭头'), { id: 'f', dashed: true }),
    ],
  },

  session: {
    draw: (say) => [
      box('you', say('You', '나', '你'), { note: say('Mouse and keyboard', '마우스와 키보드', '鼠标和键盘'), icon: 'lucide:user', ...at(0, 0) }),
      box('chat', say('Built-in chat', '내장 채팅', '内置聊天'), { note: say('Any AI you connect', '연결한 AI', '你连接的 AI'), icon: 'lucide:message-circle', ...at(0, 1) }),
      box('tool', say('Your AI tool', '쓰던 AI 도구', '你的 AI 工具'), { note: 'MCP', icon: 'lucide:terminal', ...at(0, 2) }),
      box('session', 'Session', { note: say('One order, one undo', '순서도 취소도 하나', '统一顺序和撤销'), emphasis: true, scale: 'large', ...at(1, 1) }),
      box('screens', say('Every screen', '모든 화면', '所有屏幕'), { note: say('Updates at once', '바로 바뀜', '立即更新'), icon: 'lucide:monitor', ...at(2, 0) }),
      box('file', say('File', '파일', '文件'), { note: say('Saved by itself', '자동으로 저장', '自动保存'), icon: 'lucide:file', fill: 'green', ...at(2, 2) }),
      arrow('you', 'session'),
      arrow('chat', 'session'),
      arrow('tool', 'session'),
      arrow('session', 'screens'),
      arrow('session', 'file'),
    ],
  },

  code: {
    draw: (say) => [
      box('cli', 'cli', { note: 'npx chatdraw', ...at(0, 1) }),
      box('server', 'server', { note: say('Sync, AI, files', '동기화, AI, 파일', '同步、AI、文件'), ...at(1, 1) }),
      box('web', 'web', { note: say('The editor', '편집기', '编辑器'), ...at(1, 2) }),
      box('core', 'core', { note: say('Commands and layout', '명령과 배치', '命令和布局'), emphasis: true, scale: 'large', ...at(2, 2) }),
      box('icons', 'icons', { note: say('Icon library', '아이콘 보관함', '图标库'), ...at(2, 1) }),
      box('people', 'people', { note: say('People pictures', '사람 그림', '人物图'), ...at(2, 0) }),
      arrow('cli', 'server'),
      arrow('server', 'icons'),
      arrow('icons', 'people'),
      arrow('server', 'core'),
      arrow('web', 'core'),
    ],
  },
}

const library = new IconLibrary('')

export function picture(name: string, lang: Lang): string {
  const found = pictures[name]
  if (!found) throw new Error(`There is no picture "${name}" in pictures.ts`)
  const commands = found.draw((...words) => words[{ en: 0, ko: 1, zh: 2 }[lang]]!)
  for (const command of commands)
    if (command.type === 'add_node' && command.icon) {
      const icon = library.pick(command.icon)
      if (!icon) throw new Error(`There is no icon "${command.icon}"`)
      command.icon = icon
    }
  const doc = execute(emptyDoc({ template: found.template ?? 'free', theme: found.theme ?? 'clean', lang }), commands, { kind: 'agent', id: 'docs', name: 'docs' })
  return toSvg(buildScene(doc), (icon, ink) => {
    const svg = library.svg(icon)
    return svg && `data:image/svg+xml,${encodeURIComponent(ink ? inked(svg, ink) : svg)}`
  })
}
