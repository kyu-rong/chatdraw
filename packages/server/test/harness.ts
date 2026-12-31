import assert from 'node:assert/strict'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { after } from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js'
import { createModels, fauxAssistantMessage, fauxProvider, fauxToolCall } from '@earendil-works/pi-ai'
import { applyPatches, type ChatItem, type Doc, type ServerMessage } from '@chatdraw/core'
import { IconLibrary } from '@chatdraw/icons'
import { WebSocket } from 'ws'
import { createAi, startServer } from '../src/index.ts'

/** Starts a separate server for each test file, so files can run in parallel without affecting each other. */
export async function start(folder?: string) {
  const faux = fauxProvider({ provider: 'faux' })
  const mcp = new Client({ name: 'test', version: '0' })
  const dir = folder ?? (await mkdtemp(join(tmpdir(), 'chatdraw-')))
  const ai = createAi(join(dir, 'keys', 'credentials.json'), join(import.meta.dirname, 'fake-claude.mjs'), join(import.meta.dirname, 'fake-codex.mjs'))
  for (const [provider, ids] of Object.entries(ai.offered)) for (const id of ids) assert.ok(ai.models.getModel(provider, id), id)
  ;(ai.models as ReturnType<typeof createModels>).setProvider(faux.provider)
  ai.offered = { ...ai.offered, faux: [faux.getModel().id] }
  const server = await startServer({ dir, webRoot: dir, port: 0, ai, icons: new IconLibrary(join(dir, 'icons')) })
  await mcp.connect(new StreamableHTTPClientTransport(new URL(`${server.origin}/mcp`)) as Parameters<Client['connect']>[0])
  after(async () => {
    await mcp.close()
    await server.close()
  })

  const call = async (name: string, args: Record<string, unknown>) => {
    const result = (await mcp.callTool({ name, arguments: args })) as { isError?: boolean; content: { text: string }[] }
    return { error: result.isError, text: result.content[0]!.text }
  }

  function browser(room: string, user: string) {
    const ws = new WebSocket(`${server.origin.replace('http', 'ws')}/ws/${room}?user=${user}`)
    const state = { doc: undefined as Doc | undefined, seen: [] as ServerMessage[], chat: [] as ChatItem[], busy: false }
    const waiters: (() => void)[] = []
    ws.on('message', (raw) => {
      const m = JSON.parse(String(raw)) as ServerMessage
      if (m.type === 'welcome') state.doc = m.doc
      if (m.type === 'change') state.doc = applyPatches(state.doc!, m.patches)
      if (m.type === 'chat') {
        state.chat = [...state.chat.slice(0, m.from), ...m.items]
        state.busy = m.busy
      }
      state.seen.push(m)
      waiters.splice(0).forEach((w) => w())
    })
    const until = async (check: () => unknown) => {
      while (!check()) await new Promise<void>((r) => waiters.push(r))
    }
    return { state, until, ws, send: (m: object) => ws.send(JSON.stringify(m)) }
  }
  return { dir, server, faux, call, browser, model: `faux/${faux.getModel().id}` }
}
export type Browser = ReturnType<Awaited<ReturnType<typeof start>>['browser']>
export const settled = (b: Browser, items: number) => b.until(() => !b.state.busy && b.state.chat.length >= items)

export const box = (id: string) => ({ type: 'add_node', id, label: id.toUpperCase(), zone: 'service' })
export const draws = (...changes: Record<string, string>[]) => fauxAssistantMessage([fauxToolCall('edit_diagram', { changes })], { stopReason: 'toolUse' })
/** Draws with an outline, so each change shows as soon as it is written. */
export const planned = (plan: Record<string, string[]>, ...changes: Record<string, string | boolean>[]) =>
  fauxAssistantMessage([fauxToolCall('edit_diagram', { outline: plan, changes })], { stopReason: 'toolUse' })
export const nodes = (b: Browser) => Object.keys(b.state.doc!.nodes)
export const toolItem = (b: Browser) => b.state.chat.find((i) => i.role === 'tool')
