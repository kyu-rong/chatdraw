#!/usr/bin/env node
// Imitates Claude Code. Like the real program, it writes tool calls in pieces and gets the results through MCP.
import { text } from 'node:stream/consumers'
import { setTimeout as sleep } from 'node:timers/promises'

const args = process.argv.slice(2)
const out = (line) => console.log(JSON.stringify(line))
if (args[0] === 'auth') {
  out({ loggedIn: true })
  process.exit()
}
// The separate process that reads the web gets a plain question instead of a conversation.
if (args.includes('WebSearch,WebFetch')) {
  const question = await text(process.stdin)
  if (question.startsWith('wait')) await new Promise(() => setInterval(() => {}, 1000))
  const say = (type, ...content) => out({ type, message: { content } })
  if (question.startsWith('nothing')) {
    out({ type: 'result', is_error: false, result: 'See https://made-up.example/page' })
    process.exit()
  }
  say('assistant', { type: 'tool_use', name: 'WebSearch', input: { query: question } })
  const links = [
    { title: 'Widget guide', url: 'https://docs.example.com/widgets?utm_source=x' },
    { title: 'Listed only', url: 'https://blog.example.com/a' },
    { title: 'Prices', url: 'https://example.com/prices' },
    { title: 'Not a page', url: 'javascript:alert(1)' },
  ]
  say('user', { type: 'tool_result', content: `Web search results\n\nLinks: ${JSON.stringify(links)}\n\nDone` })
  say('assistant', { type: 'tool_use', name: 'WebFetch', input: { url: 'https://docs.example.com/widgets' } })
  out({ type: 'result', is_error: false, result: 'Every 15 minutes. https://docs.example.com/widgets\nFree. (https://example.com/prices).\nhttps://made-up.example/page javascript:alert(1)' })
  process.exit()
}
const { content } = JSON.parse(await text(process.stdin)).message
const prompt = content.at(-1).text
if (prompt.endsWith('fail')) {
  out({ type: 'result', is_error: true, result: 'usage limit reached' })
  process.exit(1)
}
const { url } = JSON.parse(args[args.indexOf('--mcp-config') + 1]).mcpServers['chatdraw']
const rpc = async (method, params) => {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  return (await response.json()).result
}
const event = (event) => out({ type: 'stream_event', event })
// Calls tools endlessly. When disconnected it stays alive instead of exiting with an error, so chatdraw has to end it.
if (prompt.endsWith('loop')) {
  setInterval(() => {}, 1000)
  process.on('unhandledRejection', () => {})
  for (let i = 0; ; i++) {
    event({ type: 'message_start' })
    event({ type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: `loop-${i}`, name: 'mcp__chatdraw__get_diagram' } })
    event({ type: 'content_block_stop', index: 0 })
    event({ type: 'message_delta', delta: { stop_reason: 'tool_use' } })
    event({ type: 'message_stop' })
    await rpc('tools/call', { name: 'get_diagram', arguments: {}, _meta: { 'claudecode/toolUseId': `loop-${i}` } }).catch(() => new Promise(() => {}))
  }
}
const { tools } = await rpc('tools/list')
if (prompt.includes('look up:')) {
  const question = prompt.split('look up:').at(-1).trim()
  event({ type: 'message_start' })
  event({ type: 'content_block_start', index: 0, content_block: { type: 'tool_use', id: 'web', name: 'mcp__chatdraw__search_web' } })
  event({ type: 'content_block_delta', index: 0, delta: { partial_json: JSON.stringify({ question }) } })
  event({ type: 'content_block_stop', index: 0 })
  event({ type: 'message_delta', delta: { stop_reason: 'tool_use' } })
  event({ type: 'message_stop' })
  const { content, isError } = await rpc('tools/call', { name: 'search_web', arguments: { question }, _meta: { 'claudecode/toolUseId': 'web' } })
  event({ type: 'message_start' })
  event({ type: 'content_block_start', index: 0, content_block: { type: 'text' } })
  event({ type: 'content_block_delta', index: 0, delta: { text: `${isError ? 'Failed' : 'Found'}: ${content[0].text}` } })
  event({ type: 'content_block_stop', index: 0 })
  event({ type: 'message_delta', delta: { stop_reason: 'end_turn' } })
  event({ type: 'message_stop' })
  process.exit()
}
const calls = [
  { type: 'add_node', id: 'api', label: 'API' },
  { type: 'add_node', id: 'db', label: 'DB' },
].map((change, i) => ({ id: `call-${i}`, name: 'edit_diagram', arguments: { changes: [change], start: { title: 'Late title', template: 'cloud' } } })) // The AI sometimes writes the frame last.

event({ type: 'message_start' })
event({ type: 'content_block_start', index: 0, content_block: { type: 'thinking' } })
event({ type: 'content_block_stop', index: 0 })
for (const [i, call] of calls.entries()) {
  event({ type: 'content_block_start', index: i + 1, content_block: { type: 'tool_use', id: call.id, name: `mcp__chatdraw__${call.name}` } })
  for (const part of JSON.stringify(call.arguments).match(/.{1,20}/g)) {
    event({ type: 'content_block_delta', index: i + 1, delta: { partial_json: part } })
    await sleep(5) // Lets the receiver see unfinished content.
  }
  event({ type: 'content_block_stop', index: i + 1 })
}
event({ type: 'message_delta', delta: { stop_reason: 'tool_use' } })
event({ type: 'message_stop' })

const results = []
for (const { id, ...call } of calls) results.push(await rpc('tools/call', { ...call, _meta: { 'claudecode/toolUseId': id } }))
const answer = JSON.stringify({
  effort: args[args.indexOf('--effort') + 1],
  tools: tools.length,
  ...(content.length > 1 && { pictures: content.slice(0, -1).map((c) => c.source.data), marked: [...new Set(prompt.match(/\[picture \d\]/g))] }),
  remembers: prompt.includes('<conversation>'),
  nodes: results.map((r) => !r.isError && JSON.parse(r.content[0].text).nodes.length),
})
event({ type: 'message_start' })
event({ type: 'content_block_start', index: 0, content_block: { type: 'text' } })
event({ type: 'content_block_delta', index: 0, delta: { text: answer } })
event({ type: 'content_block_stop', index: 0 })
event({ type: 'message_delta', delta: { stop_reason: 'end_turn' } })
event({ type: 'message_stop' })
out({ type: 'result', is_error: false, result: answer })
