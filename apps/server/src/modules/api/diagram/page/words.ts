import type { Lang } from '@chatdraw/core'

interface Words {
  gone: string
  goneWhy: string
  busy: string
  busyWhy: string
  broken: string
  brokenWhy: string
  drawn: string
}

export const words: Record<Lang, Words> = {
  en: {
    gone: 'This diagram is not here',
    goneWhy: 'The link may be wrong or replaced, or the diagram was deleted 30 days after its last change.',
    busy: 'Too many requests right now',
    busyWhy: 'Wait a minute, then reload this page.',
    broken: 'chatdraw has a problem right now',
    brokenWhy: 'Your diagrams are safe. Reload this page in a moment.',
    drawn: 'A diagram made with chatdraw',
  },
  ko: {
    gone: '그림을 찾을 수 없습니다',
    goneWhy: '주소가 잘못되었거나 새 링크로 바뀌었을 수 있습니다. 마지막으로 수정한 지 30일이 지난 그림은 삭제됩니다.',
    busy: '지금은 요청이 너무 많습니다',
    busyWhy: '1분쯤 뒤에 새로 고침해 주세요.',
    broken: '지금은 chatdraw를 열 수 없습니다',
    brokenWhy: '저장된 그림은 그대로 있습니다. 잠시 뒤에 새로 고침해 주세요.',
    drawn: 'chatdraw로 그린 그림',
  },
  zh: {
    gone: '找不到这张图表',
    goneWhy: '链接可能有误或已被更换，也可能是图表在最后一次修改 30 天后已被删除。',
    busy: '当前请求过多',
    busyWhy: '请过一分钟左右再刷新页面。',
    broken: 'chatdraw 暂时出了点问题',
    brokenWhy: '已保存的图表不受影响，请稍后刷新页面。',
    drawn: '用 chatdraw 画的图表',
  },
}
