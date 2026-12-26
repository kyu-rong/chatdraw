/** Supported languages. Add one here and the type checker points out every missing translation. */
export const languages = { en: 'English', ko: '한국어', zh: '简体中文' }
export type Lang = keyof typeof languages
export type Localized = Record<Lang, string>
export const langs = Object.keys(languages) as [Lang, ...Lang[]]

/** Picks the first supported language from a list of preferences (BCP 47), or English if there is none. */
export const pickLang = (preferred: readonly string[]): Lang => preferred.map((tag) => tag.toLowerCase().split('-')[0] as Lang).find((lang) => langs.includes(lang)) ?? 'en'
