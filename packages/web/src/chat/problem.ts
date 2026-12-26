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
  codex: /^Codex: .*(\b401\b|sign in again|log ?in again|not logged in|refresh token)/i,
  claude: /not logged in|run \/login|failed to authenticate|login expired/i,
  key: /API key (not valid|expired)|invalid x-api-key|OAuth refresh failed/i,
  credit: /insufficient_quota|credit balance|out of usage credits/i,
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
