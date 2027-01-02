import { defineConfig, type DefaultTheme } from 'vitepress'
import { withLogos } from './logos.ts'
import { picture } from './pictures.ts'

const repo = 'https://github.com/kyu-rong/chatdraw'

/** The words around the pages in one language. The pages themselves are in the folder of that language. */
const theme = (
  at: string,
  docs: string,
  [start, connect, edit, examples, faq, help, local, why, compare, how]: [string, string, string, string, string, string, string, string, string, string],
  words: DefaultTheme.Config,
): DefaultTheme.Config => ({
  nav: [
    { text: docs, link: `${at}start` },
    { text: examples, link: `${at}examples` },
    { text: why, link: `${at}why` },
  ],
  sidebar: [
    {
      items: [
        { text: start, link: `${at}start` },
        { text: connect, link: `${at}connect` },
        { text: edit, link: `${at}edit` },
        { text: examples, link: `${at}examples` },
        { text: faq, link: `${at}faq` },
        { text: help, link: `${at}help` },
        { text: local, link: `${at}local` },
      ],
    },
    {
      items: [
        { text: why, link: `${at}why` },
        { text: compare, link: `${at}compare` },
        { text: how, link: `${at}how` },
      ],
    },
  ],
  ...words,
})

export default defineConfig({
  title: 'chatdraw',
  // The site is at kyu-rong.github.io/chatdraw/. VitePress adds this to every address except the ones in `head`.
  base: '/chatdraw/',
  cleanUrls: true,
  markdown: {
    config(md) {
      // Headings are left alone, because the table of contents repeats them.
      md.core.ruler.push('logos', ({ tokens }) => {
        for (const [i, { type, children }] of tokens.entries()) {
          if (type !== 'inline' || tokens[i - 1]?.type === 'heading_open') continue
          const seen = new Set<string>()
          for (const child of children!) {
            if (child.type !== 'text') continue
            const html = withLogos(md.utils.escapeHtml(child.content), seen)
            if (html.includes('<img')) Object.assign(child, { type: 'html_inline', content: html })
          }
        }
      })
      const image = md.renderer.rules.image!
      // ![what it shows](picture:door) is drawn here. It is part of the page and not a file, so it uses the fonts of the page.
      md.renderer.rules.image = (...args) => {
        const [tokens, i, , env] = args
        const [, name] = /^picture:(.+)$/.exec(tokens[i]!.attrGet('src') ?? '') ?? []
        if (!name) return image(...args)
        const lang = /^(ko|zh)\//.exec((env as { relativePath: string }).relativePath)?.[1] as 'ko' | 'zh' | undefined
        // Given as one piece, because Vue dropped the second drawing of a picture when it took over the page.
        return `<span class="picture" role="img" aria-label="${md.utils.escapeHtml(tokens[i]!.content)}" v-html="${md.utils.escapeHtml(JSON.stringify(picture(name, lang ?? 'en')))}"></span>`
      }
    },
  },
  transformPageData({ frontmatter }) {
    if (frontmatter['lead']) frontmatter['lead'] = withLogos(frontmatter['lead'])
  },
  head: [['link', { rel: 'icon', href: '/chatdraw/logo-light.svg' }]],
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
      themeConfig: theme(
        '/',
        'Docs',
        ['Start', 'Connect an AI', 'Edit by hand', 'Examples', 'Questions and answers', 'When something is wrong', 'On your own computer', 'Why chatdraw', 'Compared with other tools', 'How it works'],
        {},
      ),
    },
    ko: {
      label: '한국어',
      lang: 'ko',
      description: '쓰던 AI 그대로, 함께 그리는 다이어그램. 말로 그리고 아쉬운 부분은 바로 수정하세요.',
      themeConfig: theme('/ko/', '문서', ['시작하기', 'AI 연결하기', '직접 수정하기', '예시', '자주 묻는 질문', '문제 해결', '내 컴퓨터에서만 쓰기', '만든 이유', '다른 도구와 비교', '작동 방식'], {
        outline: { label: '목차' },
        docFooter: { prev: '이전', next: '다음' },
        sidebarMenuLabel: '메뉴',
        returnToTopLabel: '맨 위로',
        langMenuLabel: '언어',
        darkModeSwitchLabel: '다크 모드',
        lightModeSwitchTitle: '라이트 모드로 바꾸기',
        darkModeSwitchTitle: '다크 모드로 바꾸기',
        skipToContentLabel: '본문으로 건너뛰기',
        notFound: { title: '페이지를 찾을 수 없습니다', quote: '주소가 바뀌었거나 삭제된 페이지입니다.', linkText: '홈으로', linkLabel: '홈으로' },
      }),
    },
    zh: {
      label: '简体中文',
      lang: 'zh-CN',
      description: '用你已有的 AI 绘制图表，再亲手调整细节。',
      themeConfig: theme('/zh/', '文档', ['开始使用', '连接 AI', '亲手修改', '示例', '常见问题', '解决问题', '只在自己的电脑上使用', '为什么做 chatdraw', '与其他工具的比较', '工作原理'], {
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
