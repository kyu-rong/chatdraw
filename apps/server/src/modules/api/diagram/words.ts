import type { Lang } from '@chatdraw/core'

interface Words {
  gone: string
  goneWhy: string
}

export const words: Record<Lang, Words> = {
  en: { gone: 'This diagram is not here', goneWhy: 'The link may be wrong, or the diagram was deleted 30 days after its last change.' },
  ko: { gone: '그림을 찾을 수 없습니다', goneWhy: '주소가 잘못되었거나, 마지막으로 수정한 지 30일이 지나 삭제된 그림입니다.' },
  zh: { gone: '找不到这张图表', goneWhy: '链接可能有误，或者图表在最后一次修改 30 天后已被删除。' },
}
