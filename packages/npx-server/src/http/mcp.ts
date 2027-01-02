import type { IncomingMessage, ServerResponse } from 'node:http'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { about, agentTools, hintsOf, instructions, type AgentContext } from '@chatdraw/tools'

/** Wraps the tool definitions in MCP format. All state is in Rooms, so it can be created for every request. */
export async function handleMcp(req: IncomingMessage, res: ServerResponse, ctx: AgentContext, version: string) {
  const server = new McpServer({ ...about, version }, { instructions })
  for (const tool of agentTools) {
    server.registerTool(tool.name, { description: tool.description, inputSchema: tool.input.shape, ...hintsOf(tool) }, async (input: Record<string, unknown>) => {
      try {
        return { content: [{ type: 'text' as const, text: JSON.stringify(await tool.run(input, ctx)) }] }
      } catch (error) {
        return { isError: true, content: [{ type: 'text' as const, text: (error as Error).message }] }
      }
    })
  }
  const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  res.on('close', () => {
    void transport.close()
    void server.close()
  })
  await server.connect(transport as Parameters<McpServer['connect']>[0])
  await transport.handleRequest(req, res)
}
