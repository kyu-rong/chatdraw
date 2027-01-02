import type { Lang } from '@chatdraw/core'

interface Words {
  gone: string
  goneWhy: string
  busy: string
  busyWhy: string
  /** On the page of the edit link */
  edit: string
  editHow: string
  leaked: string
  leakedWhy: string
  renew: string
}

export const words: Record<Lang, Words> = {
  en: {
    gone: 'This diagram is not here',
    goneWhy: 'The link may be wrong or replaced, or the diagram was deleted 30 days after its last change.',
    busy: 'Too many requests right now',
    busyWhy: 'Wait a minute, then reload this page.',
    edit: 'This is the edit link',
    editHow: 'Paste it into your AI app and say what to change. Anyone who has this link can change the diagram.',
    leaked: 'Did the wrong person get this link?',
    leakedWhy: 'Make a new edit link. The old one stops working for everyone, also for you. The view link stays the same.',
    renew: 'Make a new edit link',
  },
  ko: {
    gone: '그림을 찾을 수 없습니다',
    goneWhy: '주소가 잘못되었거나 새 링크로 바뀌었을 수 있습니다. 마지막으로 수정한 지 30일이 지난 그림은 삭제됩니다.',
    busy: '지금은 요청이 너무 많습니다',
    busyWhy: '1분쯤 뒤에 새로 고침해 주세요.',
    edit: '수정 링크입니다',
    editHow: '이 주소를 쓰시는 AI 앱에 붙여 넣고 고칠 내용을 말씀해 주세요. 이 링크가 있으면 누구나 그림을 고칠 수 있습니다.',
    leaked: '링크가 잘못 전달되었나요?',
    leakedWhy: '수정 링크를 새로 만들면 예전 링크로는 아무도 그림을 고칠 수 없습니다. 보기 링크는 그대로입니다.',
    renew: '수정 링크 새로 만들기',
  },
  zh: {
    gone: '找不到这张图表',
    goneWhy: '链接可能有误或已被更换，也可能是图表在最后一次修改 30 天后已被删除。',
    busy: '当前请求过多',
    busyWhy: '请过一分钟左右再刷新页面。',
    edit: '这是编辑链接',
    editHow: '把它粘贴到你的 AI 应用中，然后说明要改什么。拿到这个链接的人都可以修改图表。',
    leaked: '链接发错人了？',
    leakedWhy: '生成新的编辑链接后，旧链接将对所有人失效。查看链接保持不变。',
    renew: '生成新的编辑链接',
  },
}
