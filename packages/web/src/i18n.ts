import { langs, languages, pickLang, type Lang } from '@any-draw/core'

/** 문장 구조와 복수형은 언어마다 다르므로, 값이 들어가는 문구는 함수로 둔다. */
const en = {
  canvas: 'Diagram canvas',
  title: 'Diagram title',
  theme: 'Theme',
  language: 'Language',
  tools: 'Tools',
  savePng: 'Save PNG',
  saveSvg: 'Save SVG',
  select: 'Select',
  box: 'Box',
  arrow: 'Connect',
  label: 'Rename',
  icon: 'Icon',
  emphasis: 'Emphasize',
  remove: 'Delete',
  fit: 'Fit',
  name: 'Name',
  pickIcon: 'Choose an icon',
  searchIcons: 'Search icons (built-in ones in English)',
  clearIcon: 'Remove icon',
  addIcon: 'Add your SVG',
  addIconHint: 'Search, or add your own SVG. Icons you add appear here.',
  noIcon: 'No icon found. You can add your own SVG.',
  badIcon: 'Could not add it. Choose an SVG file up to 200 KB.',
  chat: 'AI',
  chatLog: 'Conversation',
  chatInput: 'Message to AI',
  chatPlaceholder: 'Draw a checkout architecture',
  sendChat: 'Send',
  stopChat: 'Stop',
  newChat: 'New chat',
  model: 'Model',
  provider: 'AI provider',
  apiKey: 'API key',
  keySettings: 'Keys',
  keyIntro: 'Add your own API key to draw with AI here.',
  keyStorage: 'The key stays on this computer. Your messages and this diagram go to the provider, which bills you for usage.',
  saveKey: 'Save key',
  removeKey: 'Remove key',
  keyFailed: 'Could not save. Check the API key and try again.',
  aiNeedsKey: 'Add an API key for this model first.',
  aiRejected: 'The provider rejected this API key. Enter it again under Keys.',
  aiLimit: 'Stopped because this request took too many steps. Try asking for a smaller change.',
  aiFailed: (reason: string) => `The AI provider returned an error: ${reason}`,
  tool: (name: string, state: 'running' | 'done' | 'failed') =>
    state === 'failed' ? 'Fixing a mistake and trying again' : ({ open_diagram: 'Setting up the diagram', search_icons: 'Finding icons', edit_diagram: 'Drawing' }[name] ?? 'Reading the diagram') + (state === 'running' ? '…' : ''),
  hand: 'Pan',
  viewTools: 'History and zoom',
  undo: 'Undo',
  redo: 'Redo',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  zoomReset: 'Zoom to 100%',
  nameHint: 'Name\n(Shift+Enter for a note)',
  emptyTitle: 'Which structure fits?',
  emptyAbout: 'Pick one and AI draws inside it.',
  useClaudeCode: 'Draw with Claude Code instead',
  connectOnce: 'Connect once from your terminal:',
  thenAsk: 'Then ask Claude Code:',
  ask: (diagram: string, example: string) => `In the any-draw diagram "${diagram}": ${example}`,
  emptyManual: (key: string) => `To draw it yourself, press ${key} and click the canvas.`,
  guest: (id: string) => `Guest ${id}`,
  reconnecting: 'Connection lost. Reconnecting…',
  cannotOpen: (reason: string) => `Could not open: ${reason}`,
  rejected: 'Not applied because it conflicts with another change',
  summary: (count: number, names: string) => `${count} ${new Intl.PluralRules('en').select(count) === 'one' ? 'box' : 'boxes'}: ${names}.`,
  link: (from: string, to: string, label?: string) => `${from} to ${to}${label ? ` (${label})` : ''}`,
}
export type Messages = typeof en

const messages: Record<Lang, Messages> = {
  en,
  ko: {
    canvas: '그림 편집 화면',
    title: '그림 제목',
    theme: '테마',
    language: '언어',
    tools: '도구',
    savePng: 'PNG 저장',
    saveSvg: 'SVG 저장',
    select: '선택',
    box: '박스',
    arrow: '연결',
    label: '이름',
    icon: '아이콘',
    emphasis: '강조',
    remove: '삭제',
    fit: '전체 보기',
    name: '이름',
    pickIcon: '아이콘 선택',
    searchIcons: '아이콘 검색(내장 아이콘은 영어로)',
    clearIcon: '아이콘 없애기',
    addIcon: '내 SVG 추가',
    addIconHint: '검색하거나 직접 가진 SVG를 추가하세요. 추가한 아이콘은 여기에 모입니다.',
    noIcon: '찾는 아이콘이 없습니다. SVG 파일을 직접 추가할 수 있습니다.',
    badIcon: '추가하지 못했습니다. 200KB 이하의 SVG 파일을 골라 주세요.',
    chat: 'AI',
    chatLog: '대화',
    chatInput: 'AI에게 보낼 말',
    chatPlaceholder: '결제 시스템 구조를 그려줘',
    sendChat: '보내기',
    stopChat: '멈추기',
    newChat: '새 대화',
    model: '모델',
    provider: 'AI 제공사',
    apiKey: 'API 키',
    keySettings: '키 설정',
    keyIntro: 'API 키를 넣으면 여기서 AI와 함께 그릴 수 있습니다.',
    keyStorage: '키는 이 컴퓨터에만 저장됩니다. 대화와 이 그림은 제공사로 전송되며, 사용 요금은 제공사가 청구합니다.',
    saveKey: '키 저장',
    removeKey: '키 삭제',
    keyFailed: '저장하지 못했습니다. API 키를 확인하고 다시 시도하세요.',
    aiNeedsKey: '이 모델을 쓰려면 먼저 API 키를 넣어 주세요.',
    aiRejected: '제공사가 이 API 키를 거절했습니다. 키 설정에서 다시 입력해 주세요.',
    aiLimit: '작업 단계가 너무 많아 멈췄습니다. 요청을 더 작게 나눠 보세요.',
    aiFailed: (reason) => `AI 제공사에서 오류가 발생했습니다: ${reason}`,
    tool: (name, state) =>
      state === 'failed' ? '잘못된 부분을 고쳐 다시 시도합니다' : ({ open_diagram: '그림 준비', search_icons: '아이콘 찾기', edit_diagram: '그리기' }[name] ?? '그림 읽기') + (state === 'running' ? ' 중…' : ''),
    hand: '화면 끌기',
    viewTools: '되돌리기와 확대',
    undo: '실행 취소',
    redo: '다시 실행',
    zoomIn: '확대',
    zoomOut: '축소',
    zoomReset: '100%로 보기',
    nameHint: '이름\n(Shift+Enter로 설명 추가)',
    emptyTitle: '어떤 구조로 그릴까요?',
    emptyAbout: '하나를 고르면 AI가 그 구조에 맞춰 그립니다.',
    useClaudeCode: 'Claude Code로 그리기',
    connectOnce: '터미널에서 처음 한 번만 연결합니다.',
    thenAsk: '그다음 Claude Code에 이렇게 요청하세요.',
    ask: (diagram, example) => `any-draw의 "${diagram}" 그림에 그려줘. ${example}`,
    emptyManual: (key) => `직접 그리려면 ${key} 키를 누르고 화면을 클릭하세요.`,
    guest: (id) => `손님 ${id}`,
    reconnecting: '연결이 끊겨 다시 연결하는 중',
    cannotOpen: (reason) => `열 수 없습니다: ${reason}`,
    rejected: '다른 변경과 겹쳐 반영하지 못했습니다',
    summary: (count, names) => `박스 ${count}개: ${names}.`,
    link: (from, to, label) => `${from}에서 ${to}${label ? ` (${label})` : ''}`,
  },
}

const saved = localStorage.getItem('lang')
let current: Lang = pickLang(saved ? [saved] : navigator.languages)

export const lang = () => current
export const t = () => messages[current]

/** 버튼에 붙은 단축키 표시를 지우지 않도록 글자만 있는 요소를 바꾼다. */
function translatePage() {
  document.documentElement.lang = current
  for (const el of document.querySelectorAll<HTMLElement>('[data-t]')) el.textContent = String(t()[el.dataset['t'] as keyof Messages])
  for (const el of document.querySelectorAll<HTMLElement>('[data-t-label]')) {
    el.ariaLabel = String(t()[el.dataset['tLabel'] as keyof Messages])
    if ('compact' in el.dataset) el.title = `${el.ariaLabel} ${el.dataset['key'] ?? ''}`.trim()
  }
}

export function setupLanguage(select: HTMLSelectElement, onChange: () => void) {
  select.replaceChildren(...langs.map((id) => new Option(languages[id], id, false, id === current)))
  select.onchange = () => {
    current = pickLang([select.value])
    localStorage.setItem('lang', current)
    translatePage()
    onChange()
  }
  translatePage()
}
