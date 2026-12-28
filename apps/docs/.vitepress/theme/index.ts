import type { Theme } from 'vitepress'
import DefaultTheme from 'vitepress/theme-without-fonts'
import 'pretendard/dist/web/variable/pretendardvariable-dynamic-subset.css'
import '@fontsource/gaegu/700.css'
import Home from './Home.vue'
import './style.css'

export default {
  extends: DefaultTheme,
  enhanceApp({ app }) {
    app.component('Home', Home)
    if (!import.meta.env.SSR) document.addEventListener('click', ({ target }) => (target as Element).closest('.picture')?.classList.toggle('large'))
  },
} satisfies Theme
