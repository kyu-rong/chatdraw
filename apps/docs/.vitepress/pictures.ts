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
      { type: 'add_set', id: 'fast', label: say('Fast', '빠름', '快') },
      { type: 'add_set', id: 'yours', label: say('Easy to change', '고치기 쉬움', '容易修改') },
      { type: 'add_set', id: 'tidy', label: say('Tidy', '깔끔함', '整齐') },
      box('image', say('AI image', 'AI 이미지', 'AI 生成的图片'), { in: ['fast'] }),
      box('board', say('Whiteboard', '화이트보드', '白板'), { in: ['yours'] }),
      box('code', say('Diagram code', '다이어그램 코드', '用代码写的图'), { in: ['tidy'] }),
      box('chatdraw', 'chatdraw', { in: ['fast', 'yours', 'tidy'], emphasis: true }),
    ],
  },

  swap: {
    draw: (say) => [
      box('claude', 'Claude', { icon: 'logos:claude-icon', ...at(0, 0) }),
      box('gpt', 'GPT', { icon: 'logos:openai-icon', ...at(0, 1) }),
      box('gemini', 'Gemini', { icon: 'logos:google-gemini-icon', ...at(0, 2) }),
      box('grok', 'Grok', { icon: 'logos:grok-icon', ...at(0, 3) }),
      box('next', say('The next AI', '다음에 나올 AI', '下一个 AI'), { icon: 'lucide:plus', ...at(0, 4) }),
      box('pi', 'pi', { note: say('One way to connect', '연결 방식을 하나로', '统一连接方式'), icon: 'logos:pi-code', emphasis: true, scale: 'large', ...at(1, 2) }),
      box('chatdraw', 'chatdraw', { note: say('Never changes', '바뀌지 않음', '保持不变'), icon: 'lucide:message-square', ...at(2, 2) }),
      ...['claude', 'gpt', 'gemini', 'grok'].map((id) => arrow(id, 'pi')),
      arrow('next', 'pi', undefined, { dashed: true }),
      arrow('pi', 'chatdraw'),
    ],
  },

  door: {
    draw: (say) => [
      box('you', say('You draw', '직접 그리기', '你来画'), { icon: 'people:draw', people: [say('You', '나', '你')], ...at(0, 0) }),
      box('ai', say('AI draws', 'AI로 그리기', 'AI 来画'), { icon: 'lucide:sparkles', ...at(0, 2) }),
      box('commands', say('Same commands', '똑같은 명령', '相同的命令'), {
        note: say('Add, move, connect, color', '추가, 이동, 연결, 색칠', '添加、移动、连接、上色'),
        emphasis: true,
        scale: 'large',
        ...at(1, 1),
      }),
      box('canvas', say('One canvas', '한 캔버스', '同一张图'), { note: say('Both see every change', '바꾸면 바로 보임', '双方都能看到每处修改'), icon: 'lucide:shapes', ...at(2, 1) }),
      arrow('you', 'commands'),
      arrow('ai', 'commands'),
      arrow('commands', 'canvas'),
    ],
  },

  roles: {
    draw: (say) => [
      box('ai', say('AI', 'AI', 'AI'), { note: say('What belongs together', '내용과 관계', '决定内容和关系'), icon: 'lucide:sparkles', ...at(0, 0) }),
      box('engine', say('Engine', '배치 엔진', '布局引擎'), { note: say('Where everything goes', '위치', '决定位置'), icon: 'lucide:layout-dashboard', ...at(1, 0) }),
      box('you', say('You', '나', '你'), { note: say('The last word', '최종 결정', '最后由你决定'), icon: 'lucide:pointer', emphasis: true, ...at(2, 0) }),
      arrow('ai', 'engine'),
      arrow('engine', 'you'),
    ],
  },

  undo: {
    draw: (say) => [
      box('before', say('Before', '요청 전', '请求之前'), at(0, 1)),
      group('request', say('"Add payments"', '"결제도 넣어 줘"', '“加上支付”')),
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
      box('browser', say('Browser', '브라우저', '浏览器'), { note: say('Where you draw', '그림 그리는 화면', '画图的地方'), icon: 'lucide:app-window', group: 'computer', ...at(0, 0) }),
      box('tool', say('Your AI tool', '쓰던 AI 도구', '你的 AI 工具'), { note: 'Claude Code, Codex', icon: 'lucide:terminal', group: 'computer', ...at(0, 1) }),
      box('chatdraw', 'chatdraw', { note: 'npx chatdraw', icon: 'lucide:message-square', emphasis: true, scale: 'large', group: 'computer', ...at(1, 0) }),
      box('files', say('Files', '파일', '文件'), { note: '~/.chatdraw', icon: 'lucide:folder', fill: 'green', group: 'computer', ...at(1, 1) }),
      box('provider', say('AI provider', 'AI 회사', 'AI 服务商'), { note: 'Anthropic, OpenAI…', icon: 'lucide:cloud', fill: 'blue', ...at(2, 0) }),
      arrow('browser', 'chatdraw'),
      arrow('tool', 'chatdraw', 'MCP'),
      arrow('chatdraw', 'files', say('Saves', '저장', '保存')),
      arrow('chatdraw', 'provider', say('Request and drawing', '요청과 그림', '请求和图')),
    ],
  },

  vendors: {
    draw: (say) => [
      group('pi', say('Open source: pi', '오픈소스 pi', '开源项目 pi')),
      group('any', say('Swap at any time', '언제든 바꿀 수 있는 부분', '随时可以更换')),
      box('key', say('API key', 'API 키', 'API 密钥'), { note: say('Five providers', 'AI 회사 5곳', '5 家 AI 服务商'), icon: 'lucide:key-round', group: 'any', ...at(0, 0) }),
      box('login', say('Account', '계정 로그인', '账号登录'), { note: 'ChatGPT, OpenRouter', icon: 'lucide:log-in', group: 'any', ...at(0, 1) }),
      box('app', say('Installed app', '설치된 앱', '已安装的应用'), { note: 'Claude Code, Codex', icon: 'lucide:app-window', group: 'any', ...at(0, 2) }),
      box('tool', say('Any MCP tool', 'MCP 지원 도구', '支持 MCP 的工具'), { note: 'Claude Code, Cursor…', icon: 'lucide:terminal', group: 'any', ...at(0, 3) }),
      box('piai', 'pi-ai', { note: say('Makes them all alike', '연결 방식을 하나로', '统一连接方式'), icon: 'logos:pi-code', group: 'pi', ...at(1, 1) }),
      box('loop', 'pi-agent-core', { note: say('Repeats until done', '끝날 때까지 반복', '重复直到完成'), icon: 'logos:pi-code', group: 'pi', ...at(2, 1) }),
      box('tools', say('Drawing tools', '그리기 도구', '绘图工具'), {
        note: say('Know no AI by name', '어떤 AI인지 모름', '不知道是哪个 AI'),
        icon: 'lucide:pencil-ruler',
        emphasis: true,
        ...at(2, 3),
      }),
      arrow('key', 'piai'),
      arrow('login', 'piai'),
      arrow('app', 'piai'),
      arrow('piai', 'loop'),
      arrow('loop', 'tools'),
      arrow('tool', 'tools', 'MCP'),
    ],
  },

  request: {
    template: 'sequence',
    draw: (say) => [
      box('you', say('You', '나', '你'), { icon: 'lucide:user' }),
      box('chatdraw', 'chatdraw', { icon: 'lucide:message-square', emphasis: true }),
      box('ai', say('Your AI', '내 AI', '你的 AI'), { icon: 'lucide:sparkles' }),
      box('engine', say('Layout engine', '배치 엔진', '布局引擎'), { icon: 'lucide:layout-dashboard' }),
      arrow('you', 'chatdraw', say('"Add payments"', '"결제도 넣어 줘"', '“加上支付”'), { id: 'a' }),
      arrow('chatdraw', 'ai', say('Request and drawing', '요청 + 현재 그림', '请求和当前的图'), { id: 'b' }),
      arrow('ai', 'chatdraw', say('Boxes and arrows', '상자와 화살표 목록', '方框和箭头'), { id: 'c', dashed: true }),
      arrow('chatdraw', 'engine', say('Where do they go?', '배치 요청', '放在哪里？'), { id: 'd' }),
      arrow('engine', 'chatdraw', say('A place for each', '상자별 위치', '各自的位置'), { id: 'e', dashed: true }),
      arrow('chatdraw', 'you', say('Drawn as it arrives', '하나씩 바로 표시', '边接收边绘制'), { id: 'f', dashed: true }),
    ],
  },

  signin: {
    template: 'sequence',
    draw: (say) => [
      box('chatdraw', 'chatdraw', { note: say('On your computer', '내 컴퓨터', '在你的电脑上'), icon: 'lucide:message-square', emphasis: true }),
      box('app', 'Claude Code', { note: say('On your computer', '내 컴퓨터', '在你的电脑上'), icon: 'logos:claude-icon' }),
      box('provider', 'Anthropic', { note: say('Your account', '내 계정', '你的账号'), icon: 'lucide:cloud', fill: 'blue' }),
      arrow('chatdraw', 'app', say('Are you signed in?', '로그인 확인', '登录了吗？'), { id: 'a' }),
      arrow('app', 'chatdraw', say('Yes', '확인됨', '是'), { id: 'b', dashed: true }),
      arrow('chatdraw', 'app', say('Draw this', '그리기 요청', '画这个'), { id: 'c' }),
      arrow('app', 'provider', say('Asks with its own sign-in', '내 계정으로 요청', '用自己的登录发出请求'), { id: 'd', emphasis: true }),
      arrow('provider', 'app', say('Answer', '응답', '回答'), { id: 'e', dashed: true }),
      arrow('app', 'chatdraw', say('Boxes and arrows', '상자와 화살표 목록', '方框和箭头'), { id: 'f', dashed: true }),
    ],
  },

  session: {
    draw: (say) => [
      box('you', say('You', '나', '你'), { note: say('Mouse and keyboard', '마우스, 키보드', '鼠标和键盘'), icon: 'lucide:user', ...at(0, 0) }),
      box('chat', say('Built-in chat', '채팅창', '内置聊天'), { note: say('Any AI you connect', '연결해 둔 AI', '你连接的 AI'), icon: 'lucide:message-circle', ...at(0, 1) }),
      box('tool', say('Your AI tool', '쓰던 AI 도구', '你的 AI 工具'), { note: 'MCP', icon: 'lucide:terminal', ...at(0, 2) }),
      box('session', 'Session', { note: say('One order, one undo', '순서와 실행 취소 관리', '统一顺序和撤销'), emphasis: true, scale: 'large', ...at(1, 1) }),
      box('screens', say('Every screen', '모든 화면', '所有屏幕'), { note: say('Updates at once', '바로 반영', '立即更新'), icon: 'lucide:monitor', ...at(2, 0) }),
      box('file', say('File', '파일', '文件'), { note: say('Saved by itself', '자동 저장', '自动保存'), icon: 'lucide:file', fill: 'green', ...at(2, 2) }),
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
      box('server', 'server', { note: say('Sync, AI, files', '동기화, AI, 저장', '同步、AI、文件'), ...at(1, 1) }),
      box('web', 'web', { note: say('The editor', '편집기', '编辑器'), ...at(1, 2) }),
      box('core', 'core', { note: say('Commands and layout', '명령, 배치', '命令和布局'), emphasis: true, scale: 'large', ...at(2, 2) }),
      box('icons', 'icons', { note: say('Icon library', '아이콘 모음', '图标库'), ...at(2, 1) }),
      box('people', 'people', { note: say('People pictures', '사람 그림', '人物图'), ...at(2, 0) }),
      arrow('cli', 'server'),
      arrow('server', 'icons'),
      arrow('icons', 'people'),
      arrow('server', 'core'),
      arrow('web', 'core'),
    ],
  },

  // One column for each package of ours, and under it what it is built on
  stack: {
    draw: (say) => {
      const columns: [id: string, note: string, theirs: [name: string, use: string, icon?: string][]][] = [
        [
          'web',
          say('The editor', '편집기', '编辑器'),
          [
            ['TanStack Hotkeys', say('Shortcuts', '단축키', '快捷键')],
            ['Pretendard', say('And six more fonts', '외 글꼴 6종', '等 7 款字体')],
          ],
        ],
        [
          'core',
          say('Commands and layout', '명령, 배치', '命令和布局'),
          [
            ['Rough.js', say('Hand-drawn lines', '손그림 선', '手绘线条')],
            ['Zod', say('Checks commands', '명령 형식 검사', '检查命令格式')],
          ],
        ],
        [
          'server',
          say('Sync, AI, files', '동기화, AI, 저장', '同步、AI、文件'),
          [
            ['pi', say('Connects every AI', 'AI 연결', '连接各种 AI'), 'logos:pi-code'],
            ['MCP SDK', say('Connects AI tools', 'AI 도구 연결', '连接 AI 工具'), 'logos:model-context-protocol-icon'],
            ['ws', say('Live updates', '실시간 반영', '实时更新')],
          ],
        ],
        [
          'icons',
          say('Icon library', '아이콘 모음', '图标库'),
          [
            ['Lucide', say('Plain icons', '일반 아이콘', '通用图标')],
            ['SVG Logos', say('Product logos', '제품 로고', '产品标志')],
          ],
        ],
      ]
      return [
        ...columns.flatMap(([id, note, theirs], col) => [
          box(id, id, { note, emphasis: true, ...at(col, 0) }),
          group(`${id}-uses`, say('Open source', '오픈소스', '开源项目')),
          ...theirs.map(([name, use, icon], row) => box(name, name, { note: use, ...(icon && { icon }), group: `${id}-uses`, ...at(col, row + 2) })),
          arrow(id, `${id}-uses`),
        ]),
      ]
    },
  },
}

const library = new IconLibrary('')

/** A wide picture comes twice, and a phone shows the second one, which runs from top to bottom. */
export function picture(name: string, lang: Lang): string {
  const wide = drawn(name, lang)
  const tall = drawn(name, lang, true)
  const width = (svg: string) => Number(/ width="(\d+)/.exec(svg)![1])
  return width(tall) < width(wide) * 0.75 ? wide.replace('<svg', '<svg class="wide"') + tall.replace('<svg', '<svg class="tall"') : wide
}

function drawn(name: string, lang: Lang, turned = false): string {
  const found = pictures[name]
  if (!found) throw new Error(`There is no picture "${name}" in pictures.ts`)
  const commands = found.draw((...words) => words[{ en: 0, ko: 1, zh: 2 }[lang]]!)
  for (const command of commands) {
    if (turned && command.type === 'add_node' && command.cell) command.cell = { col: command.cell.row, row: command.cell.col }
    if (command.type === 'add_node' && command.icon) {
      const icon = library.pick(command.icon)
      if (!icon) throw new Error(`There is no icon "${command.icon}"`)
      command.icon = icon
    }
  }
  const doc = execute(emptyDoc({ template: found.template ?? 'free', theme: found.theme ?? 'clean', lang }), commands, { kind: 'agent', id: 'docs', name: 'docs' })
  return toSvg(buildScene(doc), (icon, ink) => {
    const svg = library.svg(icon)
    return svg && `data:image/svg+xml,${encodeURIComponent(ink ? inked(svg, ink) : svg)}`
  })
}
