/**
 * Known errors from sign-in and AI providers, named by what the user can do about them. They arrive in English, often as
 * raw JSON, so the screen shows its own words instead. The words come from each provider's error documentation.
 */
const known = {
  port: /port \d+ is in use/i,
  denied: /access_denied|grant did not include/,
  expired: /login cancelled|code expired|invalid code/i,
  plan: /invalid_grant/,
  forbidden: /user_not_eligible|policy_denied|organization has disabled/,
  codex: /^Codex refused:/,
  claude: /not logged in|run \/login|failed to authenticate|login expired/i,
  key: /API key (not valid|expired)|incorrect API key|invalid x-api-key|OAuth refresh failed/i,
  credit: /insufficient_quota|credit balance|any credits|out of usage credits/i,
  busy: /overloaded|high load|temporarily|_unavailable/i,
  usage: /usage_limit|(usage|session|weekly|spend|opus|sonnet) limit|limit exceeded|budget/i,
  network: /fetch failed|failed to fetch|timed out|unable to connect|connection error/i,
}
export type Problem = keyof typeof known

const byStatus: Record<string, Problem> = { 401: 'key', 402: 'credit', 403: 'forbidden', 408: 'busy', 429: 'usage' }

export const problemOf = (message: string): Problem | undefined => {
  const text = (Object.keys(known) as Problem[]).find((problem) => known[problem].test(message))
  if (text) return text
  // Only where a status is written, so that other numbers in the message do not count.
  const status = message.match(/(?:^|\(|HTTP |API Error: )([45]\d\d)\b/)?.[1]
  if (!status) return undefined
  return byStatus[status] ?? (status >= '500' ? 'busy' : undefined)
}

/** Words for the address of a page that a provider also has in the user's language */
const pageLang = { en: 'en', ko: 'ko', zh: 'zh-CN' }
type Lang = keyof typeof pageLang

/** What each provider itself says about refusing a request */
const official: Record<string, (lang: Lang, problem?: Problem) => string> = {
  'claude-code': (lang) => `https://code.claude.com/docs/${pageLang[lang]}/errors`,
  codex: (_, problem) => (problem === 'usage' ? 'https://learn.chatgpt.com/docs/pricing' : 'https://learn.chatgpt.com/docs/auth'),
  // Signing in with ChatGPT and an API key are different services.
  openai: (_, problem) =>
    problem === 'key' || problem === 'credit'
      ? 'https://developers.openai.com/api/docs/guides/error-codes'
      : 'https://help.openai.com/en/articles/20001542-using-your-chatgpt-plan-in-other-apps-and-sites',
  anthropic: (lang) => `https://platform.claude.com/docs/${pageLang[lang]}/api/errors`,
  google: () => 'https://ai.google.dev/gemini-api/docs/troubleshooting',
  xai: () => 'https://docs.x.ai/docs/key-information/debugging',
  openrouter: () => 'https://openrouter.ai/docs/api/reference/errors-and-debugging',
}
/** These happen on this computer, so the provider has nothing to say about them. */
const ours: (Problem | undefined)[] = ['port', 'expired', 'network']

export const officialPage = (provider: string | undefined, problem: Problem | undefined, lang: Lang) => (ours.includes(problem) ? undefined : official[provider ?? '']?.(lang, problem))

/** How to install and sign in to an app, from its maker */
export const installPage = (app: string, lang: Lang) => ({ 'claude-code': `https://code.claude.com/docs/${pageLang[lang]}/setup`, codex: 'https://learn.chatgpt.com/docs/codex/cli' })[app]
