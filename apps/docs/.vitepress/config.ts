import { defineConfig, type DefaultTheme } from 'vitepress'

const repo = 'https://github.com/kyu-rong/chatdraw'

/** The words around the pages in one language. The pages themselves are in the folder of that language. */
const theme = (at: string, docs: string, [start, connect, edit, help]: string[], words: DefaultTheme.Config): DefaultTheme.Config => ({
  nav: [{ text: docs, link: `${at}start` }],
  sidebar: [
    {
      items: [
        { text: start, link: `${at}start` },
        { text: connect, link: `${at}connect` },
        { text: edit, link: `${at}edit` },
        { text: help, link: `${at}help` },
      ],
    },
  ],
  ...words,
})

export default defineConfig({
  title: 'chatdraw',
  cleanUrls: true,
  head: [['link', { rel: 'icon', href: '/logo-light.svg' }]],
  themeConfig: {
    logo: { light: '/logo-light.svg', dark: '/logo-dark.svg' },
    socialLinks: [{ icon: 'github', link: repo }],
  },
  // The logo is the same file as in the README.
  vite: { publicDir: '../../docs/images' },
  // VitePress calls the default language `root`, which is English here.
  // oxlint-disable-next-line chatdraw/every-language
  locales: {
    root: {
      label: 'English',
      lang: 'en',
      description: 'Draw diagrams with the AI you already use, then fix the details by hand.',
      themeConfig: theme('/', 'Docs', ['Start', 'Connect an AI', 'Edit by hand', 'When something is wrong'], {}),
    },
    ko: {
      label: '한국어',
      lang: 'ko',
      description: '쓰던 AI로 다이어그램을 그리고, 아쉬운 부분만 직접 고쳐 보세요.',
      themeConfig: theme('/ko/', '문서', ['시작하기', 'AI 연결', '직접 고치기', '문제 해결'], {
        outline: { label: '이 페이지에서' },
        docFooter: { prev: '이전', next: '다음' },
        sidebarMenuLabel: '메뉴',
        returnToTopLabel: '맨 위로',
        langMenuLabel: '언어',
        darkModeSwitchLabel: '화면 모드',
        lightModeSwitchTitle: '밝은 화면으로',
        darkModeSwitchTitle: '어두운 화면으로',
        skipToContentLabel: '본문으로 건너뛰기',
        notFound: { title: '페이지를 찾을 수 없습니다', quote: '주소가 바뀌었거나 없는 페이지입니다.', linkText: '첫 화면으로', linkLabel: '첫 화면으로' },
      }),
    },
    zh: {
      label: '简体中文',
      lang: 'zh-CN',
      description: '用你已有的 AI 绘制图表，再亲手调整细节。',
      themeConfig: theme('/zh/', '文档', ['开始使用', '连接 AI', '亲手修改', '解决问题'], {
        outline: { label: '本页内容' },
        docFooter: { prev: '上一页', next: '下一页' },
        sidebarMenuLabel: '菜单',
        returnToTopLabel: '回到顶部',
        langMenuLabel: '语言',
        darkModeSwitchLabel: '显示模式',
        lightModeSwitchTitle: '切换到浅色模式',
        darkModeSwitchTitle: '切换到深色模式',
        skipToContentLabel: '跳到正文',
        notFound: { title: '找不到页面', quote: '地址已更改，或页面不存在。', linkText: '返回首页', linkLabel: '返回首页' },
      }),
    },
  },
})
