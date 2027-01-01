#!/usr/bin/env node
// Imitates `codex app-server`. Like the real program, it sends each tool call whole and can send two before the first is answered.
import { createInterface } from 'node:readline'

const send = (message) => console.log(JSON.stringify(message))
const results = []
let thread
let turn
const finish = (status, error) => send({ method: 'turn/completed', params: { turn: { status, error } } })
const call = (id, change) =>
  send({ id, method: 'item/tool/call', params: { callId: `call-${id}`, tool: 'edit_diagram', arguments: { changes: [change], start: { title: 'By Codex', template: 'cloud' } } } })

for await (const line of createInterface({ input: process.stdin })) {
  const { id, method, params, result } = JSON.parse(line)
  if (method === 'initialize') send({ id, result: {} })
  else if (method === 'config/read')
    send({ id, result: { config: { mcp_servers: { notion: { url: 'https://example.com' } }, model_provider: 'work', model_providers: { work: { name: 'Work Gateway' } } } } })
  else if (method === 'thread/start') {
    thread = params
    send({ id, result: { thread: { id: 't' } } })
  } else if (method === 'turn/start') {
    turn = params
    send({ id, result: {} })
    if (process.argv.includes('web_search="live"')) {
      const item = (item) => send({ method: 'item/completed', params: { item } })
      item({ type: 'webSearch', action: { type: 'search', query: 'q' }, results: [{ title: 'Widget guide', url: 'https://docs.example.com/widgets?trk=1' }] })
      item({ type: 'webSearch', action: { type: 'openPage', url: 'https://docs.example.com/widgets' }, results: null })
      item({ type: 'agentMessage', text: `Every 15 minutes. ${JSON.stringify({ mcp: thread.config.mcp_servers, tools: thread.dynamicTools })}` })
      finish('completed')
    } else if (turn.input[0].text.endsWith('fail')) finish('failed', { message: "You've hit your usage limit." })
    else if (turn.input[0].text.endsWith('refuse')) finish('failed', { message: 'unexpected status 401 Unauthorized' })
    else if (turn.input[0].text.endsWith('format')) {
      const { description, inputSchema } = thread.dynamicTools.find((t) => t.name === 'edit_diagram')
      send({ method: 'item/agentMessage/delta', params: { itemId: 'm', delta: String(description.endsWith(JSON.stringify(inputSchema))) } })
      finish('completed')
    } else if (turn.input[0].text.endsWith('wait')) send({ method: 'item/agentMessage/delta', params: { itemId: 'm', delta: 'Thinking' } })
    else {
      call(100, { type: 'add_node', id: 'api', label: 'API' })
      call(101, { type: 'add_node', id: 'db', label: 'DB' })
    }
  } else if (!method) {
    results.push(result.success && JSON.parse(result.contentItems[0].text).nodes.length)
    if (results.length < 2) continue
    const text = JSON.stringify({
      ...(turn.input[1] && { pictures: turn.input.slice(1).map((i) => i.url) }),
      effort: turn.effort,
      tools: thread.dynamicTools.length,
      others: thread.config.mcp_servers,
      nodes: results,
    })
    for (const delta of text.match(/.{1,20}/g)) send({ method: 'item/agentMessage/delta', params: { itemId: 'm', delta } })
    finish('completed')
  }
}
