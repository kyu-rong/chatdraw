/** Known errors from sign-in and AI providers. They arrive in English, often as raw JSON, so the screen shows its own words instead. */
const known = {
  plan: /invalid_grant|user_not_eligible|policy_denied/,
  usage: /\b429\b|usage_limit/,
  port: /port \d+ is in use/i,
  denied: /access_denied/,
  expired: /login cancelled|timed out/i,
  network: /fetch failed|failed to fetch/i,
}
export type Problem = keyof typeof known

export const problemOf = (message: string) => (Object.keys(known) as Problem[]).find((problem) => known[problem].test(message))
