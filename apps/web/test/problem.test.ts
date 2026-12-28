import assert from 'node:assert/strict'
import { test } from 'node:test'
import { installPage, officialPage, problemOf, type Problem } from '../src/chat/problem.ts'

const cases: [string, Problem | undefined][] = [
  // ChatGPT
  ['OpenAI OAuth token request failed (400): { "error": "invalid_grant" }', 'plan'],
  ['ChatGPT authorization failed: access_denied', 'denied'],
  ['OpenAI OAuth grant did not include chatgpt.tokens.use.direct', 'denied'],
  ['Port 1455 is in use, probably by an unfinished login', 'port'],
  ['Login cancelled', 'expired'],
  ['OAuth refresh failed for openai', 'key'],
  ['OpenAI API error (403): {"error":{"code":"subscription_sharing_user_not_eligible"}}', 'forbidden'],
  ['OpenAI API error (429): {"error":{"code":"subscription_sharing_usage_limit_exceeded"}}', 'usage'],
  ['OpenAI API error (503): {"error":{"code":"subscription_sharing_usage_unavailable"}}', 'busy'],
  ['OpenAI API error (429): {"error":{"code":"insufficient_quota"}}', 'credit'],
  // OpenRouter
  ['OpenRouter OAuth key exchange failed (HTTP 403): Authorization code expired', 'expired'],
  ['402: {"message":"Insufficient credits"}', 'credit'],
  ['403: {"message":"Key limit exceeded"}', 'usage'],
  ['502 Provider returned error', 'busy'],
  // Google
  ['400: {"error":{"message":"API key not valid. Please pass a valid API key."}}', 'key'],
  ['403: {"error":{"status":"PERMISSION_DENIED"}}', 'forbidden'],
  ['429: {"error":{"status":"RESOURCE_EXHAUSTED"}}', 'usage'],
  // xAI
  ['400: {"code":"invalid-argument","error":"Incorrect API key provided. You can obtain an API key from https://console.x.ai."}', 'key'],
  ["403: Your newly created team doesn't have any credits yet.", 'credit'],
  // Anthropic
  ['401 {"type":"error","error":{"type":"authentication_error"}}', 'key'],
  ['529 {"type":"error","error":{"type":"overloaded_error"}}', 'busy'],
  ['400 {"error":{"message":"Your credit balance is too low to access the Anthropic API."}}', 'credit'],
  // Claude Code
  ['Not logged in · Please run /login', 'claude'],
  ['Failed to authenticate: OAuth session expired and could not be refreshed', 'claude'],
  ['Your organization has disabled Claude subscription access for Claude Code', 'forbidden'],
  ["You've hit your session limit · resets 3:45pm", 'usage'],
  ['API Error: 500 Internal server error', 'busy'],
  // Codex
  ['Codex refused: unexpected status 401 Unauthorized: Missing bearer', 'codex'],
  ["Codex: You've hit your usage limit.", 'usage'],
  // This computer
  ['Failed to fetch', 'network'],
  // Unknown errors are shown as they are.
  ['400: {"message":"max_tokens must be under 500"}', undefined],
  ['Something new', undefined],
]

for (const [message, problem] of cases) test(`${problem ?? 'unknown'}: ${message.slice(0, 60)}`, () => assert.equal(problemOf(message), problem))

test('a refusal links to the page of the provider that refused, and a problem on this computer does not', () => {
  assert.equal(officialPage('claude-code', 'usage', 'ko'), 'https://code.claude.com/docs/ko/errors')
  assert.match(officialPage('openai', 'plan', 'ko')!, /help\.openai\.com/)
  assert.match(officialPage('openai', 'key', 'ko')!, /error-codes/)
  for (const provider of ['claude-code', 'codex', 'openai', 'anthropic', 'google', 'xai', 'openrouter']) assert.ok(officialPage(provider, undefined, 'en'), provider)
  assert.equal(officialPage('openai', 'network', 'en'), undefined)
  assert.equal(officialPage(undefined, 'usage', 'en'), undefined)
  assert.equal(installPage('claude-code', 'zh'), 'https://code.claude.com/docs/zh-CN/setup')
})
