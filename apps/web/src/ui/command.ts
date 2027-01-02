import type { Editor } from '../editor/editor.ts'
import { hosted } from '../shared/access.ts'
import { $ } from '../shared/dom.ts'
import { glyph } from '../shared/glyphs.ts'
import { namesOf, t } from '../shared/i18n.ts'
import type { SyncClient } from '../shared/sync.ts'
import { usableNow } from './context.ts'
import { keyOf, shortcuts, type Action, type Shortcut } from './shortcuts.ts'

/** Features for the selection. They appear only when something is selected, at the top. */
const picked: Action[] = [
  ...(['label', 'icon', 'emphasis', 'link', 'duplicate', 'group', 'ungroup', 'fold', 'reverse', 'autoRoute', 'copyLook', 'pasteLook', 'front', 'up', 'down', 'back'] as const),
  ...(['fitPicked', 'pngPicked', 'svgPicked', 'remove'] as const),
]
const always: Action[] = [
  ...(['rect', 'diamond', 'ellipse', 'pill', 'arrow', 'text', 'eraser', 'select', 'hand', 'lock'] as const),
  ...([
    'newArea',
    'newTable',
    'newPerson',
    'newIcon',
    'addFigure',
    'chat',
    'tidy',
    'newDiagram',
    'home',
    'history',
    'share',
    'renew',
    'find',
    'fit',
    'zoomIn',
    'zoomOut',
    'zoomReset',
    'selectAll',
    'undo',
    'redo',
    'png',
    'svg',
    'effort',
    'clear',
    'help',
  ] as const),
]
/** Other words for the same feature */
const aliases: Partial<Record<Action, string>> = {
  rect: '사각형 박스 상자 box 方框 长方形',
  diamond: '조건 decision 判断 条件',
  ellipse: '동그라미 타원 circle 圆形',
  arrow: '화살표 선 arrow line 箭头 线条',
  reverse: '화살표 뒤집기 반대로 flip arrow 箭头 翻转',
  history: '버전 되돌리기 version restore 版本 恢复',
  share: '공유 링크 복사 보내기 share link copy send 分享 链接 复制',
  home: '홈 목록 home list 首页 列表',
  png: '이미지 저장 image save 图片 保存',
  pngPicked: '이미지 저장 image save 图片 保存',
  fit: '전체 보기 适应屏幕',
  tidy: '정렬 재정렬 배치 align arrange layout 排列 对齐 布局',
  newArea: '경계 구역 네트워크 가용 영역 서브넷 VPC boundary region zone network subnet 边界 网络 可用区 子网',
  newTable: 'DB 데이터베이스 표 ERD database entity 数据库 数据表',
  newPerson: '사람 캐릭터 스토리보드 character people storyboard 人物 角色 故事板',
  newIcon: '로고 서비스 AWS logo service 图标 服务',
  addFigure: '섹션 구조 템플릿 section structure template 结构 模板',
  help: '단축키 shortcut 快捷键',
}

/** The input opened with `/`. Finds and runs features, and if none match, sends the text to the AI as is. */
export function setupCommand(edit: Editor, sync: SyncClient, actions: () => Record<Action, () => void>, ask: (text: string) => void) {
  const dialog = $<HTMLDialogElement>('#command')
  const query = $<HTMLInputElement>('#command-query')
  const list = $('#command-list')
  let at = 0

  const row = (icon: string, name: string, key: string, run: () => void) => {
    const button = document.createElement('button')
    button.role = 'option'
    button.tabIndex = -1
    button.innerHTML = glyph(icon)
    button.append(Object.assign(document.createElement('span'), { textContent: name }), Object.assign(document.createElement('kbd'), { textContent: key }))
    button.onclick = () => {
      dialog.close()
      // A feature may move the focus, so return to the canvas first.
      $('#overlay').focus()
      run()
    }
    return button
  }
  const nameOf = (action: Action) => (action === 'chat' ? 'openChat' : action) as keyof ReturnType<typeof t>
  function mark(next: number) {
    const rows = [...list.children]
    at = rows.length ? (next + rows.length) % rows.length : 0
    rows.forEach((r, i) => {
      r.id = `command-${i}`
      r.ariaSelected = String(i === at)
    })
    query.setAttribute('aria-activedescendant', `command-${at}`)
    rows[at]?.scrollIntoView({ block: 'nearest' })
  }
  function render() {
    const text = query.value.trim()
    const wanted = text.toLowerCase()
    const { kinds, can } = usableNow(edit, sync)
    const found = [...(kinds.length ? picked : []), ...always].filter(
      (a) => can(a) && (a !== 'chat' || $('#chat').hidden) && [...namesOf(nameOf(a)), aliases[a] ?? ''].some((name) => name.toLowerCase().includes(wanted)),
    )
    const rows = found.map((a) => row(a, String(t()[nameOf(a)]), a in shortcuts ? keyOf(a as Shortcut) : '', () => actions()[a]()))
    if (text && !hosted) rows.push(row('chat', t().askAi(text), '', () => ask(text)))
    list.replaceChildren(...rows)
    mark(0)
  }

  query.oninput = render
  query.onkeydown = (e) => {
    e.stopPropagation()
    if (e.isComposing) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') mark(at + (e.key === 'ArrowDown' ? 1 : -1))
    else if (e.key === 'Enter') (list.children[at] as HTMLElement | undefined)?.click()
    else return
    e.preventDefault()
  }
  // Clicking the list keeps the focus in the input.
  list.onmousedown = (e) => e.preventDefault()
  dialog.addEventListener('click', (e) => e.target === dialog && dialog.close())

  return () => {
    query.value = ''
    query.placeholder = t().commandHint
    render()
    dialog.showModal()
  }
}
