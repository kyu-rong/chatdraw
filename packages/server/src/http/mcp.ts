import type { IncomingMessage, ServerResponse } from 'node:http'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { agentTools, instructions, type AgentContext } from '../ai/agent-tools.ts'

/** 도구 정의를 MCP 형식으로 감싼다. 상태는 모두 Rooms에 있으므로 요청마다 새로 만들어도 된다. */
export async function handleMcp(req: IncomingMessage, res: ServerResponse, ctx: AgentContext) {
  const server = new McpServer({ name: 'any-draw', version: '0.0.0' }, { instructions })
  for (const tool of agentTools) {
    server.registerTool(
      tool.name,
      { description: tool.description, inputSchema: tool.input.shape, annotations: { readOnlyHint: tool.readOnly, openWorldHint: false } },
      async (input: Record<string, unknown>) => {
        try {
          return { content: [{ type: 'text' as const, text: JSON.stringify(await tool.run(input, ctx)) }] }
        } catch (error) {
          return { isError: true, content: [{ type: 'text' as const, text: (error as Error).message }] }
        }
      },
    )
  }
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  res.on('close', () => {
    void transport.close()
    void server.close()
  })
  await server.connect(transport as Parameters<McpServer['connect']>[0])
  await transport.handleRequest(req, res)
}
