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
  searchIcons: 'Search icons in English',
  clearIcon: 'Remove icon',
  emptyTitle: 'What do you want to draw?',
  emptyAgent: 'Connect Claude Code from your terminal, then describe your diagram.',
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
    searchIcons: '영어로 아이콘 검색',
    clearIcon: '아이콘 없애기',
    emptyTitle: '무엇을 그릴까요?',
    emptyAgent: '터미널에서 Claude Code를 연결한 뒤, 그리고 싶은 것을 말하세요.',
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
  for (const el of document.querySelectorAll<HTMLElement>('[data-t-label]')) el.ariaLabel = String(t()[el.dataset['tLabel'] as keyof Messages])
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
