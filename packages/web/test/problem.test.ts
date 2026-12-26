import assert from 'node:assert/strict'
import { test } from 'node:test'
import { problemOf } from '../src/chat/problem.ts'

test('recognizes known errors and leaves the others alone', () => {
  assert.equal(problemOf('OpenAI OAuth token request failed (400): { "error": "invalid_grant" }'), 'plan')
  assert.equal(problemOf('429 subscription_sharing_usage_limit_exceeded'), 'usage')
  assert.equal(problemOf('Port 1455 is in use, probably by an unfinished login'), 'port')
  assert.equal(problemOf('ChatGPT authorization failed: access_denied'), 'denied')
  assert.equal(problemOf('Login cancelled'), 'expired')
  assert.equal(problemOf('Failed to fetch'), 'network')
  assert.equal(problemOf('Something new'), undefined)
})
