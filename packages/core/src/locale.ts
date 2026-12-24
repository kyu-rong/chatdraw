/** 지원 언어. 여기에 추가하면 번역이 빠진 곳을 타입 검사가 모두 알려 준다. */
export const languages = { en: 'English', ko: '한국어' }
export type Lang = keyof typeof languages
export type Localized = Record<Lang, string>
export const langs = Object.keys(languages) as [Lang, ...Lang[]]

/** 선호 언어 목록(BCP 47)에서 지원하는 첫 언어를 고른다. 없으면 영어다. */
export const pickLang = (preferred: readonly string[]): Lang =>
  preferred.map((tag) => tag.toLowerCase().split('-')[0] as Lang).find((lang) => langs.includes(lang)) ?? 'en'
